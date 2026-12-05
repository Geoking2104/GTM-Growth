# Technical SEO health — initial increment

Independent of GEO v2 and its approved 42 controls. The new Site Audit Pro method stores 36 versioned rule outcomes per page (including six cross-page hreflang checks and seven deliberately unmeasured browser/TLS/cookie rules). No new network access, package dependency or paid provider. The existing verified-host DNS-pinned crawler, robots restrictions, membership, leases, budgets and grant rechecks remain. Old jobs retain their original method; create new jobs for new measurements. Raw markup, cookie values, resource URL parameters and header contents are not persisted by these rules. Static HTML is bounded to 1 MiB and 10,000 nodes, malformed/oversized or unmeasured inputs are unknown. Static accessibility and security signals are screening heuristics, not accessibility conformance or security certification. Image dimensions may be provided by CSS; HSTS and framing are contextual. Noindex is a review signal; intentional noindex must not be blindly changed.

Technical health is an unweighted pass rate among measured applicable checks. Coverage is measured / (measured + unknown); non-applicable checks are separate. No score when nothing is measured. Incomplete crawl coverage is separate from rule coverage. Choose required rule IDs for two completed same-version/scope snapshots. Missing pages or changed applicability block the gate; capped crawls cannot pass. It never deploys or modifies websites. CI enforcement on actual release URLs remains future work; the current gate is a local callable evaluator and console/MCP workflow.

Next: browser-isolated accessibility (axe-core license and dependency review), per-asset performance, trusted browser-result ingestion, sitemap and canonical graph, custom checks, durable workers, report integration and the six remaining specialist skills. No source from an external auditor is bundled. See [Site Audit Pro](SITE-AUDIT-PRO.md) and [MCP tools](../mcp/TOOLS.md).

## International SEO and offline rendering

Six new rules compare same-origin alternate declarations from pages actually fetched: conflicts, self-reference, reciprocal links, noindex, self-canonical target and primary-language agreement. External, query-bearing, incomplete and unfetched targets are not followed or retained; they prevent a definitive pass. The bounded evidence stores up to 32 alternates per page. Regional/script agreement remains manual. Cross-page outcomes update as the crawl progresses. The method is versioned; v1 samples cannot be compared to v2.

The operator-only offline browser worker reuses the existing networkless snapshot replay. It returns field-name differences for title, description, canonical, robots, text, link sets and structured data, comparing captured HTML against a desktop render and desktop against mobile. Fixed viewports are 1366×768 and 390×844; blocked or incomplete resources invalidate comparisons. No raw HTML or sensitive attribute values appear in its result. These are strict differences, not search-engine verdicts. The snapshot hash verifies consistency, not trust or ownership. Do not expose this worker via HTTP or accept a customer-uploaded result as verified evidence.

Run only after the existing [renderer isolation gates](../../deploy/geo-renderer/README.md) are met, using a trusted capture on a verified domain and a reviewed local renderer image. Example (repository root):

```bash
docker run --rm -i --network none --read-only --tmpfs /tmp:rw,nosuid,size=256m --shm-size 256m --security-opt seccomp=deploy/geo-renderer/seccomp_profile.json -e HOME=/tmp --cap-drop ALL --security-opt=no-new-privileges gtm-geo-renderer-ci node dist/technical-seo/render-worker.js < snapshot.json
```

This is separate from retained console findings; no automated capture, production worker or trusted result ingestion is introduced. Contrast, keyboard, TLS/cookies and CWV remain unmeasured. No axe-core or other new dependency has been installed.
