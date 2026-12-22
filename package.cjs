const path = require('node:path'),
  fs = require('node:fs');
const { rcedit } = require('rcedit');
async function pack() {
  const { createPackage } = await import('@electron/asar');
  const out = path.resolve('release/Cirra');
  const runtime = path.dirname(require('electron'));
  const stage = fs.mkdtempSync(path.resolve('bundle-'));
  for (let f of ['desktop', 'dist', 'package.json'])
    fs.cpSync(f, path.join(stage, f), { recursive: true });
  fs.cpSync(runtime, out, {
    recursive: true,
    filter: (f) => !['default_app.asar', 'electron.exe'].includes(path.basename(f)),
  });
  const exe = path.join(out, 'Cirra.exe');
  fs.copyFileSync(path.join(runtime, 'electron.exe'), exe);
  await rcedit(exe, {
    icon: 'assets/icon.ico',
    'version-string': {
      FileDescription: 'Cirra Browser',
      ProductName: 'Cirra',
      OriginalFilename: 'Cirra.exe',
      InternalName: 'Cirra',
    },
    'product-version': '1.1.0',
    'file-version': '1.1.0',
  });
  fs.copyFileSync('native/target/release/cirra-core.exe', path.join(out, 'resources', 'cirra-core.exe'));
  await createPackage(stage, path.join(out, 'resources', 'app.asar'));
  const notices = [
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    'simple-icons',
    '@fontsource-variable/inter',
  ]
    .map(
      (n) =>
        n +
        '\n' +
        fs.readFileSync(
          path.join('node_modules', n, n === 'simple-icons' ? 'LICENSE.md' : 'LICENSE'),
          'utf8',
        ),
    )
    .join('\n\n');
  fs.writeFileSync(path.join(out, 'Third-party notices.txt'), notices);
  for (let f of [
    'README.md',
    'README.ru.md',
    'LICENSE',
    'BRAND.md',
    'GUIDE.md',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
  ])
    if (fs.existsSync(f)) fs.copyFileSync(f, path.join(out, f));
  fs.mkdirSync(path.join(out, 'docs'), { recursive: true });
  for (const f of [
    'banner.png',
    'home.png',
    'night.png',
    'startup.png',
    'performance.md',
    'architecture.md',
  ])
    if (fs.existsSync('docs/' + f)) fs.copyFileSync('docs/' + f, path.join(out, 'docs', f));
  console.log('Packaged', exe);
}
pack().catch((e) => {
  console.error(e);
  process.exit(1);
});
