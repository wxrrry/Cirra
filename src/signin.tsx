import React from 'react';
import { ExternalLink, Copy, ShieldCheck } from 'lucide-react';
import { active, api, ui, panel } from './store';
import { lang } from './i18n';
const text = (ru: string, en: string) => (lang() === 'ru' ? ru : en);
export function LoginShortcut({ menu = false }: { menu?: boolean }) {
  const tab = active(),
    r = ui.runtime[tab.id];
  if (!tab.url || tab.home || !r?.loginSource || (!menu && !r.googleSignIn)) return null;
  const label = menu
    ? text('Открыть сайт в другом браузере', 'Open site in another browser')
    : text('Вход через Google', 'Google sign-in');
  return (
    <button
      type="button"
      className={menu ? 'entry' : 'addr-pill row account-link'}
      title={label}
      onClick={() => panel('SignIn')}
    >
      <ExternalLink size={15} />
      {label}
    </button>
  );
}
export function SignIn() {
  const tab = active(),
    r = ui.runtime[tab.id],
    origin = r?.loginSource;
  const [error, setError] = React.useState(false),
    [copied, setCopied] = React.useState(false);
  const edge = ui.system?.platform === 'win32';
  if (!origin)
    return (
      <p>
        {text(
          'Страница изменилась. Откройте меню заново.',
          'The page has changed. Open the menu again.',
        )}
      </p>
    );
  return (
    <>
      <div className="account-origin">
        <ShieldCheck size={19} />
        <strong>{origin}</strong>
      </div>
      {r.googleSignIn && (
        <p>
          {text(
            'Google может отклонить вход из встроенного браузера. Откройте сайт в другом браузере и начните вход заново.',
            'Google may block sign-in in embedded browsers. Open the site in another browser and restart sign-in.',
          )}
        </p>
      )}
      <p>
        {text(
          'Откроется главная страница сайта. Параметры входа и cookie не передаются. Вы останетесь авторизованы только в другом браузере.',
          'Only the site homepage will open. No sign-in parameters or cookies are shared. You will be signed in only in the other browser.',
        )}
      </p>
      {ui.private && (
        <small>
          {text(
            'Другой браузер может записать этот визит в историю.',
            'The other browser may record this visit in its history.',
          )}
        </small>
      )}
      <button
        type="button"
        className="primary"
        onClick={async () => {
          try {
            await api('openSite', tab.id, origin);
            panel('');
          } catch {
            setError(true);
          }
        }}
      >
        <ExternalLink size={16} />
        {edge
          ? text('Открыть в Microsoft Edge', 'Open in Microsoft Edge')
          : text('Открыть в системном браузере', 'Open in default browser')}
      </button>
      <button
        type="button"
        className="chip"
        onClick={async () => {
          try {
            setCopied(!!(await api('copy', origin + '/')));
          } catch {
            setError(true);
          }
        }}
      >
        <Copy size={15} />
        {copied
          ? text('Адрес скопирован', 'Copied')
          : text('Скопировать адрес сайта', 'Copy site address')}
      </button>
      {error && (
        <small role="alert">
          {text(
            'Не удалось открыть сайт. Скопируйте адрес и вставьте его в другой браузер.',
            'Could not open the site. Copy the address into another browser.',
          )}
        </small>
      )}
    </>
  );
}
