// Encode the supplied artwork as a compact fixed-width glyph map.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas'),
  fs = require('fs');
(async () => {
  let original = await loadImage('branding/orbit.webp'),
    off = createCanvas(1254, 1254),
    ctx = off.getContext('2d');
  ctx.drawImage(original, 0, 0);
  let data = ctx.getImageData(0, 0, 1254, 1254).data,
    rows = [];
  for (let j = 0; j < 55; j++) {
    let line = '';
    for (let i = 0; i < 75; i++) {
      let cx = Math.round(627 + (i - 37) * 12.34),
        cy = Math.round(600 + (j - 27) * 17.2),
        lum = 0;
      for (let y = -7; y <= 7; y++)
        for (let x = -5; x <= 5; x++) lum += Math.max(0, data[((cy + y) * 1254 + cx + x) * 4] - 10);
      line += ' .-:+*##'[Math.min(7, Math.floor(lum / 1830))];
    }
    rows.push(line);
  }
  fs.writeFileSync('src/orbit.ts', 'export const orbit=' + JSON.stringify(rows, null, 2));
  const svg = fs.readFileSync('branding/symbol.svg', 'utf8'),
    type = fs.readFileSync('branding/type.svg', 'utf8');
  fs.writeFileSync('assets/mark.svg', svg);
  const both =
    '<g>' +
    svg.slice(svg.indexOf('<defs>'), svg.indexOf('</svg>')) +
    '</g><g fill="#fafaff">' +
    type.slice(type.indexOf('<path'), type.indexOf('</svg>')) +
    '</g>';
  const lockup =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1695" height="600" viewBox="202 278 1130 400">' +
    both +
    '</svg>';
  fs.writeFileSync('assets/cirra.svg', lockup);
  const logo = await loadImage(Buffer.from(svg));
  for (let size of [256, 1024]) {
    const canvas = createCanvas(size, size);
    canvas.getContext('2d').drawImage(logo, 0, 0, size, size);
    fs.writeFileSync(
      size === 256 ? 'assets/icon.png' : 'branding/Cirra.png',
      canvas.toBuffer('image/png'),
    );
  }
  fs.mkdirSync('docs', { recursive: true });
  const banner = createCanvas(1600, 520),
    b = banner.getContext('2d');
  b.fillStyle = '#04050e';
  b.fillRect(0, 0, 1600, 520);
  for (let [x, y, col] of [
    [462, 228, '#4d30ff42'],
    [751, 258, '#348cfa17'],
    [1110, 222, '#7138fa10'],
  ]) {
    let gr = b.createRadialGradient(x, y, 0, x, y, 422);
    gr.addColorStop(0, col);
    gr.addColorStop(1, '#00000000');
    b.fillStyle = gr;
    b.fillRect(0, 0, 1600, 520);
  }
  b.font = '14px Consolas';
  for (let y = 14; y < 520; y += 14)
    for (let x = 14; x < 1600; x += 14) {
      let w = Math.sin(x * 92.5 + y * 4.11) * 72831;
      w -= Math.floor(w);
      if (w < 0.55) continue;
      let a = Math.max(0, 1 - Math.min(x, 1600 - x) / 400);
      b.fillStyle = 'rgba(153,154,255,' + w * a * 0.32 + ')';
      b.fillText(w > 0.92 ? '+' : w > 0.85 ? ':' : '.', x, y);
    }
  b.drawImage(await loadImage(Buffer.from(lockup)), 376, 110, 847.5, 300);
  fs.writeFileSync('docs/banner.png', banner.toBuffer('image/png'));
  fs.writeFileSync('assets/icon.ico', await (await import('png-to-ico')).default('assets/icon.png'));
})();
