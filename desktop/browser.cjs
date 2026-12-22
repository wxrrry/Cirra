const { WebContentsView, Menu, clipboard, dialog, app } = require('electron');
const path = require('node:path');

const STALL_MS = 18000;

function valid(u) {
  try {
    const url = new URL(u);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function keys(ctx, wc) {
  wc.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return;
    let key = k.key.toLowerCase(),
      cmd;
    const mod = k.control || (process.platform === 'darwin' && k.meta);
    if (mod && k.shift && key === 't') cmd = 'reopen';
    else if (mod && k.shift && key === 'n') cmd = 'n';
    else if (mod && k.shift && key === 'i') cmd = 'devtools';
    else if (mod && !k.alt && ['l', 't', 'w', 'r', 'h', 'd', 'j', 'f', 'k', 'm', 'tab'].includes(key))
      cmd = key === 'tab' && k.shift ? 'prev' : key;
    else if (mod && !k.alt && (key === '=' || key === '+')) cmd = 'zoomIn';
    else if (mod && !k.alt && (key === '-' || key === '_')) cmd = 'zoomOut';
    else if (mod && !k.alt && key === '0') cmd = 'zoomReset';
    else if (mod && !k.alt && /^[1-9]$/.test(key)) cmd = 'tab' + key;
    else if (key === 'f5' || key === 'escape') cmd = key;
    else if (key === 'f12') cmd = 'devtools';
    else if (key === 'f11') {
      e.preventDefault();
      ctx.win.setFullScreen(!ctx.win.isFullScreen());
      return;
    } else if (k.alt && key === 'arrowleft') cmd = 'back';
    else if (k.alt && key === 'arrowright') cmd = 'forward';
    if (cmd) {
      if (cmd !== 'escape') e.preventDefault();
      if (cmd === 'l' || cmd === 'f' || cmd === 'k') ctx.win.webContents.focus();
      ctx.send('key', cmd);
    }
  });
}

function getZoomForUrl(ctx, rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    const z = ctx.state?.zooms?.[host];
    return typeof z === 'number' && z >= 0.5 && z <= 2.5 ? z : 1;
  } catch {
    return 1;
  }
}

function makeView(ctx, sid, id, url, clean = false) {
  const services = require('./services.cjs');
  const ses = clean ? services.getCleanSession(ctx, sid) : ctx.session(sid);
  const v = new WebContentsView({
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
      safeDialogs: true,
      plugins: false,
    },
  });
  v._clean = !!clean;
  v._sid = sid;
  let wc = v.webContents;
  ctx.views.set(id, v);
  require('./memory.cjs').watch(v);
  let stallTimer = null;
  const clearStall = () => {
    if (stallTimer) {
      clearTimeout(stallTimer);
      stallTimer = null;
    }
  };
  const tell = (data) => {
    if (!wc.isDestroyed()) ctx.send('page', { id, clean: !!clean, ...data });
  };
  const info = () => ({
    back: wc.navigationHistory.canGoBack(),
    forward: wc.navigationHistory.canGoForward(),
  });
  const resolveRoute = async (targetUrl) => {
    try {
      return valid(targetUrl) ? (await ses.resolveProxy(targetUrl)) || 'DIRECT' : 'DIRECT';
    } catch {
      return 'DIRECT';
    }
  };
  const applyZoom = (targetUrl) => {
    const z = getZoomForUrl(ctx, targetUrl);
    if (!wc.isDestroyed()) {
      wc.setZoomFactor(z);
      tell({ zoom: z });
    }
  };
  keys(ctx, wc);
  wc.on('destroyed', clearStall);
  wc.setWindowOpenHandler(({ url: nextUrl }) => {
    if (valid(nextUrl)) ctx.send('open', { url: nextUrl });
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, u) => {
    if (!valid(u)) e.preventDefault();
  });
  wc.on('will-redirect', (e, u, _, main) => {
    if (main && !valid(u)) e.preventDefault();
  });
  wc.on('will-attach-webview', (e) => e.preventDefault());
  wc.on('found-in-page', (_, result) => {
    tell({ find: { active: result.activeMatchOrdinal, total: result.matches } });
  });
  wc.on('media-started-playing', () => tell({ audible: true }));
  wc.on('media-paused', () => tell({ audible: false }));
  wc.on('dom-ready', () => applyZoom(wc.getURL() || url));
  wc.on('did-start-loading', () => {
    tell({ loading: true, error: '', errorCode: 0, stalled: false });
    clearStall();
    stallTimer = setTimeout(async () => {
      if (wc.isDestroyed() || !wc.isLoadingMainFrame()) return;
      const currentUrl = wc.getURL() || url;
      const proxy = await resolveRoute(currentUrl);
      tell({
        loading: false,
        stalled: true,
        proxy,
        error:
          'This page is taking too long to respond. Try opening it without extensions or check your VPN/proxy route.',
      });
    }, STALL_MS);
  });
  wc.on('did-finish-load', clearStall);
  wc.on('did-stop-loading', () => {
    clearStall();
    tell({ loading: false, stalled: false, muted: wc.isAudioMuted(), ...info() });
  });
  wc.on('did-navigate', (_, navUrl) => {
    clearStall();
    if (valid(navUrl)) {
      applyZoom(navUrl);
      resolveRoute(navUrl).then((proxy) => tell({ proxy }));
      tell({
        url: navUrl,
        name: wc.getTitle() || new URL(navUrl).hostname,
        visit: true,
        error: '',
        errorCode: 0,
        stalled: false,
        muted: wc.isAudioMuted(),
        ...info(),
      });
    }
  });
  wc.on('did-navigate-in-page', (_, navUrl, main) => {
    if (main && valid(navUrl)) tell({ url: navUrl, name: wc.getTitle(), visit: true, ...info() });
  });
  wc.on('page-title-updated', (_, name) => tell({ name: name.slice(0, 320) }));
  wc.on('page-favicon-updated', async (_, urls) => {
    const page = wc.getURL();
    try {
      const src = urls.find((u) => valid(u) && new URL(u).origin === new URL(page).origin);
      if (!src) return;
      const res = await ses.fetch(src, {
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return;
      const chunks = [];
      let total = 0;
      for await (const chunk of res.body) {
        total += chunk.length;
        if (total > 24576) return;
        chunks.push(chunk);
      }
      if (!wc.isDestroyed() && page === wc.getURL())
        tell({
          icon:
            'data:image/' +
            res.headers.get('content-type').split(';')[0].split('/')[1] +
            ';base64,' +
            Buffer.concat(chunks).toString('base64'),
        });
    } catch {}
  });
  wc.on('did-fail-load', async (_, code, desc, failedUrl, main) => {
    clearStall();
    if (main && code !== -3) {
      const proxy = await resolveRoute(failedUrl || url);
      tell({
        loading: false,
        errorCode: code,
        proxy,
        stalled: false,
        error: desc || 'Network error',
      });
    }
  });
  wc.on('render-process-gone', () => {
    clearStall();
    tell({ error: 'This tab stopped responding. Reload it to continue.' });
  });
  wc.on('context-menu', (_, p) => {
    const items = [];
    if (valid(p.linkURL))
      items.push(
        { label: 'Open link in new tab', click: () => ctx.send('open', { url: p.linkURL }) },
        { label: 'Copy link', click: () => clipboard.writeText(p.linkURL) },
        { label: 'Save link as…', click: () => wc.downloadURL(p.linkURL) },
      );
    if (p.mediaType === 'image')
      items.push({ label: 'Copy image', click: () => wc.copyImageAt(p.x, p.y) });
    if (p.isEditable) items.push({ label: 'Cut', click: () => wc.cut() });
    if (p.selectionText) items.push({ label: 'Copy', click: () => wc.copy() });
    if (p.isEditable) items.push({ label: 'Paste', click: () => wc.paste() });
    if (items.length) items.push({ type: 'separator' });
    items.push(
      {
        label: 'Back',
        enabled: wc.navigationHistory.canGoBack(),
        click: () => wc.navigationHistory.goBack(),
      },
      { label: 'Reload', click: () => wc.reload() },
      { label: 'Inspect element', click: () => wc.inspectElement(p.x, p.y) },
    );
    Menu.buildFromTemplate(items).popup({ window: ctx.win });
  });
  wc.loadURL(url).catch(() => {});
  return v;
}

function resize(ctx) {
  if (!ctx.visible) return;
  const [w, h] = ctx.win.getContentSize();
  const availW = Math.max(w - ctx.rail, 1);
  const availH = Math.max(h - 104, 1);
  if (ctx.splitView) {
    const leftW = Math.max(Math.floor(availW / 2) - 1, 1);
    const rightW = Math.max(availW - leftW - 2, 1);
    ctx.visible.setBounds({ x: ctx.rail, y: 104, width: leftW, height: availH });
    ctx.splitView.setBounds({ x: ctx.rail + leftW + 2, y: 104, width: rightW, height: availH });
  } else {
    ctx.visible.setBounds({ x: ctx.rail, y: 104, width: availW, height: availH });
  }
}

function show(ctx, sid, id, url, visible, rail, clean = false, splitId = '', splitUrl = '', splitClean = false) {
  const space = ctx.state.spaces.find((s) => s.id === sid);
  if (!space?.tabs.some((t) => t.id === id)) return;
  const existing = ctx.views.get(id);
  if (existing && !!existing._clean !== !!clean) {
    drop(ctx, id);
  }
  const next = valid(url) ? ctx.views.get(id) || makeView(ctx, sid, id, url, clean) : null;
  if (next) next.last = Date.now();
  ctx.activity();
  const view = visible ? next : null;

  let splitNext = null;
  if (view && splitId && splitId !== id && valid(splitUrl) && space.tabs.some((t) => t.id === splitId)) {
    const existingSplit = ctx.views.get(splitId);
    if (existingSplit && !!existingSplit._clean !== !!splitClean) drop(ctx, splitId);
    splitNext = ctx.views.get(splitId) || makeView(ctx, sid, splitId, splitUrl, splitClean);
    if (splitNext) splitNext.last = Date.now();
  }

  if (ctx.splitView && ctx.splitView !== splitNext) {
    if (ctx.splitView !== view) ctx.win.contentView.removeChildView(ctx.splitView);
    ctx.splitView = null;
  }

  if (view !== ctx.visible) {
    if (ctx.visible) {
      const old = ctx.visible;
      if (next === old && !visible) {
        old.webContents
          .capturePage()
          .then((image) => {
            if (!ctx.visible && !old.webContents.isDestroyed() && !image.isEmpty())
              ctx.send('preview', {
                id,
                src: 'data:image/jpeg;base64,' + image.toJPEG(78).toString('base64'),
              });
          })
          .catch(() => {});
      }
      if (old !== splitNext) ctx.win.contentView.removeChildView(old);
    }
    ctx.visible = view;
    if (view) {
      ctx.win.contentView.addChildView(view);
      view.webContents.focus();
    } else if (!ctx.win.isDestroyed()) {
      ctx.win.webContents.focus();
    }
  }

  if (splitNext && splitNext !== ctx.splitView) {
    ctx.splitView = splitNext;
    ctx.win.contentView.addChildView(splitNext);
  }

  ctx.rail = rail === 56 ? 56 : 72;
  resize(ctx);
}

function drop(ctx, id) {
  const view = ctx.views.get(id);
  if (!view) return;
  if (view === ctx.visible) {
    ctx.win.contentView.removeChildView(view);
    ctx.visible = null;
  }
  if (view === ctx.splitView) {
    ctx.win.contentView.removeChildView(view);
    ctx.splitView = null;
  }
  ctx.views.delete(id);
  if (!view.webContents.isDestroyed()) view.webContents.close({ waitForBeforeUnload: false });
}

async function action(ctx, id, cmd, arg) {
  const wc = ctx.views.get(id)?.webContents;
  if (!wc || wc.isDestroyed()) return;
  if (cmd === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  else if (cmd === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (cmd === 'reload') wc.reload();
  else if (cmd === 'stop') wc.stop();
  else if (cmd === 'print') wc.print({});
  else if (cmd === 'find') {
    const text = String(arg?.text || '');
    if (text) wc.findInPage(text, { forward: arg?.forward !== false, findNext: !!arg?.next });
    else wc.stopFindInPage('clearSelection');
  } else if (cmd === 'stopFind') {
    wc.stopFindInPage('clearSelection');
  } else if (cmd === 'zoom') {
    const z = Math.max(0.5, Math.min(2.5, Number(arg) || 1));
    wc.setZoomFactor(z);
    ctx.send('page', { id, zoom: z });
  } else if (cmd === 'mute') {
    const next = typeof arg === 'boolean' ? arg : !wc.isAudioMuted();
    wc.setAudioMuted(next);
    ctx.send('page', { id, muted: next });
  } else if (cmd === 'devtools') {
    if (wc.isDevToolsOpened()) wc.closeDevTools();
    else wc.openDevTools({ mode: 'detach' });
  } else if (cmd === 'save') {
    const { filePath } = await dialog.showSaveDialog(ctx.win, {
      defaultPath: path.join(app.getPath('downloads'), 'Page.mhtml'),
      filters: [{ name: 'Web archive', extensions: ['mhtml'] }],
    });
    if (filePath)
      try {
        await wc.savePage(filePath, 'MHTML');
        ctx.send('toast', 'Page saved');
      } catch {
        ctx.send('toast', 'Could not save this page.');
      }
  }
}

module.exports = { show, resize, keys, valid, action, drop };
