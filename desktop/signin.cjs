/** A new top-level visit, never a continuation of an OAuth transaction. */
function site(raw) {
  if (typeof raw !== 'string') return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return '';
    return url.origin;
  } catch {
    return '';
  }
}

const account = 'https://accounts.google.com';
function accountPage(raw) {
  return site(raw) === account;
}
function externalTarget(origin, platform, isDefault) {
  if (!origin || site(origin) !== origin) throw Error('Expected an HTTPS origin');
  if (platform === 'win32') return 'microsoft-edge:' + origin + '/';
  if (isDefault) throw Error('Choose a different browser');
  return origin + '/';
}
async function open(ctx, id, origin) {
  const { shell, app } = require('electron');
  const space = ctx.state.spaces.find((s) => s.id === ctx.state.active);
  const v = ctx.views.get(id);
  if (!v || space?.current !== id || v.webContents.isDestroyed()) throw Error('No active page');
  const current = site(v.webContents.getURL());
  if (!current || ![current, ...(current === account ? [v.loginSource, account] : [])].includes(origin))
    throw Error('Page changed');
  const target = externalTarget(origin, process.platform, app.isDefaultProtocolClient('https'));
  await shell.openExternal(target);
  return true;
}
function remember(v, navUrl) {
  const current = site(navUrl);
  if (current !== account) v.loginSource = current;
  return {
    googleSignIn: current === account,
    loginSource: current === account ? v.loginSource || account : current,
  };
}
module.exports = { open, remember, site, externalTarget, accountPage };
