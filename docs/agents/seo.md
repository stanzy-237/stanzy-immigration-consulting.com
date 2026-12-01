# SEO

A **public page** is any page a signed-out visitor can open. Each one must be found by Google and Bing, quoted by AI search (ChatGPT, Perplexity, Gemini, AI Overviews), and previewed when shared. The audit of 27 Nov 2026 set the baseline below (PRs #184–#189); every change keeps it.

## Steps

1. **Name the public pages the change touches**: a new route, a renamed URL, new or changed copy, headings, title, description, images or outbound links, a new tool or service.
2. **Hold every rule below** for each of those pages, in French and English.
3. **Check the served HTML** on the dev server (`curl` the page) against *Done*.

Done when every touched page passes *Done* in both locales and the tests pass.

## Rules

### Metadata

- `generateMetadata` returns `shareMetadata({ locale, path, card, title, description })` (`src/lib/share-metadata.ts`). It writes the title, description, canonical, `fr` / `en` / `x-default` hreflang, Open Graph and Twitter tags. Pages call it; they never write `openGraph` or `alternates` by hand.
- **Title**: the page's own words with its main keyword, 30–60 characters. The layout appends « | Stanzy »; the home page sets `title.absolute`.
- **Description**: 120–160 characters in both `fr.json` and `en.json`, saying what the page gives and to whom.
- **Kept out of the index** with `indexable: false` (noindex, no canonical, still a card): private links (offer, meeting), sign-in and account pages, booking and payment steps, and pages not launched yet. When such a page launches, drop `indexable: false` and add it to the sitemap.

### Share card

- Every page that calls `shareMetadata` has a 1200 × 630 card per language: designed in Paper (page « Marketing Stanzy », artboards `Partage · FR|EN · /path`), exported as JPG to `public/og/<locale>/<card>.jpg`, its name added to `SHARE_CARDS`. `share-metadata.test.ts` goes red when a file is missing.
- A card's words are in its own language; its illustration is wordless or has an FR and an EN variant (design rules in `AGENTS.md`).
- Blog articles get a generated card (`src/app/[locale]/blog/[slug]/opengraph-image.tsx`); only PNG and JPEG covers are drawn on it.

### URLs and crawling

- A new indexable route goes into `PAGES` in `src/app/sitemap.ts`. Noindex routes stay out of it. Signed-in areas stay disallowed in `src/app/robots.ts`.
- Renaming a public URL means a permanent redirect from the old address, plus updated internal links and sitemap.

### Headings and copy

- **One `<h1>` per page.** A phone-only title duplicating the desktop one is `<p role="heading" aria-level={1}>`. Headings go in order.
- A `<br />` inside a heading has a space before it (`{' '}<br />`) so the words stay apart in the text search engines read.
- Each calculator or tool page ends with `<ToolAnswers tool="…" />` (« En bref »): two questions people actually search for, each an H2 answered in 40–60 words, copy in `ToolAnswers.<tool>` in both message files, sources in `ircc-sources.ts`. A new tool gets its own key.
- **Facts are consistent and sourced.** A fact lives in one place and every page says the same thing (no duration, fee or score that contradicts another page). A figure that cannot be sourced is left out. Prices stay in the dashboard catalogue.
- French typography: a non-breaking space (` `) before `?`, `:`, `!`, `;`, inside « », and between a number and its unit (`4 Mo`).
- Every meaningful image has `alt` text in the page's language; decorative ones have `alt=""` or `aria-hidden`.

### Structured data

- JSON-LD is rendered with `<JsonLd>` (`src/components/json-ld.tsx`). In place: the organization (layout), FAQPage (home FAQ, `ToolAnswers`), BlogPosting + BreadcrumbList (articles).
- Structured data describes only what the page shows: FAQ questions and answers are the visible text, word for word.
- A new type is checked in Google's Rich Results Test after deploy.

### Official sources

- Link IRCC / Canada.ca in the visitor's language: one `{ fr, en }` pair per source (`src/features/shared/data/ircc-sources.ts`, or a `LineSource` with `{ fr, en }`).
- Add a link only after loading the page: Canada.ca refuses `curl`, so load it in headless Chrome. Take the French address from the English page's own language link, never by translating the path.

## Done

For each touched page, in `/fr` and `/en`, the served HTML has:

- a `<title>` ending « | Stanzy » (the home page keeps its own),
- a meta description,
- for indexable pages, a canonical and three hreflang links (`fr`, `en`, `x-default`); for the others, `noindex`,
- an `og:image` that answers 200,
- exactly one `<h1>`,
- JSON-LD that parses and matches the visible text.
