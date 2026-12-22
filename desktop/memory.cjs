const { app } = require('electron');
const { call } = require('./core.cjs');
const { drop } = require('./browser.cjs');
function watch(v) {
  v.last = Date.now();
  v.edited = false;
  const wc = v.webContents;
  wc.on('before-input-event', (_, input) => {
    if (
      input.type === 'keyDown' &&
      ((!input.control && !input.alt && input.key.length === 1) ||
        ['Backspace', 'Delete'].includes(input.key) ||
        (input.control && ['v', 'x'].includes(input.key.toLowerCase())))
    )
      v.edited = true;
  });
  wc.on('did-navigate', () => {
    v.edited = false;
  });
}
async function reduce(ctx, manual = false) {
  if (!ctx.state || (!manual && ctx.state.memoryMode === 'Off') || ctx.items.size) return 0;
  const eligible = (id, v) => {
    const wc = v.webContents;
    const space = ctx.state.spaces.find((s) => s.tabs.some((t) => t.id === id));
    return (
      space &&
      !(space.id === ctx.state.active && id === space.current) &&
      v !== ctx.visible &&
      !v.edited &&
      !space.tabs.find((t) => t.id === id).pin &&
      !wc.isDestroyed() &&
      !wc.isLoading() &&
      !wc.isCurrentlyAudible() &&
      !wc.isDevToolsOpened() &&
      !Object.entries(space.permissions).some(
        ([key, allow]) => allow && key === new URL(wc.getURL() || 'about:blank').origin + '|media',
      )
    );
  };
  const tabs = [...ctx.views].map(([id, v]) => ({
    id,
    age: Date.now() - v.last,
    protected: !eligible(id, v),
  }));
  if (!tabs.length) return 0;
  const selected = await call('sleep', { mode: ctx.state.memoryMode || 'Balanced', manual, tabs });
  let count = 0;
  for (const id of selected) {
    const v = ctx.views.get(id);
    if (!v || !eligible(id, v)) continue;
    drop(ctx, id);
    ctx.send('sleep', id);
    count++;
  }
  return count;
}
function monitor(ctx) {
  let debounce;
  function check() {
    reduce(ctx).catch((e) => console.warn(e.message));
  }
  const interval = setInterval(check, 30000);
  ctx.activity = () => {
    clearTimeout(debounce);
    debounce = setTimeout(check, 350);
  };
  ctx.win.on('closed', () => {
    clearTimeout(debounce);
    clearInterval(interval);
  });
}
function metrics(ctx) {
  const all = app.getAppMetrics();
  return {
    memory: Math.round(all.reduce((s, p) => s + p.memory.privateBytes, 0) / 1024),
    live: ctx.views.size,
  };
}
module.exports = { watch, reduce, monitor, metrics };
