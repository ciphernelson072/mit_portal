const { test, expect } = require('@playwright/test');
const { postWithCsrf } = require('./csrf');

test('admin dashboard cards and modules fit their content', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const loginResponse = await postWithCsrf(page, '/api/auth/login', {
    data: { username: 'admin', password: 'admin123' },
  });
  expect(loginResponse.ok()).toBeTruthy();

  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'ADMIN');
    localStorage.setItem('mitUsername', 'admin');
  });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    let body = [];
    if (pathname === '/api/auth/authorities') {
      body = ['PERM_GRADE_APPROVAL'];
    } else if (pathname === '/api/admin/grades/pending') {
      body = [{
        id: 11,
        courseCode: 'BIO101',
        courseName: 'Biology',
        status: 'PENDING',
        deadline: '2026-03-10',
      }];
    } else if (pathname === '/api/admissions/applications') {
      body = [];
    } else if (pathname === '/api/finance/payments/attempts/pending') {
      body = [];
    } else if (pathname === '/api/attendance/disputes/admin') {
      body = [];
    } else if (pathname === '/api/admin/grade-appeals') {
      body = [];
    } else if (pathname === '/api/student/requests/admin') {
      body = [];
    } else if (pathname === '/api/hr/leave/pending') {
      body = [];
    } else if (pathname === '/api/finance/refunds') {
      body = [];
    } else if (pathname === '/api/admin/system/status') {
      body = {
        database: { status: 'online' },
        email: { status: 'configured' },
        backup: { status: 'online' },
        uploadBackup: { status: 'online' },
      };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
  await page.goto('/admin-dashboard.html');

  const dashboard = page.locator('#dashboardModule');
  const systemStatusRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/admin/system/status')) {
      systemStatusRequests.push(request);
    }
  });
  const refreshStatusButton = page.getByRole('button', { name: 'Refresh status' });
  await expect(page.locator('#databaseHealthStatus')).not.toHaveText('Checking...');
  await expect(page.locator('#systemStatusLastChecked')).toContainText('Last checked');
  await expect(page.locator('.status-detail')).toHaveCount(5);
  for (const detail of await page.locator('.status-detail').all()) {
    await expect(detail).not.toHaveText('Checking status…');
  }
  const initialStatusRequestCount = systemStatusRequests.length;
  await refreshStatusButton.click();
  await expect.poll(() => systemStatusRequests.length).toBe(initialStatusRequestCount + 1);
  await expect(refreshStatusButton).toBeEnabled();
  await expect(refreshStatusButton).toHaveText('Refresh status');
  await expect(page.locator('#systemStatusList')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#systemStatusLastChecked')).toContainText('Last checked');

  await expect(dashboard).toHaveCSS('flex', '0 0 auto');
  await expect(dashboard).toHaveCSS('overflow-y', 'visible');
  await expect(dashboard.locator('.dashboard-grid')).toHaveCSS('align-items', 'start');

  const queueTable = page.locator('#pendingActionsTable');
  await expect(queueTable.getByRole('columnheader', { name: 'Responsible team / owner' })).toBeVisible();
  await expect(queueTable.getByRole('columnheader', { name: 'Deadline' })).toBeVisible();
  const queueScroller = page.getByRole('region', { name: 'Operational action queue' });
  await expect(queueScroller).toHaveAttribute('tabindex', '0');
  const queueAction = page.locator('#pendingActionsList button').first();
  await expect(queueAction).toBeVisible();
  await expect(queueAction).toHaveText('Open review');

  await page.setViewportSize({ width: 768, height: 844 });
  const tabletColumns = await dashboard.locator('.stats-grid').evaluate(
    grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
  );
  expect(tabletColumns).toBe(2);
  const tabletCardColumns = await dashboard.locator('.dashboard-grid').evaluate(
    grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
  );
  expect(tabletCardColumns).toBe(2);

  await page.setViewportSize({ width: 390, height: 844 });
  const phoneColumns = await dashboard.locator('.stats-grid').evaluate(
    grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
  );
  expect(phoneColumns).toBe(1);
  const phoneCardColumns = await dashboard.locator('.dashboard-grid').evaluate(
    grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
  );
  expect(phoneCardColumns).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('#backupHealthStatusDetail')).toBeVisible();
  const mobileQueueLayout = await queueScroller.evaluate(region => ({
    clientWidth: region.clientWidth,
    scrollWidth: region.scrollWidth,
    overflowX: getComputedStyle(region).overflowX,
  }));
  expect(mobileQueueLayout.scrollWidth).toBeGreaterThan(mobileQueueLayout.clientWidth);
  expect(mobileQueueLayout.overflowX).toBe('auto');

  await page.setViewportSize({ width: 1280, height: 844 });
  await page.locator('.role-sidebar [data-module="grades"]').click();
  const gradeModule = page.locator('#gradesModule');
  await expect(gradeModule).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const gradeTableLayout = await gradeModule.evaluate(module => {
    const wrapper = module.querySelector('.table-scroll');
    return {
      moduleClientWidth: module.clientWidth,
      moduleScrollWidth: module.scrollWidth,
      wrapperClientWidth: wrapper.clientWidth,
      wrapperScrollWidth: wrapper.scrollWidth,
      wrapperOverflowX: getComputedStyle(wrapper).overflowX,
    };
  });
  expect(gradeTableLayout.moduleScrollWidth).toBeLessThanOrEqual(gradeTableLayout.moduleClientWidth);
  expect(gradeTableLayout.wrapperScrollWidth).toBeGreaterThan(gradeTableLayout.wrapperClientWidth);
  expect(gradeTableLayout.wrapperOverflowX).toBe('auto');
  const gradeTableScroller = gradeModule.locator('.table-scroll');
  await expect(gradeTableScroller).toHaveAttribute('role', 'region');
  await expect(gradeTableScroller).toHaveAttribute('aria-label', 'Grade records table');
  await expect(gradeTableScroller).toHaveAttribute('tabindex', '0');
  await gradeTableScroller.focus();
  await expect(gradeTableScroller).toBeFocused();

  await page.setViewportSize({ width: 1280, height: 844 });
  await page.locator('.role-sidebar [data-module="courses"]').click();
  const coursesModule = page.locator('#coursesModule');
  await expect(coursesModule).toBeVisible();
  const courseTableScroller = coursesModule.locator('.table-scroll');
  await expect(courseTableScroller).toHaveAttribute('role', 'region');
  await expect(courseTableScroller).toHaveAttribute('aria-label', 'Course units table');
  await expect(courseTableScroller).toHaveAttribute('tabindex', '0');

  for (const name of ['students', 'staff', 'requests', 'finance']) {
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.locator(`.role-sidebar [data-module="${name}"]`).click();
    const module = page.locator(`#${name}Module`);
    await expect(module).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const tableLayout = await module.evaluate(element => {
      const wrapper = element.querySelector('.table-scroll');
      return {
        moduleClientWidth: element.clientWidth,
        moduleScrollWidth: element.scrollWidth,
        wrapperClientWidth: wrapper.clientWidth,
        wrapperScrollWidth: wrapper.scrollWidth,
        wrapperOverflowX: getComputedStyle(wrapper).overflowX,
      };
    });
    expect(tableLayout.moduleScrollWidth).toBeLessThanOrEqual(tableLayout.moduleClientWidth);
    expect(tableLayout.wrapperScrollWidth).toBeGreaterThan(tableLayout.wrapperClientWidth);
    expect(tableLayout.wrapperOverflowX).toBe('auto');
    const tableScroller = module.locator('.table-scroll');
    await expect(tableScroller).toHaveAttribute('role', 'region');
    await expect(tableScroller).toHaveAttribute('aria-label', /\S/);
    await expect(tableScroller).toHaveAttribute('tabindex', '0');
  }
});
