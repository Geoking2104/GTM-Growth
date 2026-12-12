import { expect, it } from "vitest";
import { draftRobotsRemediation, draftLlmsTxtRemediation, draftMetadataRemediation, draftSchemaRemediation, draftCmsContentRemediation, verifyRemediationDraft, evaluateRemediationPermission, evaluateRemediationReadback, evaluateRollbackReadiness, remediationAcceptance } from "../src/apply/remediation.js";
import { createPostApplyProposal, renderPost } from "../src/apply/post-proposal.js";

const robotsBody = "User-agent: *\nAllow: /\n";
it("drafts a robots.txt remediation that appends AI groups and reports blocked bots", () => {
  const draft = draftRobotsRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 200, before: robotsBody });
  expect(draft.domain).toBe("robots");
  expect(draft.mode).toBe("dry-run");
  expect(draft.target).toEqual({ kind: "robots", url: "https://example.com/robots.txt", path: "/robots.txt" });
  expect(draft.changed).toBe(true);
  expect(draft.after).toContain("User-agent: OAI-SearchBot");
  expect(draft.after).toContain("Sitemap: https://example.com/sitemap.xml");
  expect(draft.driftGuard).toEqual({ method: "observed-content-cas", stale: [], missing: [], inSync: null });
  expect(draft.executableVia).toBeNull();
  expect(verifyRemediationDraft(draft)).toBe(true);
  const blocked = draftRobotsRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 200, before: "User-agent: GPTBot\nDisallow: /\n" });
  expect(blocked.manualReview).toContain("Existing rule blocks GPTBot; no automatic override proposed.");
  expect(verifyRemediationDraft(blocked)).toBe(true);
  // A missing robots.txt is drafted from scratch, never from phantom content.
  const created = draftRobotsRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 404, before: "" });
  expect(created.before).toBe("");
  expect(verifyRemediationDraft(created)).toBe(true);
  expect(() => draftRobotsRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 404, before: robotsBody })).toThrow();
});
it("drafts an llms.txt remediation with explicit sitemap drift evidence", () => {
  const entries = [
    { url: "https://example.com/pricing", priority: 0.9, changefreq: null, lastmod: null },
    { url: "https://example.com/docs/start", priority: 0.8, changefreq: null, lastmod: null },
  ];
  const before = "# Example\n\n## Other\n\n- [Gone](https://example.com/gone)\n- [Pricing](https://example.com/pricing)\n";
  const draft = draftLlmsTxtRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 200, before, entries });
  expect(draft.domain).toBe("llms-txt");
  expect(draft.target).toEqual({ kind: "llms", url: "https://example.com/llms.txt", path: "/llms.txt" });
  expect(draft.driftGuard.method).toBe("llms-sitemap-drift");
  expect(draft.driftGuard.stale).toEqual(["https://example.com/gone"]);
  expect(draft.driftGuard.missing).toEqual(["https://example.com/docs/start"]);
  expect(draft.driftGuard.inSync).toBe(false);
  expect(draft.manualReview.some(note => note.includes("1 observed llms.txt links are no longer in the sitemap"))).toBe(true);
  expect(draft.after).toContain("https://example.com/docs/start");
  expect(verifyRemediationDraft(draft)).toBe(true);
  const missing = draftLlmsTxtRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 404, before: "", entries });
  expect(missing.driftGuard.inSync).toBe(false);
  expect(missing.manualReview).toContain("No llms.txt was observed; the draft creates one from the sitemap.");
  expect(verifyRemediationDraft(missing)).toBe(true);
});
it("drafts bounded page metadata with the report title rule as review evidence", () => {
  const pageHtml = '<html><head><title>Short</title></head><body><p>Hi</p></body></html>';
  const title = "Example pricing and product answers for teams";
  const description = "Pricing and product answers. ".repeat(6).slice(0, 155);
  const draft = draftMetadataRemediation({ tenantId: "acme", pageUrl: "https://example.com/pricing", pageHtml, title, description });
  expect(draft.domain).toBe("metadata");
  expect(draft.target).toEqual({ kind: "page-head", url: "https://example.com/pricing", path: "/pricing" });
  expect(draft.before).toBe("<title>Short</title>\n");
  expect(draft.after).toContain(`<title>${title}</title>`);
  expect(draft.after).toContain(`<meta name="description" content="${description}">`);
  expect(draft.manualReview).toEqual([]);
  expect(verifyRemediationDraft(draft)).toBe(true);
  const escaping = draftMetadataRemediation({ tenantId: "acme", pageUrl: "https://example.com/pricing", pageHtml, title, description: 'Says "hello" & more' });
  expect(escaping.after).toContain('content="Says &quot;hello&quot; &amp; more"');
  const shortTitle = draftMetadataRemediation({ tenantId: "acme", pageUrl: "https://example.com/pricing", pageHtml, title: "Hi", description });
  expect(shortTitle.manualReview).toContain("The proposed title is 2 characters; the report rule targets 20-60.");
  expect(() => draftMetadataRemediation({ tenantId: "acme", pageUrl: "https://example.com/pricing", pageHtml, title: "", description })).toThrow();
});
it("drafts a JSON-LD schema remediation for one exact page", () => {
  const pageHtml = '<html><head><script type="application/ld+json">{"@type":"WebSite"}</script></head><body></body></html>';
  const draft = draftSchemaRemediation({ tenantId: "acme", pageUrl: "https://example.com/about", pageHtml, options: { kind: "organization", name: "Example" } });
  expect(draft.domain).toBe("schema");
  expect(draft.target).toEqual({ kind: "page-schema", url: "https://example.com/about", path: "/about" });
  expect(draft.before).toContain('"WebSite"');
  expect(draft.after).toContain('"@type": "Organization"');
  expect(draft.after).toContain('"url": "https://example.com/about"');
  expect(draft.manualReview.some(note => note.includes("schema semantics remain the site owner's responsibility"))).toBe(true);
  expect(verifyRemediationDraft(draft)).toBe(true);
  expect(() => draftSchemaRemediation({ tenantId: "acme", pageUrl: "https://example.com/about", pageHtml, options: { kind: "faq", name: "Example" } })).toThrow();
});
it("wraps only a verified CMS post proposal as the executable cms-content draft", () => {
  const proposal = createPostApplyProposal({
    tenantId: "acme", siteUrl: "https://example.com", restType: "pages", postId: 7,
    observed: { text: renderPost("Old title", "Old content"), status: "200" },
    proposed: { text: renderPost("New title", "New content") },
  });
  const draft = draftCmsContentRemediation({ tenantId: "acme", proposal });
  expect(draft.domain).toBe("cms-content");
  expect(draft.executableVia).toBe("apply-post-v1");
  expect(draft.target.kind).toBe("wordpress-post");
  expect(draft.manualReview.some(note => note.includes("/apply/approve and /apply/execute"))).toBe(true);
  expect(verifyRemediationDraft(draft)).toBe(true);
  expect(() => draftCmsContentRemediation({ tenantId: "acme", proposal: { ...proposal, after: proposal.after + "x" } })).toThrow();
  expect(() => draftCmsContentRemediation({ tenantId: "globex", proposal })).toThrow();
});
it("refuses tampered drafts and enforces the deny-by-default permission policy", () => {
  const draft = draftRobotsRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 200, before: robotsBody });
  expect(verifyRemediationDraft({ ...draft, after: draft.after + "\n# tampered" })).toBe(false);
  expect(verifyRemediationDraft({ ...draft, tenantId: "globex" })).toBe(false);
  expect(verifyRemediationDraft({ ...draft, mode: "write" as never })).toBe(false);
  const grant = { hostname: "example.com", expiresAt: new Date(Date.now() + 60 * 60_000).toISOString() };
  const allowed = evaluateRemediationPermission(draft, { tenantId: "acme", actorId: "user-1", role: "editor", domainGrant: grant });
  expect(allowed.allowed).toBe(true);
  expect(allowed.publication).toBe("not-authorized-by-draft");
  expect(allowed.authorizationPath).toContain("encrypted pre-write backup");
  expect(evaluateRemediationPermission(draft, { tenantId: "acme", actorId: "user-1", role: "reader", domainGrant: grant }).allowed).toBe(false);
  expect(evaluateRemediationPermission(draft, { tenantId: "acme", actorId: "user-1", role: "editor", domainGrant: null }).reasons).toContain("A currently verified exact-host domain grant is required");
  expect(evaluateRemediationPermission(draft, { tenantId: "acme", actorId: "user-1", role: "editor", domainGrant: { hostname: "other.com", expiresAt: grant.expiresAt } }).reasons).toContain("Target is not under the verified exact host");
  expect(evaluateRemediationPermission(draft, { tenantId: "globex", actorId: "user-1", role: "admin", domainGrant: grant }).allowed).toBe(false);
  const expired = evaluateRemediationPermission(draft, { tenantId: "acme", actorId: "user-1", role: "editor", domainGrant: { hostname: "example.com", expiresAt: new Date(Date.now() - 1_000).toISOString() } });
  expect(expired.reasons).toContain("Verified domain grant is expired");
});
it("states readback and rollback acceptance explicitly", () => {
  expect(evaluateRemediationReadback({ proposedSha256: "a", observedSha256: "a" }).verdict).toBe("verified");
  expect(evaluateRemediationReadback({ proposedSha256: "a", observedSha256: "b" }).verdict).toBe("to_verify");
  expect(evaluateRemediationReadback({ proposedSha256: "a", observedSha256: null }).verdict).toBe("uncertain");
  expect(evaluateRollbackReadiness({ snapshotSha256: "s", liveSha256: "s", writtenSha256: "w" }).verdict).toBe("already-restored");
  expect(evaluateRollbackReadiness({ snapshotSha256: "s", liveSha256: "w", writtenSha256: "w" }).verdict).toBe("restorable");
  expect(evaluateRollbackReadiness({ snapshotSha256: "s", liveSha256: "x", writtenSha256: "w" }).verdict).toBe("conflict");
  expect(evaluateRollbackReadiness({ snapshotSha256: "s", liveSha256: null, writtenSha256: "w" }).verdict).toBe("uncertain");
  const draft = draftRobotsRemediation({ tenantId: "acme", siteUrl: "https://example.com", observedStatus: 200, before: robotsBody });
  const acceptance = remediationAcceptance(draft);
  expect(acceptance.preview).toBe("bounded unified diff, dry-run only");
  expect(acceptance.directPublication).toBe("never without separate authorization");
  expect(acceptance.rollback).toContain("never clobbered");
  expect(acceptance.executableVia).toBeNull();
});
