import React, { useState } from 'react';
import { X, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { Btn } from './shell';
import {
  id,
  api,
  web,
  ui,
  update,
  allThemes,
  current,
  state,
  space,
  selectSpace,
  categories,
  themes,
  sortTabs,
} from './store';
import { t as tr } from './i18n';
export const symbols = ['Orbit', 'Briefcase', 'Compass', 'Cloud', 'Heart', 'Music', 'Star'];
export function Editor() {
  const { type, item } = ui.modal;
  const [d, set] = useState<any>({ ...item }),
    [error, err] = useState(''),
    [visible, see] = useState(false);
  const s = current(),
    isSpace = type === 'Space',
    link = ['Shortcut', 'Bookmark'].includes(type),
    vault = type === 'Password';
  const field = (key: string, name: string, opts?: string[], defaultValue = '', optional = false) => (
    <label>
      {name}
      {opts ? (
        <select value={d[key] ?? defaultValue} onChange={(e) => set({ ...d, [key]: e.target.value })}>
          {opts.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input
          required={!optional}
          autoComplete="off"
          maxLength={key === 'url' ? 4096 : key === 'icon' ? 16 : 240}
          value={d[key] || ''}
          onChange={(e) => set({ ...d, [key]: e.target.value })}
          type={key === 'password' && !visible ? 'password' : 'text'}
        />
      )}
    </label>
  );
  function done() {
    ui.modal = null;
    update();
  }
  async function submit(e: any) {
    e.preventDefault();
    const name = d.name?.trim(),
      url = web(d.url || '');
    if ((link || vault) && !url) return err('Enter a valid website address.');
    if (type === 'Confirm') {
      ui.modal = null;
      await d.action();
      update();
      return;
    }
    if (type === 'Tab group') {
      let t = s.tabs.find((t) => t.id === item.id)!;
      t.group = d.group.trim();
      s.tabs.sort((a, b) => (a.group || '').localeCompare(b.group || ''));
      sortTabs();
    } else if (!name) return err('Enter a name.');
    else if (isSpace) {
      const attrs = {
        name,
        icon: d.icon || symbols[0],
        theme: allThemes().indexOf(d.background || allThemes()[d.theme || 0]),
      };
      if (item.id) Object.assign(item, attrs);
      else {
        const next = { ...space(), ...attrs };
        state.spaces.push(next);
        selectSpace(next);
      }
    } else if (type === 'Theme') {
      state.customThemes.push({
        name,
        base: themes.indexOf(d.base || themes[0]),
        tint: d.tint || '#375967',
        accent: d.accent || '#eee1b1',
      });
      s.theme = allThemes().length - 1;
      s.accent = '';
    } else if (link) {
      const isKey = type === 'Shortcut',
        arr = isKey ? s.links : s.library;
      let out = {
        time: Date.now(),
        ...d,
        id: d.id || id(),
        name,
        url,
        group: (d.group || '').trim(),
        category: d.category || 'Bookmarks',
      };
      const old = arr.find((x) => x.id === out.id);
      if (old) Object.assign(old, out);
      else arr.push(out);
      if (isKey) ui.group = out.group;
      else ui.category = out.category;
    } else if (vault) {
      try {
        ui.vault = await api('credential', 'put', { url, name, password: d.password });
      } catch {
        return err('System credential protection is unavailable.');
      }
    }
    done();
  }
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) done();
      }}
    >
      <form className="dialog stack" onSubmit={submit}>
        <div className="row">
          <h2 className="grow">
            {type === 'Confirm'
              ? d.title
              : type === 'Shortcut'
                ? d.id
                  ? 'Edit shortcut'
                  : 'Add shortcut'
                : type === 'Space'
                  ? d.id
                    ? 'Edit Space'
                    : 'New Space'
                  : type === 'Theme'
                    ? 'Custom theme'
                    : type}
          </h2>
          <button type="button" className="icon" aria-label="Dismiss" onClick={done}>
            <X size={20} />
          </button>
        </div>
        {type === 'Confirm' ? (
          <p>{d.text}</p>
        ) : (
          type !== 'Tab group' && field('name', vault ? tr('dlg.username') : tr('dlg.name'))
        )}
        {(link || vault) && field('url', tr('dlg.url'))}
        {type === 'Bookmark' && field('category', tr('dlg.category'), categories)}
        {(link || type === 'Tab group') &&
          field('group', tr('dlg.group'), undefined, '', link)}
        {type === 'Shortcut' &&
          field('icon', tr('dlg.icon'), undefined, '', true)}
        {isSpace && (
          <>
            {field('icon', tr('dlg.icon'), symbols, symbols[0])}
            <label>
              {tr('dlg.baseTheme')}
              <select
                value={d.background || allThemes()[d.theme || 0]}
                onChange={(e) => set({ ...d, background: e.target.value })}
              >
                {allThemes().map((n, i) => (
                  <option key={i}>{n}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {type === 'Theme' && (
          <>
            {field('base', tr('dlg.baseTheme'), themes, themes[0])}
            {['tint', 'accent'].map((k, i) => (
              <label className="row" key={k}>
                {i ? tr('dlg.accent') : tr('dlg.tint')}
                <input
                  type="color"
                  value={d[k] || (i ? '#eee1b1' : '#375967')}
                  onChange={(e) => set({ ...d, [k]: e.target.value })}
                />
              </label>
            ))}
          </>
        )}
        {vault && (
          <>
            {field('password', tr('dlg.password'))}
            <div className="row">
              <button
                type="button"
                className="chip"
                onClick={() =>
                  set({
                    ...d,
                    password: Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) =>
                      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.charAt(v % 64),
                    ).join(''),
                  })
                }
              >
                <RefreshCw size={15} />
                {tr('dlg.generate')}
              </button>
              <button type="button" className="chip" onClick={() => see(!visible)}>
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                {visible ? 'Hide' : 'Show'}
              </button>
            </div>
          </>
        )}
        {error && <small className="danger">{error}</small>}
        <div className="row">
          {type === 'Bookmark' && s.library.includes(item) && (
            <button
              type="button"
              className="chip danger"
              onClick={() => {
                s.library.splice(s.library.indexOf(item), 1);
                done();
              }}
            >
              {tr('home.remove')}
            </button>
          )}
          <span className="grow" />
          <button type="button" className="chip" onClick={done}>
            {tr('dlg.cancel')}
          </button>
          <button className="primary">{type === 'Confirm' ? d.button || tr('dlg.delete') : tr('dlg.save')}</button>
        </div>
      </form>
    </div>
  );
}
