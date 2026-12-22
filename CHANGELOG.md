# Changes / Изменения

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
