const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const adminScript = fs.readFileSync(
  path.join(__dirname, '../src/main/resources/static/js/admin-script.js'),
  'utf8',
);

test('role assignment view distinguishes portal account and role assignment identifiers', async () => {
  const elements = new Map();
  const assignments = [{
    id: 12,
    assignmentIdentifier: 'SEC-HQ-2026-0001',
    role: 'SECURITY_ADMIN',
    label: 'Security Administrator',
    scopeType: 'GLOBAL',
    scopeId: 0,
  }];
  const document = {
    addEventListener() {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, { addEventListener() {} });
      return elements.get(id);
    },
  };
  const context = {
    document,
    window: {},
    console,
    escapeHtml: value => String(value ?? ''),
    apiGet: async () => assignments,
  };

  vm.runInNewContext(adminScript, context, { filename: 'admin-script.js' });
  context.window._usersCache = [{
    id: 7,
    username: 'secadmin.alex',
    userIdentifier: 'MIT-U-2026-000007',
    role: 'SECURITY_ADMIN',
  }];
  elements.set('roleAssignmentWorkspace', { hidden: true });
  elements.set('roleGrantForm', { hidden: true });
  elements.set('roleAssignmentRole', { value: 'SECURITY_ADMIN' });
  elements.set('roleDepartmentScopeField', { hidden: false });
  elements.set('roleDepartmentScopeId', { required: true, disabled: false });
  elements.set('roleAssignmentScopeSummary', { textContent: '' });

  await context.openRoleAssignments(7);

  assert.equal(
    elements.get('roleAssignmentTargetTitle').textContent,
    'Role assignments for secadmin.alex · Portal Account ID: MIT-U-2026-000007',
  );
  assert.match(elements.get('activeRoleAssignments').innerHTML, /Role Assignment ID/);
  assert.match(elements.get('activeRoleAssignments').innerHTML, /SEC-HQ-2026-0001/);
  assert.match(elements.get('activeRoleAssignments').innerHTML, /Security Administrator/);
});
