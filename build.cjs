const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

if (process.platform === 'win32') {
  try {
    execFileSync('cargo', ['build', '--locked', '--release', '--manifest-path', 'native/Cargo.toml'], {
      stdio: 'inherit',
    });
  } catch (e) {
    if (!fs.existsSync('native/target/release/cirra-core.exe')) throw e;
  }
}

fs.mkdirSync('dist', { recursive: true });
require('esbuild').buildSync({
  entryPoints: ['src/index.tsx', 'src/app.css'],
  bundle: true,
  minify: true,
  outdir: 'dist',
  loader: { '.woff2': 'file' },
  define: { 'process.env.NODE_ENV': '"production"' },
});
fs.copyFileSync('src/index.html', 'dist/index.html');
fs.cpSync('assets', 'dist/assets', { recursive: true });
