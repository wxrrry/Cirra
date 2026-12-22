const { _electron: electron } = require('playwright-core'),
  fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
(async () => {
  const root = fs.mkdtempSync(path.resolve('profile-')),
    profile = path.join(root, 'Default'),
    folder = path.join(profile, 'Extensions', 'a'.repeat(32), '1.0.0_0');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(
    path.join(folder, 'manifest.json'),
    JSON.stringify({
      name: 'Test orbit',
      version: '1.0',
      manifest_version: 3,
      permissions: ['storage'],
    }),
  );
  fs.writeFileSync(
    path.join(profile, 'Preferences'),
    JSON.stringify({
      homepage: 'https://example.net/',
      intl: { accept_languages: 'ru-RU,en-US' },
      download: { prompt_for_download: false },
      unknown: 'ignore me',
    }),
  );
  fs.writeFileSync(
    path.join(profile, 'Bookmarks'),
    JSON.stringify({
      roots: {
        bar: {
          name: 'Projects',
          children: [
            { name: 'Home', url: 'https://example.org/' },
            { name: 'skip', url: 'file:///test' },
          ],
        },
      },
    }),
  );
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, CIRRA_TEST_PROFILE: root, CIRRA_WINDOWED: 'yes', CIRRA_TEST_LOCALE: 'en-US' },
    timeout: 30000,
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(12000);
    await app.evaluate(({ dialog }, dir) => {
      dialog.showOpenDialog = async () => ({ filePaths: [dir] });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, profile);
    await p.getByLabel('Settings', { exact: true }).click();
    await p.getByText('Import from another browser', { exact: true }).click();
    await p.getByText('Choose profile folder').click();
    await p.getByLabel('Replace these preferences').check();
    await p.locator('.panel label').filter({ hasText: 'Test orbit' }).locator('input').check();
    await p.getByText('Import selected').click();
    await p.locator('.report').waitFor();
    const data = await p.evaluate(() => window.cirra.call('init'));
    assert.equal(data.ui.extensions[0].name, 'Test orbit');
    assert.ok(data.ui.extensions[0].path.startsWith(path.join(root, 'Imported')));
    assert.equal(data.state.locale, 'ru-RU');
    assert.equal(data.state.askDownload, false);
    assert.equal(data.state.homepage, 'https://example.net/');
    assert.equal(data.state.unknown, undefined);
    assert.equal(data.state.spaces[0].library.length, 1);
    assert.equal(data.state.spaces[0].library[0].group, 'Projects');
    console.log('PASS profile settings, bookmarks and local extension copy');
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
