# Outils IA — design reference

This file covers the Outils IA of the main site (issue #196, ADR 0009):

- **Lettre explicative.** One letter, written from the Client's situation and the PDFs that prove it. The **Lettre de référence** (#199) follows the same path.
- **Recherche CNP** (#197).
  - A free, public search of the official CNP 2021 list.
  - A paid AI search, which finds the code from a job title, from a title plus employer, or from an imported list of tasks.

The CV and the Lettre de motivation are **not** here. They belong to Stanzy Jobs, a separate application on its own subdomain (issue #211), which gets its own design.

The screens in Paper are the source of truth for layout and copy. This file is the source of truth for behaviour. Before building any part, open its artboards with the Paper MCP and copy exact values with `get_jsx` / `get_computed_styles`. Copy goes into `fr.json` / `en.json`.

## Never in the repo

- **No credit costs.** Each Action IA's cost lives in the Tableau de bord (`credit_action_cost`). Code, tests, docs and mocks say `X cr`.

## Screens

Paper file « Stanzy Immgration consulting », page « Stanzy · Produit ». Each artboard below exists as `· Desktop` and `· Mobile`, unless marked otherwise.

### Lettre explicative (y ≈ 45 300 desktop / 46 400 mobile)

| Step | Artboards |
|---|---|
| Overview | `Outils IA · Parcours · Lettre explicative` (8 step cards) |
| 1 Describe and attach | `Lettre explicative · 1 Expliquez votre situation` |
| 2 Draft in progress | `Lettre explicative · 2 Rédaction en cours` |
| 3 Editor | `Lettre explicative · 3 Éditeur` |
| 3b Formatting | `Lettre explicative · 3b Mise en forme · Mobile` (mobile sheet only) |
| 4 Spellcheck | `Lettre explicative · 4 Corriger les fautes` |
| 5 Sign | `Lettre explicative · 5 Signer` |
| 6 Signed, export | `Lettre explicative · 6 Signée · Exporter` |

### Recherche CNP (y ≈ 47 500 desktop / 48 600 mobile)

| Step | Artboards |
|---|---|
| 1 Free search, public | `Recherche CNP · 1 Recherche gratuite` (desktop: list plus record side by side) |
| 1b CNP record, mobile | `Recherche CNP · 1b Fiche CNP · Mobile` |
| 2 AI search | `Recherche CNP · 2 Recherche IA` |
| 3 AI result | `Recherche CNP · 3 Résultat IA` |

### States kept from the first pass (y ≈ 42 200 / 43 300)

| State | Artboards |
|---|---|
| Mes documents | `Outils IA · 1 Mes documents` |
| AI consent, at first use | `Outils IA · 2 Consentement IA` / `2 Feuille Consentement IA · Mobile` |
| PDF import: compression, refusal over 20 pages | `Outils IA · 3 Importer un PDF · Compression`, `3b … Refusé (40 pages)` |
| Superseded editor (do not build) | `Outils IA · 4 / 4b / 4c Éditeur · Retouche…` |

### Parts

The parts are on `Design system · Outils IA` (x = 8 200, beside the other boards):

- composer;
- formatting toolbar;
- selection bubble;
- the CNP result row and the proposed-code card;
- the « Demander à l'IA » call-out;
- the mobile bottom toolbar;
- the Mise en forme, Fautes, Signer and Exporter sheets.

## Lettre explicative flow

1. **Open the tool.** A sidebar on desktop (a history button on mobile) lists the recent letters, so the screen works like a chat app.
2. **Describe and attach.** The composer takes the situation plus PDFs (20 pages and 10 MB max per file).
   - The cost and the balance show before the click: « X cr · solde N ».
   - « Écrire moi-même, sans IA » opens an empty editor at no cost.
3. **Draft in progress.**
   - The thread shows the steps.
   - The Client can leave: the draft waits in Récents.
   - If the run fails, the credits come back.
4. **Editor (Word-like).** Writing, formatting, signing and exporting are free:
   - style (Titre, Sous-titre, Texte), font, size, line spacing;
   - bold, italic, underline, strikethrough, alignment, lists.
   
   The AI is called only from:
   - **Retoucher**, in the selection bubble. It shows the free quota (« gratuit 2/3 »).
   - **Corriger les fautes**, which charges `X cr` and returns a list: Ignorer / Accepter / Tout accepter. Nothing changes until the Client accepts.
   - **Demander un changement…**, in the Assistant panel, which charges `X cr`.
5. **Sign.**
   - The Client draws or types a signature, in black or blue ink (`INKS`), with the existing `SignaturePad`.
   - « Poser dans la lettre » places it under the text, where it can be moved.
6. **Export** to PDF or Word, with formatting and signature included. Export is free.

## Recherche CNP flow

1. **Free search** (public, signed out, indexable; follow `docs/agents/seo.md`).
   - The Client searches by title or code in the CNP 2021 list imported into the database.
   - Each result row shows the code, the title and the TEER.
   - The record shows:
     - TEER and Entrée express eligibility;
     - official main tasks;
     - category-based draws;
     - the link to the Statistique Canada record and the source version.
   - Under the results, « Demander à l'IA » leads to the AI search. On mobile it shows as a row, and the record shows « Tâches pour mon entreprise · X cr ».
2. **AI search** (signed in). The Client picks one of three modes, each with its cost:
   - Intitulé;
   - Intitulé + entreprise;
   - Liste de tâches (import a PDF, Word file or photo; the import rules of the socle apply).

   The form shows « Remboursé si la recherche échoue ».
3. **AI result.**
   - **Proposed codes.** 1–3 codes, each with a label (Le plus proche / Possible si… / Moins probable) and the reason for the choice.
   - **Tasks.** They are written for this job at this employer. The Client can edit them, and they save automatically.
   - **Employer.** « Ce que l'IA a trouvé sur l'entreprise » cites its sources.
   - **Actions.** « Exporter en Word » and « Générer la lettre de référence → » (#199).
   - **History.** The result is saved in Mes documents.

## Rules

- **Costs before use.** Every paid action shows `X cr` on the control itself. Free actions say « gratuit » or show no cost.
- **Official codes only.** The server checks every code the AI returns against the CNP 2021 list. The screens say so.
- **AI consent at first use.** Show it once per account (`aiConsentAt`).
- **Imported files are private and temporary.** They are encrypted, deleted after use, and purged after 24 h.
- **Mobile is its own design.** It uses bottom bars and bottom sheets, not the desktop toolbars.

## Backend this design needs (not built yet)

The socle (#196 part 1, PR #208) built only RETOUCH, on plain text. The design also needs:

- Rich-text documents (TipTap JSON).
- New actions: DRAFT, SPELLCHECK and CHANGE.
- PDF and DOCX export that renders the formatting and the signature.
- Recherche CNP (#197):
  - the CNP 2021 dataset in the database, with a public search;
  - the three AI modes, with server-side code validation;
  - web search on the employer.

## Where they are built

Not built yet.
