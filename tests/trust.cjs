const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { createHash } = require('node:crypto');
const { _electron: electron } = require('playwright-core');
const login = require('../desktop/signin.cjs');
const integrity = require('../desktop/update-integrity.cjs');
const root = fs.mkdtempSync(path.resolve('profile-trust-'));
async function localTests() {
  const v = {};
  assert.equal(
    login.remember(v, 'https://video.example.org/watch?movie=1').loginSource,
    'https://video.example.org',
  );
  assert.equal(
    login.remember(v, 'https://accounts.google.com/signin?continue=x').loginSource,
    'https://video.example.org',
  );
  assert.equal(
    login.externalTarget(v.loginSource, 'win32', true),
    'microsoft-edge:https://video.example.org/',
  );
  assert.equal(
    login.remember({}, 'https://accounts.google.com/').loginSource,
    'https://accounts.google.com',
  );
  assert.equal(login.accountPage('https://accounts.google.com.fake.test/'), false);
  for (const value of [
    'javascript:alert(1)',
    'file:///C:/test',
    'http://test.com',
    'https://foo@example.com',
    'https://test.com/oauth?code=private',
    'https://test.com/#auth',
    'https://test.com:447',
  ])
    assert.throws(() => login.externalTarget(value, 'win32', false));
  assert.throws(() => login.externalTarget('https://example.com', 'darwin', true));
  const data = Buffer.from('fixture');
  const url = 'https://github.com/wxrrry/Cirra/releases/download/v9.0.0/Cirra-Setup-x64.exe';
  const meta = {
    available: true,
    tag: 'v9.0.0',
    downloadUrl: url,
    digest: 'sha256:' + createHash('sha256').update(data).digest('hex'),
    size: data.length,
  };
  const asset = integrity.releaseAsset(meta, url, 'win32');
  for (const bad of [{ digest: '' }, { size: 0 }, { available: false }, { tag: 'v8.0.0' }])
    assert.throws(() => integrity.releaseAsset({ ...meta, ...bad }, url, 'win32'));
  assert.throws(() => integrity.releaseAsset(meta, url + '?x', 'win32'));
  const file = path.join(root, 'payload.bin');
  for (const buf of [Buffer.from('altered'), Buffer.from('truncated'), Buffer.from('x')]) {
    await assert.rejects(integrity.download([buf], asset, file, () => {}));
    assert.equal(fs.existsSync(file), false);
  }
  await integrity.download([data], asset, file, () => {});
  assert.deepEqual(fs.readFileSync(file), data);
  await assert.rejects(integrity.download([data], asset, file, () => {}));
  assert.deepEqual(fs.readFileSync(file), data);
  if (process.platform === 'win32') assert.equal(await integrity.samePublisher(file, file), false);
  console.log('PASS origin validation, manifest and download integrity, unsigned installer guard');
}
(async () => {
  await localTests();
  const opts = {
    args: ['.'],
    env: {
      ...process.env,
      CIRRA_TEST_PROFILE: root,
      CIRRA_WINDOWED: 'yes',
      CIRRA_TEST_LOCALE: 'en-US',
    },
    timeout: 45000,
  };
  if (process.argv[2]) {
    opts.executablePath = path.resolve(process.argv[2]);
    opts.args = ['--user-data-dir=' + root];
  }
  const app = await electron.launch(opts);
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(14000);
    p.on('pageerror', (e) => console.log('Page error', e.message));
    await p.locator('#address').waitFor();
    const init = await p.evaluate(() => window.cirra.call('init'));
    const ru = init.state.locale.startsWith('ru');
    const button = (name) => p.getByRole('button', { name, exact: true }).first();
    const label = ru ? 'Вход через Google' : 'Google sign-in';
    await app.evaluate(({ session, shell }, sid) => {
      const ses = session.fromPartition('persist:cirra-' + sid);
      globalThis.external = [];
      shell.openExternal = async (target) => {
        globalThis.external.push(target);
      };
      ses.protocol.handle(
        'https',
        (req) =>
          new Response(
            '<!doctype html><title>Fixture</title><a href="https://accounts.google.com/signin?state=test">Sign in</a>',
            { headers: { 'Content-Type': 'text/html' } },
          ),
      );
    }, init.state.active);
    async function visit(url) {
      await p.locator('#address').fill(url);
      await p.locator('#address').press('Enter');
    }
    await visit('https://example.org/private?item=2');
    await p.waitForFunction(() =>
      document.querySelector('.tab.active')?.textContent.includes('Fixture'),
    );
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript(
        "document.querySelector('a').click()",
      ),
    );
    await button(label).click();
    assert.equal(await p.locator('.account-origin').innerText(), 'https://example.org');
    await assert.rejects(
      p.evaluate(
        (id) => window.cirra.call('openSite', id, 'https://other.example'),
        init.state.spaces[0].current,
      ),
    );
    if (process.env.CIRRA_LOGIN_SHOT) {
      await p.waitForTimeout(330);
      await p.locator('.panel.SignIn').screenshot({ path: process.env.CIRRA_LOGIN_SHOT });
    }
    if (process.platform === 'win32') {
      const launch = button(ru ? 'Открыть в Microsoft Edge' : 'Open in Microsoft Edge');
      await launch.click();
      await p.locator('.panel.SignIn').waitFor({ state: 'hidden' });
      assert.deepEqual(await app.evaluate(() => globalThis.external), [
        'microsoft-edge:https://example.org/',
      ]);
      await button(ru ? 'Новая вкладка' : 'New tab').click();
      await visit('https://accounts.google.com/?state=test');
      await button(label).click();
      assert.equal(await p.locator('.account-origin').innerText(), 'https://accounts.google.com');
      await launch.click();
      await p.locator('.panel.SignIn').waitFor({ state: 'hidden' });
      assert.deepEqual(await app.evaluate(() => globalThis.external), [
        'microsoft-edge:https://example.org/',
        'microsoft-edge:https://accounts.google.com/',
      ]);
      await button(ru ? 'Новая вкладка' : 'New tab').click();
      await visit('https://store.example.org/cart?test=true');
      await p.waitForFunction(() =>
        document.querySelector('.tab.active')?.textContent.includes('Fixture'),
      );
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript(
          "document.querySelector('a').target='_blank';document.querySelector('a').click()",
        ),
      );
      await button(label).click();
      assert.equal(await p.locator('.account-origin').innerText(), 'https://store.example.org');
      await launch.click();
      await p.locator('.panel.SignIn').waitFor({ state: 'hidden' });
      assert.equal(
        await app.evaluate(() => globalThis.external.at(-1)),
        'microsoft-edge:https://store.example.org/',
      );
      console.log('PASS separate sign-in window keeps the requesting origin');
    }
    console.log(
      'PASS local Google sign-in fixture: direct and third-party, no account parameters forwarded',
    );
  } finally {
    await app.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
