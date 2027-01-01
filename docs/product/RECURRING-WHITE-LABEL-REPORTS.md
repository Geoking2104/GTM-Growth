# Recurring white-label reports (C02.02)

Report Studio gains a "Rapports récurrents en marque blanche" panel.

## Console routes (POST, tenant membership required)

| Route | Who | Purpose |
| --- | --- | --- |
| `/api/console/decision/recurring-reports/list` | member | Schedules, recent runs and capability flags. Recipient addresses are returned to administrators only. |
| `/api/console/decision/recurring-reports/save` | admin | Create or update a schedule (optimistic `revision`). |
| `/api/console/decision/recurring-reports/pause` / `resume` | admin | Pause or resume. |
| `/api/console/decision/recurring-reports/delete` | admin | Delete a schedule, its runs and artifacts (`confirmed: true`). |
| `/api/console/decision/recurring-reports/preview` | member | Render the latest version of a source report, optionally white-labelled. |
| `/api/console/decision/recurring-reports/send-now` | admin | Generate and deliver immediately (`confirmed: true`). |
| `/api/console/decision/recurring-reports/retry` | admin | Retry a failed, partial or undelivered run, at most 3 attempts. |
| `/api/console/decision/recurring-reports/history` | member | Run history with status, version, digest and source freshness. |
| `/api/console/decision/recurring-reports/download` | member | Download the stored artifact of one run. |

Public self-service unsubscribe: `GET /api/recurring-reports/unsubscribe?token=…` shows a confirmation form, `POST` records the withdrawal. Tokens are HMAC signed and bound to tenant, schedule and recipient digest.

## Behaviour

- A schedule pins one Report Studio report of the same workspace. Each run renders the latest saved version with the canonical renderer and records the version, snapshot digest and source freshness.
- Cadence: weekly, every two weeks or monthly (day 1 to 28), at a local time in an explicit IANA timezone.
- White label: agency name, optional tagline, accent colour and custom footer. The house GTM Growth name, tagline and growth mark are removed. Remote logos are not embedded, so exports stay self-contained.
- Recipients (10 max) are sealed with AES-256-GCM. Unsubscribed recipients are skipped.
- Delivery uses the existing strict-TLS report SMTP sender. Without SMTP, the run is stored as `delivery_unavailable` and stays downloadable in the console.
- Scheduled occurrences are idempotent: the next run time is advanced before execution and each occurrence has a unique run key.

## Configuration

| Variable | Meaning |
| --- | --- |
| `RECURRING_REPORTS_ENABLED` | `true` starts the scheduler. Default off. Manual runs remain available. |
| `REPORT_ACCESS_SECRET` | At least 32 characters. Seals recipients and signs unsubscribe links. |
| `REPORT_SMTP_HOST`, `REPORT_SMTP_PORT`, `REPORT_SMTP_USER`, `REPORT_SMTP_PASSWORD`, `REPORT_SMTP_FROM`, `REPORT_PUBLIC_ORIGIN` | Existing report SMTP settings used for delivery and unsubscribe links. |
| `RECURRING_REPORTS_PATH` | SQLite file (default next to the decision store). |
