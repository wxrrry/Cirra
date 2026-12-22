const { chromium } = require('playwright-core');
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http');
const assert = require('node:assert/strict');
const migration = require('../desktop/migration.cjs');
const fallback = require('../desktop/core-fallback.cjs');
// Optional integration test. Only use a fresh, isolated directory and local pages.
(async () => {
  const root = fs.mkdtempSync(path.resolve('profile-edge-'));
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end('<title>Edge fixture</title>Example');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    const context = await chromium.launchPersistentContext(root, {
      channel: 'msedge',
      headless: true,
      args: ['--no-first-run', '--disable-sync', '--disable-background-networking'],
    });
    try {
      const first = context.pages()[0] || (await context.newPage());
      await first.goto(url + '/first');
      await first.goto(url + '/current');
      const second = await context.newPage();
      await second.goto(url + '/second');
      await second.waitForTimeout(3200);
    } finally {
      await context.close();
    }
    const dir = path.join(root, 'Default');
    const info = fallback.call(root, 'inspect', dir);
    const { transfer, preview } = migration.scan(dir, info, 'test');
    console.log({ history: preview.historyCount, tabs: preview.tabsCount, warnings: preview.warnings });
    assert.ok(transfer.history.some((e) => e.url === url + '/first'));
    assert.ok(transfer.tabs.some((e) => e.url === url + '/current'));
    assert.ok(transfer.tabs.some((e) => e.url === url + '/second'));
    assert.ok(!transfer.tabs.some((e) => e.url === url + '/first'));
    console.log('PASS isolated Microsoft Edge session and history');
  } finally {
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
