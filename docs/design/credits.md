# Crédits Stanzy — design reference

The one balance every Outil IA is paid with (ADR 0009, issue #195): the Client's « Mes crédits », buying a Paquet de crédits through SasPay, and the consultant's Tableau de bord → Crédits. Designed in Paper; the screens are the source of truth for layout and copy, this file for behaviour.

Before building any part, open its artboards with the Paper MCP and copy exact values with `get_jsx` / `get_computed_styles`. Copy goes into `fr.json` / `en.json`.

## Never in the repo

- **No prices, no credit costs, no pack sizes.** They live in the Tableau de bord (`credit_pack`, `credit_action_cost`, `credit_settings`). Code, tests, docs and mocks say `XX XXX FCFA`, `XX crédits`, `X cr`.
- **Test payments with a `sk_test_` key only.** Load the `saspay-integration` skill before any payment code.

## Screens

Paper file « Stanzy Immgration consulting », page « Stanzy · Produit », section « 4.1 Crédits Stanzy » (y ≈ 38 470).

| Part | Artboards |
|---|---|
| Mes crédits | `Crédits · 1 Mes crédits · Desktop` / `· Mobile` |
| Recharger | `Crédits · 2 Recharger · Desktop`, `Crédits · 2 Feuille Recharger · Mobile` |
| Paiement en cours | the Consultation's `Paiement v2 · 1 Validez sur le téléphone` → `5 Toujours en attente` (Desktop + Mobile), with the pack in place of the slot and « Mes crédits » as the way back |
| Crédits ajoutés | `Crédits · 3 Crédits ajoutés · Desktop` / `· Mobile` |
| Way in on a phone | `Mon compte · 1b Crédits IA · Mobile`: a « Crédits IA » group in Profil (balance, Recharger, Mes documents, Historique). On a computer the account menu (« Mes crédits », « Mes documents ») is the way in |
| Tableau de bord | `Tableau de bord · Crédits · Desktop` / `· Mobile`, `Tableau de bord · Codes promo · Variante — Paquets de crédits · Desktop` |
| Parts | `Design system · Crédits`; illustration `Crédits` on `Design system · Illustrations & Stanzy` |

## Where they are built

| Screen | Route | View |
|---|---|---|
| Mes crédits (+ mobile Recharger sheet) | `/mon-espace/credits` | `features/credits/views/my-credits-view.tsx` |
| Recharger (desktop page) | `/mon-espace/credits/recharger` | `views/recharge-view.tsx`, `components/recharge-form.tsx` |
| Paiement en cours → Crédits ajoutés | `/mon-espace/credits/achat/<purchaseId>` (SasPay's `return_url`) | `views/purchase-view.tsx` |
| Facture (PDF) | `/api/credits/invoices/<purchaseId>`, owner or consultant | `server/invoice-route.ts` |
| Tableau de bord | `/credits` (admin host) | `views/credits-admin-view.tsx` |

No e-mail is sent for a purchase yet: the Facture is on « Crédits ajoutés » and in the Registre. An e-mail needs its Paper design first.

## Rules the screens imply

- **One balance, shown first.** Navy balance card with the Crédits illustration. « Recharger » sits on the card (desktop) or in the bottom bar (mobile).
- **Costs are shown before use.** « Ce que coûtent les outils » lists each Action IA's cost (desktop card, mobile row opening a sheet). An action with no cost set is hidden from Clients and marked « Non réglé » in the dashboard.
- **Registre.** Newest first: Utilisé (rouge −), Remboursé (leaf +, « l'action n'a pas abouti »), Achat (leaf +, network, amount paid, « Facture »), Offerts (bienvenue or the consultant's gift, leaf +), Correction.
- **Recharger.** Desktop: step 1 « Choisissez un paquet » (tiles from the dashboard, active packs only, smallest first), step 2 « Paiement » exactly as the Consultation's step 3 (country, networks from SasPay `my-rates`, number, « Payer »). Summary: the pack, « Solde après l'achat », promo code, SasPay fees (`ADD_ON`, paid by the Client), total. Mobile: one bottom sheet over Mes crédits (tiles, network row « Changer », « Code promo », total, « Payer »).
- **Paid means SasPay `SUCCESS` only**, read from `verify` or a verified webhook. Credits are written once per payment (`purchase:<paymentId>` is unique in the Registre). A redirect or `PENDING` never credits.
- **Crédits ajoutés.** Stanzy (wave), « Crédits ajoutés, <prénom>. », the new balance, the receipt (pack, promo, fees, paid, network, time, « Télécharger la facture (PDF) »), then « Utiliser un outil IA » and « Voir mes crédits ».
- **Codes promo** get « Paquets de crédits » in « Services »; a code applies to the services ticked.
- **Dashboard.** Coût par action (one row per action, « Enregistrer » enabled once changed), Crédits de bienvenue, Paquets de crédits (« En vente » / « Retiré », « Modifier », times sold). Mobile: segmented « Coûts » / « Paquets », rows open sheets.

## States to cover

Loading → skeletons shaped like the content (ADR 0006); mutations end in a toast. Payment states reuse the Consultation's (`Validez sur le téléphone`, `Page SasPay`, `Vérification`, `Refusé`, `Toujours en attente`).
