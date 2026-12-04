import { proposedWindow } from "./console/action-plan.js";

const types = {
  technical: ["Technique", "Technical"],
  entity: ["Identité", "Entity"],
  content: ["Contenu", "Content"],
  discovery: ["Découverte", "Discovery"],
  citability: ["Citabilité", "Citability"],
  connection: ["Connexion", "Connection"],
};
export function planType(action, lang) {
  const id = action.checkId ?? "";
  let key = "technical";
  if (action.kind === "next_step") key = "connection";
  else if (/^(brand\.|B\d|J\d|schema\.)/.test(id)) key = "entity";
  else if (/^(ai_discovery|signals.rss|D\d)/.test(id)) key = "discovery";
  else if (/^(content.links|signals.freshness|C\d)/.test(id)) key = "citability";
  else if (action.owner === "content" || /^(llms|L\d|content)/.test(id)) key = "content";
  return types[key][lang === "fr" ? 0 : 1];
}
export function schedule(action, lang, doc = document) {
  const row = doc.createElement("span");
  row.className = "plan-weeks";
  const [first, last] = proposedWindow(action);
  for (let w = 1; w <= 4; w++) {
    const week = doc.createElement("span");
    const active = w >= first && w <= last;
    week.textContent = (lang === "fr" ? "S" : "W") + w + (active ? " ●" : "");
    if (active) week.className = "planned";
    row.append(week);
  }
  return row;
}
export function enhancePlan(host, rows, lang, showChannel = true, question = null, container = rows[0]?.parentElement) {
  const L = (fr, en) => (lang === "fr" ? fr : en);
  const labels = {
    channel: L("Canal", "Channel"),
    type: "Type",
    priority: L("Priorité", "Priority"),
    status: L("État", "Status"),
  };
  const controls = document.createElement("div");
  controls.className = "plan-filters";
  const selected = {};
  const count = document.createElement("output");
  count.setAttribute("aria-live", "polite");
  function filter() {
    let visible = 0;
    const terms = (question?.value || "").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || [];
    const words = terms.filter(
      (t) =>
        ![
          "les",
          "des",
          "le",
          "la",
          "de",
          "est",
          "quel",
          "quels",
          "quelle",
          "sont",
          "sur",
          "ma",
          "mon",
          "je",
          "comment",
          "quelles",
          "what",
          "how",
          "which",
          "the",
          "are",
          "is",
          "in",
          "my",
          "to",
          "on",
          "do",
        ].includes(t)
    );
    for (const row of rows) {
      row.hidden = Object.entries(selected).some(([k, v]) => v && row.dataset[k] !== v);
      if (words.length && !words.some((t) => row.textContent.toLowerCase().includes(t))) row.hidden = true;
      if (question?.value && !row.hidden) row.querySelector("details").open = true;
      if (!row.hidden) visible++;
    }
    count.textContent =
      visible +
      " / " +
      rows.length +
      (visible ? "" : L(" · Aucun constat correspondant", " · No matching evidence"));
  }
  for (const [key, label] of Object.entries(labels)) {
    if (!showChannel && key === "channel") continue;
    const values = new Set(rows.map((row) => row.dataset[key]));
    if (values.size < 2) continue;
    const field = document.createElement("label");
    field.append(label);
    const select = document.createElement("select");
    for (const value of ["", ...values]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value
        ? (rows.find((r) => r.dataset[key] === value)?.querySelector("small ." + key)?.textContent ?? value)
        : L("Tous", "All");
      select.append(option);
    }
    select.onchange = () => {
      selected[key] = select.value;
      filter();
    };
    field.append(select);
    controls.append(field);
  }
  const gantt = document.createElement("button");
  gantt.type = "button";
  gantt.textContent = L("Gantt · 4 semaines", "Gantt · 4 weeks");
  gantt.setAttribute("aria-pressed", "false");
  gantt.onclick = () => gantt.setAttribute("aria-pressed", String(host.classList.toggle("plan-calendar")));
  controls.append(gantt, count);
  container?.before(controls);
  if (question) question.oninput = filter;
  filter();
  return (channel) => {
    selected.channel = channel;
    filter();
  };
}

export function copyAction(content, lang) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "plan-copy";
  button.textContent = lang === "fr" ? "Copier les consignes" : "Copy instructions";
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(content);
      button.textContent = lang === "fr" ? "Copié" : "Copied";
    } catch {
      const area = document.createElement("textarea");
      area.readOnly = true;
      area.value = content;
      area.setAttribute("aria-label", button.textContent);
      button.replaceWith(area);
      area.select();
    }
  };
  return button;
}
