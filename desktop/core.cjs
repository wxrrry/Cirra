const { app, dialog, shell } = require('electron');
const { spawn } = require('node:child_process'),
  path = require('node:path'),
  readline = require('node:readline');
let worker;
function call(op, data) {
  if (!worker) {
    const exe = app.isPackaged
      ? path.join(process.resourcesPath, 'cirra-core.exe')
      : path.join(__dirname, '../native/target/release/cirra-core.exe');
    const child = spawn(exe, [app.getPath('userData')], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const queue = [];
    const fail = (err) => {
      if (worker?.child === child) worker = null;
      for (const waiter of queue.splice(0)) waiter.reject(err);
    };
    child.once('error', fail);
    child.stdin.on('error', fail);
    const lines = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => {
      let req = queue.shift();
      if (!req) return;
      try {
        const result = JSON.parse(line);
        if (result.error) req.reject(Error(result.error));
        else req.resolve(result.data);
      } catch (e) {
        req.reject(e);
      }
    });
    child.once('close', () => fail(Error('Rust service closed')));
    worker = { child, queue };
  }
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ op, data }) + '\n';
    worker.queue.push({ resolve, reject });
    worker.child.stdin.write(payload);
  });
}
function end() {
  if (worker) worker.child.stdin.end();
}
function write(name, value) {
  return call('save', { name, value }).catch((e) => {
    dialog.showErrorBox('Cirra · Cannot save ' + name, e.message);
    throw e;
  });
}
async function system(ctx, cmd, arg) {
  if (ctx.private) throw Error('Not available in private browsing');
  if (cmd === 'defaults') {
    if (!app.isPackaged) throw Error('Use the packaged Cirra.exe to register with Windows.');
    await call('register', process.execPath);
    await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Cirra');
    return true;
  }
  if (cmd === 'discover') return call('discover');
  if (cmd === 'inspect') {
    let source = arg;
    if (!Number.isInteger(arg)) {
      const { filePaths } = await dialog.showOpenDialog(ctx.win, {
        title: 'Choose a Chromium profile folder',
        properties: ['openDirectory'],
      });
      if (!filePaths.length) return;
      source = filePaths[0];
    }
    return call('inspect', source);
  }
  if (cmd === 'import') {
    const sid = ctx.state.active;
    const data = await call('import', arg);
    const services = require('./services.cjs');
    const loaded = [];
    for (const item of data.copied) {
      try {
        const list = await services.extension(ctx, 'install', sid, null, item.path);
        if (list.some((e) => e.path === item.path)) loaded.push(item.name);
        else data.failed.push(item.name);
      } catch {
        data.failed.push(item.name);
      }
    }
    return {
      settings: data.settings,
      links: data.links,
      loaded,
      failed: data.failed,
      extensions: ctx.extensions,
    };
  }
  throw Error('Unsupported request');
}
module.exports = { call, end, write, system };
