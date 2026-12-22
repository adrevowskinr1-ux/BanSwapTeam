/* BanSwap Team – regulamin i polityka prywatności (teksty z data/legal.json) */
(function () {
  'use strict';
  const { esc } = BS;
  const key = document.body.dataset.legal;
  const root = document.getElementById('legal');

  function months(n) {
    n = Math.max(1, Math.round(Number(n)) || 12);
    const t = n % 100, u = n % 10;
    return n + (n === 1 ? ' miesiąc' : u >= 2 && u <= 4 && (t < 12 || t > 14) ? ' miesiące' : ' miesięcy');
  }

  // Prosty zapis: nowa linia = akapit, „- ” = punkt listy, [tekst](adres) = link, {pole} = dane strony
  function render(text, vars) {
    const line = s => esc(s)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|[\w-]+(?:\.html)?)\)/g, (m, t, u) =>
        '<a href="' + (/^http/.test(u) ? u : u.replace(/\.html$/, '')) + '"' + (/^http/.test(u) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>')
      .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    let out = '', list = [];
    const flush = () => { if (list.length) { out += '<ul>' + list.map(x => '<li>' + x + '</li>').join('') + '</ul>'; list = []; } };
    String(text || '').split(/\n+/).forEach(s => {
      s = s.trim();
      if (!s) return;
      if (/^[-•]\s+/.test(s)) { list.push(line(s.replace(/^[-•]\s+/, ''))); return; }
      flush();
      out += '<p>' + line(s) + '</p>';
    });
    flush();
    return out;
  }

  Promise.all([BS.ready, BS.load('legal')]).then(([site, L]) => {
    const doc = L[key], c = site.contact || {}, o = L.owner || {};
    const name = (site.brand && site.brand.name) || 'BanSwap Team';
    const mail = c.email ? '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>' : '';
    const owner = o.name
      ? '<b>' + esc(o.name) + '</b>' + (o.address ? ', ' + esc(o.address) : '') + (o.nip ? ', NIP: ' + esc(o.nip) : '')
      : '<b>' + esc(name) + '</b>' + (c.city ? ', ' + esc(c.city) : '');
    const vars = {
      nazwa: esc(name), wlasciciel: owner, okres: months(L.retentionMonths), email: mail || 'podany w kontakcie',
      kontakt: [mail && 'e-mail ' + mail, c.phone && 'telefon <a href="tel:' + esc(BS.digits(c.phone)) + '">' + esc(c.phone) + '</a>'].filter(Boolean).join(', ') ||
        'dane w sekcji <a href="./#kontakt">Kontakt</a>'
    };
    const d = new Date(L.updated + 'T12:00:00');
    document.title = doc.title + ' | ' + name;
    root.innerHTML = '<h1>' + esc(doc.title) + '</h1>' +
      (doc.intro ? '<div class="legal-intro">' + render(doc.intro, vars) + '</div>' : '') +
      (doc.sections || []).map((s, i) => '<section><h2>' + (i + 1) + '. ' + esc(s.h) + '</h2>' + render(s.p, vars) + '</section>').join('') +
      '<div class="legal-foot">' + (isNaN(d) ? '' : '<span>Obowiązuje od: ' + d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }) + '</span>') +
      '<button class="btn btn-sm btn-ghost" type="button" id="printBtn">Drukuj lub zapisz PDF</button></div>';
    document.getElementById('printBtn').addEventListener('click', () => window.print());
  }).catch(err => {
    console.error(err);
    BS.loadError(root, 'Nie udało się wczytać dokumentu');
  });
})();
