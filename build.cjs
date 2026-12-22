const fs = require('node:fs');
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
