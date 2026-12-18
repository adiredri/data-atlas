# 0027. Wide fluid pages, grids that add columns, and rings with the percentage inside

- **Status:** Accepted (amends 0026)
- **Date:** 2026-12-18

## Context
Adir reviewed the live site on a 27-inch monitor with the voice review board (round 1, 15 recordings). The same notes came back on almost every screen: the content sits in the middle and the left and right are empty ("it feels like I read inside an iPad"), cards are three times longer than their content, headers wrap in odd places, small text on a big screen, and the progress percentage sits beside the ring instead of inside it. ADR 0026 fixed "too giant" by capping widths at 1280 and 1440px; that is now too narrow.

## Decision
- Page widths grow: list pages up to 1792px (`--container-page` 112rem), split pages up to 2080px (`--container-split` 130rem), lesson up to 1280px (`--container-lesson`). Reading text stays a 720px column (read kind).
- Card lists use `grid-auto` (as many columns as fit, each at least `--card-min`, default 17rem) so a wider screen shows more cards, not wider ones. `cq` makes a pane a container so grids follow the pane, not the window. Card height follows content.
- The root font stays 16px, and grows once to 17px from 2200px wide.
- `ProgressRing` always shows the percentage inside (`small` is 44px with an 11px number; 100% is a green check). This replaces the earlier "small ring has no text inside" rule.

## Consequences
Pages that hard-code one column per row must move to `grid-auto`. Visual baselines at 1440px and above change. Reversal: lower the two container tokens and the root media query.
