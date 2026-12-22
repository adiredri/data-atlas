# 0038. A phone has its own design; the iPad and the desktop do not change

- **Status:** Accepted
- **Date:** 2026-12-22

## Context
On a phone the text was larger than on a desktop (the root font is 16px below 1024px and 14px above), a tab answered only when the page behind it was ready (0.2 to 0.5 seconds on a slow phone, with no sign that the tap was received), a return to the library built the page again, and areas without a tab were hard to reach. The site's owner approved a new set of phone screens on condition that the iPad and the desktop stay exactly as they are and that everything a desktop offers can be reached on a phone.

`useDevice() === 'phone'` means "below 1024px", which includes an iPad in portrait, so it could not carry the new design.

## Options considered
1. **Lower the existing breakpoint styles.** Small change, but every edit also moves the iPad.
2. **A separate mobile site or app.** Two code bases for one person to keep in step.
3. **A phone variant inside the same components (chosen).**

## Decision
- A phone is `(max-width: 43.74rem)`, or a touch screen lying on its side up to 30rem high. CSS uses the `phone:` variant (`tokens.css`), code uses `usePhone()`. Phone work uses nothing else.
- On a phone: 14px body text, 16px in inputs, lesson prose and code editors (iOS zooms into smaller inputs), 44px touch targets, a 40px search field with a filter button of the same height beside it, a 52px tab bar.
- The fifth tab is "עוד" (`/more`), one page with every area that has no tab, and the account. An iPad keeps "חשבון".
- The pages of the tab bar stay mounted (React `Activity`, `app/KeptPages.tsx`) with their scroll position and filters. Moving between tabs has no wait and no animation.
- Shared parts: `PhoneNavBar` (with `sections`, a list of all pages of an area), `PhoneActionBar` (the one action of a working screen, above the keyboard, in place of the tab bar), `FilterBar` (a sheet from the bottom).

## Consequences
- Every phone change is checked against the previous release at 744, 820, 1024 and 1440px: the pictures must be identical.
- A kept page is hidden, not removed: it uses memory, and its effects stop and start again with each visit, so an effect that must run once cannot rely on mounting.
- `KeptPages` reads `UNSAFE_LocationContext` from react-router so that a hidden page does not see the address of another page. A major upgrade of react-router must check it.
