// Generate layered atmospheres at build time. Grid samples describe optical depth,
// while offset samples estimate light that reaches the top of each billow.
const { createCanvas } = require('@napi-rs/canvas'),
  fs = require('fs');
let seed = 45321;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const table = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
const mix = (a, b, t) => a + (b - a) * t,
  smooth = (t) => t * t * (3 - 2 * t),
  clamp = (x) => Math.min(1, Math.max(0, x));
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j),
    k = i + j * 256 + 32768;
  return mix(
    mix(table[k & 65535], table[(k + 1) & 65535], u),
    mix(table[(k + 256) & 65535], table[(k + 257) & 65535], u),
    v,
  );
}
function fb(x, y) {
  let s = 0;
  for (let i = 0; i < 6; i++) {
    s += noise(x, y) * 0.53 ** i;
    x = x * 2.15 + 30;
    y *= 2.15;
  }
  return s;
}
const W = 2000,
  H = 1200;
const banks = [
  [
    [56, 587, 340],
    [204, 437, 164],
    [130, 374, 143],
    [242, 365, 89],
    [290, 600, 200],
    [394, 644, 156],
    [514, 685, 92],
    [428, 523, 106],
    [358, 565, 72],
    [616, 779, 118],
    [731, 851, 92],
    [832, 887, 65],
    [1034, 1013, 132],
    [1462, 893, 120],
    [1570, 800, 102],
    [1785, 805, 182],
    [1830, 698, 118],
    [1644, 817, 108],
    [1940, 669, 185],
    [2025, 557, 123],
  ],
  [
    [65, 870, 334],
    [314, 823, 185],
    [375, 706, 90],
    [534, 887, 116],
    [609, 969, 143],
    [715, 995, 118],
    [849, 1022, 108],
    [943, 1065, 93],
    [1062, 1190, 162],
    [1266, 1135, 152],
    [1424, 1038, 117],
    [1598, 1003, 152],
    [1676, 888, 108],
    [1800, 908, 130],
    [1855, 769, 104],
    [2033, 900, 307],
  ],
  [
    [71, 1106, 195],
    [245, 1110, 139],
    [394, 1160, 87],
    [555, 1285, 190],
    [936, 1250, 95],
    [1170, 1220, 107],
    [1274, 1202, 83],
    [1521, 1308, 220],
    [1795, 1104, 163],
    [1982, 1037, 163],
  ],
];
function field(x, y, layer) {
  let a = x + fb(x / 84 + layer * 55, y / 95) * 58,
    b = y + fb(y / 70 + layer * 100, x / 70) * 54;
  let d = -1000;
  for (let [cx, cy, r] of banks[layer]) d = Math.max(d, r - Math.sqrt((a - cx) ** 2 + (b - cy) ** 2));
  return d + fb(x / 22, y / 27 + layer) * 13;
}
const palettes = [
  ['425f60', '93aaa6', 'ffe3a9', '314f50'],
  ['101215', '45474b', '73787c', '0d1014'],
  ['8b6857', 'e7c89e', 'ffe0aa', '774d3d'],
  ['082532', '27737c', '56c9c6', '081f30'],
  ['363b41', 'a5a9aa', 'eff0ec', '292d31'],
  ['344d46', 'a0b195', 'c4d59c', '17372f'],
];
const rgb = (s) => s.match(/../g).map((a) => parseInt(a, 16));
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)));
function create(n) {
  let [top, low, hi, lo] = palettes[n].map(rgb);
  const canvas = createCanvas(W, H),
    ctx = canvas.getContext('2d');
  let pixels = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let j = (y * W + x) * 4;
      let light =
        0.2 +
        (y / H) * 0.8 +
        0.16 * noise(x / 460, y / 460) +
        0.075 * noise(x / 135, y / 137) -
        0.27 * ((x - W / 2) / 1000) ** 2;
      let grain = (rand() + rand() - 1) * 8 + noise(x / 4, y / 5) * 3;
      for (let c = 0; c < 3; c++) pixels.data[j + c] = mix(top[c], low[c], light) + grain;
      pixels.data[j + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  const step = n === 0 ? 8 : 6;
  ctx.font = step - 1 + 'px Consolas';
  ctx.textAlign = 'center';
  function tile(x, y, color, opacity, amount) {
    ctx.fillStyle = 'rgb(' + color.map(Math.round).join(',') + ')';
    ctx.globalAlpha = clamp(opacity * (0.22 + 0.5 * amount));
    ctx.fillRect(x, y, step, step);
    ctx.globalAlpha = clamp(opacity * (0.78 + 0.21 * rand()));
    let k = rand(),
      size = step * (0.39 + 0.5 * rand());
    if (k < 0.28) {
      ctx.fillRect(x + (step - size) / 2, y + (step - size) / 2, size, size);
    } else {
      let letters = '.#0*+:;01=%@o/';
      ctx.fillText(letters[Math.floor(rand() * letters.length)], x + step * 0.5, y + step * 0.77);
    }
  }
  for (let l = 0; l < 3; l++)
    for (let y = 0; y < H; y += step)
      for (let x = 0; x < W; x += step) {
        const X = x / W,
          Y = y / H;
        let bright, alpha;
        if (n === 0) {
          let d = field(x, y, l);
          if (d < -45) continue;
          let a = field(x + 16, y - 32, l),
            b = field(x + 32, y - 82, l);
          let t = fb(x / 65, y / 47);
          bright = clamp(
            0.69 -
              0.0047 * d +
              0.004 * (d - a) +
              0.003 * (d - b) +
              t * 0.29 +
              fb(x / 180, y / 136) * 0.43,
          );
          alpha = d < 0 ? clamp(0.25 + d / 180) * rand() : 0.74 + rand() * 0.28;
          if (l === 0) alpha *= 0.94;
          if (l === 2) alpha *= 0.84;
        } else {
          let edge = 0.69 + l * 0.113 - 0.23 * Math.abs(2 * X - 1) + 0.09 * Math.sin(6 * X + n + 4 * l);
          if (n === 5) edge += 0.24 * fb(x / 203, y / 566 + l * 12) + 0.045 * noise(x / 6, y / 70);
          if (n === 4)
            edge =
              0.88 +
              l * 0.08 -
              Math.abs(X - 0.52) * 0.7 +
              Math.abs(((X * 4 + l * 0.4) % 1) - 0.5) * 0.24;
          if (n === 3) edge += 0.06 * Math.sin(X * 14 + 4 * l) + fb(x / 530, y / 230) * 0.055;
          if (n === 1) edge += 0.18 * fb(x / 533, y / 210);
          let z = Y - edge;
          if (z < 0) continue;
          bright = clamp(
            0.88 - l * 0.21 - z * 2.1 + 0.14 * noise(x / 160, y / 190) + 0.15 * Math.sin(x / 260 + l),
          );
          alpha = 0.91;
          if (n === 3) alpha *= 0.36 + 0.63 * (0.5 + 0.5 * Math.cos(z * 345));
          if (n === 1) alpha *= 0.45;
        }
        let color = blend(lo, hi, bright + (rand() - 0.5) * 0.15);
        tile(x, y, color, alpha, bright);
      }
  fs.writeFileSync('assets/' + n + '.webp', canvas.toBuffer('image/webp', 94));
  if (n === 0) {
    let c = createCanvas(1000, 600);
    c.getContext('2d').drawImage(canvas, 0, 0, 1000, 600);
    fs.writeFileSync('sky.png', c.toBuffer('image/png'));
  }
}
for (let i = 0; i < 6; i++) create(i);
for (let [name, color, back] of [
  ['YouTube', '#f11416', 'white'],
  ['GitHub', '#101312'],
  ['Discord', '#6c79ff'],
  ['Notion', '#101315', 'white'],
  ['Spotify', '#16ce6b', 'white'],
  ['X', '#080c0e'],
  ['Reddit', '#ff4b11', 'white'],
]) {
  let path = fs
    .readFileSync('node_modules/simple-icons/icons/' + name.toLowerCase() + '.svg', 'utf8')
    .match(/<path[^>]+>/)[0];
  let bg = back
    ? name === 'Notion'
      ? '<rect x="3" y="3" width="18" height="19" fill="white"/>'
      : '<circle cx="12" cy="12" r="' + (name === 'YouTube' ? 7 : 11) + '" fill="white"/>'
    : '';
  fs.writeFileSync(
    'assets/' + name + '.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="' +
      color +
      '">' +
      bg +
      path +
      '</svg>',
  );
}
fs.writeFileSync(
  'assets/Figma.svg',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#f24e1e" d="M12 0H8a4 4 0 0 0 0 8h4Z"/><path fill="#ff7262" d="M12 0h4a4 4 0 0 1 0 8h-4Z"/><circle cx="16" cy="12" r="4" fill="#1abcfe"/><path fill="#a259ff" d="M12 8H8a4 4 0 0 0 0 8h4Z"/><path fill="#0acf83" d="M12 16H8a4 4 0 1 0 4 4Z"/></svg>',
);
fs.writeFileSync(
  'assets/Amazon.svg',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="5" y="17" font-size="24" font-weight="bold" font-family="Arial">a</text><path d="M1 18Q10 24 21 19L19 18L24 17L22 22L22 20Q11 27 1 19Z" fill="#ff9900"/></svg>',
);
let c = createCanvas(256, 256),
  a = c.getContext('2d');
a.fillStyle = '#101e20';
a.beginPath();
a.roundRect(0, 0, 256, 256, 69);
a.fill();
a.scale(6, 6);
a.translate(5, 5);
a.fillStyle = '#f6ead0';
a.fill(new (require('@napi-rs/canvas').Path2D)('M30 17A14 14 0 1 1 16 2h10v5h-9a9 9 0 1 0 8 10Z'));
a.fillStyle = '#92e5dc';
a.beginPath();
a.arc(27, 11.5, 3, 0, Math.PI * 2);
a.fill();
fs.writeFileSync('assets/icon.png', c.toBuffer('image/png'));
import('png-to-ico').then(async (m) =>
  fs.writeFileSync('assets/icon.ico', await m.default('assets/icon.png')),
);
