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
    };
  }
  if (cmd === 'import') {
    const sid = ctx.state.active;
    const data = await call('import', arg);
    const history = arg?.history ? readChromiumHistory(ctx.lastInspectDir, 400) : [];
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
      loaded,
      failed: data.failed,
      extensions: ctx.extensions,
    };
  }
  throw Error('Unsupported request');
}

module.exports = { call, end, write, system, isDefaultBrowser };
