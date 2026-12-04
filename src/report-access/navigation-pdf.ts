import { paper } from "../report/theme.js";

/** Bookmarks, page ranges and running footers all use the pages PDFKit actually laid out. */
export function reportNavigation(pdf: PDFKit.PDFDocument, fr: boolean) {
  const left = pdf.page.margins.left;
  const width = pdf.page.width - left - pdf.page.margins.right;
  const entries: { id: string; label: string; start: number; end: number }[] = [];
  const pageCount = () => pdf.bufferedPageRange().count;
  function record(id: string, label: string, start: number) {
    const end = pageCount();
    entries.push({ id, label, start, end });
    pdf.switchToPage(start - 1);
    pdf.addNamedDestination(id, "Fit");
    pdf.outline.addItem(label);
    pdf.switchToPage(end - 1);
  }
  return {
    cover(label: string) { record("summary", label, 1); },
    reserveContents() {
      pdf.addPage();
      record("contents", fr ? "Sommaire" : "Contents", pageCount());
    },
    section(id: string, label: string, render: () => void) {
      const start = pageCount() + 1;
      render();
      if (pageCount() >= start) record(id, label, start);
    },
    finish(identity: string) {
      const total = pageCount();
      const contents = entries.find(s => s.id === "contents")!;
      pdf.switchToPage(contents.start - 1);
      pdf.font("Inter-Bold").fontSize(22).fillColor(paper.ink).text(contents.label, left, 45, { width });
      pdf.font("Inter").fontSize(10).fillColor(paper.muted)
        .text(fr ? "Sélectionnez une rubrique pour accéder à ses pages." : "Select a section to open its pages.", left, 83, { width });
      let y = 122;
      for (const entry of entries.filter(s => s !== contents)) {
        const range = entry.start === entry.end ? String(entry.start) : `${entry.start}–${entry.end}`;
        pdf.roundedRect(left, y, width, 34, 5).fill(paper.soft);
        pdf.font("Inter-Bold").fontSize(10.5).fillColor(paper.ink).text(entry.label, left + 10, y + 9, { width: width - 84 });
        pdf.font("Inter").fontSize(10).fillColor(paper.accent).text(range, left + width - 65, y + 9, { width: 54, align: "right" });
        pdf.goTo(left, y, width, 34, entry.id);
        y += 40;
      }
      for (const entry of entries) {
        for (let n = entry.start; n <= entry.end; n++) {
          pdf.switchToPage(n - 1);
          const bottom = pdf.page.margins.bottom;
          pdf.page.margins.bottom = 0;
          const y = pdf.page.height - 59;
          pdf.moveTo(left, y).lineTo(left + width, y).lineWidth(0.7).strokeColor(paper.line).stroke();
          pdf.fillColor(paper.ink).font("Inter-Bold").fontSize(7.5)
            .text(identity, left, y + 7, { width, height: 10, ellipsis: true });
          pdf.fillColor(paper.muted).font("Inter").fontSize(7.5)
            .text(`360°  /  ${entry.label}`, left, y + 21, { width: width - 90, lineBreak: false });
          pdf.text(`${n} / ${total}`, left + width - 74, y + 21, { width: 74, align: "right", lineBreak: false });
          if (entry.id !== "contents") pdf.goTo(left, y + 17, width - 90, 18, "contents");
          pdf.page.margins.bottom = bottom;
        }
      }
    },
  };
}
