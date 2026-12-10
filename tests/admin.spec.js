// Admin page tests that don't need a Google sign-in. Plain-English descriptions are in tests/README.md.
const { test, expect } = require('@playwright/test');

test('the admin login page loads with its sign-in button', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const response = await page.goto('/admin/');
  expect(response.status()).toBe(200);
  await expect(page).toHaveTitle(/Church Admin \| Login/);
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  expect(errors).toEqual([]);
});

// Preview & Send has nothing to show without a draft, so it may go to New Announcement before
// the sign-in check sends it to the login page; either way the visitor ends up signing in.
const returnsTo = { 'new-announcement': 'new-announcement', contacts: 'contacts', 'preview-send': '(preview-send|new-announcement)' };
for (const [pageName, expected] of Object.entries(returnsTo)) {
  test(`/admin/${pageName} sends signed-out visitors to the login page`, async ({ page }) => {
    await page.goto(`/admin/${pageName}`);
    await expect(page).toHaveURL(new RegExp(`/admin/\\?redirect=${expected}$`), { timeout: 15_000 });
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  });
}

test('admin pages show nothing when put inside another website\'s frame', async ({ page }) => {
  // A blank page framing the admin stands in for an outside website doing the same.
  await page.setContent('<iframe src="http://127.0.0.1:8000/admin/" style="width:800px;height:600px"></iframe>');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('html')).toHaveCSS('display', 'none', { timeout: 15_000 });
});
