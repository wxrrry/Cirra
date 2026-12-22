const { app, session, dialog, shell, clipboard, safeStorage, BrowserWindow, net } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { valid } = require('./browser.cjs');
const { call, write } = require('./core.cjs');
const shield = require('./shield.cjs');

const FAHRENHEIT_REGIONS = new Set(['US', 'BS', 'BZ', 'KY', 'PW']);

function cleanUserAgent(raw) {
  const base = String(raw || app.userAgentFallback || '');
  return base
    .replace(/\s*Cirra\/[^\s]+/gi, '')
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getSystemLocaleInfo() {
  let rawLanguages = [];
  if (!app.isPackaged && process.env.CIRRA_TEST_LOCALE) {
    rawLanguages = [process.env.CIRRA_TEST_LOCALE];
  } else {
    try {
      rawLanguages = app.getPreferredSystemLanguages() || [];
    } catch {}
  }
  let fallbackLocale = 'en-US';
  if (!app.isPackaged && process.env.CIRRA_TEST_LOCALE) {
    fallbackLocale = process.env.CIRRA_TEST_LOCALE;
  } else {
    try {
      fallbackLocale = app.getLocale() || 'en-US';
    } catch {}
  }
  const normalize = (tag) => {
    try {
      return Intl.getCanonicalLocales(String(tag || '').replace(/_/g, '-'))[0] || '';
    } catch {
      return '';
    }
  };
  const languages = [];
  for (const tag of [...rawLanguages, fallbackLocale]) {
    const n = normalize(tag);
    if (n && !languages.includes(n)) languages.push(n);
  }
  const locale = languages[0] || 'en-US';
  let h12 = false;
  try {
    const resolved = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions();
    h12 = resolved.hour12 === true;
  } catch {}
  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {}
  const region = (locale.split('-')[1] || '').toUpperCase();
  const fahrenheit = FAHRENHEIT_REGIONS.has(region);
  return { locale, languages, timezone, h12, fahrenheit };
}

function buildAcceptLanguage(locale, extraLanguages = []) {
  const items = [];
  const push = (tag) => {
    const clean = String(tag || '').trim();
    if (!clean) return;
    if (!items.includes(clean)) items.push(clean);
    const base = clean.split('-')[0];
    if (base && base !== clean && !items.includes(base)) items.push(base);
  };
  push(locale);
  for (const l of extraLanguages) push(l);
  push('en-US');
  push('en');
  return items
    .slice(0, 8)
    .map((tag, i) => (i === 0 ? tag : `${tag};q=${Math.max(0.1, 1 - i * 0.1).toFixed(1)}`))
    .join(',');
}

function safeJson(file) {
  try {
    let buf = fs.readFileSync(file);
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      buf = buf.subarray(3);
    }
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return null;
  }
}

function resolveMessage(folder, raw, defaultLocale, uiLocale) {
  if (typeof raw !== 'string') return '';
  const m = /^__MSG_(.+)__$/.exec(raw);
  if (!m) return raw;
  const key = m[1];
  const candidates = [];
  const addLoc = (l) => {
    if (!l || typeof l !== 'string') return;
    const norm = l.replace(/-/g, '_');
    for (const v of [norm, norm.split('_')[0]]) {
      if (v && /^[A-Za-z0-9_]+$/.test(v) && !candidates.includes(v)) candidates.push(v);
    }
  };
  addLoc(uiLocale);
  addLoc(defaultLocale);
  addLoc('en');
  addLoc('en_US');
  for (const loc of candidates) {
    const data = safeJson(path.join(folder, '_locales', loc, 'messages.json'));
    const msg = data?.[key]?.message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return raw;
}

function pickBestIcon(folder, manifest) {
  const iconObjects = [
    manifest.icons,
    typeof manifest.action?.default_icon === 'object' ? manifest.action.default_icon : null,
    typeof manifest.browser_action?.default_icon === 'object'
      ? manifest.browser_action.default_icon
      : null,
  ].filter(Boolean);
  const candidates = [];
  for (const obj of iconObjects) {
    for (const [sz, rel] of Object.entries(obj)) {
      if (typeof rel === 'string') candidates.push({ size: Number(sz) || 0, rel });
    }
  }
  if (typeof manifest.action?.default_icon === 'string') {
    candidates.push({ size: 32, rel: manifest.action.default_icon });
  }
  if (typeof manifest.browser_action?.default_icon === 'string') {
    candidates.push({ size: 32, rel: manifest.browser_action.default_icon });
  }
  const preferred = [128, 96, 64, 48, 32, 24, 16];
  candidates.sort((a, b) => {
    const ia = preferred.indexOf(a.size);
    const ib = preferred.indexOf(b.size);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return b.size - a.size;
  });
  const root = path.resolve(folder);
  for (const c of candidates) {
    const target = path.resolve(root, c.rel.replace(/^\/+/, ''));
    if (!target.startsWith(root + path.sep)) continue;
    try {
      const stat = fs.statSync(target);
      if (!stat.isFile() || stat.size > 65536) continue;
      const ext = path.extname(target).toLowerCase();
      const mime =
        ext === '.svg'
          ? 'image/svg+xml'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.gif'
                ? 'image/gif'
                : ext === '.ico'
                  ? 'image/x-icon'
                  : 'image/png';
      return `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
    } catch {}
  }
  return '';
}

function readExtensionMeta(folder, uiLocale) {
  const manifest = safeJson(path.join(folder, 'manifest.json'));
  if (!manifest || typeof manifest !== 'object') return null;
  const defLoc = typeof manifest.default_locale === 'string' ? manifest.default_locale : 'en';
  const name = resolveMessage(folder, manifest.name, defLoc, uiLocale) || manifest.name || 'Extension';
  const description = resolveMessage(folder, manifest.description, defLoc, uiLocale) || '';
  const version = typeof manifest.version === 'string' ? manifest.version : '';
  const options = manifest.options_page ?? manifest.options_ui?.page ?? null;
  const popup =
    manifest.action?.default_popup ??
    manifest.browser_action?.default_popup ??
    manifest.page_action?.default_popup ??
    null;
  const icon = pickBestIcon(folder, manifest);
  const perms = new Set();
  for (const key of [
    'permissions',
    'host_permissions',
    'optional_permissions',
    'optional_host_permissions',
  ]) {
    if (Array.isArray(manifest[key])) {
      for (const item of manifest[key]) if (typeof item === 'string') perms.add(item);
    }
  }
  if (Array.isArray(manifest.content_scripts)) {
    for (const c of manifest.content_scripts) {
      if (Array.isArray(c?.matches)) {
        for (const v of c.matches) if (typeof v === 'string') perms.add(v);
      }
    }
  }
  return {
    name,
    description,
    version,
    options,
    popup,
    icon,
    permissions: [...perms].sort(),
  };
}

function enrichExtension(entry, uiLocale) {
  if (!entry?.path || !fs.existsSync(entry.path)) return entry;
  const meta = readExtensionMeta(entry.path, uiLocale);
  if (!meta) return entry;
  return {
    ...entry,
    name: meta.name || entry.name,
    description: meta.description,
    version: meta.version,
    options: meta.options ?? entry.options,
    popup: meta.popup,
    icon: meta.icon,
    permissions: meta.permissions,
    pinned: typeof entry.pinned === 'boolean' ? entry.pinned : !!meta.popup,
  };
}

const clear = async (ses) => {
  await Promise.all([ses.clearStorageData(), ses.clearCache(), ses.clearAuthCache()]);
};

function applySessionProxy(ses, st) {
  const mode = st?.proxyMode || 'system';
  if (mode === 'direct') {
    return ses.setProxy({ mode: 'direct' }).catch(() => {});
  }
  if (mode === 'custom' && typeof st?.proxyRules === 'string' && st.proxyRules.trim()) {
    return ses.setProxy({ mode: 'fixed_servers', proxyRules: st.proxyRules.trim() }).catch(() => {});
  }
  return ses.setProxy({ mode: 'system' }).catch(() => {});
}

function applyProxyAll(ctx) {
  const list = [...ctx.sessions.values(), ...(ctx.cleanSessions ? ctx.cleanSessions.values() : [])];
  return Promise.all(list.map((ses) => applySessionProxy(ses, ctx.state)));
}

function configureSession(ctx, ses, id) {
  const sys = getSystemLocaleInfo();
  const ua = cleanUserAgent(app.userAgentFallback);
  const getAcceptLang = () =>
    buildAcceptLanguage(ctx.state?.locale || sys.locale, sys.languages);
  ses.setUserAgent(ua, getAcceptLang());
  applySessionProxy(ses, ctx.state);

  function permitted(wc, permission, url) {
    if (!wc || wc.isDestroyed() || !valid(url) || !valid(wc.getURL())) return false;
    const origin = new URL(url).origin;
    if (new URL(wc.getURL()).origin !== origin || !origin.startsWith('https://')) return false;
    return ctx.state.spaces.find((s) => s.id === id)?.permissions[origin + '|' + permission] === true;
  }
  ses.setPermissionCheckHandler((wc, p, origin) => permitted(wc, p, origin));
  ses.setPermissionRequestHandler((wc, p, cb, d) =>
    cb(!!d.isMainFrame && permitted(wc, p, d.requestingUrl)),
  );
  ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (_, item) => download(ctx, id, item));
  ses.webRequest.onBeforeRequest((details, cb) => {
    if (
      details.resourceType === 'mainFrame' &&
      details.method === 'GET' &&
      ctx.state?.stripTracking !== false
    ) {
      const cleaned = shield.cleanUrl(details.url);
      if (cleaned !== details.url) {
        cb({ redirectURL: cleaned });
        return;
      }
    }
    const enabled = ctx.state?.shield !== false;
    if (shield.shouldBlock(details, enabled, ctx.state?.shieldAllow)) {
      const host = shield.getHost(details.referrer || details.webContents?.getURL?.() || '');
      if (host) ctx.send('shield', { host });
      cb({ cancel: true });
      return;
    }
    cb({ cancel: false });
  });
  ses.webRequest.onBeforeSendHeaders((details, cb) => {
    const headers = { ...details.requestHeaders };
    headers['Accept-Language'] = getAcceptLang();
    if (headers['User-Agent']) headers['User-Agent'] = cleanUserAgent(headers['User-Agent']);
    cb({ requestHeaders: headers });
  });
  return ses;
}

function getSession(ctx, id) {
  if (ctx.sessions.has(id)) return ctx.sessions.get(id);
  if (!ctx.state?.spaces.some((s) => s.id === id) || !/^[-a-f0-9]{36}$/.test(id))
    throw Error('Unknown space');
  const ses = session.fromPartition((ctx.private ? 'private-' + ctx.key : 'persist:cirra-') + id);
  ctx.sessions.set(id, ses);
  return configureSession(ctx, ses, id);
}

function getCleanSession(ctx, id) {
  if (!ctx.cleanSessions) ctx.cleanSessions = new Map();
  if (ctx.cleanSessions.has(id)) return ctx.cleanSessions.get(id);
  if (!ctx.state?.spaces.some((s) => s.id === id) || !/^[-a-f0-9]{36}$/.test(id))
    throw Error('Unknown space');
  const ses = session.fromPartition(
    (ctx.private ? 'private-clean-' + ctx.key : 'persist:cirra-clean-') + id,
  );
  ctx.cleanSessions.set(id, ses);
  return configureSession(ctx, ses, id);
}

async function networkInfo(ctx, sid, url, clean = false) {
  const ses = clean ? getCleanSession(ctx, sid) : ctx.session(sid);
  let proxy = 'DIRECT';
  try {
    if (valid(url)) proxy = (await ses.resolveProxy(url)) || 'DIRECT';
  } catch {}
  const extensionsActive = clean
    ? 0
    : ctx.extensions.filter((e) => e.space === sid && e.enabled).length;
  return { proxy, extensionsActive, clean: !!clean };
}

function download(ctx, sid, item) {
  const id = randomUUID(),
    url = item.getURL(),
    name = path.basename(item.getFilename()).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || 'download';
  const d = {
    name,
    id,
    sid,
    url,
    type: item.getMimeType(),
    time: Date.now(),
    status: 'progressing',
    paused: false,
    total: item.getTotalBytes(),
    received: 0,
  };
  if (!ctx.state.askDownload && /\.(pdf|jpg|png|gif|webp|mp4|mp3|txt|csv|zip)$/i.test(name)) {
    const out = path.join(app.getPath('downloads'), name);
    if (!fs.existsSync(out) && !ctx.downloads.some((v) => v.path === out)) item.setSavePath(out);
  }
  ctx.items.set(id, item);
  ctx.downloads.unshift(d);
  if (ctx.downloads.length > 200) ctx.downloads.length = 200;
  function notify() {
    ctx.send('downloads', ctx.downloads);
  }
  notify();
  item.on('updated', () => {
    d.received = item.getReceivedBytes();
    d.total = item.getTotalBytes();
    d.paused = item.isPaused();
    notify();
  });
  item.once('done', (_, status) => {
    d.status = status;
    d.paused = false;
    d.received = item.getReceivedBytes();
    d.path = item.getSavePath();
    ctx.items.delete(id);
    if (status === 'completed') ctx.send('count', sid);
    if (!ctx.private) write('downloads', ctx.downloads);
    notify();
  });
}

async function control(ctx, cmd, id) {
  const d = ctx.downloads.find((v) => v.id === id);
  if (!d) return;
  if (cmd === 'cancel') ctx.items.get(id)?.cancel();
  if (cmd === 'pause') {
    const it = ctx.items.get(id);
    if (it && !it.isPaused()) {
      it.pause();
      d.paused = true;
      ctx.send('downloads', ctx.downloads);
    }
  }
  if (cmd === 'resume') {
    const it = ctx.items.get(id);
    if (it && it.canResume()) {
      it.resume();
      d.paused = false;
      ctx.send('downloads', ctx.downloads);
    }
  }
  if (cmd === 'retry') {
    if (!valid(d.url) || !ctx.state.spaces.some((s) => s.id === d.sid))
      return 'Open the original page to try this download again.';
    ctx.session(d.sid).downloadURL(d.url);
  }
  if (cmd === 'remove') {
    ctx.downloads = ctx.downloads.filter((v) => v.id !== id);
    if (!ctx.private) write('downloads', ctx.downloads);
    ctx.send('downloads', ctx.downloads);
  }
  if (d.status !== 'completed' || !d.path) return;
  if (cmd === 'show') shell.showItemInFolder(d.path);
  if (cmd === 'open') {
    const { response } = await dialog.showMessageBox(ctx.win, {
      type: 'question',
      message: 'Open this downloaded file?',
      detail: d.path,
      buttons: ['Cancel', 'Open'],
      defaultId: 0,
      cancelId: 0,
    });
    if (response === 1) return shell.openPath(d.path);
  }
}

function listVault(ctx) {
  return ctx.vault;
}

function compareSemver(a, b) {
  const parse = (s) =>
    String(s || '')
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .slice(0, 3)
      .map((x) => Number.parseInt(x, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

async function checkUpdate() {
  const currentVersion = app.getVersion();
  const res = await net.fetch('https://api.github.com/repos/wxrrry/Cirra/releases/latest', {
    credentials: 'omit',
    signal: AbortSignal.timeout(8000),
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Cirra/' + currentVersion,
    },
  });
  if (!res.ok) throw Error('Update service unavailable');
  const data = await res.json();
  const tag = String(data.tag_name || '').trim();
  const latestVersion = tag.replace(/^v/i, '');
  const releaseUrl = String(data.html_url || 'https://github.com/wxrrry/Cirra/releases/latest');
  const assets = Array.isArray(data.assets) ? data.assets : [];
  const findAsset = (...names) => {
    for (const n of names) {
      const hit = assets.find((a) => a?.name === n && typeof a.browser_download_url === 'string');
      if (hit) return hit.browser_download_url;
    }
    return '';
  };
  const downloadUrl =
    process.platform === 'win32'
      ? findAsset('Cirra-Setup-x64.exe', 'Cirra-Windows-x64.zip') || releaseUrl
      : process.platform === 'darwin'
        ? findAsset('Cirra-macOS-arm64.dmg', 'Cirra-macOS-arm64.zip') || releaseUrl
        : releaseUrl;
  return {
    available: !!latestVersion && compareSemver(latestVersion, currentVersion) > 0,
    currentVersion,
    latestVersion,
    tag,
    name: String(data.name || tag),
    releaseUrl,
    downloadUrl,
  };
}

function parseCsvRows(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const delim=src.split(/\r?\n/,1)[0].includes(';')?';':',';const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

async function importPasswordsCsv(ctx, rawCsvText) {
  if (ctx.private || !(await safeStorage.isAsyncEncryptionAvailable())) throw Error('Unavailable');
  let content = '';
  if (typeof rawCsvText === 'string') {
    if (Buffer.byteLength(rawCsvText, 'utf8') > 8 * 1024 * 1024) throw Error('File too large');
    content = rawCsvText;
  } else {
    const { filePaths } = await dialog.showOpenDialog(ctx.win, {
      filters: [{ name: 'Passwords CSV', extensions: ['csv'] }],
      properties: ['openFile'],
    });
    if (!filePaths.length) return null;
    if (fs.statSync(filePaths[0]).size > 8 * 1024 * 1024) throw Error('File too large');
    content = fs.readFileSync(filePaths[0], 'utf8');
  }
  const rows = parseCsvRows(content);
  if (rows.length < 2) return { imported: 0, skipped: 0, vault: ctx.vault };
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => headers.findIndex((h) => names.includes(h));
  const iUrl = col('url', 'origin', 'website', 'uri','адрес','сайт','веб-сайт', 'signon_realm');
  const iUser = col('username', 'login','имя пользователя','логин', 'user', 'email');
  const iPass = col('password', 'pass','пароль');
  if (iUrl < 0 || iPass < 0) throw Error('Invalid passwords CSV header');
  const seen = new Set(ctx.vault.map((v) => `${v.url}|${v.name}`));
  let imported = 0;
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const rawUrl = (r[iUrl] || '').trim();
    const password = r[iPass] || '';
    const username = iUser >= 0 ? (r[iUser] || '').trim() : '';
    if (!valid(rawUrl) || !password) {
      skipped++;
      continue;
    }
    const origin = new URL(rawUrl).origin;
    const key = `${origin}|${username}`;
    if (seen.has(key)) {
      skipped++;
      continue;
    }
    const secret = (await safeStorage.encryptStringAsync(password)).toString('base64');
    ctx.vault = await call('vault', {
      action: 'put',
      item: { id: randomUUID(), url: origin, name: username, secret },
    });
    seen.add(key);
    imported++;
  }
  return { imported, skipped, vault: ctx.vault };
}

async function credential(ctx, cmd, arg) {
  if (cmd === 'importCsv') return importPasswordsCsv(ctx, arg);
  if (ctx.private || !(await safeStorage.isAsyncEncryptionAvailable())) throw Error('Unavailable');
  if (cmd === 'copy') {
    const ciphertext = await call('vault', { action: 'copy', id: arg });
    clipboard.writeText(
      (await safeStorage.decryptStringAsync(Buffer.from(ciphertext, 'base64'))).result,
    );
  } else if (cmd === 'delete') {
    ctx.vault = await call('vault', { action: 'delete', id: arg });
  } else if (cmd === 'put' && ctx.state.remember && valid(arg.url)) {
    const secret = (await safeStorage.encryptStringAsync(arg.password)).toString('base64');
    ctx.vault = await call('vault', {
      action: 'put',
      item: { id: randomUUID(), url: new URL(arg.url).origin, name: arg.name, secret },
    });
  }
  return ctx.vault;
}

function openExtensionWindow(ctx, ses, extEntry, targetPath, isPopup) {
  if (!ctx.extPopups) ctx.extPopups = new Map();
  const key = extEntry.space + ':' + extEntry.id + ':' + (isPopup ? 'popup' : 'options');
  const existing = ctx.extPopups.get(key);
  if (existing && !existing.isDestroyed()) {
    existing.focus();
    return;
  }
  const url = new URL(targetPath, 'chrome-extension://' + extEntry.id + '/');
  if (url.protocol !== 'chrome-extension:' || url.host !== extEntry.id) return;
  const bounds = ctx.win.getBounds();
  const width = isPopup ? 390 : 760;
  const height = isPopup ? 540 : 620;
  const opts = {
    width,
    height,
    minWidth: isPopup ? 280 : 480,
    minHeight: isPopup ? 300 : 400,
    parent: ctx.win,
    title: extEntry.name,
    autoHideMenuBar: true,
    resizable: true,
    backgroundColor: '#14201f',
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
  if (isPopup) {
    opts.x = Math.max(bounds.x + 24, bounds.x + bounds.width - width - 24);
    opts.y = bounds.y + 108;
  }
  const w = new BrowserWindow(opts);
  ctx.extPopups.set(key, w);
  w.on('closed', () => {
    if (ctx.extPopups.get(key) === w) ctx.extPopups.delete(key);
  });
  w.webContents.setWindowOpenHandler(({ url: nextUrl }) => {
    if (valid(nextUrl)) ctx.send('open', { url: nextUrl });
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (ev, nextUrl) => {
    try {
      const next = new URL(nextUrl);
      if (next.protocol === 'chrome-extension:' && next.host === extEntry.id) return;
      if (valid(nextUrl)) {
        ev.preventDefault();
        ctx.send('open', { url: nextUrl });
        return;
      }
    } catch {}
    ev.preventDefault();
  });
  w.loadURL(url.href).catch(() => {});
}

async function extension(ctx, cmd, sid, id, imported, opts = {}) {
  if (ctx.private) throw Error('Private session');
  const ses = ctx.session(sid),
    ext = ses.extensions;
  const uiLocale = ctx.state?.locale || getSystemLocaleInfo().locale;
  let e = ctx.extensions.find((e) => e.id === id && e.space === sid);
  if (cmd === 'install') {
    let { filePaths } = imported
      ? { filePaths: [imported] }
      : await dialog.showOpenDialog(ctx.win, { properties: ['openDirectory'] });
    if (filePaths.length) {
      const folder = filePaths[0],
        man = await call('manifest', folder);
      const rich = readExtensionMeta(folder, uiLocale) || {};
      const permissions = rich.permissions || man.permissions || [];
      const displayName = rich.name || man.name;
      const approved =
        opts?.skipConfirm === true ||
        (
          await dialog.showMessageBox(ctx.win, {
            message: 'Load ' + displayName + '?',
            detail:
              'Only install code you trust. Declared permissions: ' +
              (permissions.join(', ') || 'none'),
            buttons: ['Cancel', 'Load'],
            cancelId: 0,
          })
        ).response === 1;
      if (approved) {
        let x = await ext.loadExtension(folder);
        ctx.extensions = ctx.extensions.filter((v) => v.space !== sid || v.id !== x.id);
        ctx.extensions.push({
          space: sid,
          id: x.id,
          path: folder,
          name: rich.name || x.name,
          description: rich.description || '',
          version: rich.version || '',
          icon: rich.icon || '',
          popup: rich.popup || null,
          options: rich.options ?? man.options ?? null,
          permissions,
          pinned: !!rich.popup,
          enabled: true,
        });
      }
    }
  } else if (e) {
    if (cmd === 'toggle' || cmd === 'remove') {
      if (e.enabled) ext.removeExtension(id);
      else if (cmd === 'toggle') await ext.loadExtension(e.path);
      e.enabled = !e.enabled;
      if (cmd === 'remove') ctx.extensions.splice(ctx.extensions.indexOf(e), 1);
    } else if (cmd === 'pin') {
      e.pinned = !e.pinned;
    } else if (cmd === 'popup' && e.enabled && e.popup) {
      openExtensionWindow(ctx, ses, e, e.popup, true);
      return ctx.extensions;
    } else if (cmd === 'options' && e.enabled && e.options) {
      openExtensionWindow(ctx, ses, e, e.options, false);
      return ctx.extensions;
    }
  }
  await write('extensions', ctx.extensions);
  return ctx.extensions;
}

async function locate() {
  try {
    const res = await net.fetch('https://get.geojs.io/v1/ip/geo.json', {
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = await res.json();
      const lat = Number(data.latitude);
      const lon = Number(data.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const name = [data.city, data.country_code || data.country].filter(Boolean).join(', ');
        return { name: name || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon };
      }
    }
  } catch {}
  const res = await net.fetch('https://ipwho.is/', {
    credentials: 'omit',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error('Location service unavailable');
  const data = await res.json();
  if (data?.success === false || !Number.isFinite(Number(data.latitude))) {
    throw Error('Could not detect location');
  }
  const name = [data.city, data.country_code || data.country].filter(Boolean).join(', ');
  return {
    name: name || `${Number(data.latitude).toFixed(2)}, ${Number(data.longitude).toFixed(2)}`,
    lat: Number(data.latitude),
    lon: Number(data.longitude),
  };
}

async function weather(cmd, a, b) {
  if (cmd === 'locate') return locate();
  let url;
  if (cmd === 'cities')
    url =
      'https://geocoding-api.open-meteo.com/v1/search?count=7&name=' +
      encodeURIComponent(String(a).slice(0, 100));
  else
    url =
      'https://api.open-meteo.com/v1/forecast?latitude=' +
      Number(a) +
      '&longitude=' +
      Number(b) +
      '&current=temperature_2m,weather_code';
  const res = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw Error('Weather service unavailable');
  const data = await res.json();
  if (cmd === 'cities') return data.results || [];
  if (!Number.isFinite(data.current?.temperature_2m)) throw Error('No current temperature');
  return data.current;
}

async function bookmarks(ctx, cmd, links) {
  if (cmd === 'import') {
    const { filePaths } = await dialog.showOpenDialog(ctx.win, {
      filters: [{ name: 'HTML bookmarks', extensions: ['html', 'htm'] }],
      properties: ['openFile'],
    });
    if (!filePaths.length) return '';
    if (fs.statSync(filePaths[0]).size > 8 * 1024 * 1024) throw Error('File too large');
    return fs.readFileSync(filePaths[0], 'utf8');
  }
  const { filePath } = await dialog.showSaveDialog(ctx.win, {
    defaultPath: path.join(app.getPath('documents'), 'Cirra Bookmarks.html'),
    filters: [{ name: 'HTML bookmarks', extensions: ['html'] }],
  });
  if (filePath) fs.writeFileSync(filePath, await call('export', links));
}

async function fetchFavicon(rawUrl) {
  if (!valid(rawUrl)) return '';
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return '';
  }
  const origin = parsed.origin;
  const isLocal = /^(localhost|127\.|\[::1\]|10\.|192\.168\.)/i.test(parsed.hostname);
  const candidates = isLocal
    ? [origin + '/favicon.ico']
    : [
        'https://www.google.com/s2/favicons?sz=64&domain_url=' + encodeURIComponent(origin),
        origin + '/favicon.ico',
      ];
  for (const url of candidates) {
    try {
      const res = await net.fetch(url, {
        credentials: 'omit',
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const rawType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!rawType.startsWith('image/')) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length || buf.length > 24576) continue;
      return `data:${rawType};base64,${buf.toString('base64')}`;
    } catch {}
  }
  return '';
}

async function autofill(ctx, tabId, credId) {
  if (ctx.private || !(await safeStorage.isAsyncEncryptionAvailable())) return false;
  const view = ctx.views.get(tabId);
  const wc = view?.webContents;
  if (!wc || wc.isDestroyed()) return false;
  const pageUrl = wc.getURL();
  if (!valid(pageUrl) || !pageUrl.startsWith('https://')) return false;
  const entry = ctx.vault.find((v) => v.id === credId);
  if (!entry || new URL(entry.url).origin !== new URL(pageUrl).origin) return false;
  const ciphertext = await call('vault', { action: 'copy', id: credId });
  const password = (await safeStorage.decryptStringAsync(Buffer.from(ciphertext, 'base64'))).result;
  const script = `(() => {
    const user = ${JSON.stringify(String(entry.name || ''))};
    const pass = ${JSON.stringify(String(password || ''))};
    const setVal = (el, val) => {
      if (!el) return false;
      const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
      if (proto && proto.set) proto.set.call(el, val);
      else el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    };
    const passInputs = [...document.querySelectorAll('input[type="password"]')].filter((el) => el.offsetParent !== null);
    if (!passInputs.length) return false;
    const pEl = passInputs[0];
    setVal(pEl, pass);
    if (user) {
      const form = pEl.form || document;
      const userInputs = [...form.querySelectorAll('input[type="email"], input[type="text"], input[name*="user" i], input[name*="mail" i], input[name*="login" i], input:not([type])')]
        .filter((el) => el.offsetParent !== null && el !== pEl);
      if (userInputs.length) setVal(userInputs[userInputs.length - 1], user);
    }
    return true;
  })()`;
  return wc.executeJavaScript(script, true);
}

async function installUpdate(ctx, downloadUrl) {
  if (
    typeof downloadUrl !== 'string' ||
    (!downloadUrl.startsWith('https://github.com/wxrrry/Cirra/') &&
      !downloadUrl.startsWith('https://objects.githubusercontent.com/'))
  ) {
    throw Error('Invalid update URL');
  }
  const res = await net.fetch(downloadUrl, {
    credentials: 'omit',
    signal: AbortSignal.timeout(180000),
    headers: { 'User-Agent': 'Cirra/' + app.getVersion() },
  });
  if (!res.ok || !res.body) throw Error('Download failed');
  const total = Number(res.headers.get('content-length') || 0);
  const fileName = decodeURIComponent(path.basename(new URL(res.url || downloadUrl).pathname)) || 'Cirra-update';
  const dest =
    process.platform === 'win32'
      ? path.join(os.tmpdir(), 'Cirra-Setup-x64.exe')
      : path.join(app.getPath('downloads'), fileName);
  const out = fs.createWriteStream(dest);
  let received = 0;
  let lastPct = -1;
  try {
    for await (const chunk of res.body) {
      out.write(chunk);
      received += chunk.length;
      if (total > 0) {
        const pct = Math.min(100, Math.floor((received * 100) / total));
        if (pct !== lastPct) {
          lastPct = pct;
          ctx.send('updateProgress', pct);
        }
      }
    }
    await new Promise((resolve, reject) => {
      out.end(() => resolve());
      out.on('error', reject);
    });
  } catch (e) {
    out.destroy();
    throw e;
  }
  ctx.send('updateProgress', 100);
  if (process.platform === 'win32' && dest.toLowerCase().endsWith('.exe')) {
    const child = spawn(dest, ['/UPDATE'], { detached: true, stdio: 'ignore' });
    child.unref();
    setTimeout(() => app.quit(), 400);
    return { launched: true, path: dest };
  }
  if (process.platform === 'darwin') {
    await shell.openPath(dest);
    return { launched: true, path: dest };
  }
  shell.showItemInFolder(dest);
  return { launched: false, path: dest };
}

async function suggest(query, engine = 'Google') {
  const q = String(query || '').trim().slice(0, 120);
  if (q.length < 2) return [];
  const enc = encodeURIComponent(q);
  const url =
    engine === 'Yandex'
      ? `https://suggest.yandex.ru/suggest-ya.cgi?v=4&part=${enc}`
      : engine === 'DuckDuckGo'
        ? `https://duckduckgo.com/ac/?q=${enc}&type=list`
        : `https://suggestqueries.google.com/complete/search?client=firefox&q=${enc}`;
  try {
    const res = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(2500) });
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.[1]) ? data[1] : [];
    return list.filter((s) => typeof s === 'string').slice(0, 6);
  } catch {
    return [];
  }
}

async function translate(text, targetLang = 'ru') {
  const source = String(text || '').trim().slice(0, 1500);
  if (!source) return { source: '', translated: '', detectedLang: '' };
  const tl = String(targetLang || 'ru').split('-')[0].toLowerCase() || 'ru';
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(source)}`;
  const res = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw Error('Translation service unavailable');
  const data = await res.json();
  const translated = Array.isArray(data?.[0])
    ? data[0].map((seg) => (Array.isArray(seg) ? seg[0] || '' : '')).join('')
    : '';
  return {
    source,
    translated: translated || source,
    detectedLang: typeof data?.[2] === 'string' ? data[2] : '',
  };
}

async function pickWallpaper(ctx, spaceId) {
  if (!spaceId || !/^[-a-f0-9]{36}$/.test(spaceId)) throw Error('Invalid space');
  const { filePaths } = await dialog.showOpenDialog(ctx.win, {
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    properties: ['openFile'],
  });
  if (!filePaths.length) return null;
  const src = filePaths[0];
  if (fs.statSync(src).size > 6 * 1024 * 1024) throw Error('Image exceeds 6 MB');
  const ext = path.extname(src).toLowerCase() || '.png';
  const dir = path.join(app.getPath('userData'), 'wallpapers');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, spaceId + ext);
  fs.copyFileSync(src, dest);
  return require('node:url').pathToFileURL(dest).href + '?v=' + Date.now();
}

async function backupProfile(ctx, cmd) {
  if (ctx.private) throw Error('Not available in private browsing');
  if (cmd === 'export') {
    const { filePath } = await dialog.showSaveDialog(ctx.win, {
      defaultPath: path.join(app.getPath('documents'), 'Cirra-Backup.cirra'),
      filters: [{ name: 'Cirra Profile Backup', extensions: ['cirra', 'json'] }],
    });
    if (!filePath) return null;
    const payload = {
      format: 'cirra-backup',
      version: app.getVersion(),
      exportedAt: Date.now(),
      state: ctx.state,
    };
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { exported: true, path: filePath };
  }
  if (cmd === 'import') {
    const { filePaths } = await dialog.showOpenDialog(ctx.win, {
      filters: [{ name: 'Cirra Profile Backup', extensions: ['cirra', 'json'] }],
      properties: ['openFile'],
    });
    if (!filePaths.length) return null;
    if (fs.statSync(filePaths[0]).size > 16 * 1024 * 1024) throw Error('File too large');
    const parsed = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
    const nextState = parsed?.state || parsed;
    if (!nextState || !Array.isArray(nextState.spaces) || !nextState.spaces.length) {
      throw Error('Invalid Cirra backup file');
    }
    return { imported: true, state: nextState };
  }
  throw Error('Unsupported backup command');
}

async function syncProfile(ctx, cmd, arg) {
  if (ctx.private) throw Error('Unavailable in private mode');
  const tokenPath = path.join(app.getPath('userData'), 'sync-token.bin');
  const getStatus = () => ({
    connected: fs.existsSync(tokenPath),
    gistId: ctx.state?.syncGistId || '',
    lastSync: ctx.state?.syncLastAt || 0,
  });
  if (cmd === 'status') return getStatus();
  if (cmd === 'clearToken') {
    try {
      if (fs.existsSync(tokenPath)) fs.unlinkSync(tokenPath);
    } catch {}
    if (ctx.state) {
      ctx.state.syncGistId = '';
      ctx.state.syncLastAt = 0;
    }
    return getStatus();
  }
  if (cmd === 'saveToken') {
    const token = String(arg?.token || '').trim();
    if (!token || token.length < 10) throw Error('Invalid token');
    if (!(await safeStorage.isAsyncEncryptionAvailable())) throw Error('OS encryption unavailable');
    const enc = await safeStorage.encryptStringAsync(token);
    fs.writeFileSync(tokenPath, enc);
    if (ctx.state && typeof arg?.gistId === 'string') {
      ctx.state.syncGistId = arg.gistId.trim();
    }
    return getStatus();
  }
  if (!fs.existsSync(tokenPath)) throw Error('Not connected');
  if (!(await safeStorage.isAsyncEncryptionAvailable())) throw Error('OS encryption unavailable');
  const raw = fs.readFileSync(tokenPath);
  const token = (await safeStorage.decryptStringAsync(raw)).result;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Cirra/' + app.getVersion(),
    'Content-Type': 'application/json',
  };
  let gistId = String(arg?.gistId || ctx.state?.syncGistId || '').trim();
  if (cmd === 'push') {
    const payload = {
      format: 'cirra-sync',
      version: app.getVersion(),
      syncedAt: Date.now(),
      state: ctx.state,
    };
    const body = JSON.stringify({
      description: 'Cirra Browser Profile Sync',
      public: false,
      files: {
        'cirra-sync.json': { content: JSON.stringify(payload) },
      },
    });
    const url = gistId ? `https://api.github.com/gists/${encodeURIComponent(gistId)}` : 'https://api.github.com/gists';
    const res = await net.fetch(url, {
      method: gistId ? 'PATCH' : 'POST',
      headers,
      body,
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw Error(`GitHub API ${res.status}`);
    const data = await res.json();
    const nextGistId = String(data.id || gistId);
    const lastSync = Date.now();
    if (ctx.state) {
      ctx.state.syncGistId = nextGistId;
      ctx.state.syncLastAt = lastSync;
      write('profile', ctx.state).catch(() => {});
    }
    return { ok: true, gistId: nextGistId, lastSync };
  }
  if (cmd === 'pull') {
    if (!gistId) {
      const listRes = await net.fetch('https://api.github.com/gists?per_page=30', {
        headers,
        credentials: 'omit',
        signal: AbortSignal.timeout(12000),
      });
      if (!listRes.ok) throw Error(`GitHub API ${listRes.status}`);
      const gists = await listRes.json();
      const found = Array.isArray(gists) ? gists.find((g) => g?.files?.['cirra-sync.json']) : null;
      if (!found?.id) throw Error('No Cirra sync gist found');
      gistId = String(found.id);
    }
    const res = await net.fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      headers,
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw Error(`GitHub API ${res.status}`);
    const data = await res.json();
    const file = data?.files?.['cirra-sync.json'];
    if (!file) throw Error('cirra-sync.json missing in gist');
    const content = file.truncated && file.raw_url
      ? await (await net.fetch(file.raw_url, { headers, credentials: 'omit', signal: AbortSignal.timeout(15000) })).text()
      : String(file.content || '');
    const parsed = JSON.parse(content);
    const nextState = parsed?.state || parsed;
    if (!nextState || !Array.isArray(nextState.spaces) || !nextState.spaces.length) {
      throw Error('Invalid synced profile');
    }
    const lastSync = Date.now();
    nextState.syncGistId = gistId;
    nextState.syncLastAt = lastSync;
    return { ok: true, gistId, lastSync, state: nextState };
  }
  throw Error('Unknown sync command');
}

module.exports = {
  getSession,
  getCleanSession,
  applyProxyAll,
  networkInfo,
  cleanUserAgent,
  getSystemLocaleInfo,
  enrichExtension,
  clear,
  control,
  listVault,
  credential,
  autofill,
  extension,
  weather,
  locate,
  checkUpdate,
  installUpdate,
  fetchFavicon,
  suggest,
  translate,
  pickWallpaper,
  backupProfile,
  syncProfile,
  bookmarks,
};
