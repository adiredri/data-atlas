# 0026. Fixed 16px root and page widths by kind of page

- **Status:** Accepted (replaces the large-screen root scaling from the D0 foundations)
- **Date:** 2026-12-17

## Context
`index.css` raised the root font size to 112.5%, 125% and 150% from 1536px, 1920px and 2400px, so every rem-based size grew with the screen. On a 1920px monitor the whole site was 25% larger (20px root, 42px page titles), and in-page search fields stretched to almost 1400px. Adir found the site "too big" on his desktop. A UI/UX audit (Claude Doc "Data Atlas: אפיון תיקוני UI/UX, גדלים וביצועים", approved 2026-12-17) set a sizing standard.

## Decision
- The root font size is 16px on every screen. People who want larger text use the browser zoom or the site's text-size setting (`--fs-scale`).
- Body text is 16px on every screen; reading text (lesson prose) is 18px from 1024px.
- Each page declares its kind with `<Page kind>` (`src/ui/Page.tsx`), and the kind sets its maximum width: read 720px (`--container-read`), list 1280px (`--container-page`), split 1440px (`--container-split`, the shell's main widens when it holds a split page), form 640px (`--container-form`).
- In-page search fields are at most 480px (`--container-find`, `SearchField`).
- A larger screen gets more room (more grid columns, a side panel), not larger letters.
- The floating "חסר לי כאן" button is a small icon in the desktop corner whose label slides out on hover; on a phone it moves into the avatar sheet.

## Consequences
Desktop screens show about 40% more content at 1920px and the type matches common desktop apps. Pages must pick a kind; the U1-U3 work moves every page onto `Page`, `PageHeader`, `SearchField` and `ListToolbar`. Visual baselines above 1536px change once. Reversal: restore the media queries in `index.css`.
