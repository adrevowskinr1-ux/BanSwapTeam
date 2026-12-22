/* ==========================================================================
   BanSwap Team – panel admina
   Zmiany zapisywane są jako commity w repozytorium GitHub, a hosting
   publikuje je automatycznie. Token GitHub jest szyfrowany hasłem
   (AES-GCM + PBKDF2) i przechowywany tylko na tym urządzeniu.
   ========================================================================== */
(function () {
  'use strict';

  const { esc } = BS;
  const $ = (s, r) => (r || document).querySelector(s);
  const app = document.getElementById('app');

  /* ---------- Dodatkowe ikony panelu ---------- */
  Object.assign(BS.ICONS, {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    file: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7L20 8M20 4v4h-4"/>'
  });
  const icon = BS.icon;

  /* ---------- Konfiguracja ---------- */
  const DEFAULT_REPO = { owner: 'adrevowskinr1-ux', repo: 'BanSwapTeam', branch: 'main' };
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  const API = (isLocal && localStorage.getItem('bs_dev_api')) || 'https://api.github.com';
  const VAULT_KEY = 'bs_admin_vault';
  const SESSION_KEY = 'bs_admin_session';
  const REPO_KEY = 'bs_admin_repo';
  const EXPIRY_KEY = 'bs_admin_token_exp';
  // Poprzedni adres panelu: można z niego przenieść zapisane logowanie (admin/przenies.html)
  const OLD_PANEL = (isLocal && localStorage.getItem('bs_dev_old')) || 'https://adrevowskinr1-ux.github.io/BanSwapTeam/admin/';
  const DOCS = { site: 'data/site.json', calculator: 'data/calculator.json', listings: 'data/listings.json', legal: 'data/legal.json' };
  const DOC_NAMES = { site: 'treść strony', calculator: 'kalkulator', legal: 'dokumenty' };
  const SIZES = ['16', '32', '64', '128', '256', '512', '1024', '2048'];
  const CATEGORIES = ['iPhone', 'Android', 'Tablet', 'Smartwatch', 'Akcesoria', 'Inne'];
  const CONDITIONS = ['Nowy', 'Jak nowy', 'Bardzo dobry', 'Dobry', 'Średni', 'Uszkodzony'];
  // Gotowe „najważniejsze informacje” do zaznaczania w edytorze ogłoszenia
  const FEATURE_PRESETS = [
    ['Wygląd', ['Ekran bez rys', 'Ekran w dobrym stanie', 'Tył bez rys', 'Tył w dobrym stanie', 'Ramki bez wgnieceń',
      'Oryginalny ekran', 'Oryginalna bateria', 'Nie był naprawiany', 'Nie był zalany']],
    ['Działanie', ['Wszystko działa w 100%', 'Face ID działa', 'Touch ID działa', 'True Tone działa', 'Aparaty działają',
      'Głośniki i mikrofony działają', 'Ładowanie działa', 'Wylogowany z iCloud, bez blokad', 'Działa na wszystkie sieci']],
    ['Zestaw', ['Pudełko w zestawie', 'Kabel w zestawie', 'Ładowarka w zestawie', 'Etui gratis', 'Szkło ochronne na ekranie', 'Dowód zakupu']]
  ];
  const ALL_PRESETS = FEATURE_PRESETS.reduce((a, g) => a.concat(g[1]), []);
  const presetKey = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const STATUSES = [['active', 'Dostępne'], ['reserved', 'Zarezerwowane'], ['sold', 'Sprzedane'], ['hidden', 'Ukryte']];
  const IMPORT_WORKFLOW = 'import-offer.yml';
  const MARKET_WORKFLOW = 'market-scan.yml';
  const MARKET_PATH = 'data/market.json';
  const CHECK_WORKFLOW = 'site-check.yml';
  const HEALTH_PATH = 'data/health.json';
  const PLATFORM_OPTS = [['olx', 'OLX'], ['allegro-lokalnie', 'Allegro Lokalnie'], ['allegro', 'Allegro'], ['other', 'Inna strona']];

  function detectRepo() {
    try {
      const s = JSON.parse(localStorage.getItem(REPO_KEY));
      if (s && s.owner && s.repo) return Object.assign({ branch: 'main' }, s);
    } catch (e) { /* brak zapisanych ustawień */ }
    const h = location.hostname;
    if (h.endsWith('.github.io')) {
      const owner = h.slice(0, -'.github.io'.length);
      const seg = location.pathname.split('/').filter(Boolean)[0];
      return { owner, repo: seg && seg !== 'admin' ? seg : h, branch: 'main' };
    }
    return Object.assign({}, DEFAULT_REPO);
  }

  const S = {
    repo: detectRepo(),
    token: null,
    data: {},
    orig: {},
    shas: {},
    pending: [],
    blobUrls: {},
    newItem: {},
    route: '',
    lastHash: location.hash,
    guard: null,
    rerender: null,
    lf: { status: 'all', q: '' },
    cq: ''
  };

  /* ---------- Narzędzia ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const rid = p => (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function slugify(s) {
    const map = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
    return String(s || '').toLowerCase().replace(/[ąćęłńóśźż]/g, c => map[c])
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'model';
  }
  function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
  function setPath(obj, path, val) {
    const ks = path.split('.');
    let o = obj;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {};
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = val;
  }
  function ago(iso) {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (!isFinite(s)) return '';
    if (s < 60) return 'przed chwilą';
    if (s < 3600) return Math.floor(s / 60) + ' min temu';
    if (s < 86400) return Math.floor(s / 3600) + ' godz. temu';
    const d = Math.floor(s / 86400);
    return d === 1 ? 'wczoraj' : d + ' dni temu';
  }
  function fmtDate(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function assetUrl(path) {
    if (!path) return '';
    if (S.blobUrls[path]) return S.blobUrls[path];
    if (/^(https?:|blob:)/i.test(path)) return path;
    if (API === 'https://api.github.com') {
      return 'https://raw.githubusercontent.com/' + S.repo.owner + '/' + S.repo.repo + '/' + S.repo.branch + '/' + path.replace(/^\/+/, '');
    }
    return '../' + path.replace(/^\/+/, '');
  }
  const toast = (m, ms) => BS.toast(m, ms);
  // 1 cenę, 2–4 ceny, 5 cen (oraz 22 ceny, 25 cen…)
  function cen(n, nominative) {
    const t = n % 100, u = n % 10;
    return n + (n === 1 ? (nominative ? ' cena' : ' cenę') : (u >= 2 && u <= 4 && (t < 12 || t > 14)) ? ' ceny' : ' cen');
  }

  /* ---------- Szyfrowanie tokenu ---------- */
  const te = new TextEncoder(), td = new TextDecoder();
  function b64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveKey(pass, salt) {
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encryptToken(token, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(pass, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(token));
    return { v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }
  async function decryptToken(vault, pass) {
    const key = await deriveKey(pass, unb64(vault.salt));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, key, unb64(vault.ct));
    return td.decode(pt);
  }
  function getVault() {
    try { return JSON.parse(localStorage.getItem(VAULT_KEY)); } catch (e) { return null; }
  }

  /* ---------- GitHub API ---------- */
  class AuthError extends Error {}
  class ConflictError extends Error {}
  const R = () => '/repos/' + encodeURIComponent(S.repo.owner) + '/' + encodeURIComponent(S.repo.repo);
  const encPath = p => p.split('/').map(encodeURIComponent).join('/');

  async function gh(path, opts) {
    opts = opts || {};
    const headers = {
      'Authorization': 'Bearer ' + S.token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(API + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store' });
    } catch (e) {
      throw new Error('Brak połączenia z GitHubem. Sprawdź internet i spróbuj ponownie.');
    }
    if (res.status === 401) throw new AuthError('Token jest nieprawidłowy albo wygasł.');
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && data.message) || ('Błąd ' + res.status);
      const e = new Error(msg);
      e.status = res.status;
      throw e;
    }
    return data;
  }

  async function readJSON(path, ref) {
    try {
      const d = await gh(R() + '/contents/' + encPath(path) + '?ref=' + encodeURIComponent(ref || S.repo.branch));
      return { data: JSON.parse(td.decode(unb64(String(d.content).replace(/\s/g, '')))), sha: d.sha };
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }

  // files: [{path, text} | {path, base64} | {path, remove:true}], expect: {path: sha}
  async function commitFiles(files, message, expect) {
    if (expect) {
      for (const path of Object.keys(expect)) {
        let cur = null;
        try { cur = await gh(R() + '/contents/' + encPath(path) + '?ref=' + encodeURIComponent(S.repo.branch)); }
        catch (e) { if (e.status !== 404) throw e; }
        if ((cur ? cur.sha : undefined) !== expect[path]) throw new ConflictError(path);
      }
    }
    const br = encodeURIComponent(S.repo.branch);
    for (let attempt = 0; attempt < 3; attempt++) {
      const ref = await gh(R() + '/git/ref/heads/' + br);
      const head = ref.object.sha;
      const commit = await gh(R() + '/git/commits/' + head);
      const tree = [];
      for (const f of files) {
        if (f.remove) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
        if (!f.sha) {
          const blob = await gh(R() + '/git/blobs', {
            method: 'POST',
            body: f.text != null ? { content: f.text, encoding: 'utf-8' } : { content: f.base64, encoding: 'base64' }
          });
          f.sha = blob.sha;
        }
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: f.sha });
      }
      const newTree = await gh(R() + '/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree } });
      const newCommit = await gh(R() + '/git/commits', { method: 'POST', body: { message, tree: newTree.sha, parents: [head] } });
      try {
        await gh(R() + '/git/refs/heads/' + br, { method: 'PATCH', body: { sha: newCommit.sha } });
        return newCommit.sha;
      } catch (e) {
        if (e.status === 422 && attempt < 2) continue;
        throw e;
      }
    }
    throw new Error('Nie udało się zapisać zmian.');
  }

  /* ---------- Status publikacji ---------- */
  // Panel stoi pod tym samym adresem co strona, więc zamiast pytać hosting o postęp
  // porównuje dane widoczne na stronie z zapisanymi w repozytorium.
  const deploy = { state: 'ok', text: 'Panel gotowy', timer: null, run: 0 };
  function setDeploy(state, text) {
    deploy.state = state;
    deploy.text = text;
    const el = document.getElementById('deploy');
    if (el) {
      el.className = 'deploy' + (state === 'busy' ? ' busy' : state === 'fail' ? ' fail' : '');
      el.querySelector('span').textContent = text;
    }
  }
  // true = strona pokazuje zapisane dane, false = jeszcze stare, null = nie udało się sprawdzić
  async function isLive() {
    try {
      const same = await Promise.all(Object.keys(DOCS).map(doc =>
        BS.request('../' + DOCS[doc], { cache: 'no-store' }, 10000, res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        }).then(live => JSON.stringify(live) === S.orig[doc])));
      return same.every(Boolean);
    } catch (e) { return null; }
  }
  function stopDeploy() {
    clearTimeout(deploy.timer);
    return ++deploy.run;
  }
  function watchDeploy() {
    const id = stopDeploy(), started = Date.now();
    setDeploy('busy', 'Publikuję zmiany na stronie…');
    const tick = async () => {
      const live = await isLive();
      if (deploy.run !== id) return;
      const min = (Date.now() - started) / 60000;
      if (live) { setDeploy('ok', 'Opublikowano ' + new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })); return; }
      if (min > 30) { setDeploy('fail', 'Zapisano, ale strona nadal pokazuje starą wersję'); return; }
      if (min > 5) setDeploy('busy', 'Zapisano. Publikacja trwa dłużej niż zwykle…');
      deploy.timer = setTimeout(tick, min > 5 ? 20000 : 5000);
    };
    deploy.timer = setTimeout(tick, 4000);
  }
  async function checkDeploy() {
    const id = stopDeploy(), live = await isLive();
    if (deploy.run !== id) return;
    if (live === false) watchDeploy();
    else setDeploy('ok', live ? 'Strona jest aktualna' : 'Panel gotowy');
  }

  /* ---------- Okna dialogowe ---------- */
  function modal(html) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(bg);
    return bg;
  }
  // html: gotowa (już zabezpieczona) treść pod tekstem, np. lista
  function confirmDialog(title, text, ok, danger, html) {
    return new Promise(resolve => {
      const bg = modal('<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + (html || '') + '<div class="adm-actions">' +
        '<button class="btn btn-ghost" type="button" data-v="0">Anuluj</button>' +
        '<button class="btn ' + (danger ? 'btn-danger' : '') + '" type="button" data-v="1">' + esc(ok || 'OK') + '</button></div>');
      const done = v => { bg.remove(); document.removeEventListener('keydown', key); resolve(v); };
      const key = e => { if (e.key === 'Escape') done(false); };
      document.addEventListener('keydown', key);
      bg.addEventListener('click', e => {
        const b = e.target.closest('[data-v]');
        if (b) done(b.dataset.v === '1');
        else if (e.target === bg) done(false);
      });
      bg.querySelector('[data-v="1"]').focus();
    });
  }
  function alertDialog(title, text) {
    return new Promise(resolve => {
      const bg = modal('<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="adm-actions"><button class="btn" type="button">OK</button></div>');
      bg.querySelector('button').addEventListener('click', () => { bg.remove(); resolve(); });
      bg.querySelector('button').focus();
    });
  }
  let busyEl = null;
  function busy(on, text) {
    if (on) {
      if (busyEl) return;
      busyEl = modal('<div style="text-align:center"><div class="spinner" style="margin:4px auto 16px"></div><b>' + esc(text || 'Zapisywanie i publikowanie…') + '</b>' +
        '<p style="margin:8px 0 0;font-size:14px">To potrwa kilka sekund.</p></div>');
    } else if (busyEl) { busyEl.remove(); busyEl = null; }
  }

  function friendlyError(e) {
    const m = String((e && e.message) || e);
    if (e && e.status === 403 && /not accessible|permission/i.test(m)) {
      return 'Token nie ma uprawnień do zapisu. Utwórz token z uprawnieniem „Contents: Read and write” dla tego repozytorium (Ustawienia → Token GitHub).';
    }
    if (e && e.status === 404) return 'Nie znaleziono repozytorium ' + S.repo.owner + '/' + S.repo.repo + ' albo token nie ma do niego dostępu.';
    if (e && e.status === 409) return 'Repozytorium jest puste albo zablokowane. Spróbuj ponownie za chwilę.';
    return m;
  }
  function handleError(e) {
    console.error(e);
    busy(false);
    if (e instanceof AuthError) {
      toast('Sesja wygasła albo token jest nieprawidłowy. Zaloguj się ponownie.', 4000);
      logout();
      return;
    }
    if (e instanceof ConflictError) {
      confirmDialog('Plik zmienił się w międzyczasie',
        'Zmiany zostały zapisane w innym miejscu (np. na innym urządzeniu) po otwarciu panelu. Wczytaj dane ponownie, żeby niczego nie nadpisać. Niezapisane zmiany z tej karty zostaną utracone.',
        'Wczytaj ponownie').then(ok => { if (ok) reloadData(); });
      return;
    }
    alertDialog('Nie udało się zapisać', friendlyError(e));
  }

  async function runCommit(files, msg, expect, onOk) {
    busy(true);
    try {
      await commitFiles(files, msg, expect);
      if (onOk) onOk();
      busy(false);
      toast('Zapisano! Strona zaktualizuje się za chwilę.', 3200);
      watchDeploy();
      updateSavebar();
      return true;
    } catch (e) {
      handleError(e);
      return false;
    }
  }

  /* ---------- Dane ---------- */
  function snapshot(doc) { S.orig[doc] = JSON.stringify(S.data[doc]); }
  function isDirty(doc) { return JSON.stringify(S.data[doc]) !== S.orig[doc]; }
  function dirtyDocs() { return ['site', 'calculator', 'legal'].filter(isDirty); }

  async function loadData() {
    const [site, calc, list, legal] = await Promise.all([readJSON(DOCS.site), readJSON(DOCS.calculator), readJSON(DOCS.listings), readJSON(DOCS.legal)]);
    if (!site || !calc) throw new Error('W repozytorium brakuje plików data/site.json lub data/calculator.json. Opublikuj najpierw nową wersję strony.');
    S.data.site = site.data;
    S.data.calculator = calc.data;
    S.data.listings = list ? list.data : { items: [] };
    if (!Array.isArray(S.data.listings.items)) S.data.listings.items = [];
    S.shas[DOCS.site] = site.sha;
    S.shas[DOCS.calculator] = calc.sha;
    S.shas[DOCS.listings] = list ? list.sha : undefined;
    S.data.legal = legal ? legal.data : { owner: {}, retentionMonths: 12, terms: { title: 'Regulamin', sections: [] }, privacy: { title: 'Polityka prywatności', sections: [] } };
    S.shas[DOCS.legal] = legal ? legal.sha : undefined;
    S.pending = [];
    ['site', 'calculator', 'listings', 'legal'].forEach(snapshot);
  }
  async function reloadData() {
    busy(true, 'Wczytywanie danych…');
    try {
      await loadData();
      busy(false);
      route();
      toast('Wczytano aktualne dane');
    } catch (e) { handleError(e); }
  }

  /* ---------- Logowanie ---------- */
  function loginShell(inner, wide) {
    app.innerHTML = '<div class="login"><div class="login-card' + (wide ? ' wide' : '') + '">' +
      '<div class="brand"><img src="../assets/img/logo.svg" alt="">BanSwap Team</div>' + inner + '</div></div>';
  }

  // Przeglądarka trzyma zaszyfrowany token osobno dla każdego adresu. Po zmianie adresu strony stary panel
  // oddaje go temu (admin/przenies.html), więc nie trzeba szukać tokenu, wystarczy dotychczasowe hasło.
  const oldOrigin = new URL(OLD_PANEL).origin;
  let moveWin = null;
  async function offerMove() {
    if (oldOrigin === location.origin) return;
    try { if (!(await BS.request(OLD_PANEL + 'przenies', { method: 'HEAD', cache: 'no-store' }, 6000)).ok) return; } catch (e) { return; }
    const box = document.getElementById('moveBox');
    if (!box) return;
    box.hidden = false;
    box.querySelector('button').addEventListener('click', () => {
      moveWin = window.open(OLD_PANEL + 'przenies', 'bs_przenies', 'width=460,height=360');
      if (!moveWin) renderLogin('Przeglądarka zablokowała nowe okno. Zezwól na nie i kliknij jeszcze raz.', true);
    });
  }
  window.addEventListener('message', e => {
    if (!moveWin || e.source !== moveWin || e.origin !== oldOrigin || !e.data || e.data.type !== 'bs-login') return;
    let v = null;
    try { v = JSON.parse(e.data.vault); } catch (err) { /* brak zapisanego logowania */ }
    const ok = v && v.salt && v.iv && v.ct && !getVault();
    if (ok) {
      localStorage.setItem(VAULT_KEY, JSON.stringify({ v: 1, salt: String(v.salt), iv: String(v.iv), ct: String(v.ct) }));
      if (/^(never|\d{4}-\d\d-\d\d)$/.test(e.data.exp || '')) setExpiry(e.data.exp);
      e.source.postMessage({ type: 'bs-login-ok' }, oldOrigin);  // stara strona usuwa swoją kopię i zamyka okno
    } else moveWin.close();
    moveWin = null;
    if (ok) renderLogin('', false, 'Logowanie przeniesione. Wpisz to samo hasło co dotychczas.');
    else renderLogin('W tej przeglądarce nie ma logowania ze starego adresu. Wklej token.', true);
  });

  function renderLogin(msg, forceSetup, info) {
    const vault = getVault();
    if (vault && !forceSetup) {
      loginShell(
        '<h1>Panel admina</h1><p>Wpisz hasło, żeby zarządzać stroną.</p>' +
        (info ? '<div class="ok-box">' + esc(info) + '</div>' : '') +
        (msg ? '<div class="err">' + esc(msg) + '</div>' : '') +
        '<form id="loginForm"><div class="field"><label for="pw">Hasło</label>' +
        '<input class="input" type="password" id="pw" autocomplete="current-password" required></div>' +
        '<button class="btn btn-lg btn-block" type="submit">' + icon('lock') + 'Zaloguj</button></form>' +
        '<div class="login-links"><a class="linkish" href="../">← Wróć na stronę</a>' +
        '<button class="linkish" type="button" id="newToken">Zaloguj nowym tokenem</button></div>');
      $('#pw').focus();
      $('#newToken').addEventListener('click', () => renderLogin('', true));
      $('#loginForm').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = e.submitter || $('#loginForm button');
        btn.disabled = true;
        try {
          S.token = await decryptToken(vault, $('#pw').value);
        } catch (err) {
          btn.disabled = false;
          renderLogin('Nieprawidłowe hasło.');
          return;
        }
        sessionStorage.setItem(SESSION_KEY, S.token);
        startApp();
      });
      return;
    }

    const repoName = S.repo.owner + '/' + S.repo.repo;
    loginShell(
      '<h1>' + (vault ? 'Nowy token' : 'Pierwsze logowanie') + '</h1>' +
      '<p>Panel zapisuje zmiany prosto w repozytorium strony na GitHubie (<b>' + esc(repoName) + '</b>), a strona sama się aktualizuje. ' +
      'Potrzebny jest do tego klucz dostępu (token). Wklejasz go tylko raz na tym urządzeniu: zostanie zaszyfrowany Twoim hasłem.</p>' +
      (vault ? '' : '<div class="move-box" id="moveBox" hidden><p><b>Panel działał już w tej przeglądarce?</b> Strona zmieniła adres. Przenieś logowanie, a wystarczy dotychczasowe hasło.</p>' +
        '<button class="btn btn-sm" type="button">Przenieś logowanie</button></div>') +
      '<ol class="login-steps">' +
        '<li>Otwórz <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → nowy token (fine-grained)</a> i zaloguj się na swoje konto.</li>' +
        '<li>Nazwa: np. <code>Panel BanSwap</code>, ważność (Expiration): najdłuższa, czyli rok. Zapamiętaj datę, wpiszesz ją niżej.</li>' +
        '<li><b>Repository access</b>: <i>Only select repositories</i> → <code>' + esc(S.repo.repo) + '</code>.</li>' +
        '<li><b>Permissions</b>: dodaj <code>Contents</code> → <i>Read and write</i> oraz <code>Actions</code> → <i>Read and write</i> (automatyczne pobieranie danych z OLX/Allegro).</li>' +
        '<li>Kliknij <b>Generate token</b>, skopiuj go i wklej poniżej.</li>' +
      '</ol>' +
      (msg ? '<div class="err">' + esc(msg) + '</div>' : '') +
      '<form id="setupForm">' +
        '<div class="field"><label for="tk">Token GitHub</label><input class="input mono" id="tk" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" required></div>' +
        '<div class="field"><label for="tkExp">Token ważny do (opcjonalnie)</label><input class="input" id="tkExp" type="date"><div class="help">Panel przypomni Ci o wymianie 30 dni wcześniej.</div></div>' +
        '<div class="form-grid">' +
          '<div class="field"><label for="np1">Ustal hasło do panelu</label><input class="input" id="np1" type="password" autocomplete="new-password" minlength="6" required></div>' +
          '<div class="field"><label for="np2">Powtórz hasło</label><input class="input" id="np2" type="password" autocomplete="new-password" minlength="6" required></div>' +
        '</div>' +
        '<p class="help" style="margin-top:0">Hasło (min. 6 znaków) chroni token na tym urządzeniu. Na każdym nowym urządzeniu wklejasz token i ustalasz hasło od nowa.</p>' +
        '<details style="margin-bottom:16px"><summary class="linkish" style="list-style:none">Zaawansowane: inne repozytorium</summary>' +
          '<div class="form-grid three" style="margin-top:12px">' +
            '<div class="field"><label for="rOwner">Właściciel</label><input class="input" id="rOwner" value="' + esc(S.repo.owner) + '"></div>' +
            '<div class="field"><label for="rRepo">Repozytorium</label><input class="input" id="rRepo" value="' + esc(S.repo.repo) + '"></div>' +
            '<div class="field"><label for="rBranch">Gałąź</label><input class="input" id="rBranch" value="' + esc(S.repo.branch) + '"></div>' +
          '</div></details>' +
        '<button class="btn btn-lg btn-block" type="submit">' + icon('lock') + 'Połącz i zapisz</button>' +
      '</form>' +
      '<div class="login-links"><a class="linkish" href="../">← Wróć na stronę</a>' +
        (vault ? '<button class="linkish" type="button" id="backPw">Mam już hasło</button>' : '') + '</div>', true);

    if (vault) $('#backPw').addEventListener('click', () => renderLogin());
    else offerMove();
    $('#tk').focus();
    $('#setupForm').addEventListener('submit', async e => {
      e.preventDefault();
      const token = $('#tk').value.trim();
      const p1 = $('#np1').value, p2 = $('#np2').value, exp = $('#tkExp').value;
      if (!token) return renderLogin('Wklej token GitHub.', true);
      if (p1.length < 6) return renderLogin('Hasło musi mieć co najmniej 6 znaków.', true);
      if (p1 !== p2) return renderLogin('Hasła nie są takie same.', true);
      const repo = { owner: $('#rOwner').value.trim(), repo: $('#rRepo').value.trim(), branch: $('#rBranch').value.trim() || 'main' };
      if (repo.owner !== S.repo.owner || repo.repo !== S.repo.repo || repo.branch !== S.repo.branch) {
        S.repo = repo;
        localStorage.setItem(REPO_KEY, JSON.stringify(repo));
      }
      S.token = token;
      busy(true, 'Sprawdzanie tokenu…');
      try {
        await gh(R());
      } catch (err) {
        busy(false);
        S.token = null;
        return renderLogin(err instanceof AuthError ? 'GitHub odrzucił token. Sprawdź, czy został skopiowany w całości.' : friendlyError(err), true);
      }
      localStorage.setItem(VAULT_KEY, JSON.stringify(await encryptToken(token, p1)));
      sessionStorage.setItem(SESSION_KEY, token);
      setExpiry(exp);
      busy(false);
      startApp();
    });
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    S.token = null;
    S.guard = null;
    stopDeploy();
    renderLogin();
  }

  /* ---------- Szkielet aplikacji ---------- */
  const ROUTES = [
    ['', 'Pulpit', 'home', renderDashboard],
    ['ogloszenia', 'Ogłoszenia', 'tag', renderListings],
    ['kalkulator', 'Kalkulator', 'calculator', renderCalculator],
    ['tresc', 'Treść strony', 'file', renderContent],
    ['kontakt', 'Kontakt i linki', 'chat', renderContact],
    ['ustawienia', 'Ustawienia', 'sliders', renderSettings]
  ];

  async function startApp() {
    app.innerHTML = '<div class="adm-loading"><div style="text-align:center"><div class="spinner" style="margin:0 auto 14px"></div><span class="muted">Wczytywanie danych…</span></div></div>';
    try {
      await loadData();
    } catch (e) {
      if (e instanceof AuthError) {
        sessionStorage.removeItem(SESSION_KEY);
        S.token = null;
        return renderLogin('Token wygasł albo został usunięty na GitHubie. Wygeneruj nowy i zaloguj się ponownie.', true);
      }
      loginShell('<h1>Nie udało się wczytać danych</h1><div class="err">' + esc(friendlyError(e)) + '</div>' +
        '<button class="btn btn-block" type="button" id="retry">' + icon('refresh') + 'Spróbuj ponownie</button>' +
        '<div class="login-links"><button class="linkish" type="button" id="out">Wyloguj</button></div>');
      $('#retry').addEventListener('click', startApp);
      $('#out').addEventListener('click', logout);
      return;
    }
    shell();
    route();
    checkDeploy();
  }

  function shell() {
    const name = (S.data.site.brand && S.data.site.brand.name) || 'BanSwap Team';
    app.innerHTML =
      '<div class="adm">' +
        '<aside class="adm-side">' +
          '<a class="brand" href="#/"><img src="../assets/img/logo.svg" alt=""><span>' + esc(name) + '<small>Panel admina</small></span></a>' +
          '<nav class="adm-nav" id="admNav">' + ROUTES.map(r =>
            '<a href="#/' + r[0] + '" data-r="' + r[0] + '">' + icon(r[2]) + r[1] + (r[0] === 'ogloszenia' ? '<span class="badge-n" id="navCount"></span>' : '') + '</a>').join('') +
          '</nav>' +
          '<div class="adm-side-foot">' +
            '<div class="deploy" id="deploy"><i class="d"></i><span></span></div>' +
            '<a class="btn btn-ghost btn-sm hide-m" href="../" target="_blank" rel="noopener">' + icon('external') + 'Zobacz stronę</a>' +
            '<button class="btn btn-ghost btn-sm" type="button" id="logoutBtn" title="Wyloguj">' + icon('logout') + '<span class="hide-m">Wyloguj</span></button>' +
          '</div>' +
        '</aside>' +
        '<main class="adm-main" id="view"></main>' +
      '</div>' +
      '<div class="savebar" id="savebar"><span>Masz niezapisane zmiany</span>' +
        '<button class="btn btn-ghost btn-sm" type="button" id="discardBtn">Odrzuć</button>' +
        '<button class="btn btn-sm" type="button" id="saveBtn">' + icon('upload') + 'Zapisz i opublikuj</button></div>';

    setDeploy(deploy.state, deploy.text);
    $('#logoutBtn').addEventListener('click', async () => {
      if ((dirtyDocs().length || (S.guard && S.guard())) &&
        !(await confirmDialog('Wylogować?', 'Masz niezapisane zmiany. Po wylogowaniu zostaną utracone.', 'Wyloguj', true))) return;
      logout();
    });
    $('#saveBtn').addEventListener('click', saveDocs);
    $('#discardBtn').addEventListener('click', async () => {
      if (!(await confirmDialog('Odrzucić zmiany?', 'Niezapisane zmiany w: ' + dirtyDocs().map(d => DOC_NAMES[d]).join(', ') + ' zostaną cofnięte.', 'Odrzuć', true))) return;
      dirtyDocs().forEach(d => { S.data[d] = JSON.parse(S.orig[d]); });
      S.pending = [];
      rerender();
      updateSavebar();
    });

    const view = $('#view');
    view.addEventListener('input', onBind);
    view.addEventListener('change', onBind);
    view.addEventListener('click', onListAction);
    view.addEventListener('change', onUpload);
  }

  function updateNavCount() {
    const el = document.getElementById('navCount');
    if (el) el.textContent = S.data.listings.items.filter(i => i.status === 'active').length || '';
  }

  function route() {
    if (!document.getElementById('view')) return;
    const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const r = ROUTES.find(x => x[0] === parts[0]) || ROUTES[0];
    document.querySelectorAll('#admNav a').forEach(a => a.classList.toggle('active', a.dataset.r === r[0]));
    S.route = r[0];
    S.guard = null;
    S.rerender = () => r[3](parts.slice(1));
    window.scrollTo(0, 0);
    S.rerender();
    updateSavebar();
    updateNavCount();
  }

  window.addEventListener('hashchange', () => {
    if (S.guard && S.guard()) {
      if (!window.confirm('Masz niezapisane zmiany w ogłoszeniu. Wyjść bez zapisywania?')) {
        history.replaceState(null, '', S.lastHash || '#/');
        return;
      }
    }
    S.lastHash = location.hash;
    route();
  });
  window.addEventListener('beforeunload', e => {
    if (S.token && (dirtyDocs().length || (S.guard && S.guard()))) { e.preventDefault(); e.returnValue = ''; }
  });

  function rerender() {
    if (!S.rerender) return;
    const y = window.scrollY;
    const open = Array.from(document.querySelectorAll('#view details[data-key]')).map(d => d.dataset.key + ':' + (d.open ? 1 : 0));
    S.rerender();
    open.forEach(s => {
      const [k, v] = s.split(':');
      const d = document.querySelector('#view details[data-key="' + k + '"]');
      if (d) d.open = v === '1';
    });
    window.scrollTo(0, y);
  }

  function updateSavebar() {
    const bar = document.getElementById('savebar');
    if (!bar) return;
    const d = dirtyDocs();
    bar.classList.toggle('show', d.length > 0);
    if (d.length) bar.querySelector('span').textContent = 'Niezapisane zmiany: ' + d.map(x => DOC_NAMES[x]).join(', ');
  }

  function view(html, doc) {
    const v = document.getElementById('view');
    if (doc) v.dataset.doc = doc; else delete v.dataset.doc;
    v.innerHTML = html;
  }
  function top(title, sub, actions) {
    return '<div class="adm-top"><div><h1>' + esc(title) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' +
      (actions ? '<div class="adm-actions">' + actions + '</div>' : '') + '</div>';
  }

  async function saveDocs() {
    const docs = dirtyDocs();
    if (!docs.length) return;
    const C = S.data.calculator;
    if (docs.includes('calculator')) {
      const used = new Set(C.models.filter(m => !String(m.id).startsWith('new-')).map(m => m.id));
      C.models.forEach(m => {
        if (!String(m.id).startsWith('new-')) return;
        let id = slugify(m.name), n = 2;
        while (used.has(id)) id = slugify(m.name) + '-' + n++;
        used.add(id);
        m.id = id;
      });
      const odd = priceWarnings();
      if (odd.length && !(await confirmDialog('Sprawdź ceny przed zapisaniem', 'Te zmiany wyglądają na pomyłkę:', 'Zapisz mimo to', true,
        '<ul class="odd-list">' + odd.slice(0, 12).map(x => '<li>' + x + '</li>').join('') + (odd.length > 12 ? '<li>…i jeszcze ' + (odd.length - 12) + '</li>' : '') + '</ul>'))) return;
    }
    if (docs.includes('legal')) S.data.legal.updated = isoDay(new Date());
    const files = [], expect = {};
    docs.forEach(d => {
      files.push({ path: DOCS[d], text: JSON.stringify(S.data[d], null, 2) + '\n' });
      expect[DOCS[d]] = S.shas[DOCS[d]];
    });
    const usedPaths = JSON.stringify(S.data.site);
    S.pending.filter(u => usedPaths.includes('"' + u.path + '"')).forEach(u => files.push({ path: u.path, base64: u.base64 }));
    const ok = await runCommit(files, 'Panel: ' + docs.map(d => DOC_NAMES[d]).join(' + '), expect, () => {
      docs.forEach(d => {
        S.shas[DOCS[d]] = files.find(f => f.path === DOCS[d]).sha;
        snapshot(d);
        localStorage.removeItem('bs_preview_' + d);
      });
      S.pending = [];
    });
    if (ok) rerender();
  }

  // Literówki: cena zmieniona o ponad 40% albo skup po cenie, za którą telefony się sprzedaje
  function priceWarnings() {
    const was = {};
    (JSON.parse(S.orig.calculator).models || []).forEach(m => Object.keys(m.prices || {}).forEach(s => { was[m.id + '|' + s] = { price: Number(m.prices[s]) || 0, on: m.active !== false }; }));
    const out = [];
    S.data.calculator.models.forEach(m => Object.keys(m.active === false ? {} : m.prices || {}).forEach(s => {
      const now = Number(m.prices[s]) || 0, o = was[m.id + '|' + s] || { price: 0, on: false };
      if (!now || (now === o.price && o.on)) return;
      const name = '<b>' + esc(m.name) + ' ' + esc(BS.storageLabel(s)) + '</b>: ', r = mkRow(m.name, s);
      if (now < 0) out.push(name + 'cena poniżej zera');
      else if (o.price && (now > o.price * 1.4 || now < o.price * 0.6)) out.push(name + BS.price(o.price) + ' → ' + BS.price(now));
      else if (r && now >= r.median) out.push(name + 'płacisz ' + BS.price(now) + ', a na rynku kosztuje ' + BS.price(r.median));
    }));
    return out;
  }

  function previewDoc(doc, page) {
    try {
      localStorage.setItem('bs_preview_' + doc, JSON.stringify(S.data[doc]));
    } catch (e) { toast('Nie udało się otworzyć podglądu'); return; }
    window.open('../' + page + '?preview=1', '_blank', 'noopener');
  }

  /* ---------- Wiązanie pól formularzy ---------- */
  function readVal(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.dataset.type === 'number') return el.value === '' ? '' : Number(el.value);
    if (el.dataset.type === 'lines') return el.value.split('\n').map(s => s.trim()).filter(Boolean);
    return el.value;
  }
  function onBind(e) {
    const el = e.target;
    if (!el.dataset || !el.dataset.bind) return;
    const holder = el.closest('[data-doc]');
    if (!holder) return;
    const doc = holder.dataset.doc;
    if (e.type === 'input' && (el.type === 'checkbox' || el.tagName === 'SELECT')) return;
    if (e.type === 'change' && !(el.type === 'checkbox' || el.tagName === 'SELECT')) return;
    setPath(S.data[doc], el.dataset.bind, readVal(el));
    if (el.dataset.single && el.checked) {
      const opts = getPath(S.data[doc], el.dataset.single);
      const mine = el.dataset.bind.split('.').slice(-2)[0];
      opts.forEach((o, i) => { if (String(i) !== mine) o.default = false; });
      rerender();
    } else if (el.hasAttribute('data-rerender')) {
      rerender();
    }
    if (doc === 'calculator') {
      const bp = document.getElementById('batPreview');
      if (bp) bp.innerHTML = batPreviewHtml();
      document.querySelectorAll('[data-optprev]').forEach(el => { el.innerHTML = optPreviewHtml(Number(el.dataset.optprev)); });
      if (/prices|name/.test(el.dataset.bind)) mkHints();
      const at = document.getElementById('alignTable');
      if (at && /prices|name|active/.test(el.dataset.bind)) {
        at.innerHTML = alignTableHtml();
        const sm = document.querySelector('details[data-key="align"] summary small');
        if (sm) { const n = alignPrices().length; sm.textContent = n ? 'Do poprawy: ' + cen(n, true) : 'Wszystkie ceny się zgadzają'; }
      }
    }
    const sum = el.closest('.list-item');
    if (sum && el.dataset.sum !== undefined) {
      const t = sum.querySelector('.li-title');
      if (t) t.textContent = el.value;
    }
    updateSavebar();
  }

  function fields(doc) {
    const v = p => { const x = getPath(S.data[doc], p); return x == null ? '' : x; };
    const id = p => 'f_' + doc + '_' + p.replace(/\W/g, '_');
    const wrap = (p, label, inner, o) =>
      '<div class="field ' + ((o && o.cls) || '') + '"><label for="' + id(p) + '">' + label + '</label>' + inner +
      (o && o.help ? '<div class="help">' + o.help + '</div>' : '') + '</div>';
    return {
      text(p, label, o) {
        o = o || {};
        return wrap(p, label, '<input class="input" id="' + id(p) + '" data-bind="' + p + '" value="' + esc(v(p)) + '"' +
          (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + (o.sum ? ' data-sum' : '') +
          (o.list ? ' list="' + o.list + '"' : '') + '>', o);
      },
      area(p, label, o) {
        o = o || {};
        return wrap(p, label, '<textarea class="textarea" id="' + id(p) + '" rows="' + (o.rows || 3) + '" data-bind="' + p + '"' +
          (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '>' + esc(v(p)) + '</textarea>', o);
      },
      num(p, label, o) {
        o = o || {};
        const input = '<input class="input" type="number" id="' + id(p) + '" data-type="number" data-bind="' + p + '" value="' + esc(v(p)) + '"' +
          (o.min != null ? ' min="' + o.min + '"' : '') + (o.max != null ? ' max="' + o.max + '"' : '') + (o.step ? ' step="' + o.step + '"' : '') + '>';
        return wrap(p, label, o.suffix ? '<div class="input-group">' + input + '<span class="suffix">' + esc(o.suffix) + '</span></div>' : input, o);
      },
      lines(p, label, o) {
        o = o || {};
        const arr = v(p);
        return wrap(p, label, '<textarea class="textarea" id="' + id(p) + '" rows="' + (o.rows || 3) + '" data-type="lines" data-bind="' + p + '">' +
          esc(Array.isArray(arr) ? arr.join('\n') : arr) + '</textarea>', Object.assign({ help: 'Każda pozycja w osobnej linii.' }, o));
      },
      toggle(p, label, o) {
        o = o || {};
        return '<div class="field ' + (o.cls || '') + '"><label class="switch"><input type="checkbox" data-bind="' + p + '"' + (v(p) ? ' checked' : '') +
          (o.rerender ? ' data-rerender' : '') + '><span class="sw"></span>' + label + '</label>' + (o.help ? '<div class="help" style="margin-top:6px">' + o.help + '</div>' : '') + '</div>';
      },
      select(p, label, opts, o) {
        o = o || {};
        const cur = String(v(p));
        return wrap(p, label, '<select class="select" id="' + id(p) + '" data-bind="' + p + '"' + (o.rerender ? ' data-rerender' : '') + '>' +
          opts.map(x => '<option value="' + esc(x[0]) + '"' + (String(x[0]) === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>', o);
      },
      icon(p, label) {
        const cur = v(p);
        const opts = Object.keys(BS.ICON_LABELS).map(k => [k, BS.ICON_LABELS[k]]);
        if (cur && !BS.ICON_LABELS[cur]) opts.unshift([cur, cur]);
        return this.select(p, label, opts);
      },
      image(p, label, o) {
        o = o || {};
        const src = assetUrl(v(p));
        return '<div class="field ' + (o.cls || '') + '"><span class="label">' + label + '</span><div class="img-field">' +
          '<div class="preview-hero">' + (src ? '<img src="' + esc(src) + '" alt="">' : icon('image')) + '</div>' +
          '<div><label class="btn btn-ghost btn-sm">' + icon('upload') + 'Wgraj nowe<input type="file" accept="image/*" hidden data-upload="' + p + '" data-max="' + (o.max || 1400) + '"></label>' +
          '<div class="help" style="margin-top:8px">' + (o.help || 'PNG z przezroczystym tłem wygląda najlepiej.') + '</div>' +
          '<div class="mono muted-2" style="margin-top:4px;word-break:break-all">' + esc(v(p)) + '</div></div></div></div>';
      }
    };
  }

  function listEd(doc, path, render, newItem, o) {
    o = o || {};
    S.newItem[doc + ':' + path] = newItem;
    const arr = getPath(S.data[doc], path) || [];
    return '<div class="list">' + arr.map((it, i) =>
      '<div class="list-item"><div class="li-head"><span class="li-num">' + (i + 1) + '</span><span class="li-title">' + esc(o.sum ? o.sum(it) : '') + '</span>' +
        '<div class="li-actions">' +
          '<button type="button" class="ib" data-la="up" data-ldoc="' + doc + '" data-path="' + path + '" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' title="Wyżej">' + icon('up') + '</button>' +
          '<button type="button" class="ib" data-la="down" data-ldoc="' + doc + '" data-path="' + path + '" data-i="' + i + '"' + (i === arr.length - 1 ? ' disabled' : '') + ' title="Niżej">' + icon('down') + '</button>' +
          '<button type="button" class="ib danger" data-la="del" data-ldoc="' + doc + '" data-path="' + path + '" data-i="' + i + '" title="Usuń">' + icon('trash') + '</button>' +
        '</div></div>' +
        '<div class="li-body">' + render(path + '.' + i, it, i) + '</div></div>').join('') + '</div>' +
      '<div class="add-row"><button type="button" class="btn btn-ghost btn-sm" data-la="add" data-ldoc="' + doc + '" data-path="' + path + '">' + icon('plus') + (o.add || 'Dodaj') + '</button></div>';
  }

  function moveIn(arr, i, d) {
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }

  async function onListAction(e) {
    const b = e.target.closest('[data-la],[data-ma],[data-ga],[data-oa]');
    if (!b) return;
    const C = S.data.calculator;
    if (b.dataset.la) {
      const doc = b.dataset.ldoc, path = b.dataset.path, i = Number(b.dataset.i);
      let arr = getPath(S.data[doc], path);
      if (!Array.isArray(arr)) { arr = []; setPath(S.data[doc], path, arr); }
      if (b.dataset.la === 'add') arr.push(S.newItem[doc + ':' + path]());
      if (b.dataset.la === 'del') arr.splice(i, 1);
      if (b.dataset.la === 'up') moveIn(arr, i, -1);
      if (b.dataset.la === 'down') moveIn(arr, i, 1);
    } else if (b.dataset.ma) {
      const i = Number(b.dataset.i), m = C.models[i];
      const act = b.dataset.ma;
      if (act === 'addsize') return;
      if (act === 'up') moveIn(C.models, i, -1);
      if (act === 'down') moveIn(C.models, i, 1);
      if (act === 'dup') {
        const c = clone(m);
        c.id = rid('new-');
        c.name = m.name + ' (kopia)';
        C.models.splice(i + 1, 0, c);
      }
      if (act === 'del') {
        if (!(await confirmDialog('Usunąć model?', '„' + (m.name || 'bez nazwy') + '” zniknie z kalkulatora po zapisaniu zmian.', 'Usuń', true))) return;
        C.models.splice(i, 1);
      }
      if (act === 'rmsize') delete m.prices[b.dataset.size];
      if (act === 'add') {
        const last = C.models[C.models.length - 1];
        C.models.push({ id: rid('new-'), brand: last ? last.brand : 'Apple', name: '', active: true, prices: { '128': '' } });
        S.cq = '';
        rerender();
        updateSavebar();
        const inputs = document.querySelectorAll('[data-bind$=".name"]');
        if (inputs.length) { inputs[inputs.length - 1].focus(); inputs[inputs.length - 1].scrollIntoView({ block: 'center' }); }
        return;
      }
    } else if (b.dataset.ga) {
      const gi = Number(b.dataset.g);
      if (b.dataset.ga === 'up') moveIn(C.groups, gi, -1);
      if (b.dataset.ga === 'down') moveIn(C.groups, gi, 1);
      if (b.dataset.ga === 'del') {
        if (!(await confirmDialog('Usunąć sekcję?', 'Sekcja „' + (C.groups[gi].title || '') + '” i wszystkie jej opcje znikną z kalkulatora po zapisaniu.', 'Usuń', true))) return;
        C.groups.splice(gi, 1);
      }
      if (b.dataset.ga === 'add') C.groups.push({ id: rid('g'), title: 'Nowa sekcja', type: 'multi', options: [{ id: rid('o'), label: 'Nowa opcja', value: 0, unit: 'zl' }] });
    } else if (b.dataset.oa) {
      const g = C.groups[Number(b.dataset.g)], oi = Number(b.dataset.o);
      if (b.dataset.oa === 'add') g.options.push({ id: rid('o'), label: '', value: 0, unit: 'zl' });
      if (b.dataset.oa === 'up') moveIn(g.options, oi, -1);
      if (b.dataset.oa === 'down') moveIn(g.options, oi, 1);
      if (b.dataset.oa === 'del') g.options.splice(oi, 1);
    }
    rerender();
    updateSavebar();
  }

  /* ---------- Zdjęcia ---------- */
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }
  async function processImage(file, o) {
    o = o || {};
    if (file.type === 'image/svg+xml') {
      return { base64: await blobToBase64(file), ext: 'svg', url: URL.createObjectURL(file) };
    }
    const src = URL.createObjectURL(file);
    let img;
    try {
      img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('Nie udało się odczytać pliku „' + file.name + '”. Zapisz zdjęcie jako JPG lub PNG i spróbuj ponownie.'));
        i.src = src;
      });
    } finally { setTimeout(() => URL.revokeObjectURL(src), 1000); }
    const max = o.max || 1600;
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const jpeg = o.jpeg || file.type === 'image/jpeg' || /hei[cf]/i.test(file.type);
    if (jpeg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(res => c.toBlob(res, jpeg ? 'image/jpeg' : 'image/png', 0.85));
    if (!blob) throw new Error('Nie udało się przetworzyć zdjęcia „' + file.name + '”.');
    return { base64: await blobToBase64(blob), ext: jpeg ? 'jpg' : 'png', url: URL.createObjectURL(blob), size: blob.size };
  }

  async function onUpload(e) {
    const el = e.target;
    if (!el.dataset || !el.dataset.upload || !el.files || !el.files[0]) return;
    const holder = el.closest('[data-doc]');
    const doc = holder && holder.dataset.doc;
    if (doc !== 'site') return;
    busy(true, 'Przygotowywanie zdjęcia…');
    try {
      const r = await processImage(el.files[0], { max: Number(el.dataset.max) || 1400 });
      const path = 'uploads/site/' + rid() + '.' + r.ext;
      S.pending.push({ path, base64: r.base64 });
      S.blobUrls[path] = r.url;
      setPath(S.data.site, el.dataset.upload, path);
      busy(false);
      rerender();
      updateSavebar();
    } catch (err) {
      busy(false);
      alertDialog('Problem ze zdjęciem', err.message);
    }
  }

  /* ======================================================================
     WIDOKI
     ====================================================================== */

  /* ---------- Stan strony (Pulpit) ---------- */
  const isoDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const days = n => n + (n === 1 ? ' dzień' : ' dni');
  // field: pole, do którego panel przewinie po przejściu
  const go = (hash, label, field) => '<a class="btn btn-ghost btn-sm" href="#/' + hash + '"' + (field ? ' data-field="' + field + '"' : '') + '>' + label + '</a>';
  const HOOK_FIELD = 'dcHook';

  // Data ważności tokenu: GitHub nie podaje jej przeglądarce, więc wpisuje ją użytkownik
  function setExpiry(v) {
    if (v) localStorage.setItem(EXPIRY_KEY, v); else localStorage.removeItem(EXPIRY_KEY);
  }
  function tokenDays() {
    const v = localStorage.getItem(EXPIRY_KEY);
    if (!v) return null;
    if (v === 'never') return Infinity;
    const d = new Date(v + 'T23:59:59');
    return isNaN(d) ? null : Math.floor((d - Date.now()) / 86400000);
  }

  const HEALTH = [
    ['Zgłoszenia od klientów', async () => {
      const c = S.data.site.contact || {}, hook = BS.discordHook(c.discordHook);
      if (!hook) {
        return c.formEndpoint ? ['ok', 'Przychodzą na e-mail przez Formspree.']
          : ['bad', 'Brak webhooka Discord. Klient musi sam wysłać SMS albo e-mail.', go('kontakt', 'Ustaw', HOOK_FIELD)];
      }
      let res = null;
      try { res = await BS.request(hook, { cache: 'no-store' }, 10000); } catch (e) { /* brak połączenia */ }
      if (res && res.ok) return ['ok', 'Discord je przyjmuje.'];
      if (res && [401, 403, 404].includes(res.status)) return ['bad', 'Webhook został usunięty na Discordzie, więc zgłoszenia nie dochodzą. Utwórz nowy i wklej jego adres.', go('kontakt', 'Napraw', HOOK_FIELD)];
      return ['warn', 'Nie udało się teraz połączyć z Discordem.'];
    }],
    ['Skan rynku', async () => {
      await loadMarket();
      while (S.market.loading) await mkWait(150);
      const m = S.market, scan = '<button class="btn btn-ghost btn-sm" type="button" data-hc="scan">Skanuj teraz</button>';
      if (m.run || m.starting) return ['ok', 'Właśnie trwa, zwykle 30–40 minut.'];
      if (!m.data) return ['warn', 'Brak wyników skanu.', scan];
      const old = Math.floor((Date.now() - new Date(m.data.updatedAt)) / 86400000);
      return old >= 3 ? ['bad', 'Ostatni był ' + days(old) + ' temu, a powinien robić się codziennie.', scan] : ['ok', 'Ostatni: ' + esc(mkTime(m.data.updatedAt)) + '.'];
    }],
    ['Ceny skupu', async () => {
      await loadMarket();
      while (S.market.loading) await mkWait(150);
      const high = [];
      S.data.calculator.models.forEach(m => Object.keys(m.active === false ? {} : m.prices || {}).forEach(s => {
        const p = Number(m.prices[s]) || 0, r = mkRow(m.name, s);
        if (p && r && p >= r.median) high.push(esc(m.name) + ' ' + esc(BS.storageLabel(s)) + ' (' + BS.price(p) + ', rynek ' + BS.price(r.median) + ')');
      }));
      if (!S.market.data) return ['warn', 'Bez skanu nie da się ich porównać z rynkiem.'];
      return high.length ? ['warn', 'Płacisz tyle co rynek albo więcej: ' + high.slice(0, 4).join(', ') + (high.length > 4 ? ' i jeszcze ' + (high.length - 4) : '') + '.', go('kalkulator', 'Zmień')]
        : ['ok', 'Wszystkie niższe niż typowa cena na rynku.'];
    }],
    ['Codzienna kontrola', async () => {
      const mine = [MARKET_WORKFLOW, CHECK_WORKFLOW, IMPORT_WORKFLOW];
      let flows = [], run = null;
      try {
        flows = ((await gh(R() + '/actions/workflows?per_page=100')) || {}).workflows || [];
        const r = await gh(R() + '/actions/workflows/' + CHECK_WORKFLOW + '/runs?per_page=1&status=completed');
        run = ((r && r.workflow_runs) || [])[0];
      } catch (e) {
        if (e instanceof AuthError) throw e;
        if (e.status === 403) return ['warn', 'Token nie ma uprawnienia „Actions: Read and write”, więc nie da się tego sprawdzić.', go('ustawienia', 'Token', 'tNew')];
      }
      const off = flows.filter(w => mine.includes(String(w.path).split('/').pop()) && w.state !== 'active');
      if (off.length) {
        return ['bad', 'GitHub wyłączył zadania: ' + esc(off.map(w => w.name).join(', ')) + '.',
          '<button class="btn btn-ghost btn-sm" type="button" data-hc="enable" data-ids="' + off.map(w => Number(w.id)).join(',') + '">Włącz</button>'];
      }
      // Discorda i skan sprawdzamy wyżej na bieżąco; ogłoszenia liczą się tylko, dopóki nie zmieniono linku albo statusu
      const h = await readJSON(HEALTH_PATH);
      const list = ((h && h.data && h.data.problems) || []).filter(p => {
        if (/^(hook|scan):/.test(p.id)) return false;
        if (!p.listing) return true;
        const it = S.data.listings.items.find(i => i.id === p.listing);
        return it && it.url === p.url && ['active', 'reserved'].includes(it.status);
      });
      if (list.length) return [list.some(p => p.level === 'bad') ? 'bad' : 'warn', list.map(p => esc(p.text)).join('<br>'), list.some(p => p.listing) ? go('ogloszenia', 'Ogłoszenia') : ''];
      if (!run) return ['ok', 'Włączona, pierwszy raz zrobi się w ciągu doby.'];
      return ['ok', 'Strona i linki do ogłoszeń działają. Ostatnia: ' + esc(mkTime(run.run_started_at || run.created_at)) + '.'];
    }],
    ['Token GitHub', async () => {
      const n = tokenDays();
      if (n === null) return ['warn', 'Wpisz, do kiedy jest ważny, a panel przypomni o wymianie.', go('ustawienia', 'Wpisz', 'expDate')];
      if (n === Infinity) return ['ok', 'Bezterminowy.'];
      if (n < 0) return ['bad', 'Data ważności minęła. Utwórz nowy token, bo panel przestanie zapisywać zmiany.', go('ustawienia', 'Wymień', 'tNew')];
      return n <= 30 ? ['warn', 'Wygasa za ' + days(n) + '. Utwórz nowy, zanim panel przestanie działać.', go('ustawienia', 'Wymień', 'tNew')] : ['ok', 'Ważny jeszcze ' + days(n) + '.'];
    }],
    ['Dane właściciela', async () => {
      const o = S.data.legal.owner || {};
      return o.name && o.address ? ['ok', 'Są w regulaminie i polityce prywatności.']
        : ['warn', 'Prawo wymaga, żeby na stronie było imię i nazwisko (albo nazwa firmy) i adres tego, kto ją prowadzi.', go('kontakt', 'Uzupełnij', 'f_legal_owner_name')];
    }]
  ];

  async function loadHealth() {
    const ul = document.getElementById('health');
    if (!ul) return;
    const head = document.getElementById('healthSum');
    const id = S.healthRun = (S.healthRun || 0) + 1;
    head.textContent = 'Sprawdzam…';
    head.className = 'muted';
    ul.innerHTML = HEALTH.map(h => '<li><i class="d"></i><div><b>' + h[0] + '</b><small>Sprawdzam…</small></div></li>').join('');
    const levels = await Promise.all(HEALTH.map(async (h, i) => {
      let r;
      try { r = await h[1](); } catch (e) {
        if (e instanceof AuthError) { if (S.token) handleError(e); return 'warn'; }
        r = ['warn', 'Nie udało się sprawdzić: ' + esc(friendlyError(e))];
      }
      const li = ul.children[i];
      if (li && S.healthRun === id) {
        li.className = r[0];
        li.innerHTML = '<i class="d"></i><div><b>' + h[0] + '</b><small>' + r[1] + '</small></div>' + (r[2] || '');
      }
      return r[0];
    }));
    if (S.healthRun !== id || !document.getElementById('healthSum')) return;
    const todo = levels.filter(l => l !== 'ok').length;
    head.textContent = todo ? 'Do zrobienia: ' + todo : 'Wszystko działa';
    head.className = levels.includes('bad') ? 'neg' : todo ? 'warn-t' : 'pos';
  }

  async function onHealthAction(e) {
    const link = e.target.closest('[data-field]');
    if (link) {
      setTimeout(() => {
        const el = document.getElementById(link.dataset.field);
        if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
      }, 150);
      return;
    }
    const b = e.target.closest('[data-hc]');
    if (!b) return;
    if (b.dataset.hc === 'scan') { mkStart().then(loadHealth); return; }
    b.disabled = true;
    try {
      for (const id of b.dataset.ids.split(',')) await gh(R() + '/actions/workflows/' + id + '/enable', { method: 'PUT' });
      toast('Włączone');
    } catch (err) {
      if (err instanceof AuthError) { handleError(err); return; }
      alertDialog('Nie udało się włączyć', err.status === 403 ? 'Token nie ma uprawnienia „Actions: Read and write”. Włącz zadania na GitHubie w zakładce Actions albo dodaj to uprawnienie do tokenu.' : friendlyError(err));
    }
    loadHealth();
  }

  /* ---------- Pulpit ---------- */
  function renderDashboard() {
    const items = S.data.listings.items;
    const n = s => items.filter(i => i.status === s).length;
    const models = (S.data.calculator.models || []).filter(m => m.active !== false).length;
    view(
      top('Cześć! 👋', 'Tu zarządzasz ogłoszeniami, wyceną i treścią strony.',
        '<a class="btn" href="#/ogloszenia/nowe">' + icon('plus') + 'Dodaj ogłoszenie</a>') +
      '<div class="kpis">' +
        '<div class="kpi g"><small>Aktywne ogłoszenia</small><b>' + n('active') + '</b></div>' +
        '<div class="kpi a"><small>Zarezerwowane</small><b>' + n('reserved') + '</b></div>' +
        '<div class="kpi r"><small>Sprzedane</small><b>' + n('sold') + '</b></div>' +
        '<div class="kpi"><small>Modele w kalkulatorze</small><b>' + models + '</b></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><h2>Stan strony</h2><span class="health-sum"><span id="healthSum"></span>' +
        '<button class="ib" type="button" id="refHealth" title="Sprawdź ponownie">' + icon('refresh') + '</button></span></div><ul class="health" id="health"></ul></div>' +
      '<div class="cols">' +
        '<div class="panel"><h2>Szybkie akcje</h2><div class="quick">' +
          '<a href="#/ogloszenia/nowe"><span class="icon-box">' + icon('plus') + '</span>Dodaj ogłoszenie</a>' +
          '<a href="#/kalkulator"><span class="icon-box">' + icon('calculator') + '</span>Zmień ceny wyceny</a>' +
          '<a href="#/tresc"><span class="icon-box">' + icon('file') + '</span>Edytuj treść strony</a>' +
          '<a href="#/kontakt"><span class="icon-box">' + icon('chat') + '</span>Kontakt i pasek ogłoszeń</a>' +
          '<a href="../" target="_blank" rel="noopener"><span class="icon-box">' + icon('external') + '</span>Zobacz stronę</a>' +
        '</div></div>' +
        '<div class="panel"><div class="panel-head"><h2>Ostatnie zmiany</h2><button class="ib" type="button" id="refCommits" title="Odśwież">' + icon('refresh') + '</button></div>' +
          '<ul class="commits" id="commits"><li class="muted">Wczytywanie…</li></ul></div>' +
      '</div>' +
      '<div class="panel"><h2>Jak dodać telefon na sprzedaż?</h2><ol class="login-steps" style="margin:0">' +
        '<li>Wystaw telefon na OLX lub Allegro Lokalnie i skopiuj link do ogłoszenia.</li>' +
        '<li>Wejdź w <a href="#/ogloszenia/nowe">Ogłoszenia → Dodaj ogłoszenie</a> i wklej link. Zdjęcia, cena, model, pamięć, kolor, stan i opis pobiorą się same.</li>' +
        '<li>Sprawdź dane, popraw, jeśli trzeba, i kliknij „Zapisz i opublikuj”.</li>' +
        '<li>Gdy telefon się sprzeda, zmień status na „Sprzedane” na liście ogłoszeń.</li>' +
      '</ol></div>');
    loadCommits();
    loadHealth();
    $('#refCommits').addEventListener('click', loadCommits);
    $('#refHealth').addEventListener('click', () => { if (S.market) S.market.loadedAt = 0; loadHealth(); });
    $('#health').addEventListener('click', onHealthAction);
  }

  async function loadCommits() {
    const ul = document.getElementById('commits');
    if (!ul) return;
    try {
      const list = await gh(R() + '/commits?per_page=8&sha=' + encodeURIComponent(S.repo.branch));
      if (!document.getElementById('commits')) return;
      ul.innerHTML = (list || []).map(c => {
        const msg = String(c.commit.message || '').split('\n')[0].replace(/^\[CF-Pages-Skip\]\s*/, '');
        const date = c.commit.author && c.commit.author.date;
        return '<li><span>' + esc(msg) + '</span><small title="' + esc(date ? new Date(date).toLocaleString('pl-PL') : '') + '">' + esc(ago(date)) + '</small></li>';
      }).join('') || '<li class="muted">Brak zmian</li>';
    } catch (e) {
      if (e instanceof AuthError) return handleError(e);
      ul.innerHTML = '<li class="muted">Nie udało się wczytać historii</li>';
    }
  }

  /* ---------- Ogłoszenia: lista ---------- */
  function renderListings(args) {
    if (args[0] === 'nowe') return renderEditor(null, false, args[1]);
    if (args[0]) return renderEditor(args[0], args[1] === 'kopia');
    const items = S.data.listings.items;
    const counts = { all: items.length };
    STATUSES.forEach(s => { counts[s[0]] = items.filter(i => i.status === s[0]).length; });
    view(
      top('Ogłoszenia', 'Telefony widoczne w zakładce „Ogłoszenia” na stronie. Kupujący przechodzą stąd do Twojej oferty na OLX lub Allegro.',
        '<a class="btn btn-ghost" href="../ogloszenia" target="_blank" rel="noopener">' + icon('eye') + 'Zobacz na stronie</a>' +
        '<a class="btn" href="#/ogloszenia/nowe">' + icon('plus') + 'Dodaj ogłoszenie</a>') +
      '<div class="toolbar"><input class="input" id="lq" type="search" placeholder="Szukaj ogłoszenia…" value="' + esc(S.lf.q) + '">' +
        '<div class="chips" id="lstat">' + [['all', 'Wszystkie']].concat(STATUSES).map(s =>
          '<button type="button" class="chip' + (S.lf.status === s[0] ? ' active' : '') + '" data-st="' + s[0] + '">' + s[1] + ' · ' + (counts[s[0]] || 0) + '</button>').join('') +
        '</div></div>' +
      '<div class="rows" id="lrows"></div>');
    renderRows();
    $('#lq').addEventListener('input', e => { S.lf.q = e.target.value; renderRows(); });
    $('#lstat').addEventListener('click', e => {
      const b = e.target.closest('[data-st]');
      if (!b) return;
      S.lf.status = b.dataset.st;
      document.querySelectorAll('#lstat .chip').forEach(c => c.classList.toggle('active', c === b));
      renderRows();
    });
    $('#lrows').addEventListener('change', onRowChange);
    $('#lrows').addEventListener('click', onRowClick);
  }

  function renderRows() {
    const box = document.getElementById('lrows');
    if (!box) return;
    const q = S.lf.q.toLowerCase().trim();
    const items = S.data.listings.items
      .filter(i => S.lf.status === 'all' || i.status === S.lf.status)
      .filter(i => !q || [i.title, i.model, i.storage, i.color].join(' ').toLowerCase().includes(q))
      .slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    if (!S.data.listings.items.length) {
      box.innerHTML = '<div class="empty"><div class="icon-box">' + icon('tag') + '</div><h3>Nie masz jeszcze ogłoszeń</h3>' +
        '<p>Dodaj pierwszy telefon. Wystarczy link do oferty na OLX lub Allegro Lokalnie, zdjęcia i cena.</p>' +
        '<div class="hero-actions"><a class="btn" href="#/ogloszenia/nowe">' + icon('plus') + 'Dodaj ogłoszenie</a></div></div>';
      return;
    }
    if (!items.length) { box.innerHTML = '<div class="empty"><h3>Brak ogłoszeń w tym widoku</h3><p>Zmień filtr albo wyszukiwaną frazę.</p></div>'; return; }
    box.innerHTML = items.map(it => {
      const p = BS.platform(it.platform);
      const img = assetUrl((it.images || [])[0]);
      const url = BS.safeUrl(it.url);
      return '<div class="row" data-id="' + esc(it.id) + '">' +
        '<a class="thumb" href="#/ogloszenia/' + encodeURIComponent(it.id) + '">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : icon('smartphone')) + '</a>' +
        '<div class="row-main"><b>' + esc(it.title || 'Bez tytułu') + '</b><div class="row-meta">' +
          (it.platform && it.platform !== 'other' ? '<span class="tag ' + p.tag + '">' + esc(p.label) + '</span>' : '') +
          (it.storage ? '<span>' + esc(it.storage) + '</span>' : '') +
          (it.createdAt ? '<span>Dodano ' + esc(fmtDate(it.createdAt)) + '</span>' : '') +
          (!url ? '<span style="color:var(--amber)">brak linku do oferty</span>' : '') +
          ((it.images || []).length ? '' : '<span style="color:var(--amber)">brak zdjęć</span>') +
        '</div></div>' +
        '<div class="row-price">' + BS.price(it.price) + '</div>' +
        '<div class="row-actions">' +
          '<select class="select status-sel s-' + esc(it.status) + '" data-act="status" aria-label="Status">' +
            STATUSES.map(s => '<option value="' + s[0] + '"' + (it.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select>' +
          '<button type="button" class="ib' + (it.featured ? ' on' : '') + '" data-act="feature" title="' + (it.featured ? 'Polecane (kliknij, żeby wyłączyć)' : 'Oznacz jako polecane') + '">' + icon('star') + '</button>' +
          '<a class="ib" href="#/ogloszenia/' + encodeURIComponent(it.id) + '" title="Edytuj">' + icon('edit') + '</a>' +
          '<a class="ib" href="../ogloszenie?id=' + encodeURIComponent(it.id) + '" target="_blank" rel="noopener" title="Zobacz na stronie">' + icon('eye') + '</a>' +
          (url ? '<a class="ib" href="' + esc(url) + '" target="_blank" rel="noopener" title="Otwórz ofertę w serwisie ' + esc(p.label) + '">' + icon('external') + '</a>' : '') +
          '<a class="ib" href="#/ogloszenia/' + encodeURIComponent(it.id) + '/kopia" title="Duplikuj">' + icon('copy') + '</a>' +
          '<button type="button" class="ib danger" data-act="delete" title="Usuń">' + icon('trash') + '</button>' +
        '</div></div>';
    }).join('');
  }

  function saveListings(newData, msg, extraFiles) {
    const files = (extraFiles || []).concat([{ path: DOCS.listings, text: JSON.stringify(newData, null, 2) + '\n' }]);
    const expect = {};
    expect[DOCS.listings] = S.shas[DOCS.listings];
    return runCommit(files, msg, expect, () => {
      S.data.listings = newData;
      S.shas[DOCS.listings] = files[files.length - 1].sha;
      snapshot('listings');
      updateNavCount();
    });
  }

  function unusedImages(paths, exceptId, data) {
    const used = new Set();
    (data || S.data.listings).items.filter(x => x.id !== exceptId).forEach(x => (x.images || []).forEach(p => used.add(p)));
    return paths.filter(p => p && p.startsWith('uploads/') && !used.has(p));
  }

  async function onRowChange(e) {
    const sel = e.target.closest('[data-act="status"]');
    if (!sel) return;
    const id = sel.closest('.row').dataset.id;
    const data = clone(S.data.listings);
    const it = data.items.find(x => x.id === id);
    it.status = sel.value;
    it.updatedAt = new Date().toISOString();
    const label = (STATUSES.find(s => s[0] === sel.value) || [])[1];
    await saveListings(data, 'Panel: „' + it.title + '” → ' + label);
    renderListings([]);
  }

  async function onRowClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.dataset.act === 'status') return;
    const id = b.closest('.row').dataset.id;
    const data = clone(S.data.listings);
    const idx = data.items.findIndex(x => x.id === id);
    const it = data.items[idx];
    if (b.dataset.act === 'feature') {
      it.featured = !it.featured;
      await saveListings(data, 'Panel: „' + it.title + '” ' + (it.featured ? 'polecane' : 'bez wyróżnienia'));
      renderListings([]);
    }
    if (b.dataset.act === 'delete') {
      if (!(await confirmDialog('Usunąć ogłoszenie?', '„' + it.title + '” zniknie ze strony razem ze zdjęciami. Ogłoszenie na OLX/Allegro zostaje bez zmian.\n\nJeśli telefon się sprzedał, możesz zamiast tego ustawić status „Sprzedane”.', 'Usuń', true))) return;
      data.items.splice(idx, 1);
      const files = unusedImages(it.images || [], it.id, data).map(p => ({ path: p, remove: true }));
      await saveListings(data, 'Panel: usunięto „' + it.title + '”', files);
      renderListings([]);
    }
  }

  /* ---------- Ogłoszenia: edytor ---------- */
  // prefill: link z wtyczki Deal Analyzer (#/ogloszenia/nowe/<adres ogłoszenia>)
  function renderEditor(id, isCopy, prefill) {
    const existing = id ? S.data.listings.items.find(i => i.id === id) : null;
    if (id && !existing) {
      view(top('Nie znaleziono ogłoszenia') + '<a class="btn" href="#/ogloszenia">Wróć do listy</a>');
      return;
    }
    const now = new Date().toISOString();
    const d = existing ? clone(existing) : {
      title: '', price: '', oldPrice: '', category: 'iPhone', model: '', storage: '', color: '', condition: '',
      battery: '', warranty: '', location: '', description: '', features: '', platform: 'olx', url: '',
      status: 'active', featured: false, images: []
    };
    if (Array.isArray(d.features)) d.features = d.features.join('\n');
    // Rozdziel zapisane informacje na zaznaczone pola i własne linie
    const featLines = String(d.features || '').split('\n').map(x => x.trim()).filter(Boolean);
    const featOn = new Set();
    const featCustom = [];
    featLines.forEach(l => {
      const hit = ALL_PRESETS.find(p => presetKey(p) === presetKey(l));
      if (hit) featOn.add(hit); else featCustom.push(l);
    });
    const isNew = !existing || isCopy;
    if (isNew) { d.id = rid('l'); d.createdAt = now; }
    if (isCopy) { d.title = d.title + ' (kopia)'; d.url = ''; d.status = 'active'; }
    const fromLink = !existing && prefill && BS.safeUrl(prefill) && BS.detectPlatform(prefill) !== 'other' ? prefill : '';
    if (fromLink) d.url = fromLink;
    const E = {
      d, isNew, dirty: !!isCopy, saved: false, platformManual: !!existing,
      images: (d.images || []).map(p => ({ path: p, url: assetUrl(p) })),
      origImages: existing && !isCopy ? (existing.images || []).slice() : [],
      importing: false, importFile: null, importedImages: new Set()
    };
    S.guard = () => E.dirty && !E.saved;

    const modelNames = Array.from(new Set((S.data.calculator.models || []).map(m => m.name).filter(Boolean)));
    const val = k => esc(d[k] == null ? '' : d[k]);
    const opt = (list, cur) => list.map(x => {
      const v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x;
      return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');

    view(
      top(isNew ? 'Nowe ogłoszenie' : 'Edycja ogłoszenia', '<a class="linkish" href="#/ogloszenia">← Wróć do listy</a>',
        !isNew ? '<a class="btn btn-ghost" href="../ogloszenie?id=' + encodeURIComponent(d.id) + '" target="_blank" rel="noopener">' + icon('eye') + 'Zobacz na stronie</a>' : '') +
      '<div id="edErr"></div>' +
      '<form class="editor" id="edForm" novalidate>' +
        '<div>' +
          '<div class="panel"><h2>Oferta w serwisie sprzedażowym</h2>' +
            '<div class="field"><label for="e_url">Link do ogłoszenia na OLX / Allegro Lokalnie</label>' +
              '<div class="url-row"><input class="input" id="e_url" data-f="url" type="url" inputmode="url" placeholder="https://www.olx.pl/d/oferta/…" value="' + val('url') + '">' +
              '<button class="btn btn-sm" type="button" id="impBtn">' + icon('sparkles') + 'Pobierz dane</button></div>' +
              '<div class="platform-detect" id="pDetect"></div><div id="impBox"></div>' +
              '<div class="help" style="margin-top:8px">Wklej link, a panel sam pobierze zdjęcia, cenę, model, pamięć, kolor, stan, baterię i opis.</div></div>' +
            '<div class="field"><span class="label">Serwis</span><div class="seg" id="pSeg">' + PLATFORM_OPTS.map(x =>
              '<label><input type="radio" name="platform" value="' + x[0] + '"' + (d.platform === x[0] ? ' checked' : '') + '><span>' + x[1] + '</span></label>').join('') + '</div></div>' +
          '</div>' +

          '<div class="panel"><h2>Telefon</h2><div class="form-grid">' +
            '<div class="field full"><label for="e_title">Tytuł <span class="req">*</span></label>' +
              '<div style="display:flex;gap:8px"><input class="input" id="e_title" data-f="title" placeholder="np. iPhone 13 Pro 256 GB Grafitowy" value="' + val('title') + '">' +
              '<button class="btn btn-ghost btn-sm" type="button" id="autoTitle" title="Utwórz tytuł z modelu, pamięci i koloru">' + icon('sparkles') + 'Utwórz</button></div></div>' +
            '<div class="field"><label for="e_price">Cena <span class="req">*</span></label><div class="input-group"><input class="input" id="e_price" data-f="price" type="number" min="0" step="1" inputmode="numeric" value="' + val('price') + '"><span class="suffix">zł</span></div></div>' +
            '<div class="field"><label for="e_old">Stara cena (przekreślona)</label><div class="input-group"><input class="input" id="e_old" data-f="oldPrice" type="number" min="0" step="1" inputmode="numeric" placeholder="opcjonalnie" value="' + val('oldPrice') + '"><span class="suffix">zł</span></div></div>' +
            '<div class="field"><label for="e_model">Model</label><input class="input" id="e_model" data-f="model" list="dlModels" value="' + val('model') + '"></div>' +
            '<div class="field"><label for="e_storage">Pamięć</label><input class="input" id="e_storage" data-f="storage" list="dlSizes" placeholder="np. 128 GB" value="' + val('storage') + '"></div>' +
            '<div class="field"><label for="e_color">Kolor</label><input class="input" id="e_color" data-f="color" value="' + val('color') + '"></div>' +
            '<div class="field"><label for="e_battery">Kondycja baterii</label><div class="input-group"><input class="input" id="e_battery" data-f="battery" type="number" min="0" max="100" inputmode="numeric" value="' + val('battery') + '"><span class="suffix">%</span></div></div>' +
            '<div class="field"><label for="e_cond">Stan</label><select class="select" id="e_cond" data-f="condition">' + opt([''].concat(CONDITIONS).map(x => [x, x || '—']), d.condition) + '</select></div>' +
            '<div class="field"><label for="e_cat">Kategoria</label><select class="select" id="e_cat" data-f="category">' + opt(CATEGORIES.indexOf(d.category) < 0 && d.category ? [d.category].concat(CATEGORIES) : CATEGORIES, d.category) + '</select></div>' +
            '<div class="field"><label for="e_war">Gwarancja</label><input class="input" id="e_war" data-f="warranty" placeholder="np. 14 dni rozruchowej" value="' + val('warranty') + '"></div>' +
            '<div class="field"><label for="e_loc">Lokalizacja</label><input class="input" id="e_loc" data-f="location" placeholder="np. Warszawa / wysyłka" value="' + val('location') + '"></div>' +
            '<div class="field full"><label for="e_desc">Opis</label><textarea class="textarea" id="e_desc" data-f="description" rows="6" placeholder="Stan, historia, co jest w zestawie…">' + val('description') + '</textarea></div>' +
            '<div class="field full"><span class="label">Najważniejsze informacje</span>' +
              '<div class="help" style="margin:0 0 4px">Zaznacz, co pasuje. Na stronie pokaże się to jako lista z ptaszkami.</div>' +
              FEATURE_PRESETS.map(g => '<div class="feat-group"><small>' + esc(g[0]) + '</small><div class="check-grid feat-grid">' +
                g[1].map(f => '<label class="check"><input type="checkbox" data-feat="' + esc(f) + '"' + (featOn.has(f) ? ' checked' : '') + '><span>' + esc(f) + '</span></label>').join('') +
              '</div></div>').join('') +
              '<label for="e_feat" class="label" style="margin-top:12px">Inne informacje (każda w nowej linii)</label>' +
              '<textarea class="textarea" id="e_feat" rows="3" placeholder="np. Kondycja baterii sprawdzona w serwisie">' + esc(featCustom.join('\n')) + '</textarea></div>' +
          '</div></div>' +

          '<div class="panel"><h2>Zdjęcia</h2>' +
            '<label class="dropzone" id="dz">' + icon('upload') + '<b>Dodaj zdjęcia</b><span>Kliknij albo przeciągnij tutaj. Pierwsze zdjęcie jest główne. Zdjęcia zostaną automatycznie zmniejszone.</span>' +
              '<input type="file" accept="image/*" multiple hidden id="fileIn"></label>' +
            '<div class="img-grid" id="imgGrid"></div>' +
          '</div>' +
        '</div>' +

        '<div class="editor-side">' +
          '<div class="panel"><h2>Publikacja</h2>' +
            '<div class="field"><span class="label">Status</span><div class="seg" id="stSeg">' + STATUSES.map(s =>
              '<label><input type="radio" name="status" value="' + s[0] + '"' + (d.status === s[0] ? ' checked' : '') + '><span>' + s[1] + '</span></label>').join('') + '</div>' +
              '<div class="help" style="margin-top:8px">„Ukryte” nie pokazuje się na stronie: przydatne jako szkic.</div></div>' +
            '<div class="field"><label class="switch"><input type="checkbox" id="e_feat_on"' + (d.featured ? ' checked' : '') + '><span class="sw"></span>Polecane (wyżej na liście i na stronie głównej)</label></div>' +
            '<button class="btn btn-lg btn-block" type="submit">' + icon('upload') + 'Zapisz i opublikuj</button>' +
            (!isNew ? '<button class="btn btn-ghost btn-block" type="button" id="edDelete" style="margin-top:10px;color:#fca5a5">' + icon('trash') + 'Usuń ogłoszenie</button>' : '') +
          '</div>' +
          '<div class="panel"><h2>Podgląd karty</h2><div id="pvCard"></div></div>' +
        '</div>' +
      '</form>' +
      '<datalist id="dlModels">' + modelNames.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<datalist id="dlSizes">' + ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'].map(n => '<option value="' + n + '">').join('') + '</datalist>');

    const form = $('#edForm');
    function detect() {
      const p = BS.detectPlatform(d.url);
      const box = $('#pDetect');
      if (!d.url) { box.innerHTML = ''; return; }
      if (!BS.safeUrl(d.url)) { box.innerHTML = '<span style="color:var(--amber)">Link powinien zaczynać się od https://</span>'; return; }
      box.innerHTML = p !== 'other'
        ? icon('checkCircle', 'width="16" height="16" style="color:var(--green)"') + 'Rozpoznano: <b>' + esc(BS.platform(p).label) + '</b>'
        : 'Nie rozpoznano serwisu. Wybierz go poniżej.';
      if (!E.platformManual && p !== 'other') {
        d.platform = p;
        const r = form.querySelector('input[name="platform"][value="' + p + '"]');
        if (r) r.checked = true;
      }
    }
    function preview() {
      const card = Object.assign({}, d, { price: Number(d.price) || 0, images: E.images.map(im => im.url) });
      $('#pvCard').innerHTML = BS.listingCard(card);
      const el = $('#pvCard .listing-card');
      if (el) el.classList.add('in');
    }
    function renderImages() {
      const g = $('#imgGrid');
      g.innerHTML = E.images.map((im, i) =>
        '<div class="img-item' + (im.isNew ? ' new' : '') + '"><img src="' + esc(im.url) + '" alt="">' +
          (i === 0 ? '<span class="tag tag-featured main-badge">Główne</span>' : '') +
          '<div class="img-actions">' +
            '<button type="button" class="ib" data-im="left" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' title="W lewo">' + icon('chevronLeft') + '</button>' +
            (i > 0 ? '<button type="button" class="ib" data-im="main" data-i="' + i + '" title="Ustaw jako główne">' + icon('star') + '</button>' : '') +
            '<button type="button" class="ib" data-im="right" data-i="' + i + '"' + (i === E.images.length - 1 ? ' disabled' : '') + ' title="W prawo">' + icon('chevronRight') + '</button>' +
            '<button type="button" class="ib danger" data-im="del" data-i="' + i + '" title="Usuń zdjęcie">' + icon('trash') + '</button>' +
          '</div></div>').join('');
      preview();
    }
    async function addFiles(files) {
      files = Array.from(files || []).filter(f => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name));
      if (!files.length) return;
      const room = 15 - E.images.length;
      if (room <= 0) { toast('Maksymalnie 15 zdjęć'); return; }
      busy(true, 'Przygotowywanie zdjęć…');
      try {
        for (const f of files.slice(0, room)) {
          const r = await processImage(f, { max: 1600, jpeg: true });
          E.images.push({ isNew: true, base64: r.base64, ext: r.ext, url: r.url });
        }
        E.dirty = true;
      } catch (err) {
        busy(false);
        alertDialog('Problem ze zdjęciem', err.message);
      }
      busy(false);
      renderImages();
    }

    /* --- Import danych z OLX / Allegro Lokalnie (przez GitHub Actions) --- */
    const IMPORT_FIELDS = [['title', 'tytuł'], ['price', 'cena'], ['model', 'model'], ['storage', 'pamięć'], ['color', 'kolor'],
      ['condition', 'stan'], ['battery', 'bateria'], ['category', 'kategoria'], ['location', 'lokalizacja'], ['description', 'opis']];
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const alive = () => document.body.contains(form);
    function impMsg(type, html) { $('#impBox').innerHTML = html ? '<div class="imp ' + type + '">' + html + '</div>' : ''; }
    function impBtn(on) {
      const b = $('#impBtn');
      if (!b) return;
      b.disabled = on;
      b.innerHTML = on ? '<span class="spinner sm"></span>Pobieram…' : icon('sparkles') + 'Pobierz dane';
    }
    function importError(e) {
      if (e.status === 403) {
        return 'Token nie ma uprawnienia do uruchamiania importu. Otwórz <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">swoje tokeny na GitHubie</a>, ' +
          'kliknij token panelu → <b>Edit</b> i w Permissions dodaj <b>Actions: Read and write</b>. Potem kliknij „Pobierz dane” jeszcze raz.';
      }
      if (e.status === 404) return 'W repozytorium nie ma jeszcze mechanizmu importu. Opublikuj najnowszą wersję strony.';
      return esc(e.message || String(e)) + (e.runUrl ? ' <a href="' + esc(e.runUrl) + '" target="_blank" rel="noopener">Szczegóły</a>' : '') +
        '<br>Możesz uzupełnić dane ręcznie.';
    }
    function applyImport(x) {
      const filled = [];
      IMPORT_FIELDS.forEach(([k, label]) => {
        if (x[k] === undefined || x[k] === null || x[k] === '') return;
        d[k] = x[k];
        const el = form.querySelector('[data-f="' + k + '"]');
        if (el) {
          if (el.tagName === 'SELECT' && !Array.from(el.options).some(o => o.value === String(x[k]))) el.add(new Option(x[k], x[k]));
          el.value = x[k];
        }
        filled.push(label);
      });
      if (x.url && BS.safeUrl(x.url)) { d.url = x.url; $('#e_url').value = x.url; }
      if (x.platform) {
        d.platform = x.platform;
        E.platformManual = true;
        const r = form.querySelector('input[name="platform"][value="' + x.platform + '"]');
        if (r) r.checked = true;
      }
      const imgs = (x.images || []).filter(p => !E.images.some(im => im.path === p));
      imgs.forEach(p => { E.images.push({ path: p, url: assetUrl(p) }); E.importedImages.add(p); });
      E.dirty = true;
      detect();
      renderImages();
      const missing = IMPORT_FIELDS.filter(f => ['condition', 'battery', 'color', 'storage'].includes(f[0]) && filled.indexOf(f[1]) < 0).map(f => f[1]);
      impMsg('ok', icon('checkCircle') + '<div><b>Pobrano: ' + filled.join(', ') + (imgs.length ? ', zdjęcia (' + imgs.length + ')' : '') + '.</b><small>' +
        (missing.length ? 'W ogłoszeniu nie było jasno podane: ' + missing.join(', ') + '. Uzupełnij, jeśli chcesz. ' : '') +
        (x.warning ? esc(x.warning) + ' ' : '') + 'Sprawdź dane i kliknij „Zapisz i opublikuj”.</small></div>');
    }
    async function startImport(auto) {
      if (E.importing) return;
      const url = String(d.url || '').trim();
      const p = BS.detectPlatform(url);
      if (!BS.safeUrl(url) || p === 'other') {
        if (!auto) impMsg('err', 'Wklej link do ogłoszenia z OLX lub Allegro Lokalnie.');
        return;
      }
      E.importing = true;
      impBtn(true);
      const started = Date.now();
      impMsg('run', '<span class="spinner sm"></span><div><b>Pobieram dane i zdjęcia z ' + esc(BS.platform(p).label) + '…</b>' +
        '<small>Zwykle trwa to 30–60 sekund. Nie zamykaj tej strony. <span id="impT"></span></small></div>');
      const tick = setInterval(() => { const t = document.getElementById('impT'); if (t) t.textContent = Math.round((Date.now() - started) / 1000) + ' s'; }, 1000);
      const path = 'imports/' + d.id + '.json';
      const runsPath = R() + '/actions/workflows/' + IMPORT_WORKFLOW + '/runs?per_page=5';
      try {
        const prev = await readJSON(path);
        let lastRun = 0;
        try {
          const r = await gh(runsPath);
          ((r && r.workflow_runs) || []).forEach(x => { if (x.id > lastRun) lastRun = x.id; });
        } catch (e) { if (e instanceof AuthError) throw e; }
        await gh(R() + '/actions/workflows/' + IMPORT_WORKFLOW + '/dispatches', { method: 'POST', body: { ref: S.repo.branch, inputs: { url, id: d.id } } });
        let result = null;
        while (!result) {
          if (Date.now() - started > 240000) throw new Error('Import trwa zbyt długo. Spróbuj ponownie za chwilę.');
          await sleep(4000);
          if (!alive()) return;
          const r = await readJSON(path);
          if (r && (!prev || r.sha !== prev.sha)) { result = r; break; }
          let failed = null;
          try {
            const runs = await gh(runsPath);
            const run = ((runs && runs.workflow_runs) || []).find(x => x.id > lastRun);
            if (run && run.status === 'completed' && run.conclusion !== 'success') failed = run;
          } catch (e) { if (e instanceof AuthError) throw e; }
          if (failed) {
            const again = await readJSON(path);
            if (again && (!prev || again.sha !== prev.sha)) { result = again; break; }
            const err = new Error('Import nie powiódł się.');
            err.runUrl = failed.html_url;
            throw err;
          }
        }
        if (!alive()) return;
        E.importFile = path;
        if (result.data.status !== 'ok') throw new Error(result.data.message || 'Import nie powiódł się.');
        applyImport(result.data.data || {});
      } catch (e) {
        if (e instanceof AuthError) { handleError(e); return; }
        if (alive()) impMsg('err', importError(e));
      } finally {
        clearInterval(tick);
        E.importing = false;
        if (alive()) impBtn(false);
      }
    }
    $('#impBtn').addEventListener('click', () => startImport(false));
    if (fromLink) {
      // Link zostaje w formularzu, ale nie w adresie: odświeżenie strony zaczyna od pustego ogłoszenia.
      history.replaceState(null, '', '#/ogloszenia/nowe');
      S.lastHash = location.hash;
      const bare = u => String(u || '').split(/[?#]/)[0].replace(/\/$/, '');
      const same = S.data.listings.items.find(i => bare(i.url) === bare(fromLink));
      impMsg(same ? 'err' : 'ok', same
        ? '<div>To ogłoszenie jest już na stronie: <a href="#/ogloszenia/' + encodeURIComponent(same.id) + '">' + esc(same.title) + '</a>.</div>'
        : '<div>Link z wtyczki jest już wklejony. Kliknij <b>Pobierz dane</b>.</div>');
      detect();
      $('#impBtn').focus();
    }
    $('#e_url').addEventListener('paste', () => setTimeout(() => {
      d.url = $('#e_url').value.trim();
      detect();
      if (!String(d.title || '').trim() && !E.images.length) startImport(true);
    }, 30));

    function syncFeatures() {
      const on = Array.from(form.querySelectorAll('input[data-feat]:checked')).map(i => i.dataset.feat);
      const custom = $('#e_feat').value.split('\n').map(x => x.trim()).filter(Boolean);
      d.features = on.concat(custom.filter(c => on.every(o => presetKey(o) !== presetKey(c)))).join('\n');
      E.dirty = true;
      preview();
    }
    $('#e_feat').addEventListener('input', syncFeatures);

    form.addEventListener('input', e => {
      const k = e.target.dataset.f;
      if (!k) return;
      d[k] = e.target.value;
      E.dirty = true;
      if (k === 'url') detect();
      preview();
    });
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.f) { d[t.dataset.f] = t.value; E.dirty = true; preview(); }
      if (t.name === 'platform') { d.platform = t.value; E.platformManual = true; E.dirty = true; preview(); }
      if (t.name === 'status') { d.status = t.value; E.dirty = true; preview(); }
      if (t.id === 'e_feat_on') { d.featured = t.checked; E.dirty = true; preview(); }
      if (t.dataset.feat !== undefined) syncFeatures();
      if (t.id === 'fileIn') { addFiles(t.files); t.value = ''; }
    });
    $('#autoTitle').addEventListener('click', () => {
      const t = [d.model, d.storage, d.color].map(s => String(s || '').trim()).filter(Boolean).join(' ');
      if (!t) { toast('Najpierw uzupełnij model, pamięć lub kolor'); return; }
      d.title = t;
      $('#e_title').value = t;
      E.dirty = true;
      preview();
    });
    $('#imgGrid').addEventListener('click', e => {
      const b = e.target.closest('[data-im]');
      if (!b) return;
      const i = Number(b.dataset.i);
      if (b.dataset.im === 'left') moveIn(E.images, i, -1);
      if (b.dataset.im === 'right') moveIn(E.images, i, 1);
      if (b.dataset.im === 'main') E.images.unshift(E.images.splice(i, 1)[0]);
      if (b.dataset.im === 'del') E.images.splice(i, 1);
      E.dirty = true;
      renderImages();
    });
    const dz = $('#dz');
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, () => dz.classList.remove('over')));
    dz.addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });

    if (!isNew) {
      $('#edDelete').addEventListener('click', async () => {
        if (!(await confirmDialog('Usunąć ogłoszenie?', '„' + d.title + '” zniknie ze strony razem ze zdjęciami. Ogłoszenie na OLX/Allegro zostaje bez zmian.', 'Usuń', true))) return;
        const data = clone(S.data.listings);
        data.items = data.items.filter(x => x.id !== d.id);
        const files = unusedImages(E.origImages.concat(Array.from(E.importedImages)), d.id, data).map(p => ({ path: p, remove: true }));
        if (E.importFile) files.push({ path: E.importFile, remove: true });
        if (await saveListings(data, 'Panel: usunięto „' + d.title + '”', files)) { E.saved = true; location.hash = '#/ogloszenia'; }
      });
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (E.importing) { toast('Poczekaj chwilę, aż skończy się pobieranie danych z ogłoszenia'); return; }
      const errs = [];
      d.title = String(d.title || '').trim();
      d.url = String(d.url || '').trim();
      if (!d.title) errs.push('Wpisz tytuł ogłoszenia.');
      if (!(Number(d.price) > 0)) errs.push('Podaj cenę większą od zera.');
      if (d.url && !BS.safeUrl(d.url)) errs.push('Link do oferty musi zaczynać się od https://');
      if (d.battery !== '' && d.battery != null && (Number(d.battery) < 0 || Number(d.battery) > 100)) errs.push('Kondycja baterii musi być w przedziale 0–100%.');
      const errBox = $('#edErr');
      if (errs.length) {
        errBox.innerHTML = '<div class="err">' + errs.map(esc).join('<br>') + '</div>';
        errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (!d.url && d.status !== 'hidden' &&
        !(await confirmDialog('Brak linku do oferty', 'Bez linku kupujący nie przejdą do OLX/Allegro: zobaczą tylko przycisk kontaktu. Zapisać mimo to?', 'Zapisz'))) return;
      errBox.innerHTML = '';

      const item = {
        id: d.id, title: d.title, price: Number(d.price),
        oldPrice: Number(d.oldPrice) > 0 ? Number(d.oldPrice) : null,
        category: d.category || 'Inne', model: String(d.model || '').trim(), storage: String(d.storage || '').trim(),
        color: String(d.color || '').trim(), condition: d.condition || '',
        battery: d.battery === '' || d.battery == null ? null : Number(d.battery),
        warranty: String(d.warranty || '').trim(), location: String(d.location || '').trim(),
        description: String(d.description || '').trim(), features: String(d.features || '').trim(),
        platform: d.platform || BS.detectPlatform(d.url), url: d.url,
        status: d.status || 'active', featured: !!d.featured,
        images: [], createdAt: d.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      const files = [];
      const stamp = Date.now().toString(36);
      item.images = E.images.map((im, i) => {
        if (!im.isNew) return im.path;
        im.newPath = 'uploads/listings/' + item.id + '/' + stamp + '-' + (i + 1) + '.' + im.ext;
        files.push({ path: im.newPath, base64: im.base64 });
        return im.newPath;
      });
      const data = clone(S.data.listings);
      const idx = data.items.findIndex(x => x.id === item.id);
      if (idx >= 0) data.items[idx] = item; else data.items.unshift(item);
      unusedImages(E.origImages.filter(p => !item.images.includes(p)), item.id, data).forEach(p => files.push({ path: p, remove: true }));
      E.importedImages.forEach(p => { if (!item.images.includes(p)) files.push({ path: p, remove: true }); });
      if (E.importFile) files.push({ path: E.importFile, remove: true });

      const ok = await saveListings(data, 'Panel: ' + (idx >= 0 ? 'edycja' : 'nowe ogłoszenie') + ' „' + item.title + '”', files);
      if (ok) {
        E.images.forEach(im => { if (im.isNew) S.blobUrls[im.newPath] = im.url; });
        E.saved = true;
        location.hash = '#/ogloszenia';
      }
    });

    detect();
    renderImages();
  }

  /* ---------- Kalkulator ---------- */
  function renderCalculator(args) {
    const tab = args[0] || 'modele';
    const tabs = [['modele', 'Modele i ceny'], ['opcje', 'Pytania i opcje'], ['bateria', 'Bateria'], ['ustawienia', 'Teksty i zasady']];
    const head = top('Kalkulator wyceny', 'Ceny bazowe, pytania i dopłaty/potrącenia. Zmiany trafią na stronę po kliknięciu „Zapisz i opublikuj”.',
      '<button class="btn btn-ghost" type="button" id="pvCalc">' + icon('eye') + 'Podgląd kalkulatora</button>') +
      '<div class="tabs">' + tabs.map(t => '<a href="#/kalkulator/' + t[0] + '"' + (t[0] === tab ? ' class="active"' : '') + '>' + t[1] + '</a>').join('') + '</div>';
    let body = '';
    if (tab === 'modele') body = calcModels();
    if (tab === 'opcje') body = calcGroups();
    if (tab === 'bateria') body = calcBattery();
    if (tab === 'ustawienia') body = calcSettings();
    view(head + body, 'calculator');
    $('#pvCalc').addEventListener('click', () => previewDoc('calculator', 'wycena'));
    if (tab === 'modele') bindModels();
  }

  function modelCard(m, i, total) {
    const sizes = Object.keys(m.prices || {}).sort((a, b) => Number(a) - Number(b));
    const free = SIZES.filter(s => !sizes.includes(s));
    return '<div class="model' + (m.active === false ? ' off' : '') + '">' +
      '<div class="model-top">' +
        '<label class="switch" title="Widoczny w kalkulatorze"><input type="checkbox" data-bind="models.' + i + '.active" data-rerender' + (m.active !== false ? ' checked' : '') + '><span class="sw"></span></label>' +
        '<input class="input" data-bind="models.' + i + '.name" value="' + esc(m.name) + '" placeholder="Nazwa modelu, np. iPhone 16" aria-label="Nazwa modelu">' +
        '<input class="input brand-in" data-bind="models.' + i + '.brand" value="' + esc(m.brand || '') + '" placeholder="Marka" list="dlBrands" aria-label="Marka">' +
        '<div class="li-actions">' +
          '<button type="button" class="ib" data-ma="up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' title="Wyżej">' + icon('up') + '</button>' +
          '<button type="button" class="ib" data-ma="down" data-i="' + i + '"' + (i === total - 1 ? ' disabled' : '') + ' title="Niżej">' + icon('down') + '</button>' +
          '<button type="button" class="ib" data-ma="dup" data-i="' + i + '" title="Duplikuj">' + icon('copy') + '</button>' +
          '<button type="button" class="ib danger" data-ma="del" data-i="' + i + '" title="Usuń model">' + icon('trash') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="prices">' + sizes.map(s =>
        '<div class="price-in"><span>' + esc(BS.storageLabel(s)) + '<button type="button" data-ma="rmsize" data-i="' + i + '" data-size="' + esc(s) + '" title="Usuń wariant">×</button></span>' +
        '<div class="input-group"><input class="input" type="number" min="0" step="10" data-type="number" data-bind="models.' + i + '.prices.' + esc(s) + '" value="' + esc(m.prices[s]) + '" placeholder="indyw." aria-label="Cena ' + esc(BS.storageLabel(s)) + '"><span class="suffix">zł</span></div>' +
        '<small class="mk-hint" data-mkh="' + i + '|' + esc(s) + '">' + mkHint(m, s) + '</small></div>').join('') +
        (free.length ? '<select class="select add-size" data-ma="addsize" data-i="' + i + '" aria-label="Dodaj wariant pamięci"><option value="">+ pamięć</option>' +
          free.map(s => '<option value="' + s + '">' + BS.storageLabel(s) + '</option>').join('') + '</select>' : '') +
      '</div></div>';
  }

  function modelListHtml() {
    const C = S.data.calculator;
    const q = S.cq.toLowerCase().trim();
    const html = C.models.map((m, i) => (!q || [m.name, m.brand].join(' ').toLowerCase().includes(q)) ? modelCard(m, i, C.models.length) : '').join('');
    return html || '<div class="empty"><h3>Brak modeli</h3><p>' + (q ? 'Nic nie pasuje do wyszukiwania.' : 'Dodaj pierwszy model.') + '</p></div>';
  }

  /* ---------- Ceny z rynku: skan OLX na serwerach GitHuba (workflow market-scan.yml) ---------- */
  const mkWait = ms => new Promise(r => setTimeout(r, ms));
  const mkRunsPath = () => R() + '/actions/workflows/' + MARKET_WORKFLOW + '/runs?per_page=5';
  function mkTime(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function mkSetData(data) {
    S.market.data = data && Array.isArray(data.rows) ? data : null;
    S.market.index = new Map(((S.market.data || {}).rows || []).map(r => [normName(r.model) + '|' + r.storage, r]));
  }
  function mkRow(name, size) {
    return S.market && S.market.index ? S.market.index.get(normName(name) + '|' + size) || null : null;
  }
  function mkSummary() {
    const m = S.market;
    if (m && (m.run || m.starting)) return 'Skan rynku trwa…';
    if (m && m.data) return 'Ostatni skan rynku: ' + mkTime(m.data.updatedAt) + ' · ' + m.data.rows.length + ' wariantów';
    return 'Mediany z ogłoszeń OLX — skan raz dziennie albo na przycisk';
  }
  function mkHint(m, size) {
    const r = mkRow(m.name, size);
    if (!r) return '';
    const raw = m.prices ? m.prices[size] : '';
    const high = raw !== '' && raw != null && Number(raw) >= r.median;
    return '<span class="' + (high ? 'hi' : '') + '" title="Mediana z ' + r.count + ' ogłoszeń' + (r.allegro ? ' (' + (r.count - r.allegro) + ' z OLX, ' + r.allegro + ' z Allegro Lokalnie)' : ' z OLX') + ' (skan ' + esc(mkTime(r.scannedAt)) + ')' +
      (high ? '. Twoja cena skupu jest równa albo wyższa niż typowa cena sprzedaży.' : '') + '">Rynek ' + BS.num(r.median) + ' zł</span>';
  }
  function mkHints() {
    const C = S.data.calculator;
    if (!C) return;
    document.querySelectorAll('[data-mkh]').forEach(el => {
      const [i, size] = el.dataset.mkh.split('|');
      const m = C.models[Number(i)];
      el.innerHTML = m ? mkHint(m, size) : '';
    });
  }
  function mkCardHtml() {
    const m = S.market;
    if (!m || (m.loading && !m.loaded)) return '<div class="mk-card"><div class="mk-info"><span class="spinner sm"></span> Sprawdzam ostatni skan rynku…</div></div>';
    const d = m.data, run = m.run;
    let info = '';
    if (run || m.starting) {
      const since = run && (run.run_started_at || run.created_at);
      info = '<b><span class="spinner sm"></span> Skan rynku trwa' + (since ? ' (od ' + esc(mkTime(since)) + ')' : '') + '…</b>' +
        '<small>Zwykle 30–40 minut. Możesz zamknąć panel — wyniki zapiszą się same.' +
        (run && run.html_url ? ' <a href="' + esc(run.html_url) + '" target="_blank" rel="noopener">Podgląd na GitHubie</a>' : '') + '</small>';
    } else if (m.error) {
      info = '<b>Nie udało się odczytać wyników skanu.</b><small>' + m.error + '</small>';
    } else if (!d) {
      info = '<b>Jeszcze nie było skanu.</b><small>Kliknij „Skanuj teraz”. Pierwszy skan trwa ok. 35 minut, potem robi się sam raz dziennie.</small>';
    } else {
      const sm = d.summary || {};
      const failed = (sm.failed || []).map(f => f.model);
      info = '<b>Ostatni skan: ' + esc(mkTime(d.updatedAt)) + ' <span class="muted-2">(' + esc(ago(d.updatedAt)) + ')</span></b>' +
        '<small>' + BS.num(sm.ads || 0) + ' ogłoszeń, w statystykach ' + BS.num(sm.accepted || 0) + ' sprawnych telefonów · ' + d.rows.length + ' wariantów' +
        (sm.allegro && sm.allegro.accepted ? '<br>Rzadkie wersje uzupełnione z Allegro Lokalnie: ' + BS.num(sm.allegro.accepted) + ' ogłoszeń' : '') +
        (failed.length ? '<br><span class="warn-t">Nie sprawdzono: ' + esc(failed.join(', ')) + (sm.keptFromPrevious ? ' (zostały ceny z wcześniejszego skanu)' : '') + '.</span>' : '') + '</small>';
    }
    if (m.failedUrl && !run) info += '<small class="warn-t">Ostatnie uruchomienie skanu się nie udało. <a href="' + esc(m.failedUrl) + '" target="_blank" rel="noopener">Szczegóły</a></small>';
    if (m.startError) info += '<small class="warn-t">' + m.startError + '</small>';
    return '<div class="mk-card"><div class="mk-info">' + info + '</div><div class="mk-actions">' +
      '<button type="button" class="btn btn-sm" data-mk="load"' + (d ? '' : ' disabled') + '>' + icon('coins') + 'Pokaż ceny ze skanu</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-mk="scan"' + (run || m.starting ? ' disabled' : '') + '>' + icon('refresh') + 'Skanuj teraz</button></div></div>' +
      '<p class="help" style="margin:10px 0 14px">Skan robi się sam raz dziennie, zwykle ok. 10:00 (GitHub może go opóźnić). Bierze tylko używane telefony od osób prywatnych, jasno opisane jako sprawne — bez uszkodzonych, zablokowanych i części. ' +
      'Rzadkie wersje (mniej niż 10 ogłoszeń na OLX) uzupełnia z Allegro Lokalnie. Pod każdą ceną na liście modeli widać medianę rynku; na pomarańczowo, gdy płacisz tyle co rynek albo więcej.</p>';
  }
  function mkRefresh() {
    const card = document.getElementById('mkCard');
    if (card) card.innerHTML = mkCardHtml();
    const sum = document.getElementById('mkSum');
    if (sum) sum.textContent = mkSummary();
    mkHints();
  }
  async function loadMarket(force) {
    S.market = S.market || {};
    const m = S.market;
    if (m.loading || (!force && m.loaded && Date.now() - m.loadedAt < 60000)) { mkRefresh(); return; }
    m.loading = true;
    m.error = null;
    try {
      const r = await readJSON(MARKET_PATH);
      mkSetData(r ? r.data : null);
      m.loaded = true;
      m.loadedAt = Date.now();
      if (!m.run && !m.starting) {
        try {
          const runs = await gh(mkRunsPath());
          const run = ((runs && runs.workflow_runs) || []).find(x => x.status !== 'completed');
          if (run) { m.run = run; mkWatch(); }
        } catch (e) { if (e instanceof AuthError) throw e; /* brak uprawnień do Actions — wyjaśnimy przy „Skanuj teraz” */ }
      }
    } catch (e) {
      if (e instanceof AuthError) { m.loading = false; handleError(e); return; }
      m.error = esc(friendlyError(e));
    }
    m.loading = false;
    mkRefresh();
  }
  async function mkWatch() {
    const m = S.market;
    if (!m || m.watching) return;
    m.watching = true;
    try {
      while (m.run && m.run.status !== 'completed') {
        await mkWait(15000);
        if (!S.token) return;
        try {
          if (m.run.id) m.run = await gh(R() + '/actions/runs/' + m.run.id);
        } catch (e) { if (e instanceof AuthError) return; }
        mkRefresh();
      }
      const run = m.run;
      m.run = null;
      if (run && run.conclusion === 'success') {
        m.failedUrl = null;
        const r = await readJSON(MARKET_PATH);
        mkSetData(r ? r.data : m.data);
        m.loadedAt = Date.now();
        if (S.csv && S.csv.market) mkLoadTable();
        if (document.getElementById('csvBox') && S.csv && S.csv.market) document.getElementById('csvBox').innerHTML = csvPanelHtml();
        const sm = (m.data && m.data.summary) || {};
        toast('Skan rynku gotowy: ' + BS.num(sm.accepted || 0) + ' sprawnych telefonów z ' + BS.num(sm.ads || 0) + ' ogłoszeń. Kliknij „Pokaż ceny ze skanu”.', 6000);
      } else if (run) {
        m.failedUrl = run.html_url || null;
      }
    } catch (e) {
      if (e instanceof AuthError) { handleError(e); return; }
    } finally {
      m.watching = false;
      mkRefresh();
    }
  }
  async function mkStart() {
    const m = S.market = S.market || {};
    if (m.run || m.starting) return;
    if (!(await confirmDialog('Uruchomić skan rynku?',
      'Serwer GitHuba przejrzy ogłoszenia OLX dla wszystkich aktywnych modeli z kalkulatora. Trwa to zwykle 30–40 minut. W tym czasie możesz normalnie korzystać z panelu albo go zamknąć — wyniki zapiszą się same.',
      'Skanuj teraz'))) return;
    m.starting = true;
    m.startError = null;
    m.failedUrl = null;
    mkRefresh();
    try {
      let last = 0;
      try {
        const r = await gh(mkRunsPath());
        ((r && r.workflow_runs) || []).forEach(x => { if (x.id > last) last = x.id; });
      } catch (e) { if (e instanceof AuthError || e.status === 404) throw e; }
      await gh(R() + '/actions/workflows/' + MARKET_WORKFLOW + '/dispatches', { method: 'POST', body: { ref: S.repo.branch, inputs: {} } });
      const t0 = Date.now();
      while (!m.run && Date.now() - t0 < 90000) {
        await mkWait(3000);
        try {
          const r = await gh(mkRunsPath());
          const run = ((r && r.workflow_runs) || []).find(x => x.id > last);
          if (run) m.run = run;
        } catch (e) { if (e instanceof AuthError) throw e; }
      }
      if (!m.run) m.run = { id: 0, status: 'queued' };
    } catch (e) {
      if (e instanceof AuthError) { m.starting = false; handleError(e); return; }
      m.startError = e.status === 403
        ? 'Token nie ma uprawnienia do uruchamiania skanu. Otwórz <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">swoje tokeny na GitHubie</a>, kliknij token panelu → <b>Edit</b> i w Permissions dodaj <b>Actions: Read and write</b>.'
        : e.status === 404 ? 'W repozytorium nie ma jeszcze mechanizmu skanu. Opublikuj najnowszą wersję strony.'
          : esc(e.message || String(e));
    }
    m.starting = false;
    mkRefresh();
    if (m.run) {
      if (!m.run.id) {
        // GitHub nie pokazał jeszcze nowego uruchomienia — sprawdzimy przy następnym otwarciu
        m.run = null;
        toast('Skan został zlecony. Wyniki pojawią się tu za kilkanaście minut.', 5000);
        mkRefresh();
      } else {
        mkWatch();
      }
    }
  }
  function mkLoadTable() {
    const d = S.market && S.market.data;
    if (!d) return;
    const rows = d.rows.map(r => ({
      model: csvModelName(r.model), size: String(r.storage), key: normName(r.model) + '|' + r.storage, count: r.count,
      median: r.median, p25: r.p25, p75: r.p75, avg: r.avg, min: r.min, max: r.max,
      old: r.scannedAt && r.scannedAt !== d.updatedAt ? r.scannedAt : null
    }));
    const keep = S.csv && S.csv.market ? S.csv : null;
    const parsed = { name: 'skan rynku', label: mkTime(d.updatedAt), rows, cols: CSV_COLS.map(c => c[0]).filter(k => rows.some(r => r[k] != null)), market: true };
    parsed.opts = keep ? keep.opts : csvOpts(parsed.cols);
    if (parsed.cols.indexOf(parsed.opts.col) < 0) parsed.opts.col = parsed.cols[0];
    S.csv = parsed;
    csvDefaultSel();
  }

  /* ---------- Import cen z pliku CSV ---------- */
  const CSV_COLS = [['median', 'Mediana'], ['p25', 'Kwartyl dolny (25%)'], ['p75', 'Kwartyl górny (75%)'],
    ['avg', 'Średnia'], ['min', 'Minimum'], ['max', 'Maksimum']];
  const normName = x => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const plain = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').trim();

  function parseCsvText(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const count = ch => first.split(ch).length - 1;
    const delim = count('\t') > count(';') && count('\t') > count(',') ? '\t' : count(';') >= count(',') ? ';' : ',';
    const rows = [];
    let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); rows.push(row); row = []; cur = '';
      } else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim()));
  }
  function csvNumber(v) {
    const t = String(v == null ? '' : v).replace(/zł|pln/ig, '').replace(/[\s\u00a0]/g, '').replace(',', '.');
    if (!t) return null;
    const n = Number(t);
    return isFinite(n) ? n : null;
  }
  function csvSize(v) {
    const m = String(v || '').match(/(\d+(?:[.,]\d+)?)\s*(gb|tb)?/i);
    if (!m) return '';
    const n = Number(m[1].replace(',', '.'));
    return String(Math.round((m[2] || '').toLowerCase() === 'tb' ? n * 1024 : n));
  }
  function csvModelName(v) {
    return String(v || '').trim().replace(/\s+/g, ' ').replace(/^iphone/i, 'iPhone');
  }
  function parsePriceCsv(text, name) {
    const rows = parseCsvText(text);
    if (rows.length < 2) throw new Error('Plik jest pusty albo ma tylko nagłówek.');
    const head = rows[0].map(plain);
    const find = re => head.findIndex(h => re.test(h));
    const idx = {
      model: find(/model/), size: find(/pami|storage|pojemn|memory/),
      median: find(/median/), avg: find(/rednia|average|avg|mean/), min: find(/^min/), max: find(/^max/),
      count: find(/liczba|ilo|count|^n$/)
    };
    if (idx.model < 0 || idx.size < 0) throw new Error('Nie znaleziono kolumn „Model” i „Pamięć” w pierwszym wierszu pliku.');
    const cols = CSV_COLS.filter(c => idx[c[0]] >= 0).map(c => c[0]);
    if (!cols.length) throw new Error('Nie znaleziono kolumny z ceną (Mediana, Średnia, Min lub Max).');
    const map = new Map();
    rows.slice(1).forEach(r => {
      const model = csvModelName(r[idx.model]), size = csvSize(r[idx.size]);
      if (!model || !size) return;
      const item = { model, size, key: normName(model) + '|' + size, count: idx.count >= 0 ? csvNumber(r[idx.count]) : null };
      cols.forEach(c => { item[c] = csvNumber(r[idx[c]]); });
      map.set(item.key, item);
    });
    if (!map.size) throw new Error('W pliku nie ma wierszy z modelem i pamięcią.');
    return { name, rows: Array.from(map.values()), cols };
  }
  function csvOpts(cols) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('bs_csv_opts')) || {}; } catch (e) { /* domyślne */ }
    const round = Number(S.data.calculator.settings && S.data.calculator.settings.roundTo) || 10;
    const o = Object.assign({ col: 'median', pct: 100, minus: 0, round, min: 2, add: true }, saved);
    if (cols.indexOf(o.col) < 0) o.col = cols[0];
    return o;
  }
  function csvCompute() {
    const C = S.data.calculator, c = S.csv, o = c.opts;
    const byName = new Map(C.models.map(m => [normName(m.name), m]));
    const rows = c.rows.map(r => {
      const m = byName.get(normName(r.model)) || null;
      const val = r[o.col];
      const has = m && m.prices && Object.prototype.hasOwnProperty.call(m.prices, r.size);
      const curRaw = has ? m.prices[r.size] : '';
      const cur = curRaw === '' || curRaw == null ? null : Number(curRaw);
      const price = val == null ? null : Math.max(0, Math.round((val * (Number(o.pct) || 0) / 100 - (Number(o.minus) || 0)) / (Number(o.round) || 1)) * (Number(o.round) || 1));
      const flags = [];
      if (!m) flags.push(['new', 'nowy model']);
      else if (!has) flags.push(['new', 'nowa pamięć']);
      if (val != null && r.count != null && r.count < (Number(o.min) || 0)) flags.push(['warn', r.count === 1 ? '1 ogłoszenie' : 'mało ogłoszeń']);
      if (r.old) flags.push(['warn', 'skan z ' + fmtDate(r.old)]);
      return { r, m, has, val, cur, price, flags, ok: val != null, canApply: val != null && (has || o.add) };
    });
    // Podejrzane: cena niższa niż za mniejszą pamięć tego samego modelu
    const groups = {};
    rows.forEach(x => { if (x.ok) (groups[normName(x.r.model)] = groups[normName(x.r.model)] || []).push(x); });
    Object.values(groups).forEach(g => {
      g.sort((a, b) => Number(a.r.size) - Number(b.r.size));
      let best = 0;
      g.forEach(x => {
        if (best && x.val < best * 0.9) { x.suspicious = true; x.flags.push(['bad', 'taniej niż mniejsza pamięć']); }
        best = Math.max(best, x.val);
      });
    });
    return rows;
  }
  function csvDefaultSel() {
    const o = S.csv.opts;
    S.csv.sel = new Set(csvCompute().filter(x => x.canApply && !x.suspicious && (x.r.count == null || x.r.count >= (Number(o.min) || 0))).map(x => x.r.key));
  }
  function csvTableHtml() {
    const rows = csvCompute();
    const c = S.csv, o = c.opts;
    const colLabel = (CSV_COLS.find(x => x[0] === o.col) || [])[1] || 'Cena';
    const selCount = rows.filter(x => x.canApply && c.sel.has(x.r.key)).length;
    const fmtDiff = x => {
      if (x.price == null || x.cur == null) return '';
      const d = x.price - x.cur;
      if (!d) return '<span class="muted-2">bez zmian</span>';
      const pc = x.cur ? Math.round(d / x.cur * 100) : 0;
      return '<span class="' + (d > 0 ? 'pos' : 'neg') + '">' + (d > 0 ? '+' : '−') + BS.num(Math.abs(d)) + ' zł' +
        (x.cur ? '<small class="pct">' + (pc > 0 ? '+' : '') + pc + '%</small>' : '') + '</span>';
    };
    return '<div class="csv-summary"><span>Zaznaczone: <b>' + selCount + '</b> z ' + rows.filter(x => x.canApply).length + '</span>' +
        '<button type="button" class="linkish" data-csv="all">zaznacz wszystkie</button>' +
        '<button type="button" class="linkish" data-csv="none">odznacz wszystkie</button>' +
        '<button type="button" class="linkish" data-csv="default">zaznacz zalecane</button></div>' +
      '<div class="table-wrap"><table class="csv-table"><thead><tr><th></th><th>Model</th><th>Pamięć</th><th>Ogł.</th><th>' + esc(colLabel) + '</th>' +
        '<th>Obecnie</th><th>Nowa</th><th>Zmiana</th></tr></thead><tbody>' +
      rows.map(x => '<tr class="' + (x.canApply ? '' : 'off') + '">' +
        '<td><input type="checkbox" data-csvrow="' + esc(x.r.key) + '"' + (x.canApply && c.sel.has(x.r.key) ? ' checked' : '') + (x.canApply ? '' : ' disabled') + ' aria-label="Uwzględnij"></td>' +
        '<td><b>' + esc(x.r.model) + '</b>' + x.flags.map(f => '<span class="flag ' + f[0] + '">' + esc(f[1]) + '</span>').join('') + '</td>' +
        '<td>' + esc(BS.storageLabel(x.r.size)) + '</td>' +
        '<td>' + (x.r.count == null ? '—' : x.r.count) + '</td>' +
        '<td>' + (x.val == null ? '<span class="muted-2">brak danych</span>' : BS.price(x.val)) + '</td>' +
        '<td>' + (x.cur == null ? '<span class="muted-2">—</span>' : BS.price(x.cur)) + '</td>' +
        '<td><b>' + (x.price == null ? '—' : BS.price(x.price)) + '</b></td>' +
        '<td>' + fmtDiff(x) + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<div class="add-row"><button type="button" class="btn" data-csv="apply"' + (selCount ? '' : ' disabled') + '>' + icon('check') + 'Wstaw zaznaczone ceny (' + selCount + ')</button>' +
        '<button type="button" class="btn btn-ghost" data-csv="close">' + (S.csv.market ? 'Zamknij tabelę' : 'Zamknij plik') + '</button></div>' +
      '<p class="help" style="margin-top:10px">Wstawione ceny zobaczysz od razu na liście modeli. Na stronę trafią po kliknięciu „Zapisz i opublikuj”, a do tego czasu możesz je cofnąć przyciskiem „Odrzuć”.</p>';
  }
  function csvPanelHtml() {
    const c = S.csv;
    const file = c && !c.market;
    let h = '<div id="mkCard">' + mkCardHtml() + '</div>' +
      '<label class="dropzone dz-sm" id="csvDrop">' + icon('upload') +
      '<b>' + (file ? 'Wczytaj inny plik CSV' : 'Albo wczytaj plik CSV') + '</b>' +
      '<span>' + (file ? esc(c.name) + ' · ' + c.rows.length + ' wierszy' : 'Np. eksport z wtyczki. Potrzebne kolumny: Model, Pamięć i cena (Mediana, Średnia, Min lub Max). Opcjonalnie: Liczba ogłoszeń.') + '</span>' +
      '<input type="file" accept=".csv,text/csv,text/plain" hidden id="csvFile"></label>';
    if (!c) return h;
    const o = c.opts;
    h += '<div class="csv-src">' + icon(c.market ? 'search' : 'upload') + '<span>Ceny ' + (c.market ? 'ze skanu rynku z ' : 'z pliku ') + '<b>' + esc(c.market ? c.label : c.name) + '</b> · ' + c.rows.length + ' wariantów</span></div>' +
      '<div class="csv-opts">' +
      '<div class="field"><label for="csvCol">Bierz cenę z kolumny</label><select class="select" id="csvCol">' +
        c.cols.map(k => '<option value="' + k + '"' + (o.col === k ? ' selected' : '') + '>' + (CSV_COLS.find(x => x[0] === k) || [])[1] + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="csvPct">Procent tej ceny</label><div class="input-group"><input class="input" id="csvPct" type="number" min="1" max="200" step="1" value="' + esc(o.pct) + '"><span class="suffix">%</span></div></div>' +
      '<div class="field"><label for="csvMinus">Odejmij</label><div class="input-group"><input class="input" id="csvMinus" type="number" step="10" value="' + esc(o.minus) + '"><span class="suffix">zł</span></div></div>' +
      '<div class="field"><label for="csvRound">Zaokrąglaj do</label><div class="input-group"><input class="input" id="csvRound" type="number" min="1" step="1" value="' + esc(o.round) + '"><span class="suffix">zł</span></div></div>' +
      '<div class="field"><label for="csvMin" title="Pozycje z mniejszą liczbą ogłoszeń nie są zaznaczane automatycznie">Min. ogłoszeń</label><input class="input" id="csvMin" type="number" min="0" step="1" value="' + esc(o.min) + '"></div>' +
    '</div>' +
    '<div class="field" style="margin-top:2px"><label class="switch"><input type="checkbox" id="csvAdd"' + (o.add ? ' checked' : '') + '><span class="sw"></span>Dodawaj modele i pamięci, których nie ma jeszcze w kalkulatorze</label></div>' +
    '<p class="help" id="csvFormula">Nowa cena = ' + esc(((CSV_COLS.find(x => x[0] === o.col) || [])[1] || '').toLowerCase()) + ' × ' + esc(o.pct) + '%' +
      (Number(o.minus) ? ' − ' + esc(o.minus) + ' zł' : '') + ', zaokrąglona do ' + esc(o.round) + ' zł. ' +
      'Mediana z OLX to cena sprzedaży, więc żeby zarabiać na skupie, ustaw np. 80–90%.</p>' +
    '<div id="csvTable">' + csvTableHtml() + '</div>';
    return h;
  }
  function csvApply() {
    const C = S.data.calculator;
    const rows = csvCompute().filter(x => x.canApply && S.csv.sel.has(x.r.key));
    let changed = 0, newModels = 0, newSizes = 0;
    rows.forEach(x => {
      let m = C.models.find(mm => normName(mm.name) === normName(x.r.model));
      if (!m) {
        m = { id: rid('new-'), brand: /iphone|ipad/i.test(x.r.model) ? 'Apple' : '', name: x.r.model, active: true, prices: {} };
        const gen = x.r.model.split(' ').slice(0, 2).join(' ').toLowerCase();
        let at = -1;
        C.models.forEach((mm, i) => { if (normName(mm.name).startsWith(gen)) at = i; });
        if (at >= 0) C.models.splice(at + 1, 0, m); else C.models.push(m);
        newModels++;
      }
      m.prices = m.prices || {};
      if (!Object.prototype.hasOwnProperty.call(m.prices, x.r.size)) newSizes++;
      if (m.prices[x.r.size] !== x.price) changed++;
      m.prices[x.r.size] = x.price;
    });
    S.alignOpen = true;
    rerender();
    updateSavebar();
    const left = alignPrices().length;
    // rerender() przywraca poprzedni stan paneli, więc „Wyrównaj ceny” otwieramy dopiero tutaj
    const al = document.querySelector('#view details[data-key="align"]');
    if (al && left) al.open = true;
    toast('Wstawiono ' + cen(changed) + (newModels ? ', nowe modele: ' + newModels : '') + (newSizes ? ', nowe pamięci: ' + newSizes : '') +
      (left ? '. Sprawdź jeszcze „Wyrównaj ceny”: ' + left + ' do poprawy.' : '. Sprawdź i kliknij „Zapisz i opublikuj”.'), 5500);
  }
  function bindCsv() {
    const box = document.getElementById('csvBox');
    if (!box) return;
    const refreshTable = () => { const t = document.getElementById('csvTable'); if (t) t.innerHTML = csvTableHtml(); };
    const refreshAll = () => { box.innerHTML = csvPanelHtml(); };
    box.addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'csvFile' && t.files && t.files[0]) {
        const file = t.files[0];
        try {
          const parsed = parsePriceCsv(await file.text(), file.name);
          parsed.opts = csvOpts(parsed.cols);
          S.csv = parsed;
          csvDefaultSel();
          refreshAll();
        } catch (err) {
          alertDialog('Nie udało się wczytać pliku', err.message);
        }
        return;
      }
      if (!S.csv) return;
      const o = S.csv.opts;
      if (t.dataset.csvrow !== undefined) {
        if (t.checked) S.csv.sel.add(t.dataset.csvrow); else S.csv.sel.delete(t.dataset.csvrow);
        refreshTable();
        return;
      }
      const map = { csvCol: 'col', csvPct: 'pct', csvMinus: 'minus', csvRound: 'round', csvMin: 'min', csvAdd: 'add' };
      if (!map[t.id]) return;
      o[map[t.id]] = t.type === 'checkbox' ? t.checked : t.tagName === 'SELECT' ? t.value : Number(t.value);
      localStorage.setItem('bs_csv_opts', JSON.stringify({ pct: o.pct, minus: o.minus, round: o.round, min: o.min, add: o.add }));
      if (t.id === 'csvMin' || t.id === 'csvAdd' || t.id === 'csvCol') csvDefaultSel();
      refreshAll();
    });
    box.addEventListener('click', async e => {
      const mk = e.target.closest('[data-mk]');
      if (mk) {
        if (mk.dataset.mk === 'load') { mkLoadTable(); refreshAll(); }
        if (mk.dataset.mk === 'scan') mkStart();
        return;
      }
      const b = e.target.closest('[data-csv]');
      if (!b || !S.csv) return;
      const act = b.dataset.csv;
      if (act === 'all') S.csv.sel = new Set(csvCompute().filter(x => x.canApply).map(x => x.r.key));
      if (act === 'none') S.csv.sel = new Set();
      if (act === 'default') csvDefaultSel();
      if (act === 'close') { S.csv = null; refreshAll(); return; }
      if (act === 'apply') {
        const n = csvCompute().filter(x => x.canApply && S.csv.sel.has(x.r.key)).length;
        if (!(await confirmDialog('Wstawić ceny?', 'Zmienisz ' + cen(n) + ' w kalkulatorze. Na stronę trafią dopiero po kliknięciu „Zapisz i opublikuj”.', 'Wstaw ceny'))) return;
        csvApply();
        return;
      }
      refreshTable();
    });
  }

  /* ---------- Wyrównywanie cen ---------- */
  // Zasady: większa pamięć droższa od mniejszej (o min–max %), nowsza generacja tego samego wariantu
  // nie tańsza od starszej, a w jednej generacji: e/mini ≤ zwykły ≤ Plus ≤ Pro ≤ Pro Max (ta sama pamięć).
  const ALIGN_TIERS = { e: 0, mini: 1, '': 2, plus: 3, pro: 5, 'pro max': 6 };
  function phoneKey(name) {
    const m = String(name || '').trim().match(/^iphone\s*(\d+)\s*(e|mini|plus|air|pro\s*max|pro)?\s*$/i);
    if (!m) return null;
    const v = (m[2] || '').toLowerCase().replace(/\s+/g, ' ');
    return { gen: Number(m[1]), tier: Object.prototype.hasOwnProperty.call(ALIGN_TIERS, v) ? ALIGN_TIERS[v] : null };
  }
  function alignOpts() {
    if (!S.align) {
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('bs_align_opts')) || {}; } catch (e) { /* domyślne */ }
      S.align = { opts: Object.assign({ min: 5, typ: 10, max: 35, hidden: false }, saved), off: new Set() };
    }
    return S.align.opts;
  }
  function alignPrices() {
    const C = S.data.calculator, o = alignOpts();
    const round = Number(C.settings && C.settings.roundTo) || 10;
    const rnd = v => Math.round(v / round) * round;
    const lo = (Number(o.min) || 0) / 100, typ = (Number(o.typ) || 0) / 100, hi = (Number(o.max) || 0) / 100;
    const list = C.models.map((m, idx) => ({ m, idx, k: phoneKey(m.name), orig: {}, val: {}, why: {} }))
      .filter(x => o.hidden || x.m.active !== false);
    list.forEach(x => Object.keys(x.m.prices || {}).forEach(sz => {
      const v = x.m.prices[sz];
      if (v !== '' && v != null && isFinite(Number(v))) { x.orig[sz] = Number(v); x.val[sz] = Number(v); }
    }));
    const tierOf = x => (x.k && x.k.tier != null ? x.k.tier : 4);
    const better = (a, b) => {
      if (!a.k || !b.k || a === b) return false;
      if (a.k.tier == null || b.k.tier == null) return a.k.tier == null && b.k.tier == null && b.k.gen > a.k.gen;
      return (b.k.tier === a.k.tier && b.k.gen > a.k.gen) || (b.k.gen === a.k.gen && b.k.tier > a.k.tier);
    };
    const ceiling = (x, sz, done) => {
      let best = null;
      done.forEach(d => { if (better(x, d) && d.val[sz] != null && (!best || d.val[sz] < best.v)) best = { v: d.val[sz], name: d.m.name }; });
      return best;
    };
    const order = list.slice().sort((a, b) => ((b.k ? b.k.gen : 0) - (a.k ? a.k.gen : 0)) || (tierOf(b) - tierOf(a)));
    const done = [];
    order.forEach(x => {
      const sizes = Object.keys(x.val).sort((a, b) => Number(a) - Number(b));
      sizes.forEach(sz => {
        const cl = ceiling(x, sz, done);
        if (cl && x.val[sz] > cl.v) { x.val[sz] = cl.v; x.why[sz] = 'nie może być droższy niż ' + cl.name + ' ' + BS.storageLabel(sz); }
      });
      for (let i = 1; i < sizes.length; i++) {
        const prev = x.val[sizes[i - 1]], sz = sizes[i], v = x.val[sz];
        if (v >= prev * (1 + lo) - 1 && v <= prev * (1 + hi) + 1) continue;
        let nv = prev * (1 + typ);
        const cl = ceiling(x, sz, done);
        if (cl && nv > cl.v) nv = Math.max(cl.v, prev);
        x.why[sz] = (v < prev * (1 + lo) ? 'za tania' : 'za droga') + ' względem ' + BS.storageLabel(sizes[i - 1]);
        x.val[sz] = nv;
      }
      done.push(x);
    });
    const out = [];
    list.forEach(x => Object.keys(x.val).sort((a, b) => Number(a) - Number(b)).forEach(sz => {
      const to = rnd(x.val[sz]);
      if (to !== rnd(x.orig[sz])) out.push({ key: x.m.name + '|' + sz, idx: x.idx, name: x.m.name, size: sz, from: x.orig[sz], to, why: x.why[sz] || '' });
    }));
    return out;
  }
  function alignTableHtml() {
    const ch = alignPrices();
    const off = S.align.off;
    if (!ch.length) return '<div class="ok-box" style="margin:14px 0 0">' + icon('checkCircle', 'width="16" height="16" style="vertical-align:-3px;margin-right:6px"') + 'Wszystkie ceny się zgadzają.</div>';
    const sel = ch.filter(c => !off.has(c.key)).length;
    return '<div class="csv-summary" style="margin-top:14px"><span>Do poprawy: <b>' + ch.length + '</b> cen · zaznaczone: <b>' + sel + '</b></span>' +
        '<button type="button" class="linkish" data-al="all">zaznacz wszystkie</button><button type="button" class="linkish" data-al="none">odznacz wszystkie</button></div>' +
      '<div class="table-wrap"><table class="csv-table"><thead><tr><th></th><th>Model</th><th>Pamięć</th><th>Obecnie</th><th>Nowa</th><th>Powód</th></tr></thead><tbody>' +
      ch.map(c => {
        const d = c.to - c.from;
        return '<tr><td><input type="checkbox" data-alrow="' + esc(c.key) + '"' + (off.has(c.key) ? '' : ' checked') + ' aria-label="Popraw"></td>' +
          '<td><b>' + esc(c.name) + '</b></td><td>' + esc(BS.storageLabel(c.size)) + '</td><td>' + BS.price(c.from) + '</td>' +
          '<td><b class="' + (d > 0 ? 'pos' : 'neg') + '">' + BS.price(c.to) + '</b><small class="pct">' + (d > 0 ? '+' : '−') + BS.num(Math.abs(d)) + ' zł</small></td>' +
          '<td style="white-space:normal;min-width:180px;color:var(--muted)">' + esc(c.why) + '</td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      '<div class="add-row"><button type="button" class="btn" data-al="apply"' + (sel ? '' : ' disabled') + '>' + icon('check') + 'Popraw zaznaczone (' + sel + ')</button></div>' +
      '<p class="help" style="margin-top:10px">Poprawione ceny zobaczysz od razu na liście modeli. Na stronę trafią po kliknięciu „Zapisz i opublikuj”, a do tego czasu możesz je cofnąć przyciskiem „Odrzuć”.</p>';
  }
  function alignPanelHtml() {
    const o = alignOpts();
    return '<p class="help" style="margin:0 0 12px">Panel pilnuje trzech zasad: <b>większa pamięć jest droższa od mniejszej</b>, ' +
        '<b>nowszy model nie jest tańszy od starszego</b> (np. 13 Pro Max ≥ 12 Pro Max) i <b>w jednej generacji mini/e ≤ zwykły ≤ Plus ≤ Pro ≤ Pro Max</b>. ' +
        'Punktem odniesienia jest najmniejsza pamięć każdego modelu, bo w statystykach z OLX ma najwięcej ogłoszeń. Starszy lub gorszy model nigdy nie podnosi ceny lepszego.</p>' +
      '<div class="csv-opts" style="margin-top:0">' +
        '<div class="field"><label for="alMin">Większa pamięć: co najmniej</label><div class="input-group"><input class="input" id="alMin" type="number" min="0" max="50" step="1" value="' + esc(o.min) + '"><span class="suffix">%</span></div></div>' +
        '<div class="field"><label for="alTyp">Przy poprawce dolicz</label><div class="input-group"><input class="input" id="alTyp" type="number" min="0" max="100" step="1" value="' + esc(o.typ) + '"><span class="suffix">%</span></div></div>' +
        '<div class="field"><label for="alMax">Większa pamięć: najwyżej</label><div class="input-group"><input class="input" id="alMax" type="number" min="1" max="300" step="1" value="' + esc(o.max) + '"><span class="suffix">%</span></div></div>' +
      '</div>' +
      '<label class="switch"><input type="checkbox" id="alHidden"' + (o.hidden ? ' checked' : '') + '><span class="sw"></span>Sprawdzaj też ukryte modele</label>' +
      '<div id="alignTable">' + alignTableHtml() + '</div>';
  }
  function bindAlign() {
    const box = document.getElementById('alignBox');
    if (!box) return;
    const refresh = () => { const t = document.getElementById('alignTable'); if (t) t.innerHTML = alignTableHtml(); };
    box.addEventListener('change', e => {
      const t = e.target, o = alignOpts();
      if (t.dataset.alrow !== undefined) {
        if (t.checked) S.align.off.delete(t.dataset.alrow); else S.align.off.add(t.dataset.alrow);
        refresh();
        return;
      }
      const map = { alMin: 'min', alTyp: 'typ', alMax: 'max', alHidden: 'hidden' };
      if (!map[t.id]) return;
      o[map[t.id]] = t.type === 'checkbox' ? t.checked : Number(t.value);
      localStorage.setItem('bs_align_opts', JSON.stringify(o));
      refresh();
    });
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-al]');
      if (!b) return;
      const ch = alignPrices();
      if (b.dataset.al === 'all') S.align.off = new Set();
      if (b.dataset.al === 'none') S.align.off = new Set(ch.map(c => c.key));
      if (b.dataset.al === 'apply') {
        const C = S.data.calculator;
        const sel = ch.filter(c => !S.align.off.has(c.key));
        sel.forEach(c => { C.models[c.idx].prices[c.size] = c.to; });
        S.align.off = new Set();
        rerender();
        updateSavebar();
        const left = alignPrices().length;
        toast('Poprawiono ' + cen(sel.length) + (left ? '. Zostało do sprawdzenia: ' + left : '') + '. Kliknij „Zapisz i opublikuj”.', 4500);
        return;
      }
      refresh();
    });
  }

  function calcModels() {
    const C = S.data.calculator;
    const brands = Array.from(new Set(C.models.map(m => m.brand).filter(Boolean)));
    return '<div class="panel" style="padding:18px 20px">' +
        '<p class="help" style="margin:0">Ceny bazowe dla telefonu w stanie „Dobry” z baterią bez potrąceń. Puste pole = „wycena indywidualna”. Przełącznik po lewej ukrywa model w kalkulatorze.</p>' +
      '</div>' +
      '<details class="panel" data-key="csv"' + (S.csv ? ' open' : '') + '><summary><span class="icon-box">' + icon('search') + '</span><span>Ceny z rynku (skan OLX albo plik CSV)' +
        '<small id="mkSum">' + esc(mkSummary()) + '</small></span></summary><div class="pbody" id="csvBox">' + csvPanelHtml() + '</div></details>' +
      '<details class="panel" data-key="align"' + (S.alignOpen ? ' open' : '') + '><summary><span class="icon-box">' + icon('checkCircle') + '</span><span>Sprawdź i wyrównaj ceny' +
        '<small>' + (function () { const n = alignPrices().length; return n ? 'Do poprawy: ' + cen(n, true) : 'Wszystkie ceny się zgadzają'; })() + '</small></span></summary>' +
        '<div class="pbody" id="alignBox">' + alignPanelHtml() + '</div></details>' +
      '<details class="panel" data-key="bulk"><summary><span class="icon-box">' + icon('sliders') + '</span><span>Zmień ceny hurtowo<small>Np. podnieś wszystkie ceny o 5% albo obniż modele Apple o 100 zł</small></span></summary><div class="pbody">' +
        '<div class="bulk">' +
          '<div class="field"><label for="bkScope">Zakres</label><select class="select" id="bkScope"><option value="all">Wszystkie modele</option>' +
            brands.map(b => '<option value="b:' + esc(b) + '">Tylko ' + esc(b) + '</option>').join('') + '<option value="q">Tylko widoczne w wyszukiwaniu</option></select></div>' +
          '<div class="field"><label for="bkDir">Zmiana</label><select class="select" id="bkDir"><option value="1">Podnieś o</option><option value="-1">Obniż o</option></select></div>' +
          '<div class="field"><label for="bkVal">Wartość</label><input class="input" id="bkVal" type="number" min="0" value="5"></div>' +
          '<div class="field"><label for="bkUnit">Jednostka</label><select class="select" id="bkUnit"><option value="pct">%</option><option value="zl">zł</option></select></div>' +
          '<div class="field"><button class="btn" type="button" id="bkApply">Zastosuj</button></div>' +
        '</div><p class="help">Ceny zostaną zaokrąglone do ' + (Number(C.settings && C.settings.roundTo) || 10) + ' zł. Możesz to cofnąć przyciskiem „Odrzuć”, dopóki nie zapiszesz.</p>' +
      '</div></details>' +
      '<div class="toolbar"><input class="input" id="cq" type="search" placeholder="Szukaj modelu…" value="' + esc(S.cq) + '">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-ma="add">' + icon('plus') + 'Dodaj model</button></div>' +
      '<div id="modelList">' + modelListHtml() + '</div>' +
      '<div class="add-row"><button class="btn btn-ghost" type="button" data-ma="add">' + icon('plus') + 'Dodaj model</button></div>' +
      '<datalist id="dlBrands">' + Array.from(new Set(brands.concat(['Apple', 'Samsung', 'Xiaomi', 'Google', 'OnePlus']))).map(b => '<option value="' + esc(b) + '">').join('') + '</datalist>';
  }

  function bindModels() {
    const C = S.data.calculator;
    bindCsv();
    bindAlign();
    loadMarket();
    $('#cq').addEventListener('input', e => { S.cq = e.target.value; $('#modelList').innerHTML = modelListHtml(); });
    $('#modelList').addEventListener('change', e => {
      const sel = e.target.closest('select[data-ma="addsize"]');
      if (!sel || !sel.value) return;
      const m = C.models[Number(sel.dataset.i)];
      m.prices = m.prices || {};
      m.prices[sel.value] = '';
      const size = sel.value;
      rerender();
      updateSavebar();
      const inp = document.querySelector('[data-bind="models.' + sel.dataset.i + '.prices.' + size + '"]');
      if (inp) inp.focus();
    });
    $('#bkApply').addEventListener('click', async () => {
      const scope = $('#bkScope').value, dir = Number($('#bkDir').value), v = Number($('#bkVal').value), unit = $('#bkUnit').value;
      if (!(v > 0)) { toast('Podaj wartość większą od zera'); return; }
      const q = S.cq.toLowerCase().trim();
      const list = C.models.filter(m => scope === 'all' ? true : scope === 'q' ? (!q || [m.name, m.brand].join(' ').toLowerCase().includes(q)) : m.brand === scope.slice(2));
      const desc = (dir > 0 ? 'Podnieść' : 'Obniżyć') + ' ceny o ' + v + (unit === 'pct' ? '%' : ' zł') + ' w ' + list.length + ' modelach?';
      if (!(await confirmDialog('Zmiana cen', desc, 'Zastosuj'))) return;
      const round = Number(C.settings && C.settings.roundTo) || 10;
      let n = 0;
      list.forEach(m => Object.keys(m.prices || {}).forEach(s => {
        const p = Number(m.prices[s]);
        if (m.prices[s] === '' || !isFinite(p)) return;
        const np = unit === 'pct' ? p * (1 + dir * v / 100) : p + dir * v;
        m.prices[s] = Math.max(0, Math.round(np / round) * round);
        n++;
      }));
      rerender();
      updateSavebar();
      toast('Zmieniono ' + cen(n) + '. Sprawdź i kliknij „Zapisz i opublikuj”.', 3500);
    });
  }

  function calcGroups() {
    const C = S.data.calculator;
    const f = fields('calculator');
    const unitSel = (p, cur) => '<select class="select unit" data-bind="' + p + '" data-rerender aria-label="Jednostka"><option value="zl"' + (cur !== 'pct' ? ' selected' : '') + '>zł</option><option value="pct"' + (cur === 'pct' ? ' selected' : '') + '>% ceny</option></select>';
    const limits = (OP, o) => o.unit === 'pct'
      ? '<div class="lim"><input class="input" type="number" min="0" step="10" data-type="number" data-bind="' + OP + '.min" value="' + esc(o.min == null ? '' : o.min) + '" placeholder="min" title="Co najmniej (zł)" aria-label="Co najmniej zł">' +
        '<span>–</span><input class="input" type="number" min="0" step="10" data-type="number" data-bind="' + OP + '.max" value="' + esc(o.max == null ? '' : o.max) + '" placeholder="max" title="Najwyżej (zł)" aria-label="Najwyżej zł"></div>'
      : '<span class="muted-2">—</span>';
    return '<div class="panel" style="padding:18px 20px"><p class="help" style="margin:0">Każda sekcja to jedno pytanie w kalkulatorze. ' +
        '<b>Zmiana ceny</b>: liczba dodatnia podnosi cenę, ujemna obniża (np. <span class="mono">-500</span>). Jednostka „%” liczy procent od ceny bazowej modelu.</p></div>' +
      (C.groups || []).map((g, gi) => {
        const single = g.type === 'single';
        const P = 'groups.' + gi;
        return '<div class="panel">' +
          '<div class="panel-head"><h2>' + esc(g.title || 'Sekcja') + ' <span class="muted-2" style="font-size:14px;font-weight:600">· ' + (single ? 'jeden wybór' : 'wiele opcji') + '</span></h2>' +
            '<div class="li-actions">' +
              '<button type="button" class="ib" data-ga="up" data-g="' + gi + '"' + (gi === 0 ? ' disabled' : '') + ' title="Wyżej">' + icon('up') + '</button>' +
              '<button type="button" class="ib" data-ga="down" data-g="' + gi + '"' + (gi === C.groups.length - 1 ? ' disabled' : '') + ' title="Niżej">' + icon('down') + '</button>' +
              '<button type="button" class="ib danger" data-ga="del" data-g="' + gi + '" title="Usuń sekcję">' + icon('trash') + '</button>' +
            '</div></div>' +
          '<div class="form-grid">' +
            f.text(P + '.title', 'Nazwa sekcji') +
            f.select(P + '.type', 'Rodzaj', [['single', 'Jeden wybór (np. stan wizualny)'], ['multi', 'Wiele opcji (zaznaczanie)']], { rerender: true }) +
            (!single ? f.text(P + '.gate', 'Pytanie wstępne (opcjonalne)', { ph: 'np. Czy telefon jest uszkodzony?', help: 'Jeśli wpiszesz pytanie, opcje pokażą się dopiero po wybraniu „Tak”.' }) +
              f.text(P + '.note.label', 'Dodatkowe pole tekstowe (opcjonalne)', { ph: 'np. Inne uszkodzenie', help: 'Klient może dopisać coś własnymi słowami.' }) : '') +
          '</div>' +
          '<table class="opt-table"><thead><tr><th>Opcja</th>' + (single ? '<th>Opis pod opcją</th>' : '') + '<th>Zmiana ceny</th><th>Jedn.</th><th title="Dla % ceny: najmniejsze i największe potrącenie w zł">Limit zł</th><th title="Zaznaczone domyślnie">Dom.</th><th></th></tr></thead><tbody>' +
            (g.options || []).map((o, oi) => {
              const OP = P + '.options.' + oi;
              return '<tr>' +
                '<td class="wide"><input class="input" data-bind="' + OP + '.label" value="' + esc(o.label) + '" placeholder="Nazwa opcji" aria-label="Nazwa opcji"></td>' +
                (single ? '<td class="wide"><input class="input" data-bind="' + OP + '.hint" value="' + esc(o.hint || '') + '" placeholder="krótki opis" aria-label="Opis"></td>' : '') +
                '<td data-label="Zmiana ceny"><input class="input num" type="number" step="10" data-type="number" data-bind="' + OP + '.value" value="' + esc(o.value) + '" aria-label="Zmiana ceny"></td>' +
                '<td data-label="Jednostka">' + unitSel(OP + '.unit', o.unit) + '</td>' +
                '<td data-label="Limit zł (min–max)">' + limits(OP, o) + '</td>' +
                '<td data-label="Domyślnie"><label class="switch" title="Zaznaczone domyślnie"><input type="checkbox" data-bind="' + OP + '.default"' + (o.default ? ' checked' : '') + (single ? ' data-single="' + P + '.options"' : '') + '><span class="sw"></span></label></td>' +
                '<td><div class="li-actions">' +
                  '<button type="button" class="ib" data-oa="up" data-g="' + gi + '" data-o="' + oi + '"' + (oi === 0 ? ' disabled' : '') + ' title="Wyżej">' + icon('up') + '</button>' +
                  '<button type="button" class="ib" data-oa="down" data-g="' + gi + '" data-o="' + oi + '"' + (oi === g.options.length - 1 ? ' disabled' : '') + ' title="Niżej">' + icon('down') + '</button>' +
                  '<button type="button" class="ib danger" data-oa="del" data-g="' + gi + '" data-o="' + oi + '" title="Usuń opcję">' + icon('trash') + '</button>' +
                '</div></td></tr>';
            }).join('') +
          '</tbody></table>' +
          '<div class="add-row"><button type="button" class="btn btn-ghost btn-sm" data-oa="add" data-g="' + gi + '">' + icon('plus') + 'Dodaj opcję</button></div>' +
          '<details class="opt-prev" data-key="optprev-' + esc(g.id) + '"><summary>' + icon('eye') + 'Podgląd: ile to zmienia dla przykładowych telefonów</summary>' +
            '<div data-optprev="' + gi + '">' + optPreviewHtml(gi) + '</div></details>' +
        '</div>';
      }).join('') +
      '<div class="add-row"><button type="button" class="btn btn-ghost" data-ga="add">' + icon('plus') + 'Dodaj nową sekcję pytań</button></div>';
  }

  // Tak samo jak w assets/js/calculator.js: stała kwota albo % ceny z limitami
  function calcAmount(base, v, unit, lim) {
    v = Number(v) || 0;
    if (unit !== 'pct' || !v) return unit === 'pct' ? 0 : v;
    let abs = Math.round(Math.abs(base * v / 100) / 10) * 10;
    const mn = Number(lim && lim.min) || 0, mx = Number(lim && lim.max) || 0;
    if (mn && abs < mn) abs = mn;
    if (mx && abs > mx) abs = mx;
    return v < 0 ? -abs : abs;
  }
  function samplePrices() {
    const list = [];
    (S.data.calculator.models || []).filter(m => m.active !== false).forEach(m =>
      Object.keys(m.prices || {}).forEach(k => {
        const p = Number(m.prices[k]);
        if (m.prices[k] !== '' && p > 0) list.push({ label: m.name + ' ' + BS.storageLabel(k), price: p });
      }));
    list.sort((a, b) => a.price - b.price);
    if (!list.length) return [];
    const out = [];
    [0, 1 / 3, 2 / 3, 1].forEach(f => {
      const it = list[Math.round((list.length - 1) * f)];
      if (out.indexOf(it) < 0) out.push(it);
    });
    return out;
  }
  function optPreviewHtml(gi) {
    const g = (S.data.calculator.groups || [])[gi];
    const samples = samplePrices();
    const opts = ((g && g.options) || []).filter(o => Number(o.value));
    if (!opts.length || !samples.length) return '<p class="help" style="margin:10px 0 0">Brak opcji zmieniających cenę.</p>';
    return '<div class="table-wrap" style="max-height:none"><table class="csv-table bat-table"><thead><tr><th>Opcja</th>' +
      samples.map(x => '<th>' + esc(x.label) + '<small class="pct">' + BS.price(x.price) + '</small></th>').join('') + '</tr></thead><tbody>' +
      opts.map(o => '<tr><td>' + esc(o.label || '—') + '</td>' + samples.map(x => {
        const v = calcAmount(x.price, o.value, o.unit, o);
        return '<td><b class="' + (v < 0 ? 'neg' : v > 0 ? 'pos' : '') + '">' + (v ? (v > 0 ? '+' : '−') + BS.num(Math.abs(v)) + ' zł' : '0 zł') + '</b>' +
          (v ? '<small class="pct">' + Math.round(Math.abs(v) / x.price * 100) + '% ceny</small>' : '') + '</td>';
      }).join('') + '</tr>').join('') +
      '</tbody></table></div>';
  }

  function batPreviewHtml() {
    const C = S.data.calculator;
    const tiers = ((C.battery && C.battery.tiers) || []).slice().sort((a, b) => Number(a.below) - Number(b.below));
    const samples = samplePrices();
    if (!tiers.length || !samples.length) return '';
    const cell = (base, t) => {
      const v = calcAmount(base, t.value, t.unit, t);
      return '<td><b class="' + (v < 0 ? 'neg' : v > 0 ? 'pos' : '') + '">' + (v ? (v > 0 ? '+' : '−') + BS.num(Math.abs(v)) + ' zł' : '0 zł') + '</b>' +
        (v ? '<small class="pct">' + Math.round(Math.abs(v) / base * 100) + '% ceny</small>' : '') + '</td>';
    };
    return '<div class="table-wrap" style="max-height:none"><table class="csv-table bat-table"><thead><tr><th>Bateria</th>' +
      samples.map(x => '<th>' + esc(x.label) + '<small class="pct">' + BS.price(x.price) + '</small></th>').join('') + '</tr></thead><tbody>' +
      tiers.map(t => '<tr><td>poniżej ' + esc(t.below) + '%</td>' + samples.map(x => cell(x.price, t)).join('') + '</tr>').join('') +
      '<tr><td>' + esc(tiers[tiers.length - 1].below) + '% i więcej</td>' + samples.map(() => '<td class="muted-2">bez potrąceń</td>').join('') + '</tr>' +
      '</tbody></table></div>';
  }

  function calcBattery() {
    const f = fields('calculator');
    const C = S.data.calculator;
    if (!C.battery) C.battery = { enabled: true, label: 'Kondycja baterii', min: 50, default: 90, tiers: [] };
    return '<div class="panel"><h2>Kondycja baterii</h2>' +
      f.toggle('battery.enabled', 'Pytaj o kondycję baterii') +
      '<div class="form-grid three">' +
        f.text('battery.label', 'Nazwa w kalkulatorze') +
        f.num('battery.min', 'Najniższa wartość suwaka', { min: 0, max: 99, suffix: '%' }) +
        f.num('battery.default', 'Wartość startowa', { min: 0, max: 100, suffix: '%' }) +
      '</div></div>' +
      '<div class="panel"><h2>Ile to zabiera z ceny – podgląd</h2>' +
        '<p class="help">Potrącenie za baterię dla przykładowych telefonów z Twojego kalkulatora (najtańszy, środkowe i najdroższy). Zmienia się na żywo, gdy edytujesz progi poniżej.</p>' +
        '<div id="batPreview">' + batPreviewHtml() + '</div></div>' +
      '<div class="panel"><h2>Progi potrąceń</h2><p class="help">Liczy się najniższy próg, poniżej którego jest bateria. Np. bateria 77% przy progach 70/80/85/90 → próg „poniżej 80%”. ' +
        'Najlepiej działa <b>procent ceny telefonu</b> z limitami w zł: tani telefon traci mniej, a drogi nie więcej niż „najwyżej”.</p>' +
      listEd('calculator', 'battery.tiers', p => {
        const t = getPath(C, p) || {};
        const pct = t.unit === 'pct';
        return '<div class="form-grid tier-grid">' +
          f.num(p + '.below', 'Poniżej', { min: 1, max: 100, suffix: '%' }) +
          f.num(p + '.value', 'Zmiana ceny', { step: pct ? 1 : 10, suffix: pct ? '%' : 'zł' }) +
          f.select(p + '.unit', 'Liczona jako', [['pct', '% ceny'], ['zl', 'kwota zł']], { rerender: true }) +
          (pct ? f.num(p + '.min', 'Co najmniej', { min: 0, step: 10, suffix: 'zł' }) + f.num(p + '.max', 'Najwyżej', { min: 0, step: 10, suffix: 'zł' }) : '') +
        '</div>';
      },
        () => ({ below: 80, value: -10, unit: 'pct', min: 50, max: 300 }),
        { add: 'Dodaj próg', sum: t => 'Poniżej ' + t.below + '% → ' + t.value + (t.unit === 'pct' ? '% ceny' + (t.min || t.max ? ' (' + (t.min || 0) + '–' + (t.max || '∞') + ' zł)' : '') : ' zł') }) +
      '</div>';
  }

  function calcSettings() {
    const f = fields('calculator');
    return '<div class="panel"><h2>Zasady liczenia</h2><div class="form-grid three">' +
        f.num('settings.minPrice', 'Minimalna cena skupu', { min: 0, suffix: 'zł', help: 'Wycena nigdy nie spadnie poniżej tej kwoty.' }) +
        f.num('settings.roundTo', 'Zaokrąglaj do', { min: 1, suffix: 'zł' }) +
        f.text('settings.currency', 'Waluta') +
      '</div></div>' +
      '<div class="panel"><h2>Teksty na stronie wyceny</h2><div class="form-grid">' +
        f.text('texts.badge', 'Etykieta nad tytułem') +
        f.text('texts.title', 'Tytuł') +
        f.area('texts.subtitle', 'Podtytuł', { cls: 'full', rows: 2 }) +
        f.area('texts.disclaimer', 'Informacja pod ceną', { cls: 'full', rows: 3 }) +
        f.area('texts.noPrice', 'Tekst, gdy brak ceny (wycena indywidualna)', { cls: 'full', rows: 2 }) +
      '</div></div>';
  }

  /* ---------- Treść strony ---------- */
  function section(key, ico, title, sub, body, open) {
    return '<details class="panel" data-key="' + key + '"' + (open ? ' open' : '') + '><summary><span class="icon-box">' + icon(ico) + '</span><span>' + esc(title) +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></summary><div class="pbody">' + body + '</div></details>';
  }

  // Regulamin i polityka prywatności: te same pola, osobny plik data/legal.json
  function legalEditor(key, title, sub, page) {
    const f = fields('legal');
    return section('legal-' + key, 'file', title, sub,
      '<p class="help" style="margin:0 0 14px">Nowa linia to nowy akapit, a „- ” na początku linii to punkt listy. Pola w klamrach uzupełniają się same: ' +
        '{wlasciciel}, {kontakt}, {email}, {nazwa}, {okres}. Dane właściciela wpisujesz w zakładce <a href="#/kontakt">Kontakt i linki</a>.</p>' +
      '<div class="form-grid">' + f.text(key + '.title', 'Tytuł') + f.area(key + '.intro', 'Wstęp', { rows: 2 }) + '</div>' +
      listEd('legal', key + '.sections', q => f.text(q + '.h', 'Nagłówek', { sum: true }) + f.area(q + '.p', 'Treść', { rows: 6 }),
        () => ({ h: 'Nowy punkt', p: '' }), { add: 'Dodaj punkt', sum: x => x.h }) +
      '<div class="add-row"><button type="button" class="btn btn-ghost btn-sm" data-legalpv="' + page + '">' + icon('eye') + 'Podgląd</button></div>');
  }

  function renderContent() {
    const f = fields('site');
    const iconCards = (p, add) => listEd('site', p, q =>
      '<div class="form-grid">' + f.icon(q + '.icon', 'Ikona') + f.text(q + '.title', 'Tytuł', { sum: true }) + f.area(q + '.text', 'Opis', { cls: 'full', rows: 2 }) + '</div>',
      () => ({ icon: 'check', title: 'Nowa pozycja', text: '' }), { add, sum: x => x.title });
    view(
      top('Treść strony', 'Teksty, zdjęcia i sekcje strony głównej.',
        '<button class="btn btn-ghost" type="button" id="pvSite">' + icon('eye') + 'Podgląd strony</button>') +
      section('hero', 'sparkles', 'Sekcja powitalna', 'Duży nagłówek na górze strony głównej',
        '<div class="form-grid">' +
          f.text('hero.badge', 'Etykieta nad nagłówkiem', { cls: 'full' }) +
          f.text('hero.titleTop', 'Nagłówek: początek') +
          f.text('hero.titleAccent', 'Nagłówek: wyróżnione słowo (kolorowe)') +
          f.text('hero.titleBottom', 'Nagłówek: druga linia', { cls: 'full' }) +
          f.area('hero.text', 'Tekst pod nagłówkiem', { cls: 'full', rows: 4 }) +
          f.text('hero.primaryCta', 'Przycisk główny (wycena)') +
          f.text('hero.secondaryCta', 'Przycisk drugi (ogłoszenia)') +
          f.lines('hero.chips', 'Krótkie zalety pod przyciskami', { cls: 'full' }) +
          f.image('hero.image', 'Zdjęcie telefonu', { cls: 'full' }) +
        '</div><h3 style="font-size:15px;margin:10px 0 10px">Pływające karteczki przy zdjęciu (max 2)</h3>' +
        listEd('site', 'hero.cards', q => '<div class="form-grid three">' + f.icon(q + '.icon', 'Ikona') + f.text(q + '.title', 'Tytuł', { sum: true }) + f.text(q + '.text', 'Podpis') + '</div>',
          () => ({ icon: 'check', title: 'Nowa', text: '' }), { add: 'Dodaj karteczkę', sum: x => x.title }), true) +
      section('stats', 'award', 'Liczby', 'Pasek ze statystykami pod sekcją powitalną',
        listEd('site', 'stats', q => '<div class="form-grid">' + f.text(q + '.value', 'Wartość (np. 1000+)', { sum: true }) + f.text(q + '.label', 'Opis') + '</div>',
          () => ({ value: '100+', label: '' }), { add: 'Dodaj liczbę', sum: x => x.value + ' · ' + x.label })) +
      section('buy', 'smartphone', 'Co skupujemy', '',
        '<div class="form-grid">' + f.text('buy.title', 'Tytuł sekcji') + f.text('buy.subtitle', 'Podtytuł') + '</div>' + iconCards('buy.items', 'Dodaj kafelek')) +
      section('steps', 'checkCircle', 'Jak działa wycena', 'Ponumerowane kroki',
        '<div class="form-grid">' + f.text('steps.title', 'Tytuł sekcji') + f.text('steps.subtitle', 'Podtytuł') + '</div>' +
        listEd('site', 'steps.items', q => '<div class="form-grid">' + f.text(q + '.title', 'Tytuł kroku', { sum: true }) + f.text(q + '.text', 'Opis') + '</div>',
          () => ({ title: 'Nowy krok', text: '' }), { add: 'Dodaj krok', sum: x => x.title })) +
      section('features', 'shield', 'Dlaczego my', 'Zalety BanSwap Team',
        '<div class="form-grid">' + f.text('features.title', 'Tytuł sekcji') + f.text('features.subtitle', 'Podtytuł') + '</div>' + iconCards('features.items', 'Dodaj zaletę')) +
      section('listingsSection', 'tag', 'Sekcja ogłoszeń', 'Nagłówek zakładki „Ogłoszenia” i podgląd na stronie głównej',
        '<div class="form-grid">' + f.text('listingsSection.title', 'Tytuł') + f.text('listingsSection.subtitle', 'Podtytuł') + '</div>' +
        f.toggle('listingsSection.showSold', 'Pozwól pokazać sprzedane telefony (przełącznik „Pokaż sprzedane”)', { help: 'Sprzedane telefony budują zaufanie: widać, że sprzedajesz regularnie.' })) +
      section('faq', 'chat', 'FAQ', 'Najczęstsze pytania',
        f.text('faq.title', 'Tytuł sekcji') +
        listEd('site', 'faq.items', q => f.text(q + '.q', 'Pytanie', { sum: true }) + f.area(q + '.a', 'Odpowiedź', { rows: 3 }),
          () => ({ q: 'Nowe pytanie?', a: '' }), { add: 'Dodaj pytanie', sum: x => x.q })) +
      section('cta', 'bolt', 'Wezwanie do działania', 'Duży baner nad sekcją kontaktu',
        '<div class="form-grid">' + f.text('cta.title', 'Tytuł') + f.text('cta.button', 'Tekst przycisku') + f.area('cta.text', 'Tekst', { cls: 'full', rows: 2 }) + '</div>') +
      section('brand', 'star', 'Marka, SEO i stopka', 'Nazwa, logo, opis w Google',
        '<div class="form-grid">' +
          f.text('brand.name', 'Nazwa firmy') +
          f.text('footer.text', 'Tekst w stopce') +
          f.text('seo.title', 'Tytuł strony w Google', { cls: 'full' }) +
          f.area('seo.description', 'Opis strony w Google', { cls: 'full', rows: 2, help: 'Najlepiej 120–160 znaków.' }) +
          f.image('brand.logo', 'Logo', { cls: 'full', max: 512, help: 'Kwadratowe logo, najlepiej SVG lub PNG.' }) +
        '</div>') +
      '<div data-doc="legal">' +
        legalEditor('terms', 'Regulamin', 'Zasady korzystania ze strony, link w stopce', 'regulamin') +
        legalEditor('privacy', 'Polityka prywatności', 'Co się dzieje z danymi klientów, link w stopce i przy formularzu', 'polityka-prywatnosci') +
      '</div>',
      'site');
    $('#pvSite').addEventListener('click', () => previewDoc('site', ''));
    document.querySelectorAll('[data-legalpv]').forEach(b => b.addEventListener('click', () => previewDoc('legal', b.dataset.legalpv)));
  }

  /* ---------- Kontakt i linki ---------- */
  function renderContact() {
    const f = fields('site');
    const S2 = S.data.site;
    if (!S2.announcement) S2.announcement = { enabled: false, text: '', link: '' };
    if (!S2.marketplaces) S2.marketplaces = {};
    if (!S2.contact) S2.contact = {};
    const g = fields('legal');
    view(
      top('Kontakt i linki', 'Dane kontaktowe, profile na OLX/Allegro, social media i pasek z ogłoszeniem.',
        '<button class="btn btn-ghost" type="button" id="pvSite">' + icon('eye') + 'Podgląd strony</button>') +
      '<div class="panel"><h2>Pasek z ogłoszeniem</h2><p class="help">Kolorowy pasek nad menu na każdej stronie, np. „Do niedzieli płacimy +200 zł za iPhone 15 Pro”.</p>' +
        f.toggle('announcement.enabled', 'Pokazuj pasek') +
        '<div class="form-grid">' + f.text('announcement.text', 'Treść') + f.text('announcement.link', 'Link (opcjonalnie)', { ph: 'np. wycena albo https://…' }) + '</div></div>' +
      '<div class="panel"><h2>Dane kontaktowe</h2><p class="help">Puste pola nie pokazują się na stronie.</p><div class="form-grid">' +
        f.text('contact.phone', 'Telefon', { type: 'tel', ph: 'np. 500 600 700' }) +
        f.text('contact.email', 'E-mail', { type: 'email' }) +
        f.text('contact.whatsapp', 'WhatsApp (numer)', { type: 'tel', help: 'Przycisk „Zapytaj na WhatsApp” przy ogłoszeniach i w wycenie.' }) +
        f.text('contact.messenger', 'Messenger (link)', { ph: 'https://m.me/twoja-strona' }) +
        f.text('contact.city', 'Lokalizacja', { ph: 'np. Warszawa i okolice / wysyłka' }) +
        f.text('contact.hours', 'Godziny kontaktu', { ph: 'np. pon–sob 9–20' }) +
      '</div>' +
      f.toggle('contact.hideFloating', 'Ukryj pływający przycisk kontaktu', { help: 'Zielony przycisk w prawym dolnym rogu każdej strony. Prowadzi na WhatsApp, a gdy go nie ma, do telefonu, Messengera lub e-maila.' }) +
      '</div>' +
      '<div class="panel" data-doc="legal"><h2>Kto prowadzi stronę</h2>' +
        '<p class="help">Ustawa o świadczeniu usług drogą elektroniczną wymaga tych danych na stronie. Pokażą się tylko w regulaminie i polityce prywatności.</p>' +
        '<div class="form-grid">' +
          g.text('owner.name', 'Imię i nazwisko albo nazwa firmy') +
          g.text('owner.address', 'Adres', { ph: 'ulica i numer, kod pocztowy, miasto' }) +
          g.text('owner.nip', 'NIP (jeśli masz firmę)') +
          g.num('retentionMonths', 'Jak długo trzymasz stare zgłoszenia', { min: 1, max: 60, suffix: 'mies.', help: 'Tyle obiecuje polityka prywatności. Starsze zgłoszenia usuwasz na Discordzie samodzielnie.' }) +
        '</div></div>' +
      '<div class="panel"><h2>Zgłoszenia z kalkulatora</h2>' +
        '<p class="help">Gdy klient kliknie „Wyślij zgłoszenie” w wycenie, zgłoszenie może przyjść na Twój kanał na Discordzie: model, cena, stan, uszkodzenia i dane kontaktowe. ' +
        'Bez ustawień klient dostaje gotowy SMS albo e-mail do Ciebie, ale musi go wysłać sam.</p>' +
        '<div class="field"><label for="dcHook">Webhook Discord</label>' +
          '<div class="url-row"><input class="input mono" id="dcHook" type="url" spellcheck="false" autocomplete="off" placeholder="https://discord.com/api/webhooks/…" value="' + esc(BS.discordHook(S2.contact.discordHook)) + '">' +
          '<button class="btn btn-sm btn-ghost" type="button" id="dcTest">' + icon('chat') + 'Wyślij test</button></div>' +
          '<div id="dcMsg"></div>' +
          '<div class="help" style="margin-top:8px">Jak go zdobyć: na Discordzie kliknij zębatkę przy kanale → <b>Integracje</b> → <b>Webhooki</b> → <b>Nowy webhook</b> → <b>Kopiuj URL webhooka</b> i wklej tutaj. ' +
          'Najlepiej załóż osobny, prywatny kanał, bo trafiają tam dane klientów. Przychodzą na niego też ostrzeżenia z codziennej kontroli strony. Adres jest zapisany w plikach strony w ukrytej formie, żeby nie wyłapały go automatyczne boty. ' +
          'Gdyby na kanał zaczął przychodzić spam, usuń webhook na Discordzie i wklej nowy.</div></div>' +
        '<details style="margin-top:6px"><summary class="linkish" style="list-style:none">Zgłoszenia na e-mail (Formspree, opcjonalnie)</summary><div style="margin-top:12px">' +
          f.text('contact.formEndpoint', 'Adres formularza Formspree', { ph: 'https://formspree.io/f/xxxxxxx', help: 'Załóż darmowy formularz na <a href="https://formspree.io" target="_blank" rel="noopener" style="color:#93c5fd">formspree.io</a> i wklej jego adres. Działa razem z Discordem. Dopisz wtedy Formspree do polityki prywatności (Treść strony).' }) +
        '</div></details></div>' +
      '<div class="panel"><h2>Profile sprzedażowe</h2><p class="help">Linki do Twoich profili ze wszystkimi ofertami. Pokażą się pod listą ogłoszeń i w stopce.</p><div class="form-grid">' +
        f.text('marketplaces.olx', 'Profil OLX', { ph: 'https://www.olx.pl/oferty/uzytkownik/…' }) +
        f.text('marketplaces.allegroLokalnie', 'Profil Allegro Lokalnie', { ph: 'https://allegrolokalnie.pl/uzytkownik/…' }) +
        f.text('marketplaces.allegro', 'Profil Allegro', { ph: 'https://allegro.pl/uzytkownik/…' }) +
      '</div></div>' +
      '<div class="panel"><h2>Social media</h2>' +
        listEd('site', 'social', q => '<div class="form-grid">' + f.text(q + '.name', 'Nazwa', { sum: true }) + f.text(q + '.url', 'Link', { ph: 'https://…' }) + '</div>',
          () => ({ name: 'YouTube', url: '' }), { add: 'Dodaj profil', sum: x => x.name + (x.url ? '' : ' (bez linku, ukryte)') }) +
      '</div>',
      'site');
    $('#pvSite').addEventListener('click', () => previewDoc('site', ''));

    // Webhook Discorda: zapis w ukrytej formie + wiadomość testowa
    const hookIn = $('#dcHook'), hookMsg = $('#dcMsg');
    const say = (type, html) => { hookMsg.innerHTML = html ? '<div class="imp ' + type + '" style="display:block">' + html + '</div>' : ''; };
    hookIn.addEventListener('input', () => {
      const v = hookIn.value.trim();
      if (!v) { S2.contact.discordHook = ''; say('', ''); }
      else if (BS.DISCORD_RE.test(v)) { S2.contact.discordHook = 'b64r:' + btoa(v.split('').reverse().join('')); say('', ''); }
      else { say('err', 'To nie wygląda na adres webhooka Discorda. Powinien zaczynać się od https://discord.com/api/webhooks/'); return; }
      updateSavebar();
    });
    $('#dcTest').addEventListener('click', async () => {
      const v = hookIn.value.trim();
      if (!BS.DISCORD_RE.test(v)) { say('err', 'Najpierw wklej poprawny adres webhooka.'); return; }
      say('run', '<span class="spinner sm"></span> Wysyłam wiadomość testową…');
      try {
        const res = await fetch(v + '?wait=true', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'BanSwap – wyceny', allowed_mentions: { parse: [] },
            content: '✅ Test z panelu BanSwap Team: zgłoszenia z kalkulatora wyceny będą przychodzić na ten kanał.'
          })
        });
        if (res.ok) say('ok', 'Wysłano! Sprawdź kanał na Discordzie.' + (dirtyDocs().indexOf('site') >= 0 ? ' Pamiętaj, żeby kliknąć „Zapisz i opublikuj”.' : ''));
        else if (res.status === 404 || res.status === 401) say('err', 'Discord nie zna tego webhooka. Mógł zostać usunięty – utwórz nowy i wklej jego adres.');
        else say('err', 'Discord odpowiedział błędem ' + res.status + '. Spróbuj za chwilę.');
      } catch (e) {
        say('err', 'Brak połączenia z Discordem. Sprawdź internet i spróbuj ponownie.');
      }
    });
  }

  /* ---------- Cofanie zmian ---------- */
  async function loadHistory() {
    const ul = document.getElementById('histList'), sel = document.getElementById('histDoc');
    if (!ul || !sel) return;
    const doc = sel.value;
    ul.innerHTML = '<li class="muted">Wczytywanie…</li>';
    try {
      const list = await gh(R() + '/commits?per_page=12&path=' + encodeURIComponent(DOCS[doc]) + '&sha=' + encodeURIComponent(S.repo.branch));
      if (!document.getElementById('histList') || sel.value !== doc) return;
      ul.innerHTML = (list || []).map((c, i) => {
        const when = c.commit.committer && c.commit.committer.date;
        return '<li><span>' + esc(String(c.commit.message || '').split('\n')[0]) + '<small>' + esc(mkTime(when)) + '</small></span>' +
          (i ? '<button class="btn btn-ghost btn-sm" type="button" data-restore="' + esc(c.sha) + '" data-when="' + esc(mkTime(when)) + '">Wczytaj</button>' : '<small class="pos">obecna</small>') + '</li>';
      }).join('') || '<li class="muted">Brak historii</li>';
    } catch (e) {
      if (e instanceof AuthError) return handleError(e);
      ul.innerHTML = '<li class="muted">Nie udało się wczytać historii</li>';
    }
  }

  // Ile się zmieni: ceny liczymy po modelach, resztę po polach
  function versionDiff(doc, now, old) {
    if (doc !== 'calculator') {
      const flat = (o, p, m) => { if (o && typeof o === 'object') Object.keys(o).forEach(k => flat(o[k], p + '.' + k, m)); else m[p] = o; return m; };
      const a = flat(now, '', {}), b = flat(old, '', {});
      const n = new Set(Object.keys(a).concat(Object.keys(b)).filter(k => a[k] !== b[k])).size;
      return n ? 'Liczba pól, które się zmienią: ' + n + '.' : '';
    }
    const map = C => { const m = { p: {}, on: {} }; (C.models || []).forEach(x => { m.on[x.id] = x.active !== false; Object.keys(x.prices || {}).forEach(s => { m.p[x.id + '|' + s] = String(x.prices[s]); }); }); return m; };
    const a = map(now), b = map(old), diff = k => Object.keys(Object.assign({}, a[k], b[k])).filter(x => a[k][x] !== b[k][x]).length;
    const rest = C => JSON.stringify(Object.assign({}, C, { models: 0 }));
    const parts = [];
    if (diff('p')) parts.push('ceny: ' + diff('p'));
    if (diff('on')) parts.push('włączone lub wyłączone modele: ' + diff('on'));
    if (rest(now) !== rest(old)) parts.push('pytania, bateria albo teksty');
    return parts.length ? 'Zmieni się: ' + parts.join(', ') + '.' : '';
  }

  async function restoreVersion(doc, sha, when) {
    busy(true, 'Wczytywanie wersji…');
    let old;
    try {
      old = await readJSON(DOCS[doc], sha);
      if (!old) throw new Error('Tej wersji nie ma już w historii.');
    } catch (e) { handleError(e); return; }
    busy(false);
    old = old.data;
    // Stara wersja nie może wyłączyć zgłoszeń ani usunąć danych właściciela
    if (doc === 'site') {
      const c = S.data.site.contact || {};
      old.contact = Object.assign({}, old.contact, { discordHook: c.discordHook || '', formEndpoint: c.formEndpoint || '' });
    }
    if (doc === 'legal') old.owner = clone(S.data.legal.owner || {});
    const diff = versionDiff(doc, S.data[doc], old);
    if (!diff) { toast('Ta wersja jest taka sama jak obecna'); return; }
    if (!(await confirmDialog('Wczytać wersję z ' + when + '?', diff + ' Na stronę trafi dopiero, gdy klikniesz „Zapisz i opublikuj”.', 'Wczytaj'))) return;
    S.data[doc] = old;
    location.hash = doc === 'calculator' ? '#/kalkulator' : '#/tresc';
    updateSavebar();
    toast('Wczytano wersję z ' + when + '. Sprawdź ją i zapisz albo kliknij „Odrzuć”.', 5000);
  }

  /* ---------- Ustawienia ---------- */
  function renderSettings() {
    const adminUrl = location.href.split('#')[0];
    view(
      top('Ustawienia', 'Hasło, token GitHub i to urządzenie.') +
      '<div class="cols"><div>' +
        '<div class="panel"><h2>Zmień hasło</h2><form id="pwForm">' +
          '<div class="field"><label for="pOld">Obecne hasło</label><input class="input" id="pOld" type="password" autocomplete="current-password"></div>' +
          '<div class="form-grid"><div class="field"><label for="pN1">Nowe hasło</label><input class="input" id="pN1" type="password" autocomplete="new-password"></div>' +
          '<div class="field"><label for="pN2">Powtórz nowe hasło</label><input class="input" id="pN2" type="password" autocomplete="new-password"></div></div>' +
          '<div id="pwMsg"></div><button class="btn" type="submit">' + icon('lock') + 'Zmień hasło</button></form></div>' +
        '<div class="panel"><h2>Nowy token GitHub</h2><p class="help">Gdy token wygaśnie albo chcesz go zmienić. Utwórz nowy na <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" style="color:#93c5fd">GitHubie</a> (Contents: Read and write, Actions: Read and write).</p><form id="tkForm">' +
          '<div class="field"><label for="tNew">Nowy token</label><input class="input mono" id="tNew" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>' +
          '<div class="field"><label for="tExp">Ważny do</label><input class="input" id="tExp" type="date"></div>' +
          '<div class="field"><label for="tPw">Obecne hasło do panelu</label><input class="input" id="tPw" type="password" autocomplete="current-password"></div>' +
          '<div id="tkMsg"></div><button class="btn" type="submit">Zapisz token</button></form></div>' +
        '<div class="panel"><h2>Do kiedy ważny jest token</h2><p class="help">Datę znajdziesz na <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener" style="color:#93c5fd">liście swoich tokenów</a> (Expires on). Panel przypomni Ci 30 dni wcześniej.</p>' +
          '<div class="field"><label for="expDate">Data</label><input class="input" id="expDate" type="date"></div>' +
          '<label class="switch"><input type="checkbox" id="expNever"><span class="sw"></span>Token jest bezterminowy</label></div>' +
      '</div><div>' +
        '<div class="panel"><h2>Cofnij zmiany</h2><p class="help">Każdy zapis zostaje w historii. Wczytana wersja trafi na stronę dopiero, gdy ją zapiszesz.</p>' +
          '<div class="field"><label for="histDoc">Co przywrócić</label><select class="select" id="histDoc"><option value="calculator">Kalkulator i ceny</option>' +
          '<option value="site">Treść strony i kontakt</option><option value="legal">Regulamin i polityka prywatności</option></select></div>' +
          '<ul class="commits hist" id="histList"></ul></div>' +
        '<div class="panel"><h2>Jak wejść do panelu</h2>' +
          '<p class="help" style="margin:0 0 10px">Panel nie jest podlinkowany na stronie. Dodaj ten adres do zakładek:</p>' +
          '<div class="mono" style="padding:12px;border-radius:12px;background:rgba(0,0,0,.3);word-break:break-all">' + esc(adminUrl) + '</div>' +
          '<p class="help" style="margin:12px 0 0">Ukryty skrót: na dowolnej stronie kliknij 5 razy szybko w napis „©” w stopce.</p></div>' +
        '<div class="panel"><h2>Repozytorium</h2><p class="help" style="margin:0">Zmiany zapisywane są w <b>' + esc(S.repo.owner + '/' + S.repo.repo) + '</b> (gałąź ' + esc(S.repo.branch) + ').</p></div>' +
        '<div class="panel"><h2>To urządzenie</h2><p class="help">„Zapomnij to urządzenie” usuwa zaszyfrowany token z tej przeglądarki. Przy następnym logowaniu trzeba będzie wkleić token ponownie.</p>' +
          '<div class="adm-actions"><button class="btn btn-ghost" type="button" id="sOut">' + icon('logout') + 'Wyloguj</button>' +
          '<button class="btn btn-danger" type="button" id="sForget">Zapomnij to urządzenie</button></div></div>' +
      '</div></div>');

    $('#pwForm').addEventListener('submit', async e => {
      e.preventDefault();
      const msg = $('#pwMsg');
      const p1 = $('#pN1').value, p2 = $('#pN2').value;
      if (p1.length < 6) { msg.innerHTML = '<div class="err">Nowe hasło musi mieć co najmniej 6 znaków.</div>'; return; }
      if (p1 !== p2) { msg.innerHTML = '<div class="err">Nowe hasła nie są takie same.</div>'; return; }
      try {
        const token = await decryptToken(getVault(), $('#pOld').value);
        localStorage.setItem(VAULT_KEY, JSON.stringify(await encryptToken(token, p1)));
        e.target.reset();
        msg.innerHTML = '<div class="ok-box">Hasło zostało zmienione.</div>';
      } catch (err) {
        msg.innerHTML = '<div class="err">Obecne hasło jest nieprawidłowe.</div>';
      }
    });
    $('#tkForm').addEventListener('submit', async e => {
      e.preventDefault();
      const msg = $('#tkMsg');
      const token = $('#tNew').value.trim();
      if (!token) { msg.innerHTML = '<div class="err">Wklej nowy token.</div>'; return; }
      try { await decryptToken(getVault(), $('#tPw').value); } catch (err) {
        msg.innerHTML = '<div class="err">Hasło do panelu jest nieprawidłowe.</div>';
        return;
      }
      const old = S.token;
      S.token = token;
      try {
        await gh(R());
      } catch (err) {
        S.token = old;
        msg.innerHTML = '<div class="err">' + esc(err instanceof AuthError ? 'GitHub odrzucił ten token.' : friendlyError(err)) + '</div>';
        return;
      }
      localStorage.setItem(VAULT_KEY, JSON.stringify(await encryptToken(token, $('#tPw').value)));
      sessionStorage.setItem(SESSION_KEY, token);
      setExpiry($('#tExp').value);
      showExpiry();
      e.target.reset();
      msg.innerHTML = '<div class="ok-box">Nowy token działa i został zapisany.</div>';
    });
    const showExpiry = () => {
      const v = localStorage.getItem(EXPIRY_KEY) || '';
      $('#expNever').checked = v === 'never';
      $('#expDate').value = v === 'never' ? '' : v;
      $('#expDate').disabled = v === 'never';
    };
    showExpiry();
    $('#expDate').addEventListener('change', e => { setExpiry(e.target.value); showExpiry(); toast('Zapisano datę ważności'); });
    $('#expNever').addEventListener('change', e => { setExpiry(e.target.checked ? 'never' : ''); showExpiry(); });
    $('#histDoc').addEventListener('change', loadHistory);
    $('#histList').addEventListener('click', e => { const b = e.target.closest('[data-restore]'); if (b) restoreVersion($('#histDoc').value, b.dataset.restore, b.dataset.when); });
    loadHistory();
    $('#sOut').addEventListener('click', logout);
    $('#sForget').addEventListener('click', async () => {
      if (!(await confirmDialog('Zapomnieć to urządzenie?', 'Zaszyfrowany token zostanie usunięty z tej przeglądarki. Sam token na GitHubie nadal będzie działał (możesz go tam usunąć).', 'Zapomnij', true))) return;
      localStorage.removeItem(VAULT_KEY);
      logout();
    });
  }

  /* ---------- Start ---------- */
  if (!window.crypto || !crypto.subtle) {
    loginShell('<h1>Panel niedostępny</h1><p>Panel działa tylko przez bezpieczne połączenie (https). Otwórz go pod adresem zaczynającym się od https://.</p>');
    return;
  }
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) { S.token = saved; startApp(); } else renderLogin();
})();
