const { test, expect } = require('@playwright/test');
const { postWithCsrf } = require('./csrf');

test('student dashboard cards size to their content', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const loginResponse = await postWithCsrf(page, '/api/auth/login', {
    data: { username: 'student1', password: 'student123' },
  });
  expect(loginResponse.ok()).toBeTruthy();

  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'STUDENT');
    localStorage.setItem('mitUsername', 'student1');
  });
  await page.goto('/dashboard.html');

  const courses = page.locator('.dashboard-grid .card').filter({ hasText: 'Current Courses' });
  const grades = page.locator('.dashboard-grid .card').filter({ hasText: 'Recent Grades' });
  await expect(courses).toBeVisible();
  await expect(grades).toBeVisible();
  await expect(page.locator('.dashboard-grid')).toHaveCSS('align-items', 'start');
});
