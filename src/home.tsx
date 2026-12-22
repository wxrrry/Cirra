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
  current,
  drag,
  engines,
  go,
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
export function Sky() {
  const s = current(),
    custom = theme(s),
    idx = custom?.base ?? s.theme;
  return (
    <>
      <div
        key={idx}
        className="sky"
        style={{
          backgroundImage: thumb(idx),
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
      ? 'Clear'
      : code === 1
        ? 'Mostly clear'
        : code === 2
          ? 'Partly cloudy'
          : code === 3
            ? 'Overcast'
            : code <= 48
              ? 'Fog'
              : code <= 57
                ? 'Drizzle'
                : code <= 67
                  ? 'Rain'
                  : code <= 77
                    ? 'Snow'
                    : code <= 82
                      ? 'Showers'
                      : code <= 86
                        ? 'Snow showers'
                        : 'Thunderstorms';
  const I =
    !c || !data
      ? CloudSun
      : code === 0
        ? Sun
        : code <= 2
          ? CloudSun
          : code <= 48
            ? Cloud
            : info.includes('Snow')
              ? CloudSnow
              : CloudRain;
  return (
    <button
      className="widget glass weather"
      title="Weather by Open-Meteo"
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
              ? 'Unavailable'
              : 'Updating…'
          : 'Weather'}
      </span>
      {c && data ? info : null}
      <small className="cut">{c ? c.name : 'Choose a city'}</small>
      <MapPin size={16} />
    </button>
  );
}
export function Home() {
  const s = current(),
    groups = [...new Set(s.links.map((l) => l.group || '').filter(Boolean))];
  const group = groups.includes(ui.group) ? ui.group : '';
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
            aria-label="Search the web"
            placeholder="Search the web..."
          />
          <select
            className="engine-pick"
            aria-label="Search engine"
            title="Search engine"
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
          <button className="icon" aria-label="Search">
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
                    {g || 'Main'}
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
                    title={l.url + ' · Right-click to edit'}
                    {...drag(s.links, l)}
                    onContextMenu={(e) =>
                      menu(e, [
                        ['Edit shortcut', () => modal('Shortcut', l)],
                        ['Remove', () => s.links.splice(s.links.indexOf(l), 1)],
                      ])
                    }
                    onClick={() => go(l.url)}
                  >
                    <Icon l={l} size={27} />
                    <span className="cut">{l.name}</span>
                  </button>
                ))}
              <button aria-label="Add" className="tile" onClick={() => modal('Shortcut', { group })}>
                <Plus size={27} />
                Add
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
            Atmospheric Mode
            <small>
              <i className="dot" />
              {allThemes()[s.theme]} v1.2
            </small>
          </div>
        </button>
      )}
      <div className="row glass widget quick">
        <Btn label="Background" onClick={() => panel('Appearance')}>
          <Image size={21} />
        </Btn>
        <Btn label="Brightness" onClick={() => panel('Brightness')}>
          <Sun size={21} />
        </Btn>
        <Btn
          label="Dark appearance"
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
