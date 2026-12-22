import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Plus,
  Sun,
  Moon,
  CloudSun,
  CloudRain,
  CloudSnow,
  Cloud,
  MapPin,
  Image,
  Search,
} from 'lucide-react';
import {
  api,
  appShortVersion,
  current,
  drag,
  engines,
  go,
  hydrateFavicons,
  menu,
  modal,
  panel,
  resolve,
  state,
  ui,
  update,
  theme,
  thumb,
  allThemes,
} from './store';
import { Btn, Icon } from './shell';
import { Dial, Constellation } from './ascii';
import { t as tr } from './i18n';
export function Sky() {
  const s = current(),
    custom = theme(s),
    idx = custom?.base ?? s.theme,
    bgImg = s.wallpaper ? `url("${s.wallpaper}")` : thumb(idx);
  return (
    <>
      <div
        key={s.wallpaper || idx}
        className="sky"
        style={{
          backgroundImage: bgImg,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'brightness(' + (s.brightness / 100) * (s.dark ? 0.48 : 1) + ')',
        }}
      />
      <div className="wash" style={{ backgroundColor: custom?.tint ? custom.tint + '77' : '' }} />
    </>
  );
}
function Weather() {
  let [data, set] = useState<any>(),
    c = state.city;
  useEffect(() => {
    let mounted = true;
    function load() {
      if (c)
        api('weather', c.lat, c.lon)
          .then((v) => mounted && set(v))
          .catch(() => mounted && set(null));
    }
    load();
    let id = setInterval(load, 900000);
    window.addEventListener('refresh', load);
    return () => {
      mounted = false;
      clearInterval(id);
      window.removeEventListener('refresh', load);
    };
  }, [c]);
  const code = data?.weather_code,
    value = data?.temperature_2m;
  const info =
    code === 0
      ? tr('w.clear')
      : code === 1
        ? tr('w.mostlyClear')
        : code === 2
          ? tr('w.partlyCloudy')
          : code === 3
            ? tr('w.overcast')
            : code <= 48
              ? tr('w.fog')
              : code <= 57
                ? tr('w.drizzle')
                : code <= 67
                  ? tr('w.rain')
                  : code <= 77
                    ? tr('w.snow')
                    : code <= 82
                      ? tr('w.showers')
                      : code <= 86
                        ? tr('w.snowShowers')
                        : tr('w.thunder');
  const I =
    !c || !data
      ? CloudSun
      : code === 0
        ? Sun
        : code <= 2
          ? CloudSun
          : code <= 48
            ? Cloud
            : code <= 77 || (code >= 85 && code <= 86)
              ? CloudSnow
              : CloudRain;
  return (
    <button
      className="widget glass weather"
      title={tr('w.by')}
      onClick={() => panel('Weather')}
    >
      <span className="row">
        {!c ? (
          <pre className="sunart">{'  \\ | /  \n--( )--\n  / | \\  '}</pre>
        ) : (
          <I size={28} color="#ffda87" />
        )}
        {c
          ? data
            ? Math.round(state.fahrenheit ? value * 1.8 + 32 : value) +
              '°' +
              (state.fahrenheit ? 'F' : 'C')
            : data === null
              ? tr('home.unavailable')
              : tr('home.updating')
          : tr('home.weather')}
      </span>
      {c && data ? info : null}
      <small className="cut">{c ? c.name : tr('home.chooseCity')}</small>
      <MapPin size={16} />
    </button>
  );
}
export function Home() {
  const s = current(),
    groups = [...new Set(s.links.map((l) => l.group || '').filter(Boolean))];
  const group = groups.includes(ui.group) ? ui.group : '';
  useEffect(() => {
    void hydrateFavicons(s.links);
    void hydrateFavicons(s.tabs);
  }, [s.id, s.links.length, s.tabs.length]);
  return (
    <main>
      <Constellation />
      {state.weather && <Weather key={state.city?.name} />}
      <div className="center" style={!state.clock ? { top: '21vh', maxHeight: '52vh' } : {}}>
        {state.clock && <Dial />}
        <form
          className="row glass search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get('search')).trim();
            if (q) go(resolve(q));
          }}
        >
          <span className="prompt" aria-hidden="true">
            &gt;_
          </span>
          <input
            autoComplete="off"
            name="search"
            aria-label={tr('home.search')}
            placeholder={tr('home.searchPlaceholder')}
          />
          <select
            className="engine-pick"
            aria-label={tr('home.engine')}
            title={tr('home.engine')}
            value={state.engine}
            onChange={(e) => {
              state.engine = e.target.value;
              update();
            }}
          >
            {Object.keys(engines).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {state.engine === 'Custom' && <option value="Custom">Custom</option>}
          </select>
          <button className="icon" aria-label={tr('home.searchBtn')}>
            <span className="ascii-arrow" aria-hidden="true">
              ↵
            </span>
          </button>
        </form>
        {state.tiles && (
          <>
            {!!groups.length && (
              <div className="row groups">
                {['', ...groups].map((g) => (
                  <button
                    className={'chip ' + (g === group ? 'chosen' : '')}
                    key={g}
                    onClick={() => {
                      ui.group = g;
                      update(false);
                    }}
                  >
                    {g || tr('home.main')}
                  </button>
                ))}
              </div>
            )}
            <div className="tiles" style={{ '--cols': state.columns } as any}>
              {s.links
                .filter((l) => (l.group || '') === group)
                .map((l) => (
                  <button
                    className="tile"
                    aria-label={l.name}
                    key={l.id}
                    title={l.url}
                    {...drag(s.links, l)}
                    onContextMenu={(e) =>
                      menu(e, [
                        [tr('home.editShortcut'), () => modal('Shortcut', l)],
                        [tr('home.remove'), () => s.links.splice(s.links.indexOf(l), 1)],
                      ])
                    }
                    onClick={() => go(l.url)}
                  >
                    <Icon l={l} size={27} />
                    <span className="cut">{l.name}</span>
                  </button>
                ))}
              <button aria-label={tr('home.add')} className="tile" onClick={() => modal('Shortcut', { group })}>
                <Plus size={27} />
                {tr('home.add')}
              </button>
            </div>
          </>
        )}
      </div>
      {state.preview && (
        <button className="glass widget preview" onClick={() => panel('Appearance')}>
          <div
            style={{
              backgroundImage: thumb(s.theme),
              backgroundSize: '150% auto',
              backgroundPosition: 'left bottom',
            }}
          />
          <div>
            {tr('home.atmospheric')}
            <small>
              <i className="dot" />
              {allThemes()[s.theme]} v{appShortVersion}
            </small>
          </div>
        </button>
      )}
      <div className="row glass widget quick">
        <Btn label={tr('home.bg')} onClick={() => panel('Appearance')}>
          <Image size={21} />
        </Btn>
        <Btn label={tr('home.brightness')} onClick={() => panel('Brightness')}>
          <Sun size={21} />
        </Btn>
        <Btn
          label={tr('home.dark')}
          onClick={() => {
            s.dark = !s.dark;
            update();
          }}
        >
          <Moon size={21} fill={s.dark ? 'currentColor' : 'none'} />
        </Btn>
      </div>
    </main>
  );
}
