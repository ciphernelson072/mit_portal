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
  await expect(page.locator('#modalBox h2')).toHaveText('Add System Administrator');
  await expect(page.locator('#userForm select[name="role"] option')).toHaveCount(1);
  await expect(page.locator('#modalBox')).toContainText('operational roles must be requested below');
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

test('operational role requests use their server-validated scopes and reason', async ({ page }) => {
  await loginAdmin(page);
  let grantRequest;

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/admin/users' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 8, username: 'lecturer-target', role: 'TEACHER', isActive: true }]),
      });
    } else if (url.pathname === '/api/admin/role-assignments/requests' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (url.pathname === '/api/admin/role-assignments/users/8' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (url.pathname === '/api/admin/role-assignments/requests/grant' && request.method() === 'POST') {
      grantRequest = request.postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 12, status: 'PENDING' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await page.locator('#usersModule tbody tr').filter({ hasText: 'lecturer-target' }).getByRole('button', { name: 'Manage roles' }).click();
  await page.locator('#roleAssignmentRole').selectOption('HOD');
  const departmentId = page.locator('#roleDepartmentScopeId');
  await expect(departmentId).toHaveAttribute('required', '');
  await page.locator('#roleAssignmentReason').fill('Appointed to lead the Computing department');
  await page.getByRole('button', { name: 'Submit role request' }).click();
  expect(await departmentId.evaluate(element => element.validity.valid)).toBe(false);
  expect(grantRequest).toBeUndefined();

  await departmentId.fill('5');
  await page.getByRole('button', { name: 'Submit role request' }).click();
  await expect(page.locator('#roleAssignmentStatus')).toContainText('A different System Administrator must approve');
  expect(grantRequest).toMatchObject({
    userId: 8,
    role: 'HOD',
    scopeType: 'DEPARTMENT',
    scopeId: 5,
    reason: 'Appointed to lead the Computing department',
  });
});

test('new operational accounts remain disabled pending email verification and independent role approval', async ({ page }) => {
  await loginAdmin(page);
  let provisionRequest;
  const pendingRequests = [];

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/admin/users' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (url.pathname === '/api/admin/role-assignments/requests' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pendingRequests) });
    } else if (url.pathname === '/api/admin/role-assignments/requests/provision' && request.method() === 'POST') {
      provisionRequest = request.postDataJSON();
      pendingRequests.push({
        id: 41,
        userId: 25,
        username: provisionRequest.username,
        email: provisionRequest.email,
        emailVerified: false,
        action: 'PROVISION',
        role: provisionRequest.role,
        scopeType: 'DEPARTMENT',
        scopeId: provisionRequest.departmentId,
        reason: provisionRequest.reason,
        status: 'PENDING',
        proposedBy: 'admin',
      });
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(pendingRequests[0]),
      });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await page.locator('#newOperationalUsername').fill('hod-computing');
  await page.locator('#newOperationalEmail').fill('hod-computing@example.test');
  await page.locator('#newOperationalRole').selectOption('HOD');
  await page.locator('#newOperationalDepartmentId').fill('5');
  await page.locator('#newOperationalReason').fill('Appointed to lead Computing');
  await page.getByRole('button', { name: 'Create account and request approval' }).click();

  await expect(page.locator('#roleAssignmentStatus')).toContainText('staff member must verify their email');
  await expect(page.locator('#pendingRoleChanges')).toContainText('Email verification required');
  const requestRow = page.locator('#pendingRoleChanges tr').filter({ hasText: 'hod-computing' });
  await expect(requestRow).toContainText('Awaiting another administrator');
  await expect(requestRow.getByRole('button')).toHaveCount(0);
  expect(provisionRequest).toEqual({
    username: 'hod-computing',
    email: 'hod-computing@example.test',
    role: 'HOD',
    departmentId: 5,
    reason: 'Appointed to lead Computing',
  });
});

test('operational account provisioning supports all five roles and their required scopes', async ({ page }) => {
  await loginAdmin(page);
  const provisionRequests = [];
  const pendingRequests = [];
  const roles = [
    { role: 'ACADEMIC_REGISTRAR', username: 'new-registrar', scope: 'GLOBAL', summary: 'This account uses GLOBAL scope.' },
    { role: 'BURSAR', username: 'new-bursar', scope: 'GLOBAL', summary: 'This account uses GLOBAL scope.' },
    { role: 'HOD', username: 'new-hod', departmentId: 5, scope: 'DEPARTMENT', summary: 'HOD accounts are restricted to one active department.' },
    { role: 'ADMISSIONS_OFFICER', username: 'new-admissions', scope: 'ADMISSIONS', summary: 'Admissions Officer accounts use the fixed ADMISSIONS scope.' },
    { role: 'EXAMINATION_OFFICER', username: 'new-examinations', scope: 'GLOBAL', summary: 'This account uses GLOBAL scope.' },
  ];

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/admin/users' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (url.pathname === '/api/admin/role-assignments/requests' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pendingRequests) });
    } else if (url.pathname === '/api/admin/role-assignments/requests/provision' && request.method() === 'POST') {
      const payload = request.postDataJSON();
      provisionRequests.push(payload);
      const role = roles.find(item => item.role === payload.role);
      const pendingRequest = {
        id: provisionRequests.length,
        userId: 25 + provisionRequests.length,
        username: payload.username,
        email: payload.email,
        emailVerified: false,
        action: 'PROVISION',
        role: payload.role,
        scopeType: role.scope,
        scopeId: role.departmentId || 0,
        reason: payload.reason,
        status: 'PENDING',
        proposedBy: 'admin',
      };
      pendingRequests.push(pendingRequest);
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(pendingRequest) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await expect(page.locator('#newOperationalRole optgroup[label="Institutional operational roles"] option')).toHaveCount(5);
  await expect(page.locator('#newOperationalRole option[value="SECURITY_ADMIN"], #newOperationalRole option[value="APPLICANT"], #newOperationalRole option[value="GUARDIAN"]')).toHaveCount(0);
  for (const [index, role] of roles.entries()) {
    await page.locator('#newOperationalRole').selectOption(role.role);
    const departmentField = page.locator('#newOperationalDepartmentField');
    const departmentId = page.locator('#newOperationalDepartmentId');
    if (role.role === 'HOD') {
      await expect(departmentField).toBeVisible();
      await expect(departmentId).toHaveAttribute('required', '');
      await departmentId.fill(String(role.departmentId));
    } else {
      await expect(departmentField).toBeHidden();
      await expect(departmentId).toBeDisabled();
      await expect(departmentId).not.toHaveAttribute('required', '');
    }
    await expect(page.locator('#newOperationalScopeSummary')).toHaveText(role.summary);
    await page.locator('#newOperationalUsername').fill(role.username);
    await page.locator('#newOperationalEmail').fill(`${role.username}@example.test`);
    await page.locator('#newOperationalReason').fill(`Appointment for ${role.role}`);
    await page.getByRole('button', { name: 'Create account and request approval' }).click();

    await expect(page.locator('#roleAssignmentStatus')).toContainText('Account created in disabled state');
    await expect(page.locator('#pendingRoleChanges')).toContainText(role.username);
    expect(provisionRequests[index]).toEqual({
      username: role.username,
      email: `${role.username}@example.test`,
      role: role.role,
      departmentId: role.departmentId || null,
      reason: `Appointment for ${role.role}`,
    });
  }
});

test('pending role requests expose independent approval and reasoned rejection', async ({ page }) => {
  await loginAdmin(page);
  const requests = [
    { id: 21, userId: 8, username: 'lecturer-target', action: 'GRANT', role: 'HOD', scopeType: 'DEPARTMENT', scopeId: 5, reason: 'Department appointment', status: 'PENDING', proposedBy: 'second-admin' },
    { id: 22, userId: 9, username: 'finance-target', action: 'GRANT', role: 'BURSAR', scopeType: 'GLOBAL', scopeId: 0, reason: 'Finance appointment', status: 'PENDING', proposedBy: 'second-admin' },
    { id: 23, userId: 10, username: 'own-request-target', action: 'GRANT', role: 'EXAMINATION_OFFICER', scopeType: 'GLOBAL', scopeId: 0, reason: 'Own request', status: 'PENDING', proposedBy: 'admin' },
  ];
  const reviewCalls = [];
  page.on('dialog', dialog => dialog.accept('Not approved after review'));

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const reviewMatch = url.pathname.match(/\/api\/admin\/role-assignments\/requests\/(\d+)\/(approve|reject)$/);
    if (url.pathname === '/api/admin/users' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (url.pathname === '/api/admin/role-assignments/requests' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(requests) });
    } else if (reviewMatch && request.method() === 'POST') {
      reviewCalls.push({
        id: Number(reviewMatch[1]),
        action: reviewMatch[2],
        body: request.postDataJSON(),
      });
      requests.splice(requests.findIndex(item => item.id === Number(reviewMatch[1])), 1);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: reviewMatch[2] === 'approve' ? 'APPROVED' : 'REJECTED' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await page.getByRole('button', { name: 'Approve #21' }).click();
  await expect(page.locator('#roleAssignmentStatus')).toContainText('approved and recorded');
  await page.getByRole('button', { name: 'Reject #22' }).click();
  await expect(page.locator('#roleAssignmentStatus')).toContainText('rejected and recorded');
  const ownRequestRow = page.locator('#pendingRoleChanges tr').filter({ hasText: 'Own request' });
  await expect(ownRequestRow).toContainText('Awaiting another administrator');
  await expect(ownRequestRow.getByRole('button')).toHaveCount(0);
  expect(reviewCalls).toEqual([
    { id: 21, action: 'approve', body: null },
    { id: 22, action: 'reject', body: { reason: 'Not approved after review' } },
  ]);
  await expect(page.locator('#pendingRoleChanges')).toContainText('Own request');
});

test('active operational role revocation is requested with a reason', async ({ page }) => {
  await loginAdmin(page);
  let revokeRequest;
  page.on('dialog', dialog => dialog.accept('Duties have changed'));

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/admin/users' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{
          id: 8,
          username: 'lecturer-target',
          userIdentifier: 'MIT-U-2026-000008',
          role: 'TEACHER',
          isActive: true,
        }]),
      });
    } else if (url.pathname === '/api/admin/role-assignments/requests' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (url.pathname === '/api/admin/role-assignments/users/8' && request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 30,
            assignmentIdentifier: 'FIN-HQ-2026-0030',
            role: 'BURSAR',
            label: 'Bursar / Finance Officer',
            scopeType: 'GLOBAL',
            scopeId: 0,
          },
          {
            id: 31,
            assignmentIdentifier: 'LEC-HQ-2026-0031',
            role: 'TEACHER',
            label: 'Lecturer',
            scopeType: 'GLOBAL',
            scopeId: 0,
          },
        ]),
      });
    } else if (url.pathname === '/api/admin/role-assignments/requests/revoke' && request.method() === 'POST') {
      revokeRequest = request.postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 32, status: 'PENDING' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await page.locator('#usersModule tbody tr').filter({ hasText: 'lecturer-target' }).getByRole('button', { name: 'Manage roles' }).click();
  await expect(page.locator('#roleAssignmentTargetTitle')).toContainText('MIT-U-2026-000008');
  const activeAssignments = page.locator('#activeRoleAssignments tbody');
  await expect(page.locator('#activeRoleAssignments thead')).toContainText('Role Assignment ID');
  await expect(activeAssignments).toContainText('FIN-HQ-2026-0030');
  await expect(activeAssignments).toContainText('LEC-HQ-2026-0031');
  await expect(activeAssignments).toContainText('Bursar / Finance Officer');
  await expect(activeAssignments).toContainText('Lecturer');
  await expect(activeAssignments.getByRole('button', { name: 'Request revocation' })).toHaveCount(1);
  await activeAssignments.getByRole('button', { name: 'Request revocation' }).click();
  await expect(page.locator('#roleAssignmentStatus')).toContainText('Revocation request submitted for independent review');
  expect(revokeRequest).toEqual({ assignmentId: 30, reason: 'Duties have changed' });
});

test('user-list 403 explains the required administrator session without weakening access', async ({ page }) => {
  await loginAdmin(page);
  await routeApiWithCsrf(page, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/admin/users' && route.request().method() === 'GET') {
      await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'Forbidden' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  await expect(page.locator('#userManagementStatus')).toContainText('sign in with a System Administrator account');
  await expect(page.locator('#userManagementStatus')).toContainText('verify the account role and session');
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
