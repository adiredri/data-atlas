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
