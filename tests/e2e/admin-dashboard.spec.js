const { test, expect } = require('@playwright/test');
const { postWithCsrf } = require('./csrf');

test('system administrator dashboard is limited to system modules and data', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const loginResponse = await postWithCsrf(page, '/api/auth/login', {
    data: { username: 'admin', password: 'admin123' },
  });
  expect(loginResponse.ok()).toBeTruthy();

  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'ADMIN');
    localStorage.setItem('mitUsername', 'admin');
  });

  const businessApiRequests = [];
  await page.route('**/api/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    let body = [];
    if (pathname === '/api/auth/authorities') {
      body = ['ADMIN'];
    } else if (pathname === '/api/auth/role-assignments') {
      body = [];
    } else if (pathname === '/api/v1/health') {
      body = { status: 'ok' };
    } else if (pathname === '/api/admin/users') {
      body = [{ id: 1, username: 'admin', role: 'ADMIN', isActive: true }];
    } else if (pathname === '/api/admin/system/status') {
      body = {
        database: { status: 'online' },
        email: { status: 'configured' },
        backup: { status: 'online' },
        uploadBackup: { status: 'online' },
      };
    } else if (pathname === '/api/admin/system/email-deliveries'
        || pathname === '/api/portal/admin/audit'
        || pathname === '/api/admin/role-assignments/requests') {
      body = [];
    } else {
      businessApiRequests.push(pathname);
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Forbidden' }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });

  await page.goto('/admin-dashboard.html');

  const visibleModules = page.locator('.sidebar-nav .nav-item[data-module]:visible');
  await expect(visibleModules).toHaveCount(4);
  const visibleModuleNames = [];
  for (const link of await visibleModules.all()) {
    visibleModuleNames.push(await link.getAttribute('data-module'));
  }
  expect(visibleModuleNames.sort()).toEqual(['dashboard', 'review-center', 'settings', 'users']);

  for (const name of ['students', 'staff', 'courses', 'grades', 'finance', 'requests', 'admissions', 'academic']) {
    await expect(page.locator(`.sidebar-nav .nav-item[data-module="${name}"]`)).toBeHidden();
  }
  await expect(page.locator('.sidebar-nav a[href="messages.html"]')).toBeHidden();
  await expect(page.locator('.sidebar-nav a[href="operations.html"]')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Operational Action Queue' })).toHaveCount(0);
  await expect(page.locator('#adminEmailCampaign')).toHaveCount(0);

  await expect(page.locator('#databaseHealthStatus')).not.toHaveText('Checking...');
  await expect(page.locator('#systemStatusLastChecked')).toContainText('Last checked');

  await page.locator('.sidebar-nav .nav-item[data-module="review-center"]').click();
  await expect(page.locator('#review-centerModule')).toBeVisible();
  await expect(page.locator('#reviewCenterStatus')).toContainText('No pending role-change requests.');

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await expect(page.locator('#usersModule')).toBeVisible();
  await page.locator('.sidebar-nav .nav-item[data-module="settings"]').click();
  await expect(page.locator('#settingsModule')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(businessApiRequests).toEqual([]);
});
