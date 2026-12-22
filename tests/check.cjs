const { _electron: electron } = require('playwright-core'),
  http = require('http'),
  fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
const profile = fs.mkdtempSync(path.resolve('profile-'));
const server = http.createServer((req, res) => {
  if (req.url === '/test.txt') {
    res.writeHead(200, {
      'Content-Disposition': 'attachment; filename="cirra-test.txt"',
      'Content-Type': 'text/plain',
    });
    return res.end('Cirra test download');
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(
    '<title>Test ' +
      req.url +
      '</title><h1>Cirra</h1><a href="/two">Next</a> <a href="/test.txt">File</a><script>document.body.dataset.isolated=typeof window.cirra==="undefined"&&typeof require==="undefined"</script>',
  );
});
let app, p;
const expect = async (fn) => {
  for (let i = 0; i < 60; i++) {
    if (await fn()) return;
    await p.waitForTimeout(100);
  }
  throw Error('Timeout: ' + String(fn));
};
const click = (label) =>
  p
    .locator('[aria-label="' + label + '"]:visible')
    .first()
    .click();
const btn = (name) => p.getByRole('button', { name, exact: true }).first().click();
const address = async (value) => {
  let a = p.locator('#address');
  await a.fill(value);
  await a.press('Enter');
};
const call = (...args) => p.evaluate((args) => window.cirra.call(...args), args);
const data = async () => (await call('init')).state;
const visible = () =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].contentView.children.length);
const view = (script) =>
  app.evaluate(
    ({ BrowserWindow }, s) =>
      BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.executeJavaScript(s, true),
    script,
  );
async function launch() {
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, CIRRA_TEST_PROFILE: profile, CIRRA_WINDOWED: 'yes', CIRRA_TEST_LOCALE: 'en-US' },
    timeout: 45000,
  });
  app.process().stderr.on('data', (d) => {
    if (!/DevTools|Debugger|nodejs.org/.test(String(d))) console.log(String(d).slice(0, 400));
  });
  p = await app.firstWindow();
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => console.log('PAGE ERROR', e));
  await p.locator('#address').waitFor();
}
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const root = 'http://127.0.0.1:' + server.address().port;
  await launch();
  await btn('Add');
  await p.getByLabel('Name', { exact: true }).fill('Test site');
  await p.getByLabel('Website URL').fill(root);
  await btn('Save');
  assert.equal(await p.locator('.tile').count(), 11);
  await address(root + '/one');
  await expect(async () => (await view('document.title')) === 'Test /one');
  assert.equal(await view('document.body.dataset.isolated'), 'true');
  await view('localStorage.identity="first"');
  await view('document.querySelector("a").click()');
  await expect(async () => (await p.locator('#address').inputValue()) === root + '/two');
  await click('Back');
  await expect(async () => (await view('document.title')) === 'Test /one');
  await click('Forward');
  await expect(async () => (await view('document.title')) === 'Test /two');
  console.log('PASS page navigation, isolation and back/forward');
  await click('Bookmark page');
  await btn('Save');
  await click('Library');
  await p.getByText('Test /two', { exact: true }).last().waitFor();
  await click('Close panel');
  await click('New tab');
  await address(root + '/second');
  await expect(async () => (await view('document.title')) === 'Test /second');
  assert.equal(await view('localStorage.identity'), 'first');
  await p.locator('.tab').last().click({ button: 'right' });
  await btn('Pin tab');
  await p.locator('.pin').click({ button: 'right' });
  await btn('Duplicate');
  await expect(async () => (await visible()) === 1);
  await p.locator('.tab.active button').click();
  await click('Spaces');
  await p.locator('.info').filter({ hasText: 'Work' }).click();
  await address(root + '/work');
  await expect(async () => (await view('document.title')) === 'Test /work');
  assert.equal(await view('localStorage.identity'), undefined);
  console.log('PASS bookmarks, pinned and duplicated tabs, Space isolation');
  await click('Settings');
  await btn('Browser');
  await p.getByLabel('Ask where to save downloads').uncheck();
  await p.getByLabel('Search engine').selectOption('Bing');
  await click('Close panel');
  await app.evaluate(({ app }, dir) => app.setPath('downloads', dir), profile);
  await view('document.querySelectorAll("a")[1].click()');
  await expect(async () => fs.existsSync(path.join(profile, 'cirra-test.txt')));
  await click('Downloads');
  await p
    .getByText(/completed/)
    .first()
    .waitFor();
  await click('Close panel');
  console.log('PASS download and settings');
  await click('Home');
  await click('Background');
  await p.locator('.gallery button').nth(3).click();
  await click('Close panel');
  await click('Vault');
  await btn('Add password');
  await p.getByLabel('Username').fill('test');
  await btn('Generate');
  await btn('Save');
  await p.locator('[aria-label="Copy password"]').waitFor();
  const credentials = JSON.parse(fs.readFileSync(path.join(profile, 'vault.json'), 'utf8'));
  assert.ok(credentials[0].secret.length > 45 && !credentials[0].password);
  await click('Close panel');
  await click('History');
  await p.locator('.panel .info').first().waitFor();
  await click('Close panel');
  await click('Browser menu');
  const win = app.waitForEvent('window', { timeout: 6000 });
  await btn('New private window');
  const priv = await win;
  await priv.locator('#address').waitFor();
  await priv.locator('#address').fill(root + '/private');
  await priv.locator('#address').press('Enter');
  await expect(async () => (await view('document.title')) === 'Test /private');
  assert.equal(await view('localStorage.identity'), undefined);
  assert.equal((await priv.evaluate(() => window.cirra.call('init'))).state.spaces[0].history.length, 0);
  await priv.getByLabel('Close window').click();
  await app.close();
  await launch();
  const st = await data();
  assert.equal(st.spaces[1].theme, 3);
  assert.equal(st.engine, 'Bing');
  assert.equal(st.spaces[0].links.length, 10);
  assert.equal(st.spaces[0].library.length, 1);
  assert.ok(!fs.readFileSync(path.join(profile, 'profile.json'), 'utf8').includes('/private'));
  console.log('PASS history, private window, protected vault, persisted preferences and session');
  for (let section of [
    'Spaces',
    'Vault',
    'Library',
    'Insights',
    'History',
    'Downloads',
    'Extensions',
    'Settings',
  ]) {
    await click(section);
    await p
      .locator('.panel h2')
      .getByText(section, { exact: true })
      .or(p.locator('.panel h2').filter({ hasText: section }))
      .first()
      .waitFor();
    await click('Close panel');
  }
  console.log('PASS sidebar panels');
  try {
    let cities = await call('cities', 'Stockholm');
    let weather = await call('weather', cities[0].latitude, cities[0].longitude);
    console.log('Live weather', weather.temperature_2m);
  } catch (e) {
    console.log('Live weather unavailable', e.message.slice(0, 250));
  }
  await address('https://example.com/');
  await p.waitForTimeout(2500);
  console.log(
    'External page',
    await view('document.title'),
    await p.locator('.failure').allInnerTexts(),
  );
})()
  .catch(async (e) => {
    console.error(e);
    if (p && !p.isClosed()) {
      console.log((await p.locator('body').innerText()).slice(0, 500));
      await p.screenshot({ path: 'test-failure.png' });
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close();
    server.close();
  });
