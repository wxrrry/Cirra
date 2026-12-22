const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const colors = new Set([
  'theme',
  'color_theme',
  'color-scheme',
  'color_mode',
  'dark_mode',
  'darkmode',
  'appearance',
  'mode',
]);
const languages = new Set(['lang', 'language', 'locale', 'ui_lang', 'site_language', 'i18next']);
function clean(entry, now) {
  if (
    !entry ||
    typeof entry.name !== 'string' ||
    typeof entry.value !== 'string' ||
    entry.session ||
    entry.httpOnly ||
    entry.partitionKey ||
    entry.partitioned
  )
    return;
  const name = entry.name.toLowerCase(),
    value = entry.value;
  if (colors.has(name)) {
    if (!/^(?:dark|light|auto|system|black|white|default|contrast|true|false|0|1)$/i.test(value))
      return;
  } else if (languages.has(name)) {
    if (!/^[a-z]{2,3}([_-][a-z]{2,4}){0,2}$/i.test(value)) return;
  } else return;
  const host = String(entry.domain || entry.host || '')
    .toLowerCase()
    .replace(/^\./, '');
  if (
    !/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/.test(host) ||
    host.length > 253 ||
    (entry.path && entry.path !== '/')
  )
    return;
  const expires = Number(entry.expirationDate ?? entry.expires);
  if (!Number.isFinite(expires) || expires <= now) return;
  return {
    url: 'https://' + host + '/',
    name: entry.name,
    value,
    secure: true,
    path: '/',
    sameSite: entry.sameSite === 'strict' ? 'strict' : 'lax',
    expirationDate: Math.min(now + 400 * 86400, expires),
  };
}
function parse(raw, now = Date.now() / 1000) {
  const src = raw.replace(/^\uFEFF/, '').trim();
  let rows;
  if (/^[[{]/.test(src)) {
    const data = JSON.parse(src);
    rows = Array.isArray(data) ? data : data.cookies;
  } else {
    rows = src
      .split(/\r?\n/)
      .filter((s) => s && (!s.startsWith('#') || s.startsWith('#HttpOnly_')))
      .map((line) => {
        const [domain, , path, , expires, name, value] = line.split('\t');
        return { domain, path, expires, name, value, httpOnly: domain.startsWith('#HttpOnly_') };
      });
  }
  if (!Array.isArray(rows) || rows.length > 30000) throw Error('Invalid preferences file');
  const items = new Map();
  for (const row of rows) {
    const pref = clean(row, now);
    if (pref) items.set(pref.url + '|' + pref.name, pref);
  }
  return { items: [...items.values()], skipped: rows.length - items.size };
}
async function preview(ctx) {
  const { dialog } = require('electron');
  delete ctx.pendingPreferences;
  const { filePaths } = await dialog.showOpenDialog(ctx.win, {
    properties: ['openFile'],
    filters: [{ name: 'Site preferences', extensions: ['json', 'txt'] }],
  });
  if (!filePaths.length) return;
  const stat = fs.lstatSync(filePaths[0]);
  if (!stat.isFile() || stat.size > 8 * 1024 ** 2) throw Error('Unsupported file');
  const { items, skipped } = parse(fs.readFileSync(filePaths[0], 'utf8'));
  const token = randomUUID(),
    space = ctx.state.active;
  const hosts = [...new Set(items.map((v) => new URL(v.url).hostname))];
  ctx.pendingPreferences = { token, space, items, skipped };
  return { token, hosts, count: items.length, skipped };
}
async function apply(ctx, arg) {
  const job = ctx.pendingPreferences;
  if (!job || job.space !== ctx.state.active || job.token !== arg?.token || !Array.isArray(arg.hosts))
    throw Error('Choose a file first');
  delete ctx.pendingPreferences;
  const jar = ctx.session(job.space).cookies;
  const selected = new Set(arg.hosts);
  let added = 0,
    existing = 0,
    failed = 0;
  for (const item of job.items) {
    if (!selected.has(new URL(item.url).hostname)) continue;
    try {
      if ((await jar.get({ url: item.url, name: item.name })).length) {
        existing++;
        continue;
      }
      await jar.set(item);
      added++;
    } catch {
      failed++;
    }
  }
  if (added) await jar.flushStore();
  return { added, existing, failed, skipped: job.skipped };
}
module.exports = { preview, apply, parse };
