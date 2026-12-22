/* ==========================================================================
   BanSwap Team – wspólne funkcje strony (nagłówek, stopka, dane, ikony)
   ========================================================================== */
(function () {
  'use strict';

  const BS = (window.BS = {});
  const params = new URLSearchParams(location.search);
  BS.isPreview = params.has('preview');

  /* ---------- Ikony (SVG, 24x24, obrys) ---------- */
  const ICONS = {
    smartphone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    android: '<path d="M4 18v-3a8 8 0 0 1 16 0v3z"/><path d="M7.5 8.5 5.5 5.5M16.5 8.5l2-3"/><circle cx="9" cy="14" r=".8" fill="currentColor"/><circle cx="15" cy="14" r=".8" fill="currentColor"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    box: '<path d="M21 8 12 3 3 8l9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    shield: '<path d="M12 3 20 6v6c0 5-3.5 8.5-8 9.5C7.5 20.5 4 17 4 12V6z"/><path d="m9 12 2 2 4-4"/>',
    coins: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    truck: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l4 4v3h-8"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    phone: '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    chevronLeft: '<path d="m15 6-6 6 6 6"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    calculator: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
    tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    sparkles: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    swap: '<path d="M4 9h14l-4-4M20 15H6l4 4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
  };
  BS.ICONS = ICONS;
  BS.ICON_LABELS = {
    smartphone: 'Telefon', android: 'Android', wrench: 'Klucz (naprawa)', box: 'Pudełko', bolt: 'Błyskawica',
    shield: 'Tarcza', coins: 'Pieniądze', truck: 'Wysyłka', clock: 'Zegar', star: 'Gwiazdka', check: 'Ptaszek',
    checkCircle: 'Ptaszek w kółku', chat: 'Wiadomość', mail: 'E-mail', phone: 'Słuchawka', pin: 'Lokalizacja',
    calculator: 'Kalkulator', tag: 'Metka', battery: 'Bateria', camera: 'Aparat', sparkles: 'Błysk', heart: 'Serce',
    award: 'Medal', users: 'Ludzie', swap: 'Wymiana'
  };

  BS.icon = function (name, extra) {
    if (ICONS[name]) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' +
        (extra ? ' ' + extra : '') + '>' + ICONS[name] + '</svg>';
    }
    return name ? '<span aria-hidden="true">' + BS.esc(name) + '</span>' : '';
  };

  /* ---------- Narzędzia ---------- */
  BS.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  BS.num = function (n) {
    const v = Math.round(Number(n) || 0);
    const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (v < 0 ? '−' : '') + s;
  };
  BS.price = function (n, cur) { return BS.num(n) + ' ' + (cur || 'zł'); };
  BS.safeUrl = function (u) {
    u = String(u || '').trim();
    return /^https?:\/\//i.test(u) ? u : '';
  };
  BS.safeSrc = function (u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^(https?:\/\/|blob:)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith('//')) return '';
    return u.replace(/^\/+/, '');
  };
  // Webhook Discorda zapisany jako 'b64r:' + base64(odwrócony adres), żeby boty nie wyłapywały go z plików
  BS.DISCORD_RE = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
  BS.discordHook = function (v) {
    v = String(v || '').trim();
    if (v.indexOf('b64r:') === 0) {
      try { v = atob(v.slice(5)).split('').reverse().join(''); } catch (e) { return ''; }
    }
    return BS.DISCORD_RE.test(v) ? v : '';
  };
  BS.digits = function (s) { return String(s || '').replace(/[^\d+]/g, ''); };
  BS.waLink = function (num, text) {
    let d = String(num || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length === 9) d = '48' + d;
    return 'https://wa.me/' + d + (text ? '?text=' + encodeURIComponent(text) : '');
  };
  // SMS z gotową treścią („?&body=” rozumieją i iPhone, i Android)
  BS.smsLink = function (num, text) {
    let d = BS.digits(num);
    if (/^\d{9}$/.test(d)) d = '+48' + d;
    return d ? 'sms:' + d + '?&body=' + encodeURIComponent(text || '') : '';
  };
  // Pamięć przeglądarki bywa zablokowana (tryb prywatny, ustawienia) – strona ma wtedy działać dalej
  const safeStore = area => ({
    get(k) { try { return window[area].getItem(k); } catch (e) { return null; } },
    set(k, v) { try { window[area].setItem(k, v); } catch (e) { /* bez zapisu */ } }
  });
  BS.store = safeStore('localStorage');
  BS.session = safeStore('sessionStorage');
  BS.sleep = ms => new Promise(r => setTimeout(r, ms));
  // fetch z limitem czasu, żeby przy słabym zasięgu nic nie wisiało w nieskończoność
  BS.request = function (url, opts, ms, read) {
    const ctl = window.AbortController ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), ms || 12000);
    return fetch(url, Object.assign({}, opts, ctl ? { signal: ctl.signal } : null))
      .then(r => (read ? read(r) : r))
      .then(v => { clearTimeout(timer); return v; }, e => { clearTimeout(timer); throw e; });
  };
  BS.storageLabel = function (gb) {
    const n = Number(gb);
    if (!n) return String(gb);
    return n >= 1024 && n % 1024 === 0 ? (n / 1024) + ' TB' : n + ' GB';
  };

  BS.toast = function (msg, ms) {
    let el = document.getElementById('bsToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bsToast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), ms || 2600);
  };

  /* ---------- Dane (JSON) ---------- */
  const cache = {};
  BS.load = function (name) {
    if (cache[name]) return cache[name];
    cache[name] = (async () => {
      if (BS.isPreview) {
        const draft = BS.store.get('bs_preview_' + name);
        if (draft) {
          try { const d = JSON.parse(draft); showPreviewFlag(); return d; } catch (e) { /* zwykłe dane */ }
        }
      }
      // Dwie próby po świeże dane, a gdy sieć zawiedzie – kopia, którą przeglądarka ma jeszcze w pamięci podręcznej
      let last;
      for (const mode of ['no-cache', 'no-cache', 'force-cache']) {
        try {
          return await BS.request('data/' + name + '.json', { cache: mode }, 10000, res => {
            if (!res.ok) throw new Error('Nie udało się wczytać danych: ' + name);
            return res.json();
          });
        } catch (e) {
          last = e;
          await BS.sleep(400);
        }
      }
      delete cache[name];
      throw last;
    })();
    return cache[name];
  };

  function showPreviewFlag() {
    const add = () => {
      if (document.getElementById('previewFlag')) return;
      const flag = document.createElement('div');
      flag.id = 'previewFlag';
      flag.className = 'preview-flag';
      flag.textContent = 'Podgląd niezapisanych zmian';
      document.body.appendChild(flag);
    };
    if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  }

  /* ---------- Platformy sprzedażowe ---------- */
  const PLATFORMS = {
    'olx': { label: 'OLX', tag: 'tag-olx', btn: 'btn-olx', cta: 'Kup na OLX' },
    'allegro-lokalnie': { label: 'Allegro Lokalnie', tag: 'tag-allegro', btn: 'btn-allegro', cta: 'Kup na Allegro Lokalnie' },
    'allegro': { label: 'Allegro', tag: 'tag-allegro', btn: 'btn-allegro', cta: 'Kup na Allegro' },
    'other': { label: 'Oferta', tag: '', btn: '', cta: 'Przejdź do oferty' }
  };
  BS.platform = function (key) { return PLATFORMS[key] || PLATFORMS.other; };
  BS.detectPlatform = function (url) {
    const u = String(url || '').toLowerCase();
    if (u.includes('allegrolokalnie.')) return 'allegro-lokalnie';
    if (u.includes('allegro.')) return 'allegro';
    if (u.includes('olx.')) return 'olx';
    return 'other';
  };
  BS.STATUS = {
    active: { label: 'Dostępne', tag: '' },
    reserved: { label: 'Zarezerwowane', tag: 'tag-reserved' },
    sold: { label: 'Sprzedane', tag: 'tag-sold' },
    hidden: { label: 'Ukryte', tag: '' }
  };

  BS.listingCard = function (it) {
    const p = BS.platform(it.platform);
    const st = BS.STATUS[it.status] || BS.STATUS.active;
    const img = BS.safeSrc((it.images || [])[0]);
    const specs = [it.storage, it.battery ? 'Bateria ' + it.battery + '%' : '', it.condition].filter(Boolean);
    const isNew = it.createdAt && Date.now() - new Date(it.createdAt).getTime() < 3 * 86400000;
    const leftTag = it.status === 'sold' || it.status === 'reserved'
      ? '<span class="tag ' + st.tag + '">' + st.label + '</span>'
      : it.featured ? '<span class="tag tag-featured">' + BS.icon('star', 'width="12" height="12"') + ' Polecane</span>'
      : isNew ? '<span class="tag tag-new">Nowość</span>' : '<span></span>';
    return '<a class="listing-card reveal' + (it.status === 'sold' ? ' is-sold' : '') + '" href="ogloszenie.html?id=' + encodeURIComponent(it.id) + '">' +
      '<div class="listing-media">' +
        (img ? '<img src="' + BS.esc(img) + '" alt="' + BS.esc(it.title) + '" loading="lazy">' : '<div class="noimg">' + BS.icon('smartphone') + '</div>') +
        '<div class="listing-tags">' + leftTag + (it.platform && it.platform !== 'other' ? '<span class="tag ' + p.tag + '">' + p.label + '</span>' : '') + '</div>' +
      '</div>' +
      '<div class="listing-body">' +
        '<h3>' + BS.esc(it.title) + '</h3>' +
        (specs.length ? '<div class="listing-specs">' + specs.map(s => '<span class="spec-pill">' + BS.esc(s) + '</span>').join('') + '</div>' : '') +
        '<div class="listing-foot"><div>' +
          (it.oldPrice && Number(it.oldPrice) > Number(it.price) ? '<span class="price-old">' + BS.price(it.oldPrice) + '</span>' : '') +
          '<div class="price">' + BS.price(it.price) + '</div></div>' +
          '<span class="listing-go">' + BS.icon('arrowRight') + '</span>' +
        '</div>' +
      '</div></a>';
  };

  BS.publicListings = function (data) {
    return ((data && data.items) || []).filter(i => i && i.status !== 'hidden');
  };

  /* ---------- Nagłówek ---------- */
  const NAV = [
    ['home', 'index.html', 'Start'],
    ['calc', 'wycena.html', 'Wycena'],
    ['listings', 'ogloszenia.html', 'Ogłoszenia'],
    ['how', 'index.html#jak-to-dziala', 'Jak to działa'],
    ['faq', 'index.html#faq', 'FAQ'],
    ['contact', 'index.html#kontakt', 'Kontakt']
  ];

  function renderHeader() {
    const ph = document.getElementById('header');
    if (!ph) return;
    const page = document.body.dataset.page || '';
    ph.outerHTML =
      '<a class="skip" href="#main">Przejdź do treści</a>' +
      '<div id="announce"></div>' +
      '<header class="site-header" id="siteHeader"><div class="container">' +
        '<a class="brand" href="index.html"><img src="assets/img/logo.svg" alt="" data-logo><span data-brand>BanSwap Team</span></a>' +
        '<nav class="nav" id="siteNav" aria-label="Menu główne">' +
          NAV.map(n => '<a href="' + n[1] + '"' + (n[0] === page ? ' class="active" aria-current="page"' : '') + '>' + n[2] + '</a>').join('') +
        '</nav>' +
        '<div class="header-actions">' +
          '<a class="btn btn-sm" href="wycena.html">' + BS.icon('calculator') + 'Wyceń telefon</a>' +
          '<button class="burger" type="button" aria-label="Otwórz menu" aria-expanded="false" aria-controls="siteNav"><span></span></button>' +
        '</div>' +
      '</div></header>';

    const header = document.getElementById('siteHeader');
    const burger = header.querySelector('.burger');
    const menu = open => {
      document.body.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
    };
    burger.addEventListener('click', () => menu(!document.body.classList.contains('menu-open')));
    header.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => menu(false)));
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !document.body.classList.contains('menu-open')) return;
      menu(false);
      burger.focus();
    });
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function applyBrand(site) {
    const name = (site.brand && site.brand.name) || 'BanSwap Team';
    document.querySelectorAll('[data-brand]').forEach(el => { el.textContent = name; });
    const logo = BS.safeSrc(site.brand && site.brand.logo);
    if (logo) document.querySelectorAll('[data-logo]').forEach(el => { el.src = logo; });
  }

  function renderAnnouncement(site) {
    const a = site.announcement || {};
    const box = document.getElementById('announce');
    if (!box || !a.enabled || !a.text) return;
    const key = 'bs_announce_closed_' + a.text.length + '_' + a.text.slice(0, 20);
    if (BS.session.get(key)) return;
    const link = BS.safeUrl(a.link) || (a.link && !/:/.test(a.link) ? a.link : '');
    box.outerHTML = '<div class="announce" id="announce">' +
      (link ? '<a href="' + BS.esc(link) + '">' + BS.esc(a.text) + '</a>' : BS.esc(a.text)) +
      '<button class="announce-close" type="button" aria-label="Zamknij">×</button></div>';
    document.querySelector('#announce .announce-close').addEventListener('click', () => {
      BS.session.set(key, '1');
      document.getElementById('announce').remove();
    });
  }

  /* ---------- Stopka ---------- */
  BS.contactLinks = function (c) {
    c = c || {};
    const out = [];
    if (c.phone) out.push({ icon: 'phone', label: 'Telefon', value: c.phone, href: 'tel:' + BS.digits(c.phone) });
    if (c.email) out.push({ icon: 'mail', label: 'E-mail', value: c.email, href: 'mailto:' + c.email });
    if (c.whatsapp) out.push({ icon: 'chat', label: 'WhatsApp', value: c.whatsapp, href: BS.waLink(c.whatsapp) });
    if (BS.safeUrl(c.messenger)) out.push({ icon: 'chat', label: 'Messenger', value: 'Napisz na Messengerze', href: BS.safeUrl(c.messenger) });
    if (c.city) out.push({ icon: 'pin', label: 'Lokalizacja', value: c.city, href: '' });
    if (c.hours) out.push({ icon: 'clock', label: 'Godziny', value: c.hours, href: '' });
    return out;
  };

  function renderFooter(site) {
    const f = document.getElementById('footer');
    if (!f) return;
    const name = (site.brand && site.brand.name) || 'BanSwap Team';
    const contacts = BS.contactLinks(site.contact);
    const social = (site.social || []).filter(s => BS.safeUrl(s.url));
    const m = site.marketplaces || {};
    const markets = [['OLX', m.olx], ['Allegro Lokalnie', m.allegroLokalnie], ['Allegro', m.allegro]].filter(x => BS.safeUrl(x[1]));
    const ext = ' target="_blank" rel="noopener"';
    f.outerHTML = '<footer class="site-footer" id="footer"><div class="container">' +
      '<div class="footer-grid">' +
        '<div><a class="brand" href="index.html"><img src="' + BS.esc(BS.safeSrc(site.brand && site.brand.logo) || 'assets/img/logo.svg') + '" alt="">' + BS.esc(name) + '</a>' +
          '<p style="margin-top:14px;max-width:320px">' + BS.esc((site.footer && site.footer.text) || '') + '</p></div>' +
        '<div><h4>Strona</h4><ul>' +
          '<li><a href="index.html">Start</a></li><li><a href="wycena.html">Wycena telefonu</a></li>' +
          '<li><a href="ogloszenia.html">Ogłoszenia</a></li><li><a href="index.html#faq">FAQ</a></li></ul></div>' +
        '<div><h4>Kontakt</h4><ul>' +
          (contacts.length ? contacts.map(c => {
            const text = (c.label === 'WhatsApp' ? 'WhatsApp: ' : '') + c.value;
            return '<li>' + (c.href ? '<a href="' + BS.esc(c.href) + '"' + (c.href.startsWith('http') ? ext : '') + '>' + BS.esc(text) + '</a>' : BS.esc(text)) + '</li>';
          }).join('')
            : '<li><a href="wycena.html">Wyślij zgłoszenie przez kalkulator</a></li>') +
        '</ul></div>' +
        '<div><h4>Znajdziesz nas</h4><ul>' +
          social.map(s => '<li><a href="' + BS.esc(BS.safeUrl(s.url)) + '"' + ext + '>' + BS.esc(s.name) + '</a></li>').join('') +
          markets.map(x => '<li><a href="' + BS.esc(BS.safeUrl(x[1])) + '"' + ext + '>Nasze oferty: ' + x[0] + '</a></li>').join('') +
          (!social.length && !markets.length ? '<li><a href="ogloszenia.html">Telefony na sprzedaż</a></li>' : '') +
        '</ul></div>' +
      '</div>' +
      '<div class="footer-bottom"><span id="copy">© ' + new Date().getFullYear() + ' ' + BS.esc(name) + '</span>' +
        '<span class="footer-legal"><a href="regulamin.html">Regulamin</a><a href="polityka-prywatnosci.html">Polityka prywatności</a></span>' +
        '<span>Wszystkie wyceny mają charakter orientacyjny.</span></div>' +
    '</div></footer>';

    // Ukryte wejście do panelu: 5 kliknięć w © w ciągu 4 sekund
    let clicks = [];
    document.getElementById('copy').addEventListener('click', () => {
      const now = Date.now();
      clicks = clicks.filter(t => now - t < 4000).concat(now);
      if (clicks.length >= 5) location.href = 'admin/';
    });
  }

  /* ---------- Pływający przycisk kontaktu ---------- */
  function renderFab(site) {
    const c = site.contact || {};
    if (c.hideFloating || document.querySelector('.fab')) return;
    let href = '', label = '', ic = 'phone', ext = false, aria = '';
    if (c.whatsapp) { href = BS.waLink(c.whatsapp, 'Dzień dobry, mam pytanie o telefon.'); label = 'WhatsApp'; ic = 'chat'; ext = true; aria = 'Napisz na WhatsApp'; }
    else if (c.phone) { href = 'tel:' + BS.digits(c.phone); label = c.phone; aria = 'Zadzwoń: ' + c.phone; }
    else if (BS.safeUrl(c.messenger)) { href = BS.safeUrl(c.messenger); label = 'Messenger'; ic = 'chat'; ext = true; aria = 'Napisz na Messengerze'; }
    else if (c.email) { href = 'mailto:' + c.email; label = 'Napisz do nas'; ic = 'mail'; aria = 'Napisz e-mail'; }
    if (!href) return;
    const a = document.createElement('a');
    a.className = 'fab';
    a.href = href;
    if (ext) { a.target = '_blank'; a.rel = 'noopener'; }
    a.setAttribute('aria-label', aria);
    a.innerHTML = BS.icon(ic) + '<span>' + BS.esc(label) + '</span>';
    document.body.appendChild(a);
    // Na telefonie przycisk siedzi w dolnym pasku wyceny, żeby nie zasłaniał formularza
    const bar = document.getElementById('mobileBar');
    if (bar) {
      const b = a.cloneNode(true);
      b.className = 'bar-call';
      bar.appendChild(b);
    }
  }

  /* ---------- Animacje przy przewijaniu ---------- */
  let io = null;
  BS.observe = function (root) {
    const els = (root || document).querySelectorAll('.reveal:not(.in)');
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    if (!io) {
      io = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -40px 0px', threshold: 0.05 });
    }
    els.forEach(e => io.observe(e));
  };

  // Komunikat, gdy danych nie da się wczytać (np. brak internetu)
  BS.loadError = function (box, title) {
    box.innerHTML = '<div class="empty"><div class="icon-box">' + BS.icon('bolt') + '</div><h3>' + BS.esc(title) + '</h3>' +
      '<p>Sprawdź połączenie z internetem i spróbuj jeszcze raz.</p>' +
      '<div class="hero-actions"><button class="btn" type="button" data-reload>Odśwież stronę</button></div></div>';
    box.querySelector('[data-reload]').addEventListener('click', () => location.reload());
  };

  /* ---------- Start ---------- */
  // Panel admina korzysta tylko z narzędzi powyżej
  if (document.body && document.body.hasAttribute('data-admin')) return;

  renderHeader();

  BS.ready = BS.load('site').catch(err => {
    console.error(err);
    return { brand: { name: 'BanSwap Team' }, failed: true };
  }).then(site => {
    BS.site = site;
    const boot = () => {
      applyBrand(site);
      renderAnnouncement(site);
      renderFooter(site);
      renderFab(site);
      BS.observe();
    };
    if (document.readyState === 'loading') {
      return new Promise(res => document.addEventListener('DOMContentLoaded', () => { boot(); res(site); }));
    }
    boot();
    return site;
  });
})();
