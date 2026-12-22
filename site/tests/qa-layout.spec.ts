import { expect, test, type Page } from '@playwright/test';

/** Found by the content2 QA pass: fixed controls that covered each other, and a rail that made the lesson jump. Real content. */
const LESSON = '/lesson/m05-l3';

const boxOf = async (page: Page, selector: string) => {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} is not on screen`);
  return box;
};

for (const width of [1280, 1440]) {
  test(`the floating "missing here" button never covers the lesson's Next button at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(LESSON);
    await expect(page.locator('nav[data-fab-avoid]')).toBeVisible();
    await expect
      .poll(async () => {
        const fab = await boxOf(page, '[data-gap-fab]');
        const nav = await boxOf(page, 'nav[data-fab-avoid]');
        const apart = fab.y + fab.height <= nav.y || fab.y >= nav.y + nav.height || fab.x + fab.width <= nav.x || fab.x >= nav.x + nav.width;
        return apart ? 'apart' : JSON.stringify({ fab, nav });
      })
      .toBe('apart');
  });
}

test('on a phone the lesson bar ends above the tab bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(LESSON);
  const bar = page.locator('nav[aria-label="ניווט בין חלקי השיעור"]');
  await expect(bar).toBeVisible();
  const nav = await boxOf(page, 'nav[aria-label="ניווט בין חלקי השיעור"]');
  const pill = await boxOf(page, '[data-chrome="tabbar"] > *');
  expect(nav.y + nav.height).toBeLessThanOrEqual(pill.y + 1);
});

test('opening a lesson on a desktop does not shift the page', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { cls: number };
    w.cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(LESSON);
  await expect(page.getByRole('navigation', { name: 'שיעורי הפרק' }).getByRole('link').first()).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.1);
});
