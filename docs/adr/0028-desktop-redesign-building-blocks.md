# 0028. Desktop redesign: title in the top bar, inner side menu, containers and form rows

- **Status:** Accepted (round 4, amends 0026 and 0027 for desktop)
- **Date:** 2026-12-19

## Context
Adir reviewed 41 desktop screens by voice (round 3). The same notes came back: page headings are too big, every list needs a second menu, containers stretch each other, forms waste space, and one screen has two search fields.

## Decision
- R1: from 1024px the page title lives in the top bar next to the global search, on the area's icon tile. Long explanations go into an (i) (`InfoTip`). The h1 stays for screen readers.
- R2: `InnerSideMenu`, an accordion with scroll-spy, filters grouped on top (`FilterGroup`), a collapse button like the main sidebar's, state remembered per menu id.
- R3: `Panel` and `FlowGrid` (C1, cards size to their own content), `WindowPane` (C2, window-tall, the menu and the content scroll on their own). The sticky-menu-with-page-scroll option (C3) was rejected.
- R4: `FieldRow` puts the label beside the field when its container is at least 30rem wide, above it otherwise; helper text goes to an (i).
- The sidebar group "מסלול" holds path, SQL, Python, Git and the arena. Day/night is the last row of the avatar menu.

## Consequences
Phone layouts do not change. Each screen moves to the pattern in its own workstream (W1 to W7); until then a page may show its own heading under the top-bar title. Reversal: stop passing `pageTitle` to `AppShell` and stop using the new components; nothing else depends on them.
