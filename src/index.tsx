import React, { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Rail, Toolbar } from './shell';
import { Home, Sky } from './home';
import { Panels } from './panels';
import { Editor } from './editor';
import {
  accents,
  active,
  add,
  api,
  blank,
  close,
  current,
  dismiss,
  domain,
  go,
  id,
  mark,
  nav,
  panel,
  showTab,
  state,
  stats,
  theme,
  toast,
  ui,
  update,
  useStateVersion,
} from './store';
import { Startup } from './ascii';
function App() {
  useStateVersion();
  const s = current(),
    t = active(),
    r = ui.runtime[t.id],
    site = !!t.url && !t.home,
    overlay = !!(ui.panel || ui.focus || ui.menu || ui.modal || ui.splash);
  useLayoutEffect(() => {
    let root = document.documentElement;
    root.classList.toggle('static', !state.motion);
    root.classList.toggle('night', s.dark);
    for (const [k, v] of Object.entries({
      rail: state.compact ? '56px' : '72px',
      accent: s.accent || theme()?.accent || accents[s.theme],
      font: '"' + state.font + '",sans-serif',
      glass: 'rgba(170,190,181,' + state.opacity * 0.0018 + ')',
      fog: 'rgba(32,49,47,' + state.opacity * 0.0038 + ')',
    }))
      root.style.setProperty('--' + k, v);
    if (site && !r) ui.runtime[t.id] = { loading: true };
    if (r && !overlay) delete r.preview;
    api('view', s.id, t.id, site ? t.url : '', !overlay && !r?.error, state.compact ? 56 : 72);
  }, [
    s.id,
    t.id,
    t.url,
    t.home,
    overlay,
    !!r?.error,
    state.compact,
    state.opacity,
    state.font,
    state.motion,
    s.dark,
    s.theme,
    s.accent,
  ]);
  return (
    <>
      <Sky />
      <Startup />
      <Rail />
      <Toolbar />
      {!site ? (
        <Home key={t.id} />
      ) : r?.error ? (
        <main>
          <div className="failure stack">
            <h2>Couldn’t open this page</h2>
            <p>{r.error}</p>
            <button className="primary" onClick={() => go(t.url)}>
              Try again
            </button>
          </div>
        </main>
      ) : null}
      {site && overlay && r?.preview && (
        <main
          style={{
            backgroundImage: 'url(' + r.preview + ')',
            backgroundSize: '100% 100%',
            filter: 'brightness(.76)',
          }}
        />
      )}
      <Panels key={ui.panel} />
      {ui.modal && <Editor />}
      {ui.menu && (
        <div
          className="veil"
          style={{ zIndex: 9 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              ui.menu = null;
              update(false);
            }
          }}
        >
          <div
            className="context"
            style={{
              left: Math.min(innerWidth - 220, ui.menu.x),
              top: Math.min(innerHeight - 240, ui.menu.y),
            }}
          >
            {ui.menu.items.map(([label, action]: any) => (
              <button
                key={label}
                onClick={() => {
                  ui.menu = null;
                  action();
                  update();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {ui.toast && <div className="toast">{ui.toast}</div>}
    </>
  );
}
function handle(type: string, d: any) {
  if (type === 'preview' && d.id === active().id && ui.runtime[d.id]) {
    ui.runtime[d.id].preview = d.src;
    update(false);
  }
  if (type === 'sleep') {
    delete ui.runtime[d];
    update(false);
  }
  if (type === 'page') {
    for (const s of state.spaces) {
      const t = s.tabs.find((x) => x.id === d.id);
      if (!t) continue;
      let r = (ui.runtime[t.id] ??= {});
      Object.assign(r, d);
      if (d.url) {
        if (t.url !== d.url) t.icon = '';
        t.url = d.url;
      }
      if (d.name) t.name = d.name;
      if (d.icon) t.icon = d.icon;
      if (d.visit && t.url && !ui.private) {
        if (state.keepHistory) {
          s.history.unshift({ id: id(), name: t.name, url: t.url, time: Date.now(), icon: t.icon });
          s.history.length = Math.min(3000, s.history.length);
          if (s.history[80]) delete s.history[80].icon;
        }
        if (state.analytics) {
          const data = stats(s).domains,
            h = domain(t.url);
          if (h && !Object.hasOwn(Object.prototype, h)) data[h] = (data[h] || 0) + 1;
        }
      } else if (s.history[0]?.url === t.url) {
        const l = s.history[0];
        l.name = t.name;
        if (d.icon) l.icon = d.icon;
      }
      update(!!(d.url || d.name || d.icon));
      break;
    }
  }
  if (type === 'toast') toast(d);
  if (type === 'open') add(d.url, d.background ?? state.background);
  if (type === 'downloads') {
    ui.downloads = d;
    update(false);
  }
  if (type === 'count' && state.analytics && !ui.private) {
    const s = state.spaces.find((s) => s.id === d);
    if (s) {
      stats(s).downloads++;
      update();
    }
  }
  if (type === 'max') {
    ui.max = d;
    update(false);
  }
  if (type === 'key') key(d);
}
function key(k: string) {
  const s = current(),
    t = active();
  if (k === 'escape') {
    if (ui.modal || ui.menu) {
      ui.modal = ui.menu = null;
      update(false);
    } else {
      dismiss();
      (document.activeElement as HTMLElement)?.blur();
      update(false);
    }
  } else if (k === 'l') {
    dismiss();
    update(false);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>('#address')!;
      el.focus();
      el.select();
    });
  } else if (k === 't') add();
  else if (k === 'w') close(t);
  else if (k === 'r' || k === 'f5') nav('reload');
  else if (k === 'd') mark();
  else if (k === 'h') panel('History');
  else if (k === 'j') panel('Downloads');
  else if (k === 'n') api('private');
  else if (k === 'back' || k === 'forward') nav(k);
  else if (k === 'tab' || k === 'prev')
    showTab(s.tabs[(s.tabs.indexOf(t) + (k === 'tab' ? 1 : -1) + s.tabs.length) % s.tabs.length]);
}
async function start() {
  const data = await api('init');
  Object.assign(ui, data.ui);
  if (data.state) Object.assign(state, data.state);
  if (!state.restore)
    for (const s of state.spaces) {
      let t = blank(state.homepage);
      s.tabs = [t];
      s.current = t.id;
    }
  if (ui.private) {
    state.analytics = false;
    state.weather = false;
    state.keepHistory = false;
    current().name = 'Private';
    current().theme = 1;
  }
  (window as any).cirra.listen(handle);
  await api('save', state);
  const incoming = await api('ready');
  if (incoming) add(incoming);
  ui.splash =
    !incoming &&
    state.intro &&
    state.motion &&
    !ui.private &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  createRoot(document.getElementById('root')!).render(<App />);
  setInterval(async () => {
    if (
      !ui.private &&
      state.analytics &&
      active().url &&
      !active().home &&
      !ui.panel &&
      (await api('engaged'))
    ) {
      stats(current()).seconds += 10;
      update();
    }
  }, 10000);
}
start();
