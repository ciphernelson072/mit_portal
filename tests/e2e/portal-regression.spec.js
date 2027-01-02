const { test, expect } = require('@playwright/test');
const { postWithCsrf, routeApiWithCsrf } = require('./csrf');
const fs = require('node:fs');
const path = require('node:path');

let authTestClient = 1;
const operationsHtml = fs.readFileSync(
  path.resolve(__dirname, '../../src/main/resources/static/operations.html'),
  'utf8',
);

function nextForwardedIp() {
  return `198.51.100.${((authTestClient++ - 1) % 254) + 1}`;
}

async function login(page, username, password, adminLogin = false) {
  const role = adminLogin ? (username === 'admin' ? 'ADMIN' : 'TEACHER') : (username === 'admin' ? 'ADMIN' : username === 'teacher1' ? 'TEACHER' : 'STUDENT');
  const forwardedIp = nextForwardedIp();
  const loginResponse = await postWithCsrf(page, '/api/auth/login', {
    data: { username, password },
    headers: { 'x-forwarded-for': forwardedIp },
  });
  expect(loginResponse.ok()).toBeTruthy();
  expect(await loginResponse.json()).toMatchObject({ username, role });

  await page.goto(adminLogin ? '/admin-login.html' : '/index.html');
  await page.evaluate(({ sessionRole, sessionUser }) => {
    localStorage.setItem('mitRole', sessionRole);
    localStorage.setItem('mitUsername', sessionUser);
  }, { sessionRole: role, sessionUser: username });

  const targetPage = role === 'ADMIN'
    ? '/admin-dashboard.html'
    : role === 'TEACHER'
      ? '/teacher-dashboard.html'
      : '/dashboard.html';
  await page.goto(targetPage);
  await expect(page).toHaveURL(new RegExp(
    role === 'ADMIN'
      ? 'admin-dashboard\\.html'
      : role === 'TEACHER'
        ? 'teacher-dashboard\\.html'
        : 'dashboard\\.html',
  ));
}

async function serveOperationsWorkspace(page) {
  await page.route('**/operations.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: operationsHtml,
  }));
}

async function openOperationsWorkspaceForUiTest(page, role) {
  await page.evaluate(roleName => localStorage.setItem('mitRole', roleName), role);
  await serveOperationsWorkspace(page);
  await page.goto('/operations.html');
}

async function expectNoHorizontalOverflow(page) {
  await expect.poll(() => page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }))).toEqual({ width: 390, viewport: 390 });
}

test('Prometheus metrics are available only after authentication', async ({ page }) => {
  const anonymousResponse = await page.request.get('/actuator/prometheus');
  expect(anonymousResponse.status()).toBe(401);

  await login(page, 'admin', 'admin123', true);
  const authenticatedResponse = await page.request.get('/actuator/prometheus');
  expect(authenticatedResponse.status()).toBe(200);
  expect(await authenticatedResponse.text()).toContain('jvm_memory_used_bytes');
});

test('admin login routes first-time password changes before opening the dashboard', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      role: 'ADMIN',
      username: 'ciphernelson072',
      passwordChangeRequired: true,
    }),
  }));

  await page.goto('/admin-login.html');
  await page.evaluate(() => {
    localStorage.setItem('mitRole', 'STUDENT');
    localStorage.setItem('mitUsername', 'old-student-session');
  });
  await page.locator('#username').fill('ciphernelson072');
  await page.locator('#password').fill('temporary-password');
  await page.locator('.btn-login').click();

  await expect(page).toHaveURL(/force-password-change\.html/);
  await expect(page.locator('#passwordChangeForm')).toBeVisible();
  await expect.poll(() => page.evaluate(() => ({
    role: localStorage.getItem('mitRole'),
    username: localStorage.getItem('mitUsername'),
    passwordChangeRequired: localStorage.getItem('mitPasswordChangeRequired'),
  }))).toEqual({
    role: 'ADMIN',
    username: 'ciphernelson072',
    passwordChangeRequired: 'true',
  });
});

test('Security Administrator login opens the recovery portal', async ({ page }) => {
  await page.route('**/api/auth/csrf', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ token: 'test-csrf-token' }),
  }));
  await page.route('**/api/auth/login', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      role: 'SECURITY_ADMIN',
      username: 'sec-a',
      passwordChangeRequired: false,
    }),
  }));
  await page.route('**/security-admin-recovery.html', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<main><h1>Security admin recovery</h1></main>',
  }));
  await page.route('**/api/auth/logout', route => route.fulfill({ status: 200 }));

  await page.goto('/admin-login.html');
  await page.locator('#username').fill('sec-a');
  await page.locator('#password').fill('test-password');
  await page.locator('.btn-login').click();

  await expect(page).toHaveURL(/security-admin-recovery\.html$/);
  await expect(page.getByRole('heading', { name: 'Security admin recovery' })).toBeVisible();
});

test('stale staff role hint does not redirect away from the admin login form', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'ADMIN');
    localStorage.setItem('mitUsername', 'old-admin-session');
  });

  await page.goto('/admin-login.html');

  await expect(page).toHaveURL(/admin-login\.html/);
  await expect(page.locator('#username')).toBeVisible();
  await expect(page.locator('#password')).toBeVisible();
});

test('stale student role hint does not redirect away from the student login form', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mitRole', 'STUDENT');
    localStorage.setItem('mitUsername', 'old-student-session');
  });

  await page.goto('/index.html');

  await expect(page).toHaveURL(/index\.html/);
  await expect(page.locator('#studentLoginForm')).toBeVisible();
  await expect(page.locator('#username')).toBeVisible();
});

test('admin password change returns to the staff login form', async ({ page }) => {
  await page.route('**/api/auth/change-password', route => route.fulfill({ status: 200 }));
  await page.route('**/api/auth/logout', route => route.fulfill({ status: 200 }));
  await page.goto('/admin-login.html');
  await page.evaluate(() => {
    localStorage.setItem('mitRole', 'ADMIN');
    localStorage.setItem('mitUsername', 'ciphernelson072');
    localStorage.setItem('mitPasswordChangeRequired', 'true');
  });
  await page.goto('/force-password-change.html');

  await page.locator('#currentPassword').fill('temporary-password');
  await page.locator('#newPassword').fill('New-strong-password-2026!');
  await page.locator('#confirmPassword').fill('New-strong-password-2026!');
  await page.locator('#passwordChangeSubmit').click();

  await expect(page).toHaveURL(/admin-login\.html/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mitRole'))).toBeNull();
});

test.describe('responsive portal surfaces', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('System Administrator dashboard fits mobile and file management is denied', async ({ page }) => {
    await login(page, 'admin', 'admin123', true);
    await page.goto('/admin-dashboard.html');
    await expectNoHorizontalOverflow(page);
    await page.goto('/file-management.html');
    await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
    await expectNoHorizontalOverflow(page);
  });

  test('teacher dashboard fits mobile viewport', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.goto('/teacher-dashboard.html');
    await expectNoHorizontalOverflow(page);
  });

  test('unauthorized HTML navigation shows a useful page', async ({ page }) => {
    const response = await page.goto('/teacher-dashboard.html');
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(/unauthorized\.html\?reason=login/);
    await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
  });

  test('student is denied the operational workspace', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await page.goto('/operations.html');
    await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
    await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
  });

  test('student checkout shows configured channels and submits for verification', async ({ page }) => {
    await login(page, 'student1', 'student123');
    let submittedAttempt;
    await routeApiWithCsrf(page, async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname === '/api/fees') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
          { id: 42, description: 'Semester tuition', amount: 50000, paid: false, dueDate: '2026-10-30' },
        ]) });
      } else if (url.pathname === '/api/finance/payments/destinations') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
          { channel: 'BANK_TRANSFER', label: 'Bank transfer', available: true, destination: 'MIT Collections | 0000000000 | Test Branch', instructions: 'Use your student number and fee ID.' },
          { channel: 'PAYPAL', label: 'PayPal', available: false, destination: 'PayPal account not configured', instructions: 'Keep the PayPal transaction ID.' },
          { channel: 'MASTERCARD', label: 'Mastercard', available: false, destination: 'Hosted card gateway not configured', instructions: 'Never enter card details in this portal.' },
          { channel: 'AIRTEL_MONEY', label: 'Airtel Money', available: false, destination: 'Merchant details not configured', instructions: 'Keep the mobile-money transaction ID.' },
          { channel: 'MTN_MOMO', label: 'MTN MoMo', available: false, destination: 'Merchant details not configured', instructions: 'Keep the mobile-money transaction ID.' },
        ]) });
      } else if (url.pathname === '/api/finance/payments/attempts/mine') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(submittedAttempt ? [submittedAttempt] : []) });
      } else if (url.pathname === '/api/finance/payments/attempts' && request.method() === 'POST') {
        submittedAttempt = { id: 1, feeId: 42, amount: 50000, paymentChannel: 'BANK_TRANSFER', providerReference: JSON.parse(request.postData()).providerReference, status: 'PENDING' };
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(submittedAttempt) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      }
    });

    await page.goto('/finance.html');
    await page.getByRole('button', { name: /Pending Payments/ }).click();
    await page.getByRole('button', { name: 'Choose payment method' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#paymentChannels')).toContainText('MIT Collections');
    await expect(page.locator('input[value="MASTERCARD"]')).toBeDisabled();
    await expect(page.locator('input[name="cardNumber"]')).toHaveCount(0);

    await page.locator('input[value="BANK_TRANSFER"]').check();
    await expect(page.locator('#selectedPaymentInstructions')).toContainText('student number and fee ID');
    await page.locator('#providerReference').fill('bank-transfer-reference-42');
    await page.getByRole('button', { name: 'Submit for verification' }).click();
    await expect.poll(() => submittedAttempt?.paymentChannel).toBe('BANK_TRANSFER');
    await expect(page.locator('#paymentAttemptsList')).toContainText('PENDING');
    await expect(page.locator('#paymentAttemptsList')).toContainText('bank-transfer-reference-42');
  });

  test('System Administrator cannot access queued payment review', async ({ page }) => {
    await login(page, 'admin', 'admin123', true);
    for (const endpoint of [
      '/api/finance/payments/attempts/pending',
      '/api/finance/payments/attempts/reconciliation',
    ]) {
      expect((await page.request.get(endpoint)).status(), endpoint).toBe(403);
    }
    const confirmation = await postWithCsrf(page, '/api/finance/payments/attempts/81/confirm', { data: {} });
    expect(confirmation.status()).toBe(403);
    const rejection = await postWithCsrf(page, '/api/finance/payments/attempts/82/reject', {
      data: { reason: 'Unmatched payment reference' },
    });
    expect(rejection.status()).toBe(403);
    await expect(page.locator('.sidebar-nav .nav-item[data-module="finance"]')).toBeHidden();
  });

  test('student notifications page renders real notification data', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/notifications') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 1, title: 'Registration Deadline', message: 'Submit your registration form by Friday.', createdAt: '2026-10-02T08:00:00Z', read: false },
            { id: 2, title: 'Grade Published', message: 'Your CS101 grade is now available.', createdAt: '2026-09-30T10:00:00Z', read: true },
          ]),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/notifications.html');
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.locator('#notificationsList .notification-item')).toHaveCount(2);
    await expect(page.locator('#notificationsList')).toContainText('Registration Deadline');
    await expect(page.locator('#notificationsList')).toContainText('Grade Published');
  });

  test('student messages page renders real inbox and sent data', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/messages/received') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 10, senderUsername: 'teacher1', subject: 'Assessment reminder', content: 'Please review your lab submission.', sentAt: '2026-10-01T09:00:00Z', read: false },
          ]),
        });
        return;
      }
      if (url.pathname === '/api/messages/sent') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 12, senderUsername: 'student1', receiverUsername: 'admin', subject: 'Fee clarification', content: 'I need help with the outstanding balance.', sentAt: '2026-09-29T15:00:00Z' },
          ]),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/messages.html');
    await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible();
    await expect(page.locator('#inboxList .message-item')).toHaveCount(1);
    await expect(page.locator('#sentList .message-item')).toHaveCount(1);
    await expect(page.locator('#inboxList')).toContainText('Assessment reminder');
    await expect(page.locator('#sentList')).toContainText('Fee clarification');
  });

  test('student can send a message to another active portal account', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await page.goto('/messages.html');
    await page.getByRole('button', { name: 'Compose' }).click();

    const subject = `E2E message ${Date.now()}`;
    const composeForm = page.locator('#composeForm');
    await page.getByLabel('Recipient Username').fill('teacher1');
    await composeForm.getByLabel('Subject').fill(subject);
    await composeForm.getByLabel('Message').fill('Message delivery regression check.');

    const sendResponse = page.waitForResponse(response =>
      response.url().endsWith('/api/messages') &&
      response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Send message' }).click();

    expect((await sendResponse).status()).toBe(201);
    await expect(page.locator('#sentList')).toContainText(subject);
    await expect(page.locator('#composeCard')).toBeHidden();
  });

  test('teacher can use messages and return to the teacher dashboard', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.route('**/api/messages/**', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '[]',
    }));
    await page.goto('/messages.html');
    await expect(page.locator('.header-actions a')).toHaveAttribute('href', 'teacher-dashboard.html');
    await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible();
  });

  test('System Administrator cannot access messages or campaign data', async ({ page }) => {
    await login(page, 'admin', 'admin123', true);
    expect((await page.request.get('/api/messages/received')).status()).toBe(403);
    expect((await page.request.get('/api/admin/email/recipients')).status()).toBe(403);
    await page.goto('/messages.html');
    await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
  });

  test('student assignment submission uses an accessible validated form', async ({ page }) => {
    await login(page, 'student1', 'student123');
    let submittedBody;
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/portal/student/assignments/42/submissions') {
        submittedBody = route.request().postDataJSON();
        await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
        return;
      }
      const body = url.pathname === '/api/portal/student/assignments'
        ? [{ id: 42, title: 'Database normalization', description: 'Explain the process.', dueAt: '2027-01-01T12:00:00' }]
        : url.pathname === '/api/student/profile' ? { id: 7, cgpa: 3.5 } : [];
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await page.goto('/academics.html#assignments');
    const submit = page.getByRole('button', { name: 'Submit', exact: true });
    await expect(submit).toBeVisible();
    await submit.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel('Your submission (up to 2,000 characters)').fill('Normalization organizes data to reduce duplication.');
    const successAlert = page.waitForEvent('dialog').then(async dialog => {
      expect(dialog.message()).toBe('Assignment submitted successfully.');
      await dialog.accept();
    });
    await Promise.all([
      page.getByRole('button', { name: 'Submit', exact: true }).last().click(),
      successAlert,
    ]);
    await expect.poll(() => submittedBody).toEqual({ content: 'Normalization organizes data to reduce duplication.' });
  });

  test('academics displays course metadata and approved-credit calculations', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      let body = [];
      if (url.pathname === '/api/student/grades') {
        body = [
          { id: 1, courseCode: 'CS401', courseName: 'Database Systems', credits: 3, grade: 'A', totalMark: 84, gpaScore: 4, semester: 'Semester 4', status: 'APPROVED', assessmentComponents: [
            { componentType: 'COURSEWORK', displayName: 'Coursework', score: 36, maxScore: 40 },
            { componentType: 'FINAL_PAPER', displayName: 'Final paper', score: 48, maxScore: 60 },
          ] },
          { id: 2, courseCode: 'CS402', courseName: 'Data Mining', credits: 2, grade: 'B', gpaScore: 3, semester: 'Semester 4', status: 'APPROVED' },
        ];
      } else if (url.pathname === '/api/reports/academic/7/status') {
        body = {
          approved: true,
          published: true,
          publishedBy: 'Academic Office',
          publishedAt: '2026-10-01',
          semesterGpa: 3.60,
          latestSemester: 'Semester 4',
          creditsEarned: 5,
          academicStandingStatus: 'NORMAL_PROGRESS',
        };
      } else if (url.pathname === '/api/student/profile') {
        body = { id: 7, cgpa: 3.5 };
      } else if (url.pathname === '/api/academic-records/7/transcript') {
        body = { studentName: 'Test Student', cgpa: 3.5, courseCount: 0, grades: [] };
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await page.goto('/academics.html#grades');
    const row = page.locator('.grades-table tbody tr').first();
    await expect(row.locator('td')).toHaveText([
      'CS401', 'Database Systems', 'Coursework: 36/40', 'Final paper: 48/60',
      '—', '84.00', 'A', '4.00', 'APPROVED', 'Request review',
    ]);
    await expect(page.locator('.gpa-card .gpa-value').nth(1)).toHaveText('3.60');
    await expect(page.locator('.gpa-card .gpa-value').nth(2)).toHaveText('5');
  });

  test('student documents page renders real uploaded files and upload form', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/student/documents') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 7, name: 'Admission Letter.pdf', uploadedAt: '2026-09-15T12:00:00Z', status: 'APPROVED' },
            { id: 8, name: 'ID Copy.png', uploadedAt: '2026-09-28T17:30:00Z', status: 'PENDING' },
          ]),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/documents.html');
    await expect(page.getByRole('heading', { name: 'Documents', exact: true })).toBeVisible();
    await expect(page.locator('#documentsList .document-item')).toHaveCount(2);
    await expect(page.locator('#documentsList')).toContainText('Admission Letter.pdf');
    await expect(page.locator('#documentsList')).toContainText('ID Copy.png');
    await expect(page.locator('#uploadForm')).toBeVisible();
  });

  test('student scholarships page renders real scholarship offers', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/portal/scholarships') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 9, name: 'Merit Award', description: 'For academic excellence', amount: 2500000, open: true },
            { id: 10, name: 'Need Based Fund', description: 'For demonstrated need', amount: 1800000, open: true },
          ]),
        });
        return;
      }
      if (url.pathname === '/api/portal/student/scholarship-applications') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 1, scholarshipId: 9, status: 'PENDING' },
          ]),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/scholarships.html');
    await expect(page.getByRole('heading', { name: 'Scholarships', exact: true })).toBeVisible();
    await expect(page.locator('#scholarshipList .scholarship-card')).toHaveCount(2);
    await expect(page.locator('#scholarshipList')).toContainText('Merit Award');
    await expect(page.locator('#scholarshipList')).toContainText('Need Based Fund');
    await expect(page.locator('#scholarshipList')).toContainText('Apply');
  });

  test('student support tickets page renders real help desk requests', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/student/requests') {
        if (route.request().method() === 'GET') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([
              { id: 33, type: 'SUPPORT_TICKET', subject: 'Missing lecture recording', details: 'I need the April 18 recording.', status: 'OPEN', createdAt: '2026-09-30T08:00:00Z' },
              { id: 34, type: 'FINANCE', subject: 'Fee mismatch', details: 'My balance is incorrect.', status: 'IN_PROGRESS', createdAt: '2026-10-01T10:00:00Z' },
            ]),
          });
          return;
        }
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({ id: 35, type: 'HOSTEL', subject: 'Room change request', details: 'Need a quieter room.', status: 'OPEN', createdAt: '2026-10-02T09:00:00Z' }),
          });
          return;
        }
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/support-tickets.html');
    await expect(page.getByRole('heading', { name: 'Support Tickets', exact: true })).toBeVisible();
    await expect(page.locator('#ticketsList .ticket-item')).toHaveCount(2);
    await expect(page.locator('#ticketsList')).toContainText('Missing lecture recording');
    await expect(page.locator('#ticketsList')).toContainText('Fee mismatch');
    await expect(page.locator('#ticketForm')).toBeVisible();
  });

  test('student accommodation and transport page renders real campus service data', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/campus/student/hostel') {
        if (route.request().method() === 'GET') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([
              { id: 11, studentId: 7, details: 'Need single room due to medical reasons', status: 'OPEN', createdAt: '2026-09-15T10:00:00Z' },
              { id: 12, studentId: 7, details: 'Request for quiet block', status: 'APPROVED', createdAt: '2026-09-28T10:00:00Z' },
            ]),
          });
          return;
        }
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({ id: 13, studentId: 7, details: 'Need safer access near the library', status: 'OPEN', createdAt: '2026-10-02T09:00:00Z' }),
          });
          return;
        }
      }
      if (url.pathname === '/api/campus/student/transport-pass') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ id: 6, studentId: 7, status: 'ACTIVE', validUntil: '2026-12-31' }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/hostel.html');
    await expect(page.getByRole('heading', { name: 'Accommodation & Transport', exact: true })).toBeVisible();
    await expect(page.locator('#hostelList .hostel-item')).toHaveCount(2);
    await expect(page.locator('#hostelList')).toContainText('Need single room due to medical reasons');
    await expect(page.locator('#transportPass')).toContainText('ACTIVE');
    await expect(page.locator('#hostelForm')).toBeVisible();
  });

  test('student announcements page renders live portal announcements', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/announcements') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 7, title: 'Orientation week starts Monday', content: 'All new students should collect their IDs at the registrar desk.', createdAt: '2026-10-02T08:00:00Z', authorName: 'admin' },
            { id: 8, title: 'Library access update', content: 'The library opens earlier this week for exam revision.', createdAt: '2026-10-01T15:00:00Z', authorName: 'admin' },
          ]),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/announcements.html');
    await expect(page.getByRole('heading', { name: 'Announcements', exact: true })).toBeVisible();
    await expect(page.locator('#announcementList .announcement-item')).toHaveCount(2);
    await expect(page.locator('#announcementList')).toContainText('Orientation week starts Monday');
    await expect(page.locator('#announcementList')).toContainText('Library access update');
  });

  test('student library page renders catalog and active loans', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/library/catalog') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 1, isbn: '978-1-2345-6789-0', title: 'Data Structures Essentials', author: 'N. Mutesa', totalCopies: 4, availableCopies: 2, active: true },
            { id: 2, isbn: '978-1-2345-6789-1', title: 'Algorithms in Practice', author: 'K. Otim', totalCopies: 3, availableCopies: 1, active: true },
          ]),
        });
        return;
      }
      if (url.pathname === '/api/library/loans/mine') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 10, libraryItemId: 1, studentId: 7, borrowedAt: '2026-09-25T08:00:00Z', dueDate: '2026-10-13', status: 'BORROWED' },
          ]),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/library.html');
    await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible();
    await expect(page.locator('#catalogList .catalog-item')).toHaveCount(2);
    await expect(page.locator('#catalogList')).toContainText('Data Structures Essentials');
    await expect(page.locator('#loanList')).toContainText('Data Structures Essentials');
    await expect(page.locator('#catalogList')).toContainText('available');
  });

  test('student research page renders projects and thesis submission form', async ({ page }) => {
    await login(page, 'student1', 'student123');
    let proposalBody;
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/research/projects/mine') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 11, title: 'AI for campus safety', abstractText: 'Using predictive analytics for better campus security.', supervisorUserId: 22, status: 'APPROVED', createdAt: '2026-09-16T09:00:00Z' },
            { id: 12, title: 'Digital library indexing', abstractText: 'Improving search and metadata quality for institutional research access.', supervisorUserId: 23, status: 'PROPOSED', createdAt: '2026-09-28T09:00:00Z' },
          ]),
        });
        return;
      }
      if (url.pathname === '/api/research/supervisors') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([{ userId: 22, fullName: 'Ruth Nakato', department: 'Computer Science' }]),
        });
        return;
      }
      if (url.pathname === '/api/research/theses/mine') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([{ id: 20, researchProjectId: 11, notes: 'Submitted for review', status: 'SUBMITTED', submittedAt: '2026-10-02T10:00:00Z' }]),
        });
        return;
      }
      if (url.pathname === '/api/research/projects') {
        proposalBody = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 13, title: 'Smart attendance forecasting', abstractText: 'Predict risk patterns in attendance trends.', supervisorUserId: 24, status: 'PROPOSED', createdAt: '2026-10-02T09:00:00Z' }),
        });
        return;
      }
      if (url.pathname === '/api/research/theses') {
        expect(route.request().headers()['content-type']).toContain('multipart/form-data');
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 20, researchProjectId: 11, notes: 'Submitted for review', status: 'SUBMITTED', submittedAt: '2026-10-02T10:00:00Z' }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/research.html');
    await expect(page.getByRole('heading', { name: 'Research', exact: true })).toBeVisible();
    await expect(page.locator('#projectList .project-item')).toHaveCount(2);
    await expect(page.locator('#projectList')).toContainText('AI for campus safety');
    await expect(page.locator('#projectForm')).toBeVisible();
    await expect(page.locator('#thesisForm')).toBeVisible();
    await expect(page.locator('#supervisorUserSelect option')).toContainText(['Ruth Nakato · Computer Science']);
    await expect(page.locator('#thesisProjectSelect option')).toHaveCount(1);
    await expect(page.locator('#thesisList')).toContainText('Submitted for review');
    await page.locator('#projectForm input[name="title"]').fill('Digital access and retrieval');
    await page.locator('#projectForm select[name="supervisorUserId"]').selectOption('22');
    await page.getByRole('button', { name: 'Save proposal' }).click();
    await expect.poll(() => proposalBody).toMatchObject({ title: 'Digital access and retrieval', supervisorUserId: 22 });
    await page.locator('#thesisForm input[name="file"]').setInputFiles({
      name: 'final-thesis.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7 test'),
    });
    await page.locator('#thesisForm textarea[name="notes"]').fill('Submitted for review');
    await page.getByRole('button', { name: 'Submit thesis' }).click();
    await expect(page.locator('#thesisStatus')).toHaveText('Thesis submitted successfully.');
  });

  test('student login validates required input before submission', async ({ page }) => {
    await page.goto('/index.html');
    await page.getByRole('button', { name: /SIGN IN/ }).click();
    await expect(page.locator('#username')).toHaveJSProperty('validationMessage', 'Please fill out this field.');
    await expect(page).toHaveURL(/index\.html/);
  });

  test('newly provisioned student must change temporary password before portal access', async ({ page }) => {
    let changedPassword;
    await page.route('**/api/auth/**', async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === '/api/auth/csrf') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'test-csrf-token' }) });
      } else if (path === '/api/auth/login') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          role: 'STUDENT', username: 'new-student', passwordChangeRequired: true,
        }) });
      } else if (path === '/api/auth/change-password') {
        changedPassword = request.postDataJSON();
        await route.fulfill({ status: 200 });
      } else if (path === '/api/auth/logout') {
        await route.fulfill({ status: 200 });
      } else {
        await route.fulfill({ status: 403 });
      }
    });

    await page.goto('/index.html');
    await page.locator('#username').fill('new-student');
    await page.locator('#password').fill('TemporaryPass123');
    await page.getByRole('button', { name: /SIGN IN/ }).click();
    await expect(page).toHaveURL(/force-password-change\.html/);
    await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();

    await page.locator('#currentPassword').fill('TemporaryPass123');
    await page.locator('#newPassword').fill('PermanentPass456');
    await page.locator('#confirmPassword').fill('PermanentPass456');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page).toHaveURL(/index\.html/);
    expect(changedPassword).toEqual({
      currentPassword: 'TemporaryPass123',
      newPassword: 'PermanentPass456',
    });
  });

  test('login forms stay contained and do not collide across viewport sizes', async ({ page }) => {
    for (const viewport of [
      { width: 320, height: 420 },
      { width: 320, height: 640 },
      { width: 360, height: 568 },
      { width: 360, height: 740 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of [
        { url: '/index.html', container: '.card' },
        { url: '/reset-password.html', container: '.card' },
        { url: '/verify-email.html', container: '.card' },
        { url: '/admin-login.html', container: '.login-container' },
        { url: '/force-password-change.html', container: 'main' },
      ]) {
        if (route.url === '/force-password-change.html') {
          await login(page, 'student1', 'student123');
          await page.evaluate(() => {
            localStorage.setItem('mitPasswordChangeRequired', 'true');
          });
        }
        await page.goto(route.url);
        const layout = await page.evaluate(containerSelector => {
          const container = document.querySelector(containerSelector);
          const bounds = element => {
            const rect = element.getBoundingClientRect();
            return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
          };
          const containerBounds = bounds(container);
          const controls = [...container.querySelectorAll('input:not([type="checkbox"]), button[type="submit"]')]
            .filter(element => element.getClientRects().length)
            .map(bounds);
          return {
            viewportWidth: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth,
            documentHeight: document.documentElement.scrollHeight,
            container: containerBounds,
            controls,
          };
        }, route.container);
        expect(layout.scrollWidth, `${route.url} horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(viewport.width);
        expect(layout.container.left, `${route.url} left edge at ${viewport.width}px`).toBeGreaterThanOrEqual(0);
        expect(layout.container.right, `${route.url} right edge at ${viewport.width}px`).toBeLessThanOrEqual(viewport.width);
        expect(layout.container.top, `${route.url} top edge at ${viewport.height}px`).toBeGreaterThanOrEqual(0);
        expect(layout.documentHeight, `${route.url} clipped content at ${viewport.height}px`).toBeGreaterThanOrEqual(layout.container.bottom);
        for (let index = 0; index < layout.controls.length; index++) {
          const control = layout.controls[index];
          expect(control.left, `${route.url} control left at ${viewport.width}px`).toBeGreaterThanOrEqual(layout.container.left);
          expect(control.right, `${route.url} control right at ${viewport.width}px`).toBeLessThanOrEqual(layout.container.right);
          if (index > 0) {
            expect(control.top, `${route.url} controls overlap at ${viewport.width}px`).toBeGreaterThanOrEqual(layout.controls[index - 1].bottom);
          }
        }
      }
    }
  });

  test('student, teacher, and admin dashboard headers and workspaces do not collide', async ({ page }) => {
    test.setTimeout(90000);
    const viewports = [
      { width: 320, height: 640 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];
    const roles = [
      { username: 'student1', password: 'student123', adminLogin: false, url: '/dashboard.html', checks: [['.header-logo', '.header-actions'], ['.profile-summary', '.dashboard-grid']] },
      { username: 'teacher1', password: 'teacher123', adminLogin: true, url: '/teacher-dashboard.html', checks: [['.sidebar', '.main-content'], ['.header-title', '.theme-controls'], ['.theme-controls', '.teacher-notifications']] },
      { username: 'admin', password: 'admin123', adminLogin: true, url: '/admin-dashboard.html', checks: [['.sidebar', '.main-content'], ['.header-title', '.header-actions']] },
    ];

    for (const role of roles) {
      await login(page, role.username, role.password, role.adminLogin);
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await page.goto(role.url);
        await expect.poll(() => page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          viewport: document.documentElement.clientWidth,
        }))).toEqual({ width: viewport.width, viewport: viewport.width });
        if (viewport.width <= 480 && role.url === '/admin-dashboard.html') {
          await page.locator('[data-sidebar-toggle]').click();
          await expect(page.locator('.sidebar-nav')).toBeVisible();
          await expect(page.locator('.sidebar-nav .nav-item[data-module="students"]')).toBeHidden();
          await page.locator('[data-sidebar-backdrop]').click({
            position: { x: viewport.width - 8, y: viewport.height / 2 },
          });
          await expect.poll(() => page.locator('.sidebar').evaluate(element => (
            element.getBoundingClientRect().right
          ))).toBeLessThanOrEqual(0);
        }
        if (viewport.width <= 480 && role.url === '/teacher-dashboard.html') {
          await page.locator('[data-sidebar-toggle]').click();
          await expect(page.locator('.sidebar-footer .btn-logout')).toBeVisible();
          await page.locator('[data-sidebar-backdrop]').click({
            position: { x: viewport.width - 8, y: viewport.height / 2 },
          });
          await expect.poll(() => page.locator('.sidebar').evaluate(element => (
            element.getBoundingClientRect().right
          ))).toBeLessThanOrEqual(0);
        }

        const overlaps = await page.evaluate(pairs => pairs.map(([leftSelector, rightSelector]) => {
          const leftElement = document.querySelector(leftSelector);
          const rightElement = document.querySelector(rightSelector);
          if (!leftElement || !rightElement) return { pair: [leftSelector, rightSelector], overlap: false };
          const left = leftElement.getBoundingClientRect();
          const right = rightElement.getBoundingClientRect();
          if (!leftElement.getClientRects().length || !rightElement.getClientRects().length) {
            return { pair: [leftSelector, rightSelector], overlap: false };
          }
          return {
            pair: [leftSelector, rightSelector],
            overlap: left.left < right.right && left.right > right.left && left.top < right.bottom && left.bottom > right.top,
            bounds: [left.left, left.top, left.right, left.bottom, right.left, right.top, right.right, right.bottom],
          };
        }), role.checks);
        expect(overlaps.filter(item => item.overlap), `${role.url} regions overlap at ${viewport.width}px`).toEqual([]);
      }
    }
  });

  test('Operations search exposes only approved HOD grade workflows', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => {
      localStorage.setItem('mitRole', 'HOD');
      localStorage.setItem('mitActiveRoleAssignmentId', '901');
    });
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['HOD', 'PERM_GRADE_APPROVAL', 'SCOPE_TYPE_DEPARTMENT', 'SCOPE_ID_42']),
    }));
    await page.route('**/api/auth/role-assignments', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: 901, role: 'HOD', label: 'Head of Department', scopeType: 'DEPARTMENT', scopeId: 42 }]),
    }));
    await openOperationsWorkspaceForUiTest(page, 'HOD');
    await page.locator('#domainFilter').selectOption({ label: 'Grade approvals' });
    await page.locator('#searchInput').fill('Reject grade');
    const rejectWorkflow = page.locator('.endpoint').filter({ hasText: 'Reject grade' });
    await expect(rejectWorkflow).toHaveCount(1);
    await rejectWorkflow.getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#fieldGrid [data-field="reason"]')).toBeVisible();
    await expect(page.locator('#requestDialog')).toBeVisible();
    await expect(page.locator('.endpoint').filter({ hasText: 'Create student fee' })).toHaveCount(0);
  });

  test('Operations rejects System Administrator, teacher, and student roles', async ({ page }) => {
    for (const account of [
      { username: 'admin', password: 'admin123', staffLogin: true },
      { username: 'teacher1', password: 'teacher123', staffLogin: true },
      { username: 'student1', password: 'student123', staffLogin: false },
    ]) {
      await login(page, account.username, account.password, account.staffLogin);
      await page.goto('/operations.html');
      await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
    }
  });

  test('a forged System Administrator role cannot open Operations as a student', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await page.evaluate(() => localStorage.setItem('mitRole', 'ADMIN'));
    await page.goto('/operations.html');
    await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
  });

  test('HOD can upload a validated grade import file from Operations', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => {
      localStorage.setItem('mitRole', 'HOD');
      localStorage.setItem('mitUsername', 'hod1');
      localStorage.setItem('mitActiveRoleAssignmentId', '901');
    });
    await page.route('**/api/auth/csrf', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ token: 'test-csrf-token' }),
    }));
    await page.route('**/api/auth/role-assignments', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '[]',
    }));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['HOD', 'SCOPE_TYPE_DEPARTMENT', 'SCOPE_ID_42']),
    }));

    let uploadRequest;
    await page.route('**/api/admin/grades/import-file', async route => {
      uploadRequest = route.request();
      await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
    });

    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');
    await expect(page.locator('#roleBadge')).toHaveText('HOD');
    const importWorkflow = page.locator('.endpoint').filter({ hasText: 'Import grades from file' });
    await expect(importWorkflow).toHaveCount(1);
    await importWorkflow.getByRole('button', { name: 'Open' }).click();
    await page.locator('#workflowFile').setInputFiles({
      name: 'grades.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('not a grade file'),
    });
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.locator('#status')).toContainText('Unsupported file type');
    expect(uploadRequest).toBeUndefined();

    await page.locator('#workflowFile').setInputFiles({
      name: 'grades.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('studentId,courseId,gradeValue\\n7,12,A'),
    });
    await page.getByRole('button', { name: 'Send request' }).click();

    await expect.poll(() => uploadRequest?.headers()['content-type']).toContain('multipart/form-data');
    expect(uploadRequest.postDataBuffer().toString()).toContain('name="file"; filename="grades.csv"');
    expect(uploadRequest.postDataBuffer().toString()).toContain('7,12,A');
    await expect(page.locator('#status')).toContainText('completed (201)');
  });

  test('Operations shows finance workflows only to an approved Bursar authority', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => localStorage.setItem('mitRole', 'BURSAR'));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['BURSAR', 'PERM_FINANCE_FEE_MANAGE', 'SCOPE_TYPE_GLOBAL', 'SCOPE_ID_0']),
    }));
    await page.route('**/api/auth/role-assignments', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: 902, role: 'BURSAR', label: 'Bursar / Finance Officer', scopeType: 'GLOBAL', scopeId: 0 }]),
    }));
    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');

    await expect(page.locator('#roleBadge')).toHaveText('BURSAR');
    await page.locator('#domainFilter').selectOption({ label: 'Finance extensions' });
    await expect(page.locator('.endpoint').filter({ hasText: 'Create student fee' })).toHaveCount(1);
    await expect(page.locator('.endpoint').filter({ hasText: 'Create room' })).toHaveCount(0);
  });

  test('role switcher lists only active assignments and activates the selected assignment', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => {
      localStorage.setItem('mitRole', 'HOD');
      localStorage.setItem('mitActiveRoleAssignmentId', '901');
    });
    let activeRole = 'HOD';
    await page.route('**/api/auth/role-assignments', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 901, role: 'HOD', label: 'Head of Department', scopeType: 'DEPARTMENT', scopeId: 42 },
        { id: 902, role: 'BURSAR', label: 'Bursar / Finance Officer', scopeType: 'GLOBAL', scopeId: 0 },
      ]),
    }));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(activeRole === 'HOD'
        ? [activeRole, 'SCOPE_TYPE_DEPARTMENT', 'SCOPE_ID_42']
        : [activeRole, 'SCOPE_TYPE_GLOBAL', 'SCOPE_ID_0']),
    }));
    await page.route('**/api/auth/refresh', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        role: activeRole,
        username: 'teacher1',
        passwordChangeRequired: false,
        activeRoleAssignmentId: activeRole === 'HOD' ? 1 : 2,
      }),
    }));
    await page.route('**/api/auth/switch-role', async route => {
      const request = route.request().postDataJSON();
      expect(request).toEqual({ roleAssignmentId: 902 });
      activeRole = 'BURSAR';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          role: activeRole,
          username: 'teacher1',
          passwordChangeRequired: false,
          activeRoleAssignmentId: 902,
        }),
      });
    });

    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');
    await expect(page.locator('#roleSwitcher')).toBeVisible();
    await expect(page.locator('#roleBadge')).toHaveText('HOD');
    await expect(page.locator('#domainFilter')).toContainText('Grade approvals');
    await expect(page.locator('#domainFilter')).not.toContainText('Finance extensions');
    await expect(page.locator('#activeRoleAssignment option')).toHaveCount(2);
    await expect(page.locator('#activeRoleAssignment option').nth(1)).toHaveText(/Bursar/);
    await page.locator('#activeRoleAssignment').selectOption('902');
    await Promise.all([
      page.waitForNavigation(),
      page.getByRole('button', { name: 'Switch' }).click(),
    ]);
    await expect(page.locator('#roleBadge')).toHaveText('BURSAR');
    await expect(page.locator('#domainFilter')).toContainText('Finance extensions');
    await expect(page.locator('#domainFilter')).toContainText('Scholarships');
    await expect(page.locator('#domainFilter')).not.toContainText('Grade approvals');
  });

  test('role switcher preserves a required password-change gate', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => {
      localStorage.setItem('mitRole', 'BURSAR');
      localStorage.setItem('mitActiveRoleAssignmentId', '901');
    });
    await page.route('**/api/auth/role-assignments', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 901, role: 'TEACHER', label: 'Lecturer', scopeType: 'GLOBAL', scopeId: 0 },
        { id: 902, role: 'BURSAR', label: 'Bursar / Finance Officer', scopeType: 'GLOBAL', scopeId: 0 },
      ]),
    }));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['BURSAR', 'SCOPE_TYPE_GLOBAL', 'SCOPE_ID_0']),
    }));
    await page.route('**/api/auth/switch-role', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        role: 'BURSAR',
        username: 'teacher1',
        passwordChangeRequired: true,
        activeRoleAssignmentId: 902,
      }),
    }));
    await page.route('**/force-password-change.html', route => route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Change password</title><p>Change your password</p>',
    }));

    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');
    await page.locator('#activeRoleAssignment').selectOption('902');
    await Promise.all([
      page.waitForURL(/\/force-password-change\.html$/),
      page.getByRole('button', { name: 'Switch' }).click(),
    ]);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('mitPasswordChangeRequired'))).toBe('true');
  });

  test('Operations sends institution filters as GET query parameters', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await openOperationsWorkspaceForUiTest(page, 'ACADEMIC_REGISTRAR');
    await page.locator('#domainFilter').selectOption({ label: 'Institution directory' });
    await page.route('**/api/institution/faculties?*', async route => {
      expect(route.request().method()).toBe('GET');
      expect(route.request().url()).toContain('campusId=42');
      expect(route.request().postData()).toBeNull();
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.locator('.endpoint').filter({ hasText: 'Faculties' }).getByRole('button', { name: 'Load' }).click();
    await page.locator('#fieldGrid [data-query="campusId"]').fill('42');
    await page.locator('#sendButton').click();
    await expect(page.locator('#resultContent')).toContainText('[]');
  });

  test('role-scoped action queue limits Bursar requests and reports partial failures', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => localStorage.setItem('mitRole', 'BURSAR'));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['BURSAR', 'PERM_FINANCE_PAYMENT_CONFIRM', 'PERM_FINANCE_REFUND']),
    }));
    await page.route('**/api/finance/payments/attempts/pending', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: 81, providerReference: 'PAY-81', status: 'PENDING', createdAt: '2026-10-12T10:00:00Z' }]),
    }));
    await page.route('**/api/finance/refunds', route => route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Temporary failure' }),
    }));
    const queueRequests = [];
    page.on('request', request => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith('/api/finance/') || pathname.startsWith('/api/admissions/')
          || pathname.startsWith('/api/admin/grades') || pathname.startsWith('/api/admin/exam-permits')) {
        queueRequests.push(pathname);
      }
    });

    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');

    await expect(page.locator('#actionQueue')).toBeVisible();
    await expect(page.locator('#actionQueueItems')).toContainText('Payment #81');
    await expect(page.locator('#actionQueueItems')).toContainText('Unable to load Refund requests');
    await expect(page.locator('#actionQueueStatus')).toContainText('1 item loaded; 1 source failed.');
    expect(queueRequests.sort()).toEqual([
      '/api/finance/payments/attempts/pending',
      '/api/finance/refunds',
    ]);
  });

  test('role-scoped action queue shows department grades only for the HOD role', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => localStorage.setItem('mitRole', 'HOD'));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['HOD', 'PERM_GRADE_APPROVAL']),
    }));
    const queueRequests = [];
    page.on('request', request => {
      const { pathname } = new URL(request.url());
      if (pathname === '/api/admin/grades/pending' || pathname.startsWith('/api/admin/grades/')
          || pathname.startsWith('/api/admin/exam-permits/') || pathname.startsWith('/api/finance/')
          || pathname.startsWith('/api/admissions/')) {
        queueRequests.push(pathname);
      }
    });
    await page.route('**/api/admin/grades/pending', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 310, courseCode: 'BIO203', status: 'PENDING' }]),
      });
    });
    await page.route('**/api/finance/**', route => {
      queueRequests.push(new URL(route.request().url()).pathname);
      return route.fulfill({ status: 403, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/api/admissions/**', route => {
      queueRequests.push(new URL(route.request().url()).pathname);
      return route.fulfill({ status: 403, contentType: 'application/json', body: '{}' });
    });

    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');

    await expect(page.locator('#actionQueueItems')).toContainText('Grade #310');
    expect(queueRequests).toEqual(['/api/admin/grades/pending']);
  });

  test('Operations admission enrollment matches account-creation and candidate APIs', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    await page.evaluate(() => {
      localStorage.setItem('mitRole', 'ADMISSIONS_OFFICER');
      localStorage.setItem('mitUsername', 'admissions1');
      localStorage.setItem('mitActiveRoleAssignmentId', '904');
    });
    await page.route('**/api/auth/role-assignments', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 904, role: 'ADMISSIONS_OFFICER', label: 'Admissions Officer', scopeType: 'GLOBAL', scopeId: 0 },
      ]),
    }));
    await page.route('**/api/auth/authorities', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['ADMISSIONS_OFFICER', 'PERM_ADMISSIONS_REVIEW']),
    }));
    let enrollment;
    await page.route('**/api/admissions/applications/41/enroll-new', async route => {
      enrollment = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ username: 'test-applicant' }) });
    });
    await serveOperationsWorkspace(page);
    await page.goto('/operations.html');
    await page.locator('#domainFilter').selectOption({ label: 'Admissions' });
    await expect(page.locator('.endpoint').filter({ hasText: 'Find matching student accounts' })).toHaveCount(1);
    await expect(page.locator('.endpoint').filter({ hasText: 'Create account and enroll accepted applicant' })).toHaveCount(1);

    await page.locator('.endpoint').filter({ hasText: 'Create account and enroll accepted applicant' }).getByRole('button', { name: 'Open' }).click();
    await expect(page.locator('#requestPath')).toHaveText('/admissions/applications/{id}/enroll-new');
    await expect(page.locator('#fieldGrid [data-field="phone"]')).not.toHaveAttribute('required', '');
    await page.locator('#fieldGrid [data-path-param="id"]').fill('41');
    await page.locator('#fieldGrid [data-field="username"]').fill('test-applicant');
    await page.locator('#fieldGrid [data-field="fullName"]').fill('Alex Example');
    await page.locator('#fieldGrid [data-field="email"]').fill('alex@example.test');
    await page.locator('#fieldGrid [data-field="phone"]').fill('+256700000001');
    await page.locator('#sendButton').click();
    await expect.poll(() => enrollment).toEqual({
      username: 'test-applicant',
      fullName: 'Alex Example',
      email: 'alex@example.test',
      phone: '+256700000001',
    });
  });

  test('research review stays unavailable without an approved role permission', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123', true);
    expect((await page.request.get('/api/research/theses/pending')).status()).toBe(403);
    await page.goto('/operations.html');
    await expect(page).toHaveURL(/unauthorized\.html\?reason=role/);
  });

  test('System Administrator cannot view or decide pending grades', async ({ page }) => {
    await login(page, 'admin', 'admin123', true);
    expect((await page.request.get('/api/admin/grades/pending')).status()).toBe(403);
    expect((await page.request.get('/api/admin/grades')).status()).toBe(403);
    await expect(page.locator('.sidebar-nav .nav-item[data-module="grades"]')).toBeHidden();
    await expect(page.locator('#gradesModule')).toBeHidden();
  });

  test('System Administrator cannot configure course assessment structures', async ({ page }) => {
    await login(page, 'admin', 'admin123', true);
    expect((await page.request.get('/api/admin/courses/501/assessment-components')).status()).toBe(403);
    await expect(page.locator('.sidebar-nav .nav-item[data-module="courses"]')).toBeHidden();
    await expect(page.locator('#coursesModule')).toBeHidden();
  });

  test('teacher records per-component marks and displays server-calculated grade', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123');
    let submittedMarks;
    let grades = [];
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/teacher/my-courses') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 2, courseCode: 'CSC201', name: 'Computer Science' }]) });
      } else if (url.pathname === '/api/teacher/courses/2/students') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 7, fullName: 'Alice Student', registrationNumber: 'MIT/2024/00001' }]) });
      } else if (url.pathname === '/api/teacher/courses/2/assessment-components') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 12, componentCode: 'CW', displayName: 'Coursework', componentType: 'COURSEWORK', weightPercentage: 100, maxScore: 100, required: true }]) });
      } else if (url.pathname === '/api/teacher/courses/2/grades') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(grades) });
      } else if (url.pathname === '/api/teacher/courses/2/students/7/grade' && route.request().method() === 'POST') {
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 31 }) });
      } else if (url.pathname === '/api/teacher/grades/31/assessment-marks' && route.request().method() === 'PUT') {
        submittedMarks = route.request().postDataJSON();
        grades = [{ id: 31, studentId: 7, studentName: 'Alice Student', gradeValue: 'A', totalMark: 80, gpaScore: 5, retakeRequired: false, status: 'PENDING', attemptNumber: 1, attemptType: 'ORIGINAL_ATTEMPT' }];
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ gradeId: 31, status: 'COMPLETE', complete: true, totalMark: 80 }) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      }
    });
    await page.goto('/teacher-dashboard.html');
    await page.locator('#gradeStudent').selectOption('7');
    await page.locator('[data-component-score="12"]').fill('80');
    await page.locator('#gradeRemarks').fill('Assessed coursework');
    await page.getByRole('button', { name: 'Save assessment marks' }).click();
    await expect(page.locator('#gradeStatus')).toContainText('Calculated total: 80.00%');
    expect(submittedMarks).toEqual({ marks: [{ componentId: 12, score: 80 }], remarks: 'Assessed coursework' });
    await expect(page.locator('#teacherGradeList')).toContainText('80.00%');
    await expect(page.locator('#teacherGradeList')).toContainText('A');
  });

  test('System Administrator cannot authorize academic grade corrections', async ({ page }) => {
    await login(page, 'admin', 'admin123', true);
    const response = await postWithCsrf(page, '/api/admin/grades/103/corrections', {
      data: { reason: 'Approved coursework mark needs correction' },
    });
    expect(response.status()).toBe(403);
  });

  test('teacher sees leave workflow but not admin-only HR actions', async ({ page }) => {
    await login(page, 'teacher1', 'teacher123');
    await expect(page.locator('#teacherLeaveForm')).toBeVisible();
    await expect(page.locator('#teacher-leave')).toContainText('Submit leave request');
    await expect(page.locator('body')).not.toContainText('Create staff member');
    await expect(page.locator('body')).not.toContainText('Create reconciliation entry');
  });

  test('academics renders transcript and degree audit from the student profile ID', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      const responses = {
        '/api/student/courses': [],
        '/api/student/grades': [{
          id: 8,
          courseCode: 'CS101',
          courseName: 'Intro to Computing',
          gradeValue: 'A',
          gpaScore: 5,
          totalMark: 82,
          status: 'APPROVED',
          credits: 3,
          assessmentComponents: [{ componentCode: 'CW', displayName: 'Coursework', componentType: 'COURSEWORK', score: 32, maxScore: 40 }],
        }],
        '/api/student/profile': { id: 44, fullName: 'Test Student', cgpa: 3.5 },
        '/api/reports/academic/44/status': {
          approved: true,
          published: true,
          publishedBy: 'Academic Office',
          publishedAt: '2026-10-01',
          creditsEarned: 3,
          semesterGpa: 5,
          latestSemester: 'Semester 1',
        },
        '/api/student/my-status': { resultPublicationStatus: 'PUBLISHED', creditsEarned: 3, missingResultCourses: [] },
        '/api/portal/student/assignments': [],
        '/api/portal/student/exams': [],
        '/api/academic/student/timetable': [],
        '/api/academic/student/exam-results': [],
        '/api/student/exam-permits': [],
        '/api/student/attendance': [],
        '/api/academic-records/44/transcript': {
          studentId: 44,
          studentName: 'Test Student',
          cgpa: 3.5,
          courseCount: 1,
          grades: [{ courseCode: 'CS101', courseName: 'Intro to Computing', credits: 3, grade: 'A', gpaScore: 4, approvedAt: '2026-09-01' }],
        },
        '/api/academic-records/44/degree-audit': {
          programName: 'BSc Computing',
          completedRequiredCourses: 1,
          requiredCourses: 2,
          eligibleForGraduation: false,
          missingRequiredCourses: [{ courseCode: 'CS102', courseName: 'Data Structures', semesterNumber: 2 }],
        },
      };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(responses[url.pathname] ?? []) });
    });
    await page.goto('/academics.html');
    await page.getByRole('button', { name: /Academic Records/ }).click();
    await expect(page.locator('#transcriptSummary')).toContainText('Test Student');
    await expect(page.locator('#transcriptTable tbody')).toContainText('CS101');
    await expect(page.locator('.grades-table tbody')).toContainText('Coursework: 32/40');
    await expect(page.locator('.grades-table tbody')).toContainText('A');
    await expect(page.locator('#degreeAuditSummary')).toContainText('1/2 required courses complete');
    await expect(page.locator('#missingCoursesTable tbody')).toContainText('CS102');
    await expect(page.locator('#downloadTranscript')).toBeEnabled();
  });

  test('student sees pending submissions without unpublished grades or calculations', async ({ page }) => {
    await login(page, 'student1', 'student123');
    await routeApiWithCsrf(page, async route => {
      const url = new URL(route.request().url());
      const responses = {
        '/api/student/courses': [{ id: 2, courseCode: 'CSC201', name: 'Computer Science', semester: 'Semester 1' }],
        '/api/student/grades': [],
        '/api/student/profile': { id: 44, fullName: 'Test Student', cgpa: null },
        '/api/reports/academic/44/status': {
          approved: false,
          published: false,
          publicationStatus: 'PENDING',
          cgpa: null,
          creditsEarned: null,
          semesterGpa: null,
          awardClassification: null,
          courseGrades: [],
        },
        '/api/student/my-status': {
          resultPublicationStatus: 'PENDING',
          creditsEarned: null,
          academicStandingStatus: 'NOT_FINALIZED',
          missingResultCourses: ['CSC201 · Computer Science'],
        },
        '/api/portal/student/assignments': [],
        '/api/portal/student/exams': [],
        '/api/academic/student/timetable': [],
        '/api/academic/student/exam-results': [],
        '/api/student/exam-permits': [],
        '/api/student/attendance': [],
      };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(responses[url.pathname] ?? []) });
    });
    await page.goto('/academics.html');
    await page.getByRole('button', { name: /Grades/ }).click();
    await expect(page.locator('#gradePublicationStatus')).toContainText('PENDING ADMIN APPROVAL');
    await expect(page.locator('#gradeCgpaNoticeText')).toContainText('shown after results are approved and published');
    await expect(page.locator('#missingResultCourses')).toContainText('CSC201 · Computer Science');
    await expect(page.locator('.gpa-card .gpa-value').first()).toHaveText('NOT FINALIZED');
    await expect(page.locator('.grades-table tbody')).not.toContainText('82.00');
    await expect(page.locator('.grades-table tbody')).not.toContainText('A');
  });
});

test('static page links resolve successfully', async ({ request }) => {
  const pages = ['index.html', 'admin-login.html', 'privacy.html', 'support.html', 'terms.html', 'reset-password.html', 'verify-email.html', 'unauthorized.html'];
  for (const path of pages) {
    const response = await request.get(`/${path}`);
    expect(response.status(), path).toBe(200);
  }
});

test('password reset link secret is removed from history and posted in request bodies', async ({ page }) => {
  let resetRequest;
  await page.route('**/api/auth/validate-reset-token', async route => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ token: 'reset-secret-test' });
    await route.fulfill({ status: 200, contentType: 'application/json', body: 'true' });
  });
  await page.route('**/api/auth/reset-password', async route => {
    resetRequest = route.request();
    await route.fulfill({ status: 200, body: 'Password reset successful.' });
  });

  await page.goto('/reset-password.html?token=reset-secret-test');
  await expect(page).toHaveURL(/\/reset-password\.html$/);
  await page.locator('#newPassword').fill('LongEnoughPass123');
  await page.locator('#confirmPassword').fill('LongEnoughPass123');
  await page.getByRole('button', { name: /RESET PASSWORD/ }).click();
  await expect.poll(() => resetRequest && resetRequest.method()).toBe('POST');
  expect(resetRequest.postDataJSON()).toEqual({
    token: 'reset-secret-test',
    newPassword: 'LongEnoughPass123',
  });
});

test('profile preferences load, save independently, and preserve other settings', async ({ page }) => {
  await login(page, 'student1', 'student123');
  let storedPreferences = {
    userId: 7,
    language: 'English',
    theme: 'dark',
    settingsJson: JSON.stringify({
      privacy: [false, true, false, false],
      notifications: [false, true, true, false],
      quickLinks: [false, true, false, true],
    }),
  };

  await routeApiWithCsrf(page, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/student/profile') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 7, username: 'student1', fullName: 'Test Student', updatedAt: '2026-10-01',
      }) });
    } else if (url.pathname === '/api/portal/preferences' && request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(storedPreferences) });
    } else if (url.pathname === '/api/portal/preferences' && request.method() === 'PUT') {
      storedPreferences = { ...storedPreferences, ...request.postDataJSON() };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(storedPreferences) });
    } else if (url.pathname === '/api/auth/mfa/status') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: 'false' });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.goto('/profile.html');
  const privacy = page.locator('#securityTab input[type="checkbox"]');
  const notifications = page.locator('#notificationPreferences input[type="checkbox"]');
  const quickLinks = page.locator('#quickLinkPreferences input[type="checkbox"]');
  await expect(privacy.nth(0)).not.toBeChecked();
  await expect(privacy.nth(1)).toBeChecked();
  await expect(notifications.nth(0)).not.toBeChecked();
  await expect(notifications.nth(2)).toBeChecked();
  await expect(notifications.nth(4)).toBeChecked();
  await expect(notifications.nth(5)).toBeChecked();
  await expect(quickLinks.nth(0)).not.toBeChecked();
  await expect(quickLinks.nth(3)).toBeChecked();
  await expect(page.locator('#preferencesTab input[name="theme"][value="dark"]')).toBeChecked();

  await page.getByRole('button', { name: /Security/ }).click();
  await privacy.nth(0).check();
  const privacySaveDialog = page.waitForEvent('dialog');
  const privacySaveClick = page.getByRole('button', { name: /Save Settings/ }).click();
  await (await privacySaveDialog).accept();
  await privacySaveClick;
  await expect.poll(() => JSON.parse(storedPreferences.settingsJson).privacy[0]).toBe(true);
  expect(JSON.parse(storedPreferences.settingsJson).notifications).toEqual([false, true, true, false]);
  expect(JSON.parse(storedPreferences.settingsJson).quickLinks).toEqual([false, true, false, true]);

  await page.getByRole('button', { name: /Preferences/ }).click();
  await notifications.nth(0).check();
  await notifications.nth(5).uncheck();
  await page.locator('#preferencesTab input[name="theme"][value="system"]').check();
  const preferencesSaveDialog = page.waitForEvent('dialog');
  const preferencesSaveClick = page.getByRole('button', { name: /Save Preferences/ }).click();
  await (await preferencesSaveDialog).accept();
  await preferencesSaveClick;
  await expect.poll(() => JSON.parse(storedPreferences.settingsJson).notifications[0]).toBe(true);
  expect(JSON.parse(storedPreferences.settingsJson).notifications).toEqual(
    [true, true, true, false, true, false]
  );
  expect(JSON.parse(storedPreferences.settingsJson).privacy[0]).toBe(true);
  expect(storedPreferences.theme).toBe('system');

  await page.reload();
  await expect(privacy.nth(0)).toBeChecked();
  await expect(notifications.nth(0)).toBeChecked();
  await expect(notifications.nth(5)).not.toBeChecked();
  await expect(page.locator('#preferencesTab input[name="theme"][value="system"]')).toBeChecked();
});

test('profile displays the contact email rather than an email-shaped username', async ({ page }) => {
  await login(page, 'student1', 'student123');
  await routeApiWithCsrf(page, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/student/profile') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 7,
        username: 'student@example.test',
        fullName: 'Test Student',
        email: 'contact@example.test',
      }) });
    } else if (url.pathname === '/api/portal/preferences') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        language: 'English', theme: 'light', settingsJson: '{}',
      }) });
    } else if (url.pathname === '/api/auth/mfa/status') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: 'false' });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.goto('/profile.html');

  await expect(page.locator('#personalTab .form-grid input[type="email"]'))
    .toHaveValue('contact@example.test');
  await expect(page.locator('#personalTab .contact-item').first()).toContainText('contact@example.test');
  await expect(page.locator('#personalTab')).toContainText(
    'separate from the account email used for sign-in and password recovery'
  );
});

test('student dashboard does not display the account username as a missing contact email', async ({ page }) => {
  await login(page, 'student1', 'student123');
  await page.route('**/api/student/profile', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      id: 7,
      username: 'student@example.test',
      fullName: 'Test Student',
    }),
  }));

  await page.goto('/dashboard.html');

  await expect(page.locator('.profile-email')).toHaveText('—');
});

test('profile does not advertise MFA when the deployment has MFA disabled', async ({ page }) => {
  await login(page, 'student1', 'student123');
  await routeApiWithCsrf(page, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/student/profile') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 7, username: 'student1', fullName: 'Test Student',
      }) });
    } else if (url.pathname === '/api/portal/preferences') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        language: 'English', theme: 'light', settingsJson: '{}',
      }) });
    } else if (url.pathname === '/api/auth/mfa/status') {
      await route.fulfill({ status: 501, body: '' });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
  });

  await page.goto('/profile.html');
  await expect(page.locator('#mfaSecuritySection')).toBeHidden();
});

test('dashboard renders selected quick links and supports deep links into modules', async ({ page }) => {
  await login(page, 'student1', 'student123');
  let settingsJson = JSON.stringify({ quickLinks: [false, true, true, true] });
  await routeApiWithCsrf(page, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/portal/preferences') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ settingsJson }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });

  await page.goto('/dashboard.html');
  const links = page.locator('#personalQuickLinksList a');
  await expect(links).toHaveCount(3);
  await expect(links.nth(0)).toHaveAttribute('href', 'academics.html#assignments');
  await expect(links.nth(1)).toHaveAttribute('href', 'campus-support.html#events');
  await expect(links.nth(2)).toHaveAttribute('href', 'messages.html');
  await links.nth(0).click();
  await expect(page).toHaveURL(/academics\.html#assignments$/);
  await expect(page.locator('#assignmentsTab')).toHaveClass(/active/);

  settingsJson = JSON.stringify({ quickLinks: [false, false, false, false] });
  await page.goto('/dashboard.html');
  await expect(page.locator('#personalQuickLinksList')).toContainText('No quick links selected');
  await expect(page.locator('#personalQuickLinksList a')).toHaveAttribute('href', 'profile.html#preferences');
});

test('dashboard notification preferences filter the preview by explicit category', async ({ page }) => {
  await login(page, 'student1', 'student123');
  let settingsJson = JSON.stringify({ notifications: [false, true, false, false] });
  await routeApiWithCsrf(page, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/portal/preferences') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          settingsJson,
        }),
      });
      return;
    }
    if (url.pathname === '/api/notifications') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, title: 'Assignment due', message: 'Assignment A is due soon', category: 'ASSIGNMENT', read: false },
          { id: 2, title: 'Grade posted', message: 'A new grade is available', category: 'GRADE', read: false },
          { id: 3, title: 'System update', message: 'Scheduled maintenance', category: 'SYSTEM', read: false },
          { id: 4, title: 'Payment due', message: 'A payment is due', category: 'PAYMENT', read: false },
          { id: 5, title: 'Attendance marked absent', message: 'You were marked absent for ATT101', category: 'ATTENDANCE', read: false },
          { id: 6, title: 'Portal update', message: 'Updated information', category: 'ANNOUNCEMENT', read: false },
        ]),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });

  await page.goto('/dashboard.html');
  const list = page.locator('.notification-list');
  await expect(list.locator('.notification-item')).toHaveCount(3);
  await expect(list).toContainText('Grade posted');
  await expect(list).toContainText('Attendance marked absent');
  await expect(list).toContainText('Portal update');
  await expect(list).not.toContainText('Assignment due');
  await expect(list).not.toContainText('System update');
  await expect(list).not.toContainText('Payment due');
  await expect(page.locator('#notificationBadge')).toHaveText('3');

  settingsJson = JSON.stringify({ notifications: [false, true, false, false, true, false] });
  await page.goto('/dashboard.html');
  await expect(page.locator('.notification-list .notification-item')).toHaveCount(2);
  await expect(page.locator('.notification-list')).not.toContainText('Portal update');
  await expect(page.locator('#notificationBadge')).toHaveText('2');
});

test('admissions explains missing programme/year setup and blocks submission', async ({ page }) => {
  await page.route('**/api/public/admissions/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(pathname.endsWith('/programs') || pathname.endsWith('/document-requirements') ? [] : {}),
    });
  });

  await page.goto('/admissions.html');
  await expect(page.locator('#admissionStatus')).toContainText('configure active programmes and an active academic year');
  await expect(page.locator('#programId')).toBeDisabled();
  await expect(page.locator('#academicYearId')).toBeDisabled();
  await expect(page.locator('#submitAdmissionButton')).toBeDisabled();
});

test('public applicant receives the administrator approval and enrollment steps', async ({ page }) => {
  let submittedApplication;
  await page.route('**/api/public/admissions/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname.endsWith('/security-config')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ turnstileEnabled: false, turnstileSiteKey: '' }),
      });
    } else if (pathname.endsWith('/programs')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 4, code: 'BSC-CS', name: 'Bachelor of Computer Science' }]),
      });
    } else if (pathname.endsWith('/academic-year')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 7, name: '2027 Academic Year' }),
      });
    } else if (pathname.endsWith('/document-requirements')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (pathname.endsWith('/applications') && request.method() === 'POST') {
      submittedApplication = request.postData();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ applicationNumber: 'APP-2027-0001', status: 'SUBMITTED' }),
      });
    } else {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    }
  });

  await page.goto('/admissions.html');
  await expect(page.locator('body')).toContainText('This does not create a portal login');
  await page.locator('#applicantName').fill('Test Applicant');
  await page.locator('#email').fill('applicant@example.test');
  await page.locator('#phone').fill('+256700000001');
  await page.locator('#programId').selectOption('4');
  await page.locator('#academicYearId').selectOption('7');
  await page.getByRole('button', { name: 'Submit application' }).click();

  await expect(page.locator('#admissionStatus')).toContainText('APP-2027-0001');
  await expect(page.locator('#admissionStatus')).toContainText('after acceptance and enrollment');
  const submittedField = name => {
    const match = submittedApplication.match(new RegExp(`name="${name}"\\r?\\n\\r?\\n([^\\r\\n]*)`));
    return match ? match[1] : null;
  };
  expect({
    applicantName: submittedField('applicantName'),
    email: submittedField('email'),
    phone: submittedField('phone'),
    programId: submittedField('programId'),
    academicYearId: submittedField('academicYearId'),
  }).toEqual({
    applicantName: 'Test Applicant',
    email: 'applicant@example.test',
    phone: '+256700000001',
    programId: '4',
    academicYearId: '7',
  });
});

test('public admissions status lookup requires the application email without exposing applicant name', async ({ page }) => {
  let statusRequest;
  await page.route('**/api/public/admissions/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname.endsWith('/security-config')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ turnstileEnabled: false, turnstileSiteKey: '' }),
      });
    } else if (pathname.endsWith('/programs')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (pathname.endsWith('/academic-year')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    } else if (pathname.endsWith('/document-requirements')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (pathname.endsWith('/applications/status') && request.method() === 'POST') {
      statusRequest = request.postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          applicationNumber: 'APP-123456',
          program: 'Bachelor of Science',
          academicYear: '2027 Academic Year',
          status: 'UNDER_REVIEW',
        }),
      });
    } else {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Application number or email address is incorrect' }) });
    }
  });

  await page.goto('/admissions.html');
  await page.locator('#applicationNumber').fill('APP-123456');
  await page.locator('#statusEmail').fill('amina@example.test');
  await page.getByRole('button', { name: 'Check status' }).click();
  await expect(page.locator('#statusResult')).toContainText('Status: Under Review');
  await expect(page.locator('#statusResult')).toContainText('Your application is being reviewed.');
  await expect(page.locator('#statusResult')).toContainText('Programme: Bachelor of Science');
  await expect(page.locator('#statusResult')).not.toContainText('applicantName');
  expect(statusRequest).toEqual({
    applicationNumber: 'APP-123456',
    email: 'amina@example.test',
  });
});

test('System Administrator cannot read or approve student academic reports', async ({ page }) => {
  await login(page, 'admin', 'admin123', true);
  expect((await page.request.get('/api/reports/academic/7')).status()).toBe(403);
  const approval = await postWithCsrf(page, '/api/reports/academic/7/approve', { data: {} });
  expect(approval.status()).toBe(403);
  await expect(page.locator('.sidebar-nav .nav-item[data-module="reports"]')).toBeHidden();
});

test('admin user management reads the API isActive field accurately', async ({ page }) => {
  await login(page, 'admin', 'admin123', true);
  await routeApiWithCsrf(page, async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/api/admin/users') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, username: 'admin', role: 'ADMIN', isActive: true },
          { id: 2, username: 'active-user', role: 'STUDENT', isActive: true },
          { id: 3, username: 'inactive-user', role: 'STUDENT', isActive: false },
        ]),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });

  await page.locator('.sidebar-nav .nav-item[data-module="users"]').click();
  const rows = page.locator('#usersModule tbody tr');
  const currentUser = rows.filter({ has: page.getByText('admin', { exact: true }) });
  const activeUser = rows.filter({ has: page.getByText('active-user', { exact: true }) });
  const inactiveUser = rows.filter({ has: page.getByText('inactive-user', { exact: true }) });
  await expect(currentUser).toContainText('Current account');
  await expect(currentUser).not.toContainText('Deactivate');
  await expect(activeUser).toContainText('Active');
  await expect(activeUser).toContainText('Managed lifecycle');
  await expect(activeUser).not.toContainText('Deactivate');
  await expect(activeUser).not.toContainText('Restore');
  await expect(inactiveUser).toContainText('Deactivated');
  await expect(inactiveUser).toContainText('Managed lifecycle');
  await expect(inactiveUser).not.toContainText('Restore');
});

test('System Administrator cannot configure the institution directory', async ({ page }) => {
  await login(page, 'admin', 'admin123', true);
  expect((await page.request.get('/api/institution/campuses')).status()).toBe(403);
  const createCampus = await postWithCsrf(page, '/api/admin/institution/campuses', {
    data: { code: 'NORTH', name: 'North Campus' },
  });
  expect(createCampus.status()).toBe(403);
  await expect(page.locator('.sidebar-nav .nav-item[data-module="academic"]')).toBeHidden();
});

test('institution setup and admissions APIs reject administrator decisions', async ({ page }) => {
  await login(page, 'admin', 'admin123', true);
  const adminResponse = await page.request.get('/api/admin/institution/campuses');
  expect(adminResponse.status()).toBe(403);
  const admissionsResponse = await page.request.get('/api/admissions/applications');
  expect(admissionsResponse.status()).toBe(403);
  const statusResponse = await page.request.get('/api/admin/system/status');
  expect(statusResponse.status()).toBe(200);
  const status = await statusResponse.json();
  expect(status.database.status).toBe('online');
  expect(['disabled', 'incomplete', 'configured', 'online', 'untested']).toContain(status.email.status);
  expect(['not_configured', 'online', 'stale', 'unavailable']).toContain(status.backup.status);
  await expect(page.locator('#databaseHealthStatus')).toContainText('Connected');

  await login(page, 'student1', 'student123');
  const studentResponse = await page.request.get('/api/admin/institution/campuses');
  expect(studentResponse.status()).toBe(403);
  const studentStatusResponse = await page.request.get('/api/admin/system/status');
  expect(studentStatusResponse.status()).toBe(403);
  const studentAdmissionsResponse = await page.request.get('/api/admissions/applications');
  expect(studentAdmissionsResponse.status()).toBe(403);
});

test('admin test email failures use an accessible in-page notification', async ({ page }) => {
  await login(page, 'admin', 'admin123', true);
  await page.evaluate(() => {
    window.prompt = () => 'recipient@example.org';
    window.apiFetch = async () => {
      throw new Error('Email provider rejected the message (HTTP 401)');
    };
    window.alert = () => {
      throw new Error('Unexpected browser alert');
    };
  });

  await page.evaluate(() => testEmail());

  const toast = page.locator('#adminToast');
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('Resend rejected the API key');
  await expect(toast).toHaveAttribute('role', 'alert');
  await expect(toast).toHaveAttribute('aria-live', 'assertive');
  await expect(toast).toHaveCSS('border-left-width', '4px');
  await expect(toast).toHaveCSS('border-left-style', 'solid');
});

test('System Administrator dashboard never loads admission or grade decision queues', async ({ page }) => {
  await login(page, 'admin', 'admin123', true);
  const businessRequests = [];
  await page.route('**/api/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/api/admin/system/status') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          database: { status: 'online' },
          email: { status: 'configured' },
          backup: { status: 'online' },
          uploadBackup: { status: 'online' },
        }),
      });
    } else if (pathname === '/api/auth/authorities') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '["ADMIN"]' });
    } else if (pathname === '/api/auth/role-assignments') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else if (pathname === '/api/v1/health') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ok"}' });
    } else if (pathname === '/api/admin/users' || pathname === '/api/admin/system/email-deliveries'
        || pathname === '/api/portal/admin/audit'
        || pathname === '/api/admin/role-assignments/requests') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    } else {
      businessRequests.push(pathname);
      await route.fulfill({ status: 403, contentType: 'application/json', body: '{}' });
    }
  });

  await page.reload();
  await expect(page.locator('.sidebar-nav .nav-item[data-module="admissions"]')).toBeHidden();
  await expect(page.locator('.sidebar-nav .nav-item[data-module="grades"]')).toBeHidden();
  expect(businessRequests).toEqual([]);
});
