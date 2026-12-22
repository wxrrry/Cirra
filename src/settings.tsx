import React, { useState } from 'react';
import { state, current, engines, web, update, toast, ui, api } from './store';
import { Memory, Windows } from './system';
import { Jump, Private } from './panels';
type Props = { obj?: any; name: string; label: string };
export function Checkbox({ obj = state, name, label }: Props) {
  return (
    <label className="entry">
      {label}
      <input
        type="checkbox"
        checked={!!obj[name]}
        onChange={(e) => {
          obj[name] = e.target.checked;
          update();
        }}
      />
    </label>
  );
}
export function Range({ obj = state, name, label, min, max }: Props & { min: number; max: number }) {
  return (
    <label className="entry">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        value={obj[name]}
        onChange={(e) => {
          obj[name] = +e.target.value;
          update();
        }}
      />
      {obj[name]}
      {name === 'columns' ? '' : '%'}
    </label>
  );
}
function Choice({ name, label, options }: Props & { options: string[] }) {
  return (
    <label className="entry">
      {label}
      <select
        value={(state as any)[name]}
        onChange={(e) => {
          (state as any)[name] = e.target.value;
          update();
        }}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function AddressSetting({ custom = false }) {
  const key = custom ? 'custom' : 'homepage';
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get(key)).trim();
        if (custom && (!q.includes('%s') || !q.startsWith('https://') || !web(q)))
          return toast('Use an HTTPS search URL with %s in the query.');
        if (q && !web(q)) return toast('Enter a website address.');
        state[key] = custom ? q : web(q);
        update();
        toast('Saved');
      }}
    >
      <input
        className="field"
        placeholder={custom ? 'https://example.org/?q=%s' : 'Home button URL · blank for Cirra'}
        name={key}
        defaultValue={state[key]}
      />
      <button className="chip">Save</button>
    </form>
  );
}
export function Preferences() {
  const [page, set] = useState('General');
  return (
    <>
      <div className="chips">
        {['General', 'Appearance', 'Browser', 'Privacy', 'Home', 'Performance'].map((p) => (
          <button key={p} className={'chip ' + (page === p ? 'chosen' : '')} onClick={() => set(p)}>
            {p}
          </button>
        ))}
      </div>
      {page === 'Performance' ? (
        <Memory />
      ) : page === 'General' ? (
        <>
          {!ui.private && (
            <>
              <Windows />
              <Jump to="Import" label="Import from another browser" />
            </>
          )}
          <Checkbox name="restore" label="Restore tabs at startup" />
          <h3>Homepage</h3>
          <AddressSetting />
          <Checkbox name="followSystem" label="Follow OS language and regional format" />
          <Choice
            name="locale"
            label="Web and date language"
            options={Array.from(
              new Set([
                ...(ui.system?.locale ? [ui.system.locale] : []),
                'en-US',
                'en-GB',
                'de-DE',
                'es-ES',
                'fr-FR',
                'ru-RU',
                'ja-JP',
                'zh-CN',
              ]),
            )}
          />
          <Checkbox name="h12" label="12-hour clock" />
          <Jump to="Spaces" />
          <p>
            Cirra 1.2 · {ui.private ? 'Private session' : 'Local profile'} · {current().name}
          </p>
        </>
      ) : page === 'Appearance' ? (
        <>
          <Jump to="Appearance" label="Themes and backgrounds" />
          <Checkbox name="motion" label="Animations" />
          <Checkbox name="intro" label="Startup animation" />
          <button
            className="chip"
            onClick={() => {
              ui.panel = '';
              ui.splash = true;
              update(false);
            }}
          >
            Replay logo animation
          </button>
          <Checkbox name="compact" label="Compact sidebar" />
          <Choice
            name="font"
            label="Interface font"
            options={['Inter Variable', 'Segoe UI', 'Arial', 'Georgia']}
          />
          <Range name="opacity" min={50} max={190} label="Glass opacity" />
          <label className="entry">
            Accent color
            <input
              type="color"
              value={
                current().accent ||
                getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
              }
              onChange={(e) => {
                current().accent = e.target.value;
                update();
              }}
            />
          </label>
        </>
      ) : page === 'Browser' ? (
        <>
          <Choice name="engine" label="Search engine" options={[...Object.keys(engines), 'Custom']} />
          {state.engine === 'Custom' && (
            <>
              <small>Use %s for the search term.</small>
              <AddressSetting custom />
            </>
          )}
          <Checkbox name="background" label="Open link tabs in background" />
          <Checkbox name="askDownload" label="Ask where to save downloads" />
          <Checkbox name="keepHistory" label="Record browsing history" />
          <Checkbox
            name="disableQuic"
            label="VPN / FixNet compatibility (disable HTTP/3 QUIC, restart required)"
          />
          <Jump to="Library" label="Manage bookmarks" />
          <Jump to="History" />
          <Jump to="Downloads" />
        </>
      ) : page === 'Privacy' ? (
        <>
          <Private />
          <Jump to="Vault" label="Passwords, site data and permissions" />
          <Checkbox name="cookies" label="Keep cookies between sessions" />
          <Checkbox name="analytics" label="Collect local activity statistics" />
          <Checkbox name="remember" label="Allow saving passwords" />
        </>
      ) : (
        <>
          <Checkbox name="clock" label="Show clock and date" />
          <Range name="size" label="Clock size" min={65} max={120} />
          <Checkbox name="tiles" label="Show quick shortcuts" />
          <Range name="columns" min={3} max={6} label="Columns" />
          <Checkbox name="preview" label="Theme preview" />
          <Checkbox name="weather" label="Weather widget" />
          <Jump to="Weather" label="Weather location and units" />
          <p>
            On the home screen, drag shortcuts to reorder them or right-click to edit a shortcut and its
            group.
          </p>
        </>
      )}
    </>
  );
}
