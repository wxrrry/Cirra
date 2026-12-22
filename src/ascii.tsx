import React, { useEffect, useRef, useState } from 'react';
import { appShortVersion, state, ui, update } from './store';
import { orbit } from './orbit';
const pad = (n: number) => String(n).padStart(2, '0');
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const random = (n: number) => {
  const a = Math.sin(n * 5.7348 + 2.6) * 10007;
  return a - Math.floor(a);
};
const paths = [
  'M38 9 C16 9 10 24 10 51 S16 93 38 93 S66 78 66 51 S60 9 38 9Z',
  'M17 28 L40 10 H45 V93 M19 93 H67',
  'M10 30 Q14 9 38 9 C64 9 73 33 55 51 L11 90 V93 H68',
  'M11 26 C17 3 62 3 62 29 Q62 48 36 49 H30 M36 49 C75 47 77 94 37 94 Q15 94 9 76',
  'M55 95 V10 H49 L8 67 V70 H70',
  'M64 10 H18 L13 48 C48 28 72 49 64 74 C57 99 19 101 9 77',
  'M61 21 C45 -3 10 8 10 53 Q10 94 39 94 C77 94 76 41 39 41 Q19 41 10 61',
  'M8 10 H67 V14 L27 94',
  'M38 49 C4 49 5 9 38 9 S72 49 38 49 C0 49 0 94 38 94 S76 49 38 49Z',
  'M13 81 C26 106 66 96 66 48 Q66 8 37 8 C-1 8 0 61 37 61 Q57 61 66 41',
];
function drawTime(canvas: HTMLCanvasElement, digits: string) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(3, 3);
  const mask = document.createElement('canvas');
  mask.width = 320;
  mask.height = 424;
  const m = mask.getContext('2d', { willReadFrequently: true })!;
  m.scale(4, 4);
  m.lineWidth = 13;
  m.lineJoin = 'round';
  m.lineCap = 'butt';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const offset = [2, 87, 201, 286][i];
    m.clearRect(0, 0, 80, 106);
    const path = new Path2D(paths[+digits[i]]);
    m.stroke(path);
    const data = m.getImageData(0, 0, 320, 424).data;
    ctx.fillStyle = '#fffae8';
    ctx.globalAlpha = 0.16;
    ctx.save();
    ctx.translate(offset, 0);
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#fffae8';
    ctx.lineJoin = 'round';
    ctx.stroke(path);
    ctx.restore();
    for (let x = 2; x < 79; x += 3.5)
      for (let y = 2; y < 105; y += 4.5) {
        let k = 0;
        for (let u = -5; u <= 5; u += 2)
          for (let v = -6; v <= 6; v += 3) k += data[((y * 4 + v) * 320 + x * 4 + u) * 4 + 3];
        const w = k / 7650;
        if (w < 0.04) continue;
        const noise = random(x * 524 + y + 37 * i),
          a = clamp(w * 1.1);
        ctx.font = 'bold 6.1px Consolas, monospace';
        ctx.globalAlpha = 0.52 + 0.48 * a;
        ctx.fillStyle = noise < 0.11 ? '#ffebbb' : '#fffdf2';
        ctx.fillText(
          a < 0.3
            ? '.'
            : a < 0.58
              ? '+'
              : a < 0.87
                ? '*'
                : noise < 0.71
                  ? '#'
                  : noise < 0.86
                    ? '@'
                    : '%',
          offset + x,
          y + 0.7,
        );
      }
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 6.1px Consolas, monospace';
  ctx.fillStyle = '#ffe3ac';
  for (const y of [36, 68])
    for (let n = 0; n < 3; n++) ctx.fillText(n === 1 ? '####' : '+##+', 182, y + n * 4.5);
  ctx.restore();
  mask.width = 0;
  mask.height = 0;
}
export function Dial() {
  const [now, set] = useState(new Date()),
    ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let t: number | undefined;
    const start = () => {
      if (!t) t = window.setInterval(() => set(new Date()), 1000);
    };
    const stop = () => {
      if (t) {
        clearInterval(t);
        t = undefined;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        set(new Date());
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  const h = pad(state.h12 ? now.getHours() % 12 || 12 : now.getHours()),
    min = pad(now.getMinutes()),
    sec = now.getSeconds(),
    phase = state.h12 ? (now.getHours() < 12 ? 'AM' : 'PM') : '';
  const minutes = -now.getTimezoneOffset(),
    zone =
      'UTC' +
      (minutes >= 0 ? '+' : '−') +
      pad(Math.trunc(Math.abs(minutes) / 60)) +
      (minutes % 60 ? ':' + pad(Math.abs(minutes) % 60) : '');
  useEffect(() => {
    drawTime(ref.current!, h + min);
  }, [h, min]);
  return (
    <div className="dial">
      <div className="ruler">
        <span>{phase || zone}</span>
        <div className="ticks">
          <b style={{ left: (sec / 59) * 100 + '%' }} />
        </div>
        <span>
          {pad(sec)} <em>SEC</em>
        </span>
      </div>
      <canvas
        aria-label={h + ':' + min + ' ' + phase}
        role="img"
        width={1092}
        height={318}
        ref={ref}
        style={{ width: 'min(85%, ' + state.size * 3.64 + 'px, ' + state.size * 0.44 + 'vh)' }}
      />
      <div className="date">
        {now.toLocaleDateString(state.locale, { weekday: 'long', month: 'long', day: 'numeric' })}
      </div>
    </div>
  );
}
export function Startup() {
  const show = ui.splash;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!show || !ref.current) return;
    const c = ref.current,
      ctx = c.getContext('2d', { willReadFrequently: true })!;
    const points = orbit.flatMap((line, j) =>
      [...line].flatMap((glyph, i) => {
        if (glyph === ' ') return [];
        const x = (i - 37) * 6,
          y = (j - 27) * 8.35,
          angle = Math.atan2(y, x),
          r = Math.hypot(x, y),
          seed = random(i + j * 75);
        return [
          {
            glyph: glyph === '@' ? '#' : glyph,
            x,
            y,
            r,
            angle,
            seed,
            delay: 0.1 + 0.24 * seed + 0.13 * Math.cos(angle * 2 - r * 0.013),
          },
        ];
      }),
    );
    let start = 0,
      raf = 0,
      prev = 0;
    const skip = () => {
      ui.splash = false;
      update(false);
    };
    const still = !state.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    function frame(t: number) {
      if (!start) start = t;
      const life = (t - start) / (still ? 1350 : 2450);
      if (life >= 1) {
        skip();
        return;
      }
      raf = requestAnimationFrame(frame);
      if (t - prev < 29) return;
      prev = t;
      ctx.setTransform(1.5, 0, 0, 1.5, 420, 420);
      ctx.clearRect(-280, -280, 560, 560);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = 'bold 10px Consolas, monospace';
      for (const p of points) {
        const f = still ? 1 : clamp((life - p.delay * 0.61) * 2.65),
          tail = (1 - f) ** 3;
        if (f === 0) continue;
        const light = still ? 0 : Math.exp(-((p.x + p.y * 0.23 + 340 - life * 950) ** 2) / 2200);
        const r = p.r + tail * (55 + p.seed * 75),
          a = p.angle + tail * (p.seed > 0.5 ? 1.6 : -1.6);
        ctx.globalAlpha = clamp(f * 2) * (0.8 + 0.2 * p.seed);
        ctx.fillStyle = light > 0.25 ? '#ffe3a2' : tail > 0.01 ? '#80bcff' : '#f6f7ed';
        ctx.fillText(
          f < 0.78 ? '01.:*+'[Math.floor((p.seed * 6 + life * 31) % 6)] : p.glyph,
          Math.cos(a) * r,
          Math.sin(a) * r,
        );
      }
      if (!still && life > 0.84) c.parentElement!.style.opacity = String(clamp((1 - life) / 0.16));
    }
    raf = requestAnimationFrame(frame);
    addEventListener('pointerdown', skip, true);
    addEventListener('keydown', skip, true);
    return () => {
      cancelAnimationFrame(raf);
      c.width = 1;
      c.height = 1;
      removeEventListener('pointerdown', skip, true);
      removeEventListener('keydown', skip, true);
    };
  }, [show]);
  return show ? (
    <div className="startup">
      <div>+ &nbsp; &nbsp; {appShortVersion.split('').join(' ')} &nbsp; &nbsp; +</div>
      <canvas width={840} height={840} ref={ref} />
      <img className="bootbrand" alt="cirra" src="assets/cirra.svg" />
    </div>
  ) : null;
}
export function Constellation() {
  return (
    <svg className="orbit-lines" viewBox="0 0 1440 800" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth=".95" strokeDasharray="1 6" opacity=".52">
        <path d="M-50 422 Q318 -132 936 67 T1510 551" />
        <path d="M132 826 Q110 481 615 322 T1435 117" />
        <path d="M-40 618 Q596 962 1460 331" />
      </g>
      {[
        [187, 212],
        [376, 140],
        [279, 303],
        [391, 247],
        [972, 156],
        [1073, 271],
        [1279, 319],
        [1132, 107],
        [85, 78],
        [455, 82],
        [904, 540],
        [705, 647],
        [1188, 512],
        [326, 559],
        [980, 376],
        [1012, 79],
        [486, 318],
      ].map(([x, y], i) => (
        <text key={i} x={x} y={y} fontSize={i % 4 === 0 ? 21 : 13} opacity={i % 4 === 0 ? 0.85 : 0.57}>
          {i % 4 === 0 ? '✦' : i % 3 === 0 ? '*' : '+'}
        </text>
      ))}
    </svg>
  );
}
