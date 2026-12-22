const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const root = 'https://github.com/wxrrry/Cirra/releases/download/';
function releaseAsset(metadata, requested, platform) {
  const name =
    platform === 'win32' ? 'Cirra-Setup-x64.exe' : platform === 'darwin' ? 'Cirra-macOS-arm64.dmg' : '';
  const tag = metadata.tag;
  if (
    !name ||
    !metadata.available ||
    !/^v\d+\.\d+\.\d+$/.test(tag) ||
    requested !== root + tag + '/' + name ||
    metadata.downloadUrl !== requested ||
    !/^sha256:[a-f0-9]{64}$/.test(metadata.digest) ||
    !Number.isSafeInteger(metadata.size) ||
    metadata.size < 1 ||
    metadata.size > 1024 ** 3
  )
    throw Error('Release verification failed');
  return { name, size: metadata.size, digest: metadata.digest };
}
async function download(body, asset, dest, progress) {
  const hash = createHash('sha256');
  let received = 0,
    last = -1;
  async function* checked() {
    for await (const chunk of body) {
      received += chunk.length;
      if (received > asset.size) throw Error('Oversize update');
      hash.update(chunk);
      const pct = Math.min(99, Math.floor((received * 100) / asset.size));
      if (pct !== last) {
        last = pct;
        progress(pct);
      }
      yield chunk;
    }
    if (received !== asset.size || 'sha256:' + hash.digest('hex') !== asset.digest)
      throw Error('Update integrity check failed');
  }
  const file = await fs.promises.open(dest, 'wx', 0o600);
  try {
    await pipeline(checked(), file.createWriteStream());
  } catch (e) {
    await file.close();
    await fs.promises.unlink(dest).catch(() => {});
    throw e;
  }
}
// Unsigned builds may download verified releases, but cannot auto-launch a Windows installer.
async function samePublisher(current, installer) {
  const command = [
    "$ErrorActionPreference='Stop'",
    '$a=Get-AuthenticodeSignature -LiteralPath $env:CIRRA_INSTALLED_APP',
    '$b=Get-AuthenticodeSignature -LiteralPath $env:CIRRA_NEW_INSTALLER',
    "if($a.Status -eq 'Valid' -and $b.Status -eq 'Valid' -and $a.SignerCertificate.Subject -ceq $b.SignerCertificate.Subject -and $null -ne $b.TimeStamperCertificate){'OK'}",
  ].join(';');
  try {
    const { stdout } = await execFile(
      path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NonInteractive', '-NoProfile', '-Command', command],
      {
        windowsHide: true,
        timeout: 25000,
        env: { ...process.env, CIRRA_INSTALLED_APP: current, CIRRA_NEW_INSTALLER: installer },
      },
    );
    return stdout.trim() === 'OK';
  } catch {
    return false;
  }
}
module.exports = { releaseAsset, download, samePublisher };
