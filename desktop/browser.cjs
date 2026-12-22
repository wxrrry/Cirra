const { WebContentsView, Menu, clipboard, dialog, app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const signIn = require('./signin.cjs');
const STALL_MS = 18000;
const SEARCH_ENGINES = {
  Google: 'https://www.google.com/search?q=%s',
  Yandex: 'https://yandex.ru/search/?text=%s',
  Bing: 'https://www.bing.com/search?q=%s',
  DuckDuckGo: 'https://duckduckgo.com/?q=%s',
  Brave: 'https://search.brave.com/search?q=%s',
};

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
    else if (mod && k.shift && key === 'z') cmd = 'zen';
    else if (k.shift && key === 'escape') cmd = 'tasks';
    else if (mod && !k.alt && (key === '/' || key === '?')) cmd = 'shortcuts';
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

const FORCE_DARK_CSS = `
  html { filter: invert(0.92) hue-rotate(180deg) !important; background: #111 !important; }
  img, video, picture, canvas, svg, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }
`;

function applyForceDark(ctx, wc, rawUrl) {
  if (!wc || wc.isDestroyed()) return;
  let host = '';
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {}
  const enabled = !!(host && ctx.state?.forceDarkSites?.[host]);
  wc.executeJavaScript(
    `(() => {
      const id = '__cirra_force_dark__';
      const old = document.getElementById(id);
      if (${enabled ? 'true' : 'false'}) {
        if (!old) {
          const s = document.createElement('style');
          s.id = id;
          s.textContent = ${JSON.stringify(FORCE_DARK_CSS)};
          (document.head || document.documentElement).appendChild(s);
        }
      } else if (old) {
        old.remove();
      }
    })()`,
    true,
  ).catch(() => {});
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
  ctx.views.set(id,v)
 v.loginSource=ctx.openerSites?.get(id)||signIn.site(url)
 ctx.openerSites?.delete(id)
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
    if (valid(nextUrl)) ctx.send('open', { url: nextUrl, opener:id });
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
  wc.on('dom-ready', () => {
    const u = wc.getURL() || url;
    applyZoom(u);
    applyForceDark(ctx, wc, u);
  });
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
        ...signIn.remember(v,navUrl),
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
    if (main && valid(navUrl)) tell({ ...signIn.remember(v,navUrl),url: navUrl, name: wc.getTitle(), visit: true, ...info() });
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
        { label: 'Open link in new tab', click: () => ctx.send('open', { url: p.linkURL, opener:id }) },
        {
          label: 'Copy link',
          click: () =>
            clipboard.writeText(
              ctx.state?.stripTracking !== false
                ? require('./shield.cjs').cleanUrl(p.linkURL)
                : p.linkURL,
            ),
        },
        { label: 'Save link as…', click: () => wc.downloadURL(p.linkURL) },
      );
    if (p.mediaType === 'image')
      items.push({ label: 'Copy image', click: () => wc.copyImageAt(p.x, p.y) });
    if (p.isEditable) items.push({ label: 'Cut', click: () => wc.cut() });
    if (p.selectionText) {
      items.push({ label: 'Copy', click: () => wc.copy() });
      const sel = p.selectionText.trim().slice(0, 1500);
      if (sel) {
        const snippet = sel.length > 32 ? sel.slice(0, 32) + '…' : sel;
        items.push({
          label: `Search "${snippet}"`,
          click: () => {
            const tmpl =
              SEARCH_ENGINES[ctx.state?.engine] || ctx.state?.custom || SEARCH_ENGINES.Google;
            const searchUrl = tmpl.replace('%s', encodeURIComponent(sel.slice(0, 300)));
            if (valid(searchUrl)) ctx.send('open', { url: searchUrl, background: false });
          },
        });
        items.push({
          label: 'Translate selection',
          click: async () => {
            try {
              const target = (ctx.state?.locale || 'ru').split('-')[0];
              const res = await services.translate(sel, target);
              ctx.send('translation', res);
            } catch {
              ctx.send('toast', 'Could not translate text.');
            }
          },
        });
      }
    }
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
  const [w, h] = ctx.win.getContentSize();
  const top = ctx.zen ? 0 : 104;
  const availH = Math.max(h - top, 1);
  let xStart = ctx.zen ? 0 : ctx.rail || 72;
  if (ctx.sideView) {
    const sideW = Math.min(390, Math.max(260, Math.floor((w - xStart) * 0.42)));
    ctx.sideView.setBounds({ x: xStart, y: top, width: sideW, height: availH });
    xStart += sideW + 2;
  }
  if (!ctx.visible) return;
  const availW = Math.max(w - xStart, 1);
  if (ctx.splitView) {
    const leftW = Math.max(Math.floor(availW / 2) - 1, 1);
    const rightW = Math.max(availW - leftW - 2, 1);
    ctx.visible.setBounds({ x: xStart, y: top, width: leftW, height: availH });
    ctx.splitView.setBounds({ x: xStart + leftW + 2, y: top, width: rightW, height: availH });
  } else {
    ctx.visible.setBounds({ x: xStart, y: top, width: availW, height: availH });
  }
}

function sidebar(ctx, sid, url, rail) {
  ctx.rail = Math.max(56, Math.min(360, Number(rail) || 72));
  if (!url || !valid(url)) {
    if (ctx.sideView) {
      const old = ctx.sideView;
      ctx.sideView = null;
      ctx.win.contentView.removeChildView(old);
      if (!old.webContents.isDestroyed()) {
        old.webContents.removeAllListeners();
        old.webContents.close({ waitForBeforeUnload: false });
      }
      resize(ctx);
    }
    return;
  }
  if (ctx.sideView && ctx.sideUrl === url) {
    resize(ctx);
    return;
  }
  if (ctx.sideView) {
    const old = ctx.sideView;
    ctx.win.contentView.removeChildView(old);
    if (!old.webContents.isDestroyed()) {
      old.webContents.removeAllListeners();
      old.webContents.close({ waitForBeforeUnload: false });
    }
    ctx.sideView = null;
  }
  const ses = ctx.session(sid);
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
  v.webContents.setWindowOpenHandler(({ url: nextUrl }) => {
    if (valid(nextUrl)) ctx.send('open', { url: nextUrl });
    return { action: 'deny' };
  });
  v.webContents.loadURL(url).catch(() => {});
  ctx.sideView = v;
  ctx.sideUrl = url;
  ctx.win.contentView.addChildView(v);
  resize(ctx);
}

function show(
  ctx,
  sid,
  id,
  url,
  visible,
  rail,
  clean = false,
  splitId = '',
  splitUrl = '',
  splitClean = false,
  zen = false,
) {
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
            if (!ctx.visible && !old.webContents.isDestroyed() && !image.isEmpty()) {
              const sz = image.getSize();
              const scaled = sz.width > 960 ? image.resize({ width: 960 }) : image;
              ctx.send('preview', {
                id,
                src: 'data:image/jpeg;base64,' + scaled.toJPEG(65).toString('base64'),
              });
            }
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

  ctx.rail = Math.max(56, Math.min(360, Number(rail) || 72));
  ctx.zen = !!zen;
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
  const wc = view.webContents;
  if (!wc.isDestroyed()) {
    wc.removeAllListeners();
    wc.close({ waitForBeforeUnload: false });
  }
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
  } else if (cmd === 'forceDark') {
    applyForceDark(ctx, wc, wc.getURL());
  } else if (cmd === 'pip') {
    await wc
      .executeJavaScript(
        `(() => {
          if (document.pictureInPictureElement) { document.exitPictureInPicture(); return 'exit'; }
          const vids = [...document.querySelectorAll('video')].filter(v => v.readyState >= 1);
          if (!vids.length) return 'none';
          vids.sort((a,b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight));
          vids[0].requestPictureInPicture();
          return 'enter';
        })()`,
        true,
      )
      .then((res) => {
        if (res === 'none') ctx.send('toast', 'No video found on this page.');
      })
      .catch(() => ctx.send('toast', 'Picture-in-Picture is unavailable for this video.'));
  } else if (cmd === 'screenshot') {
    try {
      const img = await wc.capturePage();
      if (arg === 'copy') {
        clipboard.writeImage(img);
        ctx.send('toast', 'Screenshot copied');
        return true;
      }
      const { filePath } = await dialog.showSaveDialog(ctx.win, {
        defaultPath: path.join(app.getPath('downloads'), 'Cirra-Screenshot.png'),
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
      });
      if (filePath) {
        fs.writeFileSync(filePath, img.toPNG());
        ctx.send('toast', 'Screenshot saved');
        return true;
      }
    } catch {
      ctx.send('toast', 'Could not capture screenshot.');
    }
    return false;
  } else if (cmd === 'reader') {
    return wc.executeJavaScript(
      `(() => {
        const id = '__cirra_reader_overlay__';
        const existing = document.getElementById(id);
        if (existing) { existing.remove(); return false; }
        const src = document.querySelector('article') || document.querySelector('main') || document.body;
        const paras = [...src.querySelectorAll('h1,h2,h3,p,blockquote,li')]
          .map(el => ({ tag: el.tagName.toLowerCase(), text: (el.innerText || '').trim() }))
          .filter(x => x.text.length > (x.tag.startsWith('h') ? 2 : 30))
          .slice(0, 220);
        const root = document.createElement('div');
        root.id = id;
        root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#101718;color:#f2efe6;font:18px/1.72 Georgia,serif;padding:48px 24px 96px;';
        const box = document.createElement('div');
        box.style.cssText = 'max-width:720px;margin:0 auto;';
        const btn = document.createElement('button');
        btn.textContent = '× Close Reader';
        btn.style.cssText = 'position:fixed;top:18px;right:24px;padding:8px 14px;border-radius:999px;border:1px solid #ffffff28;background:#1b2829;color:#f2efe6;font:13px sans-serif;cursor:pointer;';
        btn.onclick = () => root.remove();
        root.appendChild(btn);
        const title = document.createElement('h1');
        title.textContent = document.title;
        title.style.cssText = 'font:600 32px/1.25 -apple-system,Segoe UI,sans-serif;margin:0 0 28px;color:#d7c9a6;';
        box.appendChild(title);
        for (const item of paras) {
          const el = document.createElement(item.tag === 'li' ? 'p' : item.tag);
          el.textContent = item.tag === 'li' ? '• ' + item.text : item.text;
          el.style.cssText = item.tag.startsWith('h')
            ? 'font:600 22px/1.35 -apple-system,Segoe UI,sans-serif;margin:26px 0 10px;color:#fff;'
            : 'margin:0 0 16px;';
          box.appendChild(el);
        }
        root.appendChild(box);
        document.body.appendChild(root);
        return true;
      })()`,
      true,
    );
  } else if (cmd === 'pdf') {
    const { filePath } = await dialog.showSaveDialog(ctx.win, {
      defaultPath: path.join(app.getPath('downloads'), 'Page.pdf'),
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (filePath) {
      try {
        const data = await wc.printToPDF({ printBackground: true });
        fs.writeFileSync(filePath, data);
        ctx.send('toast', 'PDF saved');
        return true;
      } catch {
        ctx.send('toast', 'Could not save PDF.');
      }
    }
    return false;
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

module.exports = { show, resize, keys, valid, action, drop, sidebar };
