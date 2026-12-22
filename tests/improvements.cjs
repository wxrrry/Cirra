const { _electron: electron } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');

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

// Fake Chromium profile with History SQLite, Top Sites SQLite, Sessions/Tabs_* + CSV passwords
const mockChrome = path.join(profile, 'mock-chrome');
fs.mkdirSync(path.join(mockChrome, 'Sessions'), { recursive: true });
fs.writeFileSync(path.join(mockChrome, 'Preferences'), JSON.stringify({}));
const histDb = new DatabaseSync(path.join(mockChrome, 'History'));
histDb.exec('CREATE TABLE urls (url TEXT, title TEXT, last_visit_time INTEGER)');
histDb
  .prepare('INSERT INTO urls (url, title, last_visit_time) VALUES (?, ?, ?)')
  .run('https://example.org/history-item', 'Imported History Page', 13410000000000000);
histDb.close();

const topDb = new DatabaseSync(path.join(mockChrome, 'Top Sites'));
topDb.exec('CREATE TABLE top_sites (url TEXT, url_rank INTEGER, title TEXT)');
topDb
  .prepare('INSERT INTO top_sites (url, url_rank, title) VALUES (?, ?, ?)')
  .run('https://example.net/top', 0, 'Top Site Example');
topDb.close();

fs.writeFileSync(
  path.join(mockChrome, 'Sessions', 'Tabs_12345'),
  Buffer.from('SNSS\x01\x00\x00\x00https://example.com/open-tab\x00https://example.com/logo.png\x00', 'latin1'),
);

const csvFile = path.join(profile, 'passwords.csv');
fs.writeFileSync(
  csvFile,
  'name,url,username,password\nExample,https://example.com/login,alice@example.com,"s3cr3t,pass"\n',
);

let lastHeaders = null;
const server = http.createServer((req, res) => {
  if (req.url === '/favicon.ico') {
    res.writeHead(200, { 'Content-Type': 'image/png' });
    return res.end(Buffer.from(pngBase64, 'base64'));
  }
  lastHeaders = req.headers;
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end('<title>Headers OK</title>');
});

let app;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const root = 'http://127.0.0.1:' + server.address().port;

  // Launch with CIRRA_TEST_LOCALE=ru-RU to verify full Russian UI localization
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, CIRRA_TEST_PROFILE: profile, CIRRA_WINDOWED: 'yes', CIRRA_TEST_LOCALE: 'ru-RU' },
    timeout: 45000,
  });
  const p = await app.firstWindow();
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => console.log('PAGE ERROR', e));
  await p.locator('#address').waitFor();

  // 1. Verify OS system info & Russian UI localization
  const initData = await p.evaluate(() => window.cirra.call('init'));
  assert.equal(initData.ui.system.locale, 'ru-RU');
  assert.equal(initData.state.locale, 'ru-RU');
  assert.equal(await p.locator('[aria-label="Настройки"]').count(), 1, 'Expected Russian sidebar label Настройки');
  assert.equal(await p.locator('[aria-label="Расширения"]').count(), 1, 'Expected Russian sidebar label Расширения');
  console.log('PASS Russian UI localization (ru-RU)');

  // 2. Verify sequential onboarding prompts: default browser -> import data
  if (!initData.ui.system.isDefaultBrowser) {
    const defPrompt = p.locator('[aria-label="Default browser prompt"]');
    await defPrompt.waitFor({ state: 'visible' });
    await defPrompt.getByRole('button', { name: 'Не сейчас' }).click();
    await defPrompt.waitFor({ state: 'hidden' });
  }
  const impPrompt = p.locator('[aria-label="Import data prompt"]');
  await impPrompt.waitFor({ state: 'visible' });
  await impPrompt.getByRole('button', { name: 'Не сейчас' }).click();
  await impPrompt.waitFor({ state: 'hidden' });
  console.log('PASS sequential default-browser & import-data onboarding prompts');

  // 3. Verify clicking + focuses #address, clean Chrome UA, and OS Accept-Language
  await p.locator('[aria-label="Новая вкладка"]:visible').first().click();
  await p.waitForTimeout(250);
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'address');
  await p.keyboard.type(root + '/headers');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(800);
  assert.ok(lastHeaders);
  assert.ok(!/Electron\/|Cirra\//i.test(lastHeaders['user-agent'] || ''));
  assert.ok((lastHeaders['accept-language'] || '').includes('ru-RU'));
  console.log('PASS new-tab auto-focus, clean Chrome UA, and OS Accept-Language');

  // 4. Verify home search engine selector (Yandex)
  await p.locator('[aria-label="Новая вкладка"]:visible').first().click();
  await p.locator('.engine-pick').selectOption('Yandex');
  assert.equal((await p.evaluate(() => window.cirra.call('init'))).state.engine, 'Yandex');
  console.log('PASS home search engine picker');

  // 5. Verify clean (no-extensions) mode & system route indicator
  const stAfter = (await p.evaluate(() => window.cirra.call('init'))).state;
  const netInfo = await p.evaluate(
    ([sid, url]) => window.cirra.call('network', sid, url, true),
    [stAfter.active, root + '/headers'],
  );
  assert.equal(netInfo.clean, true);
  assert.equal(netInfo.extensionsActive, 0);
  console.log('PASS network info & clean session:', netInfo.proxy);

  // 6. Verify update checker IPC
  const upd = await p.evaluate(() => window.cirra.call('checkUpdate'));
  assert.ok(typeof upd.available === 'boolean' && upd.latestVersion, 'Expected valid update check payload');
  console.log('PASS update check IPC:', upd.currentVersion, '->', upd.latestVersion, 'available=' + upd.available);

  // 6b. Verify native clipboard copy IPC and favicon fetcher IPC
  const copiedOk = await p.evaluate(() => window.cirra.call('copy', 'chrome://password-manager/settings'));
  assert.equal(copiedOk, true);
  const clipText = await app.evaluate(({ clipboard }) => clipboard.readText());
  assert.equal(clipText, 'chrome://password-manager/settings');
  const favData = await p.evaluate((u) => window.cirra.call('favicon', u), root + '/headers');
  assert.ok(favData.startsWith('data:image/png;base64,'), 'Expected PNG data URI favicon');
  console.log('PASS native clipboard copy IPC & automatic favicon fetcher');

  // 7. Verify Chromium History SQLite import & passwords CSV import
  await app.evaluate(({ dialog }, [dir, csv]) => {
    dialog.showOpenDialog = async (w, o) => ({
      filePaths: [o.properties?.includes('openDirectory') ? dir : csv],
    });
    dialog.showMessageBox = async () => ({ response: 1 });
  }, [mockChrome, csvFile]);

  const inspected = await p.evaluate(() => window.cirra.call('system', 'inspect', 'manual'));
  assert.equal(inspected.historyCount, 1, 'Expected 1 Chromium history entry');
  assert.equal(inspected.topSitesCount, 1, 'Expected 1 Chromium top site');
  assert.equal(inspected.tabsCount, 1, 'Expected 1 Chromium open tab (static .png filtered)');
  const imported = await p.evaluate(() =>
    window.cirra.call('system', 'import', {
      bookmarks: false,
      history: true,
      topSites: true,
      tabs: true,
      settings: false,
      extensions: [],
    }),
  );
  assert.equal(imported.history.length, 1);
  assert.equal(imported.history[0].url, 'https://example.org/history-item');
  assert.equal(imported.topSites.length, 1);
  assert.equal(imported.topSites[0].url, 'https://example.net/top');
  assert.equal(imported.tabs.length, 1);
  assert.equal(imported.tabs[0].url, 'https://example.com/open-tab');
  const csvRes = await p.evaluate(() => window.cirra.call('credential', 'importCsv'));
  assert.equal(csvRes.imported, 1, 'Expected 1 password imported from CSV');
  assert.equal(csvRes.vault[0].name, 'alice@example.com');
  const dropRes = await p.evaluate(() =>
    window.cirra.call(
      'credential',
      'importCsv',
      'url,username,password\nhttps://drop.example.com/,bob@drop.com,dragpass\n',
    ),
  );
  assert.equal(dropRes.imported, 1, 'Expected 1 password imported from dropped CSV text');
  console.log('PASS Chromium History, Top Sites, Open Tabs & CSV drag-and-drop password import');

  // 8. Verify redesigned extension card, icon, description, version, pin, and popup window
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ filePaths: [dir] });
    dialog.showMessageBox = async () => ({ response: 1 });
  }, extDir);
  await p.locator('[aria-label="Расширения"]:visible').first().click();
  await p.getByRole('button', { name: 'Загрузить распакованное' }).click();
  await p.locator('.ext-card').waitFor({ state: 'visible' });
  assert.equal(await p.locator('.ext-card .ext-icon img').count(), 1);
  assert.ok((await p.locator('.ext-card').innerText()).includes('v2.4.1'));
  const popupPromise = app.waitForEvent('window', { timeout: 6000 });
  await p.locator('.ext-card').getByRole('button', { name: 'Открыть' }).click();
  const popupWin = await popupPromise;
  await popupWin.getByText('Popup Ready').waitFor();
  await popupWin.close();
  assert.equal(await p.locator('.ext-toolbar-icon').count(), 1);
  console.log('PASS extension icon, description, version, toolbar pin, and popup window');

  // 8b. Verify Cirra Shield, proxy switching, and Command Palette
  const blockedAd = await p.evaluate(() =>
    window.cirra.call('shieldCheck', { url: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', resourceType: 'script', referrer: 'https://example.com/' }, true, {}),
  );
  const allowedYt = await p.evaluate(() =>
    window.cirra.call('shieldCheck', { url: 'https://rr1.googlevideo.com/videoplayback', resourceType: 'xhr', referrer: 'https://www.youtube.com/' }, true, {}),
  );
  const allowedSite = await p.evaluate(() =>
    window.cirra.call('shieldCheck', { url: 'https://example.com/app.js', resourceType: 'script', referrer: 'https://example.com/' }, true, {}),
  );
  assert.equal(blockedAd, true, 'Shield should block ad tracker');
  assert.equal(allowedYt, false, 'Shield must not block YouTube video');
  assert.equal(allowedSite, false, 'Shield must not block normal site scripts');
  await p.evaluate(() => window.cirra.call('applyProxy', { proxyMode: 'system', proxyRules: '' }));
  await p.locator('[aria-label="Закрыть панель"]').click();
  await p.locator('[aria-label*="Командная палитра"]').click();
  await p.locator('.palette').waitFor({ state: 'visible' });
  await p.keyboard.press('Escape');
  await p.locator('.palette').waitFor({ state: 'hidden' });
  console.log('PASS Cirra Shield, proxy switching, and Command Palette');

  // 9. Verify Reader Mode toggle & purge RAM (sleeps inactive tabs & clears cache)
  const activeTabId = (await p.evaluate(() => window.cirra.call('init'))).state.spaces[0].tabs.find((t) => t.url)?.id;
  assert.ok(activeTabId, 'Expected an open web tab');
  const readerOn = await p.evaluate((tid) => window.cirra.call('action', tid, 'reader'), activeTabId);
  assert.equal(readerOn, true, 'Expected Reader Mode overlay to activate');
  const readerOff = await p.evaluate((tid) => window.cirra.call('action', tid, 'reader'), activeTabId);
  assert.equal(readerOff, false, 'Expected Reader Mode overlay to close on toggle');
  const purgeRes = await p.evaluate(() => window.cirra.call('purge'));
  assert.ok(purgeRes.slept >= 1 && purgeRes.memory > 0, 'Expected purge to sleep inactive tab & report RAM');
  console.log('PASS Reader Mode toggle & RAM purge (slept=' + purgeRes.slept + ', mem=' + purgeRes.memory + ' MiB)');

  // 10. Verify URL tracking stripper, Task Manager, Notes, Focus, Apps & Shortcuts panels
  const cleanedUrl = await p.evaluate(() =>
    window.cirra.call('cleanUrl', 'https://example.com/?a=1&utm_source=x&fbclid=123&yclid=456'),
  );
  assert.equal(cleanedUrl, 'https://example.com/?a=1');
  const taskData = await p.evaluate(() => window.cirra.call('tasks'));
  assert.ok(taskData.totalMb > 0 && taskData.tasks.length > 0, 'Expected live task manager rows');
  for (const label of ['Заметки', 'Фокус', 'Веб-панели']) {
    await p.locator('[aria-label="' + label + '"]:visible').first().click();
    await p.locator('[aria-label="Закрыть панель"]').click();
  }
  console.log('PASS tracking URL stripper, Task Manager & Notes/Focus/Apps panels');

  // 11. Verify v2.0: 100% RU localization (History/Downloads/Memory), Gist sync status IPC, local QR popover & Zen Mode
  await p.locator('[aria-label="История"]:visible').first().click();
  await p.getByRole('button', { name: 'За час' }).waitFor({ state: 'visible' });
  await p.getByRole('button', { name: 'За сегодня' }).waitFor({ state: 'visible' });
  await p.getByRole('button', { name: 'Очистить историю' }).waitFor({ state: 'visible' });
  await p.locator('[aria-label="Закрыть панель"]').click();

  await p.locator('[aria-label="Загрузки"]:visible').first().click();
  await p.getByText('Здесь будут отображаться загруженные файлы.').waitFor({ state: 'visible' });
  await p.locator('[aria-label="Закрыть панель"]').click();

  await p.locator('[aria-label="Настройки"]:visible').first().click();
  await p.getByRole('button', { name: 'Производительность' }).click();
  await p.getByText('Экономия памяти').waitFor({ state: 'visible' });
  await p.getByRole('button', { name: 'Усыпить неактивные вкладки' }).waitFor({ state: 'visible' });
  await p.locator('[aria-label="Закрыть панель"]').click();

  const syncStatus = await p.evaluate(() => window.cirra.call('sync', 'status'));
  assert.equal(syncStatus.connected, false);
  assert.equal(syncStatus.gistId, '');
  assert.equal(syncStatus.lastSync, 0);

  // Switch back to the loaded web tab to verify QR popover
  await p.locator('.tab').nth(1).click();
  await p.waitForTimeout(200);
  await p.locator('[aria-label="QR-код страницы"]').waitFor({ state: 'visible' });
  await p.locator('[aria-label="QR-код страницы"]').click();
  await p.locator('.qr-box svg').waitFor({ state: 'visible' });
  const qrRects = await p.locator('.qr-box svg rect').count();
  assert.ok(qrRects > 100, 'Expected real QR code modules in SVG, got ' + qrRects);
  await p.keyboard.press('Escape');
  await p.locator('.qr-card').waitFor({ state: 'hidden' });

  // Verify Zen Mode toggle via Command Palette and exit with Escape
  await p.locator('[aria-label*="Командная палитра"]').click();
  await p.locator('.palette').waitFor({ state: 'visible' });
  await p.getByRole('button', { name: /Дзен-режим/ }).click();
  await p.locator('.zen-exit').waitFor({ state: 'visible' });
  await p.keyboard.press('Escape');
  await p.locator('.zen-exit').waitFor({ state: 'hidden' });
  console.log('PASS v2.0 RU localization, sync status IPC, local QR popover & Zen Mode');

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
