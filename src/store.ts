import { useSyncExternalStore } from 'react';
declare const __APP_VERSION__: string;
export const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.6.0';
export const appShortVersion = appVersion.split('.').slice(0, 2).join('.');
export const id = () => crypto.randomUUID() as string;
export const themes = ['Cloudscape', 'Obsidian', 'Dune', 'Abyss', 'Mono', 'Forest'];
export const accents = ['#d7c9a6', '#bec6d9', '#ffcea0', '#87d5d3', '#e4e4e4', '#bfdbab'];
export const engines: Record<string, string> = {
  Google: 'https://www.google.com/search?q=%s',
  Yandex: 'https://yandex.ru/search/?text=%s',
  Bing: 'https://www.bing.com/search?q=%s',
  DuckDuckGo: 'https://duckduckgo.com/?q=%s',
  Brave: 'https://search.brave.com/search?q=%s',
};
export const categories = ['Bookmarks', 'Reading List', 'Collections', 'Saved Pages', 'Favorites'];
export type Link = {
  id: string;
  name: string;
  url: string;
  icon?: string;
  group?: string;
  category?: string;
  time?: number;
};
export type Tab = {
  id: string;
  url: string;
  name: string;
  icon?: string;
  pin?: boolean;
  group?: string;
  home?: boolean;
  clean?: boolean;
};
export const blank = (url = ''): Tab => ({ id: id(), name: url ? domain(url) : 'New Tab', url });
export function domain(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return '';
  }
}
export function web(q: string) {
  q = q.trim();
  try {
    const u = new URL(
      /^https?:\/\//i.test(q) ? q : (/^(localhost|127\.|\[::1\])/i.test(q) ? 'http://' : 'https://') + q,
    );
    if (
      u.username ||
      u.password ||
      !u.hostname ||
      (!/^https?:\/\//i.test(q) && !/[.:]/.test(u.hostname) && u.hostname !== 'localhost')
    )
      return '';
    return u.href;
  } catch {
    return '';
  }
}
export function resolve(q: string) {
  return web(q) || (engines[state.engine] || state.custom).replace('%s', encodeURIComponent(q.trim()));
}
const defaults = ['YouTube', 'GitHub', 'Notion', 'Spotify', 'Reddit', 'Figma', 'Discord', 'X', 'Amazon'];
export const space = (name = 'Personal', theme = 0, icon = 'Orbit') => {
  const tab = blank();
  return {
    id: id(),
    name,
    theme,
    icon,
    accent: '',
    wallpaper: '',
    brightness: 100,
    dark: false,
    tabs: [tab],
    current: tab.id,
    links: defaults.map((name) => ({
      id: id(),
      name,
      url: 'https://' + name.toLowerCase() + (name === 'Notion' ? '.so' : '.com'),
      icon: name,
    })) as Link[],
    library: [] as Link[],
    history: [] as Link[],
    usage: {} as Record<
      string,
      { seconds: number; domains: Record<string, number>; tabs: number; downloads: number }
    >,
    permissions: {} as Record<string, boolean>,
  };
};
export type Space = ReturnType<typeof space>;
const initial = space();
export const state = {
  spaces: [initial, space('Work', 1, 'Briefcase'), space('Research', 5, 'Compass')],
  active: initial.id,
  engine: 'Google',
  custom: 'https://www.google.com/search?q=%s',
  clock: true,
  h12: false,
  size: 100,
  locale: 'en-US',
  followSystem: true,
  defaultPromptDismissed: false,
  hasImported: false,
  importPromptDismissed: false,
  skippedUpdateTag: '',
  disableQuic: true,
  shield: true,
  shieldAllow: {} as Record<string, boolean>,
  zooms: {} as Record<string, number>,
  proxyMode: 'system' as 'system' | 'direct' | 'custom',
  proxyRules: '',
  suggestions: true,
  verticalTabs: false,
  stripTracking: true,
  forceDarkSites: {} as Record<string, boolean>,
  notes: '',
  sidebarApps: [
    { id: 'tg', name: 'Telegram', url: 'https://web.telegram.org/' },
    { id: 'gpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
    { id: 'sp', name: 'Spotify', url: 'https://open.spotify.com/' },
    { id: 'dc', name: 'Discord', url: 'https://discord.com/app' },
  ] as Array<{ id: string; name: string; url: string }>,
  weather: true,
  city: null as null | { name: string; lat: number; lon: number },
  fahrenheit: false,
  preview: true,
  motion: true,
  intro: true,
  memoryMode: 'Balanced',
  tiles: true,
  columns: 5,
  font: 'Inter Variable',
  compact: false,
  opacity: 100,
  restore: true,startupPages:[] as string[],
  homepage: '',
  keepHistory: true,
  analytics: true,
  askDownload: true,
  background: false,
  remember: true,
  cookies: true,
  syncGistId: '',
  syncLastAt: 0,
  customThemes: [] as { name: string; base: number; tint: string; accent: string }[],
};
export type Section =
  | 'Import'
  | 'SignIn'
  | 'Spaces'
  | 'Library'
  | 'History'
  | 'Downloads'
  | 'Extensions'
  | 'Settings'
  | 'Vault'
  | 'Insights'
  | 'Appearance'
  | 'Weather'
  | 'Menu'
  | 'Brightness'
  | 'Bookmark'
  | 'Tabs'
  | 'Tasks'
  | 'Notes'
  | 'Focus'
  | 'Shortcuts'
  | 'Apps';
export const ui = {
  panel: '' as Section | '',
  private: false,
  focus: false,
  modal: null as any,
  menu: null as any,
  toast: '',
  runtime: {} as Record<string, any>,
  downloads: [] as any[],
  extensions: [] as any[],
  vault: [] as any[],
  max: false,
  filter: '',
  group: '',
  category: 'Bookmarks',
  splash: false,
  focusAddress: 0,
  defaultBannerHidden: false,
  importBannerHidden: false,
  updateBannerHidden: false,
  palette: false,
  qr: false,
  zen: false,
  find: { open: false, text: '' },
  splitTabId: '',
  closedTabs: [] as Array<{ spaceId: string; url: string; name: string; icon?: string }>,
  shieldCounts: {} as Record<string, number>,
  updateProgress: -1,
  translation: null as null | { source: string; translated: string; detectedLang: string },
  hoverTab: null as null | { tab: Tab; x: number; y: number },
  sidebarAppUrl: '',
  updateInfo: null as null | {
    available: boolean;
    currentVersion: string;
    latestVersion: string;
    tag: string;
    name: string;
    releaseUrl: string;
    downloadUrl: string;
  },
  system: null as null | {
    locale: string;
    languages: string[];
    timezone: string;
    h12: boolean;
    fahrenheit: boolean;
    platform: string;
    packaged: boolean;
    isDefaultBrowser: boolean;
  },
};
export const current = () => state.spaces.find((s) => s.id === state.active)!;
export const active = () => current().tabs.find((t) => t.id === current().current)!;
let version = 0;
const listeners = new Set<() => void>();
export const useStateVersion = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => version,
  );
export const api = (method: string, ...args: any[]): Promise<any> =>
  (window as any).cirra.call(method, ...args);
let timer: number;
export function toast(message: string) {
  ui.toast = message;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    ui.toast = '';
    update(false);
  }, 3500);
  update(false);
}
export function update(save = true) {
  // Queue the space and tab snapshot before the layout effect requests a content view.
  if (save) void api('save', state).catch(() => toast('Could not save your preferences.'));
  version++;
  listeners.forEach((f) => f());
}
export function dismiss() {
  ui.modal = ui.menu = null;
  ui.panel = '';
  ui.focus = false;
  ui.palette = false;
  ui.qr = false;
  ui.filter = '';
}
export function panel(p: typeof ui.panel) {
  const prev = ui.panel;
  dismiss();
  ui.panel = p === prev ? '' : p;
  update(false);
}
export function modal(type: string, item: any = {}) {
  ui.menu = null;
  ui.modal = { type, item };
  update(false);
}
export function menu(e: React.MouseEvent, items: any[]) {
  e.preventDefault();
  e.stopPropagation();
  ui.menu = { x: e.clientX, y: e.clientY, items };
  update(false);
}
export function showTab(t: Tab) {
  current().current = t.id;
  dismiss();
  update();
}
export function today(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function stats(s: Space) {
  return (s.usage[today()] ??= { seconds: 0, domains: {}, tabs: 0, downloads: 0 });
}
export function add(url = '', background = false) {
  let s = current(),
    t = blank(url);
  s.tabs.push(t);
  if (state.analytics && !ui.private) stats(s).tabs++;
  if (!background) {
    showTab(t);
    if (!url) {
      ui.focusAddress++;
      ui.focus = true;
      update(false);
    }
  } else update();
  return t;
}
export function openClean(t = active()) {
  if (!t.url) return;
  t.clean = !t.clean;
  t.home = false;
  delete ui.runtime[t.id];
  update();
}
export function close(t: Tab) {
  let s = current(),
    i = s.tabs.indexOf(t);
  if (t.url && !t.home && !ui.private) {
    ui.closedTabs.unshift({ spaceId: s.id, url: t.url, name: t.name, icon: t.icon });
    if (ui.closedTabs.length > 20) ui.closedTabs.length = 20;
  }
  if (ui.splitTabId === t.id) ui.splitTabId = '';
  s.tabs.splice(i, 1);
  if (!s.tabs.length) s.tabs.push(blank());
  if (s.current === t.id) s.current = s.tabs[Math.max(0, i - 1)].id;
  delete ui.runtime[t.id];
  dismiss();
  update();
}
export function reopenClosed() {
  const item = ui.closedTabs.shift();
  if (!item) return false;
  const s = state.spaces.find((x) => x.id === item.spaceId);
  if (s && s.id !== state.active) state.active = s.id;
  const t = add(item.url, false);
  if (item.name) t.name = item.name;
  if (item.icon) t.icon = item.icon;
  update();
  return true;
}
export function setZoom(mode: 'in' | 'out' | 'reset', t = active()) {
  if (!t.url || t.home) return;
  let host = '';
  try {
    host = new URL(t.url).hostname.toLowerCase();
  } catch {
    return;
  }
  const cur = (ui.runtime[t.id]?.zoom as number) ?? state.zooms[host] ?? 1;
  const next =
    mode === 'reset'
      ? 1
      : Math.max(0.5, Math.min(2.5, Math.round((cur + (mode === 'in' ? 0.1 : -0.1)) * 100) / 100));
  if (next === 1) delete state.zooms[host];
  else state.zooms[host] = next;
  ui.runtime[t.id] ??= {};
  ui.runtime[t.id].zoom = next;
  api('action', t.id, 'zoom', next);
  update();
}
export function toggleSplit(tabId?: string) {
  const s = current(),
    t = active();
  if (tabId) {
    ui.splitTabId = ui.splitTabId === tabId ? '' : tabId === t.id ? '' : tabId;
    update(false);
    return;
  }
  if (ui.splitTabId) {
    ui.splitTabId = '';
  } else {
    const other = s.tabs.find((x) => x.id !== t.id && x.url && !x.home);
    if (other) ui.splitTabId = other.id;
    else toast('Open another website tab for Split View');
  }
  update(false);
}
export function toggleShieldSite(host: string) {
  if (!host) return;
  if (state.shieldAllow[host]) delete state.shieldAllow[host];
  else state.shieldAllow[host] = true;
  update();
  const t = active();
  if (t.url && !t.home) api('action', t.id, 'reload');
}
export function closeOtherTabs(keep: Tab) {
  const s = current();
  for (const t of [...s.tabs]) {
    if (t !== keep && !t.pin) close(t);
  }
  s.current = keep.id;
  update();
}
export function closeDuplicateTabs() {
  const s = current();
  const seen = new Set<string>();
  let removed = 0;
  for (const t of [...s.tabs]) {
    if (!t.url || t.home) continue;
    if (seen.has(t.url)) {
      close(t);
      removed++;
    } else seen.add(t.url);
  }
  return removed;
}
export function toggleForceDark(host: string) {
  if (!host) return;
  if (state.forceDarkSites[host]) delete state.forceDarkSites[host];
  else state.forceDarkSites[host] = true;
  update();
  const t = active();
  if (t.url && !t.home) api('action', t.id, 'forceDark');
}
export function toggleSidebarApp(url: string) {
  ui.sidebarAppUrl = ui.sidebarAppUrl === url ? '' : url;
  ui.panel = '';
  update(false);
}
export function go(url: string) {
  if (!url) return;
  const t = active();
  dismiss();
  t.home = false;
  t.url = url;
  t.icon = '';
  t.name = domain(url);
  if (ui.runtime[t.id]) api('navigate', t.id, url);
  update();
}
export function home() {
  if (state.homepage) go(state.homepage);
  else {
    const t = active();
    if (t.url && !t.home) {
      t.home = true;
      ui.runtime[t.id] ??= {};
      ui.runtime[t.id].atStart = false;
    }
    dismiss();
    update();
  }
}
export function nav(cmd: string) {
  const t = active();
  dismiss();
  if (t.url && t.home && ['back', 'forward'].includes(cmd)) t.home = false;
  else if (cmd === 'back' && !ui.runtime[t.id]?.back) {
    t.home = true;
    ui.runtime[t.id] ??= {};
    ui.runtime[t.id].atStart = true;
  } else if (t.home || !t.url) {
    update(false);
    return;
  } else api('action', t.id, cmd);
  update();
}
export function move<T>(arr: T[], from: T, to: T) {
  const a = arr.indexOf(from),
    b = arr.indexOf(to);
  if (a < 0 || b < 0) return;
  arr.splice(a, 1);
  arr.splice(b, 0, from);
}
export function drag<T extends { id: string }>(list: T[], item: T, after?: () => void) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData('cirra', item.id);
    },
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      const src = list.find((i) => i.id === e.dataTransfer.getData('cirra'));
      if (src) {
        move(list, src, item);
        after?.();
        update();
      }
    },
  };
}
export function sortTabs() {
  current().tabs.sort((a, b) => Number(!!b.pin) - Number(!!a.pin));
}
export function selectSpace(s: Space) {
  state.active = s.id;
  ui.group = '';
  dismiss();
  update();
}
export function mark() {
  const t = active(),
    old = current().library.find((l) => l.url === t.url);
  if (t.url && !t.home)
    modal(
      'Bookmark',
      old || { id: id(), name: t.name, url: t.url, icon: t.icon, category: 'Bookmarks' },
    );
}
export function theme(s = current()) {
  return state.customThemes[s.theme - themes.length];
}
export function thumb(n: number) {
  return 'url(assets/' + (state.customThemes[n - themes.length]?.base ?? n) + '.webp)';
}
export const allThemes = () => themes.concat(state.customThemes.map((t) => t.name));
export const favicon = (l: { url: string; icon?: string }) =>
  l.icon?.startsWith('data:image/')
    ? l.icon
    : defaults.includes(l.icon || '')
      ? 'assets/' + l.icon + '.svg'
      : l.icon
        ? ''
        : defaults.find((n) => domain(l.url).split('.')[0] === n.toLowerCase())
          ? 'assets/' + defaults.find((n) => domain(l.url).split('.')[0] === n.toLowerCase()) + '.svg'
          : '';

const triedFavicons = new Set<string>();
export async function hydrateFavicons(items: Array<{ url: string; icon?: string }>) {
  if (triedFavicons.size > 500) triedFavicons.clear();
  const targets = items.filter((item) => item.url && !favicon(item) && !triedFavicons.has(item.url));
  if (!targets.length) return;
  let changed = false;
  for (let i = 0; i < targets.length; i += 6) {
    const batch = targets.slice(i, i + 6);
    for (const item of batch) triedFavicons.add(item.url);
    await Promise.all(
      batch.map(async (item) => {
        try {
          const src = await api('favicon', item.url);
          if (typeof src === 'string' && src.startsWith('data:image/')) {
            item.icon = src;
            changed = true;
          }
        } catch {}
      }),
    );
  }
  if (changed) update();
}
