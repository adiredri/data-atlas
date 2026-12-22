import { expect, test } from '@playwright/test';

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'allow' });

  test('registers the offline worker, opens without a network and removes itself with ?sw=off', async ({ page, context }) => {
    await page.goto('/');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#main-content')).toBeVisible();
    await context.setOffline(false);
    await page.goto('/?sw=off');
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).length === 0);
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('atlas-')))).toEqual([]);
  });

  test('can be installed: the manifest and its icons are served', async ({ page }) => {
    const manifest = (await (await page.request.get('/manifest.webmanifest')).json()) as { name: string; icons: Array<{ src: string }> };
    expect(manifest.name).toBe('אטלס הדאטה');
    for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);
  });
});

test.describe('computer', () => {
  test.use({ serviceWorkers: 'allow' });

  test('gets no worker', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('load');
    await page.waitForTimeout(2500);
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  });
});
