## Вход через Google и обновления Windows

**Сборка Windows без цифровой подписи.** Установщик, Cirra.exe и cirra-core.exe не подписаны издателем. Windows может показать SmartScreen или «Неизвестный издатель». Не отключайте защиту. SHA256SUMS.txt позволяет проверить совпадение файлов, но не подтверждает личность издателя.

- При переходе на accounts.google.com нажмите «Вход через Google». Для остальных HTTPS-сайтов откройте меню → «Открыть сайт в другом браузере».
- В Windows Cirra покажет домен и предложит открыть главную страницу в Microsoft Edge. Начните вход заново. Сеанс остаётся в Edge. Переноса cookie, ссылок OAuth, параметров и кодов входа нет.
- Начиная с 2.1.1 обновления проверяются по размеру и SHA-256 файла из актуального релиза. Установщик Windows не стартует автоматически без действительных совпадающих подписей издателя у текущей версии и обновления.

## Google sign-in and Windows updates

**Unsigned Windows build.** The installer, Cirra.exe and cirra-core.exe have no publisher signature. Windows may show SmartScreen or Unknown publisher. Keep system protection enabled. Checksums verify file integrity only.

- Use Google sign-in on accounts.google.com, or choose Open site in another browser from the menu on an HTTPS page.
- Review the origin, open the homepage in Microsoft Edge on Windows and start sign-in again there. The session stays in Edge. No OAuth link, query, sign-in code or cookie is forwarded.
- Starting with this version, updates must match the published release size and SHA-256. Automatic installer launch on Windows requires valid matching publisher signatures on both the installed browser and the new installer.
