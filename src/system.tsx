import React, { useEffect, useState } from 'react';
import { api, ui, state, current, id, toast, web, update } from './store';
import { FolderOpen, ArrowUpRight } from 'lucide-react';
const message = (err: unknown) => String(err).split('Error: ').pop() || 'Operation failed';
export function Windows() {
  const isDefault = !!ui.system?.isDefaultBrowser;
  const platformName =
    ui.system?.platform === 'darwin'
      ? 'macOS'
      : ui.system?.platform === 'win32'
        ? 'Windows'
        : 'System';
  return (
    <button
      className="entry"
      onClick={async () => {
        try {
          const ok = await api('system', 'defaults');
          if (ui.system) ui.system.isDefaultBrowser = !!ok;
          ui.defaultBannerHidden = true;
          toast(
            ok
              ? 'Cirra is your default browser'
              : 'Confirm Cirra in ' + platformName + ' settings',
          );
          update(false);
        } catch (e) {
          toast(message(e));
        }
      }}
    >
      {isDefault
        ? 'Cirra is your default browser'
        : 'Set as default browser in ' + platformName}
      <ArrowUpRight size={17} />
    </button>
  );
}
export function Transfer() {
  const [sources, list] = useState<string[]>([]),
    [info, set] = useState<any>(),
    [busy, wait] = useState(false),
    [summary, status] = useState(''),
    [opts, choose] = useState({ bookmarks: true, settings: false, extensions: [] as string[] });
  useEffect(() => {
    api('system', 'discover')
      .then(list)
      .catch((e) => status(message(e)));
  }, []);
  async function inspect(i?: number) {
    wait(true);
    status('');
    try {
      let v = await api('system', 'inspect', i);
      if (v) {
        set(v);
        choose({ bookmarks: !!v.count, settings: false, extensions: [] });
      }
    } catch (e) {
      status(message(e));
    } finally {
      wait(false);
    }
  }
  async function run() {
    const s = current();
    wait(true);
    try {
      const result = await api('system', 'import', opts);
      const urls = new Set(s.library.map((l) => l.url));
      let n = 0;
      for (const item of result.links) {
        const url = web(item.url);
        if (url && !urls.has(url)) {
          s.library.push({ ...item, url, id: id(), category: 'Bookmarks', time: Date.now() });
          urls.add(url);
          n++;
        }
      }
      const settings = result.settings;
      if (settings.homepage && !web(settings.homepage)) delete settings.homepage;
      Object.assign(state, settings);
      ui.extensions = result.extensions;
      status(
        n +
          ' bookmarks added · ' +
          Object.keys(settings).length +
          ' preferences applied · ' +
          result.loaded.length +
          ' extensions loaded.' +
          (result.failed.length ? ' Skipped or unsupported: ' + result.failed.join(', ') : ''),
      );
      set(undefined);
      update();
    } catch (e) {
      status(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        Import into {current().name}. Preferences apply to all Spaces. Passwords, cookies, site sessions
        and extension data stay in the original browser.
      </p>
      {summary && <p className="report">{summary}</p>}
      {!info ? (
        <>
          {sources.map((s, i) => (
            <button key={i} className="entry" disabled={busy} onClick={() => inspect(i)}>
              {s}
              <ArrowUpRight size={15} />
            </button>
          ))}
          <button className="primary" disabled={busy} onClick={() => inspect()}>
            <FolderOpen size={16} />
            Choose profile folder
          </button>
          <small>
            Select a Chromium browser’s Default or Profile folder. For Firefox or Safari bookmarks,
            import an HTML export in Library.
          </small>
        </>
      ) : (
        <>
          <button className="chip" disabled={busy} onClick={() => set(null)}>
            Choose another profile
          </button>
          <label className="entry">
            Bookmarks and folders ({info.count})
            <input
              type="checkbox"
              disabled={!info.count}
              checked={opts.bookmarks}
              onChange={() => choose({ ...opts, bookmarks: !opts.bookmarks })}
            />
          </label>
          {!!Object.keys(info.settings).length && (
            <>
              <label className="entry">
                Replace these preferences
                <input
                  type="checkbox"
                  checked={opts.settings}
                  onChange={() => choose({ ...opts, settings: !opts.settings })}
                />
              </label>
              {Object.entries(info.settings).map(([k, v]) => (
                <small className="cut" key={k}>
                  {
                    (
                      {
                        locale: 'Language',
                        askDownload: 'Ask before downloading',
                        restore: 'Restore tabs',
                        engine: 'Search engine',
                        homepage: 'Homepage',
                      } as any
                    )[k]
                  }{' '}
                  · {String(v)}
                </small>
              ))}
            </>
          )}
          <h3>Extensions · {info.extensions.length}</h3>
          <p>
            Select trusted extensions. One confirmation covers the entire selected set. These are
            local copies without automatic updates. Some Chrome APIs are unavailable.
          </p>
          {info.extensions.map((e: any) => (
            <label className="entry" key={e.id}>
              <div className="grow cut">
                {e.name}
                <small className="cut">
                  v{e.version} · Manifest {e.manifest}
                </small>
              </div>
              <input
                type="checkbox"
                checked={opts.extensions.includes(e.id)}
                onChange={() =>
                  choose({
                    ...opts,
                    extensions: opts.extensions.includes(e.id)
                      ? opts.extensions.filter((x) => x !== e.id)
                      : opts.extensions.concat(e.id),
                  })
                }
              />
            </label>
          ))}
          <button
            className="primary"
            disabled={busy || !(opts.bookmarks || opts.settings || opts.extensions.length)}
            onClick={run}
          >
            {busy ? 'Importing…' : 'Import selected'}
          </button>
        </>
      )}
    </>
  );
}
export function Memory() {
  const [stats, set] = useState<any>({});
  useEffect(() => {
    let mounted = true;
    const measure = () => api('memory').then((v) => mounted && set(v));
    measure();
    const t = setInterval(measure, 3000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, []);
  return (
    <>
      <div className="row numbers">
        <div>
          {stats.memory ?? '…'}
          <small>MiB · Electron private</small>
        </div>
        <div>
          {stats.live ?? '…'}
          <small>Live web tabs</small>
        </div>
      </div>
      <label className="entry">
        Memory saver
        <select
          value={state.memoryMode}
          onChange={(e) => {
            state.memoryMode = e.target.value;
            update();
          }}
        >
          {['Off', 'Balanced', 'Maximum'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <p>
        {state.memoryMode === 'Balanced'
          ? 'Keeps up to three eligible pages in memory and sleeps inactive tabs after 10 minutes.'
          : state.memoryMode === 'Maximum'
            ? 'Keeps up to two eligible pages in memory and sleeps inactive tabs after a minute.'
            : 'Automatic sleep is off.'}
      </p>
      <p>
        Sleeping tabs reload from their URL. Unsaved page state, scroll position and navigation history
        may be lost. Pin important tabs to keep them awake.
      </p>
      <button
        className="primary"
        onClick={async () => {
          let n = await api('sleep');
          set(await api('memory'));
          toast(n + ' tabs put to sleep');
        }}
      >
        Sleep inactive tabs
      </button>
    </>
  );
}
