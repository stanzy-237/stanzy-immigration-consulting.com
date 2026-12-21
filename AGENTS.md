<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Data fetching (mandatory)

Features read and write data through tRPC + TanStack Query, after `code-with-antonio/resonance`. Read `docs/agents/data-fetching.md` before writing a View or component that calls tRPC. In short:

- **Prefetch in the route.** `page.tsx` calls `prefetch(publicTrpc.x.queryOptions(input))` (public, keeps the page static, with `revalidate`) or `prefetch(trpc.x.queryOptions(input))` (behind `requireSession` / `requireConsultant`), then renders `<HydrateClient><FeatureView /></HydrateClient>` (ADR 0006).
- **Read with `useSuspenseQuery`** from `useTRPC()` (`@/trpc/client`), under a `<QueryBoundary fallback={<…Skeleton />}>`.
- **Skeletons, never « Chargement… ».** While content loads, show `Skeleton` blocks shaped like it.
- **Toasts for outcomes.** Mutations invalidate what they changed and call `toast.add({ title, type: 'success' | 'deleted' | 'error' | 'warning' | 'info' })` (each kind has its colour and icon) with a translated title. Field errors stay under their field.
- **Optimistic lists.** Adding, editing, deleting in a User's own list (Étapes, Dépenses) updates the cache at once with `optimisticList` (`src/lib/optimistic-list.ts`), closes the form, rolls back and toasts on a refusal.
- **Prefetch the next tab** (`queryClient.prefetchQuery`) when it is one tap away.
- **Tests** use `createTestTRPC` (`src/trpc/__tests__/test-utils.tsx`): seed the cache as the prefetch would, answer calls with handlers, find toasts by their text.

## Design work (Paper + Mobbin)

**Design first (mandatory, no exceptions).** Always design a page in Paper before coding it. This is the most important rule of frontend work here: an agent never writes or changes UI code, however small (a link, a menu entry, a card, a button), without the Paper artboards for it, desktop and mobile. If the design is missing, stop and draw it first. A new page also needs its **way in**: the menu entry, card or link that leads to it is designed and built in the same piece of work, so the Client can actually reach it (a page with no way in counts as not done).

No frontend work starts before its design is in Paper: a new page, screen, state, sheet, e-mail or component, or a visible change to one, is drawn in Paper first (desktop and mobile), then built from those artboards. A screen that was built without a design gets its artboards drawn before anyone changes it again. Each feature's design doc in `docs/design/` lists its artboards (`consultation.md`, `credits.md`, …): add the rows there in the same piece of work.

Product screens are designed in Paper before they are built. The file is **« Stanzy Immgration consulting »** (id `01M7Z4GSEZCG4NR26V5HX4M13S`), page **« Stanzy · Produit »**.

- **Look before you draw.** Search Mobbin (web first, then iOS) for references to the screen, and cite the screens you borrow from to the user.
- **Use the file's tokens and parts.** Colours, fonts, sizes and radii come from the file's tokens (`var(--color-rouge)`, `var(--font-heading)`, …), which match `src/app/globals.css`. Reuse the existing `Site nav` by cloning it. The footer must match `src/features/landing/components/site-footer.tsx` exactly: copy from `fr.json` (`Home.Footer`), links from `data/footer.ts`, assets from `public/`. The `Site footer` on `Consultation · Page · Desktop` is the reference; clone it.
- **Draw our own illustrations.** Every illustration, spot icon and state visual (waiting, success, error, empty) is made for Stanzy from brand elements: the logo's maple leaf, red swoosh and plane, navy 3.5 px stroke, rouge accent, tinted round ground. Copy their style from the `Design system · Illustrations & Stanzy` board. Stanzy himself is rendered with `mascotSVG(pose)` from `../stanzy_content_studio/video-engine/engine/mascot.js` (look `stanzy`), never redrawn.
- **Log every new part in the design system.** A new illustration or component goes onto a design-system board (section 1.1: `Design system · Illustrations & Stanzy`, `Design system · Booking & payment`, or a new board in that row) in the same piece of work, with a label saying when to use it. Screens use copies of the board version. Done means the board shows every part the new screens use.
- **Keep the canvas organised.**
  - The canvas is laid out as a grid. Each flow has its own band of rows. Desktop artboards (1440 wide) sit above their mobile artboards (390 wide). Columns are 1640 px apart: x = 0, 1640, 3280, 4920.
  - Name artboards `Section · N Étape · Device`, for example `Paiement · 2 Validez sur le téléphone · Desktop`.
  - Variations of an existing screen go in the same row, to its right, named `… · Variante A — <idée>`. Don't move or overwrite the original.
  - A long page (e.g. `Consultation · Page`) keeps its mobile version **beside** the desktop one, in the next column, with variants after it. The row's height is set by the tallest artboard in it.
  - Set artboards to `height: fit-content`. Never let them overlap. If an artboard grows, move every section below it down by the same amount (headers `N.N — titre/nombre/ligne` included) so the gaps stay as they were.
- **No invented facts.** Use `XX XXX FCFA` for prices (prices live only in the dashboard catalogue) and `XXX` for figures. Label sample reviews as examples.
- **Desktop first, then mobile — but mobile is its own design.** Never shrink the desktop layout. Search Mobbin with platform `ios` first, then use mobile patterns: one step per screen, bottom sheets for choices, the main action in a bottom bar, large tap targets, short copy.

## SEO (mandatory)

Read `docs/agents/seo.md` before adding or renaming a public page, or changing its title, description, headings, copy, images or links. Pages get their metadata from `shareMetadata`, a share card per language, one H1, structured data that matches the visible text, and facts that agree site-wide.

## Consultation (mandatory)

Read `docs/design/consultation.md` before any work on the paid Consultation: booking, its payment, promo codes, the Client's Mon espace for it, the dashboard's Consultations, Codes promo or Aperçu, or its e-mails. It lists the Paper artboards to build from and the rules they imply (slot hold, paid only on SasPay `SUCCESS`, promo places, publishing to the Client).

## Consultation motion (mandatory)

Read `docs/design/consultation-motion.md` before animating anything on a Consultation screen, the public Consultation page (« Ce qu'on aborde », FAQ, section reveals) included. It holds the motion rules (only `transform` and `opacity`, ease-out entries under 300 ms, reduced motion kept gentle, tokens from `globals.css`) and one row per interaction. Anything not in its table does not animate: add the row there first, then build it.

## Payments (SasPay)

Consultations and services are paid in Mobile Money through SasPay. Before writing any payment code, load the `saspay-integration` skill (`.agents/skills/saspay-integration/SKILL.md`). The OpenAPI spec at `https://api.saspay.me/api/v1/api-reference/openapi.json` is the source of truth. Supported countries come from `GET /countries/`, and networks per country from `GET /pricing/my-rates/`. Never hard-code a country or payment-method list.
