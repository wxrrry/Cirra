const { app, BrowserWindow, ipcMain, Menu, session, powerMonitor, shell, clipboard } = require('electron');
const { randomUUID } = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const browser = require('./browser.cjs'),
  services = require('./services.cjs');
const core = require('./core.cjs'),
  { write } = core,
  memory = require('./memory.cjs');

const external = (args) => args.slice(1).find((a) => browser.valid(a));
app.on('will-quit', () => core.end());
app.setName('Cirra');
if (!app.isPackaged && process.env.CIRRA_TEST_PROFILE)
  app.setPath('userData', process.env.CIRRA_TEST_PROFILE);

// Apply QUIC / HTTP3 switch before ready so split-tunnel VPNs (e.g. FixNet) fall back to TCP HTTP/2 cleanly.
let disableQuic = true;
try {
  const profilePath = path.join(app.getPath('userData'), 'profile.json');
  if (fs.existsSync(profilePath)) {
    const parsed = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
    if (typeof parsed.disableQuic === 'boolean') disableQuic = parsed.disableQuic;
  }
} catch {}
if (disableQuic) app.commandLine.appendSwitch('disable-quic');
// Keep Chromium memory footprint tight across tabs and renderer processes.
app.commandLine.appendSwitch('renderer-process-limit', '6');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');
app.commandLine.appendSwitch('disk-cache-size', String(64 * 1024 * 1024));

app.userAgentFallback = services.cleanUserAgent(app.userAgentFallback);
app.enableSandbox();

const contexts = new Map(),
  home = path.resolve(__dirname, '../dist/index.html');
const prefs = {
  sandbox: true,
  webSecurity: true,
  contextIsolation: true,
  nodeIntegration: false,
  webviewTag: false,
};

function systemInfo() {
  return {
    ...services.getSystemLocaleInfo(),
    platform: process.platform,
    packaged: app.isPackaged,
    isDefaultBrowser: core.isDefaultBrowser(),
  };
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_, args) => {
    const ctx = [...contexts.values()].find((c) => !c.private);
    if (!ctx) {
      open(false, external(args));
      return;
    }
    const url = external(args);
    if (url) {
      if (ctx.ready) ctx.send('open', { url, background: false });
      else ctx.pending = url;
    }
    const win = ctx.win;
    if (win) {
      win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    return open(false, external(process.argv)).catch((e) => {
      require('electron').dialog.showErrorBox('Cirra', e.message);
      app.quit();
    });
  });
  app.on('window-all-closed', () => app.quit());
}

async function open(priv, pending) {
  const saved = priv ? {} : await core.call('load');
  const key = randomUUID();
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 930,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#617d7b',
    icon: path.resolve(__dirname, '../dist/assets/' + iconFile),
    webPreferences: { ...prefs, partition: 'ui-' + key, preload: path.join(__dirname, 'preload.cjs') },
  });
  const wc = win.webContents;
  const ctx = {
    win,
    key,
    private: priv,
    sessions: new Map(),
    cleanSessions: new Map(),
    extPopups: new Map(),
    views: new Map(),
    items: new Map(),
    pending,
    state: saved.profile ?? null,
    downloads: saved.downloads || [],
    extensions: saved.extensions || [],
    vault: saved.vault || [],
    session: (id) => services.getSession(ctx, id),
    send: (type, data) => {
      if (!wc.isDestroyed()) wc.send('cirra-event', type, data);
    },
  };
  contexts.set(wc.id, ctx);
  memory.monitor(ctx);
  ctx.downloads.forEach((d) => {
    if (d.status === 'progressing') d.status = 'interrupted';
  });
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.session.setPermissionRequestHandler((w, p, c) => c(false));
  browser.keys(ctx, wc);
  if (ctx.state && !ctx.state.cookies)
    await Promise.all(
      ctx.state.spaces.map((s) => ctx.session(s.id).clearStorageData({ storages: ['cookies'] })),
    );
  const uiLocale = ctx.state?.locale || services.getSystemLocaleInfo().locale;
  ctx.extensions = ctx.extensions.map((e) => services.enrichExtension(e, uiLocale));
  for (const e of ctx.extensions)
    if (e.enabled) {
      try {
        await ctx.session(e.space).extensions.loadExtension(e.path);
      } catch {
        e.enabled = false;
      }
    }
  win.on('resize', () => browser.resize(ctx));
  for (const event of ['maximize', 'unmaximize'])
    win.on(event, () => ctx.send('max', win.isMaximized()));
  win.once('ready-to-show', () => {
    if (!priv && !process.env.CIRRA_WINDOWED) win.maximize();
    win.show();
  });
  const wid = wc.id;
  win.on('close', () => {
    browser.sidebar(ctx, ctx.state?.active, '', 72);
    for (const w of ctx.extPopups.values()) if (!w.isDestroyed()) w.close();
    for (const id of ctx.views.keys()) browser.drop(ctx, id);
    for (const i of ctx.items.values()) i.cancel();
    clearTimeout(ctx.flush);
    if (!priv && ctx.state) write('profile', ctx.state).catch(() => {});
    for (const ses of [...ctx.sessions.values(), ...ctx.cleanSessions.values()]) {
      if (priv) services.clear(ses).catch(() => {});
      else if (!ctx.state.cookies) ses.clearStorageData({ storages: ['cookies'] }).catch(() => {});
    }
  });
  win.once('closed', () => contexts.delete(wid));
  await win.loadFile(home);
}

ipcMain.handle('cirra', async (event, method, ...args) => {
  const ctx = contexts.get(event.sender.id);
  if (
    !ctx ||
    event.senderFrame !== ctx.win.webContents.mainFrame ||
    event.senderFrame.url !== pathToFileURL(home).href
  )
    throw Error('Untrusted caller');
  const [a, b, c] = args;
  switch (method) {
    case 'ready': {
      ctx.ready = true;
      const u = ctx.pending;
      ctx.pending = null;
      return u;
    }
    case 'system':
      return core.system(ctx, a, b);
    case 'sleep':
      return memory.reduce(ctx, true);
    case 'purge':
      return memory.purge(ctx);
    case 'tasks':
      return memory.taskList(ctx);
    case 'sleepTab':
      browser.drop(ctx, a);
      ctx.send('sleep', a);
      return true;
    case 'sidebarView':
      return browser.sidebar(ctx, a, b, c);
    case 'cleanUrl':
      return require('./shield.cjs').cleanUrl(a);
    case 'memory':
      return memory.metrics(ctx);
    case 'suggest':
      return services.suggest(a, b);
    case 'translate':
      return services.translate(a, b);
    case 'wallpaper':
      return services.pickWallpaper(ctx, a);
    case 'backup':
      return services.backupProfile(ctx, a);
    case 'sync':
      return services.syncProfile(ctx, a, b);
    case 'network':
      return services.networkInfo(ctx, a, b, c);
    case 'init':
      return {
        state: ctx.state,
        ui: {
          private: ctx.private,
          max: ctx.win.isMaximized(),
          downloads: ctx.downloads,
          extensions: ctx.extensions,
          vault: services.listVault(ctx),
          system: systemInfo(),
        },
      };
    case 'save': {
      const tabs = new Set(a.spaces.flatMap((s) => s.tabs.map((t) => t.id)));
      for(const id of ctx.openerSites?.keys()||[])if(!tabs.has(id))ctx.openerSites.delete(id)
      for (const id of ctx.views.keys()) if (!tabs.has(id)) browser.drop(ctx, id);
      for (const s of ctx.state?.spaces || [])
        if (!a.spaces.some((o) => o.id === s.id)) {
          const ses = ctx.session(s.id);
          for (const e of ctx.extensions.filter((e) => e.space === s.id && e.enabled))
            ses.extensions.removeExtension(e.id);
          ctx.extensions = ctx.extensions.filter((e) => e.space !== s.id);
          if (!ctx.private) write('extensions', ctx.extensions);
          services.clear(ses).catch(() => {});
          ctx.sessions.delete(s.id);
          const cleanSes = ctx.cleanSessions.get(s.id);
          if (cleanSes) {
            services.clear(cleanSes).catch(() => {});
            ctx.cleanSessions.delete(s.id);
          }
        }
      ctx.state = a;
      if (!ctx.private) {
        clearTimeout(ctx.flush);
        ctx.flush = setTimeout(() => {
          write('profile', ctx.state).catch(() => ctx.send('toast', 'Could not save your profile.'));
        }, 250);
      }
      return;
    }
    case 'view':
      return browser.show(ctx, ...args);
    case 'navigate':
      if (browser.valid(b))
        ctx.views
          .get(a)
          ?.webContents.loadURL(b)
          .catch(() => {});
      return;
    case 'action':
      return browser.action(ctx, a, b, c);
    case 'autofill':
      return services.autofill(ctx, a, b);
    case 'installUpdate':
      return services.installUpdate(ctx, a);
    case 'applyProxy':
      if (a && typeof a === 'object') {
        ctx.state = { ...ctx.state, proxyMode: a.proxyMode, proxyRules: a.proxyRules };
      }
      return services.applyProxyAll(ctx);
    case 'shieldCheck':
      return require('./shield.cjs').shouldBlock(a, b !== false, c || {});
    case 'window': {
      const win = ctx.win;
      if (a === 0) win.minimize();
      if (a === 1) win.isMaximized() ? win.unmaximize() : win.maximize();
      if (a === 2) win.close();
      return;
    }
    case 'private':
      return open(true);
    case 'engaged':
      return (
        ctx.win.isFocused() && !ctx.win.isMinimized() && powerMonitor.getSystemIdleTime() < 60
      );
    case 'sites':
      return [...new Set((await ctx.session(a).cookies.get({})).map((k) => k.domain))].sort();
    case 'clear':
      return services.clear(ctx.session(a));
    case 'download':
      return services.control(ctx, a, b);
    case 'credential':
      return services.credential(ctx, a, b);
    case 'extension':
      return services.extension(ctx, a, b, c);
    case 'cities':
    case 'weather':
      return services.weather(method, a, b);
    case 'locate':
      return services.weather('locate');
    case 'favicon':
      return services.fetchFavicon(a);
    case 'copy':
      if (typeof a === 'string') {
        clipboard.writeText(a.slice(0, 4096));
        return true;
      }
      return false;
    case 'checkUpdate':
      return services.checkUpdate();
    case 'openSite':return require('./signin.cjs').open(ctx,a,b)
 case 'openerSite':{
 const src=ctx.views.get(b)
 const tab=ctx.state.spaces.find(s=>s.id===ctx.state.active)?.tabs.find(t=>t.id===a)
 const signIn=require('./signin.cjs')
 if(!src||src.webContents.isDestroyed()||!tab||!signIn.accountPage(tab.url))return
 const origin=signIn.site(src.webContents.getURL())
 if(!origin)return
 const target=ctx.views.get(a)
 if(!target){ctx.openerSites??=new Map();ctx.openerSites.set(a,origin)}
 else{target.loginSource=origin;if(signIn.accountPage(target.webContents.getURL()))ctx.send('page',{id:a,loginSource:origin})}
 return
 }
 case 'openExternal':
      if (
        typeof a === 'string' &&
        (a.startsWith('https://github.com/wxrrry/Cirra/') ||
          a.startsWith('https://objects.githubusercontent.com/'))
      ) {
        await shell.openExternal(a);
        return true;
      }
      return false;
    case 'export':
    case 'import':
      return services.bookmarks(ctx, method, a);
    default:
      throw Error('Unknown command');
  }
});
