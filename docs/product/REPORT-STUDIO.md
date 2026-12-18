# Report Studio pilot

Open Cockpit / Exportable reports. An administrator can create a FR or EN reusable template with selected local modules (retained query/page evidence, imported rank history, verified crawl progress, retained GEO diagnosis snapshots) and optional white-label name/color. Generate a report explicitly; no API call, live crawl, AI collection, publication or invitation is triggered. Add a declared executive summary and a proposed action schedule with channel, responsible person, start/end dates and acceptance criterion. Export the exact saved revision to HTML, Markdown or PDF using local PDFKit. HTML contains a simple Gantt and no scripts or remote assets; PDF contains equivalent timeline bars and evidence rows. Reports are private to the member workspace; no public links yet. The public email-gated 360° reports and their existing exports remain unchanged.

Limits: 20 templates, 10 reports, 5 revisions per report, 100 displayed rows per section, 20 actions and the existing decision-store size cap. Missing evidence is labelled unavailable. No cross-client aggregation, no totals across mixed query/page impressions, no invented metrics. Rank cohorts and search periods retain their recorded scope; initial UI uses the latest retained period and default cohort. Older revisions are immutable. Changes to domain or search-property scope revoke access to prior snapshots; historical audit sections are refused if their verified-domain access is no longer available. Admin deletion removes all revisions of a report. Remaining: richer module/KPI selector including full GA4 and CRM totals; individual row selection; logos, full report layout parity, authenticated agency sharing, browser QA and deployment acceptance.

## Technical SEO health module

Select a retained verified audit by ID. The immutable revision includes observation date, exact rule version, measured pass rate, coverage, verdict counts, partial-sample state, custom acceptance status and up to 100 rows (summary, prioritized failed and unknown findings). The same rows and limits apply to all exports and optional agency shares. Revoking ownership or deleting the exact audit denies subsequent access to that revision. No fresh crawl or browser launch occurs. Unknown findings are never treated as passes. The module remains separate from GEO. Older report templates continue to work.

## Client dashboard and social reporting

In Report Studio, an administrator can opt into three additional modules before saving a template. Review the selected evidence before sharing a revision. Anyone authorised to open that revision sees its saved indicators.

- **SNS** uses the last 28 complete UTC days of retained post observations and Postiz series. Import statistics for the correct account and publication first. Each row keeps its own scope. CTR and engagement use impressions as the denominator. Missing values are unknown and audiences are never added across platforms.
- **Competitors** uses the latest retained ranking window in each active panel. Compare positions only within one query and cohort.
- **AI engines** uses the latest saved panel, grouped by source and brand. Mentions exclude rejected matches. Domain citations use only answers with citation metadata. Raw prompts and answers are excluded.

The dashboard previews the first displayed observation and row coverage for each selected module. The closing checklist groups planned work by channel. Use **Copy actions for my AI** to copy the selected revision without sending it to a model. Review the text before sharing it with a third party. HTML, Markdown and PDF also contain this checklist.

Cloud-enrolled workspaces use the existing subscription, grace period, membership and quota checks. Self-hosting is unchanged. The public free report has no access to these private modules.
