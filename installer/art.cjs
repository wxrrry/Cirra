const fs = require('node:fs');
const path = require('node:path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const outDir = path.resolve(__dirname);
fs.mkdirSync(outDir, { recursive: true });

// Write uncompressed 24-bit BMP (universally supported by Inno Setup 6)
function encodeBmp24(ctx, width, height) {
  const { data } = ctx.getImageData(0, 0, width, height);
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowStride * height;
  const headerSize = 54;
  const buf = Buffer.alloc(headerSize + pixelBytes);

  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(headerSize + pixelBytes, 2);
  buf.writeUInt32LE(headerSize, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(pixelBytes, 34);

  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const si = (srcY * width + x) * 4;
      const di = headerSize + y * rowStride + x * 3;
      buf[di] = data[si + 2]; // B
      buf[di + 1] = data[si + 1]; // G
      buf[di + 2] = data[si]; // R
    }
  }
  return buf;
}

function drawOrbitRings(ctx, cx, cy, radii, alpha = 0.14) {
  ctx.save();
  ctx.strokeStyle = `rgba(171, 200, 255, ${alpha})`;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  for (const r of radii) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

async function generate() {
  const iconPath = path.resolve(__dirname, '..', 'assets', 'icon.png');
  const icon = await loadImage(iconPath);

  // 1. Inno Setup sidebar image (164 x 314, 24-bit BMP)
  {
    const w = 164;
    const h = 314;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#090c1c');
    bg.addColorStop(0.55, '#132433');
    bg.addColorStop(1, '#1e3836');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.34, 8, w * 0.5, h * 0.34, 96);
    glow.addColorStop(0, 'rgba(132, 228, 255, 0.28)');
    glow.addColorStop(0.6, 'rgba(122, 61, 255, 0.12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    drawOrbitRings(ctx, w * 0.5, h * 0.34, [48, 72, 98], 0.18);

    ctx.drawImage(icon, w * 0.5 - 38, h * 0.34 - 38, 76, 76);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3f1e9';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Cirra', w * 0.5, h * 0.62);

    ctx.fillStyle = 'rgba(215, 201, 166, 0.9)';
    ctx.font = '11px monospace';
    ctx.fillText('ATMOSPHERIC', w * 0.5, h * 0.69);
    ctx.fillText('DESKTOP BROWSER', w * 0.5, h * 0.74);

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(32, h * 0.82);
    ctx.lineTo(w - 32, h * 0.82);
    ctx.stroke();

    ctx.fillStyle = 'rgba(243, 241, 233, 0.55)';
    ctx.font = '10px monospace';
    ctx.fillText('FAST · ISOLATED · LOCAL', w * 0.5, h * 0.89);

    fs.writeFileSync(path.join(outDir, 'wizard-side.bmp'), encodeBmp24(ctx, w, h));
  }

  // 2. Inno Setup small header icon (55 x 55, 24-bit BMP)
  {
    const w = 55;
    const h = 55;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0c1026');
    bg.addColorStop(1, '#1a2f2e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(icon, 6, 6, 43, 43);
    fs.writeFileSync(path.join(outDir, 'wizard-small.bmp'), encodeBmp24(ctx, w, h));
  }

  // 3. macOS DMG background (640 x 400 PNG)
  {
    const w = 640;
    const h = 400;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#080b19');
    bg.addColorStop(0.5, '#13242c');
    bg.addColorStop(1, '#1d3633');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, 340);
    glow.addColorStop(0, 'rgba(135, 213, 211, 0.16)');
    glow.addColorStop(0.5, 'rgba(98, 91, 241, 0.08)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    drawOrbitRings(ctx, w * 0.5, h * 0.52, [190, 260, 340], 0.14);

    // Header
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3f1e9';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Cirra', w * 0.5, 62);
    ctx.fillStyle = 'rgba(243, 241, 233, 0.65)';
    ctx.font = '13px monospace';
    ctx.fillText('Drag Cirra into Applications', w * 0.5, 88);

    // Subtle slot rings matching icon positions (175, 205) and (465, 205)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(175, 205, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(465, 205, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrow from left to right
    ctx.strokeStyle = '#d7c9a6';
    ctx.fillStyle = '#d7c9a6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(275, 205);
    ctx.lineTo(360, 205);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(366, 205);
    ctx.lineTo(350, 195);
    ctx.lineTo(350, 215);
    ctx.closePath();
    ctx.fill();

    // Footer hint
    ctx.fillStyle = 'rgba(215, 201, 166, 0.72)';
    ctx.font = '11px monospace';
    ctx.fillText('++ ATMOSPHERIC DESKTOP BROWSER ++', w * 0.5, 362);

    fs.writeFileSync(path.join(outDir, 'dmg-bg.png'), canvas.toBuffer('image/png'));
  }

  console.log('Generated installer artwork in', outDir);
}

generate().catch((e) => {
  console.error(e);
  process.exit(1);
});
