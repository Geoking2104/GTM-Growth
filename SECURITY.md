# Security policy

## Supported versions

Only the latest released version of GTM Growth receives security fixes.
Verify the exact live SHA against the
[release evidence](docs/journey/CAPABILITIES.md#release-evidence) before
assuming a version is deployed.

## Reporting a vulnerability

Report privately to **contact@kayroslab.com** with `[security]` in the
subject. Include reproduction steps, affected component (console, API, MCP,
workers, deploy) and, if known, the commit SHA. Do not open a public issue
for suspected vulnerabilities.

You should receive an acknowledgement within a few business days. Fixes are
released after verification through the standard release gate
(`docs/product/GTM-GROWTH-MASTER-SPECIFICATION.md` §9.4).

## Scope notes

- Tenant isolation, authorization on every private route, and secret
  handling (rotation, redacted logs) are covered by workstream T03.
- Reports about third-party services hosted alongside GTM Growth should go
  to the relevant provider.
