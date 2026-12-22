# Cirra 1.1 · User guide / Руководство

## English

[Edge migration guide](docs/migration.md)

**Move in.** In Settings → General → Import from another browser choose Chrome, Edge, Brave, Chromium, Opera, Opera GX, Vivaldi or Yandex Browser if detected. Alternatively, select a profile directory containing Preferences, Bookmarks or Extensions. Closing the source browser first helps ensure it has flushed recent changes. Review the counts and select the categories. New bookmark URLs are added to the current Space. Matching global preferences can replace homepage, language, startup behavior, search engine and download prompts. Search-provider recognition depends on what the source saved. Selected extensions are copied locally. Check every permission prompt. Imported code can access sites and receives no automatic updates. Incompatible, cancelled or unsupported items are reported. The source folder stays untouched. To import a bookmark HTML file choose Library → Import.

**Make Cirra your default.** Place the extracted folder where you want to keep it. In the packaged app click Settings → General → Set as default browser in Windows. Choose Cirra in Windows Settings for HTTP and HTTPS. You can change these associations again in Windows. If you move the folder, register the new location. Local HTML file associations are outside this release.

**Use less memory.** Balanced targets three live web pages and ten minutes of inactivity. Maximum targets two and one minute. Off stops automatic sleep. Sleep inactive tabs releases eligible pages immediately. The cap applies across Spaces within that window. Active, pinned, audible, loading and edited tabs can keep more pages alive. Tabs with media permissions are protected and active downloads pause sleep. A sleeping tab reloads its address when selected. Page state, navigation stacks and unsaved work can be lost. Pin important work. The displayed memory figure sums Electron private bytes across the app and excludes the separate Rust worker.

**Personalize.** Click the preview in the lower left to switch backgrounds or tint an environment. The moon toggles night colors. Right-click a shortcut to rename, regroup, change the icon or delete it. Drag tabs, shortcuts, bookmarks and Spaces to reorder. Press any key or click to skip the startup sequence. Animations respect reduced motion.

**Data.** The regular profile lives under `%APPDATA%\Cirra`. Preferences, links, history, usage, extension metadata and download records are readable to your Windows account. Vault uses Electron safeStorage for manually saved passwords. There is no autofill. Copy puts plaintext on the system clipboard. Private windows use fresh memory partitions. Downloads saved to disk and network activity remain outside that boundary. History and Insights are separate. Clear them independently. The date and web language control does not translate the English interface.

## Русский

[Подробная инструкция по переезду из Edge](docs/migration.md)

**Перенос данных.** Откройте Settings → General → Import from another browser. Выберите обнаруженный профиль Chrome, Edge, Brave, Chromium, Opera, Opera GX, Vivaldi или Яндекс Браузера. Можно вручную указать папку профиля с Preferences, Bookmarks или Extensions. Перед переносом лучше закрыть исходный браузер, чтобы он сохранил последние изменения. Новые адреса появятся в закладках текущего пространства. По выбору заменяются найденные общие параметры — домашняя страница, язык, восстановление вкладок, поисковик и запрос пути загрузки. Распознавание зависит от формата профиля. Расширения копируются локально и не обновляются автоматически. Проверьте разрешения каждого расширения. Пропущенные и несовместимые элементы отображаются в отчёте. Исходная папка остаётся без изменений. HTML-файл закладок можно загрузить через Library → Import.

**Браузер по умолчанию.** Сначала выберите постоянную папку для распакованной сборки. В Cirra.exe нажмите Settings → General → Set as default browser in Windows. Выберите Cirra в настройках Windows для HTTP и HTTPS. Изменить выбор можно там же. При перемещении папки повторите регистрацию. Привязка локальных HTML-файлов пока не предусмотрена.

**Память.** Balanced оставляет до трёх активных веб-страниц и выгружает вкладки после десяти минут бездействия. Maximum — до двух страниц и одной минуты. Off отключает автоматику. Кнопка Sleep inactive tabs запускает выгрузку вручную. Ограничение относится ко всем пространствам окна. Текущие, закреплённые, звучащие, загружаемые и отредактированные вкладки могут превышать лимит. При разрешённом доступе к камере или микрофону страница защищена, во время скачивания выгрузка приостанавливается. При возвращении загружается URL. Чтобы сохранить важные формы и состояние страницы, закрепите вкладку. В настройках отображается частная память процессов Electron без отдельного процесса Rust.

**Оформление.** Нажмите на миниатюру слева внизу для выбора темы или оттенка. Значок луны меняет ночное оформление. Контекстное меню ярлыка позволяет изменить адрес, название, группу или значок. Перетаскивайте ярлыки, вкладки, закладки и пространства. Заставку можно пропустить кликом или клавишей. Системное ограничение анимации учитывается.

**Данные.** Обычный профиль хранится в `%APPDATA%\Cirra`. Записи об адресах, посещениях, настройках, расширениях, загрузках и статистике доступны вашей учётной записи Windows. Vault шифрует вручную сохранённые пароли через safeStorage. Автозаполнения нет. При копировании пароль попадает в системный буфер обмена. Приватные окна используют временные разделы в памяти. Скачанные файлы и обращения к сайтам сохраняют обычное поведение. История и статистика очищаются отдельно. Настройка языка влияет на даты и запросы к сайтам. Интерфейс остаётся английским.

## Shortcuts / Горячие клавиши

| Keys | English | Русский |
|---|---|---|
| Ctrl+L | Address | Адресная строка |
| Ctrl+T / Ctrl+W | New / close tab | Новая вкладка / закрыть |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous tab | Следующая / предыдущая |
| Ctrl+D | Bookmark | Закладка |
| Ctrl+H / Ctrl+J | History / Downloads | История / Загрузки |
| Ctrl+Shift+N | Private window | Приватное окно |
| Alt+Left / Alt+Right | Back / forward | Назад / вперёд |
| F5 / F11 | Reload / fullscreen | Обновление / полный экран |

Weather and geocoding / Погода и поиск городов — [Open-Meteo](https://open-meteo.com/) and [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). City queries and selected coordinates go to Open-Meteo. The widget refreshes every 15 minutes while Home is visible. Поисковые запросы города и выбранные координаты передаются Open-Meteo. Во время показа главной страницы данные обновляются каждые 15 минут.
