import { expect, type Page } from '@playwright/test';

export const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 900 },
] as const;
export const SCHEMES = ['light', 'dark'] as const;

/**
 * Fonts are self-hosted and bundled (src/main.tsx), so renders no longer depend on a font host. Kept as a no-op so
 * existing specs that call it need no change; wait for the bundled faces instead.
 */
export async function useLocalFonts(_page: Page) {
  /* nothing to route */
}

/** Records every Content-Security-Policy violation and uncaught page error during a test. */
export function watchViolations(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(t)) problems.push(`csp: ${t}`);
  });
  return problems;
}

export async function ready(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#main-content')).toBeVisible();
}

/** True when the page scrolls sideways, which must never happen at 360px. */
export async function hasHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
}

/** Sticky bars (and the fixed phone tab bar, with hideFixed) would sit on top of element screenshots; the layout is identical without them. */
export async function freezeSticky(page: Page, { hideFixed = false } = {}) {
  if (hideFixed) await page.evaluate(() => document.querySelectorAll<HTMLElement>('.fixed').forEach((e) => e.style.setProperty('display', 'none', 'important')));
  // set through the CSSOM: the page's CSP (correctly) refuses injected <style> elements
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('.sticky').forEach((e) => e.style.setProperty('position', 'static', 'important')));
}

/**
 * The home page shows a challenge and a concept of the day that are picked from the arena list and the glossary, so every
 * content PR changes their text, wrapping and the page height. Swap the text for fixed one-line strings: the layout is
 * what the baseline checks, not the words, and the baselines then stop drifting whenever problems or terms are added.
 */
export async function pinDailyContent(page: Page) {
  // the challenge and the concept load from two separate files, so their panels appear at different moments: wait for both
  await page.waitForSelector('#main-content a[href^="/arena/"]');
  await page.waitForSelector('#main-content a[href^="/term/"]');
  await page.evaluate(() => {
    const FIXED_TITLE = 'כותרת קבועה';
    const FIXED_BLURB = 'תיאור קבוע קצר';
    const pin = () => {
      document.querySelectorAll<HTMLElement>('#main-content a[href^="/arena/"], #main-content a[href^="/term/"]').forEach((link) => {
        link.querySelectorAll<HTMLElement>('b').forEach((b) => {
          if (b.textContent !== FIXED_TITLE) b.textContent = FIXED_TITLE;
        });
        // the term blurb is a span of plain text; the challenge difficulty tag is a span that holds elements, so it stays
        link.querySelectorAll<HTMLElement>('span').forEach((span) => {
          if (!span.children.length && span.parentElement?.tagName !== 'SPAN' && span.textContent !== FIXED_BLURB && span.textContent) span.textContent = FIXED_BLURB;
        });
      });
    };
    pin();
    // anything that renders later (a slide, a re-render) is pinned too, so the shot never races the data
    new MutationObserver(pin).observe(document.querySelector('#main-content')!, { subtree: true, childList: true, characterData: true });
  });
}
