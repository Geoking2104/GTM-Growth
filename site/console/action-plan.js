const priority = { critical: 0, high: 1, medium: 2, low: 3 };
export function rankedActions(actions) {
  return [...actions].sort(
    (a, b) => priority[a.priority] - priority[b.priority] || (b.points ?? 0) - (a.points ?? 0)
  );
}
export function projectedScore(audit, count) {
  const points = rankedActions(audit.recommendations)
    .slice(0, count)
    .reduce((sum, a) => sum + a.points, 0);
  return Math.min(100, audit.score + points);
}

export const reviewers = {
  seo: { fr: "Responsable du site", en: "Site owner" },
  geo: { fr: "Responsable du site", en: "Site owner" },
  ai: { fr: "Direction marketing", en: "Marketing lead" },
  crm: { fr: "Responsable CRM", en: "CRM lead" },
  social: { fr: "Resp. communication", en: "Communications lead" },
  sms: { fr: "Référent vie privée", en: "Privacy lead" },
};

const firstWeek = { critical: 1, high: 1, medium: 2, low: 3 };
const duration = { low: 1, medium: 2, high: 3 };

export function proposedWindow(action) {
  const start = firstWeek[action.priority];
  return [start, Math.min(4, start + duration[action.effort] - 1)];
}

const geoRoles = {
  blockers: ["seo", "Technical team"],
  meta: ["seo", "SEO team"],
  signals: ["seo", "SEO team"],
  content: ["geo", "Content team"],
  llms: ["geo", "Content team"],
  schema: ["geo", "Technical team"],
  brand_entity: ["geo", "Brand team"],
  robots: ["geo", "Technical team"],
  ai_discovery: ["ai", "Technical team"],
};

export function geoPlanActions(recommendations, checks = []) {
  const evidence = new Map(checks.map(check => [check.id, check.evidence]));
  return rankedActions(recommendations).map((row) => {
    const [channel, owner] = geoRoles[row.category];
    return {
      channel,
      owner,
      title: row.checkId + " · " + row.action,
      evidence: evidence.get(row.checkId),
      priority: row.priority,
      effort: "medium",
      conditional: false,
    };
  });
}

// Public snapshots have no campaign settings or verified contact names.
// Include the requested SMS channel as a conditional planning step only.
export function smsOption(fr) {
  return {
    channel: "sms",
    owner: fr ? "Équipe CRM" : "CRM team",
    priority: "low",
    effort: "medium",
    conditional: true,
    title: fr
      ? "Si le SMS est retenu, vérifier les consentements et faire valider le message pilote."
      : "If SMS is selected, check opt-ins and approve the pilot message.",
  };
}

/** Shared channel and week order for the online calendar, PDF and Markdown. */
export function channelPlanGroups(actions, language) {
  const rows = [...actions, smsOption(language === "fr")];
  return Object.keys(reviewers).map(channel => ({
    channel,
    rows: rows.filter(row => row.channel === channel)
      .sort((a, b) => proposedWindow(a)[0] - proposedWindow(b)[0]),
  })).filter(group => group.rows.length);
}
