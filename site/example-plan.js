import { enhancePlan, copyAction } from "./plan-controls.js";
import { selectedReportLocale } from "./console/report-locale.js";
if (location.pathname === "/reports/opendpe.html") {
  const selected = selectedReportLocale();
  if (selected) {
    for (const link of document.querySelectorAll('a[href^="/report/"]')) {
      const destination = new URL(link.href);
      destination.searchParams.set("lang", selected);
      link.href = destination.href;
    }
  }
}
const lang = document.documentElement.lang === "fr" ? "fr" : "en";
for (const plan of document.querySelectorAll("[data-example-plan]")) {
  const disclosure = plan.closest("details");
  disclosure?.addEventListener("toggle", () => {
    if (disclosure.open) window.dispatchEvent?.(new window.Event("example_plan_open"));
  });
  const rows = [...plan.querySelectorAll("[data-check]")];
  enhancePlan(plan, rows, lang);
  for (const row of rows) {
    const details = row.querySelector("details");
    details.append(
      copyAction([plan.dataset.examplePlan, row.dataset.check, details.textContent].join("\n"), lang)
    );
  }
}
const offers = document.querySelectorAll("[data-pilot]");
if (offers.length)
  fetch("/api/billing/plans", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((catalog) => {
      for (const card of offers) {
        const plan = catalog?.plans?.find((p) => p.key === card.dataset.pilot);
        if (!plan) continue;
        const live =
          catalog.mode === "live" &&
          catalog.checkoutEnabled &&
          catalog.pricesApproved &&
          Number.isInteger(plan.chargeCents);
        const price = live ? plan.chargeCents : plan.pilotPriceCents;
        if (Number.isInteger(price))
          card.querySelector(".pl-price").firstChild.nodeValue = (price / 100).toLocaleString(lang) + " € ";
        if (live) {
          const disclaimer = document.querySelector(".pricing-disclaimer");
          if (disclaimer)
            disclaimer.textContent =
              lang === "fr"
                ? "Consultez les taxes, quotas et conditions avant tout achat. Les frais d’hébergement et de fournisseurs IA peuvent s’ajouter."
                : "Review taxes, quotas and terms before purchase. Hosting and AI provider charges may apply.";
          card.querySelector(".pl-flag").textContent = lang === "fr" ? "Tarif approuvé" : "Approved price";
          const link = card.querySelector("a");
          link.href = "/console/?lang=" + lang + "#billing";
          link.textContent = lang === "fr" ? "Voir les conditions" : "View terms";
        }
      }
    })
    .catch(() => {
      /* The static pilot cards remain informational. */
    });
