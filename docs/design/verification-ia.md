# Vérification IA — design reference

The paid check of a candidate's Expérience professionnelle and Preuve de fonds against Entrée express rules (issue #214). It ends in a Rapport de vérification (PDF) with a Note de conformité. Designed in Paper. The screens are the source of truth for layout and copy. This file is the source of truth for behaviour.

Before building any part, open its artboards with the Paper MCP and copy exact values with `get_jsx` / `get_computed_styles`. Copy goes into `fr.json` / `en.json`.

## Never in the repo

- **No price.** The price lives in the Tableau de bord, like the Consultation's. Code, tests, docs and mocks say `XX XXX FCFA`.
- **No proof-of-funds amounts.** The minimum table by family size lives in the Tableau de bord, sourced from the IRCC page (`src/features/shared/data/ircc-sources.ts`).
- **No « fraude ».** An anomaly is an « incohérence à vérifier ». The Note de conformité is never called « chances » or « probabilité ».
- **Test payments with a `sk_test_` key only.** Load the `saspay-integration` skill before any payment code.

## Screens

Paper file « Stanzy Immgration consulting », page « Stanzy · Produit », section « 4.5 Vérification IA ». Desktop row y ≈ 53 406, mobile row y ≈ 54 700. Columns x = 0, 1640, 3280, 4920, 6560, 8200, 9840.

| # | Part | Desktop | Mobile |
|---|---|---|---|
| 1 | Page publique `/outils/verification-ia` | `Vérification IA · 1 Page publique · Desktop` (x 0) | `· Mobile` (x 0), sticky CTA at the bottom |
| 2 | Vos pièces (form + checklist) | `· 2 Vos pièces · Desktop` (x 1640) | `· Mobile` (x 1640) |
| 3 | Payer | `· 3 Payer · Desktop` (x 3280) | `· Mobile` (x 3280) |
| 4 | Analyse en cours | `· 4 Analyse en cours · Desktop` (x 4920) | `· 4 Analyse · Mobile` (x 4920) |
| 5 | Rapport (in Mon espace) | `· 5 Rapport · Desktop` (x 6560) | `· Mobile` (x 6560) |
| 6 | Rapport PDF, A4 page 1 (794×1123) | `· 6 Rapport PDF · A4 page 1` (x 8200) | none: it is the same PDF |
| 7 | Tableau de bord → Vérifications IA | `· 7 Tableau de bord · Desktop` (x 9840) | `· Mobile` (x 9840), « Plus » tab active |

Parts: row « Vérification IA » on `Design system · Outils IA` (note de conformité, pastilles de verdict, ligne de pièce, papier à en-tête).

Mobbin references (iOS first): DoorDash Dasher (document checklist), Brex (upload rows), Vestiaire (verification progress), Qantas (score card), Cleo AI (AI result summary).

## Rules the screens imply

- **Open to any signed-in Account.** Separate from #82 (the consultant's check after the ITA). Signed-out visitors see the public page; « Commencer » leads to sign-in, then to Mon espace.
- **Form.** Family size; employers (max 3, a Tableau de bord setting); one CNP code per employer, picked with the #197 picker (« Je ne connais pas mon code » lets the AI suggest one); report language FR or EN, defaulting to the site language. No programme field: everything is checked against Entrée express.
- **Checklist per employer.** Required: lettre de référence, 6 dernières fiches de paie. Optional: attestation CNPS, relevés du compte salaire, contrat de travail. **Preuve de fonds:** lettre de la banque. Each row is tagged Requis / Facultatif, with « Ajouter » or « Remplacer ». The navy summary card « Votre vérification » counts « Pièces requises n / N » and keeps « Payer et lancer » disabled until every required piece is in.
- **Pay last.** Payment opens only with a complete checklist. Unpaid files are purged after 24 h. Payment reuses the Consultation's step (SasPay, network, number, fees `ADD_ON`), with promo codes (« valable pour » Vérification IA) and a receipt. Paid means SasPay `SUCCESS` only.
- **Analyse en cours.** A durable run shown as steps: lecture des pièces → lettre de référence vs IRCC → tâches vs code CNP → cohérence et anomalies → preuve de fonds et montant minimum → note et rapport. A side card shows « Paiement reçu » and the receipt. The page can be closed: an e-mail says when the report is ready. On failure: 2 automatic retries, then the consultant is alerted and relaunches from the Tableau de bord. No automatic refund.
- **What is checked.** IRCC requirements for the lettre de référence; tasks against the CNP code (TEER 0–3); consistency across all documents (names, dates, salary, hours); 1 year in 10; the bank letter, the minimum amount for the family size, the origin of funds, the exemptions.
- **Anomalies.** All of them, each with a severity, shown as an « Anomalie » pill and an item in « À faire ».
- **Note de conformité.** /100 per document and overall, computed by our code with fixed weights from the agent's structured result (never a number the model writes). Thresholds 80 / 50 → green / orange / red. Heading « Conformité de vos documents ».
- **Verdict pills.** Conforme (leaf), À corriger (honey), Manquant (slate), Anomalie (rouge).
- **Re-check.** One free re-check within 30 days, on the flagged items. The language can change at the re-check.
- **Next steps.** « Stanzy s'en charge », Consultation, Vérification et soumission (#82). No prices shown.
- **PDF.** Our code draws it from the structured result on the Stanzy letterhead the Factures and Contrats already use: `src/features/invoices/assets/letterhead.pdf` (logo, NIU, watermark, footer with social links and address), loaded and drawn on as in `src/features/invoices/lib/invoice-pdf.ts`. Text stays in the letterhead's blank area (under the logo, above the footer); extra pages are new letterhead pages. Top of page 1: n° `VIA-AAAA-NNNN`, client name, date. Above the footer: the disclaimer (not an IRCC decision, not legal advice) and « page X / Y ». One language per report.
- **Tableau de bord.** List « Vérifications IA » (client, n°, date, note, state), a failure banner with « Relancer », and on a row: the report, a consultant note, « Relancer ». Mobile: segmented « Rapports » / « En cours ».

## Data and security

- Read `docs/agents/security.md` and run the `security-audit` skill before building: uploads, a paid action, a cron purge, and client-written text reaching a PDF.
- Files are encrypted at rest and deleted once the report is made; only the report is kept.
- Files and report are readable by their owner and the consultant only.

## Backend needs (after #197)

| Need | Notes |
|---|---|
| Models | verification (owner, n°, language, family size, state, note, re-check used/deadline), employer rows, uploaded pieces (encrypted, purge date), result JSON, consultant note |
| Settings | price, max employers, minimum funds table, weights, thresholds |
| Agent | eve (as #202), AI Gateway model per ADR 0010, structured output; run in a durable workflow with 2 retries |
| PDF | pdf-lib on `src/features/invoices/assets/letterhead.pdf`, like `invoice-pdf.ts` |
| E-mails | report ready; consultant alert on failure. Each needs its Paper design first |
| Cron | purge of unpaid files after 24 h, files after the report |

Depends on #197, #196, #15, #202.

## States to cover

Loading → skeletons shaped like the content (ADR 0006); mutations end in a toast. Payment states reuse the Consultation's. Analysis: in progress, retrying, failed (consultant notified), done.
