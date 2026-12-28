# Self-serve workspace creation and agency distribution (C01 / C02)

## Self-serve workspace

A signed-in account with no tenant still receives `403` on `GET /api/console/me`
(`Ce compte n'est rattaché à aucun tenant actif.`). The console keeps the
"Compte créé · espace en attente" state and adds a creation panel when the
server allows it.

| Route | Purpose |
| --- | --- |
| `GET /api/onboarding/workspace` | Availability (`enabled`, `reason`) and the caller's own workspace state. Requires a valid OIDC bearer token, no tenant. |
| `POST /api/onboarding/workspace` | Body `{ name, usageType?: "company" \| "agency" }`. Creates or resumes the caller's workspace. |

| Variable | Meaning |
| --- | --- |
| `SELF_SERVE_WORKSPACE_ENABLED` | `true` opens self-serve creation. Default: off, the e-mail activation request stays the only path. |
| `KEYCLOAK_INTERNAL_URL`, `KEYCLOAK_ADMIN_CLIENT_ID`, `KEYCLOAK_ADMIN_CLIENT_SECRET`, `KEYCLOAK_ADMIN_REALM` | Existing provisioner credentials. If missing, the API answers `503` with `provisioner_unconfigured`. |
| `CONSOLE_DOMAIN` | Console domain used for the tenant subdomain redirect (default `gtm.kayroslab.com`). |
| `SELF_SERVE_ALLOWED_ORIGIN` | Optional extra browser origin allowed to post (for example a preview origin). |
| `SELF_SERVE_DATA_PATH` | SQLite mapping subject → tenant (default next to `TENANTS_PATH`). |

Guarantees:

- The verified e-mail (`email_verified`) is required. The existing Keycloak user is attached; no second account is created.
- One workspace per subject. A failed attempt is resumed with the same tenant id.
- No website domain is authorized and the account e-mail domain is never stored as a tenant e-mail domain.
- New workspaces are not enrolled in `BILLING_CLOUD_TENANTS` and no payment is started.
- Browser origins must be HTTPS on the console domain or a tenant subdomain. Five attempts per subject per hour.
- The current access token does not contain the new organization claims, so the console asks the user to sign in again.

## Agency distribution (C02.01)

The Portfolio view adds project templates (tenant-scoped, versioned, admin write),
links to branding settings and workspace access invitations, and a read-only
approval and collaboration history.

| Route (POST, console tenancy) | Purpose |
| --- | --- |
| `/api/console/decision/agency/templates/list` | List templates of the selected tenant. |
| `/api/console/decision/agency/templates/save` | Create or update a template (tenant-admin). |
| `/api/console/decision/agency/templates/delete` | Delete a template (tenant-admin). |
| `/api/console/decision/agency/approvals/history` | Reviews with proposal and decision actors, plus collaboration log. |

Access requires an explicit membership of the selected tenant; platform admins
without membership are refused.
