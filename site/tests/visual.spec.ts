import { expect, test } from '@playwright/test';
import { SCHEMES, VIEWPORTS, freezeSticky, hasHorizontalScroll, pinDailyContent, ready, useLocalFonts, watchViolations } from './helpers';

const BLOCKS = ['shell', 'cards', 'buttons', 'tabs', 'menus', 'modal', 'quiz', 'code', 'status'] as const;

for (const vp of VIEWPORTS) {
  for (const scheme of SCHEMES) {
    test.describe(`${vp.name}px ${scheme}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, colorScheme: scheme });

      test('home page (shell)', async ({ page }) => {
        const problems = watchViolations(page);
        await useLocalFonts(page);
        // home picks its greeting, challenge and term of the day from the date: pin it, or the baseline changes every day
        await page.clock.setFixedTime(new Date('2026-12-16T10:00:00'));
        await page.goto('/');
        await ready(page);
        await pinDailyContent(page);
        await freezeSticky(page);
        // the home dashboard is tall at 1280px and a full-page shot is slow on the CI runner: give it time to settle
        await expect(page).toHaveScreenshot(`home-${vp.name}-${scheme}.png`, { fullPage: true, timeout: 20_000 });
        if (vp.width === 360) expect(await hasHorizontalScroll(page)).toBe(false);
        expect(problems).toEqual([]);
      });

      test('#ui gallery blocks', async ({ page }) => {
        const problems = watchViolations(page);
        await useLocalFonts(page);
        // some gallery blocks are taller than an 800px window; Playwright then cannot settle the element scroll
        // ("waiting for element to be stable"), so the gallery is shot in a window tall enough for each block
        await page.setViewportSize({ width: vp.width, height: Math.max(vp.height, 3200) });
        await page.goto('/ui');
        await ready(page);
        await freezeSticky(page, { hideFixed: true });
        // the gallery frame has its own theme toggle; follow the scheme under test
        if (scheme === 'dark') await page.getByRole('radio', { name: 'לילה' }).click();
        if (vp.width === 360) expect(await hasHorizontalScroll(page)).toBe(false);
        for (const id of BLOCKS) {
          await expect(page.getByTestId(`block-${id}`)).toHaveScreenshot(`ui-${id}-${vp.name}-${scheme}.png`);
        }
        expect(problems).toEqual([]);
      });
    });
  }
}
