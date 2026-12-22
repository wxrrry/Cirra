import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Globe,
  Plus,
  Shield,
  Columns2,
  Moon,
  Terminal,
  Settings,
  Download,
  RefreshCw,
  Layers,
  BookOpen,
} from 'lucide-react';
import {
  active,
  add,
  api,
  current,
  dismiss,
  domain,
  go,
  panel,
  reopenClosed,
  selectSpace,
  showTab,
  state,
  toast,
  toggleForceDark,
  toggleSplit,
  closeDuplicateTabs,
  ui,
  update,
} from './store';
import { t as tr } from './i18n';

type Item = {
  id: string;
  label: string;
  sub?: string;
  icon: any;
  run: () => void;
};

export function Palette() {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo<Item[]>(() => {
    const s = current();
    const list: Item[] = [
      { id: 'cmd-new', label: tr('nav.newTab'), sub: 'Ctrl/⌘ + T', icon: Plus, run: () => add() },
      {
        id: 'cmd-reopen',
        label: tr('pal.reopen'),
        sub: 'Ctrl/⌘ + Shift + T',
        icon: RefreshCw,
        run: () => {
          if (!reopenClosed()) toast(tr('pal.noClosed'));
        },
      },
      {
        id: 'cmd-split',
        label: ui.splitTabId ? tr('split.off') : tr('split.on'),
        icon: Columns2,
        run: () => toggleSplit(),
      },
      {
        id: 'cmd-private',
        label: tr('panel.private'),
        sub: 'Ctrl/⌘ + Shift + N',
        icon: Shield,
        run: () => api('private'),
      },
      {
        id: 'cmd-dark',
        label: tr('home.dark'),
        icon: Moon,
        run: () => {
          s.dark = !s.dark;
          update();
        },
      },
      {
        id: 'cmd-shield',
        label: tr('set.shield'),
        sub: state.shield ? 'ON' : 'OFF',
        icon: Shield,
        run: () => {
          state.shield = !state.shield;
          update();
        },
      },
      ...(active().url && !active().home
        ? [
            {
              id: 'cmd-reader',
              label: tr('act.reader'),
              icon: BookOpen,
              run: () => api('action', active().id, 'reader'),
            },
            {
              id: 'cmd-pip',
              label: tr('act.pip'),
              icon: Columns2,
              run: () => api('action', active().id, 'pip'),
            },
            {
              id: 'cmd-shot-copy',
              label: tr('act.shotCopy'),
              icon: Download,
              run: () => api('action', active().id, 'screenshot', 'copy'),
            },
            {
              id: 'cmd-shot-save',
              label: tr('act.shotSave'),
              icon: Download,
              run: () => api('action', active().id, 'screenshot', 'save'),
            },
            {
              id: 'cmd-pdf',
              label: tr('act.pdf'),
              icon: Download,
              run: () => api('action', active().id, 'pdf'),
            },
            {
              id: 'cmd-devtools',
              label: tr('pal.devtools'),
              sub: 'F12',
              icon: Terminal,
              run: () => api('action', active().id, 'devtools'),
            },
          ]
        : []),
      {
        id: 'cmd-zen',
        label: tr('zen.title'),
        sub: 'Ctrl/⌘ + Shift + Z',
        icon: Columns2,
        run: () => {
          ui.zen = !ui.zen;
          update(false);
        },
      },
      {
        id: 'cmd-purge',
        label: tr('mem.purge'),
        icon: RefreshCw,
        run: async () => {
          const res = await api('purge');
          toast(tr('mem.purged', { n: res.slept, mb: res.memory }));
        },
      },
      { id: 'cmd-tasks', label: tr('sec.Tasks'), sub: 'Shift + Esc', icon: Terminal, run: () => panel('Tasks') },
      { id: 'cmd-apps', label: tr('sec.Apps'), icon: Layers, run: () => panel('Apps') },
      { id: 'cmd-notes', label: tr('sec.Notes'), icon: BookOpen, run: () => panel('Notes') },
      { id: 'cmd-focus', label: tr('sec.Focus'), icon: RefreshCw, run: () => panel('Focus') },
      { id: 'cmd-shortcuts', label: tr('sec.Shortcuts'), sub: 'Ctrl/⌘ + /', icon: Search, run: () => panel('Shortcuts') },
      {
        id: 'cmd-dupes',
        label: tr('tab.closeDupes'),
        icon: RefreshCw,
        run: () => toast(tr('tab.dupesClosed', { n: closeDuplicateTabs() })),
      },
      ...(active().url && !active().home
        ? [
            {
              id: 'cmd-forcedark',
              label: tr('dark.toggle'),
              icon: Moon,
              run: () => {
                try {
                  toggleForceDark(new URL(active().url).hostname.toLowerCase());
                } catch {}
              },
            },
          ]
        : []),
      { id: 'cmd-import', label: tr('sec.Import'), icon: Download, run: () => panel('Import') },
      { id: 'cmd-settings', label: tr('sec.Settings'), icon: Settings, run: () => panel('Settings') },
    ];

    for (const sp of state.spaces) {
      if (sp.id !== s.id) {
        list.push({
          id: 'sp-' + sp.id,
          label: sp.name,
          sub: tr('sec.Spaces'),
          icon: Layers,
          run: () => selectSpace(sp),
        });
      }
    }
    for (const tab of s.tabs) {
      list.push({
        id: 'tab-' + tab.id,
        label: tab.home ? tr('tab.new') : tab.name,
        sub: tab.url ? domain(tab.url) : tr('sec.Tabs'),
        icon: Globe,
        run: () => showTab(tab),
      });
    }
    for (const bm of s.library.slice(0, 80)) {
      list.push({
        id: 'bm-' + bm.id,
        label: bm.name,
        sub: domain(bm.url),
        icon: BookOpen,
        run: () => go(bm.url),
      });
    }

    const needle = q.trim().toLowerCase();
    if (!needle) return list.slice(0, 14);
    return list
      .filter((it) => (it.label + ' ' + (it.sub || '')).toLowerCase().includes(needle))
      .slice(0, 14);
  }, [q]);

  useEffect(() => {
    setIdx(0);
  }, [q]);

  function exec(item?: Item) {
    if (!item) return;
    dismiss();
    update(false);
    item.run();
  }

  return (
    <div
      className="veil"
      style={{ zIndex: 12 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          ui.palette = false;
          update(false);
        }
      }}
    >
      <div className="palette" role="dialog" aria-label={tr('pal.title')}>
        <div className="row field" style={{ padding: '12px 14px' }}>
          <Search size={17} />
          <input
            ref={inputRef}
            value={q}
            placeholder={tr('pal.placeholder')}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                ui.palette = false;
                update(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                exec(items[idx]);
              }
            }}
          />
        </div>
        <div className="palette-list">
          {items.map((it, i) => {
            const I = it.icon;
            return (
              <button
                key={it.id}
                type="button"
                className={'entry' + (i === idx ? ' selected' : '')}
                onMouseEnter={() => setIdx(i)}
                onClick={() => exec(it)}
              >
                <I size={16} />
                <span className="grow cut" style={{ textAlign: 'left' }}>
                  {it.label}
                </span>
                {it.sub && <small className="cut">{it.sub}</small>}
              </button>
            );
          })}
          {!items.length && <small style={{ padding: 12 }}>{tr('pal.empty')}</small>}
        </div>
      </div>
    </div>
  );
}
