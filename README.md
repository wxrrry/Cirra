# Cirra 1.0 for Windows x64

Open Cirra.exe from its folder. Keep the executable alongside resources, locales and the runtime DLLs. No administrator access or separate Node installation is needed for the packaged app. This is an unsigned development build with no automatic updater or independent security audit. Use a test profile and non-sensitive sites while evaluating it.

## Everyday use

- Type a URL or query in either search field. Use the orb at the foot of the sidebar to choose a search engine. A custom search address must use HTTPS and include %s where the encoded query belongs.
- Drag tabs, shortcuts and Spaces to reorder them. Right-click a tab to pin, duplicate or group it. Assign the same name to tabs to group them. The toolbar chevron lists tabs with their group names. Right-click a shortcut to edit it or move it into a named group.
- The weather widget starts empty. Choose a city to request current conditions from Open-Meteo. The widget contacts the service with that city's coordinates every 15 minutes while Home is showing. No device location is needed. Weather and geocoding data from https://open-meteo.com/ and GeoNames under CC BY 4.0, https://creativecommons.org/licenses/by/4.0/.
- Click the theme thumbnail to choose an environment or tint a base environment. The brightness and moon controls are specific to the Space. System reduced motion overrides animations.
- Use the star to add the active URL to a category and folder. Library import and export use HTML bookmark files. Saved Pages stores links. Use the browser menu to save an offline MHTML archive to disk.
- Use Vault to enable permissions on individual HTTPS sites, manage passwords or clear site data. Permissions are denied by default. Some sites need a reload. Device availability and Windows permissions still apply. The Vault stores manual entries with Electron safeStorage. It does not provide sign-in capture or autofill. Copy places plaintext on the Windows clipboard, which can retain clipboard history. The Vault is shared across regular Spaces.
- Extensions loads trusted unpacked Chromium extension folders in a specific Space. Review declared access first. Only the extension APIs provided by Electron are available. No Chrome Web Store integration. Settings are available if the extension declares an options page.
- Activity counts are local, per Space. Foreground browsing time is sampled every 10 seconds, excluding idle time. Turn collection off in Insights or Privacy. Clearing history and clearing activity totals are separate controls.
- Ctrl+L focuses the address bar. Ctrl+T opens a tab. Ctrl+W closes it. Ctrl+Tab and Ctrl+Shift+Tab change tabs. Ctrl+D saves a bookmark. Ctrl+H shows history. Ctrl+J opens downloads. Ctrl+Shift+N opens a private window. Alt+Left and Alt+Right navigate. F5 reloads, F11 toggles the window's fullscreen mode, and Escape closes a panel.

## Profile and boundaries

Regular sessions store preferences, URLs, history (up to 3,000 visits per Space), saved links, usage counts, downloads and extension metadata in the Cirra user-data directory under %APPDATA%. These JSON files are readable to the Windows user. Chromium stores site data in separate partitions. Disabling persistent cookies clears cookies at shutdown and before loading saved tabs at startup. Use Vault to clear other site data. Private windows use fresh memory partitions and do not write their activity to the Cirra profile. Files saved to disk and data sent to websites remain outside that boundary.

Only HTTP and HTTPS addresses open as web tabs. Links that request a separate window open in a new tab. Sites depending on popup handles, special protocols, DRM, unsupported permissions, browser-specific APIs or embedded-browser sign-in may not work. The interface is English. The language setting affects web language requests and date formatting. Some settings are global, including the search engine, download preferences and widget visibility.

## Building the source

Use Node.js 24 or newer on Windows x64. Run npm ci, then npm start. npm test runs the desktop integration checks in temporary profiles. node tests/package.cjs smoke-tests the packaged application after packaging. node tests/preview.cjs captures five desktop resolutions. npm run package writes release/Cirra. The first run downloads the matching Electron runtime. The generated WebP assets are included. Run node art.cjs to regenerate them from the deterministic Canvas algorithm.

The renderer is React and TypeScript bundled by esbuild. desktop/main.cjs owns the shell and checks IPC senders, browser.cjs owns sandboxed page views, and services.cjs handles data, sessions, credentials, weather and downloads. The local preload only runs in the shell. No privileged bridge is installed on remote pages. The app does not provide site reputation screening, cloud sync, automatic runtime updates or a guarantee of Chrome compatibility. Review and update the runtime before any deployment.
