const { _electron: electron } = require('playwright-core');
const fs = require('node:fs'),
  path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const assert = require('node:assert/strict');
const migration = require('../desktop/migration.cjs');
const preferences = require('../desktop/preferences.cjs');
const sample = require('./session-fixture.cjs');
const root = fs.mkdtempSync(path.resolve('profile-move-'));
const dir = path.join(root, 'Edge Test');
fs.mkdirSync(path.join(dir, 'Sessions'), { recursive: true });
fs.writeFileSync(path.join(dir, 'Sessions', 'Session_123'), sample());
fs.writeFileSync(path.join(dir, 'Sessions', 'Tabs_999'), Buffer.from('not a session'));
const settings = {
  homepage: 'https://example.org/',
  intl: { accept_languages: 'ru-RU,en' },
  search: { suggest_enabled: false },
  default_search_provider: { keyword: 'bing.com' },
  credentials_enable_service: true,
  profile: {
    content_settings: {
      exceptions: {
        notifications: {
          'https://example.net:443,*': { setting: 1 },
          'https://[*.]other.org,*': { setting: 1 },
        },
      },
    },
  },
  partition: { per_host_zoom_levels: { default: { 'example.net': { zoom_level: 1 } } } },
};
fs.writeFileSync(path.join(dir, 'Preferences'), JSON.stringify(settings));
fs.writeFileSync(
  path.join(dir, 'Bookmarks'),
  JSON.stringify({
    roots: {
      bar: {
        name: 'Projects',
        children: [
          { url: 'https://example.net/', name: 'Example' },
          { name: 'Archive', children: [{ url: 'https://example.net/', name: 'Example 2' }] },
        ],
      },
    },
  }),
);
const db = new DatabaseSync(path.join(dir, 'History'));
db.exec('CREATE TABLE urls(url TEXT,title TEXT,last_visit_time INTEGER);BEGIN');
const stmt = db.prepare('INSERT INTO urls VALUES(?,?,?)');
for (let i = 0; i < 502; i++)
  stmt.run('https://example.com/' + i, 'Entry ' + i, 13300000000000000 + i * 100000);
db.exec('COMMIT');
db.close();
fs.mkdirSync(path.join(dir, 'Collections'));
const col = new DatabaseSync(path.join(dir, 'Collections', 'collectionsSQLite'));
col.exec(
  "CREATE TABLE collections(id TEXT,title TEXT);CREATE TABLE items(id TEXT,title TEXT,source TEXT);CREATE TABLE collections_items_relationship(item_id TEXT,collection_id TEXT);INSERT INTO collections VALUES ('a','Notes');INSERT INTO items VALUES ('b','Doc','https://example.com/doc');INSERT INTO collections_items_relationship VALUES ('b','a');",
);
col.close();
const expires = Math.floor(Date.now() / 1000) + 3600;
const good = { name: 'theme', value: 'dark', domain: 'example.org', expirationDate: expires };
const raw = JSON.stringify([
  good,
  { ...good, name: 'login' },
  { ...good, name: 'session' },
  { ...good, httpOnly: true },
  { ...good, value: 'unknown' },
  { ...good, session: true },
  { ...good, expirationDate: 1 },
  { ...good, domain: 'bad/example' },
]);
const file = path.join(root, 'preferences.json');
fs.writeFileSync(file, raw);
assert.equal(preferences.parse(raw).items.length, 1);
assert.equal(
  preferences.parse('example.org\tFALSE\t/\tTRUE\t' + expires + '\tlang\tru').items.length,
  1,
);
assert.deepEqual(migration.sessionTabs(sample()), [
  { url: 'https://example.com/open-tab', name: 'Test', pin: true, group: 'Work' },
]);
assert.deepEqual(
  migration.settings({
    session: { restore_on_startup: 4, startup_urls: ['https://example.net/', 'file:///test'] },
  }),
  { restore: false, startupPages: ['https://example.net/'] },
);
const appOptions = {
  args: ['.'],
  env: { ...process.env, CIRRA_TEST_PROFILE: root, CIRRA_WINDOWED: 'yes', CIRRA_TEST_LOCALE: 'ru-RU' },
  timeout: 45000,
};
if (process.argv[2]) {
  appOptions.executablePath = path.resolve(process.argv[2]);
  appOptions.args = ['--user-data-dir=' + root];
}
(async () => {
  const app = await electron.launch(appOptions);
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(16000);
    p.on('pageerror', (e) => console.log('UI error', e.message));
    await app.evaluate(
      ({ dialog }, [dir, file]) => {
        dialog.showOpenDialog = async (w, o) => ({
          filePaths: [o.properties[0] === 'openDirectory' ? dir : file],
        });
      },
      [dir, file],
    );
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click();
    const init = () => p.evaluate(() => window.cirra.call('init'));
    await p.locator('#address').waitFor();
    const isRu = (await init()).state.locale.startsWith('ru');
    const loc = (ru, en) => (isRu ? ru : en);
    await btn(loc('Настройки', 'Settings'));
    await btn(loc('Перенести данные из другого браузера', 'Import from another browser'));
    const select = () => btn(loc('Выбрать папку профиля', 'Choose profile folder'));
    const run = async () => {
      await p.locator('.move-submit').click();
      await p.locator('.move-box.report').waitFor();
    };
    await select();
    await p.getByLabel(loc('Заменить эти настройки', 'Replace these preferences')).check();
    await p.locator('.move-box summary').click();
    await p.locator('.move-box details input,details.move-box input').first().check();
    if (process.env.CIRRA_SCREENSHOT) {
      await p.locator('.Import .body').evaluate((el) => (el.scrollTop = 0));
      await p.waitForTimeout(500);
      await p.locator('.panel.Import').screenshot({ path: process.env.CIRRA_SCREENSHOT });
    }
    await run();
    const data = await init();
    const s = data.state.spaces[0];
    assert.equal(s.tabs.length, 2);
    assert.equal(s.tabs[0].pin, true);
    assert.equal(s.tabs[0].group, 'Work');
    assert.equal(s.history.length, 502);
    assert.equal(s.library.length, 3);
    assert.equal(s.library.filter((x) => x.category === 'Collections').length, 1);
    assert.equal(data.state.engine, 'Bing');
    assert.equal(s.permissions['https://example.net|notifications'], true);
    assert.equal(Object.keys(s.permissions).length, 1);
    assert.equal(data.state.zooms['example.net'], 1.2);
    assert.equal(data.state.followSystem, false);
    assert.equal(data.state.suggestions, false);
    await btn('Выбрать другой профиль');
    await select();
    await run();
    const after = (await init()).state.spaces[0];
    assert.equal(after.history.length, 502);
    assert.equal(after.library.length, 3);
    assert.equal(after.tabs.length, 2);
    await btn('Cookie сайтов');
    for (let n = 0; n < 2; n++) {
      await btn('Выбрать файл настроек сайтов');
      await btn('Перенести cookie');
      await p.locator('.report').waitFor();
      assert.match(
        await p.locator('.report').innerText(),
        new RegExp('Добавлено ' + (1 - n) + ' · Уже есть ' + n),
      );
    }
    const cookies = await app.evaluate(
      async ({ session }, id) =>
        (
          await session
            .fromPartition('persist:cirra-' + id)
            .cookies.get({ url: 'https://example.org/' })
        ).map((c) => c.name),
      s.id,
    );
    assert.deepEqual(cookies, ['theme']);
    const csv = await p.evaluate(() =>
      window.cirra.call(
        'credential',
        'importCsv',
        'url;имя пользователя;пароль\r\nhttps://example.org/;demo;"a;b"',
      ),
    );
    assert.equal(csv.imported, 1);
    console.log(
      'PASS Edge migration / 502 history rows / groups and pins / favorite folders / collections / permissions / zoom / preference cookies / duplicates / localized CSV',
    );
  } finally {
    await app.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
