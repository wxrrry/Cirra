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
} from 'lucide-react';
import {
  active,
  add,
  api,
  close,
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
  showTab,
  sortTabs,
  state,
  ui,
  update,
  favicon,
  type Link,
  type Tab,
} from './store';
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
      <button aria-label="Cirra · New tab" className="logo" onClick={() => add()}>
        <Logo size={32} />
      </button>
      {Object.entries(buttons).map(([label, I], i) => (
        <React.Fragment key={label}>
          {i === 6 && <div className="grow" />}
          <button
            aria-label={label}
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
      <button style={{ marginTop: 12 }} aria-label="Settings" onClick={() => panel('Settings')}>
        <span className="orb" />
      </button>
    </aside>
  );
}
function Address() {
  const t = active(),
    url = t.home ? '' : t.url;
  const [q, set] = useState(url),
    [idx, pick] = useState(-1);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    set(url);
    pick(-1);
  }, [url, t.id, ui.focus]);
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
  const suggestions = !ui.focus
    ? []
    : [
        ...new Map(
          [...current().history.slice(0, 300), ...current().library, ...current().links]
            .filter((l) =>
              (l.url + ' ' + l.name).toLowerCase().includes(q === url ? '' : q.toLowerCase()),
            )
            .map((l) => [l.url, l]),
        ).values(),
      ].slice(0, 6);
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
        aria-label="Address"
        placeholder="Search or enter address..."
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
          title="Extensions disabled for this tab · Click to restore"
          onClick={() => openClean(t)}
        >
          No extensions
        </button>
      )}
      <Btn label="Bookmark page" onClick={mark} disabled={!url}>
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
  menu(e, [
    [
      t.pin ? 'Unpin tab' : 'Pin tab',
      () => {
        t.pin = !t.pin;
        sortTabs();
      },
    ],
    ['Duplicate', () => add(t.home ? '' : t.url)],
    ...(t.url
      ? [
          [
            t.clean ? 'Reload with extensions' : 'Open without extensions',
            () => openClean(t),
          ],
        ]
      : []),
    ['Group tab…', () => modal('Tab group', t)],
    ...(t.group ? [['Ungroup', () => (t.group = '')]] : []),
    ['Close tab', () => close(t)],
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
    <header>
      <div className="strip">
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
              title={[a.group, a.home ? 'New Tab' : a.name].filter(Boolean).join(' · ')}
              onContextMenu={(e) => tabMenu(e, a)}
              onClick={() => showTab(a)}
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
              {!a.pin && (
                <>
                  <span className="grow cut">{a.home ? 'New Tab' : a.name}</span>
                  <Btn
                    label="Close tab"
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
        <Btn label="New tab" onClick={() => add()}>
          <Plus size={21} />
        </Btn>
        {ui.private && (
          <span className="row">
            <Shield size={16} />
            Private
          </span>
        )}
        {s.tabs.length <= 3 && !ui.private && (
          <img className="wordmark" alt="Cirra" src="assets/cirra.svg" />
        )}
        <div className="controls">
          {[Minus, ui.max ? Copy : Square, X].map((I, i) => (
            <button
              key={i}
              aria-label={['Minimize', 'Maximize', 'Close window'][i]}
              onClick={() => api('window', i)}
            >
              <I size={i === 2 ? 18 : 14} />
            </button>
          ))}
        </div>
      </div>
      <div className="nav">
        <Btn label="Back" disabled={!t.url || !!(t.home && r?.atStart)} onClick={() => nav('back')}>
          <ArrowLeft size={23} />
        </Btn>
        <Btn
          label="Forward"
          disabled={!t.url || !(t.home ? r?.atStart : r?.forward)}
          onClick={() => nav('forward')}
        >
          <ArrowRight size={23} />
        </Btn>
        <Btn
          label={r?.loading ? 'Stop' : 'Reload'}
          onClick={() =>
            site ? nav(r?.loading ? 'stop' : 'reload') : window.dispatchEvent(new Event('refresh'))
          }
        >
          {site && r?.loading ? <X size={22} /> : <RotateCw size={21} />}
        </Btn>
        <Btn label="Home page" onClick={home}>
          <House size={21} />
        </Btn>
        <Address />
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
        <Btn label="All tabs" onClick={() => panel('Tabs')}>
          <ChevronDown size={20} />
        </Btn>
        <Btn label="Browser menu" onClick={() => panel('Menu')}>
          <EllipsisVertical size={21} />
        </Btn>
      </div>
    </header>
  );
}
