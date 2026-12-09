/** The file, clipboard text and printable block all use the same server export. */
export function renderActionBrief(downloadUrl, language) {
  const L = (fr, en) => language === "fr" ? fr : en;
  const section = document.createElement("section");
  section.className = "report-action-brief";
  const heading = document.createElement("h2");
  heading.textContent = L("Plan d’action pour votre agent LLM", "Action plan for your LLM agent");
  const instructions = document.createElement("p");
  instructions.textContent = L(
    "Copiez ce Markdown dans votre agent ou téléchargez le fichier .md.",
    "Copy this Markdown into your agent or download the .md file."
  );
  const controls = document.createElement("div");
  controls.className = "report-brief-controls";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = L("Copier le Markdown", "Copy Markdown");
  button.disabled = true;
  const download = document.createElement("a");
  download.href = downloadUrl;
  download.textContent = L("Télécharger le plan (.md)", "Download action plan (.md)");
  controls.append(button, download);
  const markdown = document.createElement("pre");
  markdown.tabIndex = 0;
  const feedback = document.createElement("p");
  feedback.setAttribute("role", "status");
  section.append(heading, instructions, controls, feedback, markdown);
  void fetch(downloadUrl, { cache: "no-store", credentials: "same-origin" })
    .then(async response => {
      if (!response.ok) throw new Error("action_plan_unavailable");
      markdown.textContent = await response.text();
      button.disabled = false;
    })
    .catch(() => {
      feedback.textContent = L(
        "Le plan n’a pas pu être chargé. Téléchargez le fichier ou rouvrez votre rapport.",
        "The action plan could not be loaded. Download the file or reopen your report."
      );
    });
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(markdown.textContent);
      feedback.textContent = L("Plan d’action copié.", "Action plan copied.");
    } catch {
      markdown.focus();
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(markdown);
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = L(
        "Le texte est sélectionné. Utilisez la commande Copier de votre navigateur.",
        "The text is selected. Use your browser’s Copy command."
      );
    }
  });
  return section;
}

export function renderReportReturn({ workspaceQr, workspaceUrl }, language) {
  const section = document.createElement("section");
  section.className = "report-return";
  const heading = document.createElement("h2");
  heading.textContent = language === "fr" ? "Retrouver ce rapport" : "Return to this report";
  const link = document.createElement("a");
  link.href = workspaceUrl;
  const image = document.createElement("img");
  image.src = workspaceQr;
  image.width = 144;
  image.height = 144;
  image.alt = language === "fr" ? "QR code de ce rapport" : "QR code for this report";
  const url = document.createElement("span");
  url.textContent = workspaceUrl;
  link.append(image, url);
  section.append(heading, link);
  return section;
}
