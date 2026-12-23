---
name: atlas-design
description: Visual rules for the Data Atlas site (tokens, type, spacing, components, RTL). Read before touching any UI in site/.
---

# Atlas design rules

Direction: **cartographic atlas**. Calm, editorial, high contrast. Palette is white / black / navy, plus five line colours that say the subject (ADR 0036, the learning map). Older decisions: ADR 0024, 0028.

## The learning map (UX10, ADR 0036; wins over older rules below)
- **Colour says the subject and nothing else.** Five lines: `core` navy, `sql` orange, `python` green, `git` purple, `cloud` teal (`--line-*`, classes `bg-line-*`/`text-line-*`, helpers `LINE_*` and `lineOf` in `@/ui/MapPanel`). Navigation icons, stat cards and icon cards are plain grey or navy. Status keeps ok/warn/bad. Always add a word, a number or a shape.
- **A sequence is a line with stations**: `Station` (`@/ui/Station`), `TrackMap` and `SectionStrip` (`features/lesson`). Numbered circles only through `Station`.
- **Exercises are cells**: `Cells`, `CheckCell`, `CellLegend` (`features/arena/Cells`). **A share is a meter**: `LineMeter` with an optional `target`. **The learner's own numbers** are one `StatStrip` (`@/ui/IconCard`).
- `MapPanel` (graticule) is for the one main thing of a screen, never for ordinary cards.
- A new module gets a station or a place in `extra` in `features/lesson/trackMapData.ts` (otherwise it is counted under management and career).
- The accessible name of a control must contain its visible label word for word (axe `label-content-name-mismatch`), at every width.
- All of it is live in the gallery, `/ui`, block 24.

## Colour (never write one outside `site/src/ui/tokens.css`; `npm run lint:tokens` fails the build)
- Light: paper `--bg` #f4f5f7, cards `--s1` white, ink `--t1` #0a0a0a, navy `--pri` #1e3a8a (`--pri-ink` for text and links).
- Dark: **true black** `--bg` #000, surface `--s1` #0d0d0d, rule `--bd` #262626, link navy `--pri` #8ea6ff. Never a blue-tinted dark.
- No gradients and no coloured glow. `--grad` is a flat navy fill kept for old call sites; do not add new uses.
- Colour never carries meaning alone: pair status colours with an icon or text. The seven `--dom-*` colours stay for lifecycle stages only.

## Type
- Each device's own system font (ADR 0037, amends 0036): tokens `--font-sans`, `--font-display`, `--font-latin`, and `--font-mono` for code. No font files and no font host. One family in every element, form controls and SVG text included; never set another `font-family`. Code is always LTR monospace.
- The root font is 16px, 17px from 1280px wide and 18px from 2200px (ADR 0027 amended, amends 0026): never scale `html` continuously with the viewport. `row-flow` is for cards that say different amounts (same height per row, width by content); `grid-auto` for alike cards. Pages are wide and fluid (list 1792px, split 2080px): lists of cards use `grid-auto` (more columns, never wider cards), `cq` for pane-relative grids, card height follows content. ProgressRing always has the percentage inside. Inside a `cq` pane use the `cq-wide` (56rem) and `cq-xwide` (70rem) variants, not `@md:` names (the theme's container sizes are cleared); the `2xl` breakpoint is 1536px. Body text 16px, lesson prose 18px from 1024px, h1 clamps up to 40px.
- Type roles (one size per role, everywhere; Z0: caption `text-xs` is 14px and secondary `text-sm` 15px at the default size, never write a smaller size): caption `text-xs`, secondary `text-sm`, body `text-base`, lead `text-md`, card and section title `text-lg` (section titles bold, `text-xl` from 1024px), page title `text-2xl`/`text-3xl`. Scale is the `text-*` tokens (they follow the reader's text-size choice). `<Eyebrow>` for the small label above a title, `<Rule>` instead of a box border.

## Contrast, focus, status (round 3, Z0)
- Text and icon colours `--t2`/`--t3` both pass 4.5:1 on `--s1`, `--bg`, `--s2`, `--fill`. Do not fade text with `opacity-*`; pick the token.
- Focus is a real outline in `index.css` (`:focus-visible`), so shadow utilities cannot hide it; its width is `--bw-focus` (2px, 3px in high contrast). A control that sets `outline-none` (borderless input, editor) must have a container with `focus-ring-within` or its own visible focus cue.
- Status is never colour alone: use `<Chip mark tone="ok|warn|bad">` / `StatusMark` (check, triangle, cross) plus a word. A selected or current button gets `sel-mark` (inset ring) on top of any colour change.
- A box that scrolls sideways (a wide table, a result grid) gets `scroll-x` (thin scrollbar that stays visible) and, when it holds no focusable child, `tabIndex={0}` with a label. Difficulty is a word plus one to three dots (`DifficultyPill`), a set filter button gets the navy ring (`ring-2 ring-inset ring-pri`), never a tint alone.
- Icon buttons smaller than 24px (44px on touch) get `hit-area`.

## Shape and space
- Three radius tiers: control (`rounded-sm`), card (`rounded-md`/`lg`), sheet (`rounded-xl`). 4-px spacing grid.
- Depth is a hairline (`shadow-1`); floating layers use `shadow-2`. Cards are not all identical: vary size and weight by importance (one lead item, then quieter rows).
- Touch targets: 44 px on phone (`h-touch`), 36 px on desktop (`h-ctl`).

## Layout rules that bit us
- Padding utilities named `safe-*` take the larger of the gutter and the device safe area; a bare `var(--safe-top)` is 0 on desktop and wipes out the bar's own padding (this clipped the top bar). Never set `padding-block-start` from `--safe-top` alone.
- RTL first: logical properties only (`ms-`, `ps-`, `start`, `border-e`). Wrap Latin names, numbers and code in `<Ltr>` / `<IsoNode>`.
- Page widths come from `Page` in `src/ui/Page.tsx` (read 720, list 1280, split 1440, form 640) and `SearchField` is at most 480px; never stretch a search box or a text column to the full width. Latin names inside Hebrew rows get `dir="auto"` or the `bidi.tsx` helpers.
- Check every change at 390, 768, 1024, 1366, 1440, 1920 and 2560 px in light and dark.

## Motion and speed (UX audit U4, content2 UI4)
- A move the site starts goes through `navigateWithTransition` (`src/app/transition.ts`): `RouterLink` in `src/app/App.tsx` does it for links, and `useAnimatedNavigate` replaces `useNavigate` everywhere a feature opens another page (a replace or the same page never animates; `navigate(-1)` stays plain). Never call `useNavigate` from react-router for a move to a new page.
- It runs inside a View Transition (kinds: deeper pushes in, shallower slides back, sibling fades, two top-level areas rise). Only `#main-content` animates (html[data-vt] rules in tokens.css, opacity and transform only): 120 ms out, 200 ms in, 6-8 px. No transition under `prefers-reduced-motion`, the site's reduce-motion switch (`html[data-motion=reduce]`) or without the API.
- The router renders a navigation as a React transition, so a view transition waits for `announceCommit()` (Shell effect) before it takes the "after" picture. Do not use `flushSync` for it.
- Before the old page freezes, the click waits at most 300 ms for the next page (`prepareRoute` in App.tsx): its code (`lazyRoute().preload()`), its data (`RouteDef.warm`) and, for an intent link, the real address (`RouteDef.resolve`: `/arena?go=1` becomes the first open exercise). Hover, focus and touchstart start the same work. A thin bar (`html[data-nav=pending]`) shows only after 120 ms.
- A page that needs data at once passes `peek` to `useAsync` (data already in memory renders in the first render), so its first picture is not a skeleton. Slow loads still show a `SkeletonBlock`, never a blank.
- Every feature route is declared with `lazyRoute()` (not `lazy()`). Do not import a feature page statically from the shell.
- Anything opened on demand (the command palette, dialogs, the Supabase client, engines) is lazy. Initial JavaScript is capped by `npm run check:bundle` (CI); `npm run knip` fails on unused files and dependencies, so delete dead code instead of leaving it.
- Searching while typing waits 120 ms for the next letter (the palette does; use the same for list filters that scan a big list).

## Desktop redesign (round 4, ADR 0028)
- From 1024px the page title is in the top bar (`pageTitle` of `AppShell`, `barTitle` on a route); do not draw a big h1 or lead on the page, keep an sr-only h1 and put long text in `InfoTip`.
- A list or a long page gets an `InnerSideMenu` inside a `WindowPane` (filters on top as `FilterGroup`s, accordion rows, `scrollRoot` for scroll-spy sections marked `data-spy`). The page does not scroll, the menu and the content do. Import these from their own files (`@/ui/InnerSideMenu`, `@/ui/Panel`, ...), not from `@/ui`, to keep the first download small.
- Cards use `Panel` in a `FlowGrid`; a card is as tall as its content. Forms use `FieldRow` (label beside the field, hints in an (i)) and `SwitchRow`.

## Round 7 rules (R0, plan /mnt/project-files/course/ux7/plan.md)
- No title inside a side menu or rail (G1): the title lives only in the top bar. `InnerSideMenu` and `ListRail` take `label` as the accessible name only.
- Filters go in a `FilterBar` above the content (G2), never in the side menu: `WindowPane filters={...}` or `RailPane filters={...}`; controls are `FilterField` + `ToggleChip` (or a `SegmentedControl`). The side menu then holds only the list.
- A list inside an area (conversations, friends, meeting types, journey steps, chapters, stages) is a `ListRail` (G4); `RailPane` puts menu, rail, filters and content side by side, the window tall.
- Side menus resize by their edge, fold smoothly and use `DisclosureChevron` (closed points to the start, open points down) (G3). Scroll boxes use the global thin scrollbar; add `scroll-start` to put a vertical bar on the right in RTL, and pad the child, not the box (its own direction flips).
- Alike cards: `IconCard` (icon centred on top, title, text) in a `CardRow` (equal size; `cols={3}` for קל/בינוני/קשה); numbers: `StatCard` (centred). A section title inside a container: `SectionHead` (G9, G11).
- Tags are square-cornered `Chip`s; secondary actions in a container use `Button variant="outline"`; no hand-made round pills (G10).

## Shell chrome (content2 UI2)
- The desktop top bar spans the whole width and starts with `ShellBrand` (brand title + sidebar button); the sidebar sits under it. The sidebar button never moves, so do not add a second one in the sidebar. Sidebar row sizes come from `sb-rows` (continuous in the window height, floor = tile + hairline); a link in a column uses `w-full shrink-0`, never `flex-1` (it zeroes the height).
- The floating "חסר לי כאן" button (`GapFab`) rests on a screen edge (`features/prefs/fabPosition.ts`), is clamped to the free area between the top bar, sidebar and tab bar, and is reset from the accessibility panel. A new fixed control must not sit in the corner it defaults to.

## Phone (ADR 0038)
- Phone styles use the `phone:` variant and `usePhone()` only. `max-lg:`, `sm:` and `useDevice() === 'phone'` also hit the iPad, whose screens must stay identical to the previous release.
- One screen, one bar: `PhoneNavBar` (48px; `sections` opens every page of the area) on top, and either the tab bar or a `PhoneActionBar` with the screen's one main action at the bottom.
- Search is `SearchField` (40px) with the filter button of `FilterBar` beside it, one row. Every filter lives in the bottom sheet. No rows of pills that scroll sideways.
- Nothing is hidden on a phone: what a desktop shows beside the content goes into a `Sheet`, a section list or a page of its own. A wide table becomes rows of label and value.
- Inputs and editors are at least 16px (iOS zoom). No sideways page scroll at 320px.
- Tab pages stay mounted; do not reset state in an effect on mount.

## Components
Reuse `site/src/ui` (Button, Cards, Chip, Menu, Modal, Sheet, Tabs, Status, Typography) and the `/ui` gallery. Add a new primitive there with a gallery entry, not inline in a feature.

## Process
- Every visual change adds a `CHANGELOG.md` line under Unreleased; label the PR `update-visual` so CI regenerates screenshot baselines (trust CI, not local renders).
- Never put the deploy tag in a message unless Adir asked for a deploy.
