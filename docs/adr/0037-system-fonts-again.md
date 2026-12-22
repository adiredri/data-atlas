# 0037. Back to each device's system font

- **Status:** Accepted (amends 0036: the typeface; the five lines and the map stay)
- **Date:** 2026-12-22

## Context
ADR 0036 brought in self-hosted IBM Plex Sans Hebrew so that every device would draw the same Hebrew. After using it live, the site's owner kept the wish for one uniform font across the site but preferred the look of the previous one, the system stack.

## Options considered
1. **Keep IBM Plex Sans Hebrew.** Same shapes everywhere, but not the look the owner wants.
2. **Self-host a different typeface close to the previous one.** The previous look was mostly the system fonts themselves (SF on Apple, Segoe UI on Windows), which cannot be self-hosted.
3. **Restore the system stack (chosen).**

## Decision
`--font-sans`, `--font-latin` and `--font-display` are the system stacks from before 0036, and the font files, their `@font-face` rules and the two preload links are removed. "Uniform" means one family (the sans stack, and the mono stack for code) in every element of a page, including form controls and SVG text.

## Consequences
- No font download on a first visit and no font swap.
- Each device shows its own font: Segoe UI on Windows, SF on Apple, Roboto or Heebo on Android. Two devices can wrap the same line differently.
- The content security policy still allows fonts from our origin only; a future self-hosted typeface needs no policy change.
