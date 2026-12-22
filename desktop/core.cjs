const { app, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');

const path = require('node:path');
const readline = require('node:readline');
const fallback = require('./core-fallback.cjs');

const migration = require('./migration.cjs');
const preferences = require('./preferences.cjs');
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

  if (cmd === 'siteFile') return preferences.preview(ctx);
  if (cmd === 'siteApply') return preferences.apply(ctx, arg);
  if (cmd === 'cancelTransfer') {
    delete ctx.transfer;
    delete ctx.pendingPreferences;
    return;
  }
  if (cmd === 'showHelper') {
    const dir = app.isPackaged
      ? path.join(process.resourcesPath, 'Edge-Preferences')
      : path.resolve(__dirname, '../Edge-Preferences');
    if (await shell.openPath(dir)) throw Error('Folder unavailable');
    return;
  }
  if (cmd === 'discover') {
    ctx.sources = fallback
      .discover()
      .sort(([a], [b]) => Number(b.startsWith('Edge')) - Number(a.startsWith('Edge')));
    return ctx.sources.map(([name]) => name);
  }
  if (cmd === 'inspect') {
    delete ctx.transfer;
    let selected;
    if (Number.isInteger(arg)) {
      selected = ctx.sources?.[arg];
      if (!selected) throw Error('Unknown profile');
    } else {
      const { filePaths } = await dialog.showOpenDialog(ctx.win, {
        title: 'Edge / Chromium',
        properties: ['openDirectory'],
      });
      if (!filePaths.length) return;
      selected = [path.basename(filePaths[0]), filePaths[0]];
    }
    const dir = fs.realpathSync(selected[1]);
    const info = await call('inspect', dir);
    const { preview, transfer } = migration.scan(dir, info, ctx.state.active);
    ctx.transfer = transfer;
    return {
      ...preview,
      source: selected[0],
      extensions: preview.extensions.map((e) => ({
        ...e,
        installed: ctx.extensions.some(
          (x) =>
            x.space === transfer.space &&
            (x.id === e.id || path.basename(x.path).startsWith(e.id + '-')),
        ),
      })),
    };
  }
  if (cmd === 'import') {
    const sid = ctx.state.active;
    const plan = ctx.transfer;
    if (!plan || plan.space !== sid || arg.token !== plan.token)
      throw Error('Select this profile again');
    delete ctx.transfer;
    const keys = Array.isArray(arg.keys) ? arg.keys : [];
    const settings = arg.settings
      ? Object.fromEntries(Object.entries(plan.settings).filter(([k]) => keys.includes(k)))
      : {};
    const permissions = Object.fromEntries(
      Object.entries(plan.permissions).filter(([k]) => arg.permissions?.includes(k)),
    );
    const extensions = plan.extensions
      .filter(
        (e) =>
          arg.extensions?.includes(e.id) &&
          !ctx.extensions.some(
            (x) => x.space === sid && (x.id === e.id || path.basename(x.path).startsWith(e.id + '-')),
          ),
      )
      .map((e) => e.id);
    const data = await call('import', { bookmarks: !!arg.bookmarks, settings: false, extensions });
    const history = arg.history ? plan.history : [];
    const topSites = arg.topSites ? plan.topSites : [];
    const tabs = arg.tabs ? plan.tabs : [];
    const services = require('./services.cjs');
    const loaded = [];
    const ru = ctx.state.locale?.startsWith('ru');
    let confirmed = false;
    if (data.copied.length) {
      const names = data.copied.map((v) => '• ' + v.name).join('\n');
      const { response } = await dialog.showMessageBox(ctx.win, {
        message: (ru ? 'Загрузить расширения? ' : 'Load extensions? ') + data.copied.length,
        detail:
          (ru
            ? 'Устанавливайте только доверенные расширения. Локальные копии обновляются вручную.'
            : 'Only install extensions you trust. Local copies require manual updates.') +
          '\n\n' +
          names,
        buttons: ru ? ['Отмена', 'Загрузить'] : ['Cancel', 'Load'],
        defaultId: 0,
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
      settings,
      permissions,
      zooms: arg.zooms ? plan.zooms : {},
      collections: arg.collections ? plan.collections : [],
      links: data.links.filter((l) => migration.url(l.url)),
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
