## Agent skills

### Issue tracker

Issues and specs live as GitHub issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Branching (mandatory)

Every feature or issue gets its own branch (`feat/<name>`, `fix/<name>`, `docs/<name>`, `chore/<name>`), cut from up-to-date `main` before the first edit. Push that branch and land it on `main` through a PR. `main` is branch-protected on GitHub (PR required, admins included, no force-push), so a direct push to `main` is rejected.

### Triage labels

Default canonical labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Folder structure (mandatory)

Code is organised **by feature** under `src/features/<feature>/{views,components,data,hooks,server,lib}`, after `code-with-antonio/resonance`. Routes under `src/app/` are thin shells that import a `<FeatureView />`. Every agent MUST read `docs/agents/folder-structure.md` before creating a new file, moving a file, or writing a spec. Deviations require an ADR.

### Data fetching (mandatory)

tRPC data is prefetched in the route and read with `useSuspenseQuery` under a skeleton; mutations end in a toast. Every agent MUST read `docs/agents/data-fetching.md` before writing code that calls tRPC (ADR 0006, summary in `AGENTS.md`).

### Security (mandatory)

Changes at a **trust boundary** are reviewed with the `security-audit` skill and hold the project's security rules. Every agent MUST read `docs/agents/security.md` before planning, specifying or changing: an id-taking procedure or API route, a permission or consultant check, sign-in or account flows, uploads and stored files, secret links or tokens, payments, webhooks or cron, text a Client types that reaches a PDF, e-mail, CSV or HTML, the service worker, a public (signed-out) mutation, or a CI workflow holding secrets.

### SEO (mandatory)

Public pages keep the SEO baseline: shared metadata, a share card per language, one H1, structured data, sourced facts. Every agent MUST read `docs/agents/seo.md` before adding or renaming a public page, or changing its title, description, headings, copy, images or links.

### Consultation (mandatory)

The paid Consultation (booking, payment, promo codes, Mon espace, the dashboard's Consultations, Codes promo and Aperçu, its e-mails) is designed in Paper. Every agent MUST read `docs/design/consultation.md` before planning, specifying or building any part of it. Its motion (the public Consultation page included) is specified in `docs/design/consultation-motion.md`: every agent MUST read it before animating any Consultation screen, and adds a row there before building a new motion.

### Design first in Paper (mandatory)

No frontend work (page, screen, state, component, e-mail, or a visible change to one) starts before it is designed in Paper, desktop and mobile. Built screens with no design get their artboards before they are changed again. Every agent MUST read the « Design work » section of `AGENTS.md` and the feature's `docs/design/<feature>.md` before touching UI.

### Tailwind — no arbitrary values (mandatory)

The editor's `tailwindcss(suggestCanonicalClasses)` warning is a hard rule, not a nag. **Do not ship `className` strings containing `[...]` arbitrary values** — not for colors, spacing, radius, font-size, line-height, letter-spacing, shadow, or anything else — when a canonical class or project token exists.

- **Colors.** Use the brand tokens exposed in `src/app/globals.css` (`@theme inline`): `rouge`, `crimson`, `rose`, `blush`, `navy-deep`, `navy-80`, `steel-blue`, `ice-blue`, `off-white`, `fog`, `fog-light`, `slate`, `slate-mute`, `ink`, `ink-deep`. Never write `bg-[#CC1627]` — write `bg-rouge`. If a hex you need is missing, add a new `--color-*` to `globals.css` with a one-line comment, then use it.
- **Spacing / sizing.** Prefer Tailwind's canonical scale (`w-4`, `h-11`, `px-6`, `py-14`, `gap-3.5`, `rounded-2xl`, …). Pick the nearest canonical step; a 1–2px drift is fine. Arbitrary pixel values are only acceptable when a design dimension has no reasonable canonical equivalent AND matters (e.g. a 42px pill height) — and even then, prefer refactoring the design to the nearest canonical step.
- **Typography.** Use `text-sm`, `text-base`, `font-semibold`, `tracking-wide`, etc. Reserve `text-[clamp(...)]` only for responsive-headline clamps that have no canonical analogue.
- **Opacity / translucency.** Use slash shorthand (`bg-white/10`, `text-navy-deep/60`), not `bg-[rgba(...)]`.

When touching a file, clean its arbitraries as you go. New components ship with zero `[...]` by default.
