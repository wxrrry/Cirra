import React, { useEffect, useState } from 'react';
import { appShortVersion, appVersion, state, current, engines, web, update, toast, ui, api } from './store';
import { Memory, Windows } from './system';
import { Jump, Private } from './panels';
import { t as tr } from './i18n';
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
        toast(tr('set.saved'));
      }}
    >
      <input
        className="field"
        placeholder={custom ? 'https://example.org/?q=%s' : tr('set.homepagePlaceholder')}
        name={key}
        defaultValue={state[key]}
      />
      <button className="chip">{tr('set.save')}</button>
    </form>
  );
}
function CloudSync() {
  const [status, setStatus] = useState<{ connected: boolean; gistId: string; lastSync: number }>({
    connected: false,
    gistId: state.syncGistId || '',
    lastSync: state.syncLastAt || 0,
  });
  const [token, setToken] = useState('');
  const [gistId, setGistId] = useState(state.syncGistId || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('sync', 'status')
      .then((res) => {
        if (res) {
          setStatus(res);
          if (res.gistId) setGistId(res.gistId);
        }
      })
      .catch(() => {});
  }, []);

  const errMsg = (e: unknown) => String(e).split('Error: ').pop() || 'Error';

  return (
    <div className="ext-card" style={{ gap: 8 }}>
      <strong>{tr('sync.title')}</strong>
      <small>{tr('sync.desc')}</small>
      {!status.connected ? (
        <>
          <input
            className="field"
            type="password"
            placeholder={tr('sync.tokenPlaceholder')}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <div className="row" style={{ gap: 8 }}>
            <input
              className="field grow"
              placeholder={tr('sync.gistPlaceholder')}
              value={gistId}
              onChange={(e) => setGistId(e.target.value)}
            />
            <button
              className="primary"
              disabled={busy || token.trim().length < 10}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await api('sync', 'saveToken', { token: token.trim(), gistId: gistId.trim() });
                  setStatus(res);
                  setToken('');
                  toast(tr('sync.connected'));
                  update(false);
                } catch (e) {
                  toast(`${tr('sync.err')} ${errMsg(e)}`);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tr('sync.connect')}
            </button>
          </div>
        </>
      ) : (
        <>
          {status.gistId && <small className="cut">Gist: {status.gistId}</small>}
          {status.lastSync > 0 && (
            <small>{tr('sync.lastSync', { time: new Date(status.lastSync).toLocaleString(state.locale) })}</small>
          )}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await api('sync', 'push', { gistId: status.gistId });
                  state.syncGistId = res.gistId;
                  state.syncLastAt = res.lastSync;
                  setStatus({ connected: true, gistId: res.gistId, lastSync: res.lastSync });
                  toast(tr('sync.pushed'));
                  update();
                } catch (e) {
                  toast(`${tr('sync.err')} ${errMsg(e)}`);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tr('sync.push')}
            </button>
            <button
              className="chip"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await api('sync', 'pull', { gistId: status.gistId });
                  if (res?.state) {
                    Object.assign(state, res.state);
                    setStatus({ connected: true, gistId: res.gistId, lastSync: res.lastSync });
                    toast(tr('sync.pulled'));
                    update();
                  }
                } catch (e) {
                  toast(`${tr('sync.err')} ${errMsg(e)}`);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tr('sync.pull')}
            </button>
            <button
              className="chip"
              disabled={busy}
              onClick={async () => {
                const res = await api('sync', 'clearToken');
                state.syncGistId = '';
                state.syncLastAt = 0;
                setGistId('');
                setStatus(res);
                update();
              }}
            >
              {tr('sync.disconnect')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export function Preferences() {
  const [page, set] = useState('General');
  const [checking, setChecking] = useState(false);
  async function checkForUpdates() {
    setChecking(true);
    try {
      const info = await api('checkUpdate');
      ui.updateInfo = info;
      ui.updateBannerHidden = false;
      if (info.available) {
        state.skippedUpdateTag = '';
        toast(tr('set.updateAvailable', { tag: info.tag }));
      } else {
        toast(tr('set.upToDate', { v: info.currentVersion }));
      }
      update(false);
    } catch {
      toast(tr('set.updateError'));
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <div className="chips">
        {['General', 'Appearance', 'Browser', 'Privacy', 'Home', 'Performance'].map((p) => (
          <button key={p} className={'chip ' + (page === p ? 'chosen' : '')} onClick={() => set(p)}>
            {tr('set.' + p)}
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
              <Jump to="Import" label={tr('set.importBrowser')} />
              <button className="entry" disabled={checking} onClick={checkForUpdates}>
                {checking ? tr('set.checkingUpdates') : tr('set.checkUpdates')}
                <small>v{appVersion}</small>
              </button>
              {ui.system?.platform==='win32' && appVersion==='2.1.1' && <small>{tr('set.unsignedBuild')}</small>}
            </>
          )}
          <Checkbox name="restore" label={tr('set.restore')} />
          {state.startupPages?.length>0&&<details><summary>{tr('imp.startupPages')} · {state.startupPages.length}</summary>{state.startupPages.map(u=><div key={u} className="entry"><span title={u} className="cut">{u}</span><button className="chip" onClick={()=>{state.startupPages=state.startupPages.filter(v=>v!==u);update()}}>×</button></div>)}</details>}<h3>{tr('set.homepage')}</h3>
          <AddressSetting />
          <Checkbox name="followSystem" label={tr('set.followSystem')} />
          <Choice
            name="locale"
            label={tr('set.locale')}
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
          <Checkbox name="h12" label={tr('set.h12')} />
          {!ui.private && (
            <>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="chip"
                  onClick={async () => {
                    try {
                      const res = await api('backup', 'export');
                      if (res?.exported) toast(tr('set.backupSaved'));
                    } catch (e) {
                      toast(String(e).split('Error: ').pop() || 'Error');
                    }
                  }}
                >
                  {tr('set.backupExport')}
                </button>
                <button
                  className="chip"
                  onClick={async () => {
                    try {
                      const res = await api('backup', 'import');
                      if (res?.imported && res.state) {
                        Object.assign(state, res.state);
                        update();
                        toast(tr('set.backupLoaded'));
                      }
                    } catch (e) {
                      toast(String(e).split('Error: ').pop() || 'Error');
                    }
                  }}
                >
                  {tr('set.backupImport')}
                </button>
              </div>
              <CloudSync />
            </>
          )}
          <Jump to="Spaces" label={tr('sec.Spaces')} />
          <p>
            Cirra {appShortVersion} · {ui.private ? tr('nav.private') : current().name}
          </p>
        </>
      ) : page === 'Appearance' ? (
        <>
          <Jump to="Appearance" label={tr('set.themesBg')} />
          <Checkbox name="motion" label={tr('set.motion')} />
          <Checkbox name="intro" label={tr('set.intro')} />
          <button
            className="chip"
            onClick={() => {
              ui.panel = '';
              ui.splash = true;
              update(false);
            }}
          >
            {tr('set.replay')}
          </button>
          <Checkbox name="compact" label={tr('set.compact')} />
          <Checkbox name="verticalTabs" label={tr('set.verticalTabs')} />
          <Choice
            name="font"
            label={tr('set.font')}
            options={['Inter Variable', 'Segoe UI', 'Arial', 'Georgia']}
          />
          <Range name="opacity" min={50} max={190} label={tr('set.opacity')} />
          <label className="entry">
            {tr('set.accent')}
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
          <Choice name="engine" label={tr('set.engine')} options={[...Object.keys(engines), 'Custom']} />
          {state.engine === 'Custom' && (
            <>
              <small>{tr('set.customHint')}</small>
              <AddressSetting custom />
            </>
          )}
          <Checkbox name="background" label={tr('set.backgroundTabs')} />
          <Checkbox name="askDownload" label={tr('set.askDownload')} />
          <Checkbox name="keepHistory" label={tr('set.keepHistory')} />
          <Checkbox name="disableQuic" label={tr('set.disableQuic')} />
          <label className="entry">
            {tr('set.proxyMode')}
            <select
              value={state.proxyMode}
              onChange={(e) => {
                state.proxyMode = e.target.value as 'system' | 'direct' | 'custom';
                update();
                api('applyProxy', { proxyMode: state.proxyMode, proxyRules: state.proxyRules });
                toast(tr('set.proxySaved'));
              }}
            >
              <option value="system">{tr('set.proxySystem')}</option>
              <option value="direct">{tr('set.proxyDirect')}</option>
              <option value="custom">{tr('set.proxyCustom')}</option>
            </select>
          </label>
          {state.proxyMode === 'custom' && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                state.proxyRules = String(new FormData(e.currentTarget).get('proxyRules') || '').trim();
                update();
                api('applyProxy', { proxyMode: state.proxyMode, proxyRules: state.proxyRules });
                toast(tr('set.proxySaved'));
              }}
            >
              <input
                className="field"
                name="proxyRules"
                defaultValue={state.proxyRules}
                placeholder={tr('set.proxyPlaceholder')}
              />
              <button className="chip">{tr('set.save')}</button>
            </form>
          )}
          <Jump to="Library" label={tr('set.manageBookmarks')} />
          <Jump to="History" label={tr('sec.History')} />
          <Jump to="Downloads" label={tr('sec.Downloads')} />
        </>
      ) : page === 'Privacy' ? (
        <>
          <Private />
          <Checkbox name="shield" label={tr('set.shield')} />
          <Checkbox name="stripTracking" label={tr('set.stripTracking')} />
          <Checkbox name="suggestions" label={tr('set.suggestions')} />
          <Jump to="Vault" label={tr('set.passwordsPerms')} />
          <Checkbox name="cookies" label={tr('set.cookies')} />
          <Checkbox name="analytics" label={tr('set.analytics')} />
          <Checkbox name="remember" label={tr('set.remember')} />
        </>
      ) : (
        <>
          <Checkbox name="clock" label={tr('set.showClock')} />
          <Range name="size" label={tr('set.clockSize')} min={65} max={120} />
          <Checkbox name="tiles" label={tr('set.showTiles')} />
          <Range name="columns" min={3} max={6} label={tr('set.columns')} />
          <Checkbox name="preview" label={tr('set.preview')} />
          <Checkbox name="weather" label={tr('set.weatherWidget')} />
          <Jump to="Weather" label={tr('set.weatherSettings')} />
          <p>{tr('set.homeHint')}</p>
        </>
      )}
    </>
  );
}
