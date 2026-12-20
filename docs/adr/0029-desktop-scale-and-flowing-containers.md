# 0029. Desktop scale and flowing containers (round 9)

- **Status:** Accepted (amends 0027 and 0028 for desktop)
- **Date:** 2026-12-20

## Context
Version 0.8.0 did not look like the approved round-7 mockups. An audit of 55 screens found the causes in shared code, not in single pages: the root font was 17px from 1280px (the mockups are drawn at 14px body text), card grids used `auto-fill` and left empty columns at the end of a row, the side menus lost their container look at 1024px, the content pane's scrollbar sat on the left, and filter bars wrapped to 81-117px.

## Decision
- From 1024px the root font is 14px (`87.5%`), from 2200px 16px. Every size is rem, so body text is 14px, small text 13px and the top-bar title 17.5px, like the mockups. Phones keep 16px. The sidebar's default width becomes 17.75rem (248px).
- Containers flow: page width caps are lifted (`--container-page` and `--container-split` 220rem), `grid-auto` and `CardRow` use `auto-fit` (items share the row; `cols` is a maximum), and `BoxGrid` / `Wide` / `flowColumns` lay boxes in 1-4 columns by the pane's own width.
- The window frame (`window-pane`) owns the 12px padding and gap; `InnerSideMenu` and `ListRail` are rounded boxes at every width with a footer row (fold button and "גרירה לשינוי רוחב"); pane scrollers use `scroll-start` so the bar is on the right.
- `FilterBar` is one line: a longer row scrolls sideways instead of wrapping.
- `kindTile` is the one list of colour tiles by kind (lesson kind, academy, layer, job status, ADR state, role family). `PaneHeader` replaces hero cards. `Panel` takes a `tone` for a colour tile in its header. `useBarTitle(label, crumbs)` gives the top bar "area › sub-area › item"; the area crumb is added on any page below an area's landing page.

## Consequences
Every desktop screen gets smaller text and more room without page changes; screens then move to the mockup layouts in workstreams F1-F7 and are checked by measured gates (filter bar at most 48px, no empty grid tracks, no left scrollbars, no page scroll). Visual baselines must be regenerated (`update-visual`). Reversal: restore the two root percentages and the container caps; the new components are additive.
