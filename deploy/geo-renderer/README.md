# GEO v2 Playwright one-shot pilot (not deployed)

The implementation is a **separate Docker Compose project**. It does not edit or call
`deploy/kayroslab-vps/deploy.sh` and must never share its Compose project name.

## Components

- `renderer`: non-root Chromium/Playwright, one-shot. Reads an **existing verified grant** from the GTM Growth SQLite data volume mounted read-only. It runs three bounded passes over the same fail-closed egress proxy — raw (JavaScript disabled), desktop (1366×768) and mobile (390×844, touch) — and appends the resulting bounded evidence record (`geo-v2-render-v2`) to a **dedicated append-only evidence store** on its own volume (`GEO_RENDER_EVIDENCE_PATH`, default `/evidence/geo-render-evidence.sqlite3`), separate from the production data volume and never read by production scoring; retention is bounded (twenty runs per tenant and hostname by default). 1 CPU, 1 GiB RAM, 128 PIDs, no public ports and no direct outbound Docker network.
- `egress`: HTTPS CONNECT proxy for the **one exact verified hostname**. It checks DNS A responses, rejects all non-public/ambiguous IPv4 results, and connects to an inspected numeric address. No IPv6 or arbitrary proxy ports in the pilot. 0.25 CPU/128 MiB.
- `private`: internal bridge between the browser and proxy only. `outbound`: external network for the proxy alone.

The proxy **does not** grant a domain verification: grant issuance and revocation belong to the trusted registry. DNS TXT and HTTPS-file checks use the `createSafeVerificationTransport` Node client (pinned public IPv4 address, no redirect, TLS verification).

## Production gates — do not start before all are satisfied

1. **CI regression gate:** Ordinary Docker `internal` networking was shown to permit direct access to the Docker host bridge in CI run #258. The private bridge now requests Docker Engine >=28 `gateway_mode_ipv4=isolated`, which deliberately assigns no host address to that bridge. `scripts/smoke-geo-network-boundary.sh` must confirm host-bridge, public IPv4 and metadata connections are all blocked on the disposable runner. The production VPS must independently pass these negative probes, a positive renderer-to-egress connectivity test, IPv6 checks and unrelated-service health checks before any run. Do not assume this CI probe proves general host isolation or safe cross-network routing.
2. The renderer alone applies a locally adapted copy of the [upstream Playwright seccomp profile](https://github.com/microsoft/playwright/blob/main/utils/docker/seccomp_profile.json) at `deploy/geo-renderer/seccomp_profile.json` (Apache-2.0 upstream project). The local difference additionally allows the `chroot` syscall used inside Chromium-created user namespaces while retaining `cap_drop: ALL` (no added host capabilities). The egress service retains Docker default seccomp. CI must demonstrate `chromiumSandbox: true` with non-root Chromium before this gate can pass; additionally confirm the same on the VPS without weakening host AppArmor or the runtime sandbox. Verify the profile against the pinned Playwright version and pin the image digest after review. The official image is for test/development; untrusted browsing requires additional hardening.
3. Verify actual Docker volume name (`GEO_DATA_VOLUME_NAME`) and ensure the registry file already exists on the same app volume. The render evidence volume (`GEO_EVIDENCE_VOLUME_NAME`, default `gtm-geo-render-evidence`) is created by this Compose project and must stay separate from the production app volume; because a freshly created named volume is root-owned, initialize it for the non-root `geo` user (pinned UID/GID 10001 in the image) before the first run — for example `docker run --rm -v gtm-geo-render-evidence:/evidence busybox chown -R 10001:10001 /evidence` — and verify write access with a one-shot dry run. Never mount the Docker socket, the whole host filesystem or private secrets into either container.
4. Confirm domain grant belongs to the tenant and is not expired/revoked; use a single job at a time. Operator CLI is only for trusted administrators, not HTTP clients. Capture approval, quotas and audit trail through the tenant-authenticated API in a follow-up integration.
5. Set environment values from approved inputs: `GEO_TENANT_ID`, `GEO_URL`, `GEO_TARGET_HOSTNAME` and `GEO_DATA_VOLUME_NAME`. Target hostname must equal the URL hostname; the egress proxy enforces the same host.

## Disposable CI network verification

The `scripts/smoke-geo-network-boundary.sh` probe creates and removes a throwaway isolated Docker bridge and a throwaway egress server. It checks that renderer-side direct connections to the bridge gateway, a public IPv4 address and cloud metadata are blocked, **while a TCP connection to the private egress proxy succeeds and an off-host CONNECT request is rejected with HTTP 403**. The positive check deliberately does not request a real website or issue any domain grant. Passing this test does not substitute for VPS-specific bridge/IPv6/firewall checks or a real verified-domain end-to-end trial.

## Intended manual pilot (after gates)

```bash
# Run from the repository root, after verifying firewall and sandbox configuration.
docker compose -p gtm-geo-renderer -f deploy/geo-renderer/docker-compose.yml config
docker compose -p gtm-geo-renderer -f deploy/geo-renderer/docker-compose.yml up \
  --build --abort-on-container-exit --exit-code-from renderer --force-recreate
docker compose -p gtm-geo-renderer -f deploy/geo-renderer/docker-compose.yml down
```

Never run the last command against the KayrosLab production Compose project. The renderer emits bounded JSON proof (`complete` or `render_incomplete`) to stdout and, when `GEO_RENDER_EVIDENCE_PATH` is set, appends the same record to the separate append-only evidence store with bounded per-tenant retention. A real end-to-end screenshot/report integration, queue, API authentication and retention implementation remain separate follow-up work. A blocked resource must not be silently scored as a successful render.
