/* Pre-approved action catalog console panel (R11): the governed one-click
 * surface. Members read the catalog and their tenant's operations; proposal,
 * approval, one-click execution, cancellation and reconciliation are
 * tenant-admin acts. Every gesture renders the audit trail the routes return:
 * proposal → approval bound to the exact terms digest → atomic claim →
 * outcome, one journal event per step. Anything outside the catalog keeps its
 * module-level human confirmation: this panel never offers it, and says so. */
import { el } from "./render.js";
import { LANG } from "./i18n.js";
const L = (fr, en) => LANG === "fr" ? fr : en;
const button = (text, callback) => { const b = el("button", "btn btn-small", text); b.type = "button"; b.onclick = callback; return b; };
const dash = (value) => value === null || value === undefined ? "—" : String(value);

const STATE_LABELS = {
  fr: { proposed: "proposée", approved: "approuvée", executing: "en exécution", reconciling: "en réconciliation", succeeded: "réussie", failed: "échouée", cancelled: "annulée" },
  en: { proposed: "proposed", approved: "approved", executing: "executing", reconciling: "reconciling", succeeded: "succeeded", failed: "failed", cancelled: "cancelled" },
};
const stateLabel = (state) => (STATE_LABELS[LANG === "fr" ? "fr" : "en"][state] ?? dash(state));
const originLabel = (origin) =>
  origin === "pap"
    ? L("agent PAP (proposition)", "PAP agent (proposal)")
    : origin === "console" ? L("console", "console") : dash(origin);
const when = (ms) => Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "—";

export function renderOpsActions({ api, me }) {
  const box = el("section", "app-strip ops-actions");
  const admin = me?.platformAdmin || me?.role === "tenant-admin";
  const content = el("div");
  const message = el("p", "c-note"); message.setAttribute("role", "status");
  box.append(
    el("h3", "", L("Catalogue d'actions pré-approuvées", "Pre-approved action catalog")),
    el("p", "c-note", L("Trois actions seulement sont éligibles à l'exécution en un clic : soumission IndexNow, génération de brouillon, envoi d'un suivi de rapport dû. Un clic enchaîne approbation (liée aux termes exacts) puis exécution à claim atomique, avec une piste d'audit journalisée à chaque étape. Aucune autre écriture externe (robots/meta, WordPress, GBP, CRM, réseaux sociaux) n'entre jamais dans ce catalogue : elle garde sa confirmation humaine dans son module.", "Only three actions are eligible for one-click execution: IndexNow submission, draft generation, dispatch of a due report follow-up. One click chains approval (bound to the exact terms) then an atomic-claim execution, with a journaled audit trail at every step. No other external write (robots/meta, WordPress, GBP, CRM, social) ever enters this catalog: it keeps its human confirmation in its own module.")),
    content, message,
  );

  /* Catalog: version, eligible actions, explicit exclusions. Every member. */
  const catalogBox = el("div");
  catalogBox.append(el("h4", "", L("Catalogue", "Catalog")), el("p", "c-note", L("Chargement…", "Loading…")));

  /* Propose form: tenant-admin only, strict catalog terms. */
  const actionSelect = el("select");
  for (const [value, text] of [
    ["indexnow.submit", L("Soumission IndexNow", "IndexNow submission")],
    ["draft.generate", L("Génération de brouillon", "Draft generation")],
    ["report.dispatch", L("Envoi d'un suivi de rapport dû", "Dispatch of a due report follow-up")],
  ]) { const o = el("option", "", text); o.value = value; o.selected = value === "indexnow.submit"; actionSelect.append(o); }
  actionSelect.setAttribute("aria-label", L("Action à proposer", "Action to propose"));
  const termsInput = el("textarea"); termsInput.rows = 4; termsInput.style.width = "100%";
  termsInput.placeholder = L('Termes exacts en JSON, ex. {"host":"exemple.fr","key":"…","urls":["https://exemple.fr/page"]}', 'Exact terms as JSON, e.g. {"host":"example.com","key":"…","urls":["https://example.com/page"]}');
  termsInput.setAttribute("aria-label", L("Termes de l'opération (JSON strict du catalogue)", "Operation terms (strict catalog JSON)"));
  const proposeButton = button(L("Proposer", "Propose"), async () => {
    message.textContent = L("Proposition en cours…", "Proposing…");
    let terms;
    try { terms = JSON.parse(termsInput.value); }
    catch { message.textContent = L("Termes invalides : JSON attendu (contrat strict du catalogue).", "Invalid terms: JSON expected (strict catalog contract)."); return; }
    const result = await gesture("/actions/propose", { action: actionSelect.value, terms });
    if (result) message.textContent = L("Opération proposée. Approuvez puis exécutez en un clic quand vous relisez les termes.", "Operation proposed. Approve then run the one-click execution once you reviewed the terms.");
  });
  const proposeBox = el("div");
  proposeBox.append(
    el("h4", "", L("Proposer une opération", "Propose an operation")),
    el("p", "c-note", L("Les termes sont validés strictement par le catalogue (bornes, grammaire, domaine enregistré pour IndexNow) ; la proposition expire après 72 h.", "Terms are strictly validated by the catalog (bounds, grammar, registered domain for IndexNow); the proposal expires after 72 h.")),
  );
  if (admin) {
    const row = el("p");
    row.append(actionSelect, document.createTextNode(" "), proposeButton);
    proposeBox.append(termsInput, row);
  } else {
    proposeBox.append(el("p", "c-note", L("Seuls les administrateurs du client peuvent proposer, approuver, exécuter ou résoudre une opération.", "Only tenant administrators can propose, approve, execute or resolve an operation.")));
  }

  /* Operations ledger + admin gestures + the audit trail of the last gesture. */
  const operationsBox = el("div");
  operationsBox.append(el("h4", "", L("Opérations du client", "Tenant operations")), el("p", "c-note", L("Chargement…", "Loading…")));
  const auditBox = el("details");
  const auditSummary = el("summary", "", L("Piste d'audit de la dernière action", "Audit trail of the last gesture"));
  const auditList = el("div");
  auditBox.append(auditSummary, auditList);
  const auditOf = (events, operationId) => {
    auditList.replaceChildren();
    if (!events?.length) { auditList.append(el("p", "c-note", L("Aucun évènement journalisé pour ce geste.", "No journaled event for this gesture."))); return; }
    const table = el("table", "c-table");
    const head = el("tr");
    for (const h of [L("Quand", "When"), L("Évènement", "Event"), L("Acteur", "Actor"), L("Détail", "Detail")]) head.append(el("th", "", h));
    table.append(head);
    for (const e of events) {
      const tr = el("tr");
      tr.append(el("td", "", when(e.occurredAt)), el("td", "", dash(e.event)), el("td", "", dash(e.actor)), el("td", "", dash(e.detail)));
      table.append(tr);
    }
    auditSummary.textContent = `${L("Piste d'audit", "Audit trail")} · ${dash(operationId)} (${events.length})`;
    auditList.append(table);
  };

  const operationRow = (op) => {
    const tr = el("tr");
    const cells = [
      dash(op.id).slice(0, 13) + "…",
      dash(op.action),
      stateLabel(op.state),
      originLabel(op.origin),
      when(op.createdAt),
      dash(op.attempts),
    ];
    for (const c of cells) tr.append(el("td", "", String(c)));
    if (admin) {
      const act = el("td");
      if (op.state === "proposed" || op.state === "approved") {
        act.append(
          button(L("Exécuter (un clic)", "Run (one click)"), async () => {
            message.textContent = L("Approbation puis exécution en cours…", "Approving then executing…");
            const result = await gesture("/actions/execute", { operationId: op.id, approve: true });
            if (result?.note) message.textContent = result.note;
          }),
          document.createTextNode(" "),
          button(L("Annuler", "Cancel"), async () => { await gesture("/actions/cancel", { operationId: op.id }); }),
        );
      }
      if (op.state === "reconciling") {
        const outcome = el("select");
        for (const [value, text] of [["succeeded", L("réussie (vérifiée)", "succeeded (verified)")], ["failed", L("échouée (vérifiée)", "failed (verified)")]]) { const o = el("option", "", text); o.value = value; o.selected = value === "succeeded"; outcome.append(o); }
        const detail = el("input"); detail.size = 20; detail.placeholder = L("vérification externe", "external verification");
        act.append(outcome, document.createTextNode(" "), detail, document.createTextNode(" "), button(L("Résoudre", "Resolve"), async () => {
          await gesture("/actions/resolve", { operationId: op.id, outcome: outcome.value, detail: detail.value });
        }));
      }
      tr.append(act);
    }
    return tr;
  };

  let operationsCache = [];
  const renderOperations = (operations) => {
    operationsCache = operations ?? [];
    operationsBox.replaceChildren(
      el("h4", "", L("Opérations du client", "Tenant operations")),
      operationsCache.length
        ? (() => {
            const table = el("table", "c-table"); const head = el("tr");
            for (const h of [L("N°", "No."), L("Action", "Action"), L("État", "State"), L("Origine", "Origin"), L("Créée le", "Created"), L("Tentatives", "Attempts"), ...(admin ? [L("Gestes (admin)", "Gestures (admin)")] : [])]) head.append(el("th", "", h));
            table.append(head);
            for (const op of operationsCache) table.append(operationRow(op));
            return table;
          })()
        : el("p", "c-note", L("Aucune opération dans le registre du client pour le moment.", "No operation in this tenant's ledger yet.")),
    );
  };

  /* One wired gesture: call the route, refresh the ledger, show the audit trail. */
  const gesture = async (route, body) => {
    try {
      const result = await api(route, body);
      const operations = await api("/actions/operations", {});
      renderOperations(operations.operations ?? []);
      if (Array.isArray(result?.auditTrail)) auditOf(result.auditTrail, result.operation?.id ?? body.operationId ?? "");
      if (result?.note) message.textContent = result.note;
      if (result?.replay) message.textContent = result.note ?? message.textContent;
      return result;
    } catch (error) {
      message.textContent = error.message;
      return null;
    }
  };

  const load = async () => {
    try {
      const catalog = await api("/actions/catalog", {});
      catalogBox.replaceChildren(
        el("h4", "", L("Catalogue", "Catalog")),
        el("p", "c-note", `${L("Version du catalogue", "Catalog version")} : ${dash(catalog.version)} · ${dash(catalog.actions?.length ?? 0)} ${L("actions éligibles", "eligible actions")}`),
        (() => {
          const table = el("table", "c-table"); const head = el("tr");
          for (const h of [L("Action", "Action"), L("Terme du contrat / effet", "Contract terms / effect")]) head.append(el("th", "", h));
          table.append(head);
          for (const a of catalog.actions ?? []) {
            const tr = el("tr");
            tr.append(el("td", "", `${dash(a.id)} (${dash(a.version)})`), el("td", "", dash(a.title?.[LANG === "fr" ? "fr" : "en"] ?? a.title) + " · " + dash(a.summary?.[LANG === "fr" ? "fr" : "en"] ?? a.summary)));
            table.append(tr);
          }
          return table;
        })(),
        el("p", "c-note", `${L("Jamais éligibles, sans exception ni contournement", "Never eligible, no exception and no bypass")} : ${(catalog.excluded ?? []).map((w) => dash(w.id)).join(", ")}`),
      );
    } catch (error) { catalogBox.replaceChildren(el("h4", "", L("Catalogue", "Catalog")), el("p", "c-note", error.message)); }
    try {
      const operations = await api("/actions/operations", {});
      renderOperations(operations.operations ?? []);
    } catch (error) { operationsBox.replaceChildren(el("h4", "", L("Opérations du client", "Tenant operations")), el("p", "c-note", error.message)); }
  };
  /* U03.01 + U03.02 — Unified action registry: one versioned model, one ID per
   * logical action, now with honest prioritization (impact, effort,
   * confidence, deadline, dependencies), explicit unknowns, channel/role/
   * state filters and recorded manual overrides (admin). Still read-only:
   * nothing is proposed, approved or executed from the registry. */
  const filterChannel = el("select"), filterOwner = el("select"), filterStatus = el("select"), sortMode = el("select"), viewMode = el("select");
  /* Selects are filled through the option `selected` flag (the pattern the
   * propose form uses): linkedom exposes a value getter with no setter, so
   * assigning select.value would throw in strict-mode modules. */
  for (const [value, label] of [["priority", L("Priorité (impact × confiance ÷ effort)", "Priority (impact × confidence ÷ effort)")], ["deadline", L("Échéance", "Deadline")]]) { const o = el("option", "", label); o.value = value; o.selected = value === "priority"; sortMode.append(o); }
  for (const [value, label] of [["registry", L("Registre (tableau)", "Registry (table)")], ["backlog", L("Backlog", "Backlog")], ["kanban", L("Kanban", "Kanban")], ["gantt", L("Gantt multicanal", "Multichannel Gantt")], ["dependencies", L("Dépendances", "Dependencies")]]) { const o = el("option", "", label); o.value = value; o.selected = value === "registry"; viewMode.append(o); }
  filterChannel.setAttribute("aria-label", L("Filtrer par canal", "Filter by channel"));
  filterOwner.setAttribute("aria-label", L("Filtrer par responsable", "Filter by role"));
  filterStatus.setAttribute("aria-label", L("Filtrer par état", "Filter by state"));
  sortMode.setAttribute("aria-label", L("Trier le registre", "Sort the registry"));
  viewMode.setAttribute("aria-label", L("Choisir la vue", "Choose the view"));
  const filterBar = el("p");
  filterBar.append(filterChannel, document.createTextNode(" "), filterOwner, document.createTextNode(" "), filterStatus, document.createTextNode(" "), sortMode, document.createTextNode(" "), viewMode);
  const unifiedHeading = el("h4", "", L("Registre unifié des actions", "Unified action registry"));
  const unifiedIntro = el("p", "c-note", L("Constats d'audit, propositions du coach, actions de campagne, correctifs prévisualisés et opérations pré-approuvées partagent un modèle d'action unique et versionné : le même identifiant sur chaque écran et dans chaque export, avec les origines et le responsable conservés. Chaque action porte maintenant ses estimations (impact, effort, confiance, échéance), ses dépendances ouvertes et son rang dans la vue ; une estimation qu'aucune source ne fournit reste explicitement inconnue, jamais inventée. Lecture seule : rien n'est proposé, approuvé ni exécuté ici.", "Audit findings, coach proposals, campaign actions, previewed fixes and pre-approved operations share one versioned action model: the same ID on every screen and in every export, with origins and owner retained. Every action now carries its estimates (impact, effort, confidence, deadline), its open dependencies and its rank in the view; an estimate no source provides stays explicitly unknown, never invented. Read-only: nothing is proposed, approved or executed here."));
  const unifiedBox = el("div");
  /* The filter/sort controls exist before the first load so the view stays
   * operable (and testable) while the registry is still loading. */
  unifiedBox.append(unifiedHeading, unifiedIntro, filterBar, el("p", "c-note", L("Chargement…", "Loading…")));
  let registryCache = [];
  let viewsCache = null;
  let lifecycleCache = {};
  let outcomeCache = {};
  const fillOptions = (select, values, allLabel) => {
    const current = select.value;
    select.replaceChildren();
    const all = el("option", "", allLabel); all.value = ""; all.selected = true; select.append(all);
    for (const value of values) { const o = el("option", "", value); o.value = value; select.append(o); }
    const options = [...select.querySelectorAll("option")];
    const match = options.find((o) => o.value === current);
    if (match && match !== all) match.selected = true;
  };
  /* U03.03 — Every view derives from the same ranked array the registry
   * table shows, so an action keeps one identity, one owner, one status and
   * one window across the table, the backlog, the kanban, the Gantt and the
   * dependency edges. Unknown estimates stay "Unknown", undated actions are
   * never placed on the Gantt, and progress counts native finished states
   * only — nothing is fabricated here. */
  const unknownLabel = () => L("Inconnu", "Unknown");
  const noActionNote = () => el("p", "c-note", L("Aucune action mappée pour le moment : le registre se remplit avec les propositions, scénarios, prévisualisations et opérations de cet espace.", "No mapped action yet: the registry fills with this workspace's proposals, scenarios, previews and operations."));
  /* U03.04 — Supervised cycle cell: the current supervised state of the
   * action, with its receipt once the single-use approval was consumed. An
   * action without a cycle shows an explicit "none", never a silent blank. */
  const cycleCell = (id) => {
    const cycle = lifecycleCache[id];
    if (!cycle) return L("aucun", "none");
    let cell = `${dash(cycle.status)} (#${dash(cycle.cycle)})`;
    if (cycle.receiptId) cell += ` · ${cycle.receiptId.slice(0, 15)}…`;
    else if (cycle.changeDigest) cell += ` · ${L("digest", "digest")} ${String(cycle.changeDigest).slice(0, 8)}`;
    if (cycle.status === "approved" && cycle.expiresAt) cell += ` · ${L("expire", "expires")} ${String(cycle.expiresAt).slice(0, 16)}`;
    return cell;
  };
  /* U03.05 — Before/after cell: the observed metric loop of the action, as
   * recorded — never recomputed here. The result vocabulary is honest
   * (improved, regressed, unchanged, inconclusive): "success" never appears,
   * because the receipt already says whether the execution completed. */
  const RESULT_LABELS = {
    fr: { improved: "amélioré", regressed: "dégradé", unchanged: "inchangé", inconclusive: "non concluant" },
    en: { improved: "improved", regressed: "regressed", unchanged: "unchanged", inconclusive: "inconclusive" },
  };
  const resultLabel = (result) => RESULT_LABELS[LANG === "fr" ? "fr" : "en"][result] ?? dash(result);
  const outcomeCell = (id) => {
    const outcome = outcomeCache[id];
    if (!outcome) return L("aucun", "none");
    const before = outcome.before ?? {};
    const metric = dash(before.metric);
    if (!outcome.after) return `${metric} · ${L("avant", "before")} ${dash(before.value)} · ${L("après attendu", "after pending")} (#${dash(outcome.cycle)})`;
    let cell = `${metric} · ${dash(before.value)} → ${dash(outcome.after.value)} · ${resultLabel(outcome.result)} (#${dash(outcome.cycle)})`;
    if (outcome.uncertainty) cell += ` · ${L("incertain", "uncertain")}`;
    if (outcome.nextAction) cell += ` · ${L("suivi", "follow-up")} : ${dash(outcome.nextAction)}`;
    return cell;
  };
  const progressNote = (views) => {
    const p = views?.progress ?? { total: registryCache.length, finished: 0 };
    return el("p", "c-note", `${L("Progression selon l'état natif (jamais une complétion inventée)", "Progress from the native state (never a fabricated completion)")} : ${dash(p.finished)}/${dash(p.total)} ${L("terminées", "finished")}.`);
  };
  const registryTable = (actions) => {
    if (!actions.length) return noActionNote();
    const unknown = unknownLabel();
    const table = el("table", "c-table");
    const head = el("tr");
    for (const h of [L("Rang", "Rank"), L("Identifiant", "ID"), L("Origines", "Origins"), L("Action", "Action"), L("Impact", "Impact"), L("Effort (h)", "Effort (h)"), L("Confiance", "Confidence"), L("Échéance", "Deadline"), L("État", "State"), L("Responsable", "Owner"), L("Cycle", "Cycle"), L("Avant/après", "Before/after")]) head.append(el("th", "", h));
    table.append(head);
    for (const a of actions) {
      const p = a.priority ?? {};
      const tr = el("tr");
      const rankCell = `#${dash(p.rank)}` + (p.score === null || p.score === undefined ? ` · ${L("non estimée", "not estimated")}` : "") + (p.blockedBy?.length ? ` · ${L("bloquée", "blocked")}` : "");
      tr.append(
        el("td", "", rankCell),
        el("td", "", dash(a.id)),
        el("td", "", [...new Set((a.sources ?? []).map((s) => s.origin))].join(", ")),
        el("td", "", dash(a.title)),
        el("td", "", p.impact === null || p.impact === undefined ? unknown : String(p.impact)),
        el("td", "", p.effortHours === null || p.effortHours === undefined ? unknown : String(p.effortHours)),
        el("td", "", p.confidence === null || p.confidence === undefined ? unknown : String(p.confidence)),
        el("td", "", p.deadline === null || p.deadline === undefined ? unknown : String(p.deadline)),
        el("td", "", dash(a.status)),
        el("td", "", dash(a.owner)),
        el("td", "", cycleCell(a.id)),
        el("td", "", outcomeCell(a.id)),
      );
      table.append(tr);
    }
    return table;
  };
  const backlogRows = (list, table) => {
    for (const a of list) {
      const p = a.priority ?? {};
      const tr = el("tr");
      tr.append(
        el("td", "", `#${dash(p.rank)}`),
        el("td", "", dash(a.id)),
        el("td", "", dash(a.title)),
        el("td", "", (p.blockedBy ?? []).join(", ") || "—"),
        el("td", "", p.deadline === null || p.deadline === undefined ? unknownLabel() : String(p.deadline)),
        el("td", "", dash(a.status)),
        el("td", "", dash(a.owner)),
      );
      table.append(tr);
    }
  };
  const backlogHead = (first) => {
    const head = el("tr");
    for (const h of [first, L("Identifiant", "ID"), L("Action", "Action"), L("Dépendances", "Dependencies"), L("Échéance", "Deadline"), L("État", "State"), L("Responsable", "Owner")]) head.append(el("th", "", h));
    return head;
  };
  const renderBacklog = (views) => {
    if (!registryCache.length) return noActionNote();
    const box = el("div");
    box.append(progressNote(views));
    const queue = el("table", "c-table");
    queue.append(backlogHead(L("À démarrer (rang)", "Ready to start (rank)")));
    backlogRows(views?.backlog?.queue ?? [], queue);
    box.append(el("h4", "", L("À démarrer", "Ready to start")), queue);
    const blocked = el("table", "c-table");
    blocked.append(backlogHead(L("Bloquée (rang)", "Blocked (rank)")));
    backlogRows(views?.backlog?.blocked ?? [], blocked);
    box.append(el("h4", "", L("Encore bloquée", "Still blocked")), blocked);
    return box;
  };
  const renderKanban = (views) => {
    if (!registryCache.length) return noActionNote();
    const box = el("div");
    box.append(progressNote(views));
    /* Styling goes through console stylesheet classes and CSSOM custom
     * properties, never a style attribute: the console CSP (style-src
     * 'self') blocks the latter, and linkedom supports setProperty. */
    const board = el("div", "ops-kanban");
    for (const column of views?.kanban?.columns ?? []) {
      const lane = el("div", "ops-kanban-column");
      lane.append(el("h4", "", `${dash(column.status)} (${dash(column.count)})`));
      for (const a of column.actions) {
        const card = el("div", "ops-kanban-card");
        const p = a.priority ?? {};
        card.textContent = `#${dash(p.rank)} · ${dash(a.title)} · ${dash(a.owner)}` + (p.blockedBy?.length ? ` · ${L("bloquée par", "blocked by")} ${p.blockedBy.join(", ")}` : "");
        lane.append(card);
      }
      board.append(lane);
    }
    box.append(board);
    return box;
  };
  const renderGantt = (views) => {
    if (!registryCache.length) return noActionNote();
    const gantt = views?.gantt ?? {};
    const box = el("div");
    box.append(progressNote(views));
    box.append(el("p", "c-note", `${L("Fenêtre observée", "Observed window")} : ${dash(gantt.start)} → ${dash(gantt.end)} · ${dash(gantt.days)} ${L("jours", "days")} · ${L("une action sans fenêtre planifiée n'est jamais placée", "an action without a planned window is never placed")}.`));
    for (const channel of gantt.channels ?? []) {
      const lane = el("div");
      lane.append(el("h4", "", `${dash(channel.channel ?? L("(sans canal)", "(no channel)"))}`));
      const track = el("div", "ops-gantt-track");
      for (const bar of channel.bars ?? []) {
        const line = el("div", "ops-gantt-line");
        const barNode = el("div", "ops-gantt-bar");
        const days = gantt.days || 1;
        const left = Math.round((bar.startDay / days) * 1000) / 10;
        const width = Math.max(0.5, Math.round(((bar.endDay - bar.startDay + 1) / days) * 1000) / 10);
        // CSSOM custom properties, not a style attribute: the CSP blocks the
        // latter, and the stylesheet turns the variables into position and width.
        barNode.style.setProperty("--ops-bar-left", `${left}%`);
        barNode.style.setProperty("--ops-bar-width", `${width}%`);
        barNode.setAttribute("title", `${dash(bar.title)} · ${dash(bar.startDate)} → ${dash(bar.endDate)}`);
        barNode.textContent = `#${dash(bar.id)}`;
        line.append(barNode);
        track.append(line);
      }
      lane.append(track);
      box.append(lane);
    }
    /* Undated actions are listed once at the bottom, never placed: an
     * action without a real planned window is never given a fake bar. */
    for (const a of gantt.undated ?? []) {
      box.append(el("p", "c-note", `${dash(a.id)} · ${L("sans fenêtre planifiée", "no planned window")} · ${dash(a.title)}`));
    }
    return box;
  };
  const renderDependencies = (views) => {
    if (!registryCache.length) return noActionNote();
    const deps = views?.dependencies ?? {};
    const box = el("div");
    box.append(progressNote(views));
    const edges = el("table", "c-table");
    const edgesHead = el("tr");
    for (const h of [L("Bloqueur", "Blocker"), L("État du bloqueur", "Blocker state"), L("Action bloquée", "Blocked action"), L("État", "State")]) edgesHead.append(el("th", "", h));
    edges.append(edgesHead);
    for (const edge of deps.edges ?? []) {
      const tr = el("tr");
      tr.append(
        el("td", "", `${dash(edge.from)} · ${dash(edge.fromTitle)}`),
        el("td", "", dash(edge.fromStatus)),
        el("td", "", `${dash(edge.to)} · ${dash(edge.toTitle)}`),
        el("td", "", dash(edge.toStatus)),
      );
      edges.append(tr);
    }
    box.append(el("h4", "", L("Dépendances ouvertes", "Open dependencies")), edges);
    for (const u of deps.unresolved ?? []) {
      box.append(el("p", "c-note", `${dash(u.id)} · ${dash(u.title)} · ${L("bloqueur hors de la vue", "blocker outside the view")} : ${(u.missing ?? []).join(", ")}`));
    }
    return box;
  };
  /* Re-renders the chosen view from the cached read: switching views never
   * refetches, so the table and the views can never disagree. */
  const renderUnifiedView = () => {
    const mode = viewMode.value;
    const views = viewsCache;
    const body = !views || mode === "registry" ? registryTable(registryCache)
      : mode === "backlog" ? renderBacklog(views)
      : mode === "kanban" ? renderKanban(views)
      : mode === "gantt" ? renderGantt(views)
      : renderDependencies(views);
    unifiedBox.replaceChildren(unifiedHeading, unifiedIntro, filterBar, body);
  };
  const loadUnified = async () => {
    const body = {
      filter: {
        ...(filterChannel.value ? { channel: filterChannel.value } : {}),
        ...(filterOwner.value ? { owner: filterOwner.value } : {}),
        ...(filterStatus.value ? { status: filterStatus.value } : {}),
      },
      sort: sortMode.value === "deadline" ? "deadline" : "priority",
      includeViews: true,
    };
    try {
      const result = await api("/actions/unified", body);
      const actions = result.actions ?? [];
      registryCache = actions;
      viewsCache = result.views ?? null;
      lifecycleCache = result?.lifecycle?.active ?? {};
      outcomeCache = result?.outcomes?.active ?? {};
      fillOptions(filterChannel, [...new Set(actions.map((a) => a.channel).filter(Boolean))].sort(), L("Tous les canaux", "All channels"));
      fillOptions(filterOwner, [...new Set(actions.map((a) => a.owner).filter(Boolean))].sort(), L("Tous les responsables", "All roles"));
      fillOptions(filterStatus, [...new Set(actions.map((a) => a.status).filter(Boolean))].sort(), L("Tous les états", "All states"));
      if (admin) { fillEstimateSelect(); fillLifecycleSelect(); fillOutcomeSelect(); }
      renderUnifiedView();
    } catch (error) { unifiedBox.replaceChildren(unifiedHeading, el("p", "c-note", error.message)); }
  };
  filterChannel.onchange = filterOwner.onchange = filterStatus.onchange = sortMode.onchange = () => void loadUnified();
  viewMode.onchange = () => renderUnifiedView();

  /* U03.02 — Manual estimate override: admin only, every entry recorded with
   * its actor, time and reason; an empty field keeps the derived value or
   * stays explicitly unknown. */
  const estimateBox = el("div");
  const estimateSelect = el("select");
  estimateSelect.setAttribute("aria-label", L("Action à estimer", "Action to estimate"));
  const impactInput = el("input"); impactInput.type = "number"; impactInput.min = "1"; impactInput.max = "10"; impactInput.placeholder = "1–10";
  const effortInput = el("input"); effortInput.type = "number"; effortInput.min = "0"; effortInput.placeholder = L("heures", "hours");
  const confidenceInput = el("input"); confidenceInput.type = "number"; confidenceInput.min = "0"; confidenceInput.max = "1"; confidenceInput.step = "0.05"; confidenceInput.placeholder = "0–1";
  const deadlineInput = el("input"); deadlineInput.type = "date";
  const reasonInput = el("input"); reasonInput.size = 24; reasonInput.placeholder = L("motif enregistré", "recorded reason");
  impactInput.setAttribute("aria-label", L("Impact estimé (1–10)", "Estimated impact (1–10)"));
  effortInput.setAttribute("aria-label", L("Effort estimé en heures", "Estimated effort in hours"));
  confidenceInput.setAttribute("aria-label", L("Confiance estimée (0–1)", "Estimated confidence (0–1)"));
  deadlineInput.setAttribute("aria-label", L("Échéance (AAAA-MM-JJ)", "Deadline (YYYY-MM-DD)"));
  reasonInput.setAttribute("aria-label", L("Motif de l'estimation manuelle", "Reason for the manual estimate"));
  const fillEstimateSelect = () => {
    const current = estimateSelect.value;
    estimateSelect.replaceChildren();
    for (const a of registryCache) { const o = el("option", "", `${dash(a.id)} · ${dash(a.title)}`); o.value = a.id; estimateSelect.append(o); }
    const options = [...estimateSelect.querySelectorAll("option")];
    const match = options.find((o) => o.value === current) ?? options[0];
    if (match) match.selected = true;
  };
  const estimateButton = button(L("Enregistrer l'estimation", "Record the estimate"), async () => {
    const id = estimateSelect.value;
    if (!id) { message.textContent = L("Choisissez une action du registre.", "Pick an action from the registry."); return; }
    if (!reasonInput.value.trim()) { message.textContent = L("Un motif est requis : l'estimation manuelle est enregistrée avec son auteur, son horodatage et son motif.", "A reason is required: the manual estimate is recorded with its actor, time and reason."); return; }
    const body = { id, reason: reasonInput.value.trim() };
    if (impactInput.value !== "") body.impact = Number(impactInput.value);
    if (effortInput.value !== "") body.effortHours = Number(effortInput.value);
    if (confidenceInput.value !== "") body.confidence = Number(confidenceInput.value);
    if (deadlineInput.value !== "") body.deadline = deadlineInput.value;
    try {
      const result = await api("/actions/unified/estimates", body);
      message.textContent = result?.note ?? L("Estimation enregistrée.", "Estimate recorded.");
      impactInput.value = ""; effortInput.value = ""; confidenceInput.value = ""; deadlineInput.value = ""; reasonInput.value = "";
      await loadUnified();
    } catch (error) { message.textContent = error.message; }
  });
  estimateBox.append(
    el("h4", "", L("Estimer et prioriser", "Estimate and prioritize")),
    el("p", "c-note", L("L'impact (1–10), l'effort en heures, la confiance (0–1) et l'échéance sont des estimations : chaque saisie manuelle est enregistrée avec son auteur, son horodatage et son motif, et l'emporte champ par champ sur la valeur dérivée (effort et échéance de campagne). Un champ vide reste explicitement inconnu, jamais inventé ; les dépendances non terminées bloquent le démarrage et s'affichent dans la colonne Rang.", "Impact (1–10), effort in hours, confidence (0–1) and deadline are estimates: every manual entry is recorded with its actor, time and reason, and wins field by field over the derived value (campaign effort and end date). An empty field stays explicitly unknown, never invented; unfinished dependencies block the start and show in the Rank column.")),
  );
  if (admin) {
    const row = el("p");
    row.append(estimateSelect, document.createTextNode(" "), impactInput, document.createTextNode(" "), effortInput, document.createTextNode(" "), confidenceInput, document.createTextNode(" "), deadlineInput, document.createTextNode(" "), reasonInput, document.createTextNode(" "), estimateButton);
    estimateBox.append(row);
  } else {
    estimateBox.append(el("p", "c-note", L("Seuls les administrateurs du client peuvent enregistrer une estimation manuelle.", "Only tenant administrators can record a manual estimate.")));
  }

  /* U03.04 — Supervised execution lifecycle: the admin walks one explicit
   * step at a time (review → approve → start → complete → verify, with
   * reject, cancel and rollback as honest alternatives). The server refuses
   * any drift, any reuse of a consumed approval and any completion presented
   * as a verification; this form only sends the observed fields, never a
   * fabricated state. */
  const lifecycleBox = el("div");
  const lifecycleSelect = el("select");
  lifecycleSelect.setAttribute("aria-label", L("Action supervisée", "Supervised action"));
  const stepSelect = el("select");
  for (const [value, label] of [
    ["review", L("Relire le changement", "Review the change")],
    ["approve", L("Approuver (usage unique)", "Approve (single use)")],
    ["start", L("Démarrer l'exécution", "Start the execution")],
    ["complete", L("Conclure le reçu", "Complete the receipt")],
    ["verify", L("Vérifier le readback", "Verify the readback")],
    ["reject", L("Rejeter", "Reject")],
    ["cancel", L("Annuler", "Cancel")],
    ["rollback", L("Rollback", "Rollback")],
  ]) { const o = el("option", "", label); o.value = value; o.selected = value === "review"; stepSelect.append(o); }
  stepSelect.setAttribute("aria-label", L("Étape du cycle", "Cycle step"));
  const changeArea = el("textarea"); changeArea.rows = 3; changeArea.style.width = "100%";
  changeArea.setAttribute("aria-label", L("Changement observé", "Observed change"));
  changeArea.placeholder = L("texte exact du changement (relire et démarrer)", "exact change text (review and start)");
  const lifecycleTargetInput = el("input"); lifecycleTargetInput.size = 18; lifecycleTargetInput.placeholder = L("cible (relire)", "target (review)");
  const preconditionInput = el("input"); preconditionInput.size = 18; preconditionInput.placeholder = L("précondition observée", "observed precondition");
  const ttlInput = el("input"); ttlInput.type = "number"; ttlInput.min = "1"; ttlInput.max = "168"; ttlInput.placeholder = L("TTL h (approuver)", "TTL h (approve)");
  const outcomeSelect = el("select");
  for (const [value, label] of [["succeeded", L("réussie", "succeeded")], ["failed", L("échouée", "failed")], ["uncertain", L("incertaine", "uncertain")]]) { const o = el("option", "", label); o.value = value; o.selected = value === "succeeded"; outcomeSelect.append(o); }
  outcomeSelect.setAttribute("aria-label", L("Résultat du reçu", "Receipt outcome"));
  const matchesSelect = el("select");
  for (const [value, label] of [["true", L("readback conforme", "readback matches")], ["false", L("readback différent", "readback differs")]]) { const o = el("option", "", label); o.value = value; o.selected = value === "true"; matchesSelect.append(o); }
  matchesSelect.setAttribute("aria-label", L("Readback", "Readback"));
  const performedSelect = el("select");
  for (const [value, label] of [["true", L("rollback effectué", "rollback performed")], ["false", L("non supporté par la cible", "not supported by the target")]]) { const o = el("option", "", label); o.value = value; o.selected = value === "true"; performedSelect.append(o); }
  performedSelect.setAttribute("aria-label", L("Rollback effectué", "Rollback performed"));
  const lifecycleReasonInput = el("input"); lifecycleReasonInput.size = 24; lifecycleReasonInput.placeholder = L("motif enregistré", "recorded reason");
  lifecycleReasonInput.setAttribute("aria-label", L("Motif de l'étape", "Reason for the step"));
  const fillLifecycleSelect = () => {
    const current = lifecycleSelect.value;
    lifecycleSelect.replaceChildren();
    for (const a of registryCache) {
      const o = el("option", "", `${dash(a.id)} · ${dash(a.title)}`);
      o.value = a.id;
      const cycle = lifecycleCache[a.id];
      if (cycle) o.append(document.createTextNode(` · ${dash(cycle.status)}`));
      lifecycleSelect.append(o);
    }
    const options = [...lifecycleSelect.querySelectorAll("option")];
    const match = options.find((o) => o.value === current) ?? options[0];
    if (match) match.selected = true;
  };
  const lifecycleButton = button(L("Appliquer l'étape du cycle", "Apply the cycle step"), async () => {
    const id = lifecycleSelect.value;
    if (!id) { message.textContent = L("Choisissez une action du registre.", "Pick an action from the registry."); return; }
    const step = stepSelect.value;
    const body = { step, id };
    if ((step === "review" || step === "start") && changeArea.value.trim()) body.change = changeArea.value.trim();
    if (step === "review") {
      if (lifecycleTargetInput.value.trim()) body.target = lifecycleTargetInput.value.trim();
      if (preconditionInput.value.trim()) body.precondition = preconditionInput.value.trim();
    }
    if (step === "approve" && ttlInput.value !== "") body.ttlHours = Number(ttlInput.value);
    if (step === "start" && preconditionInput.value.trim()) body.precondition = preconditionInput.value.trim();
    if (step === "complete") body.outcome = outcomeSelect.value;
    if (step === "verify") body.matches = matchesSelect.value === "true";
    if (step === "rollback") body.performed = performedSelect.value === "true";
    if (lifecycleReasonInput.value.trim()) body.reason = lifecycleReasonInput.value.trim();
    try {
      const result = await api("/actions/unified/lifecycle", body);
      message.textContent = result?.note ?? L("Étape enregistrée.", "Step recorded.");
      await loadUnified();
    } catch (error) { message.textContent = error.message; }
  });
  lifecycleBox.append(
    el("h4", "", L("Cycle d'exécution supervisé", "Supervised execution lifecycle")),
    el("p", "c-note", L("Chaque étape est explicite et journalisée : le changement relu porte un digest, l'approbation est à usage unique avec expiration, le démarrage refuse toute dérive (changement ou précondition) sans rien exécuter, le reçu enregistre le résultat observé, le readback distingue la complétion de la vérification, et un rollback est déclaré là où la cible le supporte. Un rejet, une annulation ou une incertitude exigent un motif explicite.", "Every step is explicit and journaled: the reviewed change carries a digest, the approval is single-use with an expiry, the start refuses any drift (change or precondition) without executing anything, the receipt records the observed outcome, the readback keeps completion distinct from verification, and a rollback is declared where the target supports one. A rejection, a cancellation or an uncertainty requires an explicit reason.")),
  );
  if (admin) {
    const row = el("p");
    row.append(lifecycleSelect, document.createTextNode(" "), stepSelect);
    lifecycleBox.append(row, changeArea);
    const fields = el("p");
    fields.append(lifecycleTargetInput, document.createTextNode(" "), preconditionInput, document.createTextNode(" "), ttlInput, document.createTextNode(" "), outcomeSelect, document.createTextNode(" "), matchesSelect, document.createTextNode(" "), performedSelect, document.createTextNode(" "), lifecycleReasonInput, document.createTextNode(" "), lifecycleButton);
    lifecycleBox.append(fields);
  } else {
    lifecycleBox.append(el("p", "c-note", L("Seuls les administrateurs du client peuvent piloter un cycle d'exécution supervisé.", "Only tenant administrators can drive a supervised execution lifecycle.")));
  }

  /* U03.05 — Before/after observations closing the supervised loop: the
   * admin records one honest step at a time (a before snapshot while the
   * execution has not started, one after observation once the receipt is
   * completed, a follow-up next action). The server compares only
   * comparable metric/scope/unit observations, keeps an explicit
   * uncertainty when it cannot conclude, and never reports "success": the
   * receipt already says whether the execution completed. */
  const outcomeBox = el("div");
  const observedActionSelect = el("select");
  observedActionSelect.setAttribute("aria-label", L("Action observée", "Observed action"));
  const outcomeStepSelect = el("select");
  for (const [value, label] of [
    ["before", L("Relever l'avant (avant exécution)", "Record the before (pre-execution)")],
    ["after", L("Relever l'après (exécution conclue)", "Record the after (execution completed)")],
    ["followup", L("Fixer la prochaine action", "Set the follow-up")],
  ]) { const o = el("option", "", label); o.value = value; o.selected = value === "before"; outcomeStepSelect.append(o); }
  outcomeStepSelect.setAttribute("aria-label", L("Étape d'observation", "Observation step"));
  const metricInput = el("input"); metricInput.size = 14; metricInput.placeholder = L("métrique", "metric");
  const scopeInput = el("input"); scopeInput.size = 12; scopeInput.placeholder = L("périmètre", "scope");
  const directionSelect = el("select");
  for (const [value, label] of [["higher", L("plus haut = mieux", "higher is better")], ["lower", L("plus bas = mieux", "lower is better")]]) { const o = el("option", "", label); o.value = value; o.selected = value === "higher"; directionSelect.append(o); }
  directionSelect.setAttribute("aria-label", L("Sens d'amélioration de la métrique", "Metric improvement direction"));
  const valueInput = el("input"); valueInput.type = "number"; valueInput.step = "any"; valueInput.placeholder = L("valeur observée", "observed value");
  valueInput.setAttribute("aria-label", L("Valeur observée", "Observed value"));
  const unitInput = el("input"); unitInput.size = 6; unitInput.placeholder = L("unité", "unit");
  const observationNoteInput = el("input"); observationNoteInput.size = 18; observationNoteInput.placeholder = L("note d'observation", "observation note");
  const uncertaintyInput = el("input"); uncertaintyInput.size = 18; uncertaintyInput.placeholder = L("incertitude (si non concluant)", "uncertainty (if inconclusive)");
  const nextActionInput = el("input"); nextActionInput.size = 24; nextActionInput.placeholder = L("prochaine action", "next action");
  const fillOutcomeSelect = () => {
    const current = observedActionSelect.value;
    observedActionSelect.replaceChildren();
    for (const a of registryCache) {
      const o = el("option", "", `${dash(a.id)} · ${dash(a.title)}`);
      o.value = a.id;
      const outcome = outcomeCache[a.id];
      if (outcome) o.append(document.createTextNode(` · ${outcome.after ? resultLabel(outcome.result) : L("avant relevé", "before recorded")}`));
      observedActionSelect.append(o);
    }
    const options = [...observedActionSelect.querySelectorAll("option")];
    const match = options.find((o) => o.value === current) ?? options[0];
    if (match) match.selected = true;
  };
  const outcomeButton = button(L("Enregistrer l'observation", "Record the observation"), async () => {
    const id = observedActionSelect.value;
    if (!id) { message.textContent = L("Choisissez une action du registre.", "Pick an action from the registry."); return; }
    const step = outcomeStepSelect.value;
    const body = { step, id };
    if (step === "before" || step === "after") {
      if (!metricInput.value.trim()) { message.textContent = L("Une métrique nommée est requise : la comparaison avant/après porte sur elle.", "A named metric is required: the before/after comparison is about it."); return; }
      body.metric = metricInput.value.trim();
      if (valueInput.value === "") { message.textContent = L("Une valeur observée est requise : un nombre fini, mesuré — jamais une valeur inventée.", "An observed value is required: a finite, measured number — never an invented value."); return; }
      body.value = Number(valueInput.value);
      if (scopeInput.value.trim()) body.scope = scopeInput.value.trim();
      if (unitInput.value.trim()) body.unit = unitInput.value.trim();
      if (observationNoteInput.value.trim()) body.note = observationNoteInput.value.trim();
    }
    if (step === "before") body.direction = directionSelect.value;
    if (step === "after") {
      if (uncertaintyInput.value.trim()) body.uncertainty = uncertaintyInput.value.trim();
      if (nextActionInput.value.trim()) body.nextAction = nextActionInput.value.trim();
    }
    if (step === "followup") {
      if (!nextActionInput.value.trim()) { message.textContent = L("Une prochaine action explicite est requise pour le suivi.", "An explicit next action is required for the follow-up."); return; }
      body.nextAction = nextActionInput.value.trim();
    }
    try {
      const result = await api("/actions/unified/outcome", body);
      message.textContent = result?.note ?? L("Observation enregistrée.", "Observation recorded.");
      await loadUnified();
    } catch (error) { message.textContent = error.message; }
  });
  outcomeBox.append(
    el("h4", "", L("Avant/après et suivi", "Before/after and follow-up")),
    el("p", "c-note", L("La boucle se ferme sur des observations comparables : un relevé avant (métrique, périmètre, unité, valeur mesurée et sens d'amélioration) s'attache au cycle avant l'exécution, un relevé après le referme une fois le reçu conclu. La comparaison ne porte que sur des observations comparables : le résultat est amélioré, dégradé, inchangé ou non concluant — jamais un « succès », le reçu dit déjà si l'exécution est terminée. Une comparaison impossible conserve son incertitude explicite, et la prochaine action est enregistrée avec son auteur et son horodatage.", "The loop closes on comparable observations: a before snapshot (metric, scope, unit, measured value and improvement direction) attaches to the cycle before the execution, an after observation closes it once the receipt is completed. The comparison only covers comparable observations: the result is improved, regressed, unchanged or inconclusive — never a \"success\", the receipt already says whether the execution completed. An impossible comparison keeps its explicit uncertainty, and the next action is recorded with its actor and time.")),
  );
  if (admin) {
    const row = el("p");
    row.append(observedActionSelect, document.createTextNode(" "), outcomeStepSelect);
    outcomeBox.append(row);
    const fields = el("p");
    fields.append(metricInput, document.createTextNode(" "), scopeInput, document.createTextNode(" "), directionSelect, document.createTextNode(" "), valueInput, document.createTextNode(" "), unitInput, document.createTextNode(" "), observationNoteInput, document.createTextNode(" "), uncertaintyInput, document.createTextNode(" "), nextActionInput, document.createTextNode(" "), outcomeButton);
    outcomeBox.append(fields);
  } else {
    outcomeBox.append(el("p", "c-note", L("Seuls les administrateurs du client peuvent enregistrer les observations avant/après.", "Only tenant administrators can record before/after observations.")));
  }

  content.append(catalogBox, proposeBox, operationsBox, unifiedBox, estimateBox, lifecycleBox, outcomeBox, auditBox);
  void load();
  void loadUnified();
  return box;
}
