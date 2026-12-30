import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/* The profile and settings pages against a mocked backend, at the widths the design rules name, in both colour schemes. */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const USER_ID = '22222222-2222-4222-8222-222222222222';
const exp = () => Math.floor(Date.now() / 1000) + 3600;
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, role: 'authenticated', aud: 'authenticated', exp: exp() })}.sig`;

async function signedIn(page: Page, saved: { details?: Record<string, unknown>; private?: Record<string, unknown>; password?: Record<string, unknown>; login?: Record<string, unknown> } = {}) {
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
    return r.fulfill({ json: { birth_year: 1992, birth_date: '1992-03-10', city: 'תל אביב', country: 'IL' } });
  });
  await page.route('**/functions/v1/change-password', async (r) => {
    saved.password = r.request().postDataJSON();
    return r.fulfill({ json: { ok: true } });
  });
  // the server ends every session of a changed password, so the form signs in again
  await page.route('**/functions/v1/login', async (r) => {
    saved.login = r.request().postDataJSON();
    return r.fulfill({ json: { session: { access_token: jwt(), refresh_token: 'r2' } } });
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
      // /me is the profile overview, /me/settings the forms (on a phone one screen for each group, named in the address)
      for (const path of ['/me', w < 700 ? '/me/settings#identity' : '/me/settings']) {
        await page.goto(path);
        await ready(page);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('heading', { name: path === '/me' ? 'דנה כהן' : /חשבון וסיסמה|תמונה ושם/ }).first()).toBeVisible();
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
  await page.goto('/me/settings');
  await ready(page);
  await expect(page.getByLabel('שם פרטי')).toHaveValue('דנה');
  await expect(page.getByText('גיל 34')).toBeVisible();
  await page.getByLabel('תאריך לידה', { exact: true }).fill('1800-01-01');
  await page.getByRole('textbox', { name: 'LinkedIn' }).fill('http://linkedin.com/in/x');
  await page.getByRole('button', { name: 'שמירת הפרופיל' }).click();
  await expect(page.getByText('תאריך לידה בין 1920')).toBeVisible();
  await expect(page.getByText('הקישור חייב להתחיל ב-https')).toBeVisible();
  await page.getByLabel('תאריך לידה', { exact: true }).fill('1990-05-17');
  await page.getByLabel('מדינה').selectOption('US');
  await page.getByRole('textbox', { name: 'LinkedIn' }).fill('https://www.linkedin.com/in/dana');
  await page.getByLabel('עיר').fill('חיפה');
  await page.getByRole('button', { name: 'שמירת הפרופיל' }).click();
  await expect(page.getByText('הפרופיל נשמר', { exact: true })).toBeVisible();
  expect(saved.private).toMatchObject({ user_id: USER_ID, birth_year: 1990, birth_date: '1990-05-17', city: 'חיפה', country: 'US' });
  expect(saved.details).toMatchObject({ first_name: 'דנה', years_experience: 4, links: { github: 'https://github.com/dana', linkedin: 'https://www.linkedin.com/in/dana' } });
});

test('changing the password checks the new one on the device, then calls the function', async ({ page }) => {
  const saved: { password?: Record<string, unknown>; login?: Record<string, unknown> } = {};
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
  expect(saved.login).toEqual({ username: 'dana', password: 'a much longer one 2' });
});

test('the form is a list: every label sits at the start and every row is the same height', async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/me/settings');
  await ready(page);
  const rows = await page.evaluate(() => {
    const out: { label: number; control: number; h: number }[] = [];
    for (const name of ['שם פרטי', 'שם משפחה', 'תאריך לידה', 'מדינה', 'עיר']) {
      const label = [...document.querySelectorAll('label')].find((l) => l.textContent?.trim() === name)!;
      const control = document.getElementById(label.htmlFor)!;
      out.push({ label: Math.round(label.getBoundingClientRect().right), control: Math.round(control.getBoundingClientRect().left), h: Math.round(control.getBoundingClientRect().height) });
    }
    return out;
  });
  expect(new Set(rows.map((r) => r.h)).size, 'all controls share one height').toBe(1);
  expect(new Set(rows.slice(0, 2).map((r) => r.label)).size, 'labels share one edge').toBe(1);
  for (const r of rows) expect(r.label, 'label is on the right of its control').toBeGreaterThan(r.control);
});

test('changing the photo: pick a file, move and zoom it under the circle, save a 256px square', async ({ page }) => {
  const uploads: { size: number; webp: boolean }[] = [];
  await signedIn(page);
  await page.route('**/storage/v1/object/avatars/**', (r) => {
    uploads.push({ size: r.request().postDataBuffer()?.length ?? 0, webp: (r.request().postData() ?? '').includes('image/webp') });
    return r.fulfill({ json: { Key: 'avatars/x' } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/me');
  await ready(page);
  await page.getByRole('button', { name: 'העלאת תמונה' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('מאיפה לקחת את התמונה?')).toBeVisible();
  // a 600x300 PNG made in the page
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 300;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c33';
    g.fillRect(0, 0, 300, 300);
    g.fillStyle = '#36c';
    g.fillRect(300, 0, 300, 300);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await dialog.getByLabel('בחירת תמונה מהמכשיר').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const crop = dialog.getByTestId('avatar-crop');
  await expect(crop).toBeVisible();
  if (process.env.ATLAS_SHOTS) await page.screenshot({ path: `${process.env.ATLAS_SHOTS}/crop-1440.png` });
  const img = crop.locator('img');
  const before = await img.boundingBox();
  await dialog.getByLabel('הגדלה').click();
  await expect(dialog.getByRole('slider', { name: 'זום' })).toHaveValue('1.25');
  await dialog.getByLabel('הגדלה').click();
  await expect(dialog.getByRole('slider', { name: 'זום' })).toHaveValue('1.5');
  await expect.poll(async () => (await img.boundingBox())!.width).toBeGreaterThan(before!.width * 1.4);
  const zoomed = (await img.boundingBox())!;
  const box = (await crop.boundingBox())!;
  await page.mouse.move(box.x + 140, box.y + 140);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 140, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await img.boundingBox())!.x).toBeLessThan(zoomed.x - 40);
  await dialog.getByRole('button', { name: 'שמירת התמונה' }).click();
  await expect(page.getByText('התמונה עודכנה', { exact: true })).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect(uploads[0]!.webp).toBe(true);
  expect(uploads[0]!.size).toBeLessThan(512 * 1024);
});

test('on a phone the photo sheet offers the camera and crops inside a bottom sheet', async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/me');
  await ready(page);
  await page.getByRole('button', { name: 'העלאת תמונה' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'צילום תמונה עכשיו' })).toBeVisible();
  if (process.env.ATLAS_SHOTS) await page.screenshot({ path: `${process.env.ATLAS_SHOTS}/source-390.png` });
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 500;
    const g = c.getContext('2d')!;
    g.fillStyle = '#396';
    g.fillRect(0, 0, 300, 500);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await dialog.getByLabel('בחירת תמונה מהמכשיר').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(dialog.getByTestId('avatar-crop')).toBeVisible();
  const box = (await dialog.getByTestId('avatar-crop').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  if (process.env.ATLAS_SHOTS) await page.screenshot({ path: `${process.env.ATLAS_SHOTS}/crop-390.png` });
});
