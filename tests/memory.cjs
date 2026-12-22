const { _electron: electron } = require('playwright-core'),
  http = require('http'),
  fs = require('fs'),
  path = require('path');
const profile = fs.mkdtempSync(path.resolve('profile-'));
const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(
    '<title>Memory ' +
      req.url +
      '</title><h1>Cirra</h1><p>' +
      'A repeatable paragraph of local content. '.repeat(4000) +
      '</p>',
  );
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let app = await electron.launch({
    executablePath: path.resolve(process.argv[2] || 'release/Cirra/Cirra.exe'),
    args: [
      '--user-data-dir=' + profile,
      ...(process.argv.includes('--no-intro') ? ['--force-prefers-reduced-motion'] : []),
    ],
    env: { ...process.env, CIRRA_WINDOWED: 'yes' },
    timeout: 25000,
  });
  try {
    app.process().stderr.on('data', (d) => console.log(String(d).slice(0, 320)));
    const p = await app.firstWindow();
    p.on('pageerror', (e) => console.log(e.message));
    const pid = await app.evaluate(() => process.pid);
    p.setDefaultTimeout(15000);
    await p.locator('.tile').first().waitFor();
    const measure = async (label) => {
      await p.waitForTimeout(5000);
      let r = await app.evaluate(({ app, BrowserWindow }) => {
        let m = app.getAppMetrics();
        return {
          processes: m.length,
          workingMiB: Math.round(m.reduce((s, p) => s + p.memory.workingSetSize, 0) / 1024),
          privateMiB: Math.round(m.reduce((s, p) => s + p.memory.privateBytes, 0) / 1024),
        };
      });
      const workers = require('node:child_process').execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          "(Get-CimInstance Win32_Process -Filter 'ParentProcessId = " +
            pid +
            "' | Where-Object Name -eq 'cirra-core.exe' | Measure-Object PrivatePageCount -Sum).Sum",
        ],
        { windowsHide: true, encoding: 'utf8' },
      );
      r.workerMiB = Number((Number(workers) / 1048576).toFixed(2));
      console.log(label, JSON.stringify(r));
    };
    await measure('Home');
    if (process.argv.includes('--idle')) {
      await p.waitForTimeout(10000);
      await measure('Idle');
      return;
    }
    for (let i = 0; i < 10; i++) {
      if (i) await p.getByLabel('New tab', { exact: true }).click();
      const addr = p.locator('#address');
      await addr.fill('http://127.0.0.1:' + server.address().port + '/' + i);
      await addr.press('Enter');
      await p
        .locator('.tab.active')
        .filter({ hasText: 'Memory /' + i })
        .waitFor();
    }

    await measure('Ten tabs');
    if (process.argv.includes('--sleep')) {
      await p.locator('aside [aria-label="Settings"]').click();
      await p.getByRole('button', { name: 'Performance' }).click();
      await p.getByRole('button', { name: 'Sleep inactive tabs' }).click();
      await p.getByLabel('Close panel').click();
      await measure('Manual sleep');
      const { live } = await p.evaluate(() => window.cirra.call('memory'));
      if (live !== 1) throw Error('Expected only the active view, got ' + live);
      await p.locator('.tab').first().click();
      await p.waitForTimeout(1200);
      console.log(
        'Resumed',
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].contentView.children[0]?.webContents.getTitle(),
        ),
      );
    }
  } finally {
    await app.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
