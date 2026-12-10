import { z } from "zod";
import type { ToolDefinition } from "./index.js";
import { strict } from "./schema.js";
import { success, fail } from "./response.js";
import { currentMcpAuth, hasScope, MCP_READ_SCOPES } from "../mcp/context.js";
import { readStudioForTenant } from "../report/studio.js";
import { reportSnapshot } from "../report/snapshot.js";

/** Only an OAuth user with an explicit, current tenant membership may read a
 * report snapshot: no static token, no platform enumeration, no agent
 * impersonation — the same boundary as the free-seo reads. */
function memberRevision(id: string, revision: number) {
  const auth = currentMcpAuth(), tenant = auth?.tenant;
  if (auth?.mode !== "oauth" || !tenant || auth.platformAdmin || !hasScope(auth, MCP_READ_SCOPES) || !auth.sub || auth.sub.startsWith("service-account-")) throw Error("REPORT_SNAPSHOT_MEMBER_OAUTH_REQUIRED");
  if (!auth.memberships.some(m => m.id === tenant.id)) throw Error("REPORT_SNAPSHOT_MEMBER_OAUTH_REQUIRED");
  return readStudioForTenant(tenant, id, revision);
}

/** U04.01 — the MCP surface of the single immutable snapshot: the same
 * canonical projection the HTML, PDF, Markdown and client portal exports
 * derive from, digest included. Read-only. */
export const reportSnapshotTools: ToolDefinition[] = [
  {
    name: "report_studio.snapshot",
    description: "Read the canonical immutable snapshot of one Report Studio revision: the executive first page (U04.02 — main action, top three priorities, grouped corrections, GEO control statuses, missing sources), the paginated contents structure (U04.04 — table of contents, grouped workstreams, retained evidence, competitive context, measurement plan), findings, figures, action plan, locale, revision and references with the content digest — identical across the HTML, PDF, Markdown and client portal exports. Member OAuth only.",
    schema: strict({ id: z.string().uuid(), revision: z.number().int().positive() }),
    handler: async (args) => {
      try {
        return success(reportSnapshot(args.id, memberRevision(args.id, args.revision)));
      } catch (err) { return fail(err); }
    },
  },
];
