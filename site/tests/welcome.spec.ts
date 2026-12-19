import { expect, test, type Page } from '@playwright/test';
import { ready, useLocalFonts } from './helpers';

/*
  The launch page and the routing gate, against a mocked backend. The gate is lifted for the other specs
  (playwright.config.ts sets atlas:open); here it is on, as it is for a real visitor.
*/
test.use({ storageState: { cookies: [], origins: [] } });

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const USER_ID = '11111111-1111-4111-8111-111111111111';
const token = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const session = () => ({ access_token: token(), refresh_token: 'r-token', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer' });

async function mockBackend(page: Page) {
  await page.route('**/functions/v1/login', (route) => route.fulfill({ json: { session: session() } }));
  await page.route('**/auth/v1/user', (route) =>
    route.fulfill({ json: { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'x@users.data-atlas.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } }),
  );
  await page.route('**/auth/v1/logout*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/rest/v1/profiles*', (route) => route.fulfill({ json: { id: USER_ID, username: 'dana', display_name: 'דנה', avatar: 'sprout' } }));
  await page.route('**/rest/v1/profile_details*', (route) => route.fulfill({ json: null }));
  await page.route('**/rest/v1/progress_summary*', (route) => route.fulfill({ json: null }));
  await page.route('**/rest/v1/notifications*', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/rpc/**', (route) => route.fulfill({ json: { inserted: 0, duplicates: 0, rejected: [] } }));
  await page.route('**/realtime/**', (route) => route.abort());
}

async function signIn(page: Page, remember: boolean) {
  await page.getByLabel('שם משתמש', { exact: true }).fill('dana');
  await page.getByLabel(/^סיסמה\*?$/).fill('correct horse 1');
  await expect(page.getByRole('radio', { name: /המכשיר שלי/ })).toBeChecked(); // remembered by default
  if (!remember) await page.getByRole('radio', { name: /מכשיר משותף/ }).click();
  await page.locator('#main-content').getByRole('button', { name: 'התחברות', exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await useLocalFonts(page);
});

test('a signed-out visitor is sent to the launch page and returns to the page they asked for', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/lesson/m05-l3');
  await expect(page).toHaveURL(/\/welcome\?next=%2Flesson%2Fm05-l3$/);
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The Atlas Data');
  await signIn(page, true);
  await expect(page).toHaveURL(/\/lesson\/m05-l3$/);
});

test('/login and /signup are the launch page with the matching tab open', async ({ page }) => {
  await page.goto('/signup?invite=ABCD-EFGH-JKMN');
  await ready(page);
  await expect(page.getByRole('radio', { name: 'הרשמה' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'יצירת חשבון' })).toBeVisible();
  await page.getByRole('radio', { name: 'התחברות' }).click();
  await expect(page.getByRole('button', { name: 'יצירת חשבון' })).toHaveCount(0);
});

test('signup is open: without an invitation link the form is there', async ({ page }) => {
  await page.goto('/signup');
  await ready(page);
  await expect(page.getByRole('button', { name: 'יצירת חשבון' })).toBeVisible();
  await expect(page.getByText('ההרשמה בהזמנה בלבד')).toHaveCount(0);
});

test('remember me keeps the session in localStorage', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/welcome');
  await ready(page);
  await signIn(page, true);
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('atlas.auth') !== null)).toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem('atlas.auth'))).toBeNull();
});

test('without remember me the session lives only in sessionStorage', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/welcome');
  await ready(page);
  await signIn(page, false);
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('atlas.auth') !== null)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('atlas.auth'))).toBeNull();
});
