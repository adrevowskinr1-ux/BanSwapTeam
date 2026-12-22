/* BanSwap Team – strona główna */
(function () {
  'use strict';
  const { esc, icon } = BS;

  function head(eyebrow, title, subtitle, cls) {
    return '<div class="section-head reveal ' + (cls || '') + '">' +
      (eyebrow ? '<span class="eyebrow">' + esc(eyebrow) + '</span>' : '') +
      '<h2>' + esc(title) + '</h2>' +
      (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>';
  }

  function hero(h) {
    const img = BS.safeSrc(h.image) || 'assets/img/iphone-hero.webp';
    const cards = (h.cards || []).slice(0, 2);
    return '<section class="hero"><div class="container">' +
      '<div class="hero-copy">' +
        (h.badge ? '<span class="eyebrow reveal"><span class="dot"></span>' + esc(h.badge) + '</span>' : '') +
        '<h1 class="reveal d1">' + esc(h.titleTop) + ' <span class="accent">' + esc(h.titleAccent) + '</span>' +
          (h.titleBottom ? '<br>' + esc(h.titleBottom) : '') + '</h1>' +
        '<p class="hero-text reveal d2">' + esc(h.text) + '</p>' +
        '<div class="hero-actions reveal d3">' +
          '<a class="btn btn-lg" href="wycena.html">' + icon('calculator') + esc(h.primaryCta || 'Wyceń telefon') + '</a>' +
          '<a class="btn btn-lg btn-ghost" href="ogloszenia.html">' + esc(h.secondaryCta || 'Ogłoszenia') + icon('arrowRight') + '</a>' +
        '</div>' +
        ((h.chips || []).length ? '<div class="hero-chips reveal d3">' + h.chips.map(c => '<span>' + icon('checkCircle') + esc(c) + '</span>').join('') + '</div>' : '') +
      '</div>' +
      '<div class="hero-visual reveal d2"><div class="ring"></div><div class="ring r2"></div>' +
        '<img src="' + esc(img) + '" alt="" fetchpriority="high">' +
        cards.map((c, i) => '<div class="float-card fc' + (i + 1) + '"><span class="ico">' + icon(c.icon || 'check') + '</span><div><b>' + esc(c.title) + '</b><small>' + esc(c.text) + '</small></div></div>').join('') +
      '</div>' +
    '</div></section>';
  }

  function stats(list) {
    if (!list || !list.length) return '';
    return '<section class="section-tight" style="padding-top:0"><div class="container"><div class="stats">' +
      list.map((s, i) => '<div class="stat reveal d' + (i % 4) + '"><b' + (String(s.value).length > 7 ? ' class="long"' : '') + '>' + esc(s.value) + '</b><span>' + esc(s.label) + '</span></div>').join('') +
      '</div></div></section>';
  }

  function cardsSection(id, eyebrow, block) {
    if (!block || !(block.items || []).length) return '';
    return '<section class="section" id="' + id + '"><div class="container">' +
      head(eyebrow, block.title, block.subtitle) +
      '<div class="grid grid-4">' +
        block.items.map((c, i) => '<div class="card reveal d' + (i % 4) + '"><div class="icon-box">' + icon(c.icon || 'check') + '</div><h3>' + esc(c.title) + '</h3><p>' + esc(c.text) + '</p></div>').join('') +
      '</div></div></section>';
  }

  function steps(block) {
    if (!block || !(block.items || []).length) return '';
    return '<section class="section" id="jak-to-dziala"><div class="container">' +
      head('Jak to działa', block.title, block.subtitle) +
      '<div class="steps">' +
        block.items.map((s, i) => '<div class="step reveal d' + (i % 4) + '"><div class="step-num">' + (i + 1) + '</div><h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p></div>').join('') +
      '</div>' +
      '<div class="hero-actions reveal" style="justify-content:center;margin-top:34px"><a class="btn btn-lg" href="wycena.html">' + icon('calculator') + 'Rozpocznij wycenę</a></div>' +
    '</div></section>';
  }

  function faq(block) {
    if (!block || !(block.items || []).length) return '';
    return '<section class="section" id="faq"><div class="container">' +
      head('FAQ', block.title) +
      '<div class="faq">' +
        block.items.map(q => '<details class="reveal"><summary>' + esc(q.q) + '</summary><div class="answer">' + esc(q.a) + '</div></details>').join('') +
      '</div></div></section>';
  }

  function cta(c) {
    if (!c || !c.title) return '';
    return '<section class="section-tight"><div class="container"><div class="cta-band reveal">' +
      '<h2>' + esc(c.title) + '</h2>' + (c.text ? '<p>' + esc(c.text) + '</p>' : '') +
      '<div class="hero-actions"><a class="btn btn-lg" href="wycena.html">' + icon('calculator') + esc(c.button || 'Wyceń telefon') + '</a>' +
      '<a class="btn btn-lg btn-ghost" href="ogloszenia.html">Telefony na sprzedaż</a></div>' +
    '</div></div></section>';
  }

  function contact(site) {
    const items = BS.contactLinks(site.contact);
    const social = (site.social || []).filter(s => BS.safeUrl(s.url));
    const ext = ' target="_blank" rel="noopener"';
    let body;
    if (items.length) {
      body = '<div class="contact-grid">' + items.map(c => {
        const inner = '<span class="icon-box">' + icon(c.icon) + '</span><span><small>' + esc(c.label) + '</small><b>' + esc(c.value) + '</b></span>';
        return c.href
          ? '<a class="contact-item reveal" href="' + esc(c.href) + '"' + (c.href.startsWith('http') ? ext : '') + '>' + inner + '</a>'
          : '<div class="contact-item reveal">' + inner + '</div>';
      }).join('') + '</div>';
    } else {
      body = '<div class="empty reveal"><div class="icon-box">' + icon('chat') + '</div><h3>Napisz do nas przez kalkulator</h3>' +
        '<p>Wyceń telefon i wyślij zgłoszenie, a odezwiemy się z ofertą.</p>' +
        '<div class="hero-actions"><a class="btn" href="wycena.html">Przejdź do wyceny</a></div></div>';
    }
    if (social.length) {
      body += '<div class="chips reveal" style="justify-content:center;margin-top:22px">' +
        social.map(s => '<a class="chip" href="' + esc(BS.safeUrl(s.url)) + '"' + ext + '>' + esc(s.name) + '</a>').join('') + '</div>';
    }
    return '<section class="section" id="kontakt"><div class="container">' +
      head('Kontakt', 'Porozmawiajmy o Twoim telefonie', 'Masz pytanie albo nietypowe urządzenie? Odezwij się.') + body +
      '</div></section>';
  }

  // Dane firmy dla wyszukiwarek
  function orgData(site) {
    const c = site.contact || {}, m = site.marketplaces || {};
    const abs = u => new URL(u, location.href).href;
    const ld = {
      '@context': 'https://schema.org', '@type': 'Organization',
      name: (site.brand && site.brand.name) || 'BanSwap Team', url: abs('./'), logo: abs('assets/img/icon-512.png'),
      description: (site.seo && site.seo.description) || undefined, email: c.email || undefined,
      telephone: c.phone ? BS.digits(c.phone).replace(/^(\d{9})$/, '+48$1') : undefined, areaServed: 'PL',
      address: c.city ? { '@type': 'PostalAddress', addressLocality: c.city, addressCountry: 'PL' } : undefined,
      sameAs: (site.social || []).map(s => s.url).concat([m.olx, m.allegroLokalnie, m.allegro]).filter(u => BS.safeUrl(u))
    };
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  }

  function sortListings(items) {
    return items.slice().sort((a, b) =>
      (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  BS.ready.then(async site => {
    const seo = site.seo || {};
    if (seo.title) document.title = seo.title;
    if (seo.description) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', seo.description);
    }
    const main = document.getElementById('main');
    if (site.failed) {
      main.innerHTML = '<div class="container section" id="homeErr"></div>';
      BS.loadError(document.getElementById('homeErr'), 'Nie udało się wczytać strony');
      return;
    }
    main.innerHTML =
      hero(site.hero || {}) +
      stats(site.stats) +
      '<div id="latest"></div>' +
      cardsSection('skup', 'Skup', site.buy) +
      steps(site.steps) +
      cardsSection('dlaczego-my', 'Dlaczego my', site.features) +
      faq(site.faq) +
      cta(site.cta) +
      contact(site);
    BS.observe(main);
    orgData(site);

    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) setTimeout(() => target.scrollIntoView(), 50);

    try {
      const data = await BS.load('listings');
      const items = sortListings(BS.publicListings(data).filter(i => i.status === 'active' || i.status === 'reserved')).slice(0, 4);
      if (!items.length) return;
      const ls = site.listingsSection || {};
      const box = document.getElementById('latest');
      box.outerHTML = '<section class="section" id="oferty"><div class="container">' +
        '<div class="section-row">' + head('Na sprzedaż', ls.title || 'Telefony na sprzedaż', ls.subtitle, 'left') +
        '<a class="btn btn-ghost reveal" href="ogloszenia.html">Zobacz wszystkie' + icon('arrowRight') + '</a></div>' +
        '<div class="listing-grid">' + items.map(BS.listingCard).join('') + '</div>' +
      '</div></section>';
      BS.observe();
    } catch (e) { console.warn(e); }
  });
})();
