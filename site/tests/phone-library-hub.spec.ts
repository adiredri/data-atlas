import { expect, test, type Page } from '@playwright/test';

/*
  Phone library and project hub (ADR 0038, part P4): one search row with every filter in a sheet, an entry in folded parts, the nine
  pages of the project under the title, stations for lineage with the full diagram on request, and no sideways scroll.
*/
test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('atlas:open', '1'));
});

const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('library: filter in the sheet, open an entry, come back', async ({ page }) => {
  await page.goto('/library');
  await page.getByRole('button', { name: 'סינון המילון' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: /^DevOps/ }).click();
  await sheet.getByRole('button', { name: /^הצגת \d+ ערכים$/ }).click();
  await expect(page).toHaveURL(/d=devops/);
  await expect(page.getByRole('button', { name: 'סינון המילון, 1 מסננים פעילים' })).toBeVisible();
  await noSideScroll(page);
  await page.locator('a[href^="/term/"]').filter({ visible: true }).first().click();
  await expect(page.getByRole('button', { name: 'שמירה' })).toBeVisible();
  await noSideScroll(page);
  await page.getByRole('link', { name: 'חזרה למילון' }).click();
  await expect(page).toHaveURL(/d=devops/);
});

test('hub: every page is under the title, a table searches its columns', async ({ page }) => {
  await page.goto('/hub');
  await page.getByRole('button', { name: /כל החלקים/ }).click();
  await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(10);
  await page.getByRole('dialog').getByRole('link', { name: /^טבלאות/ }).click();
  await page.getByRole('list', { name: 'הטבלאות' }).getByRole('link').first().click();
  const columns = page.getByRole('list', { name: 'העמודות' }).getByRole('listitem');
  await expect(columns.first()).toBeVisible();
  await page.getByRole('searchbox', { name: 'חיפוש עמודה' }).fill('אין-עמודה-כזאת');
  await expect(page.getByText('אין עמודה שמתאימה.')).toBeVisible();
  await noSideScroll(page);
});

test('lineage: stations first, the full diagram on request', async ({ page }) => {
  await page.goto('/hub/lineage');
  await expect(page.getByRole('list', { name: 'התחנות בדרך' })).toBeVisible();
  await noSideScroll(page);
  await page.getByRole('button', { name: /התרשים המלא/ }).click();
  await expect(page.getByRole('dialog').getByRole('group', { name: /גרף שושלת/ })).toBeVisible();
});
