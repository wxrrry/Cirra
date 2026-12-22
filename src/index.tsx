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
  openClean,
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
import { Palette } from './palette';
import { t as tr } from './i18n';
import { reopenClosed, setZoom } from './store';
import { encodeQr } from './qr';
import { ChevronUp, ChevronDown, X as XIcon, Copy } from 'lucide-react';

function QrPopover({ url }: { url: string }) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        ui.qr = false;
        update(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const matrix = encodeQr(url);
  const quiet = 2;
  const size = matrix ? matrix.length + quiet * 2 : 0;
  return (
    <div
      className="veil"
      style={{ zIndex: 13 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          ui.qr = false;
          update(false);
        }
      }}
    >
      <div className="qr-card" role="dialog" aria-label={tr('qr.title')}>
        <div className="row" style={{ width: '100%' }}>
          <strong className="grow">{tr('qr.title')}</strong>
          <button
            type="button"
            className="icon"
            aria-label={tr('panel.close')}
            onClick={() => {
              ui.qr = false;
              update(false);
            }}
          >
            <XIcon size={16} />
          </button>
        </div>
        {matrix ? (
          <div className="qr-box">
            <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={url}>
              <rect width={size} height={size} fill="#fff" />
              {matrix.map((row, r) =>
                row.map((dark, c) =>
                  dark ? <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} fill="#000" /> : null,
                ),
              )}
            </svg>
          </div>
        ) : (
          <small>{tr('qr.tooLong')}</small>
        )}
        <small className="cut" style={{ maxWidth: '100%' }} title={url}>
          {url}
        </small>
        <button
          type="button"
          className="chip"
          onClick={async () => {
            await api('copy', url);
            toast(tr('qr.urlCopied'));
          }}
        >
          <Copy size={14} />
          {tr('qr.copyUrl')}
        </button>
      </div>
    </div>
  );
}

function FindBar() {
  const t = active();
  const findState = ui.runtime[t.id]?.find;
  const runFind = (text: string, next = false, forward = true) => {
    ui.find.text = text;
    if (t.url && !t.home) api('action', t.id, 'find', { text, next, forward });
    update(false);
  };
  const closeFind = () => {
    ui.find.open = false;
    ui.find.text = '';
    if (t.url && !t.home) api('action', t.id, 'stopFind');
    update(false);
  };
  return (
    <div className="find-bar glass row" role="search" aria-label={tr('find.placeholder')}>
      <input
        id="find-input"
        autoFocus
        value={ui.find.text}
        placeholder={tr('find.placeholder')}
        onChange={(e) => runFind(e.target.value, false, true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') closeFind();
          else if (e.key === 'Enter') {
            e.preventDefault();
            runFind(ui.find.text, true, !e.shiftKey);
          }
        }}
      />
      {ui.find.text && findState && (
        <small style={{ fontFamily: 'var(--mono)' }}>
          {findState.total ? `${findState.active}/${findState.total}` : '0/0'}
        </small>
      )}
      <button type="button" className="icon" aria-label={tr('find.prev')} onClick={() => runFind(ui.find.text, true, false)}>
        <ChevronUp size={16} />
      </button>
      <button type="button" className="icon" aria-label={tr('find.next')} onClick={() => runFind(ui.find.text, true, true)}>
        <ChevronDown size={16} />
      </button>
      <button type="button" className="icon" aria-label={tr('find.close')} onClick={closeFind}>
        <XIcon size={16} />
      </button>
    </div>
  );
}
function App() {
  useStateVersion();
  const s = current(),
    t = active(),
    r = ui.runtime[t.id],
    site = !!t.url && !t.home,
    overlay = !!(ui.panel || ui.focus || ui.menu || ui.modal || ui.splash || ui.palette || ui.qr || ui.find.open);
  const splitTab =
    ui.splitTabId && ui.splitTabId !== t.id
      ? s.tabs.find((x) => x.id === ui.splitTabId && x.url && !x.home)
      : undefined;
  React.useEffect(() => {
    if (!ui.zen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        ui.zen = false;
        update(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ui.zen]);
  useLayoutEffect(() => {
    let root = document.documentElement;
    root.classList.toggle('static', !state.motion);
    root.classList.toggle('night', s.dark);
    root.classList.toggle('zen', ui.zen);
    const leftOffset = (state.compact ? 56 : 72) + (state.verticalTabs ? 220 : 0);
    for (const [k, v] of Object.entries({
      rail: state.compact ? '56px' : '72px',
      leftOffset: leftOffset + 'px',
      accent: s.accent || theme()?.accent || accents[s.theme],
      font: '"' + state.font + '",sans-serif',
      glass: 'rgba(170,190,181,' + state.opacity * 0.0018 + ')',
      fog: 'rgba(32,49,47,' + state.opacity * 0.0038 + ')',
    }))
      root.style.setProperty('--' + k, v);
    if (site && !r) ui.runtime[t.id] = { loading: true };
    for (const [rid, entry] of Object.entries(ui.runtime)) {
      if ((rid !== t.id || !overlay) && entry?.preview) delete entry.preview;
    }
    api(
      'view',
      s.id,
      t.id,
      site ? t.url : '',
      !overlay && !r?.error,
      leftOffset,
      !!t.clean,
      splitTab?.id || '',
      splitTab?.url || '',
      !!splitTab?.clean,
      !!ui.zen,
    );
    api('sidebarView', s.id, overlay || ui.zen ? '' : ui.sidebarAppUrl, leftOffset);
  }, [
    s.id,
    t.id,
    t.url,
    t.home,
    t.clean,
    splitTab?.id,
    splitTab?.url,
    splitTab?.clean,
    overlay,
    ui.zen,
    ui.sidebarAppUrl,
    !!r?.error,
    state.compact,
    state.verticalTabs,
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
      {!ui.zen && <Rail />}
      {!ui.zen && <Toolbar />}
      {ui.zen && (
        <button
          type="button"
          className="zen-exit"
          onClick={() => {
            ui.zen = false;
            update(false);
          }}
        >
          {tr('zen.exit')} (Esc)
        </button>
      )}
      {!site ? (
        <Home key={t.id} />
      ) : r?.error ? (
        <main>
          <div className="failure stack">
            <h2>{tr('err.title')}</h2>
            <p>{r.error}</p>
            <div className="route-info">
              <span>{tr('err.route', { proxy: r.proxy || 'DIRECT' })}</span>
              <span>{t.clean ? tr('err.extBypassed') : tr('err.extActive')}</span>
            </div>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className="primary" onClick={() => go(t.url)}>
                {tr('err.retry')}
              </button>
              <button className="chip" onClick={() => openClean(t)}>
                {t.clean ? tr('err.openWithExt') : tr('err.openClean')}
              </button>
            </div>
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
      {ui.palette && <Palette />}
      {ui.qr && site && <QrPopover url={t.url} />}
      {ui.find.open && <FindBar />}
      {ui.hoverTab && !overlay && (
        <div
          className="tab-preview"
          style={{
            left: Math.min(innerWidth - 260, Math.max(12, ui.hoverTab.x)),
            top: ui.hoverTab.y,
          }}
        >
          <strong className="cut">{ui.hoverTab.tab.home ? tr('tab.new') : ui.hoverTab.tab.name}</strong>
          {ui.hoverTab.tab.url && <small className="cut">{domain(ui.hoverTab.tab.url)}</small>}
          <div className="chips" style={{ marginTop: 4 }}>
            {ui.hoverTab.tab.url && !ui.hoverTab.tab.home && !ui.runtime[ui.hoverTab.tab.id] && ui.hoverTab.tab !== t && (
              <span className="ext-perm">{tr('tab.sleeping')}</span>
            )}
            {ui.runtime[ui.hoverTab.tab.id]?.audible && (
              <span className="ext-perm">{tr('tab.playing')}</span>
            )}
            {ui.runtime[ui.hoverTab.tab.id]?.muted && (
              <span className="ext-perm">{tr('tab.muted')}</span>
            )}
            {ui.hoverTab.tab.clean && <span className="ext-perm">{tr('nav.noExt')}</span>}
          </div>
        </div>
      )}
      {ui.translation && (
        <div className="translate-card" role="dialog" aria-label={tr('tr.title')}>
          <div className="row">
            <strong className="grow">
              {tr('tr.title')}
              {ui.translation.detectedLang ? ` (${ui.translation.detectedLang})` : ''}
            </strong>
            <button
              className="chip"
              onClick={async () => {
                await api('copy', ui.translation!.translated);
                toast(tr('tr.copied'));
              }}
            >
              {tr('tr.copy')}
            </button>
            <button
              className="icon"
              aria-label={tr('panel.close')}
              onClick={() => {
                ui.translation = null;
                update(false);
              }}
            >
              <XIcon size={16} />
            </button>
          </div>
          <p>{ui.translation.translated}</p>
        </div>
      )}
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
      {!ui.private &&
        !ui.splash &&
        !ui.panel &&
        !ui.modal &&
        ui.updateInfo?.available &&
        state.skippedUpdateTag !== ui.updateInfo.tag &&
        !ui.updateBannerHidden && (
          <div className="update-banner" role="dialog" aria-label={tr('prompt.updateTitle', { tag: ui.updateInfo.tag })}>
            <div className="stack" style={{ gap: 8 }}>
              <strong>{tr('prompt.updateTitle', { tag: ui.updateInfo.tag })}</strong>
              <small>
                {ui.updateProgress >= 0 && ui.updateProgress < 100
                  ? tr('prompt.updating', { pct: ui.updateProgress })
                  : ui.updateProgress === 100
                    ? tr('prompt.updateReady')
                    : tr('prompt.updateDesc', { current: ui.updateInfo.currentVersion })}
              </small>
              {ui.updateProgress >= 0 && <progress value={ui.updateProgress} max={100} />}
              <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  className="primary"
                  disabled={ui.updateProgress >= 0 && ui.updateProgress < 100}
                  onClick={async () => {
                    try {
                      ui.updateProgress = 0;
                      update(false);
                      const result=await api('installUpdate',ui.updateInfo!.downloadUrl)
                      if(!result.launched){
                        ui.updateProgress=-1
                        ui.updateBannerHidden=true
                        toast(tr('prompt.manualUpdate'))
                      }
                    } catch {
                      ui.updateProgress = -1;
                      toast(tr('prompt.updateFailed'));
                      ui.updateBannerHidden = true;
                      update(false);
                    }
                  }}
                >
                  {tr('prompt.updateDownload')}
                </button>
                <button
                  className="chip"
                  onClick={() => {
                    ui.updateBannerHidden = true;
                    update(false);
                  }}
                >
                  {tr('prompt.updateLater')}
                </button>
                <button
                  className="chip"
                  onClick={() => {
                    state.skippedUpdateTag = ui.updateInfo!.tag;
                    update();
                  }}
                >
                  {tr('prompt.updateSkip')}
                </button>
              </div>
            </div>
          </div>
        )}
      {(() => {
        const showDefault =
          !ui.private &&
          !ui.splash &&
          !ui.panel &&
          !ui.modal &&
          ui.system &&
          !ui.system.isDefaultBrowser &&
          !state.defaultPromptDismissed &&
          !ui.defaultBannerHidden;
        const showImport =
          !ui.private &&
          !ui.splash &&
          !ui.panel &&
          !ui.modal &&
          !showDefault &&
          !state.hasImported &&
          !state.importPromptDismissed &&
          !ui.importBannerHidden;
        if (showDefault) {
          return (
            <div className="default-prompt" role="dialog" aria-label="Default browser prompt">
              <div className="stack" style={{ gap: 8 }}>
                <strong>{tr('prompt.defaultTitle')}</strong>
                <small>{tr('prompt.defaultDesc')}</small>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        const isDefault = await api('system', 'defaults');
                        if (ui.system) ui.system.isDefaultBrowser = !!isDefault;
                        ui.defaultBannerHidden = true;
                        toast(isDefault ? tr('prompt.defaultDone') : tr('prompt.defaultConfirm'));
                        update(false);
                      } catch (e) {
                        toast(String(e).split('Error: ').pop() || 'Error');
                      }
                    }}
                  >
                    {tr('prompt.setDefault')}
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      ui.defaultBannerHidden = true;
                      update(false);
                    }}
                  >
                    {tr('prompt.notNow')}
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      state.defaultPromptDismissed = true;
                      update();
                    }}
                  >
                    {tr('prompt.dontAsk')}
                  </button>
                </div>
              </div>
            </div>
          );
        }
        if (showImport) {
          return (
            <div className="default-prompt" role="dialog" aria-label="Import data prompt">
              <div className="stack" style={{ gap: 8 }}>
                <strong>{tr('prompt.importTitle')}</strong>
                <small>{tr('prompt.importDesc')}</small>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <button
                    className="primary"
                    onClick={() => {
                      ui.importBannerHidden = true;
                      panel('Import');
                    }}
                  >
                    {tr('prompt.importAction')}
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      ui.importBannerHidden = true;
                      update(false);
                    }}
                  >
                    {tr('prompt.notNow')}
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      state.importPromptDismissed = true;
                      update();
                    }}
                  >
                    {tr('prompt.dontAsk')}
                  </button>
                </div>
              </div>
            </div>
          );
        }
        return null;
      })()}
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
      if (d.visit && t.url && !ui.private && !r.googleSignIn) {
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
  if(type==='open'){const tab=add(d.url,d.background??state.background);if(d.opener)void api('openerSite',tab.id,d.opener)}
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
  if (type === 'shield' && d?.host) {
    const keys = Object.keys(ui.shieldCounts);
    if (keys.length > 200 && !(d.host in ui.shieldCounts)) delete ui.shieldCounts[keys[0]];
    ui.shieldCounts[d.host] = (ui.shieldCounts[d.host] || 0) + 1;
    update(false);
  }
  if (type === 'translation' && d?.translated) {
    ui.translation = d;
    update(false);
  }
  if (type === 'updateProgress') {
    ui.updateProgress = Number(d);
    update(false);
  }
  if (type === 'key') key(d);
}
function key(k: string) {
  const s = current(),
    t = active();
  if (k === 'escape') {
    if (ui.qr) {
      ui.qr = false;
      update(false);
    } else if (ui.find.open) {
      ui.find.open = false;
      ui.find.text = '';
      if (t.url && !t.home) api('action', t.id, 'stopFind');
      update(false);
    } else if (ui.palette) {
      ui.palette = false;
      update(false);
    } else if (ui.modal || ui.menu) {
      ui.modal = ui.menu = null;
      update(false);
    } else if (ui.zen) {
      ui.zen = false;
      update(false);
    } else {
      dismiss();
      (document.activeElement as HTMLElement)?.blur();
      update(false);
    }
  } else if (k === 'zen') {
    ui.zen = !ui.zen;
    if (ui.zen) dismiss();
    update(false);
  } else if (k === 'l') {
    dismiss();
    ui.focusAddress++;
    ui.focus = true;
    update(false);
  } else if (k === 'f') {
    if (t.url && !t.home) {
      ui.palette = false;
      ui.find.open = true;
      update(false);
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#find-input')?.focus());
    }
  } else if (k === 'k') {
    ui.find.open = false;
    ui.palette = !ui.palette;
    update(false);
  } else if (k === 'reopen') {
    if (!reopenClosed()) toast(tr('pal.noClosed'));
  } else if (k === 'mute') {
    if (t.url && !t.home) api('action', t.id, 'mute');
  } else if (k === 'zoomIn') setZoom('in', t);
  else if (k === 'zoomOut') setZoom('out', t);
  else if (k === 'zoomReset') setZoom('reset', t);
  else if (k === 'devtools') {
    if (t.url && !t.home) api('action', t.id, 'devtools');
  } else if (k === 'tasks') panel('Tasks');
  else if (k === 'shortcuts') panel('Shortcuts');
  else if (/^tab[1-9]$/.test(k)) {
    const idx = Number(k.slice(3));
    const target = idx === 9 ? s.tabs[s.tabs.length - 1] : s.tabs[idx - 1];
    if (target) showTab(target);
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
  if (ui.system && (!data.state || state.followSystem)) {
    state.locale = ui.system.locale;
    if (!data.state || state.followSystem) {
      state.h12 = ui.system.h12;
      if (!data.state) state.fahrenheit = ui.system.fahrenheit;
    }
  }
  if (!state.restore)
    for (const s of state.spaces) {
      const pages=s===current()&&state.startupPages?.length?state.startupPages:[state.homepage];s.tabs=pages.map(u=>blank(u));s.current=s.tabs[0].id;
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
  if (!ui.private) {
    setTimeout(() => {
      api('checkUpdate')
        .then((info) => {
          if (info) {
            ui.updateInfo = info;
            update(false);
          }
        })
        .catch(() => {});
    }, 3000);
  }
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
