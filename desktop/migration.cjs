const fs = require('node:fs'),
  path = require('node:path');
const { randomUUID } = require('node:crypto');
const MAX_HISTORY = 3000,
  MAX_TABS = 500;
function url(raw) {
  if (typeof raw !== 'string' || raw.length > 4096 || !/^https?:\/\//i.test(raw)) return '';
  try {
    const u = new URL(raw);
    return u.username || u.password ? '' : u.href;
  } catch {
    return '';
  }
}
function file(dir, key, max = 32 * 1024 * 1024) {
  const p = path.join(dir, key),
    st = fs.lstatSync(p);
  if (!st.isFile() || st.isSymbolicLink() || st.size > max) throw Error('Unsupported file');
  return p;
}
function sub(dir, key) {
  const p = path.join(dir, key),
    st = fs.lstatSync(p);
  if (!st.isDirectory() || st.isSymbolicLink()) throw Error('Unsupported folder');
  return p;
}
function json(dir, name) {
  return JSON.parse(fs.readFileSync(file(dir, name), 'utf8').replace(/^\uFEFF/, ''));
}
function available(warnings, key, fn, fallback = []) {
  try {
    return fn();
  } catch (err) {
    if (err.code !== 'ENOENT') warnings.push(key);
    return fallback;
  }
}
function query(dir, name, read) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file(dir, name, 1024 ** 3), { readOnly: true, allowExtension: false });
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    return read(db);
  } finally {
    db.close();
  }
}
function history(dir) {
  return query(dir, 'History', (db) => {
    const count = db.prepare("SELECT count(*) n FROM urls WHERE url LIKE 'http%'").get().n;
    const rows = db
      .prepare(
        "SELECT url, title, CAST(last_visit_time/1000 AS INTEGER) AS stamp FROM urls WHERE url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT ?",
      )
      .all(MAX_HISTORY);
    return {
      count,
      items: rows.flatMap((r) => {
        const link = url(r.url);
        if (!link) return [];
        const time = Number(r.stamp) - 11644473600000;
        return [
          {
            url: link,
            name: String(r.title || link).slice(0, 320),
            time: time > 0 && time <= Date.now() ? time : Date.now(),
          },
        ];
      }),
    };
  });
}
function sites(dir) {
  return query(dir, 'Top Sites', (db) =>
    db
      .prepare('SELECT url,title FROM top_sites ORDER BY url_rank LIMIT 24')
      .all()
      .flatMap((r) =>
        url(r.url)
          ? [{ url: url(r.url), name: String(r.title || new URL(r.url).hostname).slice(0, 80) }]
          : [],
      ),
  );
}
function collections(dir) {
  return query(sub(dir, 'Collections'), 'collectionsSQLite', (db) => {
    let rows;
    try {
      rows = db
        .prepare(
          'SELECT c.title AS folder, i.title, i.source AS url FROM items i JOIN collections_items_relationship r ON r.item_id=i.id JOIN collections c ON c.id=r.collection_id LIMIT 5000',
        )
        .all();
    } catch {
      rows = db.prepare('SELECT source AS url FROM items LIMIT 5000').all();
    }
    return rows.flatMap((r) =>
      url(r.url)
        ? [
            {
              url: url(r.url),
              name: String(r.title || r.url).slice(0, 320),
              group: String(r.folder || 'Edge').slice(0, 180),
            },
          ]
        : [],
    );
  });
}
function text16(b, at) {
  if (at + 4 > b.length) return '';
  const n = b.readInt32LE(at);
  return n > 0 && at + 4 + n * 2 <= b.length
    ? b.toString('utf16le', at + 4, at + 4 + Math.min(n, 320) * 2)
    : '';
}
// Read framed Chromium session commands. Never scan page state or form bodies for links.
function sessionTabs(data) {
  if (
    data.length < 8 ||
    data.toString('ascii', 0, 4) !== 'SNSS' ||
    ![1, 3].includes(data.readInt32LE(4))
  )
    throw Error('Unsupported session');
  const map = new Map(),
    groups = new Map();
  const tab = (id) => {
    if (!map.has(id)) map.set(id, { id, win: 0, pos: map.size, nav: new Map() });
    return map.get(id);
  };
  for (let i = 8; i + 3 <= data.length;) {
    const length = data.readUInt16LE(i),
      op = data[i + 2];
    if (!length || i + length + 2 > data.length) throw Error('Incomplete session');
    const b = data.subarray(i + 3, i + length + 2);
    i += length + 2;
    if (b.length < 4) continue;
    const id = b.readInt32LE();
    if (op === 16 || op === 3) {
      map.delete(id);
      continue;
    }
    if (op === 17 || op === 4) {
      for (const [k, t] of map) if (t.win === id) map.delete(k);
      continue;
    }
    if (op === 12 && b.length >= 5) {
      tab(id).pin = !!b[4];
      continue;
    }
    if (b.length < 8) continue;
    const x = b.readInt32LE(4);
    if (op === 0) tab(x).win = id;
    if (op === 2) tab(id).pos = x;
    if (op === 7) tab(id).selected = x;
    if (op === 25 && b.length >= 25) tab(id).group = b[24] ? b.toString('hex', 8, 24) : '';
    if (op === 27 && b.length >= 24) groups.set(b.toString('hex', 4, 20), text16(b, 20));
    if (op === 6 && b.length >= 16) {
      const index = b.readInt32LE(8),
        n = b.readInt32LE(12);
      if (n < 0 || 16 + n > b.length) continue;
      const link = url(b.toString('utf8', 16, 16 + n));
      const name = text16(b, 16 + ((n + 3) & ~3));
      tab(x).nav.set(index, link ? { url: link, name: name || new URL(link).hostname } : null);
    }
    if (op === 24 && b.length >= 12) {
      const t = tab(id),
        n = b.readInt32LE(8);
      if (n <= 0) continue;
      const next = new Map();
      for (const [k, v] of t.nav) if (k < x || k >= x + n) next.set(k < x ? k : k - n, v);
      t.nav = next;
      if (t.selected >= x) t.selected = t.selected < x + n ? x - 1 : t.selected - n;
    }
  }
  return [...map.values()]
    .sort((a, b) => a.win - b.win || a.pos - b.pos)
    .flatMap((t) => {
      const item = t.nav.get(t.selected ?? [...t.nav.keys()].at(-1));
      return item ? [{ ...item, pin: !!t.pin, group: groups.get(t.group) || '' }] : [];
    })
    .slice(0, MAX_TABS);
}
function tabs(dir) {
  const sessions = fs.existsSync(path.join(dir, 'Sessions')) ? sub(dir, 'Sessions') : dir;
  const name = fs
    .readdirSync(sessions)
    .filter((k) => /^Session_\d+$/.test(k))
    .sort()
    .pop();
  if (name) return sessionTabs(fs.readFileSync(file(sessions, name, 64 * 1024 ** 2)));
  if (fs.existsSync(path.join(dir, 'Current Session')))
    return sessionTabs(fs.readFileSync(file(dir, 'Current Session')));
  // Tabs_* is the recently closed tab list, not the current window.
  return [];
}
function settings(pref, initial = {}) {
  const out = { ...initial };
  if (out.homepage && !url(out.homepage)) delete out.homepage;
  for (const [k, v] of Object.entries({
    suggestions: pref.search?.suggest_enabled,
    remember: pref.credentials_enable_service ?? pref.profile?.password_manager_enabled,
    verticalTabs: pref.vertical_tabs?.enabled ?? pref.browser?.vertical_tabs_enabled,
  }))
    if (typeof v === 'boolean') out[k] = v;
  const lang = pref.intl?.accept_languages;
  if (typeof lang === 'string') {
    try {
      const l = Intl.getCanonicalLocales(lang.split(',')[0].trim())[0];
      if (l?.includes('-')) out.locale = l;
    } catch {}
  }
  const keyword =
    pref.default_search_provider_data?.template_url_data?.keyword ??
    pref.default_search_provider?.keyword;
  const engines = new Map([
    ['google.com', 'Google'],
    ['bing.com', 'Bing'],
    ['yandex.ru', 'Yandex'],
    ['ya.ru', 'Yandex'],
    ['duckduckgo.com', 'DuckDuckGo'],
    ['search.brave.com', 'Brave'],
  ]);
  const name = engines.get(
    String(keyword || '')
      .toLowerCase()
      .replace(/^www\./, ''),
  );
  if (name) out.engine = name;
  if (pref.session?.restore_on_startup === 4 && Array.isArray(pref.session.startup_urls)) {
    const pages = [...new Set(pref.session.startup_urls.map(url).filter(Boolean))].slice(0, 30);
    if (pages.length) {
      out.startupPages = pages;
      out.restore = false;
    }
  }
  return out;
}
function siteOptions(pref) {
  const zooms = {},
    permissions = {};
  for (const dict of Object.values(pref.partition?.per_host_zoom_levels || {})) {
    for (const [host, record] of Object.entries(dict || {})) {
      const z = record?.zoom_level ?? record;
      if (typeof z === 'number' && Number.isFinite(z) && /^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(host))
        zooms[host.toLowerCase()] = Math.min(
          2.5,
          Math.max(0.5, Math.round(100 * Math.pow(1.2, z)) / 100),
        );
    }
  }
  const rules = pref.profile?.content_settings?.exceptions;
  for (const [key, perm] of [
    ['geolocation', 'geolocation'],
    ['notifications', 'notifications'],
  ]) {
    for (const [pattern, v] of Object.entries(rules?.[key] || {})) {
      if (![1, 2].includes(v?.setting) || Number(v.expiration) > 0) continue;
      const [primary, secondary] = pattern.split(',');
      if (
        !/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(primary) ||
        (secondary && secondary !== '*' && secondary !== primary) ||
        !url(primary)
      )
        continue;
      permissions[new URL(primary).origin + '|' + perm] = v.setting === 1;
    }
  }
  return { zooms, permissions };
}
function scan(dir, info, space) {
  const warnings = [];
  const prefs = available(warnings, 'Preferences', () => json(dir, 'Preferences'), {});
  const hist = available(warnings, 'History', () => history(dir), { items: [], count: 0 });
  const transfer = {
    token: randomUUID(),
    dir,
    space,
    history: hist.items,
    topSites: available(warnings, 'Top Sites', () => sites(dir)),
    tabs: available(warnings, 'Sessions', () => tabs(dir)),
    collections: available(warnings, 'Collections', () => collections(dir)),
    ...siteOptions(prefs),
    settings: settings(prefs, info.settings),
    extensions: info.extensions,
  };
  const preview = {
    ...info,
    token: transfer.token,
    historyCount: hist.items.length,
    historyTotal: hist.count,
    topSitesCount: transfer.topSites.length,
    tabsCount: transfer.tabs.length,
    collectionsCount: transfer.collections.length,
    zoomCount: Object.keys(transfer.zooms).length,
    permissions: transfer.permissions,
    settings: transfer.settings,
    warnings,
  };
  return { transfer, preview };
}
module.exports = { scan, sessionTabs, url, settings, siteOptions };
