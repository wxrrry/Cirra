const { _electron: electron } = require('playwright-core'),
  path = require('path'),
  fs = require('fs');
(async () => {
  let profile = fs.mkdtempSync(path.resolve('profile-'));
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, CIRRA_TEST_PROFILE: profile, CIRRA_WINDOWED: 'yes' },
    timeout: 15000,
  });
  try {
    app.process().stderr.on('data', (d) => console.log(d.toString().slice(-500)));
    const p = await app.firstWindow();
    p.on('pageerror', console.log);
    p.on('console', (m) => console.log(m.text().slice(0, 320)));
    await p.waitForTimeout(2900);
    console.log(await p.title(), (await p.locator('body').innerText()).slice(0, 200));
    for (let [width, height] of [
      [1440, 900],
      [1280, 800],
      [1366, 768],
      [1600, 900],
      [1920, 1080],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
        [width, height],
      );
      await p.waitForTimeout(320);
      await p.screenshot({ path: 'screen' + width + '.png' });
    }
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
