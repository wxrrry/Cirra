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
    'product-version': '1.0.0',
    'file-version': '1.0.0',
  });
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
  fs.copyFileSync('README.md', path.join(out, 'README.md'));
  console.log('Packaged', exe);
}
pack().catch((e) => {
  console.error(e);
  process.exit(1);
});
