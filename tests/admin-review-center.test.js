const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const adminScript = fs.readFileSync(
  path.join(__dirname, '../src/main/resources/static/js/admin-script.js'),
  'utf8',
);
const dashboardHtml = fs.readFileSync(
  path.join(__dirname, '../src/main/resources/static/admin-dashboard.html'),
  'utf8',
);
const authScript = fs.readFileSync(
  path.join(__dirname, '../src/main/resources/static/js/auth.js'),
  'utf8',
);

function createReviewCenterContext({ requests, error } = {}) {
  const elements = new Map();
  const apiCalls = [];
  const ids = [
    'reviewCenterItems',
    'reviewCenterStatus',
    'reviewCenterPendingCount',
    'reviewCenterOldestAge',
    'reviewCenterNavCount',
  ];
  ids.forEach(id => elements.set(id, { textContent: '', innerHTML: '' }));

  const context = {
    document: {
      addEventListener() {},
      getElementById: id => elements.get(id) || null,
    },
    window: { scrollTo() {} },
    console,
    escapeHtml: value => String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;'),
    apiGet: async pathValue => {
      apiCalls.push(pathValue);
      if (error) throw new Error(error);
      if (pathValue === '/admin/role-assignments/requests') return requests;
      throw new Error(`Unexpected API request: ${pathValue}`);
    },
  };
  vm.createContext(context);
  vm.runInContext(adminScript, context, { filename: 'admin-script.js' });
  return { context, elements, apiCalls };
}

test('Review Center appears for System Administrators while preserving their existing module boundary', () => {
  assert.match(dashboardHtml, /data-module="review-center"/);
  assert.match(dashboardHtml, /id="review-centerModule"/);
  assert.match(adminScript, /new Set\(\['dashboard', 'review-center', 'users', 'settings'\]\)/);
  assert.match(authScript, /"loadAdminReviewCenter"/);
  assert.match(adminScript, /loadSystemAdministratorDashboard\(\)[\s\S]*loadAdminReviewCenter\(\)/);
});

test('Review Center displays pending role changes oldest-first without decision controls', async () => {
  const { context, elements, apiCalls } = createReviewCenterContext({
    requests: [
      {
        id: 8,
        username: 'newer',
        action: 'GRANT',
        role: 'HOD',
        scopeType: 'DEPARTMENT',
        scopeId: 2,
        proposedBy: 'admin-b',
        status: 'PENDING',
        proposedAt: '2025-02-02T10:00:00',
      },
      {
        id: 3,
        username: '<script>oldest</script>',
        action: 'PROVISION',
        role: 'BURSAR',
        scopeType: 'GLOBAL',
        proposedBy: 'admin-a',
        status: 'PENDING',
        proposedAt: '2025-02-01T10:00:00',
      },
      {
        id: 10,
        username: 'undated',
        action: 'REVOKE',
        role: 'HOD',
        proposedBy: 'admin-c',
        status: 'PENDING',
      },
    ],
  });
  vm.runInContext('isSystemAdministrator = true', context);

  await context.loadAdminReviewCenter();

  const rendered = elements.get('reviewCenterItems').innerHTML;
  assert.deepEqual(apiCalls, ['/admin/role-assignments/requests']);
  assert.equal(elements.get('reviewCenterPendingCount').textContent, '3');
  assert.equal(elements.get('reviewCenterNavCount').textContent, '3');
  assert.match(elements.get('reviewCenterOldestAge').textContent, /^\d+ days? ago$/);
  assert.ok(rendered.indexOf('oldest') < rendered.indexOf('newer'));
  assert.ok(rendered.indexOf('newer') < rendered.indexOf('undated'));
  assert.match(rendered, /<th>Age<\/th>/);
  assert.match(rendered, /&lt;script&gt;oldest&lt;\/script&gt;/);
  assert.doesNotMatch(rendered, /data-csp-action="(?:approveRoleAssignmentChange|rejectRoleAssignmentChange)"/);
});

test('Review Center displays an explicit empty state', async () => {
  const { context, elements } = createReviewCenterContext({ requests: [] });
  vm.runInContext('isSystemAdministrator = true', context);

  await context.loadAdminReviewCenter();

  assert.equal(elements.get('reviewCenterPendingCount').textContent, '0');
  assert.equal(elements.get('reviewCenterOldestAge').textContent, '—');
  assert.match(elements.get('reviewCenterStatus').textContent, /No pending role-change requests/);
  assert.match(elements.get('reviewCenterItems').innerHTML, /No pending role-change requests/);
});

test('Review Center surfaces read failures and blocks non-System Administrators', async () => {
  const failed = createReviewCenterContext({ error: 'Request denied' });
  vm.runInContext('isSystemAdministrator = true', failed.context);
  await failed.context.loadAdminReviewCenter();
  assert.equal(failed.elements.get('reviewCenterStatus').textContent, 'Request denied');
  assert.equal(failed.elements.get('reviewCenterNavCount').textContent, '!');

  const blocked = createReviewCenterContext({ requests: [] });
  await blocked.context.loadAdminReviewCenter();
  assert.deepEqual(blocked.apiCalls, []);
  assert.match(blocked.elements.get('reviewCenterStatus').textContent, /only to System Administrators/);
});
