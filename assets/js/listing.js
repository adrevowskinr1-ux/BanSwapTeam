/* BanSwap Team – szczegóły ogłoszenia */
(function () {
  'use strict';
  const { esc, icon } = BS;
  const id = new URLSearchParams(location.search).get('id');
  const root = document.getElementById('detail');

  function notFound() {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.appendChild(robots);
    root.innerHTML = '<div class="breadcrumbs"><a href="index.html">Start</a> / <a href="ogloszenia.html">Ogłoszenia</a></div>' +
      '<div class="empty" style="margin-bottom:60px"><div class="icon-box">' + icon('search') + '</div>' +
      '<h1>Nie znaleźliśmy tego ogłoszenia</h1><p>Mogło zostać usunięte albo link jest niepełny. Zobacz pozostałe telefony.</p>' +
      '<div class="hero-actions"><a class="btn" href="ogloszenia.html">Wszystkie ogłoszenia</a></div></div>';
  }

  function fmtDate(s) {
    if (!s) return '';
    const d = new Date(s);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function askLink(site, it) {
    const c = site.contact || {};
    const text = 'Dzień dobry, pytam o ogłoszenie: ' + it.title + ' (' + location.href + ')';
    if (c.whatsapp) return { href: BS.waLink(c.whatsapp, text), label: 'Zapytaj na WhatsApp', ext: true };
    if (BS.safeUrl(c.messenger)) return { href: BS.safeUrl(c.messenger), label: 'Zapytaj na Messengerze', ext: true };
    if (c.phone) return { href: 'tel:' + BS.digits(c.phone), label: 'Zadzwoń: ' + c.phone, icon: 'phone' };
    if (c.email) return { href: 'mailto:' + c.email + '?subject=' + encodeURIComponent('Pytanie o: ' + it.title) + '&body=' + encodeURIComponent(text), label: 'Zapytaj e-mailem', icon: 'mail' };
    return null;
  }

  function render(site, it, others) {
    const p = BS.platform(it.platform);
    const st = BS.STATUS[it.status] || BS.STATUS.active;
    const images = (it.images || []).map(BS.safeSrc).filter(Boolean);
    const url = BS.safeUrl(it.url);
    const ask = askLink(site, it);
    document.title = it.title + ' | ' + ((site.brand && site.brand.name) || 'BanSwap Team');

    const specs = [
      ['Model', it.model], ['Pamięć', it.storage], ['Kolor', it.color], ['Stan', it.condition],
      ['Kondycja baterii', it.battery ? it.battery + '%' : ''], ['Gwarancja', it.warranty],
      ['Lokalizacja', it.location], ['Kategoria', it.category], ['Dodano', fmtDate(it.createdAt)]
    ].filter(s => s[1]);

    let cta;
    if (it.status === 'sold') {
      cta = '<button class="btn btn-lg btn-block" disabled>Telefon sprzedany</button>' +
        '<a class="btn btn-lg btn-block btn-ghost" href="ogloszenia.html">Zobacz inne telefony</a>';
    } else {
      cta = (url ? '<a class="btn btn-lg btn-block ' + p.btn + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(p.cta) + icon('external') + '</a>' : '') +
        (ask ? '<a class="btn btn-lg btn-block btn-ghost" href="' + esc(ask.href) + '"' + (ask.ext ? ' target="_blank" rel="noopener"' : '') + '>' + icon(ask.icon || 'chat') + esc(ask.label) + '</a>' : '');
    }

    const features = (Array.isArray(it.features) ? it.features : String(it.features || '').split('\n')).map(s => String(s).trim()).filter(Boolean);

    root.innerHTML =
      '<div class="breadcrumbs"><a href="index.html">Start</a> / <a href="ogloszenia.html">Ogłoszenia</a> / <span>' + esc(it.title) + '</span></div>' +
      '<div class="detail">' +
        '<div>' +
          '<div class="gallery-main" id="gMain">' +
            (images.length ? '<img src="' + esc(images[0]) + '" alt="' + esc(it.title) + '">' : '<div class="listing-media" style="height:100%"><div class="noimg">' + icon('smartphone') + '</div></div>') +
            (images.length > 1
              ? '<button class="gallery-nav prev" type="button" data-g="prev" aria-label="Poprzednie zdjęcie">' + icon('chevronLeft') + '</button>' +
                '<button class="gallery-nav next" type="button" data-g="next" aria-label="Następne zdjęcie">' + icon('chevronRight') + '</button>' +
                '<span class="tag gallery-count" id="gCount">1 / ' + images.length + '</span>'
              : '') +
          '</div>' +
          (images.length > 1 ? '<div class="thumbs" id="gThumbs">' + images.map((src, i) =>
            '<button type="button" data-i="' + i + '"' + (i === 0 ? ' class="active"' : '') + ' aria-label="Zdjęcie ' + (i + 1) + '"><img src="' + esc(src) + '" alt="" loading="lazy"></button>').join('') + '</div>' : '') +
          (it.description ? '<div class="detail-section"><h2>Opis</h2><div class="description">' + esc(it.description) + '</div></div>' : '') +
          (features.length ? '<div class="detail-section"><h2>Najważniejsze informacje</h2><ul class="feature-list">' +
            features.map(f => '<li>' + icon('checkCircle') + '<span>' + esc(f) + '</span></li>').join('') + '</ul></div>' : '') +
        '</div>' +
        '<aside class="buy-box">' +
          '<div class="buy-tags">' +
            (it.status === 'sold' || it.status === 'reserved' ? '<span class="tag ' + st.tag + '">' + st.label + '</span>' : '<span class="tag" style="color:#6ee7b7">● Dostępny</span>') +
            (it.platform && it.platform !== 'other' ? '<span class="tag ' + p.tag + '">' + esc(p.label) + '</span>' : '') +
            (it.featured ? '<span class="tag tag-featured">Polecane</span>' : '') +
          '</div>' +
          '<h1>' + esc(it.title) + '</h1>' +
          '<div>' + (it.oldPrice && Number(it.oldPrice) > Number(it.price) ? '<span class="price-old">' + BS.price(it.oldPrice) + '</span>' : '') +
            '<div class="price">' + BS.price(it.price) + '</div></div>' +
          '<div style="height:20px"></div>' +
          (it.status === 'reserved' ? '<p class="muted" style="margin-bottom:12px;font-size:14px">Ten telefon jest zarezerwowany. Możesz zapytać o jego dostępność.</p>' : '') +
          '<div class="buy-actions">' + cta + '</div>' +
          (url && it.status !== 'sold' ? '<div class="safe-note">' + icon('shield') + '<span>Zakup dokończysz w serwisie ' + esc(p.label === 'Oferta' ? 'sprzedażowym' : p.label) +
            '. Płatność i dostawę obsługuje serwis, więc korzystasz z jego zabezpieczeń dla kupujących.</span></div>' : '') +
          (specs.length ? '<table class="spec-table" style="margin-bottom:0"><tbody>' + specs.map(s => '<tr><td>' + esc(s[0]) + '</td><td>' + esc(s[1]) + '</td></tr>').join('') + '</tbody></table>' : '') +
        '</aside>' +
      '</div>' +
      (others.length ? '<section class="section-tight"><div class="section-row"><div class="section-head left"><h2 style="font-size:28px">Zobacz też</h2></div>' +
        '<a class="btn btn-ghost" href="ogloszenia.html">Wszystkie ogłoszenia' + icon('arrowRight') + '</a></div>' +
        '<div class="listing-grid">' + others.map(BS.listingCard).join('') + '</div></section>' : '<div style="height:60px"></div>');

    BS.observe(root);
    if (images.length) gallery(images, it.title);
    seo(it, images);
  }

  // Dane dla Google (cena, dostępność, zdjęcia) i opis strony
  function seo(it, images) {
    const abs = u => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
    const desc = (it.description || it.title || '').replace(/\s+/g, ' ').slice(0, 155);
    const meta = document.querySelector('meta[name="description"]');
    if (meta && desc) meta.setAttribute('content', desc);
    const canon = document.createElement('link');
    canon.rel = 'canonical';
    canon.href = location.origin + location.pathname + '?id=' + encodeURIComponent(it.id);
    document.head.appendChild(canon);
    const ld = {
      '@context': 'https://schema.org', '@type': 'Product', name: it.title, description: desc || it.title,
      image: images.map(abs),
      offers: {
        '@type': 'Offer', price: Number(it.price) || 0, priceCurrency: 'PLN', url: location.href,
        availability: it.status === 'sold' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
        itemCondition: it.condition === 'Nowy' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition'
      }
    };
    if (/iphone|ipad|apple/i.test((it.model || '') + ' ' + it.title)) ld.brand = { '@type': 'Brand', name: 'Apple' };
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  }

  function gallery(images, title) {
    let i = 0;
    const main = document.getElementById('gMain');
    const img = main.querySelector('img');
    const thumbs = document.getElementById('gThumbs');
    const count = document.getElementById('gCount');
    const lb = document.getElementById('lightbox');
    const lbImg = lb.querySelector('img');
    lb.querySelector('[data-lb="close"]').innerHTML = icon('x');
    lb.querySelector('[data-lb="prev"]').innerHTML = icon('chevronLeft');
    lb.querySelector('[data-lb="next"]').innerHTML = icon('chevronRight');
    if (images.length < 2) lb.querySelectorAll('.prev,.next').forEach(b => b.classList.add('hidden'));

    function show(n) {
      i = (n + images.length) % images.length;
      img.src = images[i];
      lbImg.src = images[i];
      lbImg.alt = title + ' – zdjęcie ' + (i + 1);
      if (count) count.textContent = (i + 1) + ' / ' + images.length;
      if (thumbs) thumbs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('active', k === i));
    }
    main.addEventListener('click', e => {
      const nav = e.target.closest('[data-g]');
      if (nav) { e.stopPropagation(); show(i + (nav.dataset.g === 'next' ? 1 : -1)); return; }
      lb.classList.add('open');
      lbImg.src = images[i];
      document.body.style.overflow = 'hidden';
    });
    if (thumbs) thumbs.addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (b) show(Number(b.dataset.i));
    });
    function close() { lb.classList.remove('open'); document.body.style.overflow = ''; }
    lb.addEventListener('click', e => {
      const b = e.target.closest('[data-lb]');
      if (b) {
        if (b.dataset.lb === 'close') close();
        else show(i + (b.dataset.lb === 'next' ? 1 : -1));
      } else if (e.target === lb) close();
    });
    document.addEventListener('keydown', e => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') show(i + 1);
      if (e.key === 'ArrowLeft') show(i - 1);
    });
    // Przesuwanie palcem
    let x0 = null;
    [main, lb].forEach(el => {
      el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
      el.addEventListener('touchend', e => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40 && images.length > 1) show(i + (dx < 0 ? 1 : -1));
        x0 = null;
      });
    });
  }

  Promise.all([BS.ready, BS.load('listings').catch(() => ({ items: [] }))]).then(([site, data]) => {
    const items = BS.publicListings(data);
    const it = items.find(x => x.id === id);
    if (!it) return notFound();
    const others = items.filter(x => x.id !== id && x.status !== 'sold')
      .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 3);
    render(site, it, others);
  });
})();
