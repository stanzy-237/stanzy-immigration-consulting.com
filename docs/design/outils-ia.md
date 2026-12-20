# Outils IA — design reference

The two Outils IA (issue #196, ADR 0009) and the document editor they share:

- **Lettre explicative**: one letter written from the Client's situation and the PDFs that prove it.
- **CV et lettre de motivation**: one tool. From a job offer and the Client's current CV, it produces a CV in Canadian format and the cover letter for that offer. The two documents are linked and edited side by side. « CV seul » and « Lettre seule » are options of the same tool, not separate tools.

The screens in Paper are the source of truth for layout and copy. This file is the source of truth for behaviour. Before building any part, open its artboards with the Paper MCP and copy exact values with `get_jsx` / `get_computed_styles`. Copy goes into `fr.json` / `en.json`.

## Never in the repo

- **No credit costs.** Each Action IA's cost lives in the Tableau de bord (`credit_action_cost`). Code, tests, docs and mocks say `X cr`.

## Screens

Paper file « Stanzy Immgration consulting », page « Stanzy · Produit ».

### Parcours (current design)

| Step | Lettre explicative (y ≈ 45 300 desktop / 46 400 mobile) | CV et lettre (y ≈ 47 500 desktop / 48 600 mobile) |
|---|---|---|
| Overview | `Outils IA · Parcours · Lettre explicative` (8 step cards, both tools) | — |
| 1 Describe and attach | `Lettre explicative · 1 Expliquez votre situation` | `CV et lettre · 1 Votre offre et votre parcours` |
| 2 Draft in progress | `Lettre explicative · 2 Rédaction en cours` | same screen, title « Je rédige votre CV et votre lettre… » |
| 3 Editor | `Lettre explicative · 3 Éditeur` | `CV et lettre · 2 Éditeur · CV \| Lettre` |
| 3b Formatting (mobile sheet) | `Lettre explicative · 3b Mise en forme · Mobile` | same |
| 4 Spellcheck | `Lettre explicative · 4 Corriger les fautes` | same, on the active tab |
| 5 Sign | `Lettre explicative · 5 Signer` | same |
| 6 Signed, export | `Lettre explicative · 6 Signée · Exporter` | same, per document |

Each artboard exists as `· Desktop` and `· Mobile`, except 3b, which is mobile only (desktop shows a toolbar).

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
- CV | Lettre tabs;
- selection bubble;
- mobile bottom toolbar;
- the Mise en forme, Fautes, Signer and Exporter sheets.

## Flow

1. **Pick the tool** under « Outils ». A sidebar on desktop (a history button on mobile) lists the tool's recent documents, so the screen works like a chat app.
2. **Describe and attach.** The composer takes the situation, or the pasted offer, plus PDFs (20 pages and 10 MB max per file).
   - The cost and the balance show next to the button before the click: « X cr · solde N ».
   - « Écrire moi-même, sans IA » opens an empty editor at no cost.
   - The CV tool adds output chips: CV et lettre (default), CV seul, Lettre seule, Pas d'offre (CV général).
3. **Draft in progress.**
   - The thread shows the steps (documents read, first draft).
   - The Client can leave: the draft waits in Récents.
   - If the run fails, the credits come back (refund saga).
4. **Editor (Word-like).** Writing, formatting, signing and exporting are free:
   - style (Titre, Sous-titre, Texte), font, size, line spacing;
   - bold, italic, underline, strikethrough, alignment, lists.
   
   The Client writes directly, which saves tokens. The AI is called only from:
   - **Retoucher**, in the selection bubble. It shows the free quota (« gratuit 2/3 »), then a cost.
   - **Corriger les fautes**, which spellchecks the whole document and charges `X cr`. It returns a list of corrections: Ignorer / Accepter / Tout accepter. Nothing changes until the Client accepts.
   - **Demander un changement…**, in the Assistant panel, plus frequent suggestions. It charges `X cr`.
5. **Sign.**
   - The Client draws or types a signature, in black or blue ink (`INKS`), with the existing `SignaturePad`.
   - « Poser dans la lettre » places it under the text, where it can be moved.
   - The signature works for both letters and for a CV.
6. **Export** to PDF or Word (.docx), with formatting and signature included. Export is free.

## Rules

- **Costs before use.** Every paid action shows `X cr` on the control itself. Free actions say « gratuit ».
- **AI consent at first use.** Show it once per account (`aiConsentAt`).
- **Imported PDFs are private and temporary.** They are encrypted, deleted after use, and purged after 24 h.
- **Mobile is its own design.** It uses a bottom toolbar (Mise en forme, Gras, Assistant, Fautes, Signer) and bottom sheets, not the desktop toolbar.

## Backend this design needs (not built yet)

Socle #196 part 1 (PR #208) built only the RETOUCH action, on plain text. The design also needs:

- Rich-text documents: TipTap JSON, as in the blog editor. The CV and the letter are linked by one candidature.
- New actions: DRAFT (from the situation or offer plus imports; for the CV tool, 1 or 2 documents), SPELLCHECK (whole document, returns the corrections), and CHANGE (a free-text request).
- PDF and DOCX export that renders the formatting and the signature image.

## Where they are built

Not built yet.
