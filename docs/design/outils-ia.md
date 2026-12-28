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

### Lettre explicative (section 4.3, y ≈ 47 840 desktop / 48 940 mobile)

| Step | Artboards |
|---|---|
| Overview | `Outils IA · Parcours · Lettre explicative` (8 step cards) |
| 1 Describe and attach | `Lettre explicative · 1 Expliquez votre situation` |
| 2 Draft in progress | `Lettre explicative · 2 Rédaction en cours` |
| 2b Draft failed | `Lettre explicative · 2b Rédaction échouée` (x = 11 480, end of the row): credits given back, files deleted, « Réessayer » starts a new letter from the same text |
| 3 Editor | `Lettre explicative · 3 Éditeur` |
| 3b Formatting | `Lettre explicative · 3b Mise en forme · Mobile` (mobile sheet only) |
| 4 Spellcheck | `Lettre explicative · 4 Corriger les fautes` |
| 5 Sign | `Lettre explicative · 5 Signer` |
| 6 Signed, export | `Lettre explicative · 6 Signée · Exporter` |

### Recherche CNP (section 4.4, y ≈ 50 620 desktop / 51 720 mobile)

| Step | Artboards |
|---|---|
| 1 Free search, public | `Recherche CNP · 1 Recherche gratuite`. On desktop the list and the record sit side by side; the record ends with one button, « Rédiger mes tâches » (no cost: the thread's questions are free). |
| 1b CNP record, mobile | `Recherche CNP · 1b Fiche CNP · Mobile`, the same single button in the bottom bar |
| 2 Thread, describe the job | `Recherche CNP · 2 Fil · Décrivez votre poste` |
| 3 Thread, questions (free) | `Recherche CNP · 3 Fil · Questions` |
| 4 Job description in the editor | `Recherche CNP · 4 Description de poste · Éditeur · Desktop` / `4 Description de poste · Mobile` (the toolbar's last button opens the attestation) |
| 5 Attestation in the editor | `Recherche CNP · 5 Attestation · Éditeur` |

Both documents open in the shared editor, the same one as the Lettre explicative.

### States kept from the first pass (section 4.2, y ≈ 44 250 / 45 350)

| State | Artboards |
|---|---|
| Mes documents | `Outils IA · 1 Mes documents` |
| AI consent, at first use | `Outils IA · 2 Consentement IA` / `2 Feuille Consentement IA · Mobile` |
| PDF import: compression, refusal over 20 pages | `Outils IA · 3 Importer un PDF · Compression`, `3b … Refusé (40 pages)` |
| Way in from Mon espace | `Mon espace v2 · 7 Accès Outils IA` (desktop: card in the right column; mobile: a row under Stanzy; the account menu's « Mes documents »). Parts on `Design system · Mon espace & messages`, row « Outils IA » |
| Superseded editor (do not build) | `Outils IA · 4 / 4b / 4c Éditeur · Retouche…` |

### Parts

The parts are on `Design system · Outils IA` (x = 9 840, beside the other boards):

- composer;
- formatting toolbar;
- selection bubble;
- the CNP result row;
- the « Rédiger mes tâches ou mon attestation » block;
- the compact CNP record, row « Recherche CNP · fiche compacte »:
  - the band with its FEER gauge;
  - the Entrée express line (eligible, not eligible, mobile pill);
  - the tabs (desktop pill, mobile chips);
  - the duty cards (desktop 2×2 cell, mobile swipe card);
  - the « Tirages par catégorie » and FST block;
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
2. **One button.** « Rédiger mes tâches ou mon attestation », with « Description de poste · X cr » and « Attestation de travail · X cr » under it. It opens a thread for this job, signed in.
3. **Thread, one per job** (« Clinique de l'Espérance · 33102 » in the sidebar; « Nouvel emploi » opens the search).
   - The CNP code is pinned at the top and can be changed.
   - Stanzy asks the User to describe the job. Optional chips: Emploi en cours / Emploi passé / Prime ou revenu (the AI infers the type if none is chosen), and « English » (French by default).
   - Suggested documents under the composer: fiche de poste, document de l'entreprise (RCCM, NIU, attestation d'immatriculation, letterhead), contrat, bulletin de paie. PDF or photo, 20 pages and 10 MB max.
   - The « Vos informations » card: filled once, prefilled from the Account, reused for every letter. Only the full name is required; date and place of birth, CNI or passport number, address and phone are optional.
4. **Questions round (free).** The AI reads the documents and the message, lists what it found (employer, RCCM, address, poste) and what is missing (hours, salary, signatory).
   - The User answers, or clicks « Rédiger ma description · X cr » / « Rédiger mon attestation · X cr » right away.
   - Nothing is debited before the writing. With no document, the thread warns first: « Sans document, X champs resteront à compléter ».
   - Web search on the employer only when no company document is given, with its sources shown.
5. **Description de poste, in the editor.** A real document: a short header (employé, poste, employeur, CNP, période), then 8–12 tasks in the present tense, faithful to the code's main tasks without copying them. The Assistant panel holds the thread and offers « Faire mon attestation · X cr », at a reduced cost because the tasks are paid for.
6. **Attestation, in the editor.**
   - Employer header block (raison sociale, RCCM, NIU, address, phone) prefilled from the company document. « Imprimer sur l'en-tête de l'entreprise » hides it.
   - Missing facts are « [à compléter : …] », highlighted orange. A click fills them in at no cost and with no AI. A counter in the top bar shows how many remain. Export warns but does not block.
   - No « Signer » for the User: a « Signature et cachet de l'employeur » zone instead. Employer e-signing comes later, in its own issue.
   - Translating an existing document is paid (« Version anglaise · X cr »).

## Rules

- **Costs before use.** Every paid action shows `X cr` on the control itself. Free actions say « gratuit » or show no cost.
- **Facts come only from the documents or the User.** The AI invents no employer, date, salary or signatory: anything missing stays « [à compléter] ».
- **Imported documents are deleted** as in the socle; only the extracted facts are kept, encrypted, in « Infos de l'emploi », which the User can see and edit.
- **Sensitive personal data.** Date of birth and ID number in « Vos informations » are encrypted, visible only to their owner, sent to the model only when the letter needs them, editable and deletable in Mon espace. Read `docs/agents/security.md` before building them.
- **Truthful tasks.** The Description de poste must describe what the User really does: the agent compares the attestation with the declared CNP code. The screens say so.
- **AI consent at first use.** Show it once per account (`aiConsentAt`).
- **Imported files are private and temporary.** They are encrypted, deleted after use, and purged after 24 h.
- **Mobile is its own design.** It uses bottom bars and bottom sheets, not the desktop toolbars.

## Backend this design needs (not built yet)

The socle (#196 part 1, PR #208) built only RETOUCH, on plain text. The design also needs:

- New actions: SPELLCHECK and CHANGE (« Corriger les fautes », the Assistant, « Demander un changement »). The Lettre explicative draft is built (see below).
- Recherche CNP (#197):
  - the CNP 2021 dataset in the database, with its example titles;
  - a public search and one page per code;
  - a thread per job, with a free question round (document reading, no debit);
  - the actions JOB_DESCRIPTION and REFERENCE_LETTER, the second with a reduced cost when it starts from a paid Description de poste, plus TRANSLATE;
  - « Vos informations » (per Account) and « Infos de l'emploi » (per thread), encrypted;
  - web search on the employer, only without a company document.

## Where they are built

| Part | Where |
|---|---|
| CNP 2021 list (codes, titles, example titles, record lines, FR and EN) | tables `cnp_unit_group`, `cnp_term`, `cnp_element`; loaded by `node scripts/import-cnp.ts <elements-en.csv> <elements-fr.csv>` (files: `CNP_ELEMENTS_URL`) |
| Free search and record (public tRPC) | `cnp.search`, `cnp.record` in `features/cnp/server/cnp-router.ts`; ranking in `features/cnp/lib/cnp-search.ts` |
| Search page | `/outils/cnp` → `features/cnp/views/cnp-view.tsx` (`CnpSearch`); the query lives in `?q=` |
| One page per code | `/outils/cnp/<code>` (static, made on first visit, in the sitemap): results and record side by side on a computer, the record alone with its bar on a phone (`CnpRecord`, `CnpRecordBar`). With no query, the results column lists the code's minor group (« Même groupe · 331 ») |
| Tirages par catégorie and FST on the record | `features/cnp/lib/cnp-programs.ts`: IRCC's category lists and the FST groups, copied with their source pages and dates. Check both pages again each year |

| Shared editor (Rédiger part 1) | `/mon-espace/outils-ia` (Mes documents) and `/mon-espace/outils-ia/documents/<id>` → `features/ai/views/ai-editor-view.tsx`. Tiptap, limited to the nodes in `features/ai/lib/document-body.ts` (`documentBodySchema`, checked on every save); the server derives `content`, the plain text the AI reads. Toolbar and mobile « Mise en forme » sheet in `components/editor-toolbar.tsx`; Signer in `components/signature-sheet.tsx`; Retouche from the selection bubble (`hooks/use-retouche.ts`), whose text the editor puts in place. PDF and Word draw the formatting and the signature (`server/document-export.ts`) |
| Fil CNP (Rédiger part 2) | `/mon-espace/outils-ia/cnp?code=<code>` (a new job, from the record's « Rédiger mes tâches », signed in) and `/mon-espace/outils-ia/cnp/<id>` → `features/cnp/views/cnp-thread-view.tsx` (Paper `Recherche CNP · 2p / 3p / 3q … Partie 2`). Procedures `cnp.threads.*` (`features/cnp/server/cnp-thread-router.ts`, every one through `ownThread`). A free questions round (`ask`, 3 per job, 10 a day per Account) runs in `cnp-round-workflow.ts`: one step reads the imports and the message and keeps the facts, so nothing the Client wrote enters the workflow log; the imports are deleted after. Facts and messages are sealed (`features/ai/server/sealed-text.ts`, ADR 0007's envelope). What is missing is computed from the facts (`requiredFacts`), never by the AI; answers and « Infos de l'emploi » save facts with no AI and no round. Joined files become a PDF under the import limits in the browser (`features/ai/lib/import-pdf.ts`, `hooks/use-imports.ts`) |
| Lettre explicative, backend (#198, PR 1) | Procedures `loe.*` (`features/loe/server/loe-router.ts`, every one through `ownLetter`). `loe.draft` spends `LOE_TEXT` (text only) or `LOE_DOCUMENTS` (with files) at once, keeps the request sealed on `loe_letter`, and writes in `loe-draft-workflow.ts`: one step reads the documents, picks a Modèle interne (`loe_case`, seeded by its migration, the AI chooses) and saves an `ai_document` (« Objet : … » in bold, then the paragraphs) plus the sealed notes on what is « [à compléter] ». A failure gives the credits back; the imports are deleted after. Model rules in `loe-write.ts` (`NEVER_INVENT`). Screens: see the next row |
| Lettre explicative, screens (#198) | `/mon-espace/outils-ia/lettre` (composer, `LoeNewView`) and `/lettre/[letterId]` (Rédaction en cours / échouée, `LoeLetterView`) in `features/loe/views/loe-view.tsx`; Récents in the sidebar (a sheet on a phone). The cost and the balance show before « Rédiger » (`credits.offer`, `credits.balance`). A written letter opens in the shared editor. Ways in: the Outils menu (« Lettre explicative », tagged « IA », left out of « N outils gratuits »; `Menu Outils · B3 Retenu`) and the CNP sidebar's Raccourcis |

Not built yet:
- The Tableau de bord screen that edits the Modèles internes.
- The Assistant panel, « Corriger les fautes » and « Demander un changement » (part 3): the mobile bar shows only Mise en forme, Gras and Signer until then.
- The thread's paid actions « Rédiger ma description / attestation · X cr » (part 3) and the « Vos informations » card (part 4): hidden until then.

The share card `cnp` (Marketing Stanzy · `Partage · FR|EN · /outils/cnp`) shows a small CNP record (band, FEER gauge, Entrée express, tirages par catégorie). Exported to `public/og/<locale>/cnp.jpg`.
