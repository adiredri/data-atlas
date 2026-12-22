import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { hasHorizontalScroll, ready, SCHEMES, useLocalFonts, VIEWPORTS, watchViolations } from './helpers';

/*
  The lesson renderer and the path page, against fixture content: the build output of `course/examples`
  (the golden lesson m05-l3). Regenerate with:
    python -m tools.course_ci build --root course/examples --out /tmp/fx
    cp /tmp/fx/{manifest,modules-1,path-1,glossary-1,search-1}.json site/tests/fixtures/content/
*/
const FIXTURES = join(process.cwd(), 'tests', 'fixtures', 'content');

async function serveContent(page: Page) {
  await page.route('**/content/**', (route) => {
    const name = new URL(route.request().url()).pathname.replace(/^.*\/content\//, '');
    try {
      return route.fulfill({ contentType: 'application/json', body: readFileSync(join(FIXTURES, name)) });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
}

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
  await serveContent(page);
});

for (const size of VIEWPORTS) {
  for (const scheme of SCHEMES) {
    test.describe(`lesson page ${size.name}px ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('renders a lesson part and steps through the ten parts without sideways scroll or violations', async ({ page }) => {
        const problems = watchViolations(page);
        await page.goto('/lesson/m05-l3');
        await ready(page);
        await expect(page.getByRole('heading', { level: 1 })).toContainText('איך דימנשן זוכר את העבר');
        // the outline in the side menu ("בשיעור הזה") is an h2 too; the part's own heading is the first other one
        const partHeading = () => page.getByRole('heading', { level: 2 }).filter({ hasNotText: 'בשיעור הזה' }).first();
        const first = await partHeading().textContent();
        await page.getByRole('button', { name: /^(לתחנה הבאה|הבא:)/ }).click();
        await expect(partHeading()).not.toHaveText(first ?? '');
        await expect(page.getByRole('navigation', { name: 'ניווט בין חלקי השיעור' })).toBeVisible();
        expect(await hasHorizontalScroll(page)).toBe(false);
        expect(await seriousViolations(page)).toEqual([]);
        // the shell's own font preload is refused by connect-src in this build; it is not part of the lesson
        expect(problems.filter((m) => !m.includes('fonts.googleapis.com'))).toEqual([]);
      });

      test('path page has a module map and no sideways scroll', async ({ page }) => {
        await page.goto('/path');
        await ready(page);
        await expect(page.getByRole('heading', { level: 1, name: 'מפת הלמידה' })).toBeVisible();
        // a phone (ADR 0038) makes the role the title of the page
        await expect(page.getByRole('button', { name: size.width < 700 ? /^מפת הלמידה, מסלול/ : /^המסלול:/ })).toBeVisible();
        // desktop: the map is a rail (at 1280 it starts folded to its nodes); phone: the timeline list
        if (size.width >= 1024) await expect(page.getByRole('navigation', { name: 'מפת הלמידה' }).getByRole('button', { name: /שלב 1/ })).toBeVisible();
        else await expect(page.getByRole('list', { name: /שלבי המסלול/ }).first()).toBeVisible();
        // the cross-cutting topics are part of the side menu (desktop) or the last group of the timeline (phone), never a section at the bottom
        await expect(page.getByRole('button', { name: /נושאים חוצים/ })).toBeVisible();
        expect(await hasHorizontalScroll(page)).toBe(false);
        expect(await seriousViolations(page)).toEqual([]);
      });
    });
  }
}

test.describe('lesson interactions', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a quiz answer locks and explains', async ({ page }) => {
    await page.goto('/lesson/m05-l3?part=quiz');
    await ready(page);
    const group = page.getByRole('radiogroup', { name: 'שאלה 1' });
    await group.scrollIntoViewIfNeeded();
    const options = group.getByRole('radio');
    await options.first().click();
    await expect(options.first()).toBeDisabled();
    await expect(group.getByText(/נכון|לא נכון|שגוי/).first()).toBeVisible();
  });

  test('clicking the culprit line solves the bug hunt', async ({ page }) => {
    await page.goto('/lesson/m05-l3?part=bug');
    await ready(page);
    await page.getByRole('button', { name: 'שורה 2' }).click();
    await page.getByRole('button', { name: 'בדוק' }).click();
    await expect(page.getByRole('status').filter({ hasText: /מצאתם/ }).first()).toBeVisible();
  });

  test('beginner mode is remembered after reload', async ({ page }) => {
    await page.goto('/lesson/m05-l3');
    await ready(page);
    // on a phone the switch is in the lesson's options sheet
    const options = () => page.getByRole('button', { name: 'גודל טקסט ואפשרויות' }).click();
    await options();
    await page.getByRole('radio', { name: 'מצב מתחילים' }).click();
    await page.reload();
    await ready(page);
    await options();
    await expect(page.getByRole('radio', { name: 'מצב מתחילים' })).toBeChecked();
  });

  test('an unknown lesson shows a friendly message, not a crash', async ({ page }) => {
    const problems = watchViolations(page);
    await page.goto('/lesson/zzz-l9');
    await ready(page);
    await expect(page.locator('#main-content')).toContainText(/לא נכתב|לא נמצא/);
    expect(problems).toEqual([]);
  });
});

test.describe('path rails (desktop)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('a cross-cutting topic opens in the main pane, rail 3 lists the cross-cutting chapters and a stage swaps the list', async ({ page }) => {
    await page.goto('/path/m10');
    await ready(page);
    const chapters = page.getByRole('navigation', { name: 'תפריט הפרקים' });
    await expect(chapters.locator('a[aria-current="true"]')).toContainText('ממשל');
    await expect(page.getByRole('region', { name: 'הפרק הפתוח' })).toContainText('נושא חוצה');
    // the role picker sits in the filter bar on top of the pane
    await expect(page.getByRole('search', { name: 'סינון המסלול' }).getByRole('button', { name: /^המסלול:/ })).toBeVisible();
    // choosing a stage lists its chapters in rail 3 without leaving the cross-cutting topic
    await page.getByRole('button', { name: /שלב 3/ }).click();
    await expect(chapters.locator('a[aria-current="true"]')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'הפרק הפתוח' })).toContainText('נושא חוצה');
    // the page never scrolls, only the pane does
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1)).toBe(true);
  });
});
