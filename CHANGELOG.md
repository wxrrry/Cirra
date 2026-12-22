# Changes / Изменения

## 2.1.1 · Вход и обновления / Sign-in and updates

- Вход в другом браузере по проверенному домену. При загрузке обновлений проверяются размер и SHA-256. Для автоматического запуска в Windows нужны совпадающие подписи издателя. [Выпуск 2.1.1 без подписи](docs/release-2.1.1.md).
- Open the displayed HTTPS origin in an external browser. Check update size and SHA-256 before use. Windows auto-launch requires matching valid signatures. [Signing setup and limits](docs/windows-trust.md).

## 2.1.0 · Переезд из Edge / Edge migration

- Новый мастер с выбором профиля, категорий и отдельных параметров. Импортируются доступные ссылки из коллекций Edge, папки избранного, группы и закрепления вкладок, масштаб и выбранные правила сайтов. Повторный запуск пропускает совпадения. Пароли переносятся через CSV, тема и язык сайтов — через файл предпочтений. Активные сеансы, приватные данные расширений и локальные сохранения сайтов исключены.
- The migration wizard previews profile data and individual settings, imports supported Edge collection links, favorite folders, grouped and pinned tabs, zoom and selected site rules, and skips duplicates. Use CSV for passwords and a preferences file for supported language and theme cookies. Live sessions, internal extension data and web app storage are excluded.
- [Инструкция / Guide](docs/migration.md)

## 2.0.0

- **100% Russian Localization**: translated every remaining panel (`Spaces`, `Appearance`, `Library`, `History`, `Downloads`, `Vault`, `Insights`, `Tabs`, `Brightness`, `Memory`, `Shortcuts`, `Notes`).
- **Zen Mode (`Ctrl/⌘ + Shift + Z`)**: hides sidebar, tabs, and top header so web pages use 100% of the window; press `Esc` or click the floating exit pill to return.
- **Local QR Code Generator**: pure-TypeScript SVG QR code popover right in the address bar (zero external API calls, zero dependencies, scans cleanly with phone cameras).
- **Cloud Profile Sync (Private GitHub Gist)**: sync Spaces, bookmarks, notes, and settings between Windows and Mac. PAT is encrypted locally via OS `safeStorage` (`sync-token.bin`) and never saved in `profile.json`.
- **Save Page as PDF** (`printToPDF`), **Right-click "Search selected text"** using the active search engine, **Download Pause/Resume** with live toolbar progress badge, and **History Clear by Time Range** (Last hour / Today / All).

**100% русская локализация** всех оставшихся панелей (`Пространства`, `Оформление`, `Библиотека`, `История`, `Загрузки`, `Хранилище`, `Статистика`, `Вкладки`, `Яркость`, `Память`, `Горячие клавиши`, `Заметки`). **Дзен-режим** (`Ctrl/⌘+Shift+Z`) на весь экран с выходом по `Esc`, **локальный QR-код** текущей страницы прямо в адресной строке (чистый SVG без внешних запросов), **облачная синхронизация через приватный GitHub Gist** (Windows ↔ Mac, токен шифруется через `safeStorage`), **Сохранить как PDF**, поиск выделенного текста через ПКМ, **пауза/продолжение загрузок** с индикатором прогресса на панели и **очистка истории за час / за сегодня / всю**.

## 1.8.0

- **Sidebar Web Panels** (`Apps`): pin Telegram, ChatGPT, Spotify, Discord, or any custom web app to open in a slide-out side panel next to the active tab (completely unloaded from RAM when closed).
- **Force Dark Mode**: lightweight per-site dark filter button in the address bar (replaces heavy dark-mode extensions with ~0 MB overhead).
- **Browser Task Manager** (`Shift+Esc`): live process & tab RAM/CPU list with 1-click **Sleep** and **Purge RAM** controls.
- **Scratchpad Notes** (`Notes`): auto-saved local notepad in the sidebar.
- **URL Tracking Stripper**: removes `utm_*`, `fbclid`, `gclid`, `yclid`, etc. on navigation and link copy (toggleable in Privacy).
- **Hotkeys Cheat Sheet** (`Ctrl/⌘ + /`) and **Close other tabs / Close duplicate tabs** in tab context menu.
- **Focus / Pomodoro Timer + Procedural Ambient Audio** (`Rain`, `Brown noise`, `Deep space`) via Web Audio API — zero audio files, zero RAM when stopped.

Боковые **веб-панели** (Telegram, ChatGPT, Spotify, Discord или любой сайт с полной выгрузкой из ОЗУ при закрытии), встроенный **Force Dark Mode** для любого сайта, **Диспетчер задач** (`Shift+Esc`) с ОЗУ/ЦП и кнопкой «Усыпить», быстрые локальные **Заметки**, **очистка трекинг-параметров** из ссылок (`utm_*`, `fbclid`, `gclid`, `yclid`), **справочник горячих клавиш** (`Ctrl/⌘+/`), закрытие остальных и дублирующихся вкладок, а также **Focus/Pomodoro-таймер с генератором фонового звука** (Дождь / Шум / Космос через Web Audio API — 0 МБ в простое).

## 1.7.0

- **RAM leak fixes & Ultra memory mode**: Chromium process/heap/cache caps (`renderer-process-limit=6`, `max-old-space-size=256`, 64 MB disk cache), `wc.removeAllListeners()` on tab close, 960px Q65 resized previews, cleared unused previews, capped `downloads`/`shieldCounts`/`triedFavicons`, offscreen clock canvas cleanup, visibility-paused clock timer, new **Ultra** memory saver mode (30s sleep, 1 background tab), and **Purge cache & free RAM** button.
- **Daily browsing essentials**: live search suggestions (Google / Yandex / DuckDuckGo, toggleable in Privacy), **Picture-in-Picture**, **Screenshot** (copy or save PNG), and **Tab Hover Preview** cards.
- **Productivity**: toggleable **Reader Mode** overlay, **Translate selection** context menu with floating translation card, **custom wallpapers** per Space (stored in `userData/wallpapers/`), and **Vertical Tabs** layout.
- **Portability & Uninstaller**: 1-file **Profile Backup / Restore** (`.cirra` JSON for Windows ↔ Mac) and a dark **graphical uninstaller** (`Cirra-Uninstaller.exe --uninstall`) with optional profile cleanup.

Устранены утечки ОЗУ и добавлен режим **Ultra**: лимиты памяти Chromium (`renderer-process-limit=6`, `max-old-space-size=256`, кэш 64 МБ), `wc.removeAllListeners()` при закрытии вкладок, сжатые превью, очистка неиспользуемых превью и offscreen-канваса часов, пауза таймера при скрытии окна, лимиты кэшей и кнопка **«Очистить кэш и освободить ОЗУ»**. Добавлены живые подсказки поиска, **Picture-in-Picture**, **скриншоты** (в буфер / PNG), **предпросмотр вкладок при наведении**, **Режим чтения**, **перевод выделенного текста**, **свои обои** для пространств, **вертикальные вкладки**, **бэкап/восстановление профиля `.cirra`** (Windows ↔ Mac) и **графический деинсталлятор** в стиле Cirra.

## 1.6.0

- **Full browser controls & hotkeys**: Find in page (`Ctrl+F` / `Cmd+F`), Reopen closed tab (`Ctrl+Shift+T` / `Cmd+Shift+T`), per-site Zoom (`Ctrl` + `+` / `-` / `0`), Tab Audio Mute/Unmute (`Ctrl+M` / `Cmd+M` + clickable tab icon), Tab switching (`Ctrl+1..9`), DevTools (`F12` / `Ctrl+Shift+I`), and `Inspect element` in context menu.
- **Cirra Shield** (`desktop/shield.cjs`): lightweight built-in ad & tracker blocker with per-site toggle in the address bar (never blocks YouTube or video streams).
- **Vault Autofill**: 1-click key button in the address bar to fill matching HTTPS logins directly into forms.
- **Split View**: view two tabs side-by-side in one window (`Columns` button or tab context menu).
- **Command Palette** (`Ctrl+K` / `Cmd+K`): instant search across open tabs, bookmarks, Spaces, and browser commands.
- **Custom Proxy / VPN mode**: choose System, Direct, or custom `SOCKS5` / `HTTP` proxy in Settings → Browser.
- **1-click In-App Updater**: Update banner downloads the latest installer with live progress bar and launches `/UPDATE` on Windows (or opens DMG on macOS).
- Completed Russian localization across modal dialogs (`src/editor.tsx`) and all new controls.

Полный набор браузерных функций и хоткеев: поиск по странице (`Ctrl/⌘+F`), восстановление закрытой вкладки (`Ctrl/⌘+Shift+T`), масштаб для каждого сайта (`Ctrl/⌘` + `+`/`-`/`0`), звук на вкладках (`Ctrl/⌘+M` + иконка на вкладке), переключение вкладок (`Ctrl/⌘+1..9`), DevTools (`F12` / `Ctrl/⌘+Shift+I`) и «Исследовать элемент». Встроенный **Щит Cirra** (блокировщик рекламы и трекеров с переключателем для сайта, не ломает YouTube), **автоподстановка паролей** из Хранилища, **Split View** (два сайта рядом), **Командная палитра** (`Ctrl/⌘+K`), **выбор прокси** (Системный / Прямой / свой `SOCKS5`/`HTTP`), **автообновление в 1 клик** с прогресс-баром и доперевод модальных окон на русский.

## 1.5.0

- Fixed **Copy `chrome://password-manager/settings`** button in the Import panel using Electron's native `clipboard.writeText` IPC.
- Added automatic **favicon hydration** (`fetchFavicon` IPC + `hydrateFavicons`) for imported Top Sites, shortcuts, and open tabs, persisted into the profile.
- Redesigned the Windows installer (`installer/Program.cs`) modeled on `ESLL-WinHealthAudit`: borderless dark Cirra window, custom toggles, embedded `Cirra-Windows-x64.zip` extraction with background progress bar, automatic Update detection, shortcuts, Windows Uninstall registration, and silent CLI flags (`/S`, `/UPDATE`, `/D=...`).

Исправлена кнопка копирования `chrome://password-manager/settings` в переносе данных (теперь через нативный IPC `clipboard.writeText`). Добавлена автоматическая загрузка **фавиконов** для перенесённых частых сайтов, ярлыков и открытых вкладок (с кэшированием в профиль). Полностью переработан визуальный установщик Windows (`installer/Program.cs`) по образцу `ESLL-WinHealthAudit`: безрамочное тёмное окно в стиле Cirra, кастомные переключатели, плавный прогресс-бар в фоновом потоке, автоопределение установленной версии (режим «Update / Обновить»), ярлыки, регистрация в системе и тихие флаги (`/S`, `/UPDATE`, `/D=...`).

## 1.4.0

- Automatic 1-click import of Chromium **open tabs** (`Sessions/Tabs_*` / `Session_*`) and **Top Sites** shortcuts for the Home page alongside bookmarks, history, extensions, and settings.
- Interactive **drag-and-drop CSV zone** for importing passwords into the encrypted Vault, plus a 1-click button to copy `chrome://password-manager/settings` for quick export.

Автоматический перенос **открытых вкладок** (`Sessions/Tabs_*` / `Session_*`) и **частых сайтов (`Top Sites`)** на главную в 1 клик вместе с закладками, историей, расширениями и настройками. Интерактивная **drag-and-drop зона** для импорта паролей из CSV в зашифрованное хранилище и кнопка копирования `chrome://password-manager/settings` для быстрого экспорта.

## 1.3.0

- Full Russian and English UI localization (`src/i18n.ts`) automatically following the OS language (`ru-RU` switches the entire interface, sidebar, toolbar, Home, Settings, Extensions, Import, Weather, and prompts to Russian).
- GitHub update checker with a floating **New version available** banner (Download / Later / Skip) and a manual **Check for updates** button in Settings.
- Full browser migration: Chromium **browsing history** import (`History` SQLite database via safe temp copy), **passwords CSV import** into the encrypted Vault (Chrome/Edge/Brave/Yandex/Firefox exports), bookmarks, extensions, and settings — plus a non-blocking first-run onboarding prompt to import data.
- Branded installers with built-in update mode: custom Cirra artwork for Inno Setup `Cirra-Setup-x64.exe` (streamlined wizard, auto-detects existing install, closes running instances, preserves all profile data) and a branded `Cirra-macOS-arm64.dmg` with drag-to-Applications layout.

Полная русская и английская локализация интерфейса (`src/i18n.ts`), автоматически следующая языку ОС (на русской Windows/macOS весь интерфейс переключается на русский). Проверка обновлений на GitHub с плашкой «Доступна новая версия» (Скачать / Позже / Пропустить) и кнопкой ручной проверки в настройках. Расширенный перенос данных: импорт **истории посещений** из Chromium (`History` SQLite через безопасную копию), **импорт паролей из CSV** в зашифрованное хранилище (экспорт Chrome/Edge/Brave/Яндекс/Firefox), закладки, расширения и настройки — плюс ненавязчивая плашка при первом запуске. Брендированные установщики с режимом обновления: графика Cirra для `Cirra-Setup-x64.exe` (автоопределение установленной версии, корректное закрытие процессов, сохранение всего профиля) и оформленный `Cirra-macOS-arm64.dmg`.

## 1.2.0

- Clean standard Chrome `User-Agent` (strips `Cirra/` and `Electron/` tokens) and weighted OS `Accept-Language` header to prevent first-search CAPTCHAs, plus a search engine picker directly on the Home search bar (including Yandex).
- Automatic OS locale, language, timezone, 12/24-hour clock, and temperature unit defaults with a `Follow OS language and regional format` toggle and an on-demand **Detect my location** button for Weather.
- Non-blocking floating prompt on startup when Cirra is not the default browser, plus cross-platform default-browser registration for Windows and macOS.
- Instant address-bar auto-focus and selection when opening a new tab (`+`, `Ctrl+T` / `Cmd+T`, `Ctrl+L` / `Cmd+L`).
- Redesigned Extensions manager with icons, manifest descriptions, versions, search filter, enabled counter, toolbar pinning, popup windows positioned near the top-right edge, and a single confirmation dialog when bulk-importing extensions.
- VPN / FixNet compatibility (`--disable-quic` enabled by default with a Settings toggle, explicit `system` proxy mode), system route indicator, load-stall detection, and **Open without extensions** recovery mode.
- Cross-platform macOS and Windows support via a pure-Node fallback worker (`desktop/core-fallback.cjs`) when `cirra-core.exe` is not present.

Чистый стандартный `User-Agent` Chrome (без токенов `Cirra/` и `Electron/`) и приоритетный `Accept-Language` из ОС для устранения CAPTCHA на первом запросе, а также переключатель поисковика прямо на главной (включая Yandex). Автоматическое подтягивание языка, часового пояса, формата времени (12/24 ч) и единиц температуры из ОС с переключателем и кнопкой **Detect my location** для погоды. Неблокирующее всплывающее окно при старте, если Cirra не браузер по умолчанию, и регистрация на Windows и macOS. Мгновенный автофокус адресной строки при открытии новой вкладки (`+`, `Ctrl+T` / `Cmd+T`, `Ctrl+L` / `Cmd+L`). Обновлённый менеджер расширений с иконками, описаниями, версиями, поиском, счётчиком, закреплением на панели, popup-окнами и одним подтверждением на весь импортируемый набор. Совместимость с VPN / FixNet (`--disable-quic` по умолчанию с переключателем в настройках, системный режим прокси), индикатор системного маршрута, определение зависшей загрузки и режим **Open without extensions**. Кроссплатформенная поддержка macOS и Windows через Node fallback (`desktop/core-fallback.cjs`) при отсутствии `cirra-core.exe`.

## 1.1.0 · Orbit

- New transparent Cirra symbol and lowercase wordmark. ASCII startup motion, live clock, second scale and violet night palette.
- Rust worker for storage, encrypted records, manifest inspection, migration, memory policy and Windows registration.
- Profile and extension import, tab sleep controls and Windows default web browser settings.
- Remaining limits include partial Chromium extension and popup compatibility, manual updates, manual password entry, and URL-based reload of unloaded pages.

Новый знак Cirra без подложки, строчное начертание, символьная заставка, часы со шкалой секунд и фиолетовая ночная палитра. В Rust перенесены хранение данных, работа с зашифрованными записями, манифестами, импортом, отбором вкладок и регистрацией в Windows. Появились перенос профиля и расширений, выгрузка вкладок и выбор браузера по умолчанию. Поддержка API расширений и всплывающих окон частичная. Обновления и ввод паролей ручные. Выгруженные страницы открываются заново по адресу.

## 1.0.0 · Cloudscape

Initial Windows browser with Spaces, six environments, tabs, library, history, downloads, permissions, Vault, weather and private windows.

Первая сборка для Windows с пространствами, шестью окружениями, вкладками, библиотекой, историей, загрузками, разрешениями, хранилищем, погодой и приватными окнами.
