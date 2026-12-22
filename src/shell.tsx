import {LoginShortcut} from './signin'
import React, { useEffect, useRef, useState } from 'react';
import {
  House,
  Layers,
  KeyRound,
  BookOpen,
  ChartNoAxesColumn,
  History,
  Download,
  Puzzle,
  Plus,
  X,
  Minus,
  Square,
  Copy,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Star,
  EllipsisVertical,
  ChevronDown,
  Globe,
  Search,
  Shield,
  Pin,
  LockKeyhole,
  TriangleAlert,
  Volume2,
  VolumeX,
  ShieldOff,
  Columns2,
  Command,
  PictureInPicture2,
  BookOpenText,
  Moon,
  LayoutGrid,
  NotebookPen,
  Timer,
  QrCode,
} from 'lucide-react';
import {
  active,
  add,
  api,
  close,
  closeDuplicateTabs,
  closeOtherTabs,
  current,
  domain,
  drag,
  go,
  home,
  mark,
  menu,
  modal,
  nav,
  openClean,
  panel,
  resolve,
  setZoom,
  showTab,
  sortTabs,
  state,
  toast,
  toggleForceDark,
  toggleShieldSite,
  toggleSplit,
  ui,
  update,
  favicon,
  type Link,
  type Tab,
} from './store';
import { t as tr } from './i18n';
export function Logo({ size = 25 }) {
  return <img alt="" src="assets/mark.svg" draggable={false} width={size} height={size} />;
}
export function Icon({ l, size = 18 }: { l: Link | Tab; size?: number }) {
  const src = favicon(l);
  return !l.url ? (
    <Logo size={size} />
  ) : src ? (
    <img draggable={false} src={src} width={size} height={size} />
  ) : l.icon ? (
    <span style={{ fontSize: size * 0.84 }}>{l.icon.slice(0, 4)}</span>
  ) : (
    <Globe size={size} />
  );
}
export function Btn({ label, children, onClick, disabled = false, onContextMenu }: any) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      {children}
    </button>
  );
}
export function Rail() {
  const buttons = {
    Home: House,
    Spaces: Layers,
    Apps: LayoutGrid,
    Notes: NotebookPen,
    Focus: Timer,
    Vault: KeyRound,
    Library: BookOpen,
    Insights: ChartNoAxesColumn,
    History,
    Downloads: Download,
    Extensions: Puzzle,
  };
  const t = active();
  return (
    <aside>
      <button aria-label={tr('rail.newTab')} className="logo" onClick={() => add()}>
        <Logo size={32} />
      </button>
      {Object.entries(buttons).map(([label, I], i) => (
        <React.Fragment key={label}>
          {i === 9 && <div className="grow" />}
          <button
            aria-label={tr('sec.' + label)}
            className={
              ui.panel === label || (!ui.panel && label === 'Home' && (!t.url || t.home)) ? 'on' : ''
            }
            onClick={() => (label === 'Home' ? home() : panel(label as any))}
          >
            <I size={21} />
            {label === 'Downloads' && ui.downloads.some((d) => d.status === 'progressing') && (
              <i className="dot" />
            )}
          </button>
        </React.Fragment>
      ))}
      <button style={{ marginTop: 12 }} aria-label={tr('sec.Settings')} onClick={() => panel('Settings')}>
        <span className="orb" />
      </button>
    </aside>
  );
}
function Address() {
  const t = active(),
    url = t.home ? '' : t.url;
  const [q, set] = useState(url),
    [idx, pick] = useState(-1),
    [live, setLive] = useState<string[]>([]);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    set(url);
    pick(-1);
    setLive([]);
  }, [url, t.id, ui.focus]);
  useEffect(() => {
    if (!ui.focus || !state.suggestions) {
      setLive([]);
      return;
    }
    const query = q.trim();
    if (!query || query === url || query.length < 2 || /^https?:\/\//i.test(query)) {
      setLive([]);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      api('suggest', query, state.engine)
        .then((list) => {
          if (alive && Array.isArray(list)) setLive(list);
        })
        .catch(() => {});
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, url, ui.focus, state.suggestions, state.engine]);
  useEffect(() => {
    if (!ui.focusAddress) return;
    let raf = requestAnimationFrame(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        el.select();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [ui.focusAddress]);
  const localSuggestions = !ui.focus
    ? []
    : [
        ...new Map(
          [...current().history.slice(0, 300), ...current().library, ...current().links]
            .filter((l) =>
              (l.url + ' ' + l.name).toLowerCase().includes(q === url ? '' : q.toLowerCase()),
            )
            .map((l) => [l.url, l]),
        ).values(),
      ].slice(0, 5);
  const suggestions = !ui.focus
    ? []
    : [
        ...localSuggestions,
        ...live.map((text) => ({
          id: 'live:' + text,
          name: text,
          url: resolve(text),
          live: true,
        })),
      ].slice(0, 8);
  function leave() {
    ui.focus = false;
    update(false);
  }
  return (
    <form
      className="address glass"
      onSubmit={(e) => {
        e.preventDefault();
        let target = suggestions[idx]?.url || (q.trim() ? resolve(q) : '');
        if (target) {
          ref.current?.blur();
          go(target);
        }
      }}
    >
      {url &&
        (url.startsWith('https:') ? (
          <LockKeyhole size={15} />
        ) : (
          <TriangleAlert color="#ffc785" size={16} />
        ))}
      <input
        aria-label={tr('nav.address')}
        placeholder={tr('nav.addressPlaceholder')}
        ref={ref}
        id="address"
        spellCheck={false}
        value={q}
        onFocus={(e) => {
          e.target.select();
          ui.focus = true;
          update(false);
        }}
        onMouseUp={(e) => {
          if (e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === url.length)
            e.preventDefault();
        }}
        onBlur={leave}
        onChange={(e) => {
          set(e.target.value);
          pick(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') ref.current?.blur();
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            pick(Math.max(-1, Math.min(suggestions.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1))));
          }
        }}
      />
      {url && t.clean && (
        <button
          type="button"
          className="clean-badge"
          title={tr('nav.noExtTitle')}
          onClick={() => openClean(t)}
        >
          {tr('nav.noExt')}
        </button>
      )}
      {url && (() => {
        let host = '';
        let origin = '';
        try {
          const parsed = new URL(url);
          host = parsed.hostname.toLowerCase();
          origin = parsed.origin;
        } catch {}
        const z = (ui.runtime[t.id]?.zoom as number) ?? (host ? state.zooms[host] : 1) ?? 1;
        const pct = Math.round(z * 100);
        const siteOff = !!(host && state.shieldAllow[host]);
        const shieldOn = state.shield !== false && !siteOff;
        const blocked = (host && ui.shieldCounts[host]) || 0;
        const matches =
          !ui.private && origin.startsWith('https://')
            ? ui.vault.filter((v) => v.url === origin)
            : [];
        return (
          <>
            {pct !== 100 && (
              <button
                type="button"
                className="addr-pill"
                title="Reset zoom (Ctrl/⌘ + 0)"
                onClick={() => setZoom('reset', t)}
              >
                {pct}%
              </button>
            )}
            {matches.length > 0 && (
              <Btn
                label={tr('vault.autofill')}
                onClick={async () => {
                  const ok = await api('autofill', t.id, matches[0].id);
                  toast(ok ? tr('vault.autofilled') : tr('vault.autofillNone'));
                }}
              >
                <KeyRound size={16} />
              </Btn>
            )}
            {host && (
              <>
                <Btn label={tr('dark.toggle')} onClick={() => toggleForceDark(host)}>
                  <Moon size={16} color={state.forceDarkSites[host] ? '#d7c9a6' : undefined} />
                </Btn>
                <Btn label={tr('act.reader')} onClick={() => api('action', t.id, 'reader')}>
                  <BookOpenText size={16} />
                </Btn>
                <Btn label={tr('act.pip')} onClick={() => api('action', t.id, 'pip')}>
                  <PictureInPicture2 size={16} />
                </Btn>
                <Btn
                  label={tr('qr.show')}
                  onClick={() => {
                    ui.qr = !ui.qr;
                    update(false);
                  }}
                >
                  <QrCode size={16} color={ui.qr ? '#d7c9a6' : undefined} />
                </Btn>
                <Btn
                  label={shieldOn ? tr('shield.on', { n: blocked }) : tr('shield.off')}
                  onClick={() => toggleShieldSite(host)}
                >
                  {shieldOn ? <Shield size={16} color="#97dbce" /> : <ShieldOff size={16} />}
                </Btn>
              </>
            )}
          </>
        );
      })()}
      <Btn label={tr('nav.bookmark')} onClick={mark} disabled={!url}>
        <Star
          size={21}
          fill={url && current().library.some((l) => l.url === url) ? 'currentColor' : 'none'}
        />
      </Btn>
      {ui.focus && !!suggestions.length && (
        <div className="suggestions" onMouseDown={(e) => e.preventDefault()}>
          {suggestions.map((l, i) => (
            <button
              type="button"
              className={idx === i ? 'selected' : ''}
              key={l.id}
              onClick={() => {
                ref.current?.blur();
                go(l.url);
              }}
            >
              <Icon l={l} />
              <span className="grow cut">{l.name}</span>
              <small className="cut">{l.url}</small>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
export function tabMenu(e: React.MouseEvent, t: Tab) {
  const r = ui.runtime[t.id];
  menu(e, [
    [
      t.pin ? tr('tab.unpin') : tr('tab.pin'),
      () => {
        t.pin = !t.pin;
        sortTabs();
      },
    ],
    ...(t.url && !t.home
      ? [
          [
            r?.muted ? tr('tab.unmute') : tr('tab.mute'),
            () => api('action', t.id, 'mute'),
          ],
          [
            ui.splitTabId === t.id ? tr('split.off') : tr('split.on'),
            () => toggleSplit(t.id),
          ],
        ]
      : []),
    [tr('tab.duplicate'), () => add(t.home ? '' : t.url)],
    ...(t.url
      ? [
          [
            t.clean ? tr('tab.openWithExt') : tr('tab.openClean'),
            () => openClean(t),
          ],
        ]
      : []),
    [tr('tab.group'), () => modal('Tab group', t)],
    ...(t.group ? [[tr('tab.ungroup'), () => (t.group = '')]] : []),
    [tr('tab.closeOthers'), () => closeOtherTabs(t)],
    [
      tr('tab.closeDupes'),
      () => {
        const n = closeDuplicateTabs();
        toast(tr('tab.dupesClosed', { n }));
      },
    ],
    [tr('tab.close'), () => close(t)],
  ]);
}
export function Toolbar() {
  const s = current(),
    t = active(),
    r = ui.runtime[t.id],
    site = !!t.url && !t.home;
  useEffect(() => {
    document.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [t.id]);
  return (
    <>
    {state.verticalTabs && (
      <div className="vtabs glass">
        <div className="vtabs-list">
          {s.tabs.map((a) => (
            <div
              key={a.id}
              {...drag(s.tabs, a, sortTabs)}
              className={'tab ' + (t === a ? 'active ' : '') + (a.url && !a.home && !ui.runtime[a.id] && a !== t ? 'sleeping' : '')}
              onContextMenu={(e) => tabMenu(e, a)}
              onClick={() => showTab(a)}
            >
              <Icon l={a.home ? { ...a, url: '' } : a} size={17} />
              <span className="grow cut">{a.home ? tr('tab.new') : a.name}</span>
              {(ui.runtime[a.id]?.audible || ui.runtime[a.id]?.muted) && (
                <button
                  type="button"
                  className="tab-audio"
                  onClick={(e) => {
                    e.stopPropagation();
                    api('action', a.id, 'mute');
                  }}
                >
                  {ui.runtime[a.id]?.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                </button>
              )}
              <Btn
                label={tr('tab.close')}
                onClick={(e: any) => {
                  e.stopPropagation();
                  close(a);
                }}
              >
                <X size={14} />
              </Btn>
            </div>
          ))}
        </div>
        <button className="chip vtabs-new" onClick={() => add()}>
          <Plus size={15} />
          {tr('nav.newTab')}
        </button>
      </div>
    )}
    <header>
      <div className="strip">
        {!state.verticalTabs && (
        <div className="tabs" onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}>
          {s.tabs.map((a) => (
            <div
              key={a.id}
              {...drag(s.tabs, a, sortTabs)}
              className={
                'tab ' +
                (t === a ? 'active ' : '') +
                (a.pin ? 'pin ' : '') +
                (a.url && !a.home && !ui.runtime[a.id] && a !== t ? 'sleeping' : '')
              }
              title={[a.group, a.home ? tr('tab.new') : a.name].filter(Boolean).join(' · ')}
              onContextMenu={(e) => tabMenu(e, a)}
              onMouseEnter={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                ui.hoverTab = { tab: a, x: rect.left, y: rect.bottom + 6 };
                update(false);
              }}
              onMouseLeave={() => {
                if (ui.hoverTab?.tab.id === a.id) {
                  ui.hoverTab = null;
                  update(false);
                }
              }}
              onClick={() => {
                ui.hoverTab = null;
                showTab(a);
              }}
              onAuxClick={(e) => {
                if (e.button === 1) close(a);
              }}
            >
              {a.group && (
                <i
                  className="dot"
                  style={{
                    background:
                      'hsl(' +
                      (([...a.group].reduce((h, c) => h + c.charCodeAt(0), 0) * 37) % 360) +
                      ' 68% 72%)',
                  }}
                />
              )}
              <Icon l={a.home ? { ...a, url: '' } : a} size={19} />
              {(ui.runtime[a.id]?.audible || ui.runtime[a.id]?.muted) && (
                <button
                  type="button"
                  className="tab-audio"
                  aria-label={ui.runtime[a.id]?.muted ? tr('tab.unmute') : tr('tab.mute')}
                  title={ui.runtime[a.id]?.muted ? tr('tab.unmute') : tr('tab.mute')}
                  onClick={(e) => {
                    e.stopPropagation();
                    api('action', a.id, 'mute');
                  }}
                >
                  {ui.runtime[a.id]?.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                </button>
              )}
              {!a.pin && (
                <>
                  <span className="grow cut">{a.home ? tr('tab.new') : a.name}</span>
                  <Btn
                    label={tr('tab.close')}
                    onClick={(e: any) => {
                      e.stopPropagation();
                      close(a);
                    }}
                  >
                    <X size={15} />
                  </Btn>
                </>
              )}
            </div>
          ))}
        </div>
        )}
        <Btn label={tr('nav.newTab')} onClick={() => add()}>
          <Plus size={21} />
        </Btn>
        {ui.private && (
          <span className="row">
            <Shield size={16} />
            {tr('nav.private')}
          </span>
        )}
        {s.tabs.length <= 3 && !ui.private && (
          <img className="wordmark" alt="Cirra" src="assets/cirra.svg" />
        )}
        <div className="controls">
          {[Minus, ui.max ? Copy : Square, X].map((I, i) => (
            <button
              key={i}
              aria-label={[tr('win.min'), tr('win.max'), tr('win.close')][i]}
              onClick={() => api('window', i)}
            >
              <I size={i === 2 ? 18 : 14} />
            </button>
          ))}
        </div>
      </div>
      <div className="nav">
        <Btn label={tr('nav.back')} disabled={!t.url || !!(t.home && r?.atStart)} onClick={() => nav('back')}>
          <ArrowLeft size={23} />
        </Btn>
        <Btn
          label={tr('nav.forward')}
          disabled={!t.url || !(t.home ? r?.atStart : r?.forward)}
          onClick={() => nav('forward')}
        >
          <ArrowRight size={23} />
        </Btn>
        <Btn
          label={r?.loading ? tr('nav.stop') : tr('nav.reload')}
          onClick={() =>
            site ? nav(r?.loading ? 'stop' : 'reload') : window.dispatchEvent(new Event('refresh'))
          }
        >
          {site && r?.loading ? <X size={22} /> : <RotateCw size={21} />}
        </Btn>
        <Btn label={tr('nav.home')} onClick={home}>
          <House size={21} />
        </Btn>
        <Address /><LoginShortcut/>
        {(() => {
          const activeDls = ui.downloads.filter((d) => d.status === 'progressing');
          if (!activeDls.length) return null;
          const total = activeDls.reduce((acc, d) => acc + (d.total || 0), 0);
          const got = activeDls.reduce((acc, d) => acc + (d.received || 0), 0);
          const pct = total > 0 ? Math.min(99, Math.floor((got * 100) / total)) : -1;
          return (
            <button
              type="button"
              className="addr-pill row"
              style={{ gap: 4, flexShrink: 0 }}
              title={tr('sec.Downloads')}
              onClick={() => panel('Downloads')}
            >
              <Download size={13} />
              <span>{pct >= 0 ? pct + '%' : activeDls.length}</span>
            </button>
          );
        })()}
        {!ui.private &&
          ui.extensions
            .filter((e) => e.space === s.id && e.enabled && e.pinned)
            .slice(0, 6)
            .map((e) => (
              <Btn
                key={e.id}
                label={e.name}
                onClick={() => {
                  if (e.popup) api('extension', 'popup', s.id, e.id);
                  else if (e.options) api('extension', 'options', s.id, e.id);
                  else panel('Extensions');
                }}
              >
                {e.icon ? (
                  <img
                    className="ext-toolbar-icon"
                    src={e.icon}
                    width={20}
                    height={20}
                    alt=""
                    draggable={false}
                  />
                ) : (
                  <Puzzle size={19} />
                )}
              </Btn>
            ))}
        <Btn label={tr('pal.title') + ' (Ctrl/⌘ + K)'} onClick={() => { ui.palette = true; update(false); }}>
          <Command size={17} />
        </Btn>
        <Btn label={ui.splitTabId ? tr('split.off') : tr('split.on')} onClick={() => toggleSplit()}>
          <Columns2 size={18} color={ui.splitTabId ? '#d7c9a6' : undefined} />
        </Btn>
        <Btn label={tr('nav.allTabs')} onClick={() => panel('Tabs')}>
          <ChevronDown size={20} />
        </Btn>
        <Btn label={tr('nav.menu')} onClick={() => panel('Menu')}>
          <EllipsisVertical size={21} />
        </Btn>
      </div>
    </header>
    </>
  );
}
