import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Cookie,
  FolderOpen,
  History,
  KeyRound,
  Layers,
  LayoutGrid,
  Monitor,
  PanelsTopLeft,
  ShieldCheck,
  ZoomIn,
  Archive,
} from 'lucide-react';
import { api, current, id, ui, state, update, web } from './store';
import { lang, t } from './i18n';
const say = (ru: string, en: string) => (lang() === 'ru' ? ru : en);
const labels: Record<string, [string, string]> = {
  locale: ['Язык интерфейса и сайтов', 'Web and interface language'],
  askDownload: ['Спрашивать, куда скачивать', 'Ask where to save files'],
  restore: ['Восстанавливать вкладки', 'Restore tabs'],
  engine: ['Поисковик', 'Search engine'],
  homepage: ['Домашняя страница', 'Homepage'],
  suggestions: ['Подсказки поиска', 'Search suggestions'],
  remember: ['Предлагать сохранение паролей', 'Offer to save passwords'],
  verticalTabs: ['Вертикальные вкладки', 'Vertical tabs'],
  startupPages: ['Страницы при запуске', 'Startup pages'],
};
const toggle = (list: string[], key: string) =>
  list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
const kind = (v: any) =>
  typeof v === 'boolean'
    ? v
      ? say('Вкл.', 'On')
      : say('Выкл.', 'Off')
    : Array.isArray(v)
      ? v.join(', ')
      : String(v);
const err = () =>
  say(
    'Не удалось прочитать данные. Закройте Edge и проверьте выбранный профиль или файл.',
    'Could not read the data. Close Edge and check the profile or file.',
  );
const categories = [
  ['bookmarks', 'count', Bookmark, 'Избранное и папки', 'Favorites and folders'],
  ['tabs', 'tabsCount', PanelsTopLeft, 'Вкладки и группы', 'Tabs and groups'],
  ['history', 'historyCount', History, 'История', 'History'],
  ['topSites', 'topSitesCount', LayoutGrid, 'Частые сайты', 'Top sites'],
  ['collections', 'collectionsCount', Layers, 'Ссылки из коллекций', 'Collection links'],
  ['zooms', 'zoomCount', ZoomIn, 'Масштаб сайтов', 'Site zoom'],
] as const;
function merge(result: any, s: ReturnType<typeof current>) {
  const counts: Record<string, number> = {};
  let skipped = 0;
  const bookmarks = new Set(
    s.library.map((l) => JSON.stringify([l.category || 'Bookmarks', l.group || '', web(l.url)])),
  );
  for (const [key, items, category] of [
    ['bookmarks', result.links, 'Bookmarks'],
    ['collections', result.collections, 'Collections'],
  ] as const) {
    counts[key] = 0;
    for (const item of items) {
      const url = web(item.url),
        k = JSON.stringify([category, item.group || '', url]);
      if (!url || bookmarks.has(k)) {
        skipped++;
        continue;
      }
      s.library.push({ id: id(), url, name: item.name, category, group: item.group, time: Date.now() });
      bookmarks.add(k);
      counts[key]++;
    }
  }
  const tabUrls = new Set(s.tabs.map((t) => t.url));
  counts.tabs = 0;
  for (const item of result.tabs) {
    if (tabUrls.has(item.url)) {
      skipped++;
      continue;
    }
    s.tabs.push({ ...item, id: id() });
    tabUrls.add(item.url);
    counts.tabs++;
  }
  if (counts.tabs) s.tabs.sort((a, b) => Number(!!b.pin) - Number(!!a.pin));
  const links = new Set(s.links.map((l) => web(l.url)));
  counts.topSites = 0;
  for (const item of result.topSites) {
    if (links.has(item.url)) {
      skipped++;
      continue;
    }
    s.links.push({ ...item, id: id() });
    links.add(item.url);
    counts.topSites++;
  }
  const seen = new Set(s.history.map((h) => h.url));
  counts.history = 0;
  for (const item of result.history) {
    if (s.history.length >= 3000 || seen.has(item.url)) {
      skipped++;
      continue;
    }
    s.history.push({ ...item, id: id() });
    seen.add(item.url);
    counts.history++;
  }
  if (counts.history) s.history.sort((a, b) => (b.time || 0) - (a.time || 0));
  counts.zooms = 0;
  for (const [host, z] of Object.entries(result.zooms)) {
    if (Object.hasOwn(state.zooms, host)) {
      skipped++;
      continue;
    }
    state.zooms[host] = Number(z);
    counts.zooms++;
  }
  Object.assign(s.permissions, result.permissions);
  counts.permissions = Object.keys(result.permissions).length;
  const settings = result.settings;
  if (settings.locale) state.followSystem = false;
  Object.assign(state, settings);
  counts.settings = Object.keys(settings).length;
  counts.extensions = result.loaded.length;
  state.hasImported = true;
  state.importPromptDismissed = true;
  ui.extensions = result.extensions;
  update();
  return { counts, skipped, failed: result.failed };
}
function SiteFile() {
  const [preview, set] = useState<any>(),
    [hosts, select] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [status, show] = useState('');
  async function load() {
    wait(true);
    show('');
    try {
      const p = await api('system', 'siteFile');
      set(p);
      select(p?.hosts || []);
    } catch {
      set(null);
      show(err());
    } finally {
      wait(false);
    }
  }
  async function apply() {
    wait(true);
    try {
      const r = await api('system', 'siteApply', { token: preview.token, hosts });
      show(
        say(
          'Добавлено ' +
            r.added +
            ' · Уже есть ' +
            r.existing +
            ' · Ошибок ' +
            r.failed +
            ' · Пропущено ' +
            r.skipped,
          'Added ' +
            r.added +
            ' · Existing ' +
            r.existing +
            ' · Failed ' +
            r.failed +
            ' · Skipped ' +
            r.skipped,
        ),
      );
      if (r.added) {
        state.hasImported = true;
        state.importPromptDismissed = true;
        update();
      }
    } catch {
      show(err());
    } finally {
      set(null);
      wait(false);
    }
  }
  return (
    <div className="stack">
      <div className="move-box stack">
        <h3>{say('Язык и оформление сайтов', 'Site language and appearance')}</h3>
        <p>
          {say(
            'Принимаются постоянные cookie языка и темы из JSON или cookies.txt. Текущие значения в Cirra сохраняются. Пароли, ключи входа и активные сеансы сюда не входят.',
            'Import persistent language and theme cookies from JSON or cookies.txt. Existing Cirra values are kept. Passwords, passkeys and signed-in sessions are excluded.',
          )}
        </p>
        {!state.cookies && (
          <small className="move-warning">
            {say(
              'В настройках отключено хранение cookie между запусками.',
              'Cookies are cleared between sessions in your settings.',
            )}
          </small>
        )}
        <button className="primary" disabled={busy} onClick={load}>
          <FolderOpen size={16} />
          {say('Выбрать файл настроек сайтов', 'Choose site preferences file')}
        </button>
        {preview && (
          <>
            <strong>
              {say('Подходит', 'Supported')} · {preview.count}　{say('Пропущено', 'Skipped')} ·{' '}
              {preview.skipped}
            </strong>
            <div className="move-list">
              {preview.hosts.map((host: string) => (
                <label className="entry" key={host}>
                  {host}
                  <input
                    type="checkbox"
                    checked={hosts.includes(host)}
                    onChange={() => select(toggle(hosts, host))}
                  />
                </label>
              ))}
            </div>
            {!!preview.count && (
              <button className="primary" disabled={!hosts.length || busy} onClick={apply}>
                {say('Перенести cookie', 'Import cookies')}
              </button>
            )}
          </>
        )}
        {status && (
          <p role="status" className="report">
            {status}
          </p>
        )}
      </div>
      <div className="move-box stack">
        <h3>{say('Как получить файл в Edge', 'How to export from Edge')}</h3>
        <p>
          {say(
            'Откройте edge://extensions, включите режим разработчика и загрузите распакованную папку Edge-Preferences. На нужном HTTPS-сайте нажмите значок Cirra, проверьте найденные параметры и сохраните JSON. Повторите для других сайтов.',
            'Open edge://extensions, enable developer mode and load the unpacked Edge-Preferences folder. On an HTTPS site, click the Cirra icon, check the preferences and save JSON. Repeat for other sites.',
          )}
        </p>
        <button className="chip" onClick={() => api('system', 'showHelper').catch(() => show(err()))}>
          <FolderOpen size={15} />
          Edge-Preferences
        </button>
        <small>
          {say(
            'Помощник работает по нажатию на текущей странице. После переезда его можно удалить. Для прогресса игр и данных веб-приложений используйте синхронизацию аккаунта или экспорт самого сайта.',
            'The helper runs on click for the current page. Remove it after migration. Use account sync or the site’s own export for game progress and web app data.',
          )}
        </small>
      </div>
    </div>
  );
}
export function Transfer() {
  const [sources, list] = useState<string[]>([]),
    [info, set] = useState<any>(),
    [busy, wait] = useState(false),
    [page, show] = useState(0),
    [message, status] = useState(''),
    [opts, choose] = useState<any>({}),
    [report, done] = useState<any>(),
    [drop, drag] = useState(false);
  useEffect(() => {
    api('system', 'discover')
      .then(list)
      .catch(() => status(err()));
    return () => {
      void api('system', 'cancelTransfer');
    };
  }, []);
  function patch(key: string, v: any) {
    choose({ ...opts, [key]: v });
  }
  async function inspect(index?: number) {
    wait(true);
    status('');
    try {
      const v = await api('system', 'inspect', index);
      if (v) {
        set(v);
        done(null);
        choose({
          token: v.token,
          bookmarks: !!v.count,
          history: !!v.historyCount && state.keepHistory,
          tabs: !!v.tabsCount,
          topSites: !!v.topSitesCount,
          collections: !!v.collectionsCount,
          zooms: !!v.zoomCount,
          settings: false,
          keys: Object.keys(v.settings),
          permissions: [],
          extensions: [],
        });
      }
    } catch {
      status(err());
    } finally {
      wait(false);
    }
  }
  async function run() {
    const s = current();
    wait(true);
    status('');
    try {
      const r = await api('system', 'import', opts);
      done(merge(r, s));
      set(null);
    } catch {
      set(null);
      status(err());
    } finally {
      wait(false);
    }
  }
  async function csv(file?: File) {
    if (busy) return;
    wait(true);
    status('');
    try {
      if (file && (!file.name.toLowerCase().endsWith('.csv') || file.size > 8 * 1024 * 1024))
        throw Error();
      const r = file
        ? await api('credential', 'importCsv', await file.text())
        : await api('credential', 'importCsv');
      if (!r) return;
      ui.vault = r.vault;
      if (r.imported) {
        state.hasImported = true;
        state.importPromptDismissed = true;
        update();
      }
      status(
        r.imported || r.skipped
          ? t('imp.csvDone', { n: r.imported, skip: r.skipped })
          : t('imp.csvEmpty'),
      );
    } catch {
      status(t('imp.csvErr'));
    } finally {
      wait(false);
    }
  }
  const sections = [
    say('Профиль', 'Profile'),
    say('Пароли', 'Passwords'),
    say('Cookie сайтов', 'Site cookies'),
  ];
  const names: Record<string, string> = {
    settings: say('Настройки', 'Settings'),
    extensions: t('sec.Extensions'),
    permissions: say('Разрешения', 'Permissions'),
  };
  for (const [key, , _, ru, en] of categories) names[key] = say(ru, en);
  const selected =
    info &&
    (categories.some(([k]) => opts[k]) ||
      (opts.settings && opts.keys.length) ||
      opts.extensions.length ||
      opts.permissions.length);
  const perms = info ? Object.entries(info.permissions) : [];
  return (
    <>
      <div className="move-nav">
        {[Monitor, KeyRound, Cookie].map((Icon, i) => (
          <button
            key={i}
            className={page === i ? 'active' : ''}
            disabled={busy}
            onClick={() => {
              show(i);
              status('');
            }}
          >
            <Icon size={16} />
            {sections[i]}
          </button>
        ))}
      </div>
      <div className="move-space">
        <span>→ {current().name}</span>
        <small>
          {page === 1
            ? say('Общее хранилище паролей', 'Shared password vault')
            : say('Локальный импорт', 'Imported locally')}
        </small>
      </div>
      {message && (
        <p role="status" className="report">
          {message}
        </p>
      )}
      {page === 2 ? (
        <SiteFile />
      ) : page === 1 ? (
        <div className="move-box stack">
          <h3>{t('imp.csvTitle')}</h3>
          <p>
            {say(
              'В Microsoft Edge откройте меню Alt + F, выберите «Пароли» и экспортируйте их в CSV. Импортируйте файл ниже. Уже сохранённые пары сайта и логина останутся без изменений.',
              'In Microsoft Edge press Alt + F, select Passwords and export them to CSV. Import that file here. Existing site and username pairs are kept.',
            )}
          </p>
          <button
            className={'dropzone stack ' + (drop ? 'dropping' : '')}
            disabled={busy}
            onDragOver={(e) => {
              e.preventDefault();
              drag(true);
            }}
            onDragLeave={() => drag(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              drag(false);
              if (e.dataTransfer.files[0]) csv(e.dataTransfer.files[0]);
            }}
            onClick={() => csv()}
          >
            <KeyRound size={25} />
            {t('imp.csvBtn')}
            <small>{t(drop ? 'imp.csvDropActive' : 'imp.csvDrop')}</small>
          </button>
          <small className="move-warning">
            {say(
              'CSV содержит пароли открытым текстом. После проверки импорта удалите файл.',
              'CSV contains readable passwords. Delete it after checking the import.',
            )}
          </small>
          <button
            className="chip"
            onClick={() =>
              api('copy', 'chrome://password-manager/settings').then(() =>
                status(t('imp.copiedChromeUrl')),
              )
            }
          >
            {t('imp.copyChromeUrl')}
          </button>
        </div>
      ) : report ? (
        <div className="move-box stack report" role="status">
          <h3 className="row">
            <CheckCircle2 size={20} />
            {say('Результат переноса', 'Transfer results')}
          </h3>
          <div className="move-grid">
            {Object.entries(report.counts).map(([k, n]) => (
              <div className="entry" key={k}>
                {names[k]}
                <strong>{String(n)}</strong>
              </div>
            ))}
          </div>
          <small>
            {say('Совпадения и записи сверх лимита', 'Duplicates and over-limit items')} ·{' '}
            {report.skipped}
          </small>
          {!!report.failed.length && <p>{t('imp.skipped', { list: report.failed.join(', ') })}</p>}
          <p>
            {say(
              'Для входа на сайты перенесите пароли отдельно. Активные сеансы, карты, ключи доступа и внутренние данные расширений не копируются.',
              'Import passwords separately to sign in again. Live sessions, payment cards, passkeys and internal extension data are excluded.',
            )}
          </p>
          <div className="row">
            <button className="chip" onClick={() => done(null)}>
              {t('imp.chooseOther')}
            </button>
            <button className="primary" onClick={() => show(1)}>
              {sections[1]} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      ) : !info ? (
        <>
          <div className="move-box stack">
            <h3>{say('Откуда перенести данные?', 'Choose a source profile')}</h3>
            <p>
              {say(
                'Закройте Edge, чтобы он сохранил последние вкладки. Выберите профиль и проверьте состав переноса. Исходные данные не изменятся.',
                'Close Edge to save the latest tabs. Choose a profile and review what to bring over. The original profile stays unchanged.',
              )}
            </p>
            {sources.map((source, i) => (
              <button className="entry move-profile" key={i} disabled={busy} onClick={() => inspect(i)}>
                <span className="move-avatar">{source[0]}</span>
                <span className="grow cut">{source}</span>
                <ArrowUpRight size={17} />
              </button>
            ))}
            <button className="primary" disabled={busy} onClick={() => inspect()}>
              <FolderOpen size={16} />
              {t('imp.chooseFolder')}
            </button>
            <small>
              {say(
                'Путь профиля Edge указан на edge://version. Также поддерживаются Chrome, Яндекс Браузер, Brave, Opera и другие профили Chromium.',
                'Find the profile path at edge://version. Chrome, Yandex, Brave, Opera and other Chromium profiles also work.',
              )}
            </small>
          </div>
          <button
            className="entry"
            disabled={busy}
            onClick={() =>
              api('backup', 'export')
                .then((r) => r?.exported && status(t('set.backupSaved')))
                .catch(() => status(err()))
            }
          >
            <Archive size={16} />
            {say(
              'Сохранить резервную копию настроек и вкладок Cirra',
              'Back up current Cirra settings and tabs',
            )}
            <ArrowUpRight size={16} />
          </button>
        </>
      ) : (
        <>
          <div className="row">
            <strong className="grow cut">{info.source}</strong>
            <button
              className="chip"
              disabled={busy}
              onClick={() => {
                set(null);
                api('system', 'cancelTransfer');
              }}
            >
              {t('imp.chooseOther')}
            </button>
          </div>
          {!!info.warnings.length && (
            <small className="move-warning">
              {say('Не удалось прочитать', 'Could not read')} · {info.warnings.join(', ')}
            </small>
          )}
          <div className="move-grid">
            {categories.map(([k, count, I]) => (
              <label key={k} className={'move-item ' + (opts[k] ? 'on' : '')}>
                <I size={18} />
                <span className="grow">{names[k]}</span>
                <b>{info[count]}</b>
                <input
                  type="checkbox"
                  checked={opts[k]}
                  disabled={!info[count] || busy}
                  onChange={() => patch(k, !opts[k])}
                />
              </label>
            ))}
          </div>
          <small>
            {say(
              'Существующие записи сохраняются. История до 3 000 адресов, вкладки до 500.',
              'Existing items are kept. Up to 3,000 history URLs and 500 tabs.',
            )}{' '}
            {info.historyTotal > info.historyCount &&
              say('В источнике ', 'Source total ') + info.historyTotal}
          </small>
          {!!opts.keys && !!Object.keys(info.settings).length && (
            <div className="move-box">
              <label className="entry">
                <strong>{t('imp.replaceSettings')}</strong>
                <input
                  type="checkbox"
                  checked={opts.settings}
                  onChange={() => patch('settings', !opts.settings)}
                />
              </label>
              <small>
                {say(
                  'Настройки и масштаб действуют во всех пространствах.',
                  'Settings and zoom apply to all Spaces.',
                )}
              </small>
              {opts.settings &&
                Object.entries(info.settings).map(([k, v]) => (
                  <label className="entry" key={k}>
                    <span className="grow cut">
                      {labels[k] ? say(...labels[k]) : k}
                      <small className="cut" title={kind(v)}>
                        {kind(v)}
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      checked={opts.keys.includes(k)}
                      onChange={() => {
                        let keys = toggle(opts.keys, k);
                        if (k === 'restore' && !keys.includes(k))
                          keys = keys.filter((x) => x !== 'startupPages');
                        if (k === 'startupPages' && keys.includes(k) && !keys.includes('restore'))
                          keys.push('restore');
                        patch('keys', keys);
                      }}
                    />
                  </label>
                ))}
            </div>
          )}
          {!!perms.length && (
            <details className="move-box">
              <summary>
                <ShieldCheck size={16} />
                {names.permissions} · {opts.permissions.length} / {perms.length}
              </summary>
              <p>
                {say(
                  'Отметьте только те правила, которыми хотите заменить текущие разрешения.',
                  'Select only rules you want to apply in place of current permissions.',
                )}
              </p>
              {perms.map(([key, v]) => (
                <label key={key} className="entry">
                  <span>
                    {key.split('|')[0]}
                    <small>
                      {key.endsWith('geolocation')
                        ? say('Местоположение', 'Location')
                        : say('Уведомления', 'Notifications')}{' '}
                      · {v ? say('Разрешить', 'Allow') : say('Запретить', 'Block')}
                    </small>
                  </span>
                  <input
                    type="checkbox"
                    checked={opts.permissions.includes(key)}
                    onChange={() => patch('permissions', toggle(opts.permissions, key))}
                  />
                </label>
              ))}
            </details>
          )}
          {!!info.extensions.length && (
            <div className="move-box">
              <h3>{t('imp.extHeader', { n: info.extensions.length })}</h3>
              <p>{t('imp.extHint')}</p>
              {info.extensions.map((e: any) => (
                <label key={e.id} className="entry">
                  <span className="grow cut">
                    {e.name}
                    <small
                      className="cut"
                      title={[e.permissions, e.hosts].flat().filter(Boolean).join(', ')}
                    >
                      v{e.version} · MV{e.manifest}{' '}
                      {e.installed
                        ? say('· Уже есть', '· Already installed')
                        : [e.permissions, e.hosts].flat().filter(Boolean).join(', ')}
                    </small>
                  </span>
                  <input
                    type="checkbox"
                    disabled={busy || e.installed}
                    checked={opts.extensions.includes(e.id)}
                    onChange={() => patch('extensions', toggle(opts.extensions, e.id))}
                  />
                </label>
              ))}
            </div>
          )}
          {opts.tabs &&
            !(opts.settings && opts.keys.includes('restore')
              ? info.settings.restore
              : state.restore) && (
              <small className="move-warning">
                {say(
                  'Восстановление отключено. Эти вкладки не откроются при следующем запуске.',
                  'Restore is off. Imported tabs will not reopen on next launch.',
                )}
              </small>
            )}
          <button className="primary move-submit" disabled={busy || !selected} onClick={run}>
            {t(busy ? 'imp.running' : 'imp.run')}
            <ArrowRight size={17} />
          </button>
        </>
      )}
    </>
  );
}
