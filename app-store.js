(function () {
  'use strict';

  var container = document.getElementById('apps-container');
  var APPS = [];

  /* ---------- ссылки и QR: считаем прямо в браузере, без внешних серверов ---------- */
  var TTL = 600;                    // ссылка живёт 10 минут
  var QR_LIB = 'vendor/qrcode.js';  // локальная копия qrcode-generator (MIT)

  function dirOf(url) { return String(url).replace(/[^\/]*$/, ''); }

  // Корень сайта — там, где лежит сам app-store.js (он всегда в корне).
  // Раньше корень вычислялся из имени каталога; на страницах вида
  // soundtrackminus.html это давало «/soundtrackminus.html/i/?t=…» и все ссылки отдавали 404.
  var SITE_ROOT = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/[^\/]*$/, '') : (location.origin + '/');
  })();

  // Корень сайта — работает и на основном сайте, и на клоне.
  function siteBase() {
    var d = dirOf(window.CATALOG_URL || '');
    return d ? new URL(d, location.href).href.replace(/\/+$/, '') + '/' : SITE_ROOT;
  }

  function b64url(str) {
    return btoa(unescape(encodeURIComponent(str)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // В токене едет всё, что нужно странице установки: слаг, срок жизни, имя, версия,
  // размер и иконка. Каталог гостю читать незачем — он закрыт паролем.
  function makeToken(app, ttl) {
    return b64url(JSON.stringify({
      s: app.slug,
      e: Math.floor(Date.now() / 1000) + (ttl || TTL),
      n: app.name || '',
      v: app.version || '',
      z: app.sizeFormatted || '',
      i: app.iconUrl || ''
    }));
  }

  function buildLink(app) { return siteBase() + 'i/?t=' + encodeURIComponent(makeToken(app)); }

  function appBySlug(slug) {
    for (var i = 0; i < APPS.length; i++) if (APPS[i].slug === slug) return APPS[i];
    return { slug: slug };
  }

  function installHref(slug) {
    var manifest = siteBase() + 'apps/' + encodeURIComponent(slug) + '/manifest.plist';
    return 'itms-services://?action=download-manifest&url=' + encodeURIComponent(manifest);
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function cardHtml(app) {
    var slug = encodeURIComponent(app.slug);
    return '' +
      '<article class="app-card" data-tags="' + (app.searchTags || '') + ' ' + (app.name || '').toLowerCase() + '">' +
        '<div class="app-card__head">' +
          '<span class="app-card__icon"><img src="' + app.iconUrl + '" alt="" loading="lazy"></span>' +
          '<div class="app-card__info">' +
            '<div class="app-card__name" title="' + (app.name || '') + '">' + (app.name || '') + '</div>' +
            (app.description ? '<div class="app-card__desc" style="font-size:0.85rem;color:#666;">' + app.description + '</div>' : '') +
            '<div class="app-card__meta">v' + (app.version || app.entry?.version || '?') + ' · ' + (app.sizeFormatted || app.entry?.sizeFormatted || '') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="app-card__actions">' +
          '<button class="btn btn-install" data-go="' + slug + '">Скачать и установить</button>' +
          '<div class="btn-row">' +
            '<button class="btn btn-ghost" data-copy="' + slug + '" data-label="Скопировать ссылку">Скопировать ссылку</button>' +
            '<button class="btn btn-ghost" data-qr="' + slug + '" data-qrname="' + (app.name || '').replace(/"/g, "&quot;") + '">QR-код</button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function render() {
    var q = (document.getElementById('search').value || '').toLowerCase();
    var sort = document.getElementById('sort').value;
    var list = APPS.filter(function (a) {
      return (a.name || '').toLowerCase().indexOf(q) !== -1 ||
             (a.searchTags || '').toLowerCase().indexOf(q) !== -1 ||
             (a.description || '').toLowerCase().indexOf(q) !== -1;
    });
    if (sort === 'name-asc') {
      list.sort(function (a, b) { return (a.name || '').localeCompare(b.name || '', 'ru'); });
    } else if (sort === 'size-desc') {
      list.sort(function (a, b) { return (b.size || 0) - (a.size || 0); });
    } else if (sort === 'size-asc') {
      list.sort(function (a, b) { return (a.size || 0) - (b.size || 0); });
    }
    container.innerHTML = list.map(cardHtml).join('');
    document.getElementById('shown-count').textContent = list.length;
    document.getElementById('total-count').textContent = APPS.length;
    mount();
  }

  function mount() {
    // Установка: на iPhone сразу отдаём манифест, на компьютере — страницу с QR-кодом.
    container.querySelectorAll('[data-go]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var app = appBySlug(decodeURIComponent(btn.getAttribute('data-go')));
        window.location.href = isIOS() ? installHref(app.slug) : buildLink(app);
      });
    });

    // Копирование: кладём в буфер выданную ссылку
    var copyBtns = container.querySelectorAll('[data-copy]');
    Array.prototype.forEach.call(copyBtns, function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var app = appBySlug(decodeURIComponent(btn.getAttribute('data-copy')));
        copyText(buildLink(app), btn, btn.getAttribute('data-label'));
      });
    });
    container.querySelectorAll('[data-qr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var app = appBySlug(btn.getAttribute('data-qr'));
        showQr(app, btn.getAttribute('data-qrname') || app.name);
      });
    });
  }

  function copyText(url, btn, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        btn.textContent = '✓ Скопировано';
        setTimeout(function () { btn.textContent = label; }, 1500);
      }).catch(function () {
        fallbackCopy(url, btn, label);
      });
    } else {
      fallbackCopy(url, btn, label);
    }
  }

  function fallbackCopy(url, btn, label) {
    var ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    btn.textContent = '✓ Скопировано';
    setTimeout(function () { btn.textContent = label; }, 1500);
  }

  // Библиотека QR подгружается один раз и только когда её действительно попросили.
  var qrPromise = null;
  function loadQr() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (qrPromise) return qrPromise;
    qrPromise = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = siteBase() + QR_LIB;
      s.onload = function () { res(window.qrcode); };
      s.onerror = function () { rej(new Error('qr lib')); };
      document.head.appendChild(s);
    });
    return qrPromise;
  }

  function showQr(app, name) {
    var modal = document.getElementById('qr-modal');
    document.getElementById('qr-title').textContent = name;
    var img = document.getElementById('qr-image');
    var hint = document.getElementById('qr-hint');
    var url = buildLink(app);

    img.removeAttribute('src');
    img.style.display = '';
    hint.textContent = 'Код действует 10 минут, потом перестаёт работать. Наведите камеру телефона, чтобы начать установку.';
    modal.classList.remove('hidden');
    document.getElementById('qr-close').onclick = function () { hideQr(); };
    modal.onclick = function (e) { if (e.target === modal) hideQr(); };

    loadQr().then(function (lib) {
      var q = lib(0, 'M');
      q.addData(url);
      q.make();
      img.src = 'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }));
    }).catch(function () {
      img.style.display = 'none';
      hint.textContent = 'Не удалось построить QR-код. Нажми «Скопировать ссылку» и отправь её на телефон.';
    });
  }

  function hideQr() {
    document.getElementById('qr-modal').classList.add('hidden');
  }

  document.getElementById('search').addEventListener('input', render);
  document.getElementById('sort').addEventListener('change', render);

  // Каталог отдаёт gate.js после входа (window.GATE_READY). Без пароля адреса нет.
  Promise.resolve(window.GATE_READY || window.CATALOG_URL || 'catalog.json')
    .then(function (url) {
      window.CATALOG_URL = url;
      return fetch(url, { cache: 'no-store' });
    })
    .then(function (r) { return r.json(); })
    .then(function (list) {
      APPS = Array.isArray(list) ? list : [];
      render();
    }).catch(function () {
      container.innerHTML = '<p style="padding:1rem;color:#6b7280">Не удалось загрузить каталог.</p>';
    });
})();