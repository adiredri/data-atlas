import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { hasHorizontalScroll, ready, watchViolations } from './helpers';

/* The path, the chapter, the lesson and the guide on a phone (ADR 0038), by touch. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

test('path to chapter to lesson, its sheets, and the place is kept', async ({ page }) => {
  const problems = watchViolations(page);
  await page.goto('/path');
  await ready(page);
  await page.getByRole('button', { name: /^מפת הלמידה, מסלול/ }).tap();
  await expect(page.getByRole('radiogroup', { name: 'בחירת תפקיד' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /פתיחת המפה המלאה/ }).tap();
  await expect(page.getByRole('group', { name: 'מפת הקווים' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await seriousViolations(page)).toEqual([]);

  await page.getByRole('list', { name: 'שלבי המסלול' }).locator('a[href^="/path/"]').first().tap();
  await expect(page.getByRole('list', { name: 'השיעורים בפרק' })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
  await page.getByRole('link', { name: /את שיעור 1$/ }).tap();

  const bar = page.getByRole('navigation', { name: 'ניווט בין חלקי השיעור' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: /^הבא:/ }).tap();
  await expect(bar.getByRole('button', { name: /^תוכן השיעור, 2\// })).toBeVisible();
  expect(await hasHorizontalScroll(page)).toBe(false);
  expect(await seriousViolations(page)).toEqual([]);

  await page.locator('.atlas-prose a.term-link, .atlas-prose a.term').first().tap();
  await expect(page.getByRole('dialog', { name: 'הגדרת מונח' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'גודל טקסט ואפשרויות' }).tap();
  await expect(page.getByRole('radiogroup', { name: 'גודל טקסט' })).toBeVisible();
  await page.keyboard.press('Escape');

  // leave from the second part and come back by the lesson's plain address
  const lesson = new URL(page.url()).pathname;
  await page.goto('/path');
  await ready(page);
  await page.goto(lesson);
  await expect(bar.getByRole('button', { name: /^תוכן השיעור, 2\// })).toBeVisible();
  expect(problems).toEqual([]);
});

test('the closed guide is at most three screens and an area opens', async ({ page }) => {
  await page.goto('/guide');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(3 * 844);
  await page.locator('details summary').first().tap();
  await expect(page.locator('details[open]')).toHaveCount(1);
  expect(await hasHorizontalScroll(page)).toBe(false);
  expect(await seriousViolations(page)).toEqual([]);
});
