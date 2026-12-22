const ru = chrome.i18n.getUILanguage().startsWith('ru');
const text = (a, b) => (ru ? a : b);
const el = (s) => document.querySelector(s);
el('h2').textContent = text('Оформление сайта', 'Site appearance');
el('p').textContent = text(
  'Проверить только язык и тему текущего HTTPS-сайта. Файл останется на компьютере.',
  'Check only the language and theme of the current HTTPS site. The file stays on this device.',
);
const button = el('button'),
  statusLine = el('[role=status]'),
  link = el('a');
button.textContent = text('Проверить настройки', 'Check settings');
button.onclick = async () => {
  button.disabled = true;
  if (link.href) URL.revokeObjectURL(link.href);
  link.hidden = true;
  try {
    const [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
    if (tab.incognito || !tab.url?.startsWith('https://')) throw Error();
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        // Fixed public appearance preferences only. No cookie enumeration, login data or network requests.
        const out = [];
        for (const name of [
          'theme',
          'color_theme',
          'color-scheme',
          'color_mode',
          'dark_mode',
          'darkmode',
          'appearance',
          'mode',
          'lang',
          'language',
          'locale',
          'ui_lang',
          'site_language',
          'i18next',
        ]) {
          const pref = await cookieStore.get(name);
          if (!pref || !pref.expires || pref.partitioned || pref.path !== '/') continue;
          const valid = ['lang', 'language', 'locale', 'ui_lang', 'site_language', 'i18next'].includes(
            name,
          )
            ? /^[a-z]{2,3}([_-][a-z]{2,4}){0,2}$/i
            : /^(?:dark|light|auto|system|black|white|default|contrast|true|false|0|1)$/i;
          if (valid.test(pref.value))
            out.push({
              name,
              value: pref.value,
              domain: location.hostname,
              expirationDate: pref.expires / 1000,
              sameSite: pref.sameSite,
            });
        }
        return out;
      },
    });
    if (!result.length) {
      statusLine.textContent = text(
        'Подходящих настроек нет. Сайт может хранить их в аккаунте.',
        'No supported preferences. This site may store them in your account.',
      );
      return;
    }
    statusLine.textContent = result[0].domain + ' · ' + result.map((v) => v.name).join(', ');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ cookies: result })], { type: 'application/json' }),
    );
    link.download = 'Cirra-' + result[0].domain + '.json';
    link.textContent = text('Сохранить JSON', 'Save JSON');
    link.hidden = false;
  } catch {
    statusLine.textContent = text(
      'Откройте обычную страницу HTTPS в Edge.',
      'Open a regular HTTPS tab in Edge.',
    );
  } finally {
    button.disabled = false;
  }
};
