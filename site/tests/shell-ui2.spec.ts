import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/*
  Content2 UI2: the sidebar never draws two icons on top of each other on a laptop, the sidebar button keeps one place whether the
  sidebar is open, folded or hidden, and the floating "חסר לי כאן" button can be moved, snaps to an edge, remembers its place and
  never sits under the top bar or the sidebar.
*/

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

const box = async (page: Page, selector: string) => {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return b;
};

/** The icons of the sidebar, top to bottom, as bounding boxes (the SQL, Python and Git stops are one continuous line, so they are not counted). */
async function tiles(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-chrome="sidebar"] nav a svg')]
      .map((el) => el.getBoundingClientRect())
      .map((r) => ({ top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height })),
  );
}

async function expectNoOverlap(page: Page) {
  const t = await tiles(page);
  expect(t.length).toBeGreaterThan(8);
  for (let i = 1; i < t.length; i++) {
    // a tile starts at or below where the one before it ends (no overlap, no touching), allowing for sub-pixel rounding
    expect(t[i]!.top, `tile ${i} overlaps tile ${i - 1}`).toBeGreaterThanOrEqual(t[i - 1]!.bottom + 0.5);
    expect(t[i]!.h).toBeGreaterThan(17);
  }
}

for (const vp of [
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1280, height: 560 }, // a short window, like a laptop at 150% zoom with a bookmarks bar
]) {
  test(`sidebar icons do not overlap at ${vp.width}x${vp.height}, open and folded`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto('/library');
    await ready(page);
    await expectNoOverlap(page);
    await page.getByRole('button', { name: /פתיחת סרגל הצד|כיווץ סרגל הצד/ }).click();
    await expect(page.locator('[data-chrome="sidebar"]')).toBeVisible();
    await page.waitForTimeout(300);
    await expectNoOverlap(page);
  });
}

test('the sidebar button stays in the same place with the sidebar open, folded and over the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/library');
  await ready(page);
  const toggle = page.locator('[data-chrome="sidebar-toggle"]');
  const brand = page.locator('[data-shell-brand] a');
  const open = (await toggle.boundingBox())!;
  expect(open.y).toBeLessThan(40); // in the top bar
  const b = (await brand.boundingBox())!;
  // right to left: the button comes right after the title, on its left
  expect(open.x + open.width).toBeLessThanOrEqual(b.x + 0.5);
  expect(b.x - (open.x + open.width)).toBeLessThan(24);

  await toggle.click();
  await expect(page.locator('[data-chrome="sidebar"]')).toHaveAttribute('data-collapsed', 'true');
  await page.waitForTimeout(350);
  const folded = (await toggle.boundingBox())!;
  expect(Math.abs(folded.x - open.x)).toBeLessThan(0.6);
  expect(Math.abs(folded.y - open.y)).toBeLessThan(0.6);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');

  await toggle.click();
  await page.waitForTimeout(350);
  const again = (await toggle.boundingBox())!;
  expect(Math.abs(again.x - open.x)).toBeLessThan(0.6);

  // a narrow laptop starts folded and the button opens the sidebar over the page, still in the same place
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(100);
  const narrowFolded = (await toggle.boundingBox())!;
  await toggle.click();
  await expect(page.locator('[data-chrome="sidebar"]')).toBeVisible();
  const narrowOpen = (await toggle.boundingBox())!;
  expect(Math.abs(narrowOpen.x - narrowFolded.x)).toBeLessThan(0.6);
  expect(Math.abs(narrowOpen.y - narrowFolded.y)).toBeLessThan(0.6);
});

// ----- the floating button -------------------------------------------------------------------------------------

const FAB = '[data-gap-fab] button';
const KEY = 'atlas:gap-fab';

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(300); // the settle animation
}
const center = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

test('the floating button starts bottom-left, can be dragged to an edge, and is remembered', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/library');
  await ready(page);
  const fab = page.locator(FAB);
  const start = (await fab.boundingBox())!;
  expect(start.x).toBeLessThan(30);
  expect(start.y + start.height).toBeGreaterThan(900 - 30);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();

  // dragging does not open the composer
  await drag(page, center(start), { x: 1000, y: 300 });
  await expect(page.getByRole('dialog', { name: 'חסר לי כאן' })).toBeHidden();
  const moved = (await fab.boundingBox())!;
  const bar = await box(page, '[data-topbar]');
  const side = await box(page, '[data-chrome="sidebar"]');
  // the nearest edge to (1000, 300) is the left edge or the sidebar's edge: it snaps there, never under the sidebar or the bar
  expect(moved.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(moved.x + moved.width).toBeLessThanOrEqual(side.x + 0.5);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY))!) as { edge: string; t: number };
  expect(['left', 'right', 'top', 'bottom']).toContain(saved.edge);

  // drag to the top: it stops under the top bar
  await drag(page, center(moved), { x: 600, y: 5 });
  const top = (await fab.boundingBox())!;
  expect(top.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(top.y).toBeLessThan(bar.y + bar.height + 30);

  // remembered after a reload
  await page.reload();
  await ready(page);
  const after = (await fab.boundingBox())!;
  expect(Math.abs(after.x - top.x)).toBeLessThan(1);
  expect(Math.abs(after.y - top.y)).toBeLessThan(1);

  // a tap still opens the composer
  await fab.click();
  await expect(page.getByRole('dialog', { name: 'חסר לי כאן' })).toBeVisible();
});

test('the floating button moves with the arrow keys and the preferences can put it back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/library');
  await ready(page);
  const fab = page.locator(FAB);
  const start = (await fab.boundingBox())!;
  await fab.focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  const up = (await fab.boundingBox())!;
  expect(up.y).toBeLessThan(start.y - 20);
  expect(Math.abs(up.x - start.x)).toBeLessThan(1);
  await expect(fab).toBeFocused();
  await page.keyboard.press('ArrowRight'); // across to the other edge
  await page.waitForTimeout(300);
  const right = (await fab.boundingBox())!;
  expect(right.x).toBeGreaterThan(400);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  expect((await fab.boundingBox())!.x).toBeLessThan(30);
  // an arrow that points off the screen does nothing
  const before = await fab.boundingBox();
  await page.keyboard.press('ArrowLeft');
  expect(await fab.boundingBox()).toEqual(before);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).not.toBeNull();

  await page.getByRole('button', { name: /החשבון של|התחברות והגדרות/ }).click();
  await page.getByRole('menuitem', { name: /נראות ונגישות/ }).click();
  const dlg = page.getByRole('dialog', { name: 'נראות ונגישות' });
  await dlg.getByRole('button', { name: 'איפוס מיקום' }).click();
  await expect(dlg.getByRole('button', { name: 'איפוס מיקום' })).toBeDisabled();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const reset = (await fab.boundingBox())!;
  expect(Math.abs(reset.x - start.x)).toBeLessThan(1);
  expect(Math.abs(reset.y - start.y)).toBeLessThan(1);
});

test('the floating button starts bottom-right in a left-to-right page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/library');
  await ready(page);
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'ltr'));
  await page.setViewportSize({ width: 1441, height: 900 }); // a resize makes the button read the layout again
  await page.waitForTimeout(300);
  const b = (await page.locator(FAB).boundingBox())!;
  expect(b.x + b.width).toBeGreaterThan(1441 - 30);
  expect(b.y + b.height).toBeGreaterThan(900 - 30);
});
