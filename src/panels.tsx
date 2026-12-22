import {SignIn,LoginShortcut} from './signin'
import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  ChevronRight,
  Trash2,
  Pencil,
  Copy,
  FolderOpen,
  Orbit,
  Briefcase,
  Cloud,
  Heart,
  Music,
  Star,
  Compass,
  RotateCw,
  FileDown,
  Search,
  Check,
  LockKeyhole,
  Globe,
  Ellipsis,
  Shield,
  LocateFixed,
  Puzzle,
  Pin,
  ExternalLink,
  SlidersHorizontal,
  Pause,
  Play,
} from 'lucide-react';
import {
  active,
  add,
  allThemes,
  api,
  blank,
  categories,
  close,
  current,
  domain,
  drag,
  go,
  id,
  menu,
  modal,
  panel,
  selectSpace,
  showTab,
  space,
  state,
  theme,
  thumb,
  toast,
  today,
  ui,
  update,
  web,
  type Link,
  type Section,
} from './store';
import { Btn, Icon, tabMenu } from './shell';
import { Preferences, Checkbox, Range } from './settings';
import { t as tr } from './i18n';
import { FocusPanel } from './focus';
import { toggleSidebarApp } from './store';
const confirm = (title: string, text: string, action: () => any, button = tr('common.delete')) =>
  modal('Confirm', { title, text, action, button });
function Filter() {
  return (
    <label className="field row">
      <Search size={17} />
      <input
        aria-label={tr('panel.filter')}
        value={ui.filter}
        placeholder={tr('panel.filter')}
        onChange={(e) => {
          ui.filter = e.target.value;
          update(false);
        }}
      />
    </label>
  );
}
function match(l: Link) {
  return (l.name + ' ' + l.url + ' ' + (l.group || '')).toLowerCase().includes(ui.filter.toLowerCase());
}
export function Jump({ to, label }: { to: Section; label?: string }) {
  return (
    <button className="entry" onClick={() => panel(to)}>
      {label ?? tr('sec.' + to)}
      <ChevronRight size={17} />
    </button>
  );
}
export function Private() {
  return (
    <button className="entry" onClick={() => api('private')}>
      {tr('panel.private')}
      <Shield size={17} />
    </button>
  );
}
function Spaces() {
  return (
    <>
      <button className="primary" onClick={() => modal('Space')}>
        <Plus size={16} />
        {tr('spaces.new')}
      </button>
      {state.spaces.map((s) => {
        const Icon = ({ Orbit, Compass, Briefcase, Cloud, Heart, Music, Star } as any)[s.icon] || Orbit;
        return (
          <div
            key={s.id}
            className={'row line ' + (s === current() ? 'selected' : '')}
            {...drag(state.spaces, s)}
          >
            <button className="row grow info" onClick={() => selectSpace(s)}>
              <div className="swatch" style={{ width: 68, backgroundImage: thumb(s.theme) }}>
                <Icon size={20} />
              </div>
              <div className="grow cut">
                {s.name}
                <small className="cut">
                  {s.tabs.length} {s.tabs.length === 1 ? tr('spaces.tabOne') : tr('spaces.tabMany')} · {allThemes()[s.theme]}
                </small>
              </div>
            </button>
            <Btn label={tr('spaces.edit')} onClick={() => modal('Space', s)}>
              <Pencil size={16} />
            </Btn>
            <Btn
              label={tr('spaces.duplicate')}
              onClick={() => {
                const copy = structuredClone(s);
                copy.id = id();
                copy.name += tr('spaces.copySuffix');
                copy.history = [];
                copy.permissions = {};
                copy.usage = {};
                for (const t of copy.tabs) {
                  if (t.id === copy.current) {
                    t.id = id();
                    copy.current = t.id;
                  } else t.id = id();
                }
                state.spaces.push(copy);
                update();
              }}
            >
              <Copy size={16} />
            </Btn>
            <Btn
              label={tr('spaces.delete')}
              disabled={state.spaces.length === 1}
              onClick={() =>
                confirm(
                  tr('spaces.confirmTitle', { name: s.name }),
                  tr('spaces.confirmText'),
                  () => {
                    state.spaces.splice(state.spaces.indexOf(s), 1);
                    if (state.active === s.id) selectSpace(state.spaces[0]);
                  },
                )
              }
            >
              <Trash2 size={16} />
            </Btn>
          </div>
        );
      })}
      <small>{tr('spaces.hint')}</small>
    </>
  );
}
function Appearance() {
  const s = current();
  return (
    <>
      <div className="gallery">
        {allThemes().map((n, i) => (
          <button
            className={s.theme === i ? 'chosen' : ''}
            key={i}
            onClick={() => {
              s.theme = i;
              s.accent = '';
              update();
            }}
          >
            <div
              style={{
                backgroundImage: thumb(i),
                boxShadow: state.customThemes[i - 6]
                  ? 'inset 0 0 0 100px ' + state.customThemes[i - 6].tint + '77'
                  : '',
              }}
            />
            <span>{n}</span>
            {s.theme === i && <Check size={16} />}
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="chip" onClick={() => modal('Theme')}>
          <Plus size={17} />
          {tr('app.customTheme')}
        </button>
        <button
          className="chip"
          onClick={async () => {
            try {
              const src = await api('wallpaper', s.id);
              if (src) {
                s.wallpaper = src;
                update();
              }
            } catch (e) {
              toast(String(e).split('Error: ').pop() || 'Error');
            }
          }}
        >
          {tr('app.customWall')}
        </button>
        {s.wallpaper && (
          <button
            className="chip"
            onClick={() => {
              s.wallpaper = '';
              update();
            }}
          >
            {tr('app.resetWall')}
          </button>
        )}
      </div>
      <Range obj={s} name="brightness" label={tr('app.brightness')} min={40} max={140} />
      <Checkbox obj={s} name="dark" label={tr('app.dark')} />
    </>
  );
}
function Weather() {
  const [cities, set] = useState<any[]>([]),
    [message, status] = useState(''),
    [locating, setLocating] = useState(false);
  async function detectLocation() {
    setLocating(true);
    status(tr('w.detecting'));
    try {
      const loc = await api('locate');
      state.city = { name: loc.name, lat: loc.lat, lon: loc.lon };
      state.weather = true;
      toast(tr('w.toast', { name: loc.name }));
      panel('');
      update();
    } catch {
      status(tr('w.detectFail'));
    } finally {
      setLocating(false);
    }
  }
  return (
    <>
      <button className="primary" type="button" disabled={locating} onClick={detectLocation}>
        <LocateFixed size={16} />
        {locating ? tr('w.detecting') : tr('w.detect')}
      </button>
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          status(tr('w.searching'));
          set([]);
          try {
            const results = await api('cities', new FormData(e.currentTarget).get('city'));
            set(results);
            status(results.length ? '' : tr('w.notFound'));
          } catch {
            status(tr('w.netFail'));
          }
        }}
      >
        <input
          aria-label="City"
          className="field"
          placeholder={tr('w.cityPlaceholder')}
          name="city"
          minLength={2}
          required
        />
        <button className="primary">{tr('w.find')}</button>
      </form>
      {message && <small>{message}</small>}
      {cities.map((c) => (
        <button
          key={c.id}
          className="entry"
          onClick={() => {
            state.city = { name: c.name + ', ' + c.country_code, lat: c.latitude, lon: c.longitude };
            state.weather = true;
            panel('');
            update();
          }}
        >
          {[c.name, c.admin1, c.country].filter(Boolean).join(', ')}
        </button>
      ))}
      {state.city && <p>{state.city.name}</p>}
      <Checkbox name="fahrenheit" label={tr('w.fahrenheit')} />
      <Checkbox name="weather" label={tr('w.showHome')} />
      <p>{tr('w.note')}</p>
      <button className="entry" onClick={() => add('https://open-meteo.com/')}>
        {tr('w.by')}
        <ChevronRight size={16} />
      </button>
    </>
  );
}
function Library() {
  const s = current(),
    [sort, set] = useState('Manual');
  let list = s.library.filter((l) => l.category === ui.category && match(l));
  if (sort === 'Name') list.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'Newest') list.sort((a, b) => (b.time || 0) - (a.time || 0));
  async function importLinks() {
    const data = await api('import');
    if (!data) return;
    try {
      const doc = new DOMParser().parseFromString(data, 'text/html');
      let count = 0;
      for (let a of doc.querySelectorAll<HTMLAnchorElement>('a[href]')) {
        const url = web(a.getAttribute('href') || '');
        if (!url) continue;
        let category = categories.find((c) => c === a.dataset.category) || 'Bookmarks';
        let group =
          a.dataset.folder ?? a.closest('dl')?.previousElementSibling?.textContent?.trim() ?? '';
        s.library.push({
          time: Date.now(),
          id: id(),
          name: a.textContent || domain(url),
          url,
          category,
          group,
        });
        count++;
      }
      update();
      toast(tr('lib.imported', { n: count }));
    } catch {
      toast(tr('lib.importErr'));
    }
  }
  return (
    <>
      <Filter />
      <div className="chips">
        {categories.map((c) => (
          <button
            className={'chip ' + (c === ui.category ? 'chosen' : '')}
            key={c}
            onClick={() => {
              ui.category = c;
              update(false);
            }}
          >
            {tr('cat.' + c)}
          </button>
        ))}
      </div>
      <div className="row">
        <button className="primary" onClick={() => modal('Bookmark', { category: ui.category })}>
          <Plus size={15} />
          {tr('lib.link')}
        </button>
        <select value={sort} onChange={(e) => set(e.target.value)}>
          {['Manual', 'Name', 'Newest'].map((o) => (
            <option key={o} value={o}>
              {tr('lib.sort' + o)}
            </option>
          ))}
        </select>
        <div className="grow" />
        <button className="chip" onClick={importLinks}>
          {tr('common.import')}
        </button>
        <button className="chip" onClick={() => api('export', s.library)}>
          {tr('common.export')}
        </button>
      </div>
      {!list.length && <p>{tr('lib.empty')}</p>}
      {[...new Set(list.map((l) => l.group || ''))].map((g) => (
        <div key={g}>
          {g && <h3>{g}</h3>}
          {list
            .filter((l) => (l.group || '') === g)
            .map((l) => (
              <div className="row line" key={l.id} {...drag(s.library, l, () => set('Manual'))}>
                <Visit l={l} />
                <Btn label={tr('common.edit')} onClick={() => modal('Bookmark', l)}>
                  <Pencil size={16} />
                </Btn>
                <Btn
                  label={tr('common.delete')}
                  onClick={() => {
                    s.library.splice(s.library.indexOf(l), 1);
                    update();
                  }}
                >
                  <X size={16} />
                </Btn>
              </div>
            ))}
        </div>
      ))}
      <small>{tr('lib.hint')}</small>
    </>
  );
}
function Visit({ l, meta }: { l: Link; meta?: string }) {
  return (
    <button className="info grow" onClick={() => go(l.url)}>
      <Icon l={l} />
      <div className="grow cut">
        {l.name}
        <small className="cut">
          {domain(l.url)} {meta}
        </small>
      </div>
    </button>
  );
}
function History() {
  const [date, set] = useState(''),
    s = current();
  const list = s.history.filter((l) => match(l) && (!date || today(new Date(l.time!)) === date));
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const now = day.getTime(),
    prev = day.setDate(day.getDate() - 1),
    week = day.setDate(day.getDate() - 5);
  return (
    <>
      <Filter />
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <input
          aria-label={tr('hist.date')}
          className="field"
          type="date"
          value={date}
          onChange={(e) => set(e.target.value)}
        />
        <button
          className="chip"
          onClick={() => {
            const cutoff = Date.now() - 3600000;
            s.history = s.history.filter((l) => (l.time || 0) < cutoff);
            update();
          }}
        >
          {tr('hist.clearHour')}
        </button>
        <button
          className="chip"
          onClick={() => {
            s.history = s.history.filter((l) => (l.time || 0) < now);
            update();
          }}
        >
          {tr('hist.clearToday')}
        </button>
        <button
          className="chip"
          onClick={() =>
            confirm(
              tr('hist.confirmTitle'),
              tr('hist.confirmText', { space: s.name }),
              () => (s.history = []),
              tr('common.clear'),
            )
          }
        >
          {tr('hist.clear')}
        </button>
      </div>
      {!list.length && <p>{tr('hist.empty')}</p>}
      {[tr('hist.today'), tr('hist.yesterday'), tr('hist.week'), tr('hist.older')].map((g, i) => {
        let visits = list.filter(
          ({ time: t }) => (t! >= now ? 0 : t! >= prev ? 1 : t! >= week ? 2 : 3) === i,
        );
        return visits.length ? (
          <div key={g}>
            <h3>{g}</h3>
            {visits.map((l) => (
              <div key={l.id} className="row line">
                <Visit l={l} meta={' · ' + new Date(l.time!).toLocaleString(state.locale)} />
                <Btn
                  label={tr('hist.forget')}
                  onClick={() => {
                    s.history.splice(s.history.indexOf(l), 1);
                    update();
                  }}
                >
                  <X size={15} />
                </Btn>
              </div>
            ))}
          </div>
        ) : null;
      })}
    </>
  );
}
function size(n: number) {
  return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' KB';
}
function Downloads() {
  return (
    <>
      {!ui.downloads.length && <p>{tr('downloads.empty')}</p>}
      {ui.downloads.map((d) => {
        const pending = d.status === 'progressing',
          complete = d.status === 'completed';
        const action = (a: string) => api('download', a, d.id).then((msg) => msg && toast(msg));
        return (
          <div className="row line" key={d.id}>
            <FileDown size={20} />
            <div className="grow">
              <div className="cut" title={d.name}>
                {d.name}
              </div>
              <small className="cut">
                {d.type} · {size(d.received)} {pending && d.total > 0 ? ' / ' + size(d.total) : ''} ·{' '}
                {d.paused ? tr('dl.paused') : tr('dl.' + d.status) !== 'dl.' + d.status ? tr('dl.' + d.status) : d.status}
              </small>
              {pending ? (
                <progress value={d.total ? d.received : undefined} max={d.total || 1} />
              ) : (
                <small>{new Date(d.time).toLocaleString(state.locale)}</small>
              )}
            </div>
            {pending && (
              <Btn
                label={d.paused ? tr('dl.resume') : tr('dl.pause')}
                onClick={() => action(d.paused ? 'resume' : 'pause')}
              >
                {d.paused ? <Play size={16} /> : <Pause size={16} />}
              </Btn>
            )}
            {complete ? (
              <>
                <Btn label={tr('dl.open')} onClick={() => action('open')}>
                  <FolderOpen size={17} />
                </Btn>
                <Btn label={tr('dl.show')} onClick={() => action('show')}>
                  <Search size={17} />
                </Btn>
              </>
            ) : (
              !pending && (
                <Btn label={tr('dl.retry')} onClick={() => action('retry')}>
                  <RotateCw size={17} />
                </Btn>
              )
            )}
            <Btn
              label={pending ? tr('dl.cancel') : tr('dl.remove')}
              onClick={() => action(pending ? 'cancel' : 'remove')}
            >
              <X size={16} />
            </Btn>
          </div>
        );
      })}
    </>
  );
}
function Vault() {
  const s = current(),
    [sites, set] = useState<string[]>([]),
    [origin, site] = useState('');
  useEffect(() => {
    api('sites', s.id).then(set);
  }, [s.id]);
  const url = active().url;
  const perms = ['media', 'notifications', 'geolocation', 'clipboard-read', 'fullscreen'];
  return (
    <>
      <Private />
      <Checkbox name="cookies" label={tr('vault.keepCookies')} />
      <button
        className="entry"
        onClick={() =>
          confirm(
            tr('vault.clearTitle'),
            tr('vault.clearText', { space: s.name }),
            async () => {
              await api('clear', s.id);
              set([]);
            },
            tr('common.clear'),
          )
        }
      >
        {tr('vault.clearBtn', { n: sites.length })}
        <Trash2 size={16} />
      </button>
      <details>
        <summary>{tr('vault.cookiesByDomain')}</summary>
        {sites.map((h) => (
          <small className="line cut" key={h}>
            {h}
          </small>
        ))}
      </details>
      <h3>{tr('vault.permsTitle')}</h3>
      <p>{tr('vault.permsHint')}</p>
      <select aria-label="Site" value={origin} onChange={(e) => site(e.target.value)}>
        <option value="">{tr('vault.selectSite')}</option>
        {Array.from(
          new Set(
            [
              url,
              ...s.history.map((l) => l.url),
              ...Object.keys(s.permissions).map((k) => k.split('|')[0]),
            ]
              .filter(Boolean)
              .map((u) => new URL(u).origin),
          ),
        ).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      {origin && !origin.startsWith('https://') && (
        <small>{tr('vault.httpsOnly')}</small>
      )}
      {origin.startsWith('https://') &&
        perms.map((p) => (
          <Checkbox
            key={p}
            obj={s.permissions}
            name={origin + '|' + p}
            label={tr('vault.perm.' + p)}
          />
        ))}
      <h3>{tr('vault.passwords')}</h3>
      {ui.private ? (
        <p>{tr('vault.privateNote')}</p>
      ) : (
        <>
          <Checkbox name="remember" label={tr('set.remember')} />
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button
              disabled={!state.remember}
              className="primary"
              onClick={() => modal('Password', { url })}
            >
              <Plus size={16} />
              {tr('vault.addPassword')}
            </button>
            <button className="chip" onClick={() => panel('Import')}>
              {tr('vault.importCsv')}
            </button>
          </div>
          <p>{tr('vault.encNote')}</p>
          {ui.vault.map((v) => (
            <div key={v.id} className="row line">
              <LockKeyhole size={17} />
              <div className="grow cut">
                {domain(v.url)}
                <small className="cut">{v.name} · ••••••••</small>
              </div>
              <Btn
                label={tr('vault.copyPass')}
                onClick={async () => {
                  await api('credential', 'copy', v.id);
                  toast(tr('vault.passCopied'));
                }}
              >
                <Copy size={17} />
              </Btn>
              <Btn
                label={tr('vault.deletePass')}
                onClick={() =>
                  confirm(tr('vault.deletePassTitle'), v.name + ' at ' + domain(v.url), async () => {
                    ui.vault = await api('credential', 'delete', v.id);
                  })
                }
              >
                <Trash2 size={16} />
              </Btn>
            </div>
          ))}
        </>
      )}
    </>
  );
}
import { Transfer } from './system';
function Extensions() {
  const [query, setQuery] = useState('');
  async function act(cmd: string, id?: string) {
    try {
      ui.extensions = await api('extension', cmd, current().id, id);
      update(false);
    } catch {
      toast(tr('ext.loadErr'));
    }
  }
  const all = ui.extensions.filter((e) => e.space === current().id);
  const enabledCount = all.filter((e) => e.enabled).length;
  const q = query.trim().toLowerCase();
  const items = q
    ? all.filter((e) => (e.name + ' ' + (e.description || '')).toLowerCase().includes(q))
    : all;
  return ui.private ? (
    <p>{tr('ext.privateOff')}</p>
  ) : (
    <>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="primary" onClick={() => act('install')}>
          <Plus size={15} />
          {tr('ext.loadUnpacked')}
        </button>
        <button className="chip" onClick={() => panel('Import')}>
          {tr('ext.importFromBrowser')}
        </button>
      </div>
      {all.length > 0 && (
        <>
          <label className="field row">
            <Search size={16} />
            <input
              aria-label={tr('ext.filter')}
              value={query}
              placeholder={tr('ext.filter')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <small>{tr('ext.count', { on: enabledCount, total: all.length, space: current().name })}</small>
        </>
      )}
      {!all.length && <small>{tr('ext.empty')}</small>}
      {all.length > 0 && !items.length && <small>{tr('ext.noMatch')}</small>}
      {items.map((e) => (
        <div className={'ext-card' + (e.enabled ? '' : ' ext-disabled')} key={e.id}>
          <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
            <div className="ext-icon">
              {e.icon ? (
                <img src={e.icon} width={28} height={28} alt="" draggable={false} />
              ) : (
                <Puzzle size={22} />
              )}
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <strong className="cut" title={e.name}>
                  {e.name}
                </strong>
                {e.version && <span className="ext-ver">v{e.version}</span>}
              </div>
              {e.description ? (
                <p className="ext-desc">{e.description}</p>
              ) : (
                <small className="ext-desc">{tr('ext.noDesc')}</small>
              )}
            </div>
            <button className="chip" onClick={() => act('toggle', e.id)}>
              {e.enabled ? tr('ext.disable') : tr('ext.enable')}
            </button>
          </div>
          <div className="row ext-actions">
            {e.enabled && e.popup && (
              <button className="chip" onClick={() => act('popup', e.id)}>
                <ExternalLink size={14} />
                {tr('ext.open')}
              </button>
            )}
            <button
              className={'chip' + (e.pinned ? ' chosen' : '')}
              aria-label={e.pinned ? tr('ext.pinned') : tr('ext.pin')}
              onClick={() => act('pin', e.id)}
            >
              <Pin size={14} />
              {e.pinned ? tr('ext.pinned') : tr('ext.pin')}
            </button>
            {e.enabled && e.options && (
              <button className="chip" onClick={() => act('options', e.id)}>
                <SlidersHorizontal size={14} />
                {tr('ext.settings')}
              </button>
            )}
            <div className="grow" />
            <Btn label={tr('ext.remove')} onClick={() => act('remove', e.id)}>
              <Trash2 size={15} />
            </Btn>
          </div>
          <details className="ext-details">
            <summary>{tr('ext.perms', { n: (e.permissions || []).length })}</summary>
            {(e.permissions || []).length ? (
              <div className="chips" style={{ marginTop: 6 }}>
                {e.permissions.map((perm: string) => (
                  <span className="ext-perm" key={perm}>
                    {perm}
                  </span>
                ))}
              </div>
            ) : (
              <small>{tr('ext.noneDeclared')}</small>
            )}
            {e.path && (
              <small className="cut" title={e.path} style={{ marginTop: 6, display: 'block' }}>
                {e.path}
              </small>
            )}
          </details>
        </div>
      ))}
      <small>{tr('ext.trustNote')}</small>
    </>
  );
}
function Insights() {
  const s = current(),
    days = Array.from({ length: 7 }, (_, i) => {
      let d = new Date();
      d.setDate(d.getDate() + i - 6);
      return { d, data: s.usage[today(d)] };
    });
  let visits = days.map((v) => Object.values(v.data?.domains || {}).reduce((a, b) => a + b, 0)),
    max = Math.max(1, ...visits),
    data = days[6].data;
  return (
    <>
      {ui.private ? (
        <p>{tr('ins.privateNote')}</p>
      ) : (
        <Checkbox label={tr('set.analytics')} name="analytics" />
      )}
      <h3>{tr('ins.todayIn', { space: s.name })}</h3>
      <div className="row numbers">
        {[visits[6], Math.floor((data?.seconds || 0) / 60), data?.tabs || 0, data?.downloads || 0].map(
          (n, i) => (
            <div key={i}>
              {n}
              <small>
                {[tr('ins.visits'), tr('ins.minutes'), tr('ins.newTabs'), tr('ins.downloads')][i]}
              </small>
            </div>
          ),
        )}
      </div>
      <h3>{tr('ins.weekChart')}</h3>
      <div className="row chart">
        {days.map(({ d }, i) => (
          <div key={i}>
            <small>{visits[i]}</small>
            <div style={{ height: 3 + (visits[i] / max) * 75 }} />
            <small>{d.toLocaleDateString(state.locale, { weekday: 'short' })}</small>
          </div>
        ))}
      </div>
      <h3>{tr('ins.mostVisited')}</h3>
      {Object.entries(data?.domains || {})
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([domain, n]) => (
          <div key={domain} className="row line">
            <span className="grow cut">{domain}</span>
            {n}
          </div>
        ))}
      <button
        className="chip"
        onClick={() => confirm(tr('ins.clearTitle'), s.name, () => (s.usage = {}))}
      >
        {tr('ins.clear')}
      </button>
    </>
  );
}
function Tabs() {
  return (
    <>
      <Filter />
      {current()
        .tabs.filter(match)
        .map((t) => (
          <div key={t.id} className="row line">
            <button className="info grow" onClick={() => showTab(t)}>
              <Icon l={t} />
              <div className="grow cut">
                {t.home ? tr('tab.new') : t.name}
                <small>
                  {[t.pin ? tr('tabs.pinned') : '', t.group, domain(t.url)].filter(Boolean).join(' · ')}
                </small>
              </div>
            </button>
            <Btn label={tr('tabs.options')} onClick={(e: any) => tabMenu(e, t)}>
              <Ellipsis size={15} />
            </Btn>
            <Btn label={tr('common.close')} onClick={() => close(t)}>
              <X size={15} />
            </Btn>
          </div>
        ))}
    </>
  );
}
function Menu() {
  return (
    <>
      <button className="entry" onClick={() => add()}>
        {tr('nav.newTab')}<small>Ctrl / ⌘ + T</small>
      </button>
      <Private /><LoginShortcut menu/>
      {active().url && !active().home && (
        <>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'screenshot', 'copy');
              panel('');
            }}
          >
            {tr('act.shotCopy')}
          </button>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'screenshot', 'save');
              panel('');
            }}
          >
            {tr('act.shotSave')}
          </button>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'reader');
              panel('');
            }}
          >
            {tr('act.reader')}
          </button>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'pip');
              panel('');
            }}
          >
            {tr('act.pip')}
          </button>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'save');
              panel('');
            }}
          >
            {tr('panel.saveOffline')}
            <FileDown size={17} />
          </button>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'pdf');
              panel('');
            }}
          >
            {tr('act.pdf')}
            <FileDown size={17} />
          </button>
          <button
            className="entry"
            onClick={() => {
              api('action', active().id, 'print');
              panel('');
            }}
          >
            {tr('panel.print')}
          </button>
        </>
      )}
      {(['Tabs', 'Tasks', 'Notes', 'Focus', 'Apps', 'Shortcuts', 'Library', 'History', 'Downloads', 'Appearance', 'Settings'] as Section[]).map((t) => (
        <Jump key={t} to={t} />
      ))}
    </>
  );
}
function Tasks() {
  const [data, setData] = useState<{ totalMb: number; tasks: any[] }>({ totalMb: 0, tasks: [] });
  const load = () => api('tasks').then((v) => v && setData(v)).catch(() => {});
  useEffect(() => {
    load();
    const id = window.setInterval(load, 2500);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <small className="grow">{tr('tasks.total', { mb: data.totalMb, n: data.tasks.length })}</small>
        <button className="chip" onClick={load}>
          <RotateCw size={14} />
          {tr('tasks.refresh')}
        </button>
        <button
          className="chip"
          onClick={async () => {
            const res = await api('purge');
            toast(tr('mem.purged', { n: res.slept, mb: res.memory }));
            load();
          }}
        >
          {tr('mem.purge')}
        </button>
      </div>
      {data.tasks.map((tk) => (
        <div key={tk.pid} className="row task-row">
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="cut" title={tk.title}>
              {tk.title}
            </div>
            <small className="cut">
              {tk.type} · PID {tk.pid} · CPU {tk.cpu}%
            </small>
          </div>
          <span className="ext-ver">{tk.memoryMb} MB</span>
          {tk.tabId && (
            <button
              className="chip"
              onClick={async () => {
                await api('sleepTab', tk.tabId);
                load();
              }}
            >
              {tr('tasks.sleep')}
            </button>
          )}
        </div>
      ))}
    </>
  );
}
function Notes() {
  return (
    <>
      <textarea
        className="notes-area"
        placeholder={tr('notes.placeholder')}
        value={state.notes}
        onChange={(e) => {
          state.notes = e.target.value;
          update();
        }}
      />
      <div className="row" style={{ gap: 8 }}>
        <small className="grow">
          {state.notes.length} {tr('notes.chars')}
        </small>
        <button
          className="chip"
          onClick={async () => {
            await api('copy', state.notes);
            toast(tr('tr.copied'));
          }}
        >
          <Copy size={14} />
          {tr('tr.copy')}
        </button>
        <button
          className="chip"
          onClick={() => {
            state.notes = '';
            update();
          }}
        >
          {tr('notes.clear')}
        </button>
      </div>
    </>
  );
}
function Shortcuts() {
  const rows = [
    ['Ctrl / ⌘ + T', tr('nav.newTab')],
    ['Ctrl / ⌘ + Shift + T', tr('pal.reopen')],
    ['Ctrl / ⌘ + W', tr('tab.close')],
    ['Ctrl / ⌘ + L', tr('nav.address')],
    ['Ctrl / ⌘ + K', tr('pal.title')],
    ['Ctrl / ⌘ + F', tr('find.placeholder')],
    ['Ctrl / ⌘ + M', tr('tab.mute')],
    ['Ctrl / ⌘ + Shift + Z', tr('zen.title')],
    ['Ctrl / ⌘ + +/-/0', tr('common.zoom')],
    ['Ctrl / ⌘ + 1..9', tr('sec.Tabs')],
    ['Shift + Esc', tr('sec.Tasks')],
    ['F12 / Ctrl+Shift+I', 'DevTools'],
    ['Ctrl / ⌘ + /', tr('sec.Shortcuts')],
  ];
  return (
    <>
      {rows.map(([k, desc]) => (
        <div key={k} className="row hotkey-row">
          <span className="grow">{desc}</span>
          <kbd className="ext-perm">{k}</kbd>
        </div>
      ))}
    </>
  );
}
function Apps() {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  return (
    <>
      <small>{tr('apps.hint')}</small>
      {ui.sidebarAppUrl && (
        <button className="chip" onClick={() => toggleSidebarApp(ui.sidebarAppUrl)}>
          {tr('apps.close')}
        </button>
      )}
      {state.sidebarApps.map((app) => (
        <div key={app.id} className="row line">
          <button
            className={'info grow' + (ui.sidebarAppUrl === app.url ? ' selected' : '')}
            onClick={() => toggleSidebarApp(app.url)}
          >
            <Globe size={17} />
            <div className="grow cut">
              {app.name}
              <small className="cut">{domain(app.url)}</small>
            </div>
          </button>
          <Btn
            label={tr('home.remove')}
            onClick={() => {
              state.sidebarApps = state.sidebarApps.filter((x) => x.id !== app.id);
              if (ui.sidebarAppUrl === app.url) ui.sidebarAppUrl = '';
              update();
            }}
          >
            <Trash2 size={15} />
          </Btn>
        </div>
      ))}
      <form
        className="stack"
        style={{ gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          const validUrl = web(url);
          if (!validUrl) return;
          state.sidebarApps.push({
            id: id(),
            name: name.trim() || domain(validUrl),
            url: validUrl,
          });
          setName('');
          setUrl('');
          update();
        }}
      >
        <input
          className="field"
          placeholder={tr('dlg.name')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="row" style={{ gap: 8 }}>
          <input
            className="field grow"
            placeholder={tr('apps.addPlaceholder')}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button className="primary">{tr('apps.add')}</button>
        </div>
      </form>
    </>
  );
}
function Brightness() {
  return <Range name="brightness" label={tr('app.brightness')} min={40} max={140} obj={current()} />;
}
export function Panels() {
  if (!ui.panel) return null;
  const Body = {
    Import: Transfer,SignIn,
    Spaces,
    Appearance,
    Weather,
    Library,
    History,
    Downloads,
    Vault,
    Extensions,
    Insights,
    Tabs,
    Tasks,
    Notes,
    Focus: FocusPanel,
    Shortcuts,
    Apps,
    Menu,
    Brightness,
    Settings: Preferences,
    Bookmark: Library,
  }[ui.panel];
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) panel('');
      }}
    >
      <section className={'panel ' + ui.panel}>
        <div className="row title">
          <h2 className="grow">
            {ui.panel === 'Menu' ? (
              <img src="assets/cirra.svg" width="102" alt="Cirra" />
            ) : (
              tr('sec.' + ui.panel)
            )}
          </h2>
          <Btn label={tr('panel.close')} onClick={() => panel('')}>
            <X size={19} />
          </Btn>
        </div>
        <div className="stack body">
          <Body />
        </div>
      </section>
    </div>
  );
}
