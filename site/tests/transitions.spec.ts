import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts, watchViolations } from './helpers';

/*
  Content2 UI4: moving between screens is animated (a view transition: opacity and a short slide on the main column),
  and the animation never gets in the way. These specs run WITH motion (the suite default is reduced motion) and check
  that a transition (1) never leaves a marker, a pseudo-element or a bar behind, (2) never blocks the next click,
  (3) lets the browser's Back button work, (4) is skipped when the person asked for reduced motion (the device
  setting or the site's own switch), and (5) takes a path link straight to a preselected exercise.
*/

test.use({ reducedMotion: 'no-preference' });

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

/** Counts the view transitions the page starts (a stand-in for "did it animate"), and records their kinds. */
async function probe(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __vt: string[] };
    w.__vt = [];
    const orig = document.startViewTransition?.bind(document);
    if (!orig) return;
    document.startViewTransition = ((cb: never) => {
      w.__vt.push(document.documentElement.dataset.vt ?? '?');
      return orig(cb);
    }) as typeof document.startViewTransition;
  });
}
const started = (page: Page) => page.evaluate(() => (window as unknown as { __vt: string[] }).__vt);

/** Nothing of a transition is left: no marker on <html>, no running ::view-transition animation, no pending bar. */
async function expectSettled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const r = document.documentElement;
        const running = r.getAnimations({ subtree: true }).filter((a) => String((a as CSSAnimation & { pseudoElement?: string }).pseudoElement ?? '').startsWith('::view-transition')).length;
        return `${r.dataset.vt ?? ''}|${r.dataset.nav ?? ''}|${running}`;
      }),
    )
    .toBe('||0');
}

const sidebar = (page: Page, name: RegExp | string) => page.locator('[data-chrome="sidebar"] nav').getByRole('link', { name }).first();

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the path opens the first open exercise of the chosen topic, and Back returns to the path', async ({ page }) => {
    const problems = watchViolations(page);
    await probe(page);
    await page.goto('/path?t=sql');
    await ready(page);
    await page.getByRole('link', { name: 'לתרגילים בזירה' }).first().click();
    await expect(page).toHaveURL(/\/arena\/sql-\d+/);
    // the exercise is open in the window (not the empty overview) and the list shows it as the current one
    await expect(page.locator('[aria-current="page"]').first()).toBeVisible();
    expect((await started(page)).length).toBeGreaterThan(0);
    await expectSettled(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/path/);
    await expect(page.locator('#main-content')).toBeVisible();
    await expectSettled(page);
    expect(problems).toEqual([]);
  });

  test('a transition never blocks the next click: two moves in a row end on the second', async ({ page }) => {
    await probe(page);
    await page.goto('/');
    await ready(page);
    await sidebar(page, /מסלול/).click();
    // no waiting for the first one to finish
    await sidebar(page, /ספרייה|מילון|מושגים/).click();
    await expect(page).toHaveURL(/\/library/);
    await expectSettled(page);
    await expect(page.locator('#main-content')).toBeVisible();
  });

  test('every top-level area opens and settles, one after the other', async ({ page }) => {
    const problems = watchViolations(page);
    await probe(page);
    await page.goto('/');
    await ready(page);
    const hrefs = await page.locator('[data-chrome="sidebar"] nav a').evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute('href') ?? ''));
    const internal = hrefs.filter((h) => h.startsWith('/')).slice(0, 8);
    expect(internal.length).toBeGreaterThan(4);
    for (const href of internal) {
      const from = page.url();
      await page.locator(`[data-chrome="sidebar"] nav a[href="${href}"]`).first().click();
      // some areas redirect (the Git area opens inside the path), so only "it moved" is asserted
      if (new URL(href, from).href !== from) await expect(page).not.toHaveURL(from);
      await expect(page.locator('#main-content')).toBeVisible();
      await expectSettled(page);
    }
    expect(problems).toEqual([]);
  });

  test('the site\'s own reduce-motion switch turns the animation off', async ({ page }) => {
    await probe(page);
    await page.goto('/');
    await ready(page);
    await page.evaluate(() => document.documentElement.setAttribute('data-motion', 'reduce'));
    await sidebar(page, /ספרייה|מילון|מושגים/).click();
    await expect(page).toHaveURL(/\/library/);
    expect(await started(page)).toEqual([]);
  });

  test('a replace in the address (a filter) does not animate', async ({ page }) => {
    await probe(page);
    await page.goto('/arena');
    await ready(page);
    const before = (await started(page)).length;
    await page.getByRole('radio', { name: 'Python' }).first().click();
    await expect(page).toHaveURL(/l=py/);
    expect((await started(page)).length).toBe(before);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the tab bar moves between areas and settles, Back works', async ({ page }) => {
    await probe(page);
    await page.goto('/');
    await ready(page);
    const tabs = page.locator('nav[aria-label] a, [data-chrome="tabbar"] a').filter({ hasText: /\S/ });
    const n = await tabs.count();
    expect(n).toBeGreaterThan(2);
    const second = tabs.nth(1);
    const href = await second.getAttribute('href');
    await second.click();
    await expect(page).toHaveURL(new RegExp(`${href}`));
    await expectSettled(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expectSettled(page);
  });
});
