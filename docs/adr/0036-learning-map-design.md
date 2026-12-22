# 0036. The learning map: five coloured lines and a self-hosted typeface

- **Status:** Accepted (amends 0024 and 0028: colour and fonts)
- **Date:** 2026-12-22

## Context
The site grew to more than 80 modules in five subjects, and every screen looked alike: white cards, navy buttons and coloured icon tiles whose colours meant nothing. A learner could not see where they stood in the course. The system font stack also drew a different Hebrew typeface on every device. Three directions were drawn as full screens (a calmer version of the same structure, a metro map, a dark workbench) and the metro map was chosen.

## Options considered
1. **Keep the structure and calm it down.** Cheapest, but it does not answer "where am I".
2. **A map language (chosen).** The course is a map of five lines; the same line, station and colour appear in the path, the lesson, the glossary, the arena and the progress page.
3. **A dark workbench beside the reading pane.** Strong for exercises, weak for reading and on a phone.

For type: the system stack (no download, different on every device), a font host (a third party and a wider content security policy), or files in the repository (chosen).

## Decision
- **Colour says the subject and nothing else.** Five line colours, `--line-core|sql|python|git|cloud`, with light, dark, high-contrast and colour-blind values in `tokens.css`. Navigation, numbers and ordinary cards are quiet. A colour always comes with a word, a number or a shape.
- **A sequence is a line with stations** (`Station`, `TrackMap`, `SectionStrip`); **a count of exercises is a grid of cells** (`Cells`); **a share is a meter with an optional target** (`LineMeter`). The large panel with a graticule (`MapPanel`) is kept for the one main thing of a screen.
- The geometry of the map is drawn by hand in `site/src/features/lesson/trackMap.ts`. A module without a station still counts in its line or in "the rest", and a test checks that the map names only modules that exist.
- **IBM Plex Sans Hebrew**, SIL Open Font License, three weights, split into a Hebrew and a Latin file, served from our own origin with `font-display: swap`. The licence is next to the files. The content security policy allows fonts from our origin only.

## Consequences
- One typeface on every device. A first visit downloads about 50 KB of fonts that did not exist before; they are cached for good afterwards.
- A new module should be given a station (or a place in `extra`) in `trackMap.ts`; until then it is counted under management and career.
- The line colours are for subjects. A new meaning (a status, a level) must not borrow one.
- Revisit the geometry when a line needs more stations than fit on a laptop, about seven.
