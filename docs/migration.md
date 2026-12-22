# Переезд из Microsoft Edge · Moving from Microsoft Edge

## Русский

1. **Выберите пространство Cirra.** Откройте настройки → Общие → Перенести данные из другого браузера. Здесь можно сохранить резервную копию настроек, закладок и вкладок Cirra. Хранилище паролей и данные сайтов в неё не входят.
2. **Проверьте профиль Edge.** Если их несколько, откройте `edge://version` в нужном профиле и запомните путь. Закройте Edge, чтобы он сохранил файлы сеанса. В Cirra выберите профиль или укажите его папку, например `Default` или `Profile 1`.
3. **Выберите данные.** Проверьте числа рядом с категориями. Выбирайте общие настройки по отдельности. Язык из Edge отключает следование языку ОС. Страницы запуска связаны с отключением восстановления предыдущего сеанса. Масштаб применяется ко всем пространствам. Уже заданный в Cirra масштаб сохраняется.
4. **Проверьте доступ сайтов.** Разрешения уведомлений и геолокации для отдельных HTTPS-сайтов по умолчанию не отмечены. Включайте только нужные правила. Проверяйте доступ расширений к сайтам перед загрузкой. Копии расширений нужно обновлять вручную. Совместимость с API Edge ограничена.
5. **Нажмите «Перенести выбранное».** Сверьте результат. Избранное появится в библиотеке, ссылки из доступных локальных коллекций — в разделе коллекций. Вкладки добавляются в фоне. При отключённом восстановлении они не сохранятся после перезапуска. В случае предупреждения о блокировке файла закройте Edge и выберите профиль заново.

### Пароли

В Edge нажмите Alt + F, перейдите к паролям и выберите экспорт в CSV. В Cirra откройте вкладку «Пароли» и выберите или перетащите файл. Проверьте результат в хранилище и удалите открытый CSV. Уже существующие пары сайта и логина не заменяются. [Инструкция Microsoft](https://support.microsoft.com/en-au/edge/export-passwords-in-microsoft-edge).

### Язык и тема сайтов

В Cirra выберите «Cookie сайтов» → Edge-Preferences, чтобы открыть папку комплектного помощника. В Edge откройте `edge://extensions`, включите режим разработчика, нажмите «Загрузить распакованное расширение» и выберите эту папку. На нужном HTTPS-сайте нажмите значок помощника и проверьте параметры. Сохраните JSON, откройте его в Cirra, проверьте домен и подтвердите перенос. Повторите на других сайтах. После переноса можно удалить помощник и вернуть прежний режим разработчика.

Помощник работает по нажатию только для открытой страницы. Он проверяет фиксированные имена настроек через Cookie Store и сохраняет локальный файл. Подходят только постоянные настройки языка и оформления с путём `/`. Cirra также принимает совместимые JSON и Netscape TXT, пропускает существующие cookie и ограничивает новые точным доменом и HTTPS. Если сайт хранит настройки в учётной записи или в другом формате, войдите на сайт и используйте его синхронизацию.

### Границы переноса

- История содержит до 3 000 уникальных адресов с учётом уже сохранённых в пространстве. Для открытых вкладок берутся до 500 записей последнего читаемого сеанса, для частых сайтов до 24 ссылок, для страниц запуска до 30. Одинаковые адреса открытых вкладок объединяются. Одинаковые закладки в разных папках сохраняются.
- Не копируются сеансы входа, токены, ключи доступа, карты, данные форм, локальные базы сайтов и внутренние хранилища расширений. [Параметры защиты локальных данных Edge](https://learn.microsoft.com/deployedge/microsoft-edge-browser-policies/applicationboundencryptionenabled) не меняются. После входа восстановите прогресс игр, документы и настройки расширений через облако или штатный экспорт конкретного приложения.
- Сохранённые в интернете коллекции без локальных данных и неподдерживаемые форматы могут отсутствовать. Добавьте нужные страницы в избранное Edge или перенесите HTML через библиотеку.

## English

Open **Settings → General → Import from another browser** in the destination Space. Back up Cirra settings and tabs first if desired. The backup excludes credentials and site data. Check the source profile path at `edge://version`, close Edge, then select that profile or its folder in Cirra.

Review the category counts. Bookmarks keep their folder paths. Local collection links go to Collections. Tabs are restored in the background with recognized groups and pins. Enable session restore to keep them across restarts. Choosing startup pages turns off session restore. Language, preferences and zoom are global. Existing zoom values are preserved. Choosing a language disables the OS language override. Review individual HTTPS notification and location rules and extension permissions. Local extension copies require manual updates and compatibility varies. Check the report for skipped items. Close Edge and rescan if files were locked.

**Passwords.** Use [Edge’s CSV export](https://support.microsoft.com/en-au/edge/export-passwords-in-microsoft-edge) and choose or drop the file under Passwords. Check the vault and delete the plaintext CSV. Existing site and username pairs are kept.

**Site preferences.** Open Site cookies → Edge-Preferences to locate the included helper. In Edge open `edge://extensions`, enable developer mode and load that unpacked folder. Click the helper on an HTTPS page, review preferences and save JSON. In Cirra select the file, check the domain and confirm. Repeat for other sites. Remove the helper and restore your previous developer mode setting when finished.

The helper checks fixed appearance and language names on the current site on click. Only persistent root-path preferences are supported. Compatible JSON and Netscape TXT files also work. Imports use HTTPS and exact hosts, skip existing cookies and exclude session cookies. Login sessions, tokens, passkeys, payment cards, form data, web databases and private extension data are excluded. Sign in again and use the website or extension’s sync or own import feature for saves.

**Limits.** Up to 3,000 unique history addresses per Space, 500 session tabs, 24 frequent sites, 30 startup pages and 5,000 local collection links. Duplicate tab URLs are merged. Unsupported formats or cloud-only collections may be absent. Save these to favorites in Edge or import exported HTML through Library.
