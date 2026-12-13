/* Экран входа для сайта приложений.
   Пароль никуда не отправляется и не хранится: из него выводится имя файла каталога
   (PBKDF2-SHA256, 200000 итераций, 16 байт). Файл с каталогом существует на сайте
   только под этим именем, поэтому без пароля данных нет — их невозможно даже найти.

   Подключение (перед app-store.js):
     <script src="gate.js" data-catalog="catalog.json"></script>

   Что даёт:
   - спрашивает пароль один раз, потом помечает устройство доверенным (localStorage);
   - отдаёт странице адрес каталога через window.GATE_READY (промис) и window.CATALOG_URL;
   - страницы установки (/i/) его не подключают — по ссылке гости ставят без пароля.
*/
(function () {
  'use strict';

  var SALT = 'amroque-gate-2026';   // меняется вместе с пересборкой имён файлов
  var ITER = 200000;                // столько же, сколько при генерации имён
  var BITS = 128;
  var STORE = 'amroque.gate.v1';
  var TTL_DAYS = 365;               // сколько устройство помнит вход
  var CSS_ID = 'gate-css';
  var FORGET_ID = 'gate-forget';

  var ME = document.currentScript;
  var NAME = (ME && ME.getAttribute('data-catalog')) || 'catalog.json';

  var resolveGate;
  window.GATE_READY = new Promise(function (res) { resolveGate = res; });

  var css = [
    '.gate{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;',
    'padding:24px 16px;background:#eef2f8;overflow:auto;',
    'font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#111827}',
    '.gate__card{width:100%;max-width:380px;background:#fff;border-radius:22px;padding:26px 22px 20px;box-shadow:0 14px 40px rgba(15,23,42,.12)}',
    '.gate__lock{font-size:34px;line-height:1;text-align:center;margin:0 0 10px}',
    '.gate__title{font-size:1.15rem;font-weight:700;text-align:center;margin:0 0 6px}',
    '.gate__note{font-size:.87rem;color:#6b7280;text-align:center;margin:0 0 16px}',
    '.gate__input{width:100%;box-sizing:border-box;padding:13px 14px;font-size:1.05rem;border:1px solid #e5e7eb;',
    'border-radius:12px;background:#f9fafb;color:inherit}',
    '.gate__row{display:flex;align-items:center;gap:8px;margin:12px 0 0;font-size:.86rem;color:#6b7280}',
    '.gate__btn{width:100%;margin-top:14px;border:0;border-radius:12px;padding:14px;font-size:1rem;font-weight:600;',
    'background:#2563eb;color:#fff;cursor:pointer}',
    '.gate__btn:disabled{opacity:.6}',
    '.gate__err{min-height:1.2em;margin:10px 0 0;font-size:.86rem;color:#dc2626;text-align:center}',
    '.gate__forget{position:fixed;left:0;right:0;bottom:10px;text-align:center;font-size:.78rem;color:#9ca3af;z-index:2147483001}',
    '.gate__forget a{color:inherit}',
    '@media (prefers-color-scheme:dark){',
    '.gate{background:#070a14;color:#f3f4f6}',
    '.gate__card{background:#111827;box-shadow:none}',
    '.gate__input{background:#1f2937;border-color:#374151}',
    '}'
  ].join('');

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    var s = document.createElement('style');
    s.id = CSS_ID;
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  function hex(buf) {
    var v = new Uint8Array(buf), s = '', i;
    for (i = 0; i < v.length; i++) s += (v[i] < 16 ? '0' : '') + v[i].toString(16);
    return s;
  }

  function derive(pwd) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pwd), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) {
        return crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: enc.encode(SALT), iterations: ITER, hash: 'SHA-256' }, k, BITS);
      })
      .then(hex);
  }

  // Адрес каталога для этой страницы: тот же относительный путь, что был раньше,
  // но с префиксом, который выводится из пароля.
  function urlFor(prefix) { return prefix + '.' + NAME; }

  function exists(prefix) {
    return fetch(urlFor(prefix), { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { return r.ok; })
      .catch(function () { return false; });
  }

  function read() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE) || 'null');
      return (o && o.p && o.u > Date.now()) ? o : null;
    } catch (e) { return null; }
  }
  function save(prefix) {
    try { localStorage.setItem(STORE, JSON.stringify({ p: prefix, u: Date.now() + TTL_DAYS * 86400000 })); } catch (e) {}
  }
  function forget() {
    try { localStorage.removeItem(STORE); } catch (e) {}
  }

  function unlock(prefix) {
    window.CATALOG_URL = urlFor(prefix);
    window.CATALOG_PREFIX = prefix;   // им пользуются страницы, которые ходят в репозиторий (админка)
    var g = document.getElementById('gate-screen');
    if (g && g.parentNode) g.parentNode.removeChild(g);
    resolveGate(window.CATALOG_URL);
    addForget();
  }

  function addForget() {
    if (document.getElementById(FORGET_ID) || !document.body) return;
    var box = document.createElement('div');
    box.className = 'gate__forget';
    box.id = FORGET_ID;
    box.innerHTML = '<a href="#">Забыть это устройство</a>';
    box.querySelector('a').addEventListener('click', function (e) {
      e.preventDefault();
      forget();
      location.reload();
    });
    document.body.appendChild(box);
  }

  function ask(message) {
    if (document.getElementById('gate-screen')) return;
    var box = document.createElement('div');
    box.className = 'gate';
    box.id = 'gate-screen';
    box.innerHTML =
      '<form class="gate__card" id="gate-form" autocomplete="on">' +
        '<div class="gate__lock">\uD83D\uDD12</div>' +
        '<h2 class="gate__title">Это приватный сайт</h2>' +
        '<p class="gate__note">Каталог приложений открывается по паролю. Сами ссылки на установку работают и без него.</p>' +
        '<input class="gate__input" id="gate-pwd" type="password" placeholder="Пароль" ' +
          'autocomplete="current-password" autocapitalize="off" spellcheck="false">' +
        '<label class="gate__row"><input type="checkbox" id="gate-trust" checked> Запомнить это устройство</label>' +
        '<button class="gate__btn" id="gate-btn" type="submit">Войти</button>' +
        '<p class="gate__err" id="gate-err"></p>' +
      '</form>';
    (document.body || document.documentElement).appendChild(box);

    var form = box.querySelector('#gate-form');
    var pwd = box.querySelector('#gate-pwd');
    var err = box.querySelector('#gate-err');
    var btn = box.querySelector('#gate-btn');
    var trust = box.querySelector('#gate-trust');

    if (message) err.textContent = message;
    try { pwd.focus(); } catch (e) {}

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var val = pwd.value;
      if (!val) { err.textContent = 'Введите пароль'; return; }
      btn.disabled = true;
      err.textContent = 'Проверяем\u2026';
      derive(val).then(function (prefix) {
        return exists(prefix).then(function (ok) {
          btn.disabled = false;
          if (!ok) {
            err.textContent = 'Неверный пароль';
            pwd.select();
            return;
          }
          if (trust.checked) save(prefix); else forget();
          unlock(prefix);
        });
      }).catch(function () {
        btn.disabled = false;
        err.textContent = 'Не получилось проверить пароль. Обновите страницу.';
      });
    });
  }

  injectCss();

  if (!(window.crypto && window.crypto.subtle && window.TextEncoder)) {
    ask('Сайт открывается только по защищённому адресу (https).');
    return;
  }

  var saved = read();
  if (saved) {
    // Доверенное устройство: проверяем, что доступ ещё живой, и не спрашиваем пароль.
    exists(saved.p).then(function (ok) {
      if (ok) unlock(saved.p);
      else { forget(); ask('Доступ обновили. Введите пароль заново.'); }
    });
  } else {
    ask();
  }
})();
