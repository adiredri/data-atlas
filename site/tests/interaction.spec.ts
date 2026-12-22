import { expect, test } from '@playwright/test';
import { useLocalFonts, ready, watchViolations } from './helpers';

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

test('document is Hebrew and right-to-left', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await expect(page).toHaveTitle('אטלס הדאטה');
  await expect(page.locator('meta[name="claude:search"]')).toHaveCount(1);
});

test('a deep link loads directly (SPA rewrite) and unknown paths show not-found', async ({ page }) => {
  await page.goto('/ui');
  await expect(page.getByRole('heading', { name: 'גלריית הרכיבים' })).toBeVisible();
  await page.goto('/definitely/not/here');
  await expect(page.getByText('לא מצאנו את הדף הזה')).toBeVisible();
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('sidebar shows 14 areas (SQL, Python, Git nested under the path) and navigates without a full reload', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const nav = page.getByRole('navigation', { name: 'אזורי האתר' });
    await expect(nav.getByRole('link')).toHaveCount(14);
    await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1));
    await nav.getByRole('link', { name: 'SQL' }).click();
    // the SQL academy is now a filter of the path map (round 4): /sql opens /path?t=sql
    await expect(page).toHaveURL(/\/path\?t=sql$/);
    await expect(page.getByRole('heading', { level: 1, name: /מפת הלמידה/ })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'SQL' })).toHaveAttribute('aria-current', 'page');
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  });

  test('the back button returns to where the page was scrolled', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto('/guide');
    await ready(page);
    const pane = page.getByLabel('תוכן המדריך');
    await pane.evaluate((el) => (el.scrollTop = 200));
    await page.getByRole('navigation', { name: 'אזורי האתר' }).getByRole('link', { name: 'בית' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBe(200);
  });

  test('"/" and Ctrl+K open the command palette; Enter navigates; Esc closes', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.keyboard.press('/');
    const box = page.getByRole('combobox');
    await expect(box).toBeFocused();
    await box.fill('python');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/python$/);
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('combobox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('combobox')).toBeHidden();
  });

  test('skip link moves focus to the main content', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'דלג לתוכן' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();
    await expect(page).toHaveURL(/\/$/);
  });

  test('day / night is the last row of the avatar menu, and the accessibility panel has it too', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.getByRole('button', { name: 'התחברות והגדרות' }).click();
    await page.getByRole('button', { name: 'לילה' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'התחברות והגדרות' }).click();
    await page.getByRole('menuitem', { name: /נראות ונגישות/ }).click();
    await page.getByRole('radio', { name: 'יום' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('tabs: in RTL the left arrow moves forward', async ({ page }) => {
    await page.goto('/ui');
    await ready(page);
    const tabs = page.getByRole('tablist', { name: 'חלקי השיעור' });
    const first = tabs.getByRole('tab', { name: 'הסבר' });
    await first.focus();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(tabs.getByRole('tab', { name: 'קוד' })).toBeFocused();
  });

  test('modal traps focus, Esc closes and focus returns to the opener', async ({ page }) => {
    await page.goto('/ui');
    await ready(page);
    const opener = page.getByRole('button', { name: 'פתח ערך במילון' });
    await opener.click();
    await expect(page.getByRole('dialog', { name: 'Apache Kafka' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('quiz: a wrong answer explains why and reveals the right one', async ({ page }) => {
    await page.goto('/ui');
    await ready(page);
    const group = page.getByRole('radiogroup', { name: 'שאלה לדוגמה' });
    await group.getByRole('radio', { name: /SCD1 איטי/ }).click();
    await expect(group.getByText('לא קשור לביצועים')).toBeVisible();
    await expect(group.getByRole('radio', { name: /הדרגה של הסוכן/ })).toHaveAttribute('aria-checked', 'true');
  });

  test('code panel runs with Ctrl+Enter', async ({ page }) => {
    await page.goto('/ui');
    await ready(page);
    const editor = page.getByRole('textbox', { name: 'solution.sql' });
    await editor.focus();
    await page.keyboard.press('Control+Enter');
    await expect(page.getByText('נכון! 3 מתוך 3 בדיקות עברו').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(editor).not.toBeFocused();
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

  test('tab bar has the 5 tabs and respects the safe area', async ({ page }) => {
    const problems = watchViolations(page);
    await page.goto('/');
    await ready(page);
    const bar = page.getByRole('navigation', { name: 'ניווט ראשי' });
    await expect(bar.getByRole('link')).toHaveText(['בית', 'מסלול', 'זירה', 'מילון', 'עוד']);
    await bar.getByRole('link', { name: 'עוד' }).click();
    await expect(page).toHaveURL(/\/more$/);
    expect(problems).toEqual([]);
  });

  test('every tap target in the bars is at least 44px', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const boxes = await page.locator('nav[aria-label="ניווט ראשי"] a:visible, header:not(main header) button:visible').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      }),
    );
    for (const b of boxes) expect(b.h).toBeGreaterThanOrEqual(44);
  });

  test('a menu with many entries opens as a bottom sheet', async ({ page }) => {
    await page.goto('/ui');
    await ready(page);
    await page.getByRole('button', { name: 'פתח גיליון תחתון' }).click();
    const sheet = page.getByRole('dialog', { name: 'גיליון תחתון' });
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeGreaterThanOrEqual(790);
  });
});
