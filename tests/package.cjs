const { _electron: electron } = require('playwright-core'),
  path = require('path'),
  fs = require('fs'),
  assert = require('node:assert/strict');
(async () => {
  let profile = fs.mkdtempSync(path.resolve('profile-'));
  const app = await electron.launch({
    executablePath: path.resolve('release/Cirra/Cirra.exe'),
    args: ['--user-data-dir=' + profile],
    env: { ...process.env, CIRRA_WINDOWED: 'yes' },
    timeout: 20000,
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(15000);
    p.on('pageerror', console.log);
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text());
    });
    console.log('Packaged', await app.evaluate(({ app }) => [app.isPackaged, app.getPath('userData')]));
    await p.locator('.tile').first().waitFor();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(1440, 900),
    );
    await p.waitForTimeout(1370);
    await p.screenshot({ path: 'Startup.png' });
    await p.waitForTimeout(1600);
    await p.screenshot({ path: 'Cirra.png' });
    await p.getByLabel('Dark appearance', { exact: true }).click();
    await p.waitForTimeout(700);
    await p.screenshot({ path: 'Night.png' });
    await p.getByLabel('Dark appearance', { exact: true }).click();
    await p.waitForTimeout(600);
    await p.locator('.quick button').first().click();
    await p.waitForTimeout(450);
    await p.screenshot({ path: 'themes.png' });
    await p.getByLabel('Close panel').click();
    await p.getByLabel('Search the web').fill('https://example.com/');
    await p.locator('.search button').click();
    let status;
    for (let i = 0; i < 60; i++) {
      status = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.getTitle(),
      );
      if (status === 'Example Domain') break;
      await p.waitForTimeout(200);
    }
    assert.equal(status, 'Example Domain');
    console.log('PASS packaged navigation');
    await p.locator('#address').click();
    await p.waitForTimeout(400);
    await p.screenshot({ path: 'navigation.png' });
    await p.locator('#address').press('Escape');
    await p.locator('aside [aria-label="Vault"]').click();
    await p.getByLabel('Site', { exact: true }).selectOption('https://example.com');
    await p.getByLabel('Notifications').check();
    await p.getByLabel('Close panel').click();
    await p.waitForTimeout(300);
    const permission = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].contentView.children[0].webContents.executeJavaScript(
          'Notification.permission',
        ),
      );
    assert.equal(await permission(), 'granted');
    await p.locator('aside [aria-label="Vault"]').click();
    await p.getByLabel('Site', { exact: true }).selectOption('https://example.com');
    await p.getByLabel('Notifications').uncheck();
    await p.getByLabel('Close panel').click();
    await p.waitForTimeout(300);
    assert.notEqual(await permission(), 'granted');
    console.log('PASS site permission grant and revocation');
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
