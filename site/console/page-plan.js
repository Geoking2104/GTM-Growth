import { renderActionPlan } from "./report360.js";
import { renderPreview } from "./apply.js";
import { geoCheckTitle } from "../geo-check-titles.js";
import { el } from "./render.js";
import { LANG } from "./i18n.js";

const L = (fr, en) => (LANG === "fr" ? fr : en);
const outcome = {
  pass: L("Conforme", "Passed"),
  review: L("À corriger", "To fix"),
  unknown: L("À vérifier", "Unverified"),
  not_applicable: L("Non applicable", "Not applicable"),
  proposed: L("En revue", "In review"),
  approved: L("Aperçu approuvé", "Preview approved"),
  rejected: L("Refusé", "Rejected"),
  expired: L("Expiré", "Expired"),
};
function field(parent, label, type, value = "") {
  const field = el("label", "", label),
    input = el("input");
  input.type = type;
  input.value = value;
  input.required = true;
  field.append(input);
  parent.append(field);
  return input;
}
function button(parent, text, handle) {
  const b = el("button", "plan-copy", text);
  b.type = "button";
  b.onclick = handle;
  parent.append(b);
  return b;
}

export function renderPagePlan({ api, me, url }) {
  const admin = me?.role === "tenant-admin";
  const box = el("section", "apply-box"),
    form = el("form", "plan-form");
  const status = el("p", "c-note"),
    results = el("div");
  status.setAttribute("role", "status");
  let pending;
  try {
    pending = JSON.parse(sessionStorage.getItem("gtm-plan-page"));
    sessionStorage.removeItem("gtm-plan-page");
  } catch {}
  const address = field(form, L("Page de votre espace", "Workspace page"), "url", pending?.url || url || "");
  const show = el("button", "plan-copy", L("Ouvrir le suivi", "Open plan"));
  show.type = "submit";
  form.append(show);
  box.append(el("h3", "", L("Plan et suivi par page", "Page action plan")), form, status, results);
  let busy = false;
  async function run(job) {
    if (busy || !form.reportValidity()) return;
    busy = true;
    address.readOnly = true;
    status.textContent = L("En cours…", "Working…");
    try {
      await job();
      status.textContent = "";
    } catch (e) {
      status.textContent = e.message;
    } finally {
      busy = false;
      address.readOnly = false;
    }
  }
  const read = async (verb) => paint(await api("/decision/plan/" + verb, { url: address.value }));
  form.onsubmit = (e) => {
    e.preventDefault();
    run(() => read("read"));
  };
  address.oninput = () => {
    pending = null;
    results.replaceChildren();
    status.textContent = "";
  };
  if (admin) button(form, L("Auditer et comparer", "Audit and compare"), () => run(() => read("measure")));
  function paint(data) {
    results.replaceChildren();
    const { report, revision, comparison, fixes, journal } = data;
    if (!report) {
      results.append(
        el(
          "p",
          "",
          L(
            "Un administrateur doit lancer un premier audit de cette page pour suivre ses corrections.",
            "An admin must run the first audit to track fixes on this page."
          )
        )
      );
      return;
    }
    results.append(
      el("p", "", report.sourceUrl + " · " + report.observedAt + " · GEO " + report.geoV2.gridVersion)
    );
    if (comparison.status === "compared") {
      const group = el("details", "plan-record");
      const { improved, regressed } = comparison.summary;
      group.append(
        el(
          "summary",
          "",
          L("Évolution GEO depuis ", "GEO changes since ") +
            comparison.previousObservedAt +
            " · " +
            improved +
            L(" améliorés / ", " improved / ") +
            regressed +
            L(" dégradés", " regressed")
        )
      );
      const families = new Map();
      for (const row of comparison.controls) {
        const family = report.geoV2.controls.find((c) => c.controlId === row.controlId)?.category ?? "—";
        families.set(
          family,
          (families.get(family) ?? 0) + (row.change === "improved" ? 1 : row.change === "regressed" ? -1 : 0)
        );
        group.append(
          el(
            "p",
            "",
            row.controlId +
              " · " +
              geoCheckTitle(row.controlId, row.title, LANG) +
              " · " +
              (outcome[row.previousOutcome] ?? "—") +
              " → " +
              (outcome[row.currentOutcome] ?? "—")
          )
        );
      }
      for (const [family, net] of families)
        group.append(
          el(
            "p",
            "",
            family + " · " + L("Améliorations moins dégradations", "Improvements minus regressions") + " · " + net
          )
        );
      results.append(group);
    } else if (comparison.reason !== "no_previous_snapshot")
      results.append(
        el("p", "", L("Relevés non comparables", "Snapshots are not comparable") + " · " + comparison.reason)
      );
    const tracked = el("div");
    results.append(tracked);
    for (const f of fixes) {
      const card = el("article", "plan-record");
      card.append(
        el("h4", "", f.action.id + " · " + outcome[f.outcome]),
        el("p", "", f.question),
        el(
          "p",
          "",
          L("Pilote / validateur", "Lead / reviewer") + " · " + f.owner + " / " + f.reviewer + " · " + f.due
        ),
        el("p", "", f.observedAt + " · " + f.action.proof.value),
        el("p", "", report.observedAt + " · " + (f.proof || outcome.unknown))
      );
      if (admin && f.outcome === "review")
        button(card, L("Modifier l’attribution", "Edit assignment"), () => choose(f.action, f.question, f));
      if (f.review) {
        const inbox = el("a", "", L("Approbations", "Approvals") + " · " + outcome[f.review.status]);
        inbox.href = "#ops/inbox";
        card.append(inbox);
        if (f.review.approval) card.append(el("p", "", f.review.approval.at + " · " + f.review.approval.comment));
      }
      if (admin && /^R0[125]$/.test(f.action.checkId) && f.outcome === "review") {
        card.append(
          el(
            "p",
            "",
            L(
              "La revue porte sur un aperçu. Appliquez la règle validée sur votre site, puis relancez l’audit.",
              "Review covers a preview. Apply the approved rule on your site, then rerun the audit."
            )
          )
        );
        const output = el("div");
        button(card, L("Examiner robots.txt", "Inspect robots.txt"), () =>
          run(async () => {
            const preview = await api("/apply/preview", {
              url: report.sourceUrl,
              fix: "robots-ai",
              mode: "dry-run",
            });
            output.replaceChildren(renderPreview(preview));
            if (preview.preview.changed && !["approved", "proposed"].includes(f.review?.status))
              button(
                output,
                L("Soumettre un aperçu actualisé à la revue", "Submit a fresh preview for review"),
                () =>
                  run(async () => {
                    await api("/decision/propose", {
                      kind: "diff",
                      planId: f.id,
                      payload: { url: report.sourceUrl },
                    });
                    await read("read");
                  })
              );
          })
        );
        card.append(output);
      }
      tracked.append(card);
    }
    const history = el("details", "plan-record");
    history.append(el("summary", "", L("Journal du suivi", "Plan activity")));
    for (const e of journal)
      history.append(el("p", "", e.at + " · " + e.actor + " · " + e.action + " · " + e.target));
    results.append(history);
    const editor = el("form", "plan-form");
    editor.hidden = true;
    results.append(editor);
    function choose(action, question = "", existing) {
      editor.hidden = false;
      editor.replaceChildren(el("h4", "", action.id), el("p", "", action.proof?.value));
      const entry = field(editor, L("Question (facultative)", "Question (optional)"), "text", question);
      entry.required = false;
      entry.maxLength = 400;
      const owner = field(editor, L("Pilote", "Lead"), "text", existing?.owner ?? me.username);
      const reviewer = field(
        editor,
        L("Validateur · identifiant d’un autre administrateur", "Reviewer · another admin's username"),
        "text"
      );
      const due = field(editor, L("Date de vérification", "Recheck date"), "date");
      if (existing) {
        reviewer.value = existing.reviewer;
        due.value = existing.due;
        editor.append(
          el(
            "p",
            "",
            L(
              "Changer le pilote ou le validateur annule la revue en cours.",
              "Changing the lead or reviewer invalidates the current review."
            )
          )
        );
      }
      const save = el(
        "button",
        "plan-copy",
        existing ? L("Enregistrer", "Save") : L("Ajouter au plan", "Add to plan")
      );
      save.type = "submit";
      editor.append(save);
      editor.onsubmit = (e) => {
        e.preventDefault();
        run(async () => {
          const saved = await api("/decision/plan/add", {
            url: address.value,
            revision,
            editId: existing?.id,
            actionId: action.id,
            question: entry.value,
            owner: owner.value,
            reviewer: reviewer.value,
            due: due.value,
          });
          paint(saved);
        });
      };
      owner.focus();
    }
    const plan = renderActionPlan(report, LANG, choose);
    for (const card of plan.querySelectorAll("[data-action]")) {
      const enrolled = fixes.some(
        (f) =>
          f.action.id === card.dataset.action && f.grid === report.geoV2.gridVersion && f.method === report.method
      );
      if (enrolled || !admin) card.querySelector("button.plan-copy")?.remove();
      if (enrolled) card.append(el("strong", "", L("Suivi en cours", "Tracked")));
    }
    results.append(plan);
    if (pending?.action) {
      const card = [...plan.querySelectorAll("[data-action]")].find((n) => n.dataset.action === pending.action);
      if (card) {
        card.querySelector("details").open = true;
        card.scrollIntoView({ block: "center" });
      } else
        results.prepend(
          el(
            "p",
            "",
            L(
              "Correction absente du relevé. Vérifiez la date et relancez l’audit.",
              "Fix missing from this snapshot. Check the date and rerun the audit."
            )
          )
        );
      pending = null;
    }
  }
  if (address.value) run(() => read("read"));
  return box;
}
