const { _electron: electron } = require('playwright-core'),
  path = require('path'),
  fs = require('fs'),
  assert = require('node:assert/strict');
(async () => {
  let profile = fs.mkdtempSync(path.resolve('profile-'));
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, CIRRA_TEST_PROFILE: profile, CIRRA_WINDOWED: 'yes', CIRRA_TEST_LOCALE: 'en-US' },
    timeout: 20000,
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(12000);
    p.on('pageerror', console.log);
    const click = (label) =>
      p
        .locator('[aria-label="' + label + '"]:visible')
        .first()
        .click();
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click();
    const state = () => p.evaluate(async () => (await window.cirra.call('init')).state);
    const sel = () => p.locator('.tile');
    await sel().first().waitFor();
    await sel().first().dragTo(sel().nth(2));
    assert.equal((await state()).spaces[0].links[2].name, 'YouTube');
    await sel().first().click({ button: 'right' });
    await btn('Edit shortcut');
    await p.getByLabel('Group name').fill('Study');
    await btn('Save');
    assert.equal(await sel().count(), 2);
    console.log('PASS shortcut dragging and groups');
    await click('New tab');
    await click('New tab');
    let before = (await state()).spaces[0].tabs;
    await p.evaluate(() => {
      window.dropped = new Promise((resolve) =>
        document.addEventListener('dragend', () => resolve(true), { once: true }),
      );
    });
    await p.locator('.tab').last().dragTo(p.locator('.tab').first());
    await p.evaluate(() => window.dropped);
    assert.equal((await state()).spaces[0].tabs[0].id, before[2].id);
    await p.locator('.tab').last().click({ button: 'right' });
    await btn('Group tab…');
    await p.getByLabel('Group name').fill('Work');
    await btn('Save');
    assert.equal((await state()).spaces[0].tabs[2].group, 'Work');
    console.log('PASS tab dragging and groups');
    await click('Background');
    await btn('Custom theme');
    await p.getByLabel('Name', { exact: true }).fill('Winter');
    await btn('Save');
    await click('Close panel');
    assert.equal((await state()).spaces[0].theme, 6);
    await click('Spaces');
    await btn('New Space');
    await p.getByLabel('Name', { exact: true }).fill('Design');
    await btn('Save');
    assert.equal((await state()).spaces.length, 4);
    await click('Spaces');
    await p.locator('[aria-label="Duplicate space"]').last().click();
    assert.equal((await state()).spaces.length, 5);
    await p.locator('[aria-label="Delete space"]').last().click();
    await p.locator('.dialog .primary').click();
    await click('Close panel');
    console.log('PASS custom theme, create, duplicate and delete Spaces');
    const folder = path.join(profile, 'extension');
    fs.mkdirSync(folder);
    fs.writeFileSync(
      path.join(folder, 'manifest.json'),
      JSON.stringify({
        name: 'Cirra test extension',
        version: '1.0',
        manifest_version: 3,
        permissions: ['storage'],
      }),
    );
    const bookmarks = path.join(profile, 'bookmarks.html');
    fs.writeFileSync(
      bookmarks,
      '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><A HREF="https://example.com/">Test Link</A></DL>',
    );
    await app.evaluate(
      ({ dialog }, [dir, b]) => {
        dialog.showOpenDialog = async (w, o) => ({
          filePaths: [o.properties[0] === 'openDirectory' ? dir : b],
        });
        dialog.showMessageBox = async () => ({ response: 1 });
        dialog.showSaveDialog = async () => ({ filePath: b + '.export' });
      },
      [folder, bookmarks],
    );
    await click('Extensions');
    await btn('Load unpacked extension');
    await btn('Disable');
    await btn('Enable');
    await click('Remove extension');
    await p.getByText('No extensions in this Space.').waitFor();
    console.log('PASS extension install, disable, enable and remove');
    await click('Library');
    await btn('Import');
    await p.getByText('Test Link').first().waitFor();
    await btn('Export');
    await p.waitForTimeout(300);
    assert.ok(fs.readFileSync(bookmarks + '.export', 'utf8').includes('https://example.com/'));
    console.log('PASS HTML bookmark import and export');
    await click('Close panel');
    await p.locator('.search input').fill('example query for browser test');
    await p.locator('.search input').press('Enter');
    await p.waitForTimeout(500);
    assert.ok((await p.locator('#address').inputValue()).includes('google.com/search?q=example'));
    console.log('PASS address resolution and search');
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
