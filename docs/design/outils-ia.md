# Outils IA — design reference

This file covers the Outils IA of the main site (issue #196, ADR 0009):

- **Lettre explicative.** One letter, written from the Client's situation and the PDFs that prove it. The **Lettre de référence** (#199) follows the same path.
- **Recherche CNP** (#197). It has a free part and a paid part.
  - **Free.** Search the official CNP 2021 list and read a code's record.
  - **Paid.** From a record, write the **Description de poste** (the User's tasks) or the **Attestation de travail** (Lettre de référence, #199) with those tasks.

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
| 1 Free search, public | `Recherche CNP · 1 Recherche gratuite`. On desktop the list and the record sit side by side, and the record ends with the « Rédigez vos documents » block. |
| 1b CNP record, mobile | `Recherche CNP · 1b Fiche CNP · Mobile`, with « Mes tâches · X cr » and « Attestation · X cr » at the bottom |
| 2 Write | `Recherche CNP · 2 Rédiger` |
| 3 Job description | `Recherche CNP · 3 Description de poste` |

The attestation itself opens in the shared editor, the same one as the Lettre explicative. Its own screens come with #199.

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
- the CNP result row;
- the « Rédigez vos documents » block;
- the « Vers l'attestation » card;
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
   - The User types a job title or a code. The search matches the official titles and the **example titles** of CNP 2021, with no AI.
   - Each result row shows the code, the title and the TEER.
   - Clicking a code opens its record:
     - TEER and Entrée express eligibility;
     - official main tasks;
     - category-based draws;
     - the link to the Statistique Canada record and the source version.
   - This part is the essential: it is free, and one public page per code brings traffic.
2. **Write** (signed in, paid). The record ends with « C'est votre poste ? Rédigez vos documents » and two choices, each showing `X cr`:
   - **Description de poste**: the User's tasks for this job at this employer.
   - **Attestation de travail**: the full Lettre de référence (job, dates, hours, salary, tasks).

   The form asks for:
   - the chosen code (changeable);
   - the User's title at the employer;
   - the employer and city;
   - what the User does day to day (optional);
   - an old job description (optional).

   For the attestation, the form also asks for dates, hours, salary and signatory.

   The form shows « Remboursé si la rédaction échoue ».
3. **Job description.**
   - 8–12 tasks, written in the present tense and in the User's name.
   - They stay faithful to the code's main tasks without copying them. A side card checks that they cover those tasks.
   - The tasks are editable and include 3 free retouches. Word export is free.
   - « Ce que Stanzy a trouvé sur l'employeur » cites its sources.
   - « Faire mon attestation · X cr » turns the tasks into the attestation. It costs less, because the tasks are already paid for.
   - The result is saved in Mes documents.

## Rules

- **Costs before use.** Every paid action shows `X cr` on the control itself. Free actions say « gratuit » or show no cost.
- **Truthful tasks.** The Description de poste must describe what the User really does: the agent compares the attestation with the declared CNP code. The screens say so.
- **AI consent at first use.** Show it once per account (`aiConsentAt`).
- **Imported files are private and temporary.** They are encrypted, deleted after use, and purged after 24 h.
- **Mobile is its own design.** It uses bottom bars and bottom sheets, not the desktop toolbars.

## Backend this design needs (not built yet)

The socle (#196 part 1, PR #208) built only RETOUCH, on plain text. The design also needs:

- Rich-text documents (TipTap JSON).
- New actions: DRAFT, SPELLCHECK and CHANGE.
- PDF and DOCX export that renders the formatting and the signature.
- Recherche CNP (#197):
  - the CNP 2021 dataset in the database, with its example titles;
  - a public search and one page per code;
  - the actions JOB_DESCRIPTION and REFERENCE_LETTER, the second with a reduced cost when it starts from a paid Description de poste;
  - web search on the employer.

## Where they are built

Not built yet.
