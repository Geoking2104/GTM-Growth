# Common Crawl link samples (no paid provider)

Common Crawl publishes host graphs as reverse-host vertices and directed edges. See https://commoncrawl.org/blog/host--and-domain-level-web-graphs-september-october-and-november-2026 . Host graph compressed text files are several GiB; do not download all files on the shared production VPS. Run on a separate machine with available disk/bandwidth; no AWS Athena, no paid API. Review dataset terms and provenance before use. The graph contains resource links as well as hyperlinks and cannot provide anchors, page URLs or verified editorial backlinks.

Download only selected vertex and edge files (HTTPS public data.commoncrawl.org; use matching release), then run:

```sh
node scripts/common-crawl-link-sample.mjs --vertices vertices.txt.gz --edges edges.txt.gz --target example.com --target competitor.com --limit 1000 > links.tsv
```

Repeat --vertices and --edges for multiple supplied shards. Targets are exact hostnames in the graph, not suffix matches. The extractor scans local files, prints source-host TAB target-host, and reports scanned edge count, missing vertices and whether capped to stderr. Shards may be incomplete; never infer global absence. Import in Diagnose / Intent / Backlinks with source Common Crawl, release date and reference. Register rival hosts in project memory. No automatic contact discovery or publication. Explicit CRM record creation requires admin membership and an enabled CRM. No new provider or dependency.
