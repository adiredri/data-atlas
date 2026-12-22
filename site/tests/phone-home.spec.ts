import { expect, test, type Page } from '@playwright/test';
import { hasHorizontalScroll, ready, watchViolations } from './helpers';

/* The phone home, a few-minutes round and the daily review (phone part P1), against a mocked backend. */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const USER_ID = '22222222-2222-4222-8222-222222222222';

async function signedIn(page: Page, sent: unknown[] = []) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, role: 'authenticated', aud: 'authenticated', exp })}.sig`;
  const user = { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'x@users.data-atlas.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  await page.addInitScript(
    ([auth, lessons]) => {
      localStorage.setItem('atlas.auth', auth!);
      if (!localStorage.getItem('atlas.lessons.v1')) localStorage.setItem('atlas.lessons.v1', lessons!);
    },
    [
      JSON.stringify({ access_token, refresh_token: 'r', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }),
      JSON.stringify({ v: 1, beginner: false, lessons: { 'm01-l1': { reached: 10, completed: '2026-12-01T10:00:00Z' } } }),
    ],
  );
  await page.route('**/rest/v1/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/auth/v1/user', (r) => r.fulfill({ json: user }));
  await page.route('**/rest/v1/profiles*', (r) => r.fulfill({ json: { id: USER_ID, username: 'dana', display_name: 'דנה כהן', avatar: 'a05', avatar_path: null } }));
  await page.route('**/rest/v1/progress_summary*', (r) => r.fulfill({ json: null }));
  await page.route('**/rest/v1/srs_cards*', (r) =>
    r.fulfill({ json: ['t:delta-lake', 't:idempotency'].map((card_id) => ({ card_id, box: 1, due_at: '2026-01-01T00:00:00Z', reviews: 1, lapses: 0, last_reviewed_at: null })) }),
  );
  await page.route('**/rest/v1/rpc/**', (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { inserted: 0, duplicates: 0, rejected: [] } });
  });
  await page.route('**/realtime/**', (r) => r.abort());
}

const shot = async (page: Page, name: string) => {
  if (process.env.ATLAS_SHOTS) await page.screenshot({ path: `${process.env.ATLAS_SHOTS}/${name}.png` });
};

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const width of [320, 390]) {
  test(`phone home, round and review fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const problems = watchViolations(page);
    await signedIn(page);
    for (const [path, name] of [['/', 'home'], ['/quick?min=10', 'quick'], ['/progress/review', 'review']] as const) {
      await page.goto(path);
      await ready(page);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(400);
      expect(await hasHorizontalScroll(page), path).toBe(false);
      await shot(page, `${name}-${width}`);
    }
    expect(problems).toEqual([]);
  });
}

test('a round is played, left, resumed and summed up', async ({ page }) => {
  await signedIn(page);
  await page.goto('/');
  await ready(page);
  await page.getByRole('link', { name: '5 דק׳, סבב תרגול' }).tap();
  await page.getByRole('button', { name: 'להתחיל, 5 דקות' }).tap();
  await expect(page).toHaveURL(/\/quick\/play$/);

  const bar = page.getByRole('group', { name: 'פעולות' });
  let steps = 0;
  let left = false;
  const done = page.getByRole('heading', { name: 'סיימתם את הסבב' });
  const answers = page.getByRole('radiogroup', { name: 'התשובות' }).getByRole('radio');
  const reveal = bar.getByRole('button', { name: 'להציג תשובה' });
  for (;;) {
    await expect(done.or(reveal).or(answers.first()).first()).toBeVisible();
    if (await done.isVisible()) break;
    expect(++steps).toBeLessThan(20);
    if (await reveal.isVisible()) {
      await reveal.tap();
      await bar.getByRole('button', { name: 'ידעתי', exact: true }).tap();
    } else {
      await answers.first().tap();
    }
    await shot(page, `play-${steps}`);
    await bar.getByRole('button', { name: /^(הבאה|לסיכום)$/ }).tap();
    if (!left) {
      left = true;
      await page.getByRole('link', { name: 'לעצור ולחזור אחר כך' }).tap();
      await page.getByRole('link', { name: /להמשיך את הסבב/ }).tap();
    }
  }
  await shot(page, 'summary');
});

test('the review card flips on a tap, and the last grade can be taken back', async ({ page }) => {
  await signedIn(page);
  await page.goto('/progress/review');
  await ready(page);
  const card = page.getByTestId('review-card');
  await expect(card).toBeVisible();
  await shot(page, 'review-front');
  await card.tap();
  await expect(page.getByRole('button', { name: 'ידעתי', exact: true })).toBeVisible();
  await shot(page, 'review-back');
  await page.getByRole('button', { name: 'ידעתי', exact: true }).tap();
  await expect(page.getByText('כרטיס 2 מתוך 2')).toBeAttached();
  await page.getByRole('button', { name: 'לבטל את הסימון האחרון' }).tap();
  await expect(page.getByText('כרטיס 1 מתוך 2')).toBeAttached();
});
