import React, { useEffect, useState } from 'react';
import { api, ui, state, current, hydrateFavicons, id, toast, web, update } from './store';
import { FolderOpen, ArrowUpRight, KeyRound, Copy } from 'lucide-react';
import { t as tr } from './i18n';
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
          toast(ok ? tr('prompt.defaultDone') : tr('prompt.defaultConfirm'));
          update(false);
        } catch (e) {
          toast(message(e));
        }
      }}
    >
      {isDefault ? tr('set.isDefault') : tr('set.makeDefault', { os: platformName })}
      <ArrowUpRight size={17} />
    </button>
  );
}
export function Transfer() {
  const [sources, list] = useState<string[]>([]),
    [info, set] = useState<any>(),
    [busy, wait] = useState(false),
    [dropping, setDropping] = useState(false),
    [summary, status] = useState(''),
    [opts, choose] = useState({
      bookmarks: true,
      history: true,
      tabs: true,
      topSites: true,
      settings: false,
      extensions: [] as string[],
    });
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
        choose({
          bookmarks: !!v.count,
          history: !!v.historyCount,
          tabs: !!v.tabsCount,
          topSites: !!v.topSitesCount,
          settings: false,
          extensions: [],
        });
      }
    } catch (e) {
      status(message(e));
    } finally {
      wait(false);
    }
  }
  async function importCsv(rawText?: string) {
    wait(true);
    status('');
    try {
      const res =
        typeof rawText === 'string'
          ? await api('credential', 'importCsv', rawText)
          : await api('credential', 'importCsv');
      if (!res) return;
      ui.vault = res.vault;
      state.hasImported = true;
      state.importPromptDismissed = true;
      status(
        res.imported || res.skipped
          ? tr('imp.csvDone', { n: res.imported, skip: res.skipped })
          : tr('imp.csvEmpty'),
      );
      update();
    } catch (e) {
      status(tr('imp.csvErr') + ' ' + message(e));
    } finally {
      wait(false);
    }
  }
  async function handleCsvDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDropping(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importCsv(text);
    } catch (err) {
      status(tr('imp.csvErr') + ' ' + message(err));
    }
  }
  async function copyChromeUrl() {
    try {
      await api('copy', 'chrome://password-manager/settings');
      toast(tr('imp.copiedChromeUrl'));
    } catch {
      toast('chrome://password-manager/settings');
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
      const tabUrls = new Set(s.tabs.map((t) => t.url).filter(Boolean));
      let tn = 0;
      for (const item of result.tabs || []) {
        const url = web(item.url);
        if (url && !tabUrls.has(url)) {
          s.tabs.push({ id: id(), name: item.name, url });
          tabUrls.add(url);
          tn++;
        }
      }
      const linkUrls = new Set(s.links.map((l) => l.url));
      let tsn = 0;
      for (const item of result.topSites || []) {
        const url = web(item.url);
        if (url && !linkUrls.has(url)) {
          s.links.push({ id: id(), name: item.name, url });
          linkUrls.add(url);
          tsn++;
        }
      }
      const histUrls = new Set(s.history.map((h) => h.url));
      let hn = 0;
      for (const item of result.history || []) {
        const url = web(item.url);
        if (url && !histUrls.has(url)) {
          s.history.push({ id: id(), name: item.name, url, time: item.time });
          histUrls.add(url);
          hn++;
        }
      }
      if (hn) {
        s.history.sort((a, b) => (b.time || 0) - (a.time || 0));
        s.history.length = Math.min(3000, s.history.length);
      }
      const settings = result.settings;
      if (settings.homepage && !web(settings.homepage)) delete settings.homepage;
      Object.assign(state, settings);
      state.hasImported = true;
      state.importPromptDismissed = true;
      ui.extensions = result.extensions;
      status(
        tr('imp.summary', {
          b: n,
          t: tn,
          ts: tsn,
          h: hn,
          s: Object.keys(settings).length,
          e: result.loaded.length,
        }) + (result.failed.length ? tr('imp.skipped', { list: result.failed.join(', ') }) : ''),
      );
      set(undefined);
      update();
      void hydrateFavicons(s.links);
      void hydrateFavicons(s.tabs);
    } catch (e) {
      status(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>{tr('imp.intro', { space: current().name })}</p>
      {summary && <p className="report">{summary}</p>}
      <div className="ext-card" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <KeyRound size={17} />
          <strong>{tr('imp.csvTitle')}</strong>
        </div>
        <small>{tr('imp.csvDesc')}</small>
        <div
          className={'dropzone' + (dropping ? ' dropping' : '')}
          onDragEnter={(e) => {
            e.preventDefault();
            setDropping(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dropping) setDropping(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDropping(false);
          }}
          onDrop={handleCsvDrop}
          onClick={() => importCsv()}
        >
          <small>{dropping ? tr('imp.csvDropActive') : tr('imp.csvDrop')}</small>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="chip" disabled={busy} onClick={() => importCsv()}>
            {tr('imp.csvBtn')}
          </button>
          <button className="chip" type="button" onClick={copyChromeUrl}>
            <Copy size={13} />
            {tr('imp.copyChromeUrl')}
          </button>
        </div>
      </div>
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
            {tr('imp.chooseFolder')}
          </button>
          <small>{tr('imp.folderHint')}</small>
        </>
      ) : (
        <>
          <button className="chip" disabled={busy} onClick={() => set(null)}>
            {tr('imp.chooseOther')}
          </button>
          <label className="entry">
            {tr('imp.bookmarks', { n: info.count })}
            <input
              type="checkbox"
              disabled={!info.count}
              checked={opts.bookmarks}
              onChange={() => choose({ ...opts, bookmarks: !opts.bookmarks })}
            />
          </label>
          <label className="entry">
            {tr('imp.tabs', { n: info.tabsCount || 0 })}
            <input
              type="checkbox"
              disabled={!info.tabsCount}
              checked={opts.tabs}
              onChange={() => choose({ ...opts, tabs: !opts.tabs })}
            />
          </label>
          <label className="entry">
            {tr('imp.topSites', { n: info.topSitesCount || 0 })}
            <input
              type="checkbox"
              disabled={!info.topSitesCount}
              checked={opts.topSites}
              onChange={() => choose({ ...opts, topSites: !opts.topSites })}
            />
          </label>
          <label className="entry">
            {tr('imp.history', { n: info.historyCount || 0 })}
            <input
              type="checkbox"
              disabled={!info.historyCount}
              checked={opts.history}
              onChange={() => choose({ ...opts, history: !opts.history })}
            />
          </label>
          {!!Object.keys(info.settings).length && (
            <>
              <label className="entry">
                {tr('imp.replaceSettings')}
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
          <h3>{tr('imp.extHeader', { n: info.extensions.length })}</h3>
          <p>{tr('imp.extHint')}</p>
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
            disabled={
              busy ||
              !(
                opts.bookmarks ||
                opts.tabs ||
                opts.topSites ||
                opts.history ||
                opts.settings ||
                opts.extensions.length
              )
            }
            onClick={run}
          >
            {busy ? tr('imp.running') : tr('imp.run')}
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
          {['Off', 'Balanced', 'Maximum', 'Ultra'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <p>
        {state.memoryMode === 'Ultra'
          ? tr('mem.ultraHint')
          : state.memoryMode === 'Balanced'
            ? 'Keeps up to three eligible pages in memory and sleeps inactive tabs after 10 minutes.'
            : state.memoryMode === 'Maximum'
              ? 'Keeps up to two eligible pages in memory and sleeps inactive tabs after a minute.'
              : 'Automatic sleep is off.'}
      </p>
      <p>
        Sleeping tabs reload from their URL. Unsaved page state, scroll position and navigation history
        may be lost. Pin important tabs to keep them awake.
      </p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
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
        <button
          className="chip"
          onClick={async () => {
            const res = await api('purge');
            set(await api('memory'));
            toast(tr('mem.purged', { n: res.slept, mb: res.memory }));
          }}
        >
          {tr('mem.purge')}
        </button>
      </div>
    </>
  );
}
