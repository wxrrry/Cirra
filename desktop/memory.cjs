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
    const tab = space?.tabs.find((t) => t.id === id);
    return (
      space &&
      tab &&
      !(space.id === ctx.state.active && id === space.current) &&
      v !== ctx.visible &&
      v !== ctx.splitView &&
      !v.edited &&
      !tab.pin &&
      !wc.isDestroyed() &&
      !wc.isLoading() &&
      !wc.isCurrentlyAudible() &&
      !wc.isDevToolsOpened() &&
      !Object.entries(space.permissions).some(
        ([key, allow]) => allow && key === new URL(wc.getURL() || 'about:blank').origin + '|media',
      )
    );
  };
  const mode = ctx.state.memoryMode || 'Balanced';
  const tabs = [...ctx.views].map(([id, v]) => ({
    id,
    age: Date.now() - v.last,
    protected: !eligible(id, v),
  }));
  if (!tabs.length) return 0;
  let selected;
  if (mode === 'Ultra' && !manual) {
    const candidates = tabs
      .filter((t) => !t.protected)
      .sort((a, b) => b.age - a.age);
    const excess = Math.max(0, tabs.length - 1);
    selected = candidates
      .filter((t, i) => i < excess || t.age >= 30_000)
      .map((t) => t.id);
  } else {
    selected = await call('sleep', {
      mode: mode === 'Ultra' ? 'Maximum' : mode,
      manual,
      tabs,
    });
  }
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

async function purge(ctx) {
  const slept = await reduce(ctx, true);
  const sessions = [...ctx.sessions.values(), ...(ctx.cleanSessions ? ctx.cleanSessions.values() : [])];
  await Promise.all(
    sessions.map(async (ses) => {
      try {
        await ses.clearCache();
      } catch {}
      try {
        if (typeof ses.clearCodeCaches === 'function') await ses.clearCodeCaches({});
      } catch {}
    }),
  );
  if (global.gc) {
    try {
      global.gc();
    } catch {}
  }
  return { slept, memory: metrics(ctx).memory };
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
    memory: Math.round(
      all.reduce((s, p) => s + (p.memory.privateBytes || p.memory.workingSetSize || 0), 0) / 1024,
    ),
    live: ctx.views.size,
  };
}

function taskList(ctx) {
  const all = app.getAppMetrics();
  const byPid = new Map();
  for (const [id, v] of ctx.views) {
    const wc = v.webContents;
    if (wc.isDestroyed()) continue;
    const pid = wc.getOSProcessId();
    const list = byPid.get(pid) || [];
    list.push({ id, title: wc.getTitle() || '', url: wc.getURL() || '' });
    byPid.set(pid, list);
  }
  const tasks = [];
  let totalKb = 0;
  for (const p of all) {
    const kb = p.memory.privateBytes || p.memory.workingSetSize || 0;
    totalKb += kb;
    const tabs = byPid.get(p.pid) || [];
    tasks.push({
      pid: p.pid,
      type: p.type,
      title: tabs.length ? tabs.map((t) => t.title || t.url).join(' · ') : p.name || p.type,
      url: tabs[0]?.url || '',
      tabId: tabs[0]?.id || '',
      memoryMb: Math.round((kb / 1024) * 10) / 10,
      cpu: Math.round((p.cpu?.percentCPUUsage || 0) * 10) / 10,
    });
  }
  tasks.sort((a, b) => b.memoryMb - a.memoryMb);
  return { totalMb: Math.round(totalKb / 1024), tasks };
}

module.exports = { watch, reduce, purge, monitor, metrics, taskList };
