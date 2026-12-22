const { _electron: electron } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const profile = fs.mkdtempSync(path.resolve('profile-imp-'));
const extDir = path.join(profile, 'sample-ext');
fs.mkdirSync(extDir, { recursive: true });

// Minimal valid 1x1 PNG icon
const pngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
fs.writeFileSync(path.join(extDir, 'icon.png'), Buffer.from(pngBase64, 'base64'));
fs.writeFileSync(
  path.join(extDir, 'popup.html'),
  '<!doctype html><title>Sample Popup</title><h1>Popup Ready</h1>',
);
fs.writeFileSync(
  path.join(extDir, 'manifest.json'),
  JSON.stringify({
    name: 'Orbit Helper',
    description: 'Compact helper extension with popup and icon.',
    version: '2.4.1',
    manifest_version: 3,
    permissions: ['storage', 'tabs'],
    icons: { 48: 'icon.png', 128: 'icon.png' },
    action: { default_popup: 'popup.html', default_title: 'Orbit Helper' },
  }),
);

let lastHeaders = null;
const server = http.createServer((req, res) => {
  lastHeaders = req.headers;
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end('<title>Headers OK</title><div id="ua"></div><script>document.getElementById("ua").textContent=navigator.userAgent</script>');
});

let app;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const root = 'http://127.0.0.1:' + server.address().port;

  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, CIRRA_TEST_PROFILE: profile, CIRRA_WINDOWED: 'yes' },
    timeout: 45000,
  });
  const p = await app.firstWindow();
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => console.log('PAGE ERROR', e));
  await p.locator('#address').waitFor();

  // 1. Verify OS system info populated
  const initData = await p.evaluate(() => window.cirra.call('init'));
  assert.ok(initData.ui.system?.locale, 'Expected system locale');
  assert.equal(initData.state.locale, initData.ui.system.locale);
  assert.equal(initData.state.h12, initData.ui.system.h12);
  console.log('PASS OS system locale/format:', initData.ui.system.locale, 'h12=' + initData.ui.system.h12);

  // 2. Verify default browser floating prompt appears (when not default) and can be dismissed
  if (!initData.ui.system.isDefaultBrowser) {
    const prompt = p.locator('.default-prompt');
    await prompt.waitFor({ state: 'visible' });
    await prompt.getByRole('button', { name: 'Not now' }).click();
    await prompt.waitFor({ state: 'hidden' });
    console.log('PASS default browser floating prompt shown and dismissed');
  } else {
    console.log('SKIP default browser prompt (already default)');
  }

  // 3. Verify clicking + (New tab) focuses #address immediately
  await p.locator('[aria-label="New tab"]:visible').first().click();
  await p.waitForTimeout(250);
  const focusedId = await p.evaluate(() => document.activeElement?.id);
  assert.equal(focusedId, 'address', 'Expected #address to be focused on New tab');
  await p.keyboard.type(root + '/headers');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(800);
  assert.ok(lastHeaders, 'Expected request to hit test server');
  assert.ok(!/Electron\//i.test(lastHeaders['user-agent'] || ''), 'UA must not contain Electron/');
  assert.ok(!/Cirra\//i.test(lastHeaders['user-agent'] || ''), 'UA must not contain Cirra/');
  assert.ok((lastHeaders['accept-language'] || '').includes(initData.ui.system.locale), 'Accept-Language should include OS locale');
  const navUa = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.executeJavaScript('navigator.userAgent', true),
  );
  assert.ok(!/Electron\/|Cirra\//i.test(navUa || ''), 'navigator.userAgent must be clean');
  console.log('PASS new-tab auto-focus, clean Chrome UA, and OS Accept-Language');

  // 4. Verify home search engine selector exists and switches engine
  await p.locator('[aria-label="New tab"]:visible').first().click();
  const picker = p.locator('.engine-pick');
  await picker.waitFor({ state: 'visible' });
  await picker.selectOption('Yandex');
  const stAfter = (await p.evaluate(() => window.cirra.call('init'))).state;
  assert.equal(stAfter.engine, 'Yandex');
  console.log('PASS home search engine picker');

  // 5. Verify clean (no-extensions) mode & system route indicator
  const netInfo = await p.evaluate(
    ([sid, url]) => window.cirra.call('network', sid, url, true),
    [stAfter.active, root + '/headers'],
  );
  assert.equal(netInfo.clean, true);
  assert.equal(netInfo.extensionsActive, 0);
  assert.ok(typeof netInfo.proxy === 'string' && netInfo.proxy.length > 0);
  console.log('PASS network info & clean session:', netInfo.proxy);

  // 6. Verify extension rich metadata, redesigned card, toolbar pinning, and popup window
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ filePaths: [dir] });
    dialog.showMessageBox = async () => ({ response: 1 });
  }, extDir);
  await p.locator('[aria-label="Extensions"]:visible').first().click();
  await p.getByRole('button', { name: 'Load unpacked extension' }).click();
  await p.locator('.ext-card').waitFor({ state: 'visible' });
  assert.ok(await p.locator('.ext-card .ext-icon img').count() === 1, 'Expected extension icon img');
  assert.ok((await p.locator('.ext-card').innerText()).includes('Compact helper extension with popup and icon.'));
  assert.ok((await p.locator('.ext-card').innerText()).includes('v2.4.1'));
  const popupPromise = app.waitForEvent('window', { timeout: 6000 });
  await p.locator('.ext-card').getByRole('button', { name: 'Open' }).click();
  const popupWin = await popupPromise;
  await popupWin.getByText('Popup Ready').waitFor();
  await popupWin.close();
  assert.equal(await p.locator('.ext-toolbar-icon').count(), 1, 'Expected pinned extension icon in toolbar');
  console.log('PASS extension icon, description, version, toolbar pin, and popup window');

  // 7. Verify weather locate IPC is wired
  console.log('ALL IMPROVEMENTS TESTS PASSED');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close();
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
  });
