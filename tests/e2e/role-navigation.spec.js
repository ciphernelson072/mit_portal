const { test, expect } = require('@playwright/test');
const { postWithCsrf } = require('./csrf');

async function loginAs(page, { username, password, role, path }) {
  const response = await postWithCsrf(page, '/api/auth/login', {
    data: { username, password },
    headers: { 'x-forwarded-for': '198.51.100.91' },
  });
  expect(response.ok()).toBeTruthy();

  await page.addInitScript(({ roleName, userName }) => {
    localStorage.setItem('mitRole', roleName);
    localStorage.setItem('mitUsername', userName);
  }, { roleName: role, userName: username });
  await page.goto(path);
}

test('admin navigation collapses to a rail and expands as an overlay until pinned', async ({ page }) => {
  await loginAs(page, { username: 'admin', password: 'admin123', role: 'ADMIN', path: '/admin-dashboard.html' });

  const sidebar = page.locator('#roleSidebar');
  const main = page.locator('.main-content');
  const pin = page.locator('[data-sidebar-pin]');
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(page.locator('body')).not.toHaveClass(/role-nav-hover-ready/);
  await page.mouse.move(500, 300);
  await expect(page.locator('body')).toHaveClass(/role-nav-hover-ready/);
  await expect.poll(() => sidebar.evaluate(element => getComputedStyle(element).backgroundColor))
    .toBe('rgba(26, 26, 46, 0.84)');
  await expect.poll(() => sidebar.evaluate(element => getComputedStyle(element).backdropFilter))
    .toContain('blur(14px)');
  await sidebar.locator('.nav-item').first().hover();
  await expect(sidebar).toHaveCSS('width', '264px');
  await expect.poll(() => sidebar.evaluate(element => getComputedStyle(element).backgroundColor))
    .toBe('rgba(26, 26, 46, 0.9)');
  await expect(main).toHaveCSS('margin-left', '72px');
  await page.mouse.move(1000, 500);
  await expect(sidebar).toHaveCSS('width', '72px');

  await sidebar.locator('.nav-item').first().hover();
  await pin.click();
  await expect(page.locator('body')).toHaveClass(/role-nav-pinned/);
  await expect(main).toHaveCSS('margin-left', '264px');
  await pin.click();
  await page.mouse.move(1000, 500);
  await expect(page.locator('body')).not.toHaveClass(/role-nav-pinned/);
  await expect(main).toHaveCSS('margin-left', '72px');

  await sidebar.locator('.nav-item[data-module="students"]').click();
  await expect(sidebar).toHaveClass(/is-preview-dismissed/);
  await expect(sidebar).toHaveCSS('width', '72px');
});

test('teacher navigation opens and closes as an accessible mobile drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, { username: 'teacher1', password: 'teacher123', role: 'TEACHER', path: '/teacher-dashboard.html' });

  const toggle = page.locator('[data-sidebar-toggle]');
  const sidebar = page.locator('#roleSidebar');
  const backdrop = page.locator('[data-sidebar-backdrop]');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'false');
  await expect(backdrop).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
  await expect(toggle).toBeFocused();
  await expect(sidebar).not.toHaveClass(/is-preview-dismissed/);
  await toggle.click();
  await expect(sidebar.locator('.nav-item span:not(.icon)').first()).toBeVisible();
});

test('student dashboard receives the same navigation and labels the current page', async ({ page }) => {
  await loginAs(page, { username: 'student1', password: 'student123', role: 'STUDENT', path: '/dashboard.html' });

  await expect(page.locator('#roleSidebar')).toBeVisible();
  await expect(page.locator('#roleSidebar .nav-item')).toHaveCount(19);
  await expect(page.locator('#roleSidebar .nav-item[aria-current="page"]'))
    .toHaveAttribute('href', 'dashboard.html');
  await expect(page.locator('#roleSidebar .nav-item[aria-label="Account Security"]')).toHaveAttribute(
    'href',
    'account-security.html',
  );
});
