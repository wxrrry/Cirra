# Contributing / Участие

Start with a focused issue or pull request. Use a disposable profile for development. Keep runtime permissions narrow. Include a regression test for behavior changes and screenshots of both appearances for visual changes. Do not commit generated profiles, personal data or runtime binaries. Code contributions use MIT. See [BRAND.md](BRAND.md) for graphics.

Начните с задачи или небольшого pull request. Работайте с тестовым профилем. Сохраняйте минимальные разрешения. Добавьте тест для изменённого поведения и снимки обеих тем для визуальных изменений. Не публикуйте данные профиля, личную информацию и бинарные файлы среды. Код принимается под MIT. Для графики действуют [отдельные условия](BRAND.md).

```powershell
npm ci
cargo fmt --manifest-path native/Cargo.toml -- --check
cargo test --locked --manifest-path native/Cargo.toml
npm test
npm run package
node tests/package.cjs
```

The desktop checks create disposable folders in the checkout. Live checks contact example.com and Open-Meteo. The search test sends a fixed test query to Google. Regenerate branding with `node brand.cjs` and environments with `node art.cjs`.

Тесты создают отдельные папки в рабочем каталоге. Сетевые проверки обращаются к example.com и Open-Meteo. Проверка поиска отправляет фиксированный тестовый запрос Google. Для сборки логотипов используйте `node brand.cjs`, окружений — `node art.cjs`.
