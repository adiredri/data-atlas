import { expect, test } from '@playwright/test';
import { hasHorizontalScroll, ready } from './helpers';

const FILE = 'src/commissions_pipeline/transformations/fact_payments.py';

test.describe('project files, desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('search, open a file, show the answer, mark it learned', async ({ page }) => {
    await page.goto('/project/files');
    await ready(page);
    await page.getByRole('searchbox', { name: 'חיפוש קובץ או תיקייה' }).fill('fact_payments');
    await page.getByRole('treeitem', { name: /fact_payments\.py/ }).click();
    await expect(page.getByRole('region', { name: 'הקוד' })).toContainText('def transform');
    await page.getByRole('button', { name: 'להציג תשובה' }).click();
    await expect(page.getByRole('button', { name: 'להסתיר' })).toBeVisible();
    await page.getByRole('button', { name: 'סימון שלמדתי' }).click();
    await page.reload();
    await ready(page);
    await expect(page.getByRole('button', { name: 'נלמד' })).toHaveAttribute('aria-pressed', 'true');
    expect(await hasHorizontalScroll(page)).toBe(false);
  });

  test('the tree works with the keyboard', async ({ page }) => {
    await page.goto('/project/files');
    await ready(page);
    const tree = page.getByRole('tree');
    await tree.getByRole('treeitem').first().focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\?p=\.vscode$/);
  });

  test('a trail walks from station to station', async ({ page }) => {
    await page.goto('/project/files?trail=payment&step=1');
    await ready(page);
    await page.getByRole('link', { name: 'לתחנה 2' }).click();
    await expect(page).toHaveURL(/step=2/);
    await expect(page.getByRole('heading', { name: /תחנה 2 מתוך/ })).toBeVisible();
  });
});

test.describe('project files, phone', () => {
  test.use({ viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });

  test('a file has an explanation tab and a code tab', async ({ page }) => {
    await page.goto(`/project/files?p=${FILE}`);
    await ready(page);
    await expect(page.getByRole('heading', { name: 'מה היה קורה בלעדיו' })).toBeVisible();
    await page.getByRole('radio', { name: 'קוד' }).click();
    await expect(page.getByLabel('הקוד של fact_payments.py')).toContainText('def transform');
    expect(await hasHorizontalScroll(page)).toBe(false);
  });
});
