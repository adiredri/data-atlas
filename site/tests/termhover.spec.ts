import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { ready, watchViolations } from './helpers';

/** The hover card of glossary terms, anywhere on the site. */
const card = (page: Page) => page.locator('.fixed[role="tooltip"][data-floating-card]');

/** The middle of the first visible occurrence of `word` in the page's text that the hover layer may explain. */
async function pointOf(page: Page, word: string) {
  const at = () =>
    page.evaluate((w) => {
      const walker = document.createTreeWalker(document.querySelector('#main-content')!, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const i = (n.textContent ?? '').indexOf(w);
        if (i < 0 || n.parentElement!.closest('pre,a[data-term],[title],[data-no-terms],input,textarea')) continue;
        n.parentElement!.scrollIntoView({ block: 'center' });
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + w.length);
        const box = r.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        if (box.width && n.parentElement!.contains(document.elementFromPoint(x, y))) return { x, y };
      }
      return null;
    }, word);
  await expect.poll(at).not.toBeNull();
  return (await at())!;
}

async function rest(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x - 2, p.y);
  await page.mouse.move(p.x, p.y);
}

test.use({ viewport: { width: 1366, height: 900 } });

const PAGES = [
  ['/guide', 'MERGE'],
  ['/arena', 'SQL'],
  ['/org/roles', 'Product Manager'],
  ['/hub/adrs', 'Delta Lake'],
  ['/interview', 'SQL'],
] as const;

for (const [path, word] of PAGES)
  test(`resting on a term explains it: ${path}`, async ({ page }) => {
    const problems = watchViolations(page);
    await page.goto(path);
    await ready(page);
    await rest(page, await pointOf(page, word));
    await expect(card(page)).toBeVisible();
    await expect(card(page)).toContainText('Alt+Enter');
    expect(problems).toEqual([]);
  });

test('the card closes with Escape and when the pointer leaves, and Alt+Enter opens the entry', async ({ page }) => {
  await page.goto('/guide');
  await ready(page);
  const p = await pointOf(page, 'MERGE');
  await rest(page, p);
  await expect(card(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.mouse.move(2, 400);
  await rest(page, p);
  await expect(card(page)).toBeVisible();
  const axe = await new AxeBuilder({ page }).include('[role="tooltip"]').analyze();
  expect(axe.violations).toEqual([]);
  await page.mouse.move(2, 400);
  await expect(card(page)).toBeHidden();
  await rest(page, p);
  await expect(card(page)).toBeVisible();
  await page.keyboard.press('Alt+Enter');
  await expect(page).toHaveURL(/\/term\/merge/);
});

test('a term in a lesson explains itself on hover, and the switch turns it all off', async ({ page }) => {
  await page.goto('/lesson/m05-l3');
  await ready(page);
  const link = page.locator('.atlas-prose a[data-term]').first();
  await link.scrollIntoViewIfNeeded();
  await link.hover();
  await expect(card(page)).toBeVisible();
  await page.goto('/me/settings');
  await ready(page);
  await page.getByRole('switch', { name: 'הסבר מונחים בריחוף' }).click();
  await page.goto('/guide');
  await ready(page);
  await rest(page, await pointOf(page, 'MERGE'));
  await page.waitForTimeout(900);
  await expect(card(page)).toHaveCount(0);
});

test('an unanswered quiz option explains nothing', async ({ page }) => {
  await page.goto('/lesson/m05-l3?part=quiz');
  await ready(page);
  const option = page.getByRole('radiogroup', { name: 'שאלה 1' }).getByRole('radio').first();
  await option.scrollIntoViewIfNeeded();
  await expect(option.locator('xpath=..')).toHaveAttribute('data-no-terms', '');
});
