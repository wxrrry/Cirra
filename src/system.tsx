import React, { useEffect, useState } from 'react';
import { api, ui, state, toast, update } from './store';
import { ArrowUpRight } from 'lucide-react';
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
export {Transfer} from './transfer'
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
          <small>{tr('mem.unit')}</small>
        </div>
        <div>
          {stats.live ?? '…'}
          <small>{tr('mem.live')}</small>
        </div>
      </div>
      <label className="entry">
        {tr('mem.saver')}
        <select
          value={state.memoryMode}
          onChange={(e) => {
            state.memoryMode = e.target.value;
            update();
          }}
        >
          {['Off', 'Balanced', 'Maximum', 'Ultra'].map((k) => (
            <option key={k} value={k}>
              {tr('mem.mode.' + k)}
            </option>
          ))}
        </select>
      </label>
      <p>
        {state.memoryMode === 'Ultra'
          ? tr('mem.ultraHint')
          : state.memoryMode === 'Balanced'
            ? tr('mem.hintBalanced')
            : state.memoryMode === 'Maximum'
              ? tr('mem.hintMaximum')
              : tr('mem.hintOff')}
      </p>
      <p>{tr('mem.sleepWarn')}</p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          className="primary"
          onClick={async () => {
            let n = await api('sleep');
            set(await api('memory'));
            toast(tr('mem.sleptToast', { n }));
          }}
        >
          {tr('mem.sleepBtn')}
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
