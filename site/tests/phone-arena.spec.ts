import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { hasHorizontalScroll, ready } from './helpers';

/* The phone design of the arena and the interview room (ADR 0038), with a touch screen. Needs the generated content, like arena.spec.ts. */
const HAVE = existsSync(join(process.cwd(), 'public/content/manifest.json')) && existsSync(join(process.cwd(), 'public/engines/manifest.json'));
test.skip(!HAVE, 'content or engine assets are not built');
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('filter, open an exercise, write, run and check, and go back', async ({ page }) => {
  await page.goto('/arena');
  await ready(page);
  await page.getByRole('button', { name: 'סינון תרגילים' }).click();
  await page.getByRole('radio', { name: 'קל', exact: true }).click();
  await page.getByRole('button', { name: /^הצגת \d+ תרגילים$/ }).click();
  await expect(page.getByRole('button', { name: 'סינון תרגילים, 1 מסננים פעילים' })).toBeVisible();

  await page.getByRole('link', { name: /רשימת הסוכנים/ }).click();
  await expect(page.getByRole('heading', { name: 'רשימת הסוכנים' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'לכתוב פתרון' }).click();
  const editor = page.getByLabel('עורך SQL');
  await editor.fill('SELECT agent_id, first_name, last_name FROM agents;');
  expect(await editor.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  // the text survives a look at the task
  await page.getByRole('radio', { name: 'שאלה', exact: true }).click();
  await page.getByRole('radio', { name: 'קוד', exact: true }).click();
  await expect(editor).toHaveValue(/FROM agents/);
  await page.getByRole('button', { name: 'הרצה ובדיקה' }).click();
  await expect(page.getByRole('link', { name: /לתרגיל הבא/ })).toBeVisible({ timeout: 20_000 });
  expect(await hasHorizontalScroll(page)).toBe(false);

  await page.goBack();
  await expect(page).toHaveURL(/\/arena\?d=easy/);
});

test('the question bank opens on topics and a question keeps its composer at the bottom', async ({ page }) => {
  await page.goto('/interview/bank');
  await ready(page);
  await page.getByRole('link', { name: /כל השאלות/ }).click();
  await expect(page).toHaveURL(/all=1/);
  await page.locator('#main-content a[href^="/interview/q/"]').first().click();
  const answer = page.getByLabel('התשובה שלי');
  await answer.fill('תשובה קצרה');
  await page.getByRole('button', { name: 'שליחה' }).click();
  await page.getByRole('button', { name: 'תשובה לדוגמה' }).click();
  await expect(page.getByRole('region', { name: 'תשובה לדוגמה' })).toBeVisible();
  expect(await hasHorizontalScroll(page)).toBe(false);
});
