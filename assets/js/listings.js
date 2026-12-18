/* BanSwap Team – lista ogłoszeń */
(function () {
  'use strict';
  const { esc, icon } = BS;
  const $ = s => document.querySelector(s);

  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });

  const state = { q: '', cat: 'all', sort: 'new', showSold: false };
  let all = [];

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
  }

  function render() {
    const q = norm(state.q).split(/\s+/).filter(Boolean);
    let items = all.filter(i => state.showSold || i.status !== 'sold');
    if (state.cat !== 'all') items = items.filter(i => (i.category || 'Inne') === state.cat);
    if (q.length) {
      items = items.filter(i => {
        const hay = norm([i.title, i.model, i.storage, i.color, i.condition, i.category, i.description].join(' '));
        return q.every(w => hay.includes(w));
      });
    }
    const rank = i => (i.status === 'sold' ? 2 : i.status === 'reserved' ? 1 : 0);
    items.sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r) return r;
      if (state.sort === 'cheap') return (a.price || 0) - (b.price || 0);
      if (state.sort === 'expensive') return (b.price || 0) - (a.price || 0);
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    const grid = $('#grid');
    const count = $('#count');
    if (!all.length) {
      count.textContent = '';
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="icon-box">' + icon('smartphone') + '</div>' +
        '<h3>Nowe telefony już wkrótce</h3><p>Właśnie sprawdzamy kolejne urządzenia. Zajrzyj tu niedługo albo wyceń swój telefon.</p>' +
        '<div class="hero-actions"><a class="btn" href="wycena.html">' + icon('calculator') + 'Wyceń swój telefon</a></div></div>';
      return;
    }
    count.textContent = items.length === 1 ? '1 ogłoszenie' : items.length + ' ' + plural(items.length);
    if (!items.length && !state.showSold && !state.q && state.cat === 'all' && all.every(i => i.status === 'sold')) {
      count.textContent = '';
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="icon-box">' + icon('checkCircle') + '</div>' +
        '<h3>Wszystko sprzedane!</h3><p>Nowe telefony pojawią się wkrótce. Możesz zobaczyć, co ostatnio sprzedaliśmy.</p>' +
        '<div class="hero-actions"><button class="btn btn-ghost" type="button" id="seeSold">Pokaż sprzedane</button>' +
        '<a class="btn" href="wycena.html">' + icon('calculator') + 'Wyceń swój telefon</a></div></div>';
      const b = document.getElementById('seeSold');
      if (b) b.addEventListener('click', () => { $('#showSold').checked = true; state.showSold = true; render(); });
      return;
    }
    if (!items.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="icon-box">' + icon('search') + '</div>' +
        '<h3>Brak wyników</h3><p>Zmień filtry lub wyszukiwaną frazę.</p></div>';
      return;
    }
    grid.innerHTML = items.map(BS.listingCard).join('');
    BS.observe(grid);
  }

  function plural(n) {
    const d = n % 10, t = n % 100;
    if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return 'ogłoszenia';
    return 'ogłoszeń';
  }

  function renderCats() {
    const cats = Array.from(new Set(all.map(i => i.category || 'Inne')));
    const box = $('#cats');
    if (cats.length < 2) { box.innerHTML = ''; return; }
    box.innerHTML = ['all'].concat(cats).map(c =>
      '<button type="button" class="chip' + (state.cat === c ? ' active' : '') + '" data-cat="' + esc(c) + '">' + (c === 'all' ? 'Wszystkie' : esc(c)) + '</button>').join('');
  }

  $('#cats').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.cat = b.dataset.cat;
    renderCats();
    render();
  });
  $('#q').addEventListener('input', e => { state.q = e.target.value; render(); });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });
  $('#showSold').addEventListener('change', e => { state.showSold = e.target.checked; render(); });

  Promise.all([BS.ready, BS.load('listings').catch(() => ({ items: [] }))]).then(([site, data]) => {
    const ls = site.listingsSection || {};
    if (ls.title) $('#listTitle').textContent = ls.title;
    if (ls.subtitle) $('#listSubtitle').textContent = ls.subtitle;
    all = BS.publicListings(data);
    if (ls.showSold === false) {
      all = all.filter(i => i.status !== 'sold');
      $('#soldToggle').classList.add('hidden');
    }
    if (!all.some(i => i.status === 'sold')) $('#soldToggle').classList.add('hidden');
    if (!all.length) $('#filters').classList.add('hidden');

    const m = site.marketplaces || {};
    const prof = [['olx', 'Wszystkie oferty na OLX', m.olx], ['allegro-lokalnie', 'Oferty na Allegro Lokalnie', m.allegroLokalnie], ['allegro', 'Oferty na Allegro', m.allegro]]
      .filter(x => BS.safeUrl(x[2]));
    $('#profiles').innerHTML = prof.map(x =>
      '<a class="btn btn-ghost" href="' + esc(BS.safeUrl(x[2])) + '" target="_blank" rel="noopener">' + esc(x[1]) + icon('external') + '</a>').join('');

    renderCats();
    render();
  });
})();
