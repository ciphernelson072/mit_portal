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
  const header = page.locator('.admin-header');
  const pin = page.locator('[data-sidebar-pin]');
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(page.locator('body')).not.toHaveClass(/role-nav-hover-ready/);
  await page.keyboard.press('Tab');
  await expect(pin).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sidebar.locator('.nav-item').first()).toBeFocused();
  await expect(sidebar).toHaveCSS('width', '264px');
  await page.locator('#themeBtn').focus();
  await expect(sidebar).toHaveCSS('width', '72px');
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

  await expect(sidebar.locator('.nav-item[data-module="students"]')).toBeHidden();
  await expect(sidebar.locator('.nav-item[href="operations.html"]')).toHaveCount(0);
  await sidebar.locator('.nav-item[data-module="dashboard"]').click();
  await expect(sidebar).toHaveClass(/is-preview-dismissed/);
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(header).toHaveCSS('position', 'sticky');
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(() => header.evaluate(element => element.getBoundingClientRect().top)).toBe(0);
});

test('admin header controls stay within the tablet viewport', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await loginAs(page, { username: 'admin', password: 'admin123', role: 'ADMIN', path: '/admin-dashboard.html' });

  const actions = page.locator('.admin-header .header-actions');
  await expect.poll(() => actions.evaluate(element => (
    element.getBoundingClientRect().right <= document.documentElement.clientWidth
  ))).toBe(true);
});

test('teacher navigation opens and closes as an accessible mobile drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, { username: 'teacher1', password: 'teacher123', role: 'TEACHER', path: '/teacher-dashboard.html' });

  const toggle = page.locator('[data-sidebar-toggle]');
  const header = page.locator('.admin-header');
  const sidebar = page.locator('#roleSidebar');
  const backdrop = page.locator('[data-sidebar-backdrop]');
  await expect(header).toHaveCSS('position', 'sticky');
  await expect.poll(() => page.locator('.stats-grid.teacher-summary').evaluate(element => (
    element.getBoundingClientRect().right <= document.documentElement.clientWidth
  ))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'false');
  await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().left)).toBe(0);
  await expect(backdrop).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
  await expect(toggle).toBeFocused();
  await expect(sidebar).not.toHaveClass(/is-preview-dismissed/);
  await toggle.click();
  await expect(sidebar.locator('.nav-item span:not(.icon)').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(() => header.evaluate(element => element.getBoundingClientRect().top)).toBe(0);
});

test('teacher section links reveal their content below the sticky header', async ({ page }) => {
  await loginAs(page, { username: 'teacher1', password: 'teacher123', role: 'TEACHER', path: '/teacher-dashboard.html' });
  const sidebar = page.locator('#roleSidebar');
  const links = sidebar.locator('.nav-item[href^="#"]');

  for (const link of await links.all()) {
    const targetId = (await link.getAttribute('href')).slice(1);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`#${targetId}$`));
    const target = page.locator(`#${targetId}`);
    await expect(target).toBeVisible();
    await expect.poll(async () => target.evaluate(element => (
      element.getBoundingClientRect().top
      >= document.querySelector('.admin-header').getBoundingClientRect().bottom - 1
    ))).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-sidebar-toggle]').click();
  await sidebar.locator('.nav-item[href="#teacher-leave"]').click();
  await expect(page.locator('#teacher-leave')).toBeVisible();
  await expect.poll(async () => page.locator('#teacher-leave').evaluate(element => (
    element.getBoundingClientRect().top
    >= document.querySelector('.admin-header').getBoundingClientRect().bottom - 1
  ))).toBe(true);
});

test('student dashboard receives the same navigation and labels the current page', async ({ page }) => {
  await loginAs(page, { username: 'student1', password: 'student123', role: 'STUDENT', path: '/dashboard.html' });

  const header = page.locator('body.student-dashboard > .header');
  const sidebar = page.locator('#roleSidebar');
  await expect(header).toHaveCSS('position', 'sticky');
  await expect(sidebar).toBeVisible();
  await expect(sidebar.locator('.nav-item')).toHaveCount(18);
  await expect(sidebar.locator('.nav-item[href="operations.html"]')).toHaveCount(0);
  await expect(sidebar.locator('.nav-item').first()).toHaveCSS('display', 'flex');
  await expect(sidebar.locator('.nav-item').first()).toHaveCSS('text-decoration-line', 'none');
  await expect(sidebar.locator('.nav-item').first()).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(sidebar.locator('.nav-item').nth(1)).toHaveCSS('color', 'rgba(255, 255, 255, 0.88)');
  await expect(sidebar.locator('.nav-item[aria-current="page"]'))
    .toHaveAttribute('href', 'dashboard.html');
  await expect(sidebar.locator('.nav-item[aria-label="Account Security"]')).toHaveAttribute(
    'href',
    'account-security.html',
  );
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(() => header.evaluate(element => element.getBoundingClientRect().top)).toBe(0);
});

test('student account menu opens from the avatar without opening the photo viewer', async ({ page }) => {
  await loginAs(page, { username: 'student1', password: 'student123', role: 'STUDENT', path: '/dashboard.html' });

  const accountButton = page.getByRole('button', { name: 'My account' });
  await expect(page.locator('#profileBtn img')).not.toHaveAttribute('data-photo-viewer');
  await accountButton.click();
  await expect(accountButton).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#profileMenu')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Profile' })).not.toBeVisible();
  await expect(page.getByRole('button', { name: /Logout/ })).toBeVisible();
});
