const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const adminScript = fs.readFileSync(
  path.join(__dirname, '../src/main/resources/static/js/admin-script.js'),
  'utf8',
);

function createContext(apiGet) {
  const elements = new Map();
  const elementIds = [
    'pendingActionsList',
    'pendingTaskCount',
    'pendingActionsRefreshButton',
    'admissionsNavCount',
    'requestNavCount',
  ];

  elementIds.forEach(id => elements.set(id, {
    attributes: {},
    disabled: false,
    innerHTML: '',
    textContent: '',
    addEventListener() {},
    setAttribute(name, value) { this.attributes[name] = value; },
  }));

  const context = {
    document: {
      addEventListener() {},
      getElementById(id) { return elements.get(id) || null; },
    },
    window: {},
    console,
    apiGet,
    escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]);
    },
  };

  vm.runInNewContext(adminScript, context, { filename: 'admin-script.js' });
  return { context, elements };
}

function createDashboardContext(apiGet) {
  const elements = new Map();
  const statValues = Array.from({ length: 4 }, () => ({ textContent: 'waiting' }));
  const recentStudents = { innerHTML: '' };
  const elementIds = [
    'pendingActionsList',
    'pendingTaskCount',
    'pendingActionsRefreshButton',
    'studentNavCount',
    'staffNavCount',
    'courseNavCount',
  ];

  elementIds.forEach(id => elements.set(id, {
    attributes: {},
    disabled: false,
    innerHTML: '',
    textContent: '',
    addEventListener() {},
    setAttribute(name, value) { this.attributes[name] = value; },
  }));

  const context = {
    document: {
      addEventListener() {},
      getElementById(id) { return elements.get(id) || null; },
      querySelector(selector) {
        return selector === '#dashboardModule .card .table tbody' ? recentStudents : null;
      },
      querySelectorAll(selector) {
        return selector === '#dashboardModule .stat-value' ? statValues : [];
      },
    },
    window: {},
    console,
    apiGet,
    escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]);
    },
  };

  vm.runInNewContext(adminScript, context, { filename: 'admin-script.js' });
  return { context, elements, statValues };
}

function queueApi({ failPath } = {}) {
  return async requestPath => {
    if (requestPath === failPath) throw new Error('Queue source unavailable');
    if (requestPath === '/admin/grades/pending') {
      return [{ id: 11, courseCode: 'BIO101', courseName: 'Biology', status: 'PENDING', deadline: '2026-03-10' }];
    }
    if (requestPath === '/admissions/applications?status=SUBMITTED') return [];
    if (requestPath === '/admissions/applications?status=UNDER_REVIEW') {
      return [{
        id: 21,
        applicationNumber: 'APP-21',
        applicantName: 'Amina Applicant',
        programName: 'Information Technology',
        status: 'UNDER_REVIEW',
        submittedAt: '2026-02-01T10:00:00',
      }];
    }
    if (requestPath === '/finance/payments/attempts/pending') {
      return [{ id: 31, studentId: 7, providerReference: 'PAY-31', status: 'PENDING', createdAt: '2026-02-02T10:00:00' }];
    }
    if (requestPath === '/attendance/disputes/admin') {
      return [
        { id: 41, studentName: 'Student One', courseName: 'Physics', status: 'OPEN', createdAt: '2026-02-03T10:00:00' },
        { id: 42, status: 'APPROVED' },
      ];
    }
    if (requestPath === '/admin/grade-appeals') {
      return [
        { id: 51, studentName: 'Student Two', courseCode: 'CSC101', status: 'READY_FOR_DECISION', submittedAt: '2026-02-04T10:00:00' },
        { id: 52, status: 'APPROVED' },
      ];
    }
    if (requestPath === '/student/requests/admin') {
      return [
        { id: 61, subject: '<script>bad()</script>', requesterName: 'Student Three', assigneeUsername: 'admin2', status: 'IN_PROGRESS', createdAt: '2026-02-05T10:00:00' },
        { id: 62, status: 'COMPLETED' },
      ];
    }
    if (requestPath === '/hr/leave/pending') {
      return [{
        id: 71,
        staff: { fullName: 'Morgan Staff' },
        startDate: '2026-03-10',
        endDate: '2026-03-12',
        status: 'PENDING',
        createdAt: '2026-02-06T10:00:00',
      }];
    }
    if (requestPath === '/finance/refunds') {
      return [{
        id: 81,
        paymentAttemptId: 31,
        amount: 125000,
        processedBy: 'finance1',
        status: 'PENDING',
        createdAt: '2026-02-07T10:00:00',
      }];
    }
    throw new Error(`Unexpected API request: ${requestPath}`);
  };
}

test('action queue lists individual open work with owner, recorded dates, status, and safe review links', async () => {
  const state = createContext(queueApi());

  await state.context.loadPendingActions();

  const list = state.elements.get('pendingActionsList');
  const count = state.elements.get('pendingTaskCount');
  const refresh = state.elements.get('pendingActionsRefreshButton');
  assert.equal(count.textContent, '8');
  assert.match(list.innerHTML, /Grade approvals team/);
  assert.match(list.innerHTML, /Admissions team/);
  assert.match(list.innerHTML, /Finance team/);
  assert.match(list.innerHTML, /Attendance team/);
  assert.match(list.innerHTML, /Grade appeals team/);
  assert.match(list.innerHTML, /Service desk · admin2/);
  assert.match(list.innerHTML, /Human resources team/);
  assert.match(list.innerHTML, /independent reviewer required/);
  assert.match(list.innerHTML, /2026-03-10/);
  assert.match(list.innerHTML, /No deadline set/);
  assert.match(list.innerHTML, /READY_FOR_DECISION/);
  assert.match(list.innerHTML, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.doesNotMatch(list.innerHTML, /<script>/);
  assert.equal((list.innerHTML.match(/data-csp-action="switchModule"/g) || []).length, 8);
  assert.doesNotMatch(list.innerHTML, />\s*(Approve|Reject)\s*</);
  assert.equal(list.attributes['aria-busy'], 'false');
  assert.equal(refresh.disabled, false);
  assert.equal(refresh.textContent, 'Refresh queue');
});

test('role-aware queue reads are limited to sources allowed for the active authority', async () => {
  const cases = [
    {
      label: 'HOD',
      authorities: ['HOD'],
      expected: ['/admin/grades/pending'],
    },
    {
      label: 'grade approval permission',
      authorities: ['PERM_GRADE_APPROVAL'],
      expected: ['/admin/grades/pending'],
    },
    {
      label: 'admissions officer',
      authorities: ['ADMISSIONS_OFFICER'],
      expected: [
        '/admissions/applications?status=SUBMITTED',
        '/admissions/applications?status=UNDER_REVIEW',
      ],
    },
    {
      label: 'admissions review permission',
      authorities: ['PERM_ADMISSIONS_REVIEW'],
      expected: [
        '/admissions/applications?status=SUBMITTED',
        '/admissions/applications?status=UNDER_REVIEW',
      ],
    },
    {
      label: 'bursar',
      authorities: ['BURSAR'],
      expected: ['/finance/payments/attempts/pending', '/finance/refunds'],
    },
    {
      label: 'payment confirmation permission',
      authorities: ['PERM_FINANCE_PAYMENT_CONFIRM'],
      expected: ['/finance/payments/attempts/pending'],
    },
    {
      label: 'refund permission',
      authorities: ['PERM_FINANCE_REFUND'],
      expected: ['/finance/refunds'],
    },
    {
      label: 'teacher',
      authorities: ['TEACHER'],
      expected: ['/attendance/disputes/admin'],
    },
    {
      label: 'attendance permission',
      authorities: ['PERM_ATTENDANCE_MANAGE'],
      expected: ['/attendance/disputes/admin'],
    },
    {
      label: 'admin',
      authorities: ['ADMIN'],
      expected: ['/admin/grade-appeals', '/student/requests/admin', '/hr/leave/pending'],
    },
    {
      label: 'service request permission',
      authorities: ['PERM_SERVICE_REQUEST_MANAGE'],
      expected: ['/admin/grade-appeals', '/student/requests/admin'],
    },
    {
      label: 'HR management permission',
      authorities: ['PERM_HR_MANAGE'],
      expected: ['/hr/leave/pending'],
    },
    {
      label: 'student',
      authorities: ['STUDENT'],
      expected: [],
    },
  ];

  for (const testCase of cases) {
    const requestPaths = [];
    const sourceApi = queueApi();
    const state = createContext(async requestPath => {
      requestPaths.push(requestPath);
      if (requestPath === '/auth/authorities') return testCase.authorities;
      return sourceApi(requestPath);
    });

    await state.context.loadPendingActions();

    assert.deepEqual(
      requestPaths.filter(requestPath => requestPath !== '/auth/authorities').sort(),
      [...testCase.expected].sort(),
      `${testCase.label} should only request its permitted queue sources`,
    );
  }
});

test('action queue reports failed sources while retaining the records that loaded', async () => {
  const state = createContext(queueApi({ failPath: '/attendance/disputes/admin' }));

  await state.context.loadPendingActions();

  assert.equal(state.elements.get('pendingTaskCount').textContent, '7 · partial');
  assert.match(state.elements.get('pendingActionsList').innerHTML, /Partial queue data/);
  assert.match(state.elements.get('pendingActionsList').innerHTML, /attendance disputes/);
  assert.match(state.elements.get('pendingActionsList').innerHTML, /role="alert"/);
  assert.match(state.elements.get('pendingActionsList').innerHTML, /Application APP-21/);
});

test('queue refresh prevents overlapping duplicate requests', async () => {
  let releaseGrades;
  const pendingGrades = new Promise(resolve => { releaseGrades = resolve; });
  let gradeRequestCount = 0;
  const apiGet = async requestPath => {
    if (requestPath === '/admin/grades/pending') {
      gradeRequestCount += 1;
      return pendingGrades;
    }
    return queueApi()(requestPath);
  };
  const state = createContext(apiGet);

  const firstRefresh = state.context.loadPendingActions();
  await Promise.resolve();
  await state.context.loadPendingActions();

  assert.equal(gradeRequestCount, 1);
  assert.equal(state.elements.get('pendingActionsRefreshButton').disabled, true);

  releaseGrades([]);
  await firstRefresh;
  assert.equal(state.elements.get('pendingActionsRefreshButton').disabled, false);
});

test('dashboard renders metrics and action queue before the system status probe finishes', async () => {
  let releaseStatus;
  const pendingStatus = new Promise(resolve => { releaseStatus = resolve; });
  const apiGet = async requestPath => {
    if (requestPath === '/v1/health') return { status: 'ok' };
    if (requestPath === '/admin/system/status') return pendingStatus;
    if (requestPath === '/admin/statistics') return {};
    if (requestPath === '/admin/dashboard') {
      return { totalStudents: 5, totalTeachers: 2, totalCourses: 1, totalRevenue: 100 };
    }
    if (requestPath === '/admin/system/email-deliveries') return [];
    if (requestPath === '/auth/authorities') return [];
    if (requestPath === '/admin/students?size=5&sort=id,desc') return { content: [] };
    throw new Error(`Unexpected API request: ${requestPath}`);
  };
  const state = createDashboardContext(apiGet);

  const dashboardLoad = state.context.loadDashboard();
  await new Promise(resolve => setImmediate(resolve));
  const studentsRenderedBeforeStatus = String(state.statValues[0].textContent);
  const queueRenderedBeforeStatus = state.elements.get('pendingTaskCount').textContent;

  releaseStatus({});
  await dashboardLoad;

  assert.equal(studentsRenderedBeforeStatus, '5');
  assert.equal(queueRenderedBeforeStatus, '0');
});
