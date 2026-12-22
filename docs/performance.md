# Memory / Память

One Windows x64 test run per build, using the same machine and local HTTP fixture. Values are MiB. This is a process memory snapshot, not an estimate of memory use on every website.

Один прогон каждой сборки на одном компьютере с Windows x64. Во всех вкладках загружалась одна и та же локальная тестовая страница по разным URL. Все значения в МиБ. Результат зависит от сайтов, расширений, графики и момента измерения.

| State / Сценарий | Electron processes / Процессы | Electron private | Rust private | Combined private / Всего | Electron working sets |
|---|---:|---:|---:|---:|---:|
| 1.0 Home / Главная | 4 | 219 | — | 219 | 362 |
| 1.1 Home / Главная | 4 | 277 | 0.84 | 278 | 424 |
| 1.0 Ten open / 10 вкладок | 14 | 706 | — | 706 | 1528 |
| 1.1 Balanced / 10 вкладок | 7 | 493 | 0.88 | 494 | 786 |
| 1.1 Manual sleep / Ручная выгрузка | 5 | 409 | 0.88 | 410 | 577 |

**Result.** With ten tabs, Balanced used about 30% less private memory. Sleeping all eligible tabs manually used about 42% less than 1.0. Home used about 59 MiB more. Reopening the first page after sleep succeeded. Savings come primarily from closing idle page renderers. No isolated speedup from Rust has been established.

**Результат.** При десяти вкладках Balanced сократил частную память примерно на 30%, ручная выгрузка — на 42% относительно 1.0. На главной потребление выросло примерно на 59 МиБ. Первая вкладка успешно загрузилась повторно. Основное снижение связано с освобождением процессов страниц. Отдельный эффект Rust на скорость не измерялся.

## Reproduce / Повторить

```powershell
npm ci
npm run package
node tests/memory.cjs release/Cirra/Cirra.exe --sleep
```

For a baseline, supply the path to the v1.0.0 executable and omit `--sleep`. The test uses a fresh directory, a 1440 × 900 requested window, a five-second wait before each reading and ten documents with 4,000 repeated text fragments. Electron private bytes and Windows PrivatePageCount are summed for the combined column. Summed working sets may double count shared pages. The separate Rust process is excluded from that last column. This benchmark does not measure leaks during long sessions.

Для сравнения передайте путь к Cirra.exe версии 1.0 без параметра `--sleep`. Тест использует чистый профиль, окно 1440 × 900, пятисекундную паузу перед измерением и десять страниц с 4000 повторений фрагмента текста. Итог складывается из частной памяти Electron и Windows PrivatePageCount для Rust. Рабочие наборы могут повторно учитывать общие страницы. Последний столбец не включает Rust. Для оценки утечек во время долгой работы потребуется отдельное длительное наблюдение.
