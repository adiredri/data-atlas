import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/*
  Content2 UI3: a lesson is completed ONLY by the explicit "mark as done" button. Opening, reading to the end, scrolling and moving with
  Previous / Next must never write a completion (local state or a progress event). Previous and Next sit on the two sides of the bar.
  Resets (lesson, everything) ask first and can be undone.
*/

const LESSON = 'm05-l3';

const state = (page: Page) =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('atlas.lessons.v1') ?? '{"lessons":{}}') as { lessons: Record<string, { completed?: string; reached: number }> };
    const q = JSON.parse(localStorage.getItem('atlas.progress.queue.v1') ?? '[]') as Array<{ kind: string; ref_id: string | null }>;
    return {
      completed: Object.entries(s.lessons).filter(([, l]) => l.completed).map(([id]) => id),
      reached: s.lessons['m05-l3']?.reached ?? 0,
      events: q.filter((e) => e.kind === 'lesson_completed').map((e) => e.ref_id),
    };
  });

for (const size of [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 900 }]) {
  test.describe(`explicit completion, ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test.beforeEach(async ({ page }) => useLocalFonts(page));

    test('opening a lesson, reading to the end and going back writes no completion', async ({ page }) => {
      await page.goto(`/lesson/${LESSON}`);
      await ready(page);
      const bar = page.getByRole('navigation', { name: 'ניווט בין חלקי השיעור' });
      // open a few other lessons first, the way someone checking their pace would
      for (const other of ['m05-l1', 'm05-l2', 'm06-l1']) {
        await page.goto(`/lesson/${other}`);
        await ready(page);
      }
      await page.goto(`/lesson/${LESSON}`);
      await ready(page);
      // Next through the ten parts to the last one, scrolling the page and the pane each time
      for (let part = 1; part < 10; part++) {
        await page.mouse.wheel(0, 4000);
        await page.evaluate(() => document.querySelectorAll('*').forEach((el) => ((el as HTMLElement).scrollTop = (el as HTMLElement).scrollHeight)));
        await bar.getByRole('button', { name: 'הבא', exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`part=${part + 1}$`));
      }
      // on the last part Next has become a link to the next lesson, never a "done" button
      await expect(bar.getByRole('link', { name: /לשיעור הבא/ })).toBeVisible();
      await expect(bar.getByRole('button', { name: /סיימתי|הושלם/ })).toHaveCount(0);
      for (let part = 10; part > 1; part--) {
        await bar.getByRole('button', { name: 'הקודם', exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`part=${part - 1}$`));
      }
      const s = await state(page);
      expect(s.completed).toEqual([]);
      expect(s.events).toEqual([]);
      expect(s.reached).toBeGreaterThan(1); // the position is remembered, as "in progress"
    });

    test('Previous and Next are on the two sides, and "mark as done" is not between them', async ({ page }) => {
      await page.goto(`/lesson/${LESSON}?part=3`);
      await ready(page);
      const bar = page.getByRole('navigation', { name: 'ניווט בין חלקי השיעור' });
      const prev = await bar.getByRole('button', { name: 'הקודם', exact: true }).boundingBox();
      const next = await bar.getByRole('button', { name: 'הבא', exact: true }).boundingBox();
      const barBox = await bar.boundingBox();
      expect(prev && next && barBox).toBeTruthy();
      // the page is right-to-left: Previous is on the right edge of the bar, Next on the left edge
      expect(prev!.x).toBeGreaterThan(next!.x + next!.width);
      expect(barBox!.x + barBox!.width - (prev!.x + prev!.width)).toBeLessThan(40);
      expect(next!.x - barBox!.x).toBeLessThan(40);
      await expect(bar.getByRole('button', { name: /סמן כהושלם|הושלם/ })).toHaveCount(0);
    });

    test('mark as done is explicit, can be taken back, and the lesson can be started over with undo', async ({ page }) => {
      await page.goto(`/lesson/${LESSON}?part=10`);
      await ready(page);
      expect((await state(page)).completed).toEqual([]);
      const card = page.getByTestId('lesson-done');
      await card.scrollIntoViewIfNeeded();
      await card.getByRole('button', { name: 'סמן כהושלם' }).click();
      await expect.poll(async () => (await state(page)).completed).toEqual([LESSON]);
      expect((await state(page)).events).toEqual([LESSON]);
      // take the mark back, then undo that from the toast
      await card.getByRole('button', { name: 'בטל סימון כהושלם' }).click();
      await expect.poll(async () => (await state(page)).completed).toEqual([]);
      // the queued event is removed by a lazily loaded chunk (features/progress/manifest.ts), so it goes a moment later
      await expect.poll(async () => (await state(page)).events).toEqual([]);
      await page.getByRole('button', { name: 'ביטול', exact: true }).click();
      await expect.poll(async () => (await state(page)).completed).toEqual([LESSON]);
      // start the lesson over: asks first
      await card.getByRole('button', { name: 'להתחיל את השיעור מחדש' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('לאפס את השיעור הזה');
      await dialog.getByRole('button', { name: 'להשאיר' }).click();
      expect((await state(page)).completed).toEqual([LESSON]);
      await card.getByRole('button', { name: 'להתחיל את השיעור מחדש' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'לאפס', exact: true }).click();
      await expect.poll(async () => (await state(page)).completed).toEqual([]);
      await page.getByRole('button', { name: 'ביטול', exact: true }).click();
      await expect.poll(async () => (await state(page)).completed).toEqual([LESSON]);
    });
  });
}

test.describe('progress page resets', () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  test.beforeEach(async ({ page }) => useLocalFonts(page));

  test('"reset everything" asks, starts all lessons over, and undo brings them back', async ({ page }) => {
    await page.addInitScript(() => {
      if (localStorage.getItem('seeded')) return;
      localStorage.setItem('seeded', '1');
      const at = '2026-12-20T10:00:00.000Z';
      localStorage.setItem('atlas.lessons.v1', JSON.stringify({ v: 1, beginner: false, lessons: { 'm05-l1': { reached: 10, completed: at }, 'm05-l2': { reached: 10, completed: at }, 'm05-l3': { reached: 4 } } }));
    });
    await page.goto('/progress');
    await ready(page);
    const panel = page.getByRole('region', { name: 'ניהול ההתקדמות' });
    await panel.scrollIntoViewIfNeeded();
    await panel.getByRole('button', { name: 'איפוס הכול' }).click();
    await expect(page.getByRole('dialog')).toContainText('3 שיעורים יתחילו מחדש');
    await page.getByRole('dialog').getByRole('button', { name: 'לאפס', exact: true }).click();
    await expect.poll(async () => (await state(page)).completed).toEqual([]);
    expect((await state(page)).reached).toBe(0);
    await page.getByRole('button', { name: 'ביטול', exact: true }).click();
    await expect.poll(async () => (await state(page)).completed.sort()).toEqual(['m05-l1', 'm05-l2']);
    expect((await state(page)).reached).toBe(4);
  });
});
