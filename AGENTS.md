# AGENTS.md

Guidance for AI coding agents working in this repository. The site introduces
SITCON 2027, explains session formats, helps speakers choose one, and accepts and
manages submissions. README.md is the public introduction and quick start; keep
implementation and operational details here. `CLAUDE.md` is a symlink to this
file, so maintain one shared agent guide.

## Stack

React 19, Vite, Tailwind CSS v4, TypeScript, pnpm (npm, yarn and bun are blocked).
Base UI (`@base-ui/react`), TanStack Router (file-based), `clsx` + `tailwind-merge`
(via `cn()`), `lucide-react`.
Run `pnpm check` (typecheck, lint, format check) before finishing a task.

- Import from `src` with the `@/` alias (`@/components/ui/button`, `@/lib/utils`).
- Design source: [Figma — SITCON 2027 CFP 網站](https://www.figma.com/design/QJqFwmJCiOPYwdj9eEpEbU/SITCON-2027-CFP-%E7%B6%B2%E7%AB%99)
  (homepage: node `122-336`).

## Development and verification

- Use the Node version selected by `.nvmrc` (22); `package.json` requires Node
  `>=22.12` and pins `pnpm@12.21.0` (pnpm `>=12`). Use pnpm only.
- Run `pnpm install`, then `pnpm dev` from the repository root. No environment
  variables or backend are needed for frontend development: without
  `VITE_SUBMISSION_API`, the form is a labelled mock and sends nothing.
- `pnpm check` runs typecheck, lint, and formatting checks; run it before finishing.
  `pnpm test` runs Vitest against frontend and Worker code without Google access;
  run it after changing submission behavior.
- `pnpm build` typechecks, builds the browser bundle and a temporary server bundle, then prerenders the five public content pages into `dist/`. `pnpm preview` serves that build. Route generation happens during `pnpm dev` or `pnpm build`.
- `pnpm api:dev` runs the Worker with staging configuration; `pnpm api:deploy`
  deploys the production API. See [Submission API](#submission-api) for setup.
- For Worker changes, bundle without deploying, as CI does:
  `pnpm --dir worker exec wrangler deploy --env="" --dry-run --outdir ../node_modules/.tmp/worker`.
- Do not install or switch toolchains to resolve check failures without the
  user's authorization. Report unavailable checks instead.

## Project map

- `src/lib/`: domain logic, shared validation, deadlines, and API contract;
  browser-only submission code lives in `submission-client.ts`.
- `src/content.json` and `src/forms.json`: copy and form schema (rules below).
- `src/index.css`: design tokens and shared CSS; `src/assets/`: imported artwork.
- `fonts/`: self-hosted fonts; `public/`: files copied directly to build output.
- `worker/src/`: submission handlers, Google integrations, signing, and abuse
  protection. `worker/wrangler.jsonc` configures the API; root `wrangler.jsonc`
  configures static preview hosting.
- `vite.config.ts`: base path, route shells, font processing, image presets,
  and router generation. `.github/workflows/`: checks and site publishing.
- Component and route placement rules are under
  [Where components go](#where-components-go).

## User-facing content

- **All user-facing literals must live in `src/content.json`.** This is the single
  file organizers audit and edit: visible copy, button/link labels, image alt
  text, accessibility labels, placeholders, dates, units, calendar event titles,
  browser metadata, and example text. Outbound URLs also live there.
- Import it with `import content from '@/content.json'`; reference descriptive
  keys grouped by section. Reuse existing entries for shared copy.
- Keep complete sentences in JSON. For dynamic content, use named placeholders
  such as `{title}` and substitute values in code; do not concatenate hardcoded
  words or punctuation. Keep markup and layout in React.
- Body copy rendered by `LinkedText` (session pages, form descriptions) may
  use `[label](https://…)` links and `**bold**`, the only inline markup.
  Keep the bold of the source document; headings and titles stay plain.
- Technical identifiers (route paths, anchors, CSS classes, state values),
  calculated numbers, date-format separators, and empty decorative `alt=""`
  attributes may stay in code. Display labels for technical values belong in JSON.
- SITCON has been free since 2012: tickets are claimed (索票), applied for
  (申請) or registered for (報名), never sold. Never write 購買, 購票, 買票,
  售票 or 票價; 個人支持票 is a donation that comes with a 贈票 at some
  tiers. `src/lib/tickets.test.ts` checks `attend_section` for these words.
- A button's label says where it goes. 投稿說明
  (`site_header.submitGuide`) leads to the 徵稿說明 (`/$type`); 立即投稿
  (`site_header.submitForm`) opens the form (`/submit/$type`). The navbar's
  submit pill (`site-header.tsx`) is one link for the type of the page
  being read (一般議程 elsewhere): it leads to the next step, 立即投稿
  on a 徵稿說明 page and 投稿說明 everywhere else, and hovering it opens
  a glass dropdown that offers both. The three session pages are top-level navbar links, not a nested menu. The mobile menu shows both as buttons.
- Do not create another copy file or hardcode new copy in TS/TSX/HTML. Default browser metadata lives in `metadata`; public page titles and descriptions live in `metadata.pages`, and `metadata.url` is the production canonical base. The one exception is the submission form's questions (below).

For content updates, find the relevant section in `src/content.json`, preserve
its JSON structure and named placeholders, run `pnpm check`, and review with
`pnpm dev`. Vite supplies default metadata for the HTML shell; `PageMetadata` supplies each public page's metadata during prerendering and client navigation.
For the event date, `hero.dateTime` uses `YYYY-MM-DD`; `hero.date` is its displayed
label. Submission countdowns use the speaker schedule described below, not a
separate hardcoded deadline.

The submission form's questions live in `src/forms.json`, transcribed from
the [表單文案](https://docs.google.com/document/d/16AHAPm7jvjMdqDR4sVJiNp4whCUNKsihHCZMWFoR4u4/edit).
`fields` defines every question once: `label`, `description`, `kind`
(`text`, `email`, `tel`, `url` for a single link, `textarea`, `radio`,
`checkboxes`, `select`, `consent`), `required`, `options`, `public` (adds 【公開】),
`showIf` and the Google Sheet `column` it is written to. `forms.<type>.sections`
lists each session type's questions in order, as keys or as
`{ "key": …, …overrides }` for a per-type difference. A section marked
`"shared": true` (基本資料) is answered once: the store keeps its answers in
step across the types' drafts, so its fields must be identical in every form
(checked on load). A section with `closes` (a key of `deadlines` in
`src/lib/deadlines.ts`) stops asking its questions once that deadline
passes: the form shows its `closedDescription` instead, and the Worker
leaves them empty in new submissions and keeps the edited version's
answers. Demo 展's SITCON × Yourator Demo 展 section closes at the `yourator`
row of `session_page.demo.schedule` (`end`; `null` keeps it open). Option labels are also
the values stored in the sheet, as in Google Forms; a `consent` question is
a single-option confirmation. Field and section descriptions support only
`**strong**` emphasis, `[label](https://…)` links and
`[label](mailto:…)` email links, rendered by `LinkedText`.
Transcribe bold spans from the source document; background-color annotations
are editorial notes, not emphasis. Keep spans flat: nested markup, general
Markdown, and HTML are not supported. Keep labels and option labels plain,
since option labels sit inside the control and are written to the sheet.
`toSheetRow()` in `src/lib/submission.ts` maps
a draft to those columns, and its `validateField()` checks each answer
(required, email, tel, url, length) for both the form (on blur and submit)
and the API. `forms.<type>.sheet` names the sheet tab, and the
top-level `sheet` holds the metadata columns written before the answers
(投稿編號, 版本, 狀態, …) and the status labels. Form chrome (button labels, validation messages)
stays in `content.json`. The form has no file uploads: photos, documents
and attachments are collected as links in `url` or `textarea` fields, and
their descriptions ask submitters to grant the 議程組 access.

Submissions go to the API Worker in `worker/` (see [Submission API](#submission-api)):
a standalone Cloudflare Worker that writes to the Google Sheet and sends
mail through the Gmail API. It imports `src/lib/submission.ts`,
`src/lib/deadlines.ts`, `src/lib/session-type-ids.ts` and the JSON files, so
keep those free of React, the DOM and `import.meta.env`; browser-only code
goes in `src/lib/submission-client.ts`. The API contract is in
`src/lib/submission-api.ts`. Email copy lives in `content.submission_email`,
the verify page's in `content.submit_verify`. `/submit/verify` confirms an
address, and `/submit/$type?edit=…` opens an edit link. Without
`VITE_SUBMISSION_API`, the form stays a labelled mock; with it, sends also
need the Turnstile widget (`VITE_TURNSTILE_SITE_KEY`, `turnstile.tsx`), a
Cloudflare iframe that is the one control not built on Base UI. New submissions
save their drafts to `localStorage` (`localDraftStorage` in
`submission-client.ts`: shared answers once, each type's others separately;
a sent type keeps only the shared ones). They are restored on load, dropping
answers that no longer fit; edits save nothing. The notice above the form
(`content.submit_page.draft`) says so and can clear them. Run `pnpm test`
after changing the flow.

Homepage schedules live in `content.attend_section.tickets` and
`content.speaker_section.schedule`. Each item's `start` / `end` is an ISO
timestamp with an explicit timezone (e.g. `2027-01-05T23:59:00+08:00`), or
`null` until announced; a single moment sets only one of them. The status
badges (即將開始 / 進行中 / 已結束) are computed from the dates; an
unannounced item shows no badge and no date. Dates always show in Taiwan
time, and copy with a time of day says 台灣時間. The
speaker items with ids `early` and `submission` also supply the countdowns
(homepage card and session pages), so keep those ids stable: they show the
nearest one not yet passed, ticking every second, and stay on `submission`
once both have. Only `submission`'s `end` closes submissions:
`useSubmissionClosed()` (`src/lib/countdown.ts`) turns every `/submit/…`
CTA into a disabled 投稿已截止 `Button` (footer links into dimmed text) and
replaces the form with the `content.submit_closed` message, live when the
deadline passes; a `null` end keeps submissions open.

Each ticket card in 想來參加年會？ opens a dialog (`ticket-dialog.tsx`) built
from the ticket's `details` in `content.attend_section.tickets`. Its
sections are all optional and shown in a fixed order: `eligibility`
(several `groups` become tabs, e.g. 遠道而來票's regions), `benefits`
(`icon` is a key of `benefitIcons`; `regions` lists the `eligibility`
group labels it shows for, e.g. 港澳's 機票與住宿), `tiers` and `tiersNote`, `steps`,
`dates` (重要日期; each a single `start` or `end`, or a range), `documents`,
`notes` and `faq`. Body text supports the `LinkedText` markup; `titles`
renames a section for one ticket (怎麼贊助). The region tabs in every section share
one choice. Dialog chrome lives in
`attend_section.ticketDialog`. The source of truth is each ticket's HackMD
page (`info`); keep the details in step with it. Every dialog must offer a
next step, picked by `ticketAction()` (`src/lib/tickets.ts`): the `apply`
form while open, 加入行事曆 before then, another open ticket
once closed, else the `info` page (or the form), else 加入行事曆
again (一般票, which has neither until its 索票 link is announced). `pnpm test` fails if a
ticket is left without one at any time. The open dialog is in the URL as
`/?ticket=<id>`, so posts can link straight to a ticket.

Every 加入行事曆 for attendees (the 索票日程 card under the tickets and the
ticket dialogs) subscribes to one calendar, 索票重要時程
(`links.ticketCalendarFile`), through `CalendarMenu`
(`src/components/calendar-menu.tsx`): Google Calendar, Apple Calendar or a
download all use the same file, so subscribers pick up later changes. The
build writes it (`ticketCalendar()` in `src/lib/tickets.ts`, called from
`scripts/prerender.mjs`) from each ticket's opening and 重要日期, so keep
the dates in `content.json` and never add a copy to `public/`. Event titles
live in `attend_section.calendar`; each starts with an emoji for its kind
(`calendar.emoji`: opening, start, deadline), which a 重要日期 row can
override with its own `emoji` (🥳 年會, 📬 results, ✍️ 心得). The speakers' 投稿重要時程
(`links.calendarFile`) is a separate, hand-written file in `public/`.

The session-type quiz lives in `content.session_quiz.questions`. Each answer
carries `scores` for the four results (`espresso`, `presentation`, `open`,
`demo`; see `content.session_quiz.results`), and the highest total wins. On a
tie, the result picked most recently as an answer's top score wins (Q3, then
Q2, then Q1). Espresso and Presentation both link to the 一般議程 page; the
mapping is in `src/lib/session-quiz.ts`.

## Where components go

- `src/components/ui/` — reusable UI primitives (button, tabs, dialog, tooltip, …).
  One file per primitive, named in kebab-case (`button.tsx`, `tabs.tsx`).
- `src/components/` — site-level components composed from the primitives
  (header, footer, session card, …).
- `src/routes/` — one file per route, picked up by TanStack Router's Vite
  plugin (`index.tsx` → `/`, `about.tsx` → `/about`). Each exports
  `Route = createFileRoute('<path>')({ component })`; `__root.tsx` is the
  layout. Use `<Link to="…">` for internal links (type-checked paths).
- Production lives under `/2027/cfp/` (see
  [Production deployment](#production-deployment)). Never write a root-relative `href="/…"` or `src="/…"`:
  route through `<Link>` (or a primitive's `render={<Link … />}`) and import
  assets, so the base path is applied. Add new public content routes to `metadata.pages` in `src/content.json` so they are prerendered; add client-only routes to `routeShells` in `vite.config.ts`. Otherwise direct visits 404 in production.
- The session type ids are `normal` (一般議程), `undefined` (開放議程) and
  `demo` (`src/lib/session-type-ids.ts`), and each is also its pages' path:
  `/normal` (`src/routes/$type.tsx`) and `/submit/normal`. The ids before
  #53 (`general`, `open`) live on in `previousSessionTypeIds`: their old
  paths (`/sessions/general`, `/submit/general?edit=…` in emails already
  sent) redirect, saved drafts move over, and 投稿編號 keeps the `G` / `O`
  letters.
- In-page jumps to a section use `<Link to="/" hash="attend">`, never a raw
  `<a href="#attend">`. The router smooth-scrolls hash links
  (`defaultHashScrollIntoView` in `src/router.ts`, instant under
  `prefers-reduced-motion`), and `scroll-pt-header` on `html` keeps the
  target clear of the header. After a hash navigation has rendered, the
  router also focuses the section's labelled heading unless `hashScrollIntoView`
  is disabled. Shared section headings use `tabIndex={-1}` to receive focus
  without adding a Tab stop. Do not add `scroll-behavior: smooth` in CSS
  (it would also animate the router's scroll to top on page changes) or a
  smooth-scroll library.
- `src/routeTree.gen.ts` is generated by the Vite plugin whenever `pnpm dev` or
  `pnpm build` runs. Never edit it by hand, but do commit it: `tsc` needs it.
- Routes compose components from the places above; do not put primitives
  inline in routes.

## Base UI is a hard requirement

- Any interactive element that affects user experience (buttons, tabs, menus,
  dialogs, popovers, tooltips, selects, checkboxes, switches, inputs, …) **must**
  be built on [Base UI](https://base-ui.com) (`@base-ui/react`).
- Do not hand-roll these behaviors with raw `<div>`/`<button>` plus custom
  keyboard, focus or ARIA handling. Base UI provides accessibility and
  interaction logic; we provide the look.
- Check the Base UI docs for the component's anatomy and props before writing it.
  Version-matched docs ship in the package: `node_modules/@base-ui/react/docs/react/components/<name>.md`.
  They override anything you remember about Base UI.
- Never render a link (`<a>`) through `Button`'s `render` prop — Base UI forbids it.
  Style the `<a>` with `buttonVariants()` from `@/components/ui/button` instead.
- Do not add other headless or pre-styled UI libraries (Radix, shadcn/ui,
  Headless UI, MUI, …).

## Styling

- Primitives live in `src/components/ui/` in the shadcn style: a thin wrapper
  around a Base UI part that owns its own Tailwind classes. The code lives in
  our repo and is meant to be edited.
- We do **not** use shadcn/ui or any pre-styled component library. The site's
  design is heavily customized, so write styles for our design instead of
  adopting a library's defaults.
- Style with Tailwind utility classes. Style Base UI states through its data
  attributes: Tabs `data-active:`, Radio `data-checked:`, popup triggers
  `data-popup-open:`, everything `data-disabled:`, orientation
  `data-[orientation=vertical]:`. Check the docs for the exact attribute names.
- Primitives accept a string `className` and merge it with `cn()` from
  `@/lib/utils`. Wrappers type it as `WithClassName<X.Props>` from `@/lib/utils`.
- Focus ring for every interactive element:
  `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue`.
  The exception is `Input` and `Textarea`, which follow Figma's 表單 Page:
  focus lightens the border instead of showing the blue ring.

## Design tokens (mandatory)

All tokens live in the `@theme` block of `src/index.css`. Tailwind's default
colors, type scale and radii are **reset**, so `bg-white`, `text-sm`,
`rounded-lg` (the default one) and friends do not exist.

- **Every size is a token.** Colors, font sizes, line heights, font
  families, radii, spacing and component dimensions all come from `@theme`,
  so the whole design can be retuned from `src/index.css` alone. Arbitrary
  values — `bg-[#…]`, `text-[24px]`, `rounded-[30px]`, `h-[59px]`, `p-[13px]`,
  `font-['…']`, `leading-[…]` — are **forbidden**, with no exceptions for
  "one-off" sizes. (Selectors like `data-[orientation=vertical]:` and Base UI
  runtime variables like `h-(--popup-height)` are not sizes and are fine.)
- **Spacing** comes from the `--spacing` base. Write spacing classes from
  the **Figma px ÷ 4**, as if it were Tailwind's 4px scale. The design is on
  a 5/10px grid: Figma 10px = `2.5`, 20px = `5`, 30px = `7.5`, 50px =
  `12.5`. The base is actually 3px, so these render at ×0.75 (see below).
  Changing `--spacing` rescales all padding, gaps and spacing-based sizes at
  once.
- **Size tokens use `rem` by default** (px ÷ 16; the px value is in a comment
  next to each token), so they follow the browser's font-size setting.
  Only `mega`, `headline` and `stat` combine a viewport contribution with
  rem inside `clamp()`; their bounds and font-relative contribution stay in
  rem. Keep new size tokens in rem too.
- **Reuse before adding.** If a value is already a token, use it, even if
  the name doesn't mention your component (tabs use `h-control` and
  `text-paragraph`, just like buttons). Snap values within a few px of an
  existing token to that token instead of minting a new one.
- **New tokens only when necessary.** Add one only when a Figma value can't be
  expressed by an existing token or by the spacing scale, and name it
  **semantically** after its role (`control`, `content`), never after its
  value (`59`, `big-2`). Never add a token that has no source in Figma — ask
  instead.
- **Adding a token** requires all of: (1) add it to `@theme` in
  `src/index.css`, scaled from Figma (see "Figma sizes vs. token sizes"),
  in rem, plus a mobile override if it should shrink on small screens,
  (2) if it is a new `text-*` size or named `--spacing-*` size, register it in the
  tailwind-merge config in `src/lib/utils.ts` (otherwise `cn()` drops it when
  combined with a text color), (3) add it to the tables here with its Figma,
  desktop and mobile values.

### Colors

| Token                    | Value                             | Figma variable     | Use                                                |
| ------------------------ | --------------------------------- | ------------------ | -------------------------------------------------- |
| `background`             | `#101312`                         | Background         | Page background, dark text on cream, dark button   |
| `foreground`             | `#F9F5EF`                         | Foreground         | Cream surfaces and light text                      |
| `gray`                   | `#2B2B2B`                         | Gray               | Dark card, secondary text on cream, rules          |
| `light`                  | `#E3E0DC`                         | Light              | Muted button, quiz wells                           |
| `red` / `blue` / `green` | `#FF625B` / `#6A74E3` / `#8DF280` | Red / Blue / Green | Hero accent buttons; `blue` is also the focus ring |
| `yellow`                 | `#FCBF30`                         | Yellow             | Early Bird marquee band                            |
| `black`                  | `#000000`                         | Grays/Black        | Overlays only (navbar glass `bg-black/35`)         |

The Figma names are kept as-is, so on cream sections the text color is
`text-background`. That is intended.

### Figma sizes vs. token sizes

Figma is drawn on a 1280px frame with print-scale type (24px body copy,
80px display), which looks oversized in a browser. The tokens are therefore
**not** the Figma values: they are scaled to about **×0.75** on desktop,
with small text (≤ 16px) kept as-is for legibility, and shrink again on
mobile (below `md`, 48rem) through the overrides at the bottom of
`src/index.css`.

When implementing from Figma:

- **Map by role, not by number.** A 24px Figma text is `text-paragraph`, a
  59px control is `h-control`, a 50px corner is `rounded-*-xl`, even though
  the rendered sizes differ. Use the "Figma" column below to find the token.
- **Spacing:** keep writing Figma px ÷ 4 (`p-5` for 20px); the 3px base does
  the scaling.
- **Do not "fix" a token back to its Figma value**, and do not add a token
  just because a rendered size doesn't match Figma. Retune the scale in
  `src/index.css` instead.
- Responsive sizes live in the tokens. Components don't need `md:text-*`
  just to resize text for mobile; use breakpoints only for layout.
- The three fluid type tokens above scale continuously with the viewport.
  Their rem contribution limits how much narrowing the viewport offsets
  page zoom. Verify that the rendered text can reach at least twice its
  default size by 400% page zoom without clipping, including across layout
  breakpoints; using rem alone is not proof. Check increased browser default
  font sizes separately. These tokens also affect page heroes, the not-found
  page and the theme answer; review those alongside the homepage. Other type
  tokens keep the mobile overrides below `md`.
- Images rendered at their intrinsic size (SVG logos, backdrop icons, the
  quiz mascot) don't follow the scale.

### Typography

Reference sizes in px at a 16px root font size; fluid entries show their
bounds. Line heights are the same at every size unless a mobile value is given.

| Token             | Figma                | Desktop              | Mobile    | Use                                 |
| ----------------- | -------------------- | -------------------- | --------- | ----------------------------------- |
| `font-sans`       | —                    | LINE Seed TW → Inter |           | Everything (default)                |
| `font-numeric`    | Inter Medium         | Inter                |           | Dates and countdown digits          |
| `text-mega`       | — (not in Figma)     | up to 136 / 1.05     | from 56   | Homepage "Call For Papers"          |
| `text-headline`   | — (not in Figma)     | up to 96 / 1.1       | from 40   | 甚麼是 SITCON ? headline            |
| `text-stat`       | — (not in Figma)     | up to 96 / 1         | from 56   | 甚麼是 SITCON ? numbers             |
| `text-display`    | 80 / 1.25            | 60                   | 40        | Section titles (`SectionHeading`)   |
| `text-h1`         | 48 / 1 (`h2`)        | 36                   | 28        | Sub-headings (到現在，我們累積了……) |
| `text-eyebrow`    | 40 / 1               | 30                   | 22        | "SITCON 2027"                       |
| `text-h2`         | 36 / 40px            | 28 / 1.1             | 22        | Centered titles                     |
| `text-h3`         | 32 / 1.5 (`h3`)      | 24                   | 20        | Card titles                         |
| `text-lead`       | 28 / normal          | 20                   | 18        | Large button                        |
| `text-paragraph`  | 24 / 2 (`paragraph`) | 18                   | 16 / 1.75 | Body copy, buttons, quiz            |
| `text-subheading` | 20 / 1.5             | 18                   | 16        | Footer column titles                |
| `text-body`       | 16 / 1.5             | 16                   | 14        | Navbar, footer links                |
| `text-caption`    | 12 / 1.5             | 12                   | 12        | Footer fine print                   |

Weights: `font-normal` (400), `font-bold` (700), `font-extrabold` (800).
`font-medium` is for Inter only.

LINE Seed TW is self-hosted. The official TTFs (from
[seed.line.me](https://seed.line.me), OFL, `fonts/line-seed-tw/`) are
imported with `?subsets` in `src/main.tsx`, and `vite-plugin-font`
(`vite.config.ts`) subsets them at build time to the characters in `src/`
plus ASCII and common full-width punctuation (`whiteList`), split into
unicode-range chunks. New copy in `content.json` is picked up
automatically. A character typed into the form that the subset lacks falls
back to Inter or the system font. Do not load fonts from a CDN.

The plugin's native binary is downloaded by the root `postinstall`, pinned
to a version; `cn-font-split`'s own install script (which fetches the
latest release) is disabled in `pnpm-workspace.yaml`. The binary also keeps
Node from exiting, so the `exit-after-build` plugin ends `vite build`.

### Radii and layout

| Token           | Figma | Desktop | Mobile | Use                                            |
| --------------- | ----- | ------- | ------ | ---------------------------------------------- |
| `rounded-*-xs`  | 5     | 4       | 4      | The sharp corner of buttons                    |
| `rounded-*-sm`  | 14    | 10      | 8      | Inner corners of grouped tiles; default `Card` |
| `rounded-*-md`  | 30    | 22      | 18     | Button corners                                 |
| `rounded-*-lg`  | 40    | 30      | 24     | Quiz wells and answer pills                    |
| `rounded-*-xl`  | 50    | 36      | 28     | Outer corners of cards                         |
| `rounded-full`  | —     | —       | —      | Navbar, icon buttons                           |
| `max-w-content` | 970   | 970     | 970    | Content column (`mx-auto max-w-content`)       |

### Sizes

| Token               | Figma | Desktop | Mobile | Use                                                                                                   |
| ------------------- | ----- | ------- | ------ | ----------------------------------------------------------------------------------------------------- |
| `--spacing`         | 4     | 3       | 3      | Base of the spacing scale (`p-5`, `gap-2.5`, `size-6`, …)                                             |
| `h-control`         | 59    | 44      | 40     | Default control height: `Button` md, tab tiles (`min-h-control`)                                      |
| `h-control-lg`      | 86    | 64      | 52     | Large control height: `Button` lg, navbar                                                             |
| `size-control-icon` | 45    | 36      | 36     | Icon-only buttons                                                                                     |
| `pt-header`         | 126   | 94      | 82     | Height of the overlaid site header; pages pad their top with it. Derived: `spacing × 10 + control-lg` |

**Corner rule.** Tiles that sit next to each other (side by side or stacked)
read as one shape: their **outer** corners are `xl` and their **inner**
corners are `sm`. Examples: deadline + countdown (`rounded-l-xl` /
`rounded-r-xl`), about image + text, session-type stack + detail panel
(`rounded-tl-xl` on the first tile, `rounded-bl-xl` on the last,
`rounded-r-xl` on the panel). Set these per tile at the call site, e.g.
`<Card className="rounded-l-xl">`. `TabsList` applies the rule to its tabs
automatically.

**Section layout.** Sections are built so their edges line up down the
page and spacing reads as one rhythm. Copy the shell from an existing
section of the same kind instead of picking new numbers.

- **One gutter, one column.** Every section has the same screen-edge
  gutter and the same centered `max-w-content` column with the same inner
  padding, so the text starts at the same x on every section, every page.
  Never pad one section's column differently to nudge its content.
- **Each kind of spacing has one owner.** The section owns its background,
  full-bleed width and the space above and below it. The column owns the
  rhythm between its children (one `gap`). A child that needs a larger
  break adds padding on itself. Don't mix in margins or change the gap
  per child.
- **Same kind, same spacing.** Sections that play the same role (homepage
  sections, sub-page sections, a page's first section under the header)
  share the same vertical padding. Deviate only where Figma does, and say
  why in a comment.
- **Full-bleed pieces rejoin the column.** Elements that break out to the
  screen edge (the photo wall, slanted edges) put any text or controls they
  carry back inside the shared column.
- **Stay on the grid.** All spacing comes from the 5/10px Figma grid (see
  "Spacing" above). Snap off-grid Figma values to the nearest step.

### Icons and images

- Icons: use `lucide-react` whenever an equivalent exists (the design is
  drawn with Lucide).
- Brand logos (Facebook, Instagram, Telegram, Flickr, YouTube, the SITCON
  logo) are not in Lucide: export them from Figma as SVG into
  `src/assets/` and import them. Never hand-draw or paste approximate paths.
- Photos are optimized at build time by `vite-imagetools` (presets in
  `vite.config.ts`, types in `src/images.d.ts`). Commit the photo as a
  JPG, PNG or WebP, at least as wide as it renders on a 2× screen (up to
  1600px); don't make your own sizes, formats or thumbnails. Import it with
  `?responsive` (also as `query: '?responsive'` in `import.meta.glob`) and
  render it with `ResponsiveImage` from `@/components/responsive-image`,
  passing `sizes` for its rendered width. It makes a `<picture>` of AVIF
  and WebP at several widths, lazy by default; the photo at the top of a
  page takes `loading="eager"` and `fetchPriority="high"`. `?placeholder`
  gives a tiny inlined preview (`PageHero`'s `placeholder`), and
  `preloadImage` in `@/lib/preload-image` fetches a photo ahead of time.
  SVGs are imported plainly and rendered with `<img>`.

### Photo wall

The homepage 甚麼是 SITCON ? section scrolls a wall of past-conference
photos (`src/components/home/photo-wall.tsx`). Its photos are every image in
`src/assets/photo-wall/`, in filename order. To show some large, list
their file names in `about_section.photoWallLarge` in `content.json`; they
take the large tiles in that order. Export photos at about 1600px on the
long side. With the
folder empty, the session photo stands in at different crops.

With a mouse, hovering pauses the wall and makes the photo under the cursor
glow: the rest dims, with light spilling past the photo's edges
(`spotlight-shade` in `src/index.css`). The glow glides
between photos and fades with `ease-smooth`. Touch
devices get the plain wall.

### Responsive layout

The site header measures its logo and full navigation row with
`ResizeObserver` and shows the full row only when both its width and height
fit the bar. Keep the hidden row measurable, inert and outside the visual
layout. The glass surface follows the same state; switching layouts closes
the outgoing menu. On the homepage, the date and venue wrap naturally, and
the deadline cards use their section's `@2xl` container query for both their
columns and joined corners.

### Reading navigation

The three session pages and `/about` share `ReadingLayout`.
`sessionSectionLinks()` and `aboutSectionLinks` in `src/lib/reading-navigation.ts`
list the major sections in page order; keep these links and the stable heading
ids in step. About uses shorter labels from `about_page.navigation` while keeping
the full body headings and existing section anchors. Its five-entry map has no
separate CTA. `SessionReadingLayout` supplies the session-specific submit action
and deadline behavior. The schedule entry covers the countdown and timeline card;
promotional CTAs and related sessions stay outside the map. From `85rem` wide
and `32rem` tall, the floating rail fits beside the centered 970px content
column: a 172.5px rail, 7.5px gap and 15px edge allowance on each side,
including room for a classic scrollbar. At `2xl` it returns to the roomier
225px rail and padding. Full titles may wrap.
Narrower viewports show an inline overview, then a bar at the bottom of the
screen (after the overview, until the map ends or the footer enters view) that opens the map in a
`Dialog`: a bottom sheet on mobile. Their site header scrolls away, so
nothing is pinned over the top of the text. Passive scrolling only updates the
current section, while selecting a link updates the hash and focuses its
heading. Closing the map returns focus to its trigger; if a layout change has
hidden or disabled that trigger, focus returns to the current heading (or the
first heading when no section is current). Keep the IntersectionObserver fallback for browsers without CSS
scrollspy. Keep the bar's current-title label on one line. The full
titles remain available in the expanded map. Verify keyboard focus, deep
links and enlarged text when changing this navigation.
The prerender build checks that each map points to unique, focusable H2
headings in document order and that the maps agree.

### Session examples

The 投稿主題範例 section on the session pages reads its cards from
`content.session_page.examples.<type>`: either `items` (one carousel) or
`groups`, each a `title` with its own `items` (一般議程's Presentation and
Espresso). Each card has `title`, `href` and `image`, a file name in
`src/assets/session-examples/`. An empty `items` list shows the 範例整理中
message. The carousel is a scroll-snap row (wheel, trackpad and touch
scroll it a page at a time), and it turns the page every few seconds until
someone scrolls or clicks it; it waits while hovered, focused or off screen,
and never moves under `prefers-reduced-motion`.

### Placeholders

Regions that are not designed yet, or are marked WIP in Figma, render
`<Placeholder label="…" />` from `@/components/placeholder`. Do not invent a
design for them. There are none at the moment.

### Demo posters

The 歷年海報展示 strip on `/demo` shows every image in
`src/assets/demo-posters/`, newest file name first (`2026-1.webp` before
`2025-1.webp`). They are past posters from the 2026 and 2025 sites
(`sitcon-tw/2026` `public/img/poster/`, `sitcon-tw/2025` `public/poster/`),
exported at 1000px tall. Clicking a poster opens it in a lightbox
(`Dialog`) that steps through the others; its alt text is
`demoPosters.poster`, filled with the year and number from the file name,
so keep the `<year>-<n>` naming.

### Demo venue photos

The 歷年展區照片 section on `/demo` (`venue-photos.tsx`) shows every image
in `src/assets/demo-venue/`, in filename order: the first spans the top and
the rest follow in pairs, uncropped at 3:2 and joined by the corner rule.
Each photo's alt text is `demoVenue.photos.<file name>` in `content.json`,
and its Flickr credit goes in `about_section.photoCredits` like the other
photos.

## Production deployment

The site is served at <https://sitcon.org/2027/cfp/> as part of the
[`sitcon-tw/2027`](https://github.com/sitcon-tw/2027) GitHub Pages site, the
same way as the [sponsorship prospectus](https://github.com/sitcon-tw/2027-cfs):

1. A push to `main` (or a manual run) of **Build CFP site**
   ([`.github/workflows/build.yml`](.github/workflows/build.yml)) runs
   `pnpm check`, builds with `BASE_PATH=/2027/cfp/`, and publishes `dist/` to
   the `build` branch of this repository.
2. It then triggers **Deploy website** on `main` in `sitcon-tw/2027`, which
   copies the `build` branch into `/cfp/` of its output and deploys the whole
   site. Every deployment there also picks up the latest CFP build. The
   trigger uses the `DEPLOY_DISPATCH_TOKEN` repository secret, a fine-grained
   personal access token (or GitHub App token) with **Actions: Read and
   write** on `sitcon-tw/2027`; the default `GITHUB_TOKEN` can't start
   workflows in another repository. If the token is missing or expired, the
   build still lands on the `build` branch but the job fails at this step:
   renew the secret, or run **Deploy website** by hand.

To check a production build locally:

```sh
BASE_PATH=/2027/cfp/ pnpm build
mkdir -p /tmp/site/2027 && rm -rf /tmp/site/2027/cfp && cp -r dist /tmp/site/2027/cfp
python3 -m http.server -d /tmp/site   # open http://localhost:8000/2027/cfp/
```

`BASE_PATH` sets Vite's `base` and the router's `basepath`; without it the site builds for `/` (development, `pnpm preview` and preview deployments). Canonical URLs always use the production base in `metadata.url`.

GitHub Pages has no single-page-app fallback. `scripts/prerender.mjs` renders `/`, `/about`, `/normal`, `/undefined`, and `/demo` from the existing React routes through `src/entry-server.tsx`, using Taiwan time for schedule dates. The temporary server bundle stays in `node_modules/.tmp/prerender`; deployment still publishes only `dist/`. Public pages contain their headings, copy, links, and distinct metadata before JavaScript runs. The client waits for its lazy route to load, then mounts React with the current clock and takes ownership of the page metadata. The build asserts that every public route produced a heading and main content. Keep the rendering code free of browser-only calls outside effects.

Submission pages and the paths before #53 that redirect retain HTML shells (see `routeShells` in [`vite.config.ts`](vite.config.ts)). This keeps direct links and page refreshes working for those client-only routes.

Submission and verification shells include `noindex` in their initial HTML. `PageMetadata` also applies it during client navigation and removes it when returning to public content pages; keep both paths in sync.

`scripts/prerender.mjs` also generates `dist/sitemap.xml` from the same public page list and production canonicals used by page metadata. Adding a public route to `metadata.pages` updates both prerendering and the sitemap; do not maintain a separate XML file in `public/`. The sitemap is served at `/2027/cfp/sitemap.xml` and declared in the root site's `robots.txt`. Submission forms, verification pages, and legacy redirects stay excluded.

Paths that match no route render the site's 404 page. The build writes
`404.html` as another copy of `index.html` for hosts that look for one, but
GitHub Pages only serves the `404.html` at the root of the `sitcon-tw/2027`
site, so on production a missing path under `/2027/cfp/` shows GitHub's own
404 until that site falls back to `cfp/404.html` for those paths.

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull
request to `dev` or `main` and every push to either branch. Its jobs
mirror `pnpm check` plus the build:

- **Lint** runs `pnpm lint`.
- **Format** runs `pnpm format:check`.
- **Build** runs `pnpm build` (which typechecks first) and fails if the build
  regenerated `src/routeTree.gen.ts`, meaning a route change was committed
  without the regenerated route tree.
- **Test** runs `pnpm test` (Vitest) and bundles the API Worker without
  deploying it. Deploying is
  [`deploy-worker.yml`](.github/workflows/deploy-worker.yml)'s job (see
  [Configuration](#configuration)).

## Preview deployments

The `dev` branch deploys to <https://2027-cfp-preview.sitcon.workers.dev>
through Cloudflare Workers Builds in the SITCON Cloudflare account, configured by
[`wrangler.jsonc`](wrangler.jsonc). Every other branch and pull request gets its
own preview URL, which Cloudflare posts as a comment on the pull request. Preview
deployments send `X-Robots-Tag: noindex, nofollow`, so search engines skip them.
They are not the production site.

## Submission API

The API-only `2027-cfp-api` Cloudflare Worker in `worker/` is called cross-origin
by the static website. Shared modules and browser behavior are described under
[User-facing content](#user-facing-content).

### Flow

1. **Submit.** The Worker validates the draft, appends it to the session
   type's tab as version 1, 狀態 `未驗證`, and emails a verification link
   (`/submit/verify?token=…`, valid for 48 hours). That email carries no
   submitted text, so the form can't be used to mail anyone else's words.
2. **Verify.** The verify page confirms the token. The row becomes `已驗證`
   and the submitter gets a copy of every answer and an edit link
   (`/submit/<type>?edit=…`).
   An expired link's page offers `POST /verify/resend`, which mails a fresh
   48-hour link for the same version to that version's own address
   (Turnstile and the mail quota apply; the answer names no address). The
   old link's signature proves which version it was for, so nothing has to be
   filled in or saved again. Like verifying, this works after the deadline.
3. **Edit.** The edit link opens the form with the current version. Each send
   **appends** the next version; nothing is overwritten. From the same address
   it is `已驗證` at once and older verified versions become `已取代`; a new
   address has to verify first. Each edit link is signed with a digest of
   the address it was mailed to, so once a new address is verified, links
   sent to the old one answer `link-replaced`. Links mailed before that
   (`e1.<id>`) keep working only while the address has never changed, so
   after a change even the copy in the new mailbox answers `link-replaced`.
   Its page offers `POST /edit/resend`, which mails the copy with a fresh
   link to the current address (Turnstile and the mail quota apply; the
   answer names no address). Edits close at the submission deadline
   (`content.speaker_section.schedule`, id `submission`), enforced by the
   Worker as well.

In the sheet, filter 狀態 = `已驗證` for the current version of every
submission (投稿編號). To withdraw a submission without deleting it, mark
its current version in the organizers' own 無效 column (see below); an
edit carries the mark to the next version. Links are HMAC-signed with `TOKEN_SECRET`, so the sheet
holds no secrets; changing that secret voids every link already sent.

### Abuse protection

The verification email goes to whatever address is typed in, so the API
keeps anyone from using it to flood someone else's inbox:

- **Turnstile.** New submissions and edits need a passed
  [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) check,
  shown above the submit button. Each token is single use.
- **Per address:** at most 3 verification emails a minute and
  `MAIL_DAILY_LIMIT` (3) per 24 hours, counted in the `MAIL_COUNTS` KV
  namespace under a hash of the address. The quota is checked before
  anything is written to the sheet.
- **Per IP:** 5 submissions or edits and 20 requests in all, a minute.

### Google setup

The Worker uses the SITCON Workspace service account (ask Denny Huang):

- **Mail** goes out through the Gmail API as `noreply@sitcon.org`, using
  domain-wide delegation, with replies going to `session@sitcon.org`. The
  service account's client ID must be granted
  `https://www.googleapis.com/auth/gmail.send` in the Admin console (Security
  → API controls → Domain-wide delegation). Google sends and DKIM-signs the
  mail, so SPF, DKIM and DMARC pass for sitcon.org.
- **Sheet:** share the Google Sheet with the service account's
  `…@….iam.gserviceaccount.com` address as an Editor. No delegation is used for
  it. The Worker creates a missing tab (`forms.<type>.sheet` in
  `src/forms.json`) and writes its header row.
- **Columns.** The Worker reads and writes cells by header name, and reads the
  header row again on every request. Organizers may add their own columns
  anywhere and at any time (無效, 備註, …) and may reorder columns. The Worker
  leaves those columns empty in new submissions, and an edit copies them from
  the version it replaces. Columns not in `forms.json` are never checked.
  A `column` of `forms.json` missing from the header is added after its last
  named column (widening the tab if needed) on the next send, so new
  questions need no sheet edit. A `column` that appears twice stops that
  type's writes with an error. Removing a question leaves its column in
  place as an organizer column. Renaming one adds a new column on the next
  send, while the old answers stay under the old name; to keep them in one
  column, edit the header cell right after deploying. CI and
  preview deployments never touch a sheet; rehearse on a test sheet with
  `pnpm api:dev`.

### Configuration

Vars are in [`worker/wrangler.jsonc`](worker/wrangler.jsonc). Set the secrets
once per environment:

```sh
cd worker
pnpm exec wrangler secret put SHEET_ID --env=""
pnpm exec wrangler secret put GOOGLE_SERVICE_ACCOUNT_KEY --env=""  # the JSON key
pnpm exec wrangler secret put TOKEN_SECRET --env=""  # e.g. `openssl rand -base64 32`
pnpm exec wrangler secret put TURNSTILE_SECRET --env=""  # the widget's secret key
```

Create the Turnstile widget in the SITCON Cloudflare account (Turnstile → Add
widget, mode **Managed**, hostnames `sitcon.org` and `localhost`). Its secret
key is `TURNSTILE_SECRET`; its site key is public and goes in the repository
variable `TURNSTILE_SITE_KEY` (Settings → Secrets and variables → Actions →
Variables), which [`build.yml`](.github/workflows/build.yml) passes to the
site as `VITE_TURNSTILE_SITE_KEY`.

The Worker deploys from GitHub Actions:
[`deploy-worker.yml`](.github/workflows/deploy-worker.yml) runs on every push
to `main` that touches `worker/`, `src/lib/`, `src/content.json`,
`src/forms.json` or the dependencies (or by hand), runs `pnpm test`, then
`pnpm api:deploy`. Other branches and pull requests never deploy it: every
deployment uses the real sheet and sends real email. The deploy uses the
`CLOUDFLARE_API_TOKEN` repository secret, a user API token limited to the
SITCON Cloudflare account with **Workers Scripts: Edit** and **Workers KV
Storage: Edit** (plus **User Details: Read** and **Memberships: Read**, which
Wrangler checks); the account ID is in `worker/wrangler.jsonc`. If the token
is revoked, the job fails at its Deploy step: create a new one and replace
the secret. Do not also connect Workers Builds to this Worker, or each push
deploys twice.

Secrets survive deployments. Variables set in the dashboard do not: each
deployment resets them to `worker/wrangler.jsonc`, so change them there.

[`build.yml`](.github/workflows/build.yml) builds the site with
`VITE_SUBMISSION_API` set from the repository variable `SUBMISSION_API`
(`https://2027-cfp-api.sitcon.workers.dev`), next to `TURNSTILE_SITE_KEY`.

### Local development

Copy [`worker/.dev.vars.example`](worker/.dev.vars.example) to
`worker/.dev.vars` (git-ignored), pointing `SHEET_ID` at a **test** sheet
shared with the service account. Then:

```sh
pnpm api:dev                                       # API on http://localhost:8787
VITE_SUBMISSION_API=http://localhost:8787 \
  VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA pnpm dev  # site on :5173
```

`1x00000000000000000000AA` and the `TURNSTILE_SECRET` in the example file
are Cloudflare's always-pass test keys. The `staging` environment allows
`http://localhost:5173` and links its emails there. Real emails are sent, so use
your own address. `pnpm test` runs the flow against an in-memory sheet, with no
Google access.
