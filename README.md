![Cirra](docs/banner.png)

<p align="center"><b>English</b> · <a href="README.ru.md">Русский</a> · <a href="https://github.com/wxrrry/Cirra/releases/latest">Download for Windows x64</a> · <a href="GUIDE.md">Guide</a></p>

# Cirra

**Windows 2.1.1 is unsigned.** [Windows warnings and Google sign-in](docs/windows-trust.md).

A desktop browser with a sky drawn from characters and separate Spaces for the different things you do online. Keep a project open in Work and switch to Personal for the evening. Each Space keeps its own tabs, bookmarks, cookies, shortcuts and atmosphere.

![Cirra Cloudscape with a live ASCII clock](docs/home.png)

## Start browsing

1. Download [Cirra for Windows x64](https://github.com/wxrrry/Cirra/releases/latest/download/Cirra-Windows-x64.zip). Extract the entire folder to a permanent location.
2. Open **Cirra.exe**. The build includes its runtime.
3. Select the orb at the bottom of the rail. In **General**, import a browser profile or open Windows default app settings.
4. Use the moon in the lower right for night mode. Choose a city in Weather to enable local conditions.

This is an unsigned preview without automatic updates or an independent security audit. Use non-sensitive data when evaluating it. To upgrade, close Cirra, back up your profile and extract the new build into a separate directory.

![Cirra at night](docs/night.png)

## Explore

| Feature | Where to find it |
|---|---|
| ASCII dial, local time, second scale and date | New tab, with size and visibility in Settings → Home |
| Animated developer mark | Settings → Appearance → Replay logo animation |
| Groups, pinned tabs and duplication | Right-click a tab |
| Separate sessions, shortcuts and themes | Spaces in the rail |
| Bring over bookmarks, folders, supported preferences and extensions | General → Import from another browser |
| Manual and automatic tab sleep | Settings → Performance |
| History, downloads, library and local activity | Sidebar |
| Site permissions, private windows and manually saved passwords | Vault |

[Move from Edge or another Chromium browser](docs/migration.md) with a category preview, a duplicate report and per-setting controls. Import passwords from CSV and compatible appearance cookies separately. Sign in again on websites. Firefox and Safari bookmarks can be imported from HTML.

<details>
<summary>Developer mark and startup sequence</summary>

![ASCII developer logo](docs/startup.png)

</details>

## Build locally

Use Windows x64, Git, Node.js 24 or newer and stable Rust with a compatible linker. MSVC builds require C++ build tools and the Windows SDK.

```powershell
git clone https://github.com/wxrrry/Cirra.git
cd Cirra
npm ci
npm start
```

Run `npm run package` to produce `release/Cirra`. Run `cargo test --locked --manifest-path native/Cargo.toml` and `npm test` to exercise the native worker and the desktop app. The first build downloads dependencies and Electron.

[Architecture](docs/architecture.md) · [Memory measurements](docs/performance.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

The code uses the [MIT license](LICENSE). [Brand assets and third-party marks](BRAND.md) have separate terms.
