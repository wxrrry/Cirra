const { app, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const fallback = require('./core-fallback.cjs');

const WEBKIT_EPOCH_OFFSET_MS = 11644473600000;

function readChromiumHistory(profileDir, limit = 400) {
  if (!profileDir) return [];
  const src = path.join(profileDir, 'History');
  if (!fs.existsSync(src)) return [];
  let tmp;
  let db;
  try {
    const { DatabaseSync } = require('node:sqlite');
    tmp = path.join(os.tmpdir(), `cirra-hist-${process.pid}-${Date.now()}.sqlite`);
    fs.copyFileSync(src, tmp);
    db = new DatabaseSync(tmp, { readOnly: true });
    const rows = db
      .prepare(
        "SELECT url, title, CAST(last_visit_time / 1000 AS INTEGER) AS visit_ms FROM urls WHERE url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT ?",
      )
      .all(limit);
    return rows
      .filter((r) => typeof r.url === 'string' && /^https?:\/\//i.test(r.url))
      .map((r) => {
        const rawMs = Number(r.visit_ms || 0);
        const ms = rawMs > 0 ? Math.floor(rawMs - WEBKIT_EPOCH_OFFSET_MS) : Date.now();
        return {
          name: String(r.title || r.url).slice(0, 320),
          url: r.url,
          time: ms > 0 ? ms : Date.now(),
        };
      });
  } catch {
    return [];
  } finally {
    try {
      db?.close();
    } catch {}
    if (tmp) {
      try {
        fs.rmSync(tmp, { force: true });
      } catch {}
    }
  }
}

function countChromiumHistory(profileDir) {
  if (!profileDir) return 0;
  const src = path.join(profileDir, 'History');
  if (!fs.existsSync(src)) return 0;
  let tmp;
  let db;
  try {
    const { DatabaseSync } = require('node:sqlite');
    tmp = path.join(os.tmpdir(), `cirra-histc-${process.pid}-${Date.now()}.sqlite`);
    fs.copyFileSync(src, tmp);
    db = new DatabaseSync(tmp, { readOnly: true });
    const row = db.prepare("SELECT COUNT(*) AS n FROM urls WHERE url LIKE 'http%'").get();
    return Number(row?.n || 0);
  } catch {
    return 0;
  } finally {
    try {
      db?.close();
    } catch {}
    if (tmp) {
      try {
        fs.rmSync(tmp, { force: true });
      } catch {}
    }
  }
}

function readChromiumTopSites(profileDir, limit = 12) {
  if (!profileDir) return [];
  const src = path.join(profileDir, 'Top Sites');
  if (!fs.existsSync(src)) return [];
  let tmp;
  let db;
  try {
    const { DatabaseSync } = require('node:sqlite');
    tmp = path.join(os.tmpdir(), `cirra-top-${process.pid}-${Date.now()}.sqlite`);
    fs.copyFileSync(src, tmp);
    db = new DatabaseSync(tmp, { readOnly: true });
    const rows = db
      .prepare("SELECT url, title FROM top_sites WHERE url LIKE 'http%' ORDER BY url_rank ASC LIMIT ?")
      .all(limit * 2);
    const seen = new Set();
    const out = [];
    for (const r of rows) {
      if (typeof r.url !== 'string' || !/^https?:\/\//i.test(r.url)) continue;
      if (seen.has(r.url)) continue;
      seen.add(r.url);
      let name = String(r.title || '').trim();
      if (!name) {
        try {
          name = new URL(r.url).hostname.replace(/^www\./, '');
        } catch {
          name = r.url;
        }
      }
      out.push({ name: name.slice(0, 80), url: r.url });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  } finally {
    try {
      db?.close();
    } catch {}
    if (tmp) {
      try {
        fs.rmSync(tmp, { force: true });
      } catch {}
    }
  }
}

function countChromiumTopSites(profileDir) {
  return readChromiumTopSites(profileDir, 12).length;
}

const STATIC_EXT_RE = /\.(png|jpe?g|gif|webp|svg|ico|css|js|mjs|woff2?|ttf|otf|map|json|xml)(\?|$)/i;

function readChromiumOpenTabs(profileDir, limit = 25) {
  if (!profileDir) return [];
  const candidates = [];
  const sessionsDir = path.join(profileDir, 'Sessions');
  if (fs.existsSync(sessionsDir)) {
    try {
      const files = fs
        .readdirSync(sessionsDir)
        .filter((n) => /^(Tabs|Session)_/.test(n))
        .map((n) => {
          const full = path.join(sessionsDir, n);
          return { full, name: n, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => {
          // Prefer Tabs_* then newest
          const ta = a.name.startsWith('Tabs_') ? 0 : 1;
          const tb = b.name.startsWith('Tabs_') ? 0 : 1;
          if (ta !== tb) return ta - tb;
          return b.mtime - a.mtime;
        });
      for (const f of files.slice(0, 2)) candidates.push(f.full);
    } catch {}
  }
  for (const legacy of ['Current Tabs', 'Current Session']) {
    const p = path.join(profileDir, legacy);
    if (fs.existsSync(p)) candidates.push(p);
  }
  const seen = new Set();
  const out = [];
  for (const file of candidates) {
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size === 0 || stat.size > 16 * 1024 * 1024) continue;
      const text = fs.readFileSync(file).toString('latin1');
      const matches = text.match(/https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]{4,512}/g) || [];
      for (let i = matches.length - 1; i >= 0; i--) {
        const raw = matches[i].replace(/[.,;'">)]+$/, '');
        if (STATIC_EXT_RE.test(raw)) continue;
        let parsed;
        try {
          parsed = new URL(raw);
        } catch {
          continue;
        }
        if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) continue;
        if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') continue;
        const href = parsed.href;
        if (seen.has(href)) continue;
        seen.add(href);
        out.push({
          name: parsed.hostname.replace(/^www\./, '').slice(0, 80),
          url: href,
        });
        if (out.length >= limit) return out;
      }
      if (out.length > 0) return out;
    } catch {}
  }
  return out;
}

let worker;

function getNativeExe() {
  if (process.platform !== 'win32') return null;
  const exe = app.isPackaged
    ? path.join(process.resourcesPath, 'cirra-core.exe')
    : path.join(__dirname, '../native/target/release/cirra-core.exe');
  return fs.existsSync(exe) ? exe : null;
}

function call(op, data) {
  const exe = getNativeExe();
  if (!exe) {
    return Promise.resolve().then(() => fallback.call(app.getPath('userData'), op, data));
  }
  if (!worker) {
    const child = spawn(exe, [app.getPath('userData')], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const queue = [];
    const fail = (err) => {
      if (worker?.child === child) worker = null;
      for (const waiter of queue.splice(0)) waiter.reject(err);
    };
    child.once('error', fail);
    child.stdin.on('error', fail);
    const lines = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => {
      let req = queue.shift();
      if (!req) return;
      try {
        const result = JSON.parse(line);
        if (result.error) req.reject(Error(result.error));
        else req.resolve(result.data);
      } catch (e) {
        req.reject(e);
      }
    });
    child.once('close', () => fail(Error('Rust service closed')));
    worker = { child, queue };
  }
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ op, data }) + '\n';
    worker.queue.push({ resolve, reject });
    worker.child.stdin.write(payload);
  });
}

function end() {
  if (worker) worker.child.stdin.end();
}

function write(name, value) {
  return call('save', { name, value }).catch((e) => {
    dialog.showErrorBox('Cirra · Cannot save ' + name, e.message);
    throw e;
  });
}

function isDefaultBrowser() {
  try {
    return app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https');
  } catch {
    return false;
  }
}

async function system(ctx, cmd, arg) {
  if (cmd === 'defaultStatus') {
    return {
      isDefault: isDefaultBrowser(),
      platform: process.platform,
      packaged: app.isPackaged,
    };
  }
  if (ctx.private) throw Error('Not available in private browsing');
  if (cmd === 'defaults') {
    if (process.platform === 'win32') {
      if (app.isPackaged) {
        await call('register', process.execPath);
        try {
          app.setAsDefaultProtocolClient('http');
          app.setAsDefaultProtocolClient('https');
        } catch {}
        await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Cirra');
      } else {
        await shell.openExternal('ms-settings:defaultapps');
      }
    } else if (process.platform === 'darwin') {
      try {
        app.setAsDefaultProtocolClient('http');
        app.setAsDefaultProtocolClient('https');
      } catch {}
      if (!isDefaultBrowser()) {
        await shell
          .openExternal('x-apple.systempreferences:com.apple.Desktop-Settings.extension')
          .catch(() => {});
      }
    } else {
      try {
        app.setAsDefaultProtocolClient('http');
        app.setAsDefaultProtocolClient('https');
      } catch {}
    }
    return isDefaultBrowser();
  }
  if (cmd === 'discover') return call('discover');
  if (cmd === 'inspect') {
    let source = arg;
    let resolvedDir = null;
    if (!Number.isInteger(arg)) {
      const { filePaths } = await dialog.showOpenDialog(ctx.win, {
        title: 'Choose a Chromium profile folder',
        properties: ['openDirectory'],
      });
      if (!filePaths.length) return;
      source = filePaths[0];
      resolvedDir = source;
    } else {
      try {
        const list = fallback.discover();
        if (list[arg]) resolvedDir = list[arg][1];
      } catch {}
    }
    const info = await call('inspect', source);
    ctx.lastInspectDir = resolvedDir;
    return {
      ...info,
      historyCount: resolvedDir ? countChromiumHistory(resolvedDir) : 0,
      topSitesCount: resolvedDir ? countChromiumTopSites(resolvedDir) : 0,
      tabsCount: resolvedDir ? readChromiumOpenTabs(resolvedDir, 25).length : 0,
    };
  }
  if (cmd === 'import') {
    const sid = ctx.state.active;
    const data = await call('import', arg);
    const history = arg?.history ? readChromiumHistory(ctx.lastInspectDir, 400) : [];
    const topSites = arg?.topSites ? readChromiumTopSites(ctx.lastInspectDir, 12) : [];
    const tabs = arg?.tabs ? readChromiumOpenTabs(ctx.lastInspectDir, 25) : [];
    const services = require('./services.cjs');
    const loaded = [];
    let confirmed = false;
    if (data.copied.length === 1) {
      const names = data.copied.map((item) => item.name).join('\n• ');
      const { response } = await dialog.showMessageBox(ctx.win, {
        message: 'Load ' + data.copied[0].name + '?',
        detail: 'Only install extensions you trust.\n\n• ' + names,
        buttons: ['Cancel', 'Load'],
        defaultId: 1,
        cancelId: 0,
      });
      confirmed = response === 1;
    } else if (data.copied.length > 1) {
      const names = data.copied.map((item) => '• ' + item.name).join('\n');
      const { response } = await dialog.showMessageBox(ctx.win, {
        message: 'Load ' + data.copied.length + ' extensions?',
        detail:
          'Only install extensions you trust. This confirmation covers all selected extensions:\n\n' +
          names,
        buttons: ['Cancel', 'Load all'],
        defaultId: 1,
        cancelId: 0,
      });
      confirmed = response === 1;
    }
    if (confirmed) {
      for (const item of data.copied) {
        try {
          const list = await services.extension(ctx, 'install', sid, null, item.path, {
            skipConfirm: true,
          });
          if (list.some((e) => e.path === item.path)) loaded.push(item.name);
          else data.failed.push(item.name);
        } catch {
          data.failed.push(item.name);
        }
      }
    } else {
      for (const item of data.copied) data.failed.push(item.name);
    }
    return {
      settings: data.settings,
      links: data.links,
      history,
      topSites,
      tabs,
      loaded,
      failed: data.failed,
      extensions: ctx.extensions,
    };
  }
  throw Error('Unsupported request');
}

module.exports = { call, end, write, system, isDefaultBrowser };
