const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const authSource = fs.readFileSync(
  path.join(__dirname, '../src/main/resources/static/js/auth.js'),
  'utf8',
);

test('each state-changing API request obtains a fresh CSRF token', async () => {
  const csrfTokens = [];
  const requestTokens = [];
  const window = {
    location: { href: 'https://portal.example/account-security.html' },
    fetch: async (input, init = {}) => {
      const url = new URL(input, window.location.href);
      if (url.pathname === '/api/auth/csrf') {
        const token = `csrf-${csrfTokens.length + 1}`;
        csrfTokens.push(token);
        return Response.json({ token });
      }
      requestTokens.push(new Headers(init.headers).get('X-XSRF-TOKEN'));
      if (requestTokens.length === 1) {
        return Response.json({ message: 'Access denied' }, { status: 403 });
      }
      return Response.json({});
    },
    addEventListener() {},
    clearTimeout() {},
    setTimeout() {},
  };
  const document = {
    addEventListener() {},
    createElement: () => ({ dataset: {}, setAttribute() {} }),
    body: { append() {} },
    head: { appendChild() {} },
    querySelector: () => null,
  };
  const context = {
    URL,
    Request,
    FormData,
    Headers,
    Response,
    navigator: {},
    document,
    localStorage: {},
    window,
  };
  Object.defineProperty(context, 'fetch', { get: () => window.fetch });
  vm.runInNewContext(authSource, context, { filename: 'auth.js' });

  await assert.rejects(
    context.apiFetch('/auth/mfa/setup', { method: 'POST', body: '{}' }),
    /Access denied/,
  );
  await context.apiFetch('/auth/mfa/verify', { method: 'POST', body: '{}' });

  assert.deepEqual(csrfTokens, ['csrf-1', 'csrf-2']);
  assert.deepEqual(requestTokens, ['csrf-1', 'csrf-2']);
});

test('Security Administrator roles use their restricted recovery destination', () => {
  const window = {
    location: { href: 'https://portal.example/index.html' },
    addEventListener() {},
    clearTimeout() {},
    setTimeout() {},
    fetch: async () => Response.json({}),
  };
  const context = {
    URL,
    window,
    navigator: {},
    localStorage: {},
    document: {
      addEventListener() {},
      createElement: () => ({ dataset: {}, setAttribute() {} }),
      body: { append() {} },
      head: { appendChild() {} },
      querySelector: () => null,
    },
  };
  vm.runInNewContext(authSource, context, { filename: 'auth.js' });

  assert.equal(
    context.getPortalPageForRole('SECURITY_ADMIN'),
    'security-admin-recovery.html',
  );
  assert.equal(
    context.getLoginPageForRole('SECURITY_ADMIN'),
    'admin-login.html',
  );
});

test('a late refresh response cannot overwrite a newer active role selection', async () => {
  let resolveRefresh;
  const stored = new Map();
  const window = {
    location: { href: 'https://portal.example/operations.html' },
    fetch: () => new Promise(resolve => { resolveRefresh = resolve; }),
    addEventListener() {},
    clearTimeout() {},
    setTimeout() {},
  };
  const document = {
    addEventListener() {},
    createElement: () => ({ dataset: {}, setAttribute() {} }),
    body: { append() {} },
    head: { appendChild() {} },
    querySelector: () => null,
  };
  const context = {
    URL,
    Request,
    FormData,
    Headers,
    Response,
    navigator: {},
    document,
    localStorage: {
      getItem: key => stored.get(key) || null,
      setItem: (key, value) => stored.set(key, String(value)),
      removeItem: key => stored.delete(key),
    },
    window,
  };
  Object.defineProperty(context, 'fetch', { get: () => window.fetch });
  vm.runInNewContext(authSource, context, { filename: 'auth.js' });

  const refresh = context.attemptRefresh();
  context.setSession('BURSAR', 'staff-user', false, 42);
  resolveRefresh(Response.json({
    role: 'HOD',
    username: 'staff-user',
    activeRoleAssignmentId: 7,
  }));
  await refresh;

  assert.equal(stored.get('mitRole'), 'BURSAR');
  assert.equal(stored.get('mitActiveRoleAssignmentId'), '42');
});
