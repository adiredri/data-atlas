import { expect, test, type Page } from '@playwright/test';
import { ready, watchViolations } from './helpers';

const board = (page: Page) => page.locator('.org-pan');
const bar = (page: Page) => page.getByRole('group', { name: 'זום בתרשים' });
const percent = async (page: Page) => Number((await bar(page).locator('bdi').textContent())!.replace('%', ''));
const scroll = (page: Page) => board(page).evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop }));

test.describe('org chart pan and zoom', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/org');
    await ready(page);
    await expect(board(page).locator('.org-card').first()).toBeVisible();
  });

  test('buttons zoom, reset and fit the chart', async ({ page }) => {
    const problems = watchViolations(page);
    const start = await percent(page);
    await bar(page).getByRole('button', { name: 'הגדלה' }).click();
    await expect.poll(() => percent(page)).toBeGreaterThan(start);
    await bar(page).getByRole('button', { name: /חזרה לגודל מלא/ }).click();
    await expect.poll(() => percent(page)).toBe(100);
    await bar(page).getByRole('button', { name: 'התאמה למסך' }).click();
    // everything shows: nothing left to scroll either way
    await expect.poll(() => board(page).evaluate((el) => Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight))).toBeLessThanOrEqual(1);
    const minus = bar(page).getByRole('button', { name: 'הקטנה' });
    // at the limit the button says so (aria-disabled) and Playwright would wait on it
    for (let i = 0; i < 20 && (await minus.getAttribute('aria-disabled')) !== 'true'; i++) await minus.click();
    await expect.poll(() => percent(page)).toBe(25);
    expect(problems).toEqual([]);
  });

  test('all departments open with the top person in the middle', async ({ page }) => {
    await page.getByRole('button', { name: /^הכול/ }).first().click();
    // far wider than the box, so being in the middle is not a given
    await expect.poll(() => board(page).evaluate((el) => el.scrollWidth > el.clientWidth * 2)).toBe(true);
    const offset = () =>
      board(page).evaluate((el) => {
        const box = el.getBoundingClientRect();
        const card = el.querySelector('.org-card')!.getBoundingClientRect();
        return Math.abs(card.left + card.width / 2 - box.left - box.width / 2);
      });
    await expect.poll(offset).toBeLessThan(20);
  });

  test('the wheel zooms around the pointer and leaves the page still', async ({ page }) => {
    for (let i = 0; i < 4; i++) await bar(page).getByRole('button', { name: 'הגדלה' }).click();
    const card = board(page).locator('.org-card').filter({ visible: true }).first();
    await card.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    const before = (await card.boundingBox())!;
    const at = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    const zoom = await percent(page);
    const pageY = await page.evaluate(() => window.scrollY);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, -100);
    await expect.poll(() => percent(page)).toBeGreaterThan(zoom);
    // the card grew about the pointer: its middle is where it was (vertically only as far as the box can scroll).
    // Polled: under reduced motion the new scale still takes one frame to show.
    await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(before.width * 1.1);
    const after = (await card.boundingBox())!;
    expect(Math.abs(after.x + after.width / 2 - at.x)).toBeLessThan(6);
    expect(Math.abs(after.y + after.height / 2 - at.y)).toBeLessThan(20);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
  });

  test('dragging moves the chart and a click still opens a person', async ({ page }) => {
    for (let i = 0; i < 6; i++) await bar(page).getByRole('button', { name: 'הגדלה' }).click();
    const card = board(page).locator('.org-card').filter({ visible: true }).first();
    await card.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    const c = (await card.boundingBox())!;
    const from = await scroll(page);
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width / 2 + 120, c.y + c.height / 2 - 60, { steps: 6 });
    await page.mouse.up();
    const to = await scroll(page);
    expect(to).not.toEqual(from);
    // the drag ended on the card it started on, and it did not open it
    await expect(board(page).locator('[aria-selected="true"]')).toHaveCount(0);
    await card.click({ position: { x: 20, y: 20 } });
    await expect(board(page).locator('[aria-selected="true"]')).toHaveCount(1);
  });

  test('plus, minus and 0 work from inside the chart', async ({ page }) => {
    const start = await percent(page);
    await board(page).locator('[role="treeitem"][tabindex="0"]').focus();
    await page.keyboard.press('+');
    await expect.poll(() => percent(page)).toBeGreaterThan(start);
    await page.keyboard.press('0');
    await expect.poll(() => percent(page)).toBe(100);
    await page.keyboard.press('-');
    await expect.poll(() => percent(page)).toBeLessThan(100);
  });
});

test.describe('org chart on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the chart has its zoom buttons at touch size', async ({ page }) => {
    await page.goto('/org');
    await ready(page);
    await page.getByRole('radio', { name: 'תרשים' }).or(page.getByRole('button', { name: 'תרשים', exact: true })).first().click();
    const plus = bar(page).getByRole('button', { name: 'הגדלה' });
    await expect(plus).toBeVisible();
    expect((await plus.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    const start = await percent(page);
    await plus.click();
    await expect.poll(() => percent(page)).toBeGreaterThan(start);
    await bar(page).getByRole('button', { name: 'התאמה למסך' }).click();
    // everyone on a phone is wider than four screens: fit goes to the smallest zoom
    await expect.poll(() => percent(page)).toBe(25);
  });
});
