---
name: atlas-design
description: Visual rules for the Data Atlas site (tokens, type, spacing, components, RTL). Read before touching any UI in site/.
---

# Atlas design rules

Direction: **cartographic atlas**. Calm, editorial, high contrast. Palette is white / black / navy only. Spec: `course/redesign` (in the project files) and ADR 0024.

## Colour (never write one outside `site/src/ui/tokens.css`; `npm run lint:tokens` fails the build)
- Light: paper `--bg` #f4f5f7, cards `--s1` white, ink `--t1` #0a0a0a, navy `--pri` #1e3a8a (`--pri-ink` for text and links).
- Dark: **true black** `--bg` #000, surface `--s1` #0d0d0d, rule `--bd` #262626, link navy `--pri` #8ea6ff. Never a blue-tinted dark.
- No gradients and no coloured glow. `--grad` is a flat navy fill kept for old call sites; do not add new uses.
- Colour never carries meaning alone: pair status colours with an icon or text. The seven `--dom-*` colours stay for lifecycle stages only.

## Type
- Headings h1/h2 and `<Display>`: Frank Ruhl Libre (serif), weight 700 to 900. UI and body: IBM Plex Sans Hebrew. Code: IBM Plex Mono (always LTR). Self-hosted via `@fontsource` in `src/main.tsx`; never add a font host (CSP).
- Scale is the `text-*` tokens (they follow the reader's text-size choice). `<Eyebrow>` for the small label above a title, `<Rule>` instead of a box border.

## Shape and space
- Three radius tiers: control (`rounded-sm`), card (`rounded-md`/`lg`), sheet (`rounded-xl`). 4-px spacing grid.
- Depth is a hairline (`shadow-1`); floating layers use `shadow-2`. Cards are not all identical: vary size and weight by importance (one lead item, then quieter rows).
- Touch targets: 44 px on phone (`h-touch`), 36 px on desktop (`h-ctl`).

## Layout rules that bit us
- Padding utilities named `safe-*` take the larger of the gutter and the device safe area; a bare `var(--safe-top)` is 0 on desktop and wipes out the bar's own padding (this clipped the top bar). Never set `padding-block-start` from `--safe-top` alone.
- RTL first: logical properties only (`ms-`, `ps-`, `start`, `border-e`). Wrap Latin names, numbers and code in `<Ltr>` / `<IsoNode>`.
- Check every change at 360, 768, 1280 and 2560 px in light and dark.

## Components
Reuse `site/src/ui` (Button, Cards, Chip, Menu, Modal, Sheet, Tabs, Status, Typography) and the `/ui` gallery. Add a new primitive there with a gallery entry, not inline in a feature.

## Process
- Every visual change adds a `CHANGELOG.md` line under Unreleased; label the PR `update-visual` so CI regenerates screenshot baselines (trust CI, not local renders).
- Never put the deploy tag in a message unless Adir asked for a deploy.
