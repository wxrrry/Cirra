const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const KEYS = ['profile', 'downloads', 'vault', 'extensions'];
const MAX_FILE = 32 * 1024 * 1024;
const MAX_EXT_BYTES = 256 * 1024 * 1024;

let source = null;
let profiles = [];

function safeReadJson(file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE) return null;
    let buf = fs.readFileSync(file);
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      buf = buf.subarray(3);
    }
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return null;
  }
}

function listDirs(dir) {
  try {
    const stat = fs.lstatSync(dir);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return [];
    return fs
      .readdirSync(dir)
      .map((name) => path.join(dir, name))
      .filter((full) => {
        try {
          const st = fs.lstatSync(full);
          return st.isDirectory() && !st.isSymbolicLink();
        } catch {
          return false;
        }
      });
  } catch {
    return [];
  }
}

function supported(dir) {
  return ['Preferences', 'Bookmarks', 'Extensions'].some((k) => fs.existsSync(path.join(dir, k)));
}

function isHttpUrl(s) {
  return (
    typeof s === 'string' &&
    (s.startsWith('https://') || s.startsWith('http://')) &&
    !s.includes('\n') &&
    !s.includes('\r')
  );
}

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function load(root) {
  const data = {};
  for (const name of KEYS) {
    const file = path.join(root, `${name}.json`);
    if (fs.existsSync(file)) {
      data[name] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } else if (name !== 'profile') {
      data[name] = [];
    }
  }
  return data;
}

function save(root, d) {
  const name = d?.name;
  if (!KEYS.includes(name)) throw Error('Invalid storage key');
  fs.mkdirSync(root, { recursive: true });
  const dest = path.join(root, `${name}.json`);
  const tmp = path.join(root, `${name}.pending`);
  fs.writeFileSync(tmp, JSON.stringify(d.value), 'utf8');
  fs.renameSync(tmp, dest);
  return null;
}

function publicVault(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.map((v) => ({ id: v.id, name: v.name, url: v.url }));
}

function handleVault(root, d) {
  const file = path.join(root, 'vault.json');
  let list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  if (!Array.isArray(list)) list = [];
  if (d?.action === 'copy') {
    const item = list.find((r) => r.id === d.id);
    if (!item) throw Error('Unknown record');
    return item.secret;
  } else if (d?.action === 'delete') {
    list = list.filter((r) => r.id !== d.id);
  } else if (d?.action === 'put') {
    const item = d.item;
    if (!item || !['id', 'name', 'url', 'secret'].every((k) => typeof item[k] === 'string')) {
      throw Error('Invalid encrypted record');
    }
    list.push({ id: item.id, name: item.name, url: item.url, secret: item.secret });
  } else {
    throw Error('Unsupported vault operation');
  }
  save(root, { name: 'vault', value: list });
  return publicVault(list);
}

function manifest(folder) {
  if (typeof folder !== 'string') throw Error('Missing extension folder');
  const file = path.join(folder, 'manifest.json');
  const stat = fs.statSync(file);
  if (stat.size > 2 * 1024 * 1024) throw Error('Manifest too large');
  let buf = fs.readFileSync(file);
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    buf = buf.subarray(3);
  }
  const m = JSON.parse(buf.toString('utf8'));
  if (typeof m.name !== 'string') throw Error('Missing extension name');
  const perms = new Set();
  for (const key of [
    'permissions',
    'host_permissions',
    'optional_permissions',
    'optional_host_permissions',
  ]) {
    if (Array.isArray(m[key])) {
      for (const item of m[key]) if (typeof item === 'string') perms.add(item);
    }
  }
  if (Array.isArray(m.content_scripts)) {
    for (const c of m.content_scripts) {
      if (Array.isArray(c?.matches)) {
        for (const v of c.matches) if (typeof v === 'string') perms.add(v);
      }
    }
  }
  return {
    name: m.name,
    permissions: [...perms].sort(),
    options: m.options_page ?? m.options_ui?.page ?? null,
  };
}

function exportHtml(links) {
  let html =
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<meta charset="utf-8"><title>Cirra</title><h1>Bookmarks</h1><DL><p>\n';
  for (const l of Array.isArray(links) ? links : []) {
    const u = esc(l?.url);
    if (u.startsWith('https://') || u.startsWith('http://')) {
      html += `<DT><A HREF="${u}" DATA-FOLDER="${esc(l.group)}" DATA-CATEGORY="${esc(l.category)}">${esc(l.name)}</A>\n`;
    }
  }
  html += '</DL>';
  return html;
}

function selectSleep(data) {
  const tabs = Array.isArray(data?.tabs) ? data.tabs : [];
  const candidates = tabs
    .filter((v) => v && v.protected === false)
    .sort((a, b) => (b.age || 0) - (a.age || 0));
  let limit = Infinity;
  let age = Infinity;
  if (data?.mode === 'Maximum') {
    limit = 2;
    age = 60_000;
  } else if (data?.mode === 'Balanced') {
    limit = 3;
    age = 600_000;
  }
  const excess = Math.max(0, tabs.length - limit);
  const manual = data?.manual === true;
  return candidates
    .filter((t, i) => manual || i < excess || (t.age || 0) >= age)
    .map((t) => t.id);
}

function discover() {
  const out = [];
  const roots =
    process.platform === 'darwin'
      ? [
          ['Chrome', path.join(os.homedir(), 'Library/Application Support/Google/Chrome')],
          ['Edge', path.join(os.homedir(), 'Library/Application Support/Microsoft Edge')],
          ['Brave', path.join(os.homedir(), 'Library/Application Support/BraveSoftware/Brave-Browser')],
          ['Arc', path.join(os.homedir(), 'Library/Application Support/Arc/User Data')],
          ['Vivaldi', path.join(os.homedir(), 'Library/Application Support/Vivaldi')],
          ['Yandex', path.join(os.homedir(), 'Library/Application Support/Yandex/YandexBrowser')],
          ['Chromium', path.join(os.homedir(), 'Library/Application Support/Chromium')],
          ['Opera', path.join(os.homedir(), 'Library/Application Support/com.operasoftware.Opera')],
        ]
      : process.platform === 'win32'
        ? [
            ['Chrome', path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/User Data')],
            ['Edge', path.join(process.env.LOCALAPPDATA || '', 'Microsoft/Edge/User Data')],
            ['Brave', path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware/Brave-Browser/User Data')],
            ['Vivaldi', path.join(process.env.LOCALAPPDATA || '', 'Vivaldi/User Data')],
            ['Yandex', path.join(process.env.LOCALAPPDATA || '', 'Yandex/YandexBrowser/User Data')],
            ['Chromium', path.join(process.env.LOCALAPPDATA || '', 'Chromium/User Data')],
            ['Opera', path.join(process.env.APPDATA || '', 'Opera Software/Opera Stable')],
            ['Opera GX', path.join(process.env.APPDATA || '', 'Opera Software/Opera GX Stable')],
          ]
        : [
            ['Chrome', path.join(os.homedir(), '.config/google-chrome')],
            ['Edge', path.join(os.homedir(), '.config/microsoft-edge')],
            ['Brave', path.join(os.homedir(), '.config/BraveSoftware/Brave-Browser')],
            ['Vivaldi', path.join(os.homedir(), '.config/vivaldi')],
            ['Chromium', path.join(os.homedir(), '.config/chromium')],
          ];

  for (const [name, root] of roots) {
    if (!root || !fs.existsSync(root)) continue;
    if (supported(root)) out.push([name, root]);
    for (const dir of listDirs(root)) {
      const part = path.basename(dir);
      if ((part === 'Default' || part.startsWith('Profile ')) && supported(dir)) {
        out.push([`${name} / ${part}`, dir]);
      }
    }
  }
  out.sort((a, b) => a[0].localeCompare(b[0]));
  return out;
}

function readBookmarks(dir) {
  const out = [];
  const seen = new Set();
  function walk(node, group) {
    if (!node || typeof node !== 'object') return;
    if (typeof node.url === 'string' && isHttpUrl(node.url)) {
      const key=JSON.stringify([group,node.url]);if (!seen.has(key)) {
        seen.add(key);
        out.push({ url: node.url, group, name: typeof node.name === 'string' ? node.name : node.url });
      }
    } else if (Array.isArray(node.children)) {
      const sub = [group, typeof node.name === 'string' ? node.name : ''].filter(Boolean).join(' / ');
      for (const child of node.children) walk(child, sub);
    }
  }
  const b = safeReadJson(path.join(dir, 'Bookmarks'));
  if (b?.roots && typeof b.roots === 'object') {
    for (const v of Object.values(b.roots)) walk(v, '');
  }
  return out;
}

function readSettings(dir) {
  const result = {};
  const pref = safeReadJson(path.join(dir, 'Preferences'));
  if (!pref || typeof pref !== 'object') return result;
  if (isHttpUrl(pref.homepage)) result.homepage = pref.homepage;
  if (typeof pref.download?.prompt_for_download === 'boolean') {
    result.askDownload = pref.download.prompt_for_download;
  }
  const restore = pref.session?.restore_on_startup;
  if (restore === 1 || restore === 5) result.restore = restore === 1;
  if (typeof pref.intl?.accept_languages === 'string') {
    const first = pref.intl.accept_languages.split(',')[0] || '';
    const match = ['en-US', 'en-GB', 'de-DE', 'es-ES', 'fr-FR', 'ru-RU', 'ja-JP', 'zh-CN'].find(
      (l) => l === first || l.startsWith(`${first}-`),
    );
    if (match) result.locale = match;
  }
  const engine =
    pref.default_search_provider_data?.template_url_data?.keyword ??
    pref.default_search_provider?.keyword ??
    '';
  const map = {
    'google.com': 'Google',
    'bing.com': 'Bing',
    'duckduckgo.com': 'DuckDuckGo',
    'search.brave.com': 'Brave',
    'yandex.ru': 'Yandex',
  };
  if (Object.hasOwn(map,engine)) result.engine = map[engine];
  return result;
}

function compareVersion(a, b) {
  const pa = a.split(/[._]/).map((s) => Number.parseInt(s, 10) || 0);
  const pb = b.split(/[._]/).map((s) => Number.parseInt(s, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function readLocaleMsg(extDir, locale, key) {
  if (!locale || !/^[A-Za-z0-9_-]+$/.test(locale)) return '';
  const data = safeReadJson(path.join(extDir, '_locales', locale, 'messages.json'));
  const msg = data?.[key]?.message;
  return typeof msg === 'string' ? msg : '';
}

function readExtensions(dir) {
  const out = [];
  for (const extRoot of listDirs(path.join(dir, 'Extensions'))) {
    const id = path.basename(extRoot);
    if (id.length !== 32 || !/^[a-p]+$/.test(id)) continue;
    const versions = listDirs(extRoot).filter((d) => fs.existsSync(path.join(d, 'manifest.json')));
    if (!versions.length) continue;
    versions.sort((a, b) => compareVersion(path.basename(b), path.basename(a)));
    const latest = versions[0];
    const m = safeReadJson(path.join(latest, 'manifest.json'));
    if (!m || typeof m.name !== 'string') continue;
    let title = m.name;
    const match = /^__MSG_(.+)__$/.exec(m.name);
    if (match) {
      const def = typeof m.default_locale === 'string' ? m.default_locale : 'en';
      title = readLocaleMsg(latest, def, match[1]) || readLocaleMsg(latest, 'en', match[1]) || title;
    }
    out.push([
      latest,
      {
        name: title,
        id,
        version: m.version ?? null,
        manifest: m.manifest_version ?? null,
        permissions: m.permissions ?? null,
        hosts: m.host_permissions ?? null,
      },
    ]);
  }
  out.sort((a, b) => a[1].name.localeCompare(b[1].name));
  return out;
}

function copyDir(src, dst, state, depth = 0) {
  if (depth > 40) throw Error('Unsafe extension directory');
  const st = fs.lstatSync(src);
  if (!st.isDirectory() || st.isSymbolicLink()) throw Error('Unsafe extension directory');
  fs.mkdirSync(dst, { recursive: false });
  for (const name of fs.readdirSync(src)) {
    if (name === '_metadata') continue;
    const from = path.join(src, name);
    const to = path.join(dst, name);
    const entry = fs.lstatSync(from);
    if (entry.isSymbolicLink()) throw Error('Links are not supported');
    if (entry.isDirectory()) {
      copyDir(from, to, state, depth + 1);
    } else if (entry.isFile()) {
      state.bytes += entry.size;
      if (state.bytes > MAX_EXT_BYTES) throw Error('Extension exceeds 256 MiB');
      fs.copyFileSync(from, to);
    }
  }
}

function call(root, op, d) {
  switch (op) {
    case 'load': {
      const data = load(root);
      data.vault = publicVault(data.vault);
      return data;
    }
    case 'save':
      return save(root, d);
    case 'vault':
      return handleVault(root, d);
    case 'manifest':
      return manifest(d);
    case 'export':
      return exportHtml(d);
    case 'sleep':
      return selectSleep(d);
    case 'discover': {
      profiles = discover();
      return profiles.map(([name]) => name);
    }
    case 'inspect': {
      source = null;
      let target;
      if (Number.isInteger(d)) {
        if (!profiles[d]) throw Error('Unknown profile');
        target = profiles[d][1];
      } else if (typeof d === 'string') {
        target = d;
      } else {
        throw Error('Select a profile folder');
      }
      const canonical = fs.realpathSync(target);
      if (!supported(canonical)) {
        throw Error('Choose a Chromium profile such as Default or Profile 1');
      }
      source = canonical;
      return {
        count: readBookmarks(canonical).length,
        settings: readSettings(canonical),
        extensions: readExtensions(canonical).map(([, meta]) => meta),
      };
    }
    case 'import': {
      if (!source) throw Error('Choose a profile first');
      const out = { links: [], settings: {}, copied: [], failed: [] };
      if (d?.bookmarks === true) out.links = readBookmarks(source);
      if (d?.settings === true) out.settings = readSettings(source);
      const selected = d?.extensions;
      if (!Array.isArray(selected)) throw Error('Missing extension selection');
      if (!selected.length) return out;
      const base = path.join(root, 'Imported');
      fs.mkdirSync(base, { recursive: true });
      for (const [dir, meta] of readExtensions(source)) {
        if (!selected.includes(meta.id)) continue;
        const folder = path.join(base, `${meta.id}-${process.hrtime.bigint()}`);
        try {
          copyDir(dir, folder, { bytes: 0 }, 0);
          out.copied.push({ path: folder, name: meta.name });
        } catch {
          out.failed.push(meta.name);
        }
      }
      return out;
    }
    case 'register':
      return true;
    default:
      throw Error('Unsupported command');
  }
}

module.exports = { call, discover };
