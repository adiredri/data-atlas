import { expect, test } from '@playwright/test';
import { hasHorizontalScroll, ready, useLocalFonts } from './helpers';

/* The organisation and the sign-in screens on a phone (ADR 0038): departments, then people, then one person in a sheet. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
  await page.addInitScript(() => localStorage.setItem('atlas:open', '1'));
});

test('departments, people and a person in a sheet, with the full chart one tap away', async ({ page }) => {
  await page.goto('/org');
  await ready(page);
  const people = page.getByRole('list', { name: /אנשים|דאטה/ }).first();
  const row = people.getByRole('button').first();
  await expect(row).toBeVisible();
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await row.tap();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await page.getByRole('button', { name: 'התרשים המלא' }).tap();
  await expect(page.getByRole('button', { name: 'חזרה למחלקות' })).toBeVisible();
  expect(await hasHorizontalScroll(page)).toBe(false);
});

test('the title opens every page of the organisation, and a list leads to its detail and back', async ({ page }) => {
  await page.goto('/org');
  await ready(page);
  await page.getByRole('button', { name: /כל החלקים/ }).tap();
  const sheet = page.getByRole('dialog', { name: 'כל החלקים' });
  await expect(sheet.getByRole('link')).toHaveCount(7);
  await sheet.getByRole('link', { name: /פגישות/ }).tap();
  await expect(page).toHaveURL(/\/org\/meetings$/);
  await page.getByRole('list', { name: 'סוגי פגישות' }).getByRole('link').first().tap();
  await expect(page).toHaveURL(/\/org\/meeting\//);
  await page.goBack();
  await expect(page.getByRole('list', { name: 'סוגי פגישות' })).toBeVisible();
  expect(await hasHorizontalScroll(page)).toBe(false);
});

test('sign-in fits one screen, with 16px fields the keyboard can fill', async ({ page }) => {
  await page.goto('/login');
  await ready(page);
  const user = page.getByLabel('שם משתמש');
  await expect(user).toHaveAttribute('autocomplete', 'username');
  expect(await user.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
  const submit = (await page.getByRole('button', { name: 'התחברות', exact: true }).last().boundingBox())!;
  expect(submit.y + submit.height).toBeLessThanOrEqual(844);
  expect(await hasHorizontalScroll(page)).toBe(false);
});
