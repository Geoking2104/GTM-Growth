# Technical SEO health — initial increment

Independent of GEO v2 and its approved 42 controls. The new Site Audit Pro method stores 64 versioned rule outcomes per page (including six cross-page hreflang checks and nine deliberately unmeasured browser/TLS/cookie/manual validation rules). No new network access, package dependency or paid provider. The existing verified-host DNS-pinned crawler, robots restrictions, membership, leases, budgets and grant rechecks remain. Old jobs retain their original method; create new jobs for new measurements. Raw markup, cookie values, resource URL parameters and header contents are not persisted by these rules. Static HTML is bounded to 1 MiB and 10,000 nodes, malformed/oversized or unmeasured inputs are unknown. Static accessibility and security signals are screening heuristics, not accessibility conformance or security certification. Image dimensions may be provided by CSS; HSTS and framing are contextual. Noindex is a review signal; intentional noindex must not be blindly changed.

Technical health is an unweighted pass rate among measured applicable checks. Coverage is measured / (measured + unknown); non-applicable checks are separate. No score when nothing is measured. Incomplete crawl coverage is separate from rule coverage. Choose required rule IDs for two completed same-version/scope snapshots. Missing pages or changed applicability block the gate; capped crawls cannot pass. It never deploys or modifies websites. CI enforcement on actual release URLs remains future work; the current gate is a local callable evaluator and console/MCP workflow.

Next: browser-isolated accessibility (axe-core license and dependency review), per-asset runtime performance, trusted browser-result ingestion, sitemap and canonical graph, custom checks, durable workers, report integration and production acceptance of the 34-skill catalogue. No source from an external auditor is bundled. See [Site Audit Pro](SITE-AUDIT-PRO.md) and [MCP tools](../mcp/TOOLS.md).

## International SEO and offline rendering

Six new rules compare same-origin alternate declarations from pages actually fetched: conflicts, self-reference, reciprocal links, noindex, self-canonical target and primary-language agreement. External, query-bearing, incomplete and unfetched targets are not followed or retained; they prevent a definitive pass. The bounded evidence stores up to 32 alternates per page. Regional/script agreement remains manual. Cross-page outcomes update as the crawl progresses. The method is versioned; older samples cannot pass a gate using the new method.

The operator-only offline browser worker reuses the existing networkless snapshot replay. It returns field-name differences for title, description, canonical, robots, text, link sets and structured data, comparing captured HTML against a desktop render and desktop against mobile. Fixed viewports are 1366×768 and 390×844; blocked or incomplete resources invalidate comparisons. No raw HTML or sensitive attribute values appear in its result. These are strict differences, not search-engine verdicts. The snapshot hash verifies consistency, not trust or ownership. Do not expose this worker via HTTP or accept a customer-uploaded result as verified evidence.

Run only after the existing [renderer isolation gates](../../deploy/geo-renderer/README.md) are met, using a trusted capture on a verified domain and a reviewed local renderer image. Example (repository root):

```bash
docker run --rm -i --network none --read-only --tmpfs /tmp:rw,nosuid,size=256m --shm-size 256m --security-opt seccomp=deploy/geo-renderer/seccomp_profile.json -e HOME=/tmp --cap-drop ALL --security-opt=no-new-privileges gtm-geo-renderer-ci node dist/technical-seo/render-worker.js < snapshot.json
```

This is separate from retained console findings; no automated capture, production worker or trusted result ingestion is introduced. Contrast, keyboard, TLS/cookies and CWV remain unmeasured. No axe-core or other new dependency has been installed.

## Document performance, images and link graph

The v3 static method adds 15 rule contracts: five document/resource declaration hints, five image hints, and five observed-link checks. The page fetch stores elapsed wall time from the pinned fetch call (including DNS and full response), decoded UTF-8 HTML bytes, and observation date. Neither is browser TTFB, transfer size or Core Web Vitals. The offline operator worker additionally reports captured HTML/script decoded byte counts and manifest coverage. Uncaptured assets do not count as zero bytes. Optional existing PageSpeed/CrUX tools are separate lab/field sources. No new resource fetch or paid API.

Image checks cover declared width/height, alt length, src/srcset/picture, loading values and extension-based format review. Thresholds are screening heuristics. Actual encoding, image bytes, intrinsic size and runtime lazy loading are not measured. The graph derives distinct inbound sources, outgoing links and shortest observed paths from the entry URL; seeds are not assumed reachable. Same-origin base declarations are respected; query-bearing destinations, off-origin links and caps are excluded from the crawl. A partial graph cannot prove orphan status or excessive depth. Three hops, generic anchor wording and internal nofollow are review signals, not universal ranking requirements. The release gate blocks capped link samples. Older methods remain readable but require a new matched v3 sample pair for these checks.

## Trust, HTML and custom acceptance

The v4 method adds six trust and seven HTML rules. Author/date/contact/about/privacy declarations are review signals, not verified expertise or legal compliance. Full standards-aware validation and verified editorial review are unknown. JSON-LD syntax is checked separately from schema semantics. The lightweight parser is not a normative validator.

At creation a tenant administrator can specify up to 12 immutable custom checks using a bilingual visual editor with bounded fields. Each check has a unique ID, path prefix, literal tag, optional whitelisted attribute (id/class/name/itemprop/role/type/rel), optional literal text, present/absent expectation and a required flag. No arbitrary CSS, regex, code, new network calls or value extraction. Do not enter credentials or sensitive literals. Only match counts and verdicts are retained per page; definitions remain in the tenant audit snapshot. A required rule is blocked if no scoped page is observed, a match fails, evidence is unknown or the crawl is partial. The scope fingerprint includes the exact rule set. Custom acceptance is separate from the technical health and GEO scores; a required custom failure blocks the explicit technical gate. This is a bounded first version, not an arbitrary selector engine or a CI deployment integration.

## Production release scope

The static verified crawl, 64 rule contracts, 34 specialist workflows, visual custom rule editor and technical Report Studio module are the release candidate. Browser-specific rules remain unknown in the retained crawl. The isolated offline renderer is operator-only and is not activated on OVH. A production browser queue, axe-core, real CWV and full normative HTML validation require separate instrument, license, VPS isolation and trusted-ingestion acceptance. No Docker socket or credentials are exposed to browser execution.

See the [release acceptance checklist](TECHNICAL-SEO-RELEASE.md) for the separation between static production readiness and the unactivated browser-worker release.
