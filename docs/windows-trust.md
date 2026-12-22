# Cirra • Windows и вход через Google / Windows and Google sign-in

## Что меняется в 2.1.1

Выпуск Windows 2.1.1 без подписи издателя. SmartScreen учитывает репутацию файла и издателя. Даже новая подписанная версия может вызвать предупреждение. При сообщении о конкретной угрозе не запускайте файл. [Как работает SmartScreen](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation).

При отказе Google нажмите «Вход через Google» рядом с адресом либо вернитесь к нужному сайту и выберите в меню «Открыть сайт в другом браузере». Проверьте домен. В Windows откроется домашняя страница в Edge. Заново выберите вход на этом сайте. Если Edge недоступен, скопируйте адрес кнопкой в этом же окне и откройте его в поддерживаемом браузере.

Это отдельный сеанс. Cirra передаёт только HTTPS-адрес сайта без пути, параметров и фрагмента. При сложной цепочке переадресаций может быть показан домен посредника. В этом случае откройте меню на исходном сайте. Если использовалось приватное окно, учтите, что Edge может сохранить историю. Вход в Edge не авторизует сайт в Cirra. [Ограничения Google](https://support.google.com/accounts/answer/7675428?hl=ru) и [правила OAuth для встроенных приложений](https://developers.google.com/identity/protocols/oauth2/policies).

При установке обновлений из Cirra 2.1.1 браузер заново запрашивает метаданные последнего выпуска у GitHub. URL, размер и SHA-256 должны совпасть. SHA-256 из того же источника проверяет целостность, но не устанавливает личность издателя. Для автоматического запуска Windows необходимы действующие подписи текущего браузера и нового установщика с тем же издателем и отметка времени установщика. При отсутствии такого подтверждения Cirra показывает файл в папке. Обновлятор старых версий остаётся прежним.

## Подготовка подписи / Signing configuration

У выпуска 2.1.1 нет сертификата. Для будущих выпусков подготовлен Microsoft Artifact Signing с проверкой подписей через Authenticode. Не добавляйте закрытые ключи или файлы сертификатов в репозиторий. Параметры ниже задаются в GitHub Actions → Variables после оформления доверенного профиля издателя. Включайте подпись только для нового тега.

1. Complete identity validation and create a **Public Trust** profile following the [Microsoft Artifact Signing setup](https://learn.microsoft.com/azure/artifact-signing/quickstart). Assign the signing identity the **Artifact Signing Certificate Profile Signer** role scoped to the intended profile.
2. Configure [Azure login with GitHub OIDC](https://github.com/Azure/login#login-with-openid-connect-oidc-recommended). Restrict federation to approved release tag refs for this repository. Do not authorize pull requests or untrusted branches. Protect release tags and review the workflow before issuing the tag.
3. Set repository variables (no PFX, private key or client secret is needed).

| Variable | Value |
|---|---|
| AZURE_CLIENT_ID | Federated application client ID |
| AZURE_TENANT_ID | Microsoft Entra tenant |
| AZURE_SUBSCRIPTION_ID | Subscription containing the signing account |
| CIRRA_SIGN_ENDPOINT | Regional service endpoint from the account |
| CIRRA_SIGN_ACCOUNT | Signing account name |
| CIRRA_SIGN_PROFILE | Certificate profile name |
| CIRRA_PUBLISHER | Exact Authenticode SignerCertificate.Subject for the approved identity |
| CIRRA_SIGN_WINDOWS | Set to `true` for signed releases after configuring the above |

4. The Windows job signs Cirra.exe and resources/cirra-core.exe before creating the ZIP. It embeds the ZIP into the installer, signs the final installer, then checks every signature, the subject and timestamp. The [Azure signing action](https://github.com/Azure/artifact-signing-action) uses SHA-256 with RFC 3161 timestamps. An invalid policy, missing signing configuration with signing enabled, or failed verification stops the Windows release.
5. For an independent check, place the extracted payload under `release/Cirra` and the installer in `artifacts`. Run `./installer/Verify-Signatures.ps1 -IncludeInstaller -ExpectedSubject 'the exact approved Subject'` in PowerShell. A successful cloud signing run still needs to be verified after onboarding.

## Using the Windows release

The 2.1.1 installer, browser executable and Rust worker are unsigned. Keep SmartScreen enabled. Windows may show an unknown publisher warning. Checksums cover integrity, not publisher identity. Starting with 2.1.1, the Windows updater only auto-launches a matching, timestamped installer when both installed and downloaded binaries have valid matching publisher signatures.

If Google declines sign-in in Cirra, choose **Google sign-in** near the address bar or **Open site in another browser** in the menu on the original HTTPS site. Review the origin, open the homepage in Microsoft Edge and restart sign-in. If the origin is an intermediary, go back to the original website and use its menu. No OAuth URL or cookies are transferred. The other browser owns the entire session, including its browsing history.
