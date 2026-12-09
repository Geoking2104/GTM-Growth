# Cloud checkout: legal information and customer choices

Reviewed: **29 November 2026**, Europe/Paris. Scope: the planned GTM Growth hosted subscription sold through the website. This is a source-backed implementation and publication checklist, not a finding that the operator, published terms or production service are legally complete.

## Current publication status

The public pages remain a **draft framework with checkout closed**, not final sales terms:

- English: [`/privacy.html#cloud-terms`](../../site/privacy.html).
- French: [`/fr/confidentialite.html#cloud-terms`](../../site/fr/confidentialite.html).
- Existing `#terms` anchors describe site use; `#cloud-terms` describes the Cloud sales framework; `#privacy` is a separate privacy notice, not part of a general personal-data consent.
- `#withdrawal` explains withdrawal from a recent contract. `#cancellation` explains stopping a subscription. These information sections do not themselves submit requests.
- Both Cloud sections are marked `data-terms-status="draft"` and `data-terms-version="2026-11-29-draft"`. Do not treat this version as approved contractual terms or enable paid sales merely because the pages exist.

The page can explain an incomplete configuration honestly; it cannot substitute for missing legally required information. The final operator and seller identification must be completed even if the public site remains free.

Owner decision, 29 November 2026: **KayrosLab will carry payments and accounting once its Kbis registration extract is received.** KayrosLab is in formation and its Kbis is pending. This determines the intended future entity; it does not provide a registration number, tax status or a validated payment account. Paid sales remain closed until the documentary and operational prerequisites are completed.

## Decisions and facts still needed from the owner

| Item | Known context | Required resolution before paid opening |
| --- | --- | --- |
| Contracting seller | The owner chose KayrosLab as the future entity for payments and accounting after receipt of its Kbis. KayrosLab is in formation; registration details remain pending. | Receive and verify the Kbis and applicable tax records, complete the final contracting identity, and align the Mollie organisation/profile and invoicing with that KayrosLab entity. Do not invent registration data or imply that live collection is already approved. |
| Publisher and data controller | The page names Geoffroy de La Tournelle as publication director and gives the project contact. | Identify the effective publisher and controller, which may have different roles from the seller. Do not infer legal personality or registration from a brand. |
| Business identification | No complete verified registration/tax record is present in the reviewed notice. | Publish applicable legal name, legal form, capital, registered office, registration details, business telephone, email and VAT identification or supported tax status. Do not invent a registration number or a VAT exemption. |
| Customer scope | A professional marketing use case does not establish a legally exclusive B2B sales policy. | Decide the eligible customers and reflect their actual capacity in the order. Do not preselect professional status or infer it from an email domain. |
| Price and taxes | Solo €39 and Agency €149 are approved pilot hypotheses; HT/TTC treatment was not established by that approval. | Confirm tax treatment, currency, total payable price, price per billing period and any territorial restrictions. A consumer must receive the total including applicable taxes. |
| Service commitment | Plans and code alone do not determine the agreed service. | Approve included usage, feature availability, support, start date, renewal, term, minimum commitment if any, export and end-of-contract handling. |
| Consumer terms | No actual consumer mediator is identified in the draft. | If consumer sales are offered, appoint/verify the competent mediator and publish its precise contact details; complete withdrawal, conformity-guarantee and cancellation information. |
| Data protection | Existing notice identifies retention and operational points that remain unconfirmed. | Finalise actual controller, billing recipients and roles, contractual/subprocessor arrangements, retention, deletion and transfer information. A template DPA is not a signed arrangement. |

Identification requirements depend on the operator's actual legal status; see [Service Public, website business notices](https://entreprendre.service-public.gouv.fr/vosdroits/F37351). The distinction between contractual processing and consent is explained by the [CNIL](https://www.cnil.fr/fr/les-bases-legales/contrat).

## Applicable consumer baseline

These requirements are relevant when the buyer qualifies as a consumer and the respective provisions apply. A deliberate B2B-only policy would require an actual business decision and an appropriate contract; changing a label in the interface does not settle legal status. Preserve mandatory rights whenever applicable.

| Subject | Product requirement | Primary source |
| --- | --- | --- |
| Information before ordering | Seller identity, contact details, essential features, total price, supply date, contract duration, termination, guarantees, withdrawal and mediation must be understandable before purchase. Include compatibility/interoperability and restrictions where relevant. | [Code de la consommation, L221-5 and L221-7](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000032226878) |
| Paid order | Display the essential offer, total, duration and commitment immediately before the final order; the button must unambiguously indicate an obligation to pay. Show accepted payment methods at the start of the process. | [L221-14](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032226854/2026-04-10) |
| Durable confirmation | Provide the contractual confirmation and applicable withdrawal form on a durable medium, in time for the start of the service. Keep the actual accepted terms and order, not only a link to mutable current terms. | [L221-13](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000032226862/) |
| Withdrawal period | Generally 14 days from conclusion of a distance service contract. Apply the statutory deadline calculation and extension rules; do not implement an unconditional `14 × 24 hours` cut-off. | [L221-18 to L221-20](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069565/LEGISCTA000032221365/2026-07-01) |
| Early service start | Obtain a distinct express request. Explain the proportionate amount potentially due upon withdrawal and the conditions for loss of the right only upon full performance. Missing express request or required information defeats the charge described in L221-25. | [L221-25](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044563179/2026-10-19) |
| Online withdrawal | Since 19 June 2026, applicable contracts concluded through an online interface require a visible free withdrawal function throughout the withdrawal period. Confirm the declaration and send a durable acknowledgement including its content and transmission date/time. | [L221-21](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053310520/2026-07-24), [D221-5](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000053303365/2026-07-08) |
| Withdrawal refund | Handle the applicable refund without undue delay and no later than 14 days after being informed of withdrawal. Use the original payment method unless the consumer expressly agrees otherwise without fees. Track any lawful proportionate service charge separately. | [L221-24](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000032226828/2026-02-12), [L221-25](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044563179/2026-10-19) |
| Online cancellation | Provide an easily accessible online cancellation route, confirmation of receipt and durable information on the effective date and consequences. A withdrawal action is not a substitute. | [L215-1-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000046190107/), [Decree 2023-417](https://www.legifrance.gouv.fr/eli/decret/2023/5/31/2023-417/jo/texte) |
| Digital-service conformity | Continuous digital supply is covered for the contractual supply period. Consumer terms must include the prescribed guarantee box adapted to that duration. | [L224-25-12](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044132956/2026-07-04), [D211-4](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000045981112/2026-07-02) |
| Mediation | The consumer must have effective access to an actual competent mediator. Publish precise details, not merely a statement that mediation exists. | [L612-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032224805/2026-04-21), [L616-1](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069565/LEGISCTA000032223335/2026-06-23/) |
| Privacy information | Identify controller, purposes, legal bases, mandatory/optional fields, recipients, retention, rights and applicable transfers when collecting the data. | [CNIL: informing individuals](https://www.cnil.fr/fr/conformite-rgpd-information-des-personnes-et-transparence) |

### An ongoing Cloud service is not automatically a downloaded content purchase

The current product is described as hosted, continuing access. For implementation, do not map service activation to the digital-content exception in L221-28(13). The service exception in L221-28(1) requires full performance and the specified agreement/acknowledgement; a continuing subscription has not been fully performed merely because a workspace is opened. Any separately sold downloadable content needs its own analysis and must not silently change the subscription's withdrawal treatment. [L221-28](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044563170/2025-05-21).

### Required model material before consumer publication

Complete the official withdrawal form with the **actual seller's** details, rather than publishing placeholder recipient fields. The consumer can also use another unambiguous withdrawal declaration. Use the official model linked from [R221-1 and its annex](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069565/LEGISCTA000032887060/2026-11-20/?anchor=LEGIARTI000053516602).

For continuous digital supply, reproduce the applicable official guarantee box and adapt its supply-period fields once the contract duration is fixed. The framework's short explanation does not replace the **D211-4 annex** required in final consumer terms. The annex is published in [Decree 2022-946](https://www.legifrance.gouv.fr/eli/decret/2022/6/29/2022-946/jo/texte).

The 2026 online withdrawal requirement is additional to the paper/durable form and the existing subscription cancellation flow. A mailto link or a paragraph saying “contact support” does not implement that function. [DGCCRF, withdrawal time limits, updated 2026](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/delais-de-reflexion-ou-de-retractation-comment-sappliquent-t-ils).

## Proposed customer wording for implementation review

These are wording proposals for the final flow after the facts above are approved, not evidence that an acceptance occurred. All checkboxes must start unchecked; server-side validation must enforce required choices as well as the UI.

| Choice or information | French | English |
| --- | --- | --- |
| Contract acceptance | J’ai lu et j’accepte les conditions de vente Cloud présentées pour cette commande. | I have read and accept the Cloud sales terms presented for this order. |
| Immediate start request, when applicable | Je demande expressément que le service commence avant la fin du délai de rétractation de 14 jours. Je conserve ce droit pendant le délai applicable. Si je me rétracte, un montant proportionné au service effectivement fourni pourra être dû, dans les conditions expliquées ci-dessus. | I expressly request that the service starts before the 14-day withdrawal period ends. I retain this right during the applicable period. If I withdraw, an amount proportionate to the service actually supplied may be due under the conditions explained above. |
| Full-performance acknowledgement, where applicable | Je reconnais que je ne perdrai mon droit de rétractation pour ce service qu’après son exécution intégrale dans les conditions légales ; l’activation de l’abonnement ne constitue pas cette exécution intégrale. | I acknowledge that I will lose my withdrawal right for this service only after full performance under the statutory conditions; subscription activation is not full performance. |
| Alternative start choice | Commencer après la fin du délai de rétractation applicable. | Start after the applicable withdrawal period ends. |
| Privacy information, not a mandatory consent checkbox | Vos données nécessaires à la commande et au paiement sont traitées selon notre notice de confidentialité. Les choix facultatifs restent séparés. | Data needed for your order and payment is processed as described in our privacy notice. Optional choices remain separate. |
| Final paid-order button | S’abonner avec obligation de paiement | Subscribe with obligation to pay |
| Withdrawal entry | Renoncer au contrat ici | Withdraw from this contract |
| Withdrawal confirmation | Confirmer la rétractation | Confirm withdrawal |
| Subscription cancellation entry | Résilier mon abonnement | Cancel my subscription |

The start choice must agree with the payment and entitlement timeline. If deferred service start cannot be honoured, do not pretend that choosing it is supported. Keep consumer checkout unavailable until the applicable consumer flow can be completed; do not silently convert that customer into a business buyer. A contractual request to start early and any provider payment mandate are not consent to analytics or marketing.

## Contract timing and backend correspondence

The proposed contract policy is conclusion on the **first server verification of a paid initial payment**, not on a provider redirect or merely on acceptance of the order summary. This is a proposed contractual mechanism, not a universal statutory rule. Final sales terms must expressly reflect it. Preserve the provider's payment timestamp separately from the persisted first verification/conclusion timestamp; using an earlier provider timestamp would contradict this policy when a webhook is delayed.

For an immediate start expressly requested by a consumer, actual service execution still follows provision of the durable confirmation. For a deferred start, the first charge is requested at checkout, while the first paid service period begins on the disclosed deferred date. The summary must explain both dates before payment; the receipt must preserve them. If a confirmation-delivery incident delays actual availability, reconcile the service dates, paid period and any remedy instead of silently consuming the customer's period while access remains blocked.

Deferred start must follow expiry of the applicable withdrawal period. [L221-19](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032226840/2026-09-11) excludes the conclusion day, ends the period at the end of its last day, and extends a deadline that falls on a Saturday, Sunday, public holiday or non-working day to the next working day. An implementation can start at 00:00 on the following day in the applicable calendar, after verifying the relevant territory, timezone and additional non-working days. For example, with the applicable France/Paris calendar and no additional non-working days, a contract concluded on 29 November 2026 reaches its fourteenth day on Sunday 13 December; the deadline extends through Monday 14 December, so a deferred service starts no earlier than 15 December at 00:00 in Paris. This is not `conclusion + 14 × 24 hours`. Missing withdrawal information also requires consideration of the extension under L221-20; a calendar helper is not an eligibility decision.

The local implementation in `src/billing/consent.ts`, `service.ts`, `store.ts`, `receipts.ts` and `access.ts` records distinct contractual choices, saves receipt content and gates live access and recurring setup on the contractual receipt's sending status. `consumer-calendar.ts` applies the France/Paris pilot calendar and accepts additional non-working dates. Live consumer checkout also requires explicit calendar approval; that approval must cover the actual customers' territory and any necessary additions. A successful SMTP submission is the recorded sending event; it does not prove receipt in the customer's inbox. The production delivery mechanism, failed/uncertain-send recovery and actual pre-service confirmation remain to be qualified.

Normal cancellation stops future renewal while preserving the paid service period under the proposed monthly terms. The withdrawal path separately records the declaration, puts the subscription into review, requests an end to recurring collection and issues an acknowledgement. Its `refundStatus: "not_processed"` means exactly that: no refund has been executed by that path. An assigned operational process must decide any lawful proportionate amount, execute and record the refund, and meet the applicable deadline; the acknowledgement is not completion of this work.

These correspondences describe the implementation being prepared and the conditions it must meet. They do not approve the current draft terms, merchant identity or opening of consumer sales. In particular, a configured approval flag or a passing offline test cannot by itself establish that required disclosures were actually provided.

## Contract and event evidence

Retain a reproducible order snapshot with the seller identity, customer/account and workspace, declared customer capacity, plan and limits, prices/taxes/currency, billing interval, service dates, final terms content/version and the exact choices and timestamps. Preserve only the personal data actually needed for the defined purposes. A version string or hash is useful only if the associated content remains retrievable.

Supply the customer with a durable confirmation. A server-only event log is not customer delivery; a link to the current privacy page is not an immutable contractual copy. Record preparation, delivery attempt and outcome separately. An accepted SMTP submission must not be presented as proven inbox delivery. The delivery mechanism must be qualified before it is relied on to open the service.

For withdrawal, let the customer provide or confirm their name, the contract concerned and the electronic destination for the acknowledgement. Preserve the submitted declaration and its date/time. Issue a durable acknowledgement; separately track service termination, recurring-payment cancellation, the refund or proportionate calculation and the result. Acknowledging a request is not proof that a refund has been processed. Do not auto-reject an arguably late request without considering the statutory computation, missing-information extensions and actual contract.

For cancellation, record the subscription, the request, its confirmation, the effective date and the effects on access, future renewals and data. Cancelling a provider mandate and cancelling the customer contract are related operations with separate outcomes; customer messaging must reflect both.

Sources: [L221-13/14](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000032226862/), [L221-18 to L221-28](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069565/LEGISCTA000032221365/2026-07-01), [D221-5](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000053303365/2026-07-08), [L215-1-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000046190107/). The event structure above is an engineering proposal derived from those obligations, not text prescribed verbatim by law.

## Conditions for opening sales

Keep new checkout creation unavailable while any applicable prerequisite is missing. A deployment flag is not proof of legal readiness.

1. KayrosLab's Kbis is received and verified; the applicable seller/publisher/controller facts, payment-account identity, approved customer scope, prices/taxes and service commitments are supplied consistently to the public pages, order summary, Mollie description and receipts.
2. Final, versioned sales terms replace the public draft; the complete content and required annexes are available to the customer. The privacy notice remains distinct.
3. The final order displays the actual due-now and recurring totals; the customer can correct information and make the separate applicable choices without preselected consent.
4. The payment, entitlement and durable-confirmation sequence has been exercised. Offline test results are labelled as such and do not prove Mollie, SMTP or production delivery.
5. Applicable withdrawal, cancellation, refunds and durable acknowledgements are implemented and verified, including provider failures and repeated requests.
6. If consumer sales are offered, final mediation details and the adapted statutory-guarantee box are published, and the service-start alternatives and 2026 withdrawal function are functional.
7. Retention, recipient/subprocessor roles, deletion and transfer information reflects the deployed processing. Optional analytics and marketing choices cannot block ordering.

Completing this checklist does not establish universal compliance or validate a different jurisdiction. Recheck the cited texts and the actual commercial facts when finalising and publishing the terms.
