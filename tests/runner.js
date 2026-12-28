// A tiny test runner for tests/index.html. Results are shown on the page.
(function (App) {
  'use strict';

  const groups = [];

  /** Registers a named group of tests: { 'what it checks': (assert) => { ... } }. */
  function group(name, tests) {
    groups.push({ name, tests });
  }

  /** The checks available to each test. Values are compared as JSON. */
  const assert = {
    equal(actual, expected) {
      const [actualText, expectedText] = [actual, expected].map((value) => JSON.stringify(value));
      if (actualText !== expectedText) throw new Error(`expected ${expectedText}, got ${actualText}`);
    },
    close(actual, expected) {
      if (!(Math.abs(actual - expected) < 1e-9)) throw new Error(`expected about ${expected}, got ${actual}`);
    },
    ok(value) {
      if (!value) throw new Error(`expected a truthy value, got ${JSON.stringify(value)}`);
    },
  };

  /** Runs one test and adds a line to the page. Resolves to true when it passes. */
  async function runTest(name, test, list) {
    const line = document.createElement('li');
    list.append(line);
    try {
      await test(assert);
      line.textContent = `Pass: ${name}`;
      return true;
    } catch (error) {
      line.textContent = `FAIL: ${name}: ${error.message}`;
      line.className = 'failed';
      return false;
    }
  }

  /** Runs every group and shows the total. */
  async function run() {
    const results = [];
    for (const { name, tests } of groups) {
      const heading = document.createElement('h2');
      const list = document.createElement('ul');
      heading.textContent = name;
      document.body.append(heading, list);
      for (const [testName, test] of Object.entries(tests)) {
        results.push(await runTest(testName, test, list));
      }
    }
    const failed = results.filter((passed) => !passed).length;
    document.querySelector('#result').textContent = failed
      ? `${failed} of ${results.length} tests failed`
      : `All ${results.length} tests passed`;
  }

  App.tests = { group, run };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
