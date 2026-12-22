const { app, session, dialog, shell, clipboard, safeStorage, BrowserWindow, net } = require('electron');
const fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const { valid } = require('./browser.cjs');
const file = (n) => path.join(app.getPath('userData'), n + '.json');
function read(name, fallback) {
  if (!fs.existsSync(file(name))) return fallback;
  return JSON.parse(fs.readFileSync(file(name), 'utf8'));
}
function write(name, data) {
  const dest = file(name);
  fs.writeFileSync(dest + '.tmp', JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(dest + '.tmp', dest);
}
const clear = async (ses) => {
  await Promise.all([ses.clearStorageData(), ses.clearCache(), ses.clearAuthCache()]);
};
function getSession(ctx, id) {
  if (ctx.sessions.has(id)) return ctx.sessions.get(id);
  if (!ctx.state?.spaces.some((s) => s.id === id) || !/^[-a-f0-9]{36}$/.test(id))
    throw Error('Unknown space');
  const ses = session.fromPartition((ctx.private ? 'private-' + ctx.key : 'persist:cirra-') + id);
  ctx.sessions.set(id, ses);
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
  ses.webRequest.onBeforeSendHeaders((details, cb) => {
    const headers = details.requestHeaders;
    headers['Accept-Language'] = ctx.state.locale + ',en;q=0.8';
    cb({ requestHeaders: headers });
  });
  return ses;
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
    total: item.getTotalBytes(),
    received: 0,
  };
  if (!ctx.state.askDownload && /\.(pdf|jpg|png|gif|webp|mp4|mp3|txt|csv|zip)$/i.test(name)) {
    const out = path.join(app.getPath('downloads'), name);
    if (!fs.existsSync(out) && !ctx.downloads.some((v) => v.path === out)) item.setSavePath(out);
  }
  ctx.items.set(id, item);
  ctx.downloads.unshift(d);
  function notify() {
    ctx.send('downloads', ctx.downloads);
  }
  notify();
  item.on('updated', () => {
    d.received = item.getReceivedBytes();
    d.total = item.getTotalBytes();
    notify();
  });
  item.once('done', (_, status) => {
    d.status = status;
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
  return ctx.vault.map(({ secret, ...rest }) => rest);
}
async function credential(ctx, cmd, arg) {
  if (ctx.private || !(await safeStorage.isAsyncEncryptionAvailable())) throw Error('Unavailable');
  if (cmd === 'put' && ctx.state.remember && valid(arg.url)) {
    ctx.vault.push({
      id: randomUUID(),
      url: new URL(arg.url).origin,
      name: arg.name,
      secret: (await safeStorage.encryptStringAsync(arg.password)).toString('base64'),
    });
  }
  if (cmd === 'delete') ctx.vault = ctx.vault.filter((v) => v.id !== arg);
  if (cmd === 'copy') {
    const entry = ctx.vault.find((v) => v.id === arg);
    if (entry)
      clipboard.writeText(
        (await safeStorage.decryptStringAsync(Buffer.from(entry.secret, 'base64'))).result,
      );
  } else write('vault', ctx.vault);
  return listVault(ctx);
}
async function extension(ctx, cmd, sid, id) {
  if (ctx.private) throw Error('Private session');
  const ses = ctx.session(sid),
    ext = ses.extensions;
  let e = ctx.extensions.find((e) => e.id === id && e.space === sid);
  if (cmd === 'install') {
    let { filePaths } = await dialog.showOpenDialog(ctx.win, { properties: ['openDirectory'] });
    if (filePaths.length) {
      const folder = filePaths[0],
        man = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
      const permissions = [
        ...(man.permissions || []),
        ...(man.host_permissions || []),
        ...(man.content_scripts || []).flatMap((c) => c.matches || []),
      ];
      if (
        (
          await dialog.showMessageBox(ctx.win, {
            message: 'Load ' + man.name + '?',
            detail:
              'Only install code you trust. Declared permissions: ' + (permissions.join(', ') || 'none'),
            buttons: ['Cancel', 'Load'],
            cancelId: 0,
          })
        ).response === 1
      ) {
        let x = await ext.loadExtension(folder);
        ctx.extensions = ctx.extensions.filter((v) => v.space !== sid || v.id !== x.id);
        ctx.extensions.push({
          space: sid,
          id: x.id,
          path: folder,
          name: x.name,
          permissions,
          options: man.options_page || man.options_ui?.page,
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
    }
    if (cmd === 'options' && e.enabled && e.options) {
      const url = new URL(e.options, 'chrome-extension://' + id + '/');
      if (url.protocol === 'chrome-extension:' && url.host === id) {
        const w = new BrowserWindow({
          parent: ctx.win,
          webPreferences: {
            session: ses,
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        });
        w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        w.webContents.on('will-navigate', (e) => e.preventDefault());
        await w.loadURL(url.href);
      }
    }
  }
  write('extensions', ctx.extensions);
  return ctx.extensions;
}
async function weather(cmd, a, b) {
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
      filters: [{ name: 'Bookmarks', extensions: ['html', 'htm'] }],
      properties: ['openFile'],
    });
    if (filePaths[0]) return fs.readFileSync(filePaths[0], 'utf8');
  } else {
    const esc = (s) =>
      String(s || '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
    const { filePath } = await dialog.showSaveDialog(ctx.win, {
      defaultPath: 'Cirra bookmarks.html',
      filters: [{ name: 'Bookmarks', extensions: ['html'] }],
    });
    if (filePath)
      fs.writeFileSync(
        filePath,
        '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<meta charset="utf-8"><title>Cirra</title><h1>Bookmarks</h1><DL><p>\n' +
          links
            .filter((l) => valid(l.url))
            .map(
              (l) =>
                '<DT><A HREF="' +
                esc(l.url) +
                '" DATA-FOLDER="' +
                esc(l.group) +
                '" DATA-CATEGORY="' +
                esc(l.category) +
                '">' +
                esc(l.name) +
                '</A>',
            )
            .join('\n') +
          '\n</DL>',
      );
  }
}
module.exports = {
  read,
  write,
  getSession,
  clear,
  control,
  credential,
  listVault,
  extension,
  weather,
  bookmarks,
};
