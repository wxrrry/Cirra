const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const version = pkg.version;

function buildNotices() {
  return [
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
}

function buildIcns(pngPath, outIcnsPath) {
  const iconset = fs.mkdtempSync(path.resolve('iconset-')) + '.iconset';
  fs.mkdirSync(iconset, { recursive: true });
  try {
    const sizes = [16, 32, 128, 256, 512];
    for (const s of sizes) {
      execFileSync('sips', ['-z', String(s), String(s), pngPath, '--out', path.join(iconset, `icon_${s}x${s}.png`)], {
        stdio: 'ignore',
      });
      execFileSync(
        'sips',
        ['-z', String(s * 2), String(s * 2), pngPath, '--out', path.join(iconset, `icon_${s}x${s}@2x.png`)],
        { stdio: 'ignore' },
      );
    }
    execFileSync('iconutil', ['-c', 'icns', iconset, '-o', outIcnsPath]);
  } finally {
    fs.rmSync(iconset, { recursive: true, force: true });
    // Remove the empty base directory returned by mkdtempSync if different from .iconset
    const base = iconset.replace(/\.iconset$/, '');
    fs.rmSync(base, { recursive: true, force: true });
  }
}

async function packWindows(createPackage, stage, runtime) {
  const { rcedit } = require('rcedit');
  const out = path.resolve('release/Cirra');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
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
    'product-version': version,
    'file-version': version,
  });
  fs.copyFileSync('native/target/release/cirra-core.exe', path.join(out, 'resources', 'cirra-core.exe'));
  fs.cpSync('Edge-Preferences',path.join(out,'resources','Edge-Preferences'),{recursive:true});await createPackage(stage, path.join(out, 'resources', 'app.asar'));
  fs.writeFileSync(path.join(out, 'Third-party notices.txt'), buildNotices());
  for (const f of [
    'README.md',
    'README.ru.md',
    'LICENSE',
    'BRAND.md',
    'GUIDE.md',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
  ]) {
    if (fs.existsSync(f)) fs.copyFileSync(f, path.join(out, f));
  }
  fs.mkdirSync(path.join(out, 'docs'), { recursive: true });
  for (const f of [
    'banner.png',
    'home.png',
    'night.png',
    'startup.png',
    'performance.md',
    'architecture.md',
  ]) {
    if (fs.existsSync('docs/' + f)) fs.copyFileSync('docs/' + f, path.join(out, 'docs', f));
  }
  console.log('Packaged', exe);
}

async function packMac(createPackage, stage, runtime) {
  const srcApp = runtime.includes('Electron.app')
    ? path.resolve(runtime, '..', '..')
    : path.join(runtime, 'Electron.app');
  const outRoot = path.resolve('release');
  const outApp = path.join(outRoot, 'Cirra.app');
  fs.mkdirSync(outRoot, { recursive: true });
  fs.rmSync(outApp, { recursive: true, force: true });
  execFileSync('cp', ['-R', srcApp, outApp]);

  const resDir = path.join(outApp, 'Contents', 'Resources');
  const macOsDir = path.join(outApp, 'Contents', 'MacOS');
  fs.rmSync(path.join(resDir, 'default_app.asar'), { force: true });
  fs.cpSync('Edge-Preferences',path.join(resDir,'Edge-Preferences'),{recursive:true});await createPackage(stage, path.join(resDir, 'app.asar'));

  const oldBin = path.join(macOsDir, 'Electron');
  const newBin = path.join(macOsDir, 'Cirra');
  if (fs.existsSync(oldBin)) fs.renameSync(oldBin, newBin);

  const iconIcns = path.join(resDir, 'icon.icns');
  buildIcns(path.resolve('assets/icon.png'), iconIcns);

  const plistPath = path.join(outApp, 'Contents', 'Info.plist');
  const jsonText = execFileSync('plutil', ['-convert', 'json', '-o', '-', plistPath], {
    encoding: 'utf8',
  });
  const plist = JSON.parse(jsonText);
  plist.CFBundleName = 'Cirra';
  plist.CFBundleDisplayName = 'Cirra';
  plist.CFBundleExecutable = 'Cirra';
  plist.CFBundleIdentifier = 'com.wxrrry.cirra';
  plist.CFBundleVersion = version;
  plist.CFBundleShortVersionString = version;
  plist.CFBundleIconFile = 'icon.icns';
  plist.CFBundleURLTypes = [
    {
      CFBundleURLName: 'Web site URL',
      CFBundleURLSchemes: ['http', 'https'],
      CFBundleTypeRole: 'Viewer',
    },
  ];
  const tmpPlist = path.join(outRoot, 'Info.plist.tmp.json');
  fs.writeFileSync(tmpPlist, JSON.stringify(plist, null, 2), 'utf8');
  try {
    execFileSync('plutil', ['-convert', 'xml1', '-o', plistPath, tmpPlist]);
  } finally {
    fs.rmSync(tmpPlist, { force: true });
  }

  fs.writeFileSync(path.join(resDir, 'Third-party notices.txt'), buildNotices());
  if (fs.existsSync('README.md')) fs.copyFileSync('README.md', path.join(resDir, 'README.md'));

  execFileSync('codesign', ['--force', '--deep', '--sign', '-', outApp], { stdio: 'inherit' });
  console.log('Packaged', outApp);
}

async function pack() {
  const { createPackage } = await import('@electron/asar');
  const runtime = path.dirname(require('electron'));
  const stage = fs.mkdtempSync(path.resolve('bundle-'));
  try {
    for (const f of ['desktop', 'dist', 'package.json']) {
      fs.cpSync(f, path.join(stage, f), { recursive: true });
    }
    if (process.platform === 'win32') {
      await packWindows(createPackage, stage, runtime);
    } else if (process.platform === 'darwin') {
      await packMac(createPackage, stage, runtime);
    } else {
      throw Error('Unsupported packaging platform: ' + process.platform);
    }
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

pack().catch((e) => {
  console.error(e);
  process.exit(1);
});
