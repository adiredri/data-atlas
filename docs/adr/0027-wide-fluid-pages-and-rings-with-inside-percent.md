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

## Amendment 2026-12-18 (voice review round 2, workstream Y1)
Adir found the text too small on a desktop after the pages were widened. Changes, all still reversible in `index.css` and `tokens.css`:
- The root font is 16px on a phone and a small window, **17px from 1280px** wide and **18px from 2200px** (replaces "16px, 17px from 2200px"). Everything is rem, so the whole site follows.
- Section headings are one step bigger (`text-lg`, `text-xl` from 1024px, bold). The type scale is the `text-*` tokens: xs caption, sm secondary text, base body, md lead, lg card title and section title, xl and up for page titles.
- `row-flow` (tokens.css) is the second card layout: cards wrap onto the next row, share the extra room and have the same height in a row, so a card's width follows its content. Use `grid-auto` for alike cards and `row-flow` for cards that say different amounts.
- The sidebar icon tiles are 36px again (icon 20px), the Atlas mark is 48px (44px in the icon rail) with a bigger name, and the sidebar defaults to 272px (224 to 380).
- The home streak and week cards became one swipeable live widget (`features/home/LiveWidget.tsx`): streak, week, weekly goal, today's challenge, term of the day.
