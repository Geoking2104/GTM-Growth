import { fileURLToPath } from "node:url";

/** Print equivalents of site/visual-home.css and its channel cards. */
export const paper = {
  ink: "#191426", ink2: "#282131", muted: "#665F75", muted2: "#71697F",
  line: "#DDD5E7", soft: "#FAF7FF", white: "#FFFFFF", accent: "#6935DC",
};

export const channels = {
  seo: { fr: "SEO", en: "SEO", color: "#6032B6", tint: "#EADBFF" },
  geo: { fr: "GEO", en: "GEO", color: "#4F3B87", tint: "#E8E1F7" },
  ai: { fr: "Moteurs IA", en: "AI engines", color: "#423F99", tint: "#E1E6FF" },
  crm: { fr: "CRM", en: "CRM", color: "#62458B", tint: "#E4DEFB" },
  social: { fr: "Réseaux sociaux", en: "Social", color: "#943F32", tint: "#FFE5DC" },
  sms: { fr: "SMS", en: "SMS", color: "#24624B", tint: "#DDF1E8" },
} as const;

export function registerReportFonts(doc: PDFKit.PDFDocument): void {
  // Inter v4.1 desktop weights include the arrows and comparison signs used in audit evidence.
  for (const [family, file] of [["Inter", "Inter-Regular"], ["Inter-Bold", "Inter-Bold"]] as const) {
    doc.registerFont(family, fileURLToPath(new URL(`../../assets/inter/${file}.woff`, import.meta.url)));
  }
}

export const pillarArt = { seo: "search", geo: "geo", ai: "ai_visibility", crm: "crm", social: "social" } as const;
type Art = typeof pillarArt[keyof typeof pillarArt] | "report" | "audit" | "apply_mode";

/** JPEG renditions of the site's ManyPixels WebP illustrations, embedded locally for offline reports. */
export function drawArtBand(doc: PDFKit.PDFDocument, art: Art, x: number, y: number, w: number, h: number, tint = "#E8E1F7"): void {
  const path = fileURLToPath(new URL(`../../assets/report-art/${art}.jpg`, import.meta.url));
  doc.save().roundedRect(x, y, w, h, 5).clip();
  const center = "#FDFBFF";
  const imageWidth = Math.min(w - 6, (h - 4) * 4 / 3);
  const edge = (w - imageWidth) / (2 * w);
  const gradient = doc.linearGradient(x, y, x + w, y)
    .stop(0, tint).stop(edge, center).stop(1 - edge, center).stop(1, tint);
  doc.rect(x, y, w, h).fill(gradient);
  doc.lineWidth(2).strokeColor("#FFFFFF").circle(x - 6, y + h + 14, h * 0.85).stroke();
  doc.image(path, x + (w - imageWidth) / 2, y + (h - imageWidth * 0.75) / 2, { width: imageWidth });
  doc.restore();
}

export const houseLogo = fileURLToPath(new URL("../../assets/logo-128.png", import.meta.url));

/** The landing page's pale hero, concentric rings and wordmark. */
export function drawReportHero(doc: PDFKit.PDFDocument, height: number, left: number, name: string, logo: string | null, band?: string): void {
  const width = doc.page.width;
  doc.save().rect(0, 0, width, height).clip();
  doc.rect(0, 0, width, height).fill(band ?? paper.soft);
  if (!band) {
    for (const radius of [90, 132, 174]) {
      doc.circle(width - 10, height * 0.72, radius).lineWidth(0.9).strokeColor("#E6DBF5").stroke();
    }
  }
  doc.restore();
  if (logo) doc.image(logo, left, 24, { fit: [38, 38] });
  doc.font("Inter-Bold").fontSize(13).text(name, left + (logo ? 45 : 0), 35, { width: width - 2 * left - 45 });
}
