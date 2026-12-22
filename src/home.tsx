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
export function Sky() {
  let s = current(),
    custom = theme(s);
  return (
    <>
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="sky"
          style={{
            backgroundImage: thumb(i),
            opacity: (custom?.base ?? s.theme) === i ? 1 : 0,
            filter: 'brightness(' + (s.brightness / 100) * (s.dark ? 0.54 : 1) + ')',
          }}
        />
      ))}
      <div className="wash" style={{ backgroundColor: custom?.tint ? custom.tint + '77' : '' }} />
    </>
  );
}
function Clock() {
  const [time, set] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => set(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div style={{ fontSize: state.size + '%' }}>
      <div className="time" style={{ zoom: state.size / 100 }}>
        {String(state.h12 ? time.getHours() % 12 || 12 : time.getHours()).padStart(2, '0')}:
        {String(time.getMinutes()).padStart(2, '0')}
        {state.h12 && <sup>{time.getHours() < 12 ? 'AM' : 'PM'}</sup>}
      </div>
      <div className="date">
        {time.toLocaleDateString(state.locale, { weekday: 'long', month: 'long', day: 'numeric' })}
      </div>
    </div>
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
        <I size={28} color="#ffda87" />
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
      {state.weather && <Weather key={state.city?.name} />}
      <div className="center" style={!state.clock ? { top: '21vh', maxHeight: '52vh' } : {}}>
        {state.clock && <Clock />}
        <form
          className="row glass search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get('search')).trim();
            if (q) go(resolve(q));
          }}
        >
          <Search size={22} />
          <input
            autoComplete="off"
            name="search"
            aria-label="Search the web"
            placeholder="Search the web..."
          />
          <button className="icon" aria-label="Search">
            <ArrowRight size={20} />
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
              <button className="tile" onClick={() => modal('Shortcut', { group })}>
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
              {allThemes()[s.theme]} v1.0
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
