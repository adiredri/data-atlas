import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/* The profile and settings pages against a mocked backend, at the widths the design rules name, in both colour schemes. */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const USER_ID = '22222222-2222-4222-8222-222222222222';
const exp = () => Math.floor(Date.now() / 1000) + 3600;
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, role: 'authenticated', aud: 'authenticated', exp: exp() })}.sig`;

async function signedIn(page: Page, saved: { details?: Record<string, unknown>; private?: Record<string, unknown>; password?: Record<string, unknown> } = {}) {
  const user = { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'x@users.data-atlas.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key!, value!),
    ['atlas.auth', JSON.stringify({ access_token: jwt(), refresh_token: 'r', expires_in: 3600, expires_at: exp(), token_type: 'bearer', user })],
  );
  await page.route('**/auth/v1/user', (r) => r.fulfill({ json: user }));
  await page.route('**/auth/v1/logout*', (r) => r.fulfill({ status: 204, body: '' }));
  await page.route('**/rest/v1/profiles*', (r) => {
    if (r.request().method() === 'PATCH') return r.fulfill({ status: 204, body: '' });
    return r.fulfill({ json: { id: USER_ID, username: 'dana', display_name: 'דנה כהן', avatar: 'a05', avatar_path: null } });
  });
  await page.route('**/rest/v1/profile_details*', (r) => {
    if (r.request().method() === 'PATCH') {
      saved.details = r.request().postDataJSON();
      return r.fulfill({ status: 204, body: '' });
    }
    return r.fulfill({
      json: { user_id: USER_ID, bio: 'לומדת הנדסת נתונים', first_name: 'דנה', last_name: 'כהן', role_current: 'אנליסטית BI', role_target: 'Data Engineer', company: 'Acme', years_experience: 4, links: { github: 'https://github.com/dana' }, weekly_goal_minutes: 120, weekly_goal_lessons: 3, privacy: 'summary', study_day: null, study_time: null, timezone: 'Asia/Jerusalem' },
    });
  });
  await page.route('**/rest/v1/profile_private*', (r) => {
    if (r.request().method() === 'POST') {
      saved.private = r.request().postDataJSON();
      return r.fulfill({ status: 201, body: '' });
    }
    return r.fulfill({ json: { birth_year: 1992, city: 'תל אביב' } });
  });
  await page.route('**/functions/v1/change-password', async (r) => {
    saved.password = r.request().postDataJSON();
    return r.fulfill({ json: { ok: true } });
  });
  await page.route('**/rest/v1/progress_summary*', (r) => r.fulfill({ json: { user_id: USER_ID, lessons_completed: 12, problems_solved: 30, streak_current: 5, streak_best: 9, points_total: 840 } }));
  await page.route('**/rest/v1/notifications*', (r) => r.fulfill({ json: [] }));
  await page.route('**/rest/v1/rpc/**', (r) => r.fulfill({ json: { inserted: 0, duplicates: 0, rejected: [] } }));
  await page.route('**/realtime/**', (r) => r.abort());
}

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

for (const w of [360, 768, 1280, 2560]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`profile and settings fit at ${w}px ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.emulateMedia({ colorScheme: scheme });
      await signedIn(page);
      for (const path of ['/me', '/me/settings']) {
        await page.goto(path);
        await ready(page);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('heading', { name: /שם משתמש וסיסמה|תמונה ושם/ })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
        if (process.env.ATLAS_SHOTS) await page.screenshot({ path: `${process.env.ATLAS_SHOTS}/${path.replace(/\W+/g, '_')}-${w}-${scheme}.png`, fullPage: true });
      }
    });
  }
}

test('saving the profile writes names, private details and links', async ({ page }) => {
  const saved: { details?: Record<string, unknown>; private?: Record<string, unknown> } = {};
  await signedIn(page, saved);
  await page.goto('/me');
  await ready(page);
  await expect(page.getByLabel('שם פרטי')).toHaveValue('דנה');
  await expect(page.getByText('גיל 34')).toBeVisible();
  await page.getByLabel('שנת לידה').fill('1800');
  await page.getByRole('textbox', { name: 'LinkedIn' }).fill('http://linkedin.com/in/x');
  await page.getByRole('button', { name: 'שמירת הפרופיל' }).click();
  await expect(page.getByText('שנת לידה בין 1920')).toBeVisible();
  await expect(page.getByText('הקישור חייב להתחיל ב-https')).toBeVisible();
  await page.getByLabel('שנת לידה').fill('1990');
  await page.getByRole('textbox', { name: 'LinkedIn' }).fill('https://www.linkedin.com/in/dana');
  await page.getByLabel('עיר').fill('חיפה');
  await page.getByRole('button', { name: 'שמירת הפרופיל' }).click();
  await expect(page.getByText('הפרופיל נשמר', { exact: true })).toBeVisible();
  expect(saved.private).toMatchObject({ user_id: USER_ID, birth_year: 1990, city: 'חיפה' });
  expect(saved.details).toMatchObject({ first_name: 'דנה', years_experience: 4, links: { github: 'https://github.com/dana', linkedin: 'https://www.linkedin.com/in/dana' } });
});

test('changing the password checks the new one on the device, then calls the function', async ({ page }) => {
  const saved: { password?: Record<string, unknown> } = {};
  await signedIn(page, saved);
  await page.goto('/me/settings');
  await ready(page);
  await page.getByLabel('הסיסמה הנוכחית').fill('old password 1');
  await page.getByLabel('סיסמה חדשה', { exact: true }).fill('short');
  await page.getByLabel('סיסמה חדשה, שוב').fill('short');
  await page.getByRole('button', { name: 'החלפת סיסמה' }).click();
  await expect(page.getByText('סיסמה: לפחות 8 תווים.')).toBeVisible();
  expect(saved.password).toBeUndefined();
  await page.getByLabel('סיסמה חדשה', { exact: true }).fill('a much longer one 2');
  await page.getByLabel('סיסמה חדשה, שוב').fill('a much longer one 2');
  await page.getByRole('button', { name: 'החלפת סיסמה' }).click();
  await expect(page.getByText('הסיסמה הוחלפה. מכשירים אחרים נותקו.', { exact: true })).toBeVisible();
  expect(saved.password).toEqual({ current_password: 'old password 1', new_password: 'a much longer one 2' });
});
