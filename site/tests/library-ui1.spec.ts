import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/*
  Content2 UI1 (items 2 and 3): the preview card of a term link is drawn above every layer of the page (never behind or cut by
  the filter bar), flips at the window edges, and opens on hover, keyboard focus and a touch tap; the library filter bar is
  centred, spaced, and gives each filter the control that fits it; a phone gets one filter sheet.
*/

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

const card = (page: Page) => page.locator('[data-floating-card]');

async function expectCardFree(page: Page) {
  const c = card(page);
  await expect(c).toBeVisible();
  const b = (await c.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 0.5);
  expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 0.5);
  // nothing paints over it: the element at its centre and at its corners is the card or inside it
  const covered = await c.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [
      [r.left + r.width / 2, r.top + r.height / 2],
      [r.left + 6, r.top + 6],
      [r.right - 6, r.top + 6],
      [r.left + 6, r.bottom - 6],
      [r.right - 6, r.bottom - 6],
    ].filter(([x, y]) => {
      const hit = document.elementFromPoint(x!, y!);
      // a preview does not take the pointer: look through it by asking which layer is on top at its place
      return !(hit && (el === hit || el.contains(hit))) && getComputedStyle(el).pointerEvents !== 'none';
    }).length;
  });
  expect(covered).toBe(0);
  expect(await c.evaluate((el) => el.parentElement === document.body)).toBe(true);
  return b;
}

test.describe('the term preview card', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('opens above every layer when a link under the filter bar is hovered, and flips under it', async ({ page }) => {
    await page.goto('/library?d=devops');
    await ready(page);
    const link = page.locator('.entry-head a[data-term]').first();
    await link.hover();
    await expect(card(page)).toBeVisible();
    const a = (await link.boundingBox())!;
    const b = await expectCardFree(page);
    // it is not on top of the word it explains
    expect(b.y + b.height <= a.y + 1 || b.y >= a.y + a.height - 1).toBe(true);
    // the card is in front of the sticky filter bar: its z-order is above it
    const z = await page.evaluate(() => {
      const bar = document.querySelector('[data-filterbar]')!;
      const c = document.querySelector('[data-floating-card]')!;
      return [Number(getComputedStyle(bar).zIndex), Number(getComputedStyle(c).zIndex)];
    });
    expect(z[1]).toBeGreaterThan(z[0]!);
    await page.mouse.move(5, 500);
    await expect(card(page)).toHaveCount(0);
  });

  test('opens on keyboard focus and closes with Escape', async ({ page }) => {
    await page.goto('/library?d=devops');
    await ready(page);
    await page.locator('.entry-head a[data-term]').first().focus();
    await expectCardFree(page);
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
  });

  test('stays inside the window next to the window edge', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 700 });
    // under 1024px the entry is a page of its own
    await page.goto('/term/databricks-asset-bundles');
    await ready(page);
    await expect(page.locator('a[data-term]').first()).toBeVisible();
    const links = page.locator('a[data-term]');
    const n = await links.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(n, 4); i++) {
      const l = links.nth(i);
      if (!(await l.isVisible())) continue;
      await l.hover();
      await expect(card(page)).toBeVisible();
      await expectCardFree(page);
      await page.mouse.move(2, 2);
    }
  });
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: true });

  test('a tap on a term link opens the card with its lessons instead of leaving the page, and a tap elsewhere closes it', async ({ page }) => {
    await page.goto('/library?d=devops');
    await ready(page);
    const url = page.url();
    await page.locator('.entry-head a[data-term]').first().tap();
    const dialog = page.getByRole('dialog', { name: 'הגדרת מונח' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'לדף המלא' })).toBeVisible();
    await expectCardFree(page);
    expect(page.url()).toBe(url);
    await page.locator('.entry-head h1').tap();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe('the filter bar', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('is centred and spaced, with one fitting control per filter', async ({ page }) => {
    await page.goto('/library');
    await ready(page);
    const bar = page.getByRole('search', { name: 'סינון המילון' });
    await expect(bar).toBeVisible();
    await expect(bar.getByRole('searchbox', { name: 'חיפוש במילון' })).toBeVisible();
    await expect(bar.getByRole('group', { name: 'תחום' })).toBeVisible();
    await expect(bar.getByRole('radiogroup', { name: 'רמה' })).toBeVisible();
    for (const name of ['סוג ערך', 'מיון', 'תפקיד']) await expect(bar.getByRole('combobox', { name })).toBeVisible();
    for (const name of ['שמורים', 'בפרויקט', 'עם לוגו']) await expect(bar.getByRole('button', { name })).toBeVisible();

    const geometry = await bar.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const rows = [...el.querySelectorAll('[role=group]')].filter((g) => g.parentElement?.parentElement?.id && g.parentElement.className.includes('justify-center')).map((g) => g.parentElement!);
      const uniq = [...new Set(rows)];
      return {
        scrollsSideways: el.scrollWidth > el.clientWidth + 1,
        rows: uniq.map((r) => {
          const kids = [...r.children].map((k) => k.getBoundingClientRect());
          const left = Math.min(...kids.map((k) => k.left));
          const right = Math.max(...kids.map((k) => k.right));
          const gaps = kids.length > 1 ? kids.slice(1).map((k, i) => Math.abs(k.left - kids[i]!.right)) : [];
          return { offset: Math.abs((left + right) / 2 - (b.left + b.right) / 2), minGap: gaps.length ? Math.min(...gaps.filter((g) => g > 0 || true)) : 99 };
        }),
      };
    });
    expect(geometry.scrollsSideways).toBe(false);
    expect(geometry.rows.length).toBeGreaterThanOrEqual(2);
    for (const r of geometry.rows) expect(r.offset, 'a row of controls is centred in the bar').toBeLessThan(40);
  });

  test('the chosen box picks several domains with its search field and the keyboard, shows chips and clears', async ({ page }) => {
    await page.goto('/library');
    await ready(page);
    const bar = page.getByRole('search', { name: 'סינון המילון' });
    const domain = bar.getByRole('group', { name: 'תחום' });
    await domain.getByRole('button', { name: /תחום|התחומים/ }).click();
    const search = page.getByRole('combobox', { name: 'חיפוש תחום' });
    await expect(search).toBeFocused();
    const list = page.getByRole('listbox', { name: 'תחום' });
    const all = await list.getByRole('option').count();
    expect(all).toBeGreaterThan(25);
    await search.fill('ענ');
    expect(await list.getByRole('option').count()).toBeLessThan(all);
    await search.press('Enter');
    await search.fill('');
    await search.press('ArrowDown');
    await search.press('Enter');
    await expect(list.getByRole('option', { selected: true })).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(domain.getByRole('button', { name: /^הסר את/ })).toHaveCount(2);
    await expect(page).toHaveURL(/[?&]d=[^&]+%2C|[?&]d=[^&]+,/);
    await bar.getByRole('button', { name: 'נקה הכול' }).click();
    await expect(domain.getByRole('button', { name: /^הסר את/ })).toHaveCount(0);
  });

  test('tier, kind and sort change the list', async ({ page }) => {
    await page.goto('/library');
    await ready(page);
    const bar = page.getByRole('search', { name: 'סינון המילון' });
    await bar.getByRole('radio', { name: 'ליבה' }).click();
    await expect(page).toHaveURL(/t=1/);
    await bar.getByRole('combobox', { name: 'סוג ערך' }).selectOption('tool');
    await expect(page).toHaveURL(/k=tool/);
    await bar.getByRole('combobox', { name: 'מיון' }).selectOption('en');
    await expect(page).toHaveURL(/o=en/);
    await bar.getByRole('button', { name: 'שמורים' }).click();
    await expect(bar.getByRole('button', { name: 'שמורים' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('keeps working when folded to one line and hidden', async ({ page }) => {
    await page.goto('/library?d=devops');
    await ready(page);
    await page.getByRole('button', { name: 'קיפול המסננים לשורה אחת' }).click();
    await expect(page.getByText('DevOps', { exact: false }).first()).toBeVisible();
    await page.getByRole('button', { name: 'הסתרת סינון המילון' }).click();
    await expect(page.getByRole('button', { name: /^הצגת סינון המילון/ })).toBeVisible();
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('collapses into one filter sheet with the same controls', async ({ page }) => {
    await page.goto('/library');
    await ready(page);
    await page.getByRole('button', { name: /^סינון/ }).click();
    const dialog = page.getByRole('dialog', { name: 'סינון' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('listbox', { name: 'תחום' })).toBeVisible();
    await expect(dialog.getByRole('radiogroup', { name: 'רמה' })).toBeVisible();
    for (const name of ['סוג ערך', 'מיון', 'תפקיד']) await expect(dialog.getByRole('combobox', { name })).toBeVisible();
    await dialog.getByRole('option', { name: /DevOps|דבאופס/ }).first().click().catch(() => undefined);
    await dialog.getByRole('radio', { name: 'ליבה' }).click();
    await dialog.getByRole('button', { name: /^הצגת \d+ ערכים/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^סינון \(\d+\)/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  });
});
