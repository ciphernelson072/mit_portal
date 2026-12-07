const { test, expect } = require('@playwright/test');

const publicEntryPages = [
  '/home.html',
  '/portal-gateway.html',
  '/portal-login.html',
  '/public/index.html',
  '/public/about.html',
  '/public/admissions.html',
  '/public/contact.html',
  '/public/programmes.html',
];

test('public entry pages do not overflow a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });

  for (const path of publicEntryPages) {
    await page.goto(path);
    await expect.poll(() => page.evaluate(() => (
      document.documentElement.scrollWidth <= document.documentElement.clientWidth
    ))).toBe(true);
  }
});
