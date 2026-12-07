const { test, expect } = require('@playwright/test');
const { postWithCsrf, routeApiWithCsrf } = require('./csrf');

async function loginAdmin(page) {
  const response = await postWithCsrf(page, '/api/auth/login', {
    data: { username: 'admin', password: 'admin123' },
    headers: { 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 200) + 1}` },
  });
  expect(response.ok()).toBeTruthy();
  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'ADMIN');
    localStorage.setItem('mitUsername', 'admin');
  });
  await page.goto('/admin-dashboard.html');
}

test('System Administrator can provision an isolated system account', async ({ page }) => {
  await loginAdmin(page);
  const users = [{ id: 1, username: 'admin', role: 'ADMIN', isActive: true }];
  let submittedUser;

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/admin/users' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(users) });
    } else if (url.pathname === '/api/admin/users' && request.method() === 'POST') {
      submittedUser = request.postDataJSON();
      users.push({ id: 2, ...submittedUser, isActive: true });
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(users[1]) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await page.getByRole('button', { name: 'Add User' }).click();
  await page.locator('#userForm [name="username"]').fill('new-admin');
  await page.locator('#userForm [name="password"]').fill('temporary-pass-123');
  await page.locator('#userForm [name="role"]').selectOption('ADMIN');
  await page.locator('#userForm [name="email"]').fill('new-admin@example.test');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.locator('#usersModule tbody')).toContainText('new-admin');
  expect(submittedUser).toMatchObject({
    username: 'new-admin',
    role: 'ADMIN',
    email: 'new-admin@example.test',
  });
});

test('managed student and teacher users cannot use generic account actions', async ({ page }) => {
  await loginAdmin(page);
  await routeApiWithCsrf(page, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/admin/users' && route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, username: 'admin', role: 'ADMIN', isActive: true },
          { id: 2, username: 'managed-student', role: 'STUDENT', isActive: true },
          { id: 3, username: 'managed-teacher', role: 'TEACHER', isActive: true },
        ]),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();

  for (const username of ['managed-student', 'managed-teacher']) {
    const row = page.locator('#usersModule tbody tr').filter({ hasText: username });
    await expect(row).toContainText('Managed lifecycle');
    await expect(row).toContainText('Use the managed workflow');
    await expect(row.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
  }
});

test('System Administrator is denied business workspaces and APIs', async ({ page }) => {
  await loginAdmin(page);

  for (const endpoint of [
    '/api/admin/students',
    '/api/admin/teachers',
    '/api/admin/grades/pending',
    '/api/admin/fees',
    '/api/admissions/applications',
    '/api/finance/payments/attempts/pending',
    '/api/student/requests/admin',
    '/api/admin/email/recipients',
    '/api/messages/received',
  ]) {
    expect((await page.request.get(endpoint)).status(), endpoint).toBe(403);
  }

  await page.goto('/operations.html');
  await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
  await page.goto('/messages.html');
  await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
});

test('public admissions form uses the full desktop width and fits mobile', async ({ page }) => {
  await page.route('**/api/public/admissions/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    const body = pathname.endsWith('/programs')
      ? [{ id: 7, code: 'BSC', name: 'Bachelor of Science in Computing' }]
      : pathname.endsWith('/document-requirements')
        ? []
        : { id: 2, name: '2027/2028 Academic Year' };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/admissions.html');
  await page.locator('#applicantName').fill('Layout Test Applicant');
  await page.locator('#email').fill('layout-test@example.test');
  await page.locator('#programId').selectOption('7');
  await page.locator('#academicYearId').selectOption('2');
  await expect(page.locator('#submitAdmissionButton')).toBeEnabled();
  const desktopLayout = await page.locator('.workspace').evaluate(element => ({
    workspaceWidth: element.getBoundingClientRect().width,
    formWidth: element.querySelector('#admissionForm').getBoundingClientRect().width,
  }));
  expect(desktopLayout.workspaceWidth).toBeGreaterThan(1000);
  expect(desktopLayout.formWidth).toBeGreaterThan(1000);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
