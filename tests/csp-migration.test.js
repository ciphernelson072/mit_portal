const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const staticRoot = path.join(__dirname, '../src/main/resources/static');

function listFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(file) : [file];
  });
}

test('static pages and generated markup contain no inline code or style attributes', () => {
  const files = listFiles(staticRoot).filter(file => /\.(html|js)$/.test(file));
  const sources = files.map(file => [file, fs.readFileSync(file, 'utf8')]);

  for (const [file, source] of sources) {
    for (const scriptTag of source.matchAll(/<script\b[^>]*>/gi)) {
      assert.match(scriptTag[0], /\bsrc\s*=/i, `${file} should load scripts externally`);
    }
    assert.doesNotMatch(source, /<style\b/i, `${file} should load styles externally`);
    assert.doesNotMatch(
      source,
      /\s(?:onclick|onchange|oninput|onsubmit|onfocus|onblur|onkeyup|onkeypress)\s*=/i,
      `${file} should use CSP action delegation instead of inline handlers`,
    );
    assert.doesNotMatch(source, /\sstyle\s*=/i, `${file} should use external CSS classes`);
  }
});

test('CSP action markup is restricted to registered handlers', () => {
  const authSource = fs.readFileSync(path.join(staticRoot, 'js/auth.js'), 'utf8');
  const allowlistMatch = authSource.match(/const CSP_ACTION_ALLOWLIST = new Set\((\[[\s\S]*?\])\);/);
  assert.ok(allowlistMatch, 'shared auth script should declare the action allowlist');
  const allowlist = new Set(JSON.parse(allowlistMatch[1]));
  const sources = listFiles(staticRoot)
    .filter(file => /\.(html|js)$/.test(file))
    .map(file => fs.readFileSync(file, 'utf8'));

  for (const source of sources) {
    for (const [, action] of source.matchAll(/data-csp-action=["']([^"'$]+)["']/g)) {
      assert.ok(allowlist.has(action), `CSP action "${action}" should be registered`);
    }
  }
});

test('CSP dispatcher resolves the argument sentinel used by rendered markup', () => {
  const authSource = fs.readFileSync(path.join(staticRoot, 'js/auth.js'), 'utf8');
  const listeners = new Map();
  const documentElement = {};
  class TestElement {
    constructor() {
      this.dataset = {
        cspAction: 'switchModule',
        cspEvent: 'click',
        cspArgs: encodeURIComponent(JSON.stringify(['grades', { $mitCspArg: 'element' }])),
      };
      this.parentElement = documentElement;
      this.value = 'selected';
      this.checked = true;
    }
  }
  const element = new TestElement();
  let received;
  const context = {
    Element: TestElement,
    URL,
    console,
    document: {
      documentElement,
      addEventListener: (type, listener) => listeners.set(type, listener),
      querySelector: () => null,
      createElement: () => ({ dataset: {} }),
      head: { appendChild() {} },
    },
    navigator: {},
    window: {
      location: { href: 'http://localhost/' },
      switchModule: (...args) => { received = args; },
      submitStudentReportApproval: (...args) => { received = args; },
      fetch: async () => ({}),
      setTimeout,
      clearTimeout,
    },
  };

  vm.runInNewContext(authSource, context);
  listeners.get('click')({ target: element, type: 'click', preventDefault() {} });

  assert.equal(received[0], 'grades');
  assert.strictEqual(received[1], element);

  element.dataset.cspAction = 'submitStudentReportApproval';
  element.dataset.cspEvent = 'submit';
  element.dataset.cspArgs = encodeURIComponent(JSON.stringify([{ $mitCspArg: 'event' }]));
  const submitEvent = {
    target: element,
    currentTarget: documentElement,
    type: 'submit',
    preventDefault() { this.defaultPrevented = true; },
  };
  listeners.get('submit')(submitEvent);

  assert.strictEqual(received[0].currentTarget, element);
  received[0].preventDefault();
  assert.equal(submitEvent.defaultPrevented, true);
});

test('CSP dispatcher blocks duplicate mutations and restores controls after success or failure', async () => {
  const authSource = fs.readFileSync(path.join(staticRoot, 'js/auth.js'), 'utf8');
  const listeners = new Map();
  const documentElement = {};
  class TestElement {
    constructor() {
      this.dataset = {
        cspAction: 'approveGrade',
        cspEvent: 'click',
        cspArgs: '%5B%5D',
      };
      this.parentElement = documentElement;
      this.disabled = false;
    }
  }
  const element = new TestElement();
  const errors = [];
  let actionCalls = 0;
  let actionResult;
  const context = {
    Element: TestElement,
    URL,
    console: { error: (...args) => errors.push(args) },
    document: {
      documentElement,
      addEventListener: (type, listener) => listeners.set(type, listener),
      querySelector: () => null,
      createElement: () => ({ dataset: {} }),
      head: { appendChild() {} },
    },
    navigator: {},
    window: {
      location: { href: 'http://localhost/' },
      approveGrade: () => {
        actionCalls += 1;
        return actionResult;
      },
      fetch: async () => ({}),
      setTimeout,
      clearTimeout,
    },
  };
  vm.runInNewContext(authSource, context);

  const dispatchClick = () => {
    const event = {
      target: element,
      type: 'click',
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };
    listeners.get('click')(event);
    return event;
  };
  const flushAction = () => new Promise(resolve => setImmediate(resolve));

  actionResult = Promise.resolve();
  dispatchClick();
  assert.equal(element.disabled, true);
  assert.equal(dispatchClick().defaultPrevented, true);
  assert.equal(actionCalls, 1);
  await flushAction();
  assert.equal(element.disabled, false);
  assert.equal(element.dataset.cspInFlight, undefined);

  actionResult = Promise.reject(new Error('approval failed'));
  dispatchClick();
  assert.equal(element.disabled, true);
  assert.equal(dispatchClick().defaultPrevented, true);
  assert.equal(actionCalls, 2);
  await flushAction();
  assert.equal(element.disabled, false);
  assert.equal(element.dataset.cspInFlight, undefined);
  assert.equal(errors.length, 1);
});

test('generated performance report uses its external stylesheet', () => {
  const monitor = fs.readFileSync(path.join(staticRoot, 'js/performance-monitor.js'), 'utf8');
  assert.match(monitor, /\/css\/performance-report\.css/);
  assert.ok(fs.existsSync(path.join(staticRoot, 'css/performance-report.css')));
});
