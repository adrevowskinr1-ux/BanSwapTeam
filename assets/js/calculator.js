/* BanSwap Team – kalkulator wyceny (dane z data/calculator.json) */
(function () {
  'use strict';
  const { esc, icon } = BS;
  const $ = s => document.querySelector(s);

  let C, site, models = [], brands = [];
  const state = { brand: '', model: '', storage: '', battery: 90, groups: {} };
  let lastPrice = 0, ref = '', formOpenedAt = 0;

  // Zmiana ceny: stała kwota albo procent ceny bazowej (opcjonalnie z limitami min/max w zł)
  function amount(base, v, unit, lim) {
    v = Number(v) || 0;
    if (unit !== 'pct' || !v) return unit === 'pct' ? 0 : v;
    let abs = Math.round(Math.abs(base * v / 100) / 10) * 10;
    const mn = Number(lim && lim.min) || 0, mx = Number(lim && lim.max) || 0;
    if (mn && abs < mn) abs = mn;
    if (mx && abs > mx) abs = mx;
    return v < 0 ? -abs : abs;
  }
  function signed(n, cur) {
    if (!n) return '0 ' + cur;
    return (n > 0 ? '+' : '−') + BS.num(Math.abs(n)) + ' ' + cur;
  }

  function currentModel() { return models.find(m => m.id === state.model); }

  /* ---------- Obliczenia ---------- */
  function compute() {
    const cur = (C.settings && C.settings.currency) || 'zł';
    const m = currentModel();
    const base = m ? Number((m.prices || {})[state.storage]) : 0;
    const res = { cur, base, lines: [], total: 0, na: !base };
    if (!base) return res;

    if (C.battery && C.battery.enabled) {
      const tiers = (C.battery.tiers || []).slice().sort((a, b) => a.below - b.below);
      const t = tiers.find(x => state.battery < Number(x.below));
      if (t) res.lines.push({ label: 'Bateria ' + state.battery + '%', value: amount(base, t.value, t.unit, t) });
    }
    (C.groups || []).forEach(g => {
      const gs = state.groups[g.id];
      if (!gs) return;
      if (g.gate && !gs.gate) return;
      (g.options || []).forEach(o => {
        const on = g.type === 'single' ? gs.selected === o.id : gs.selected.has(o.id);
        if (!on) return;
        const v = amount(base, o.value, o.unit, o);
        if (v || g.type === 'single') res.lines.push({ label: (g.type === 'single' ? g.title + ': ' : '') + o.label, value: v });
      });
    });
    let total = base + res.lines.reduce((s, l) => s + l.value, 0);
    const min = Number(C.settings && C.settings.minPrice) || 0;
    const round = Number(C.settings && C.settings.roundTo) || 1;
    total = Math.round(total / round) * round;
    if (total < min) { res.minApplied = true; total = min; }
    res.total = total;
    return res;
  }

  /* ---------- Renderowanie formularza ---------- */
  function card(n, title, body, right) {
    return '<section class="calc-card"><div class="calc-card-head"><span class="n">' + n + '</span><h2>' + esc(title) + '</h2>' +
      (right ? '<div class="right">' + right + '</div>' : '') + '</div>' + body + '</section>';
  }

  function deviceCard(n) {
    const brandPills = brands.length > 1
      ? '<div class="field"><span class="label">Marka</span><div class="pills" id="brandPills">' +
          brands.map(b => '<label class="pill"><input type="radio" name="brand" value="' + esc(b) + '"' + (b === state.brand ? ' checked' : '') + '><span>' + esc(b) + '</span></label>').join('') +
        '</div></div>'
      : '';
    return card(n, 'Wybierz urządzenie',
      brandPills +
      '<div class="field"><label for="model">Model</label><select class="select" id="model"></select></div>' +
      '<div class="field" style="margin-bottom:0"><span class="label">Pamięć</span><div class="pills" id="storagePills"></div></div>' +
      '<p class="muted" style="font-size:13.5px;margin-top:14px">Nie ma Twojego modelu? <a href="index.html#kontakt">Napisz do nas</a>, wycenimy go indywidualnie.</p>');
  }

  function fillModels() {
    const list = models.filter(m => !state.brand || m.brand === state.brand);
    if (!list.find(m => m.id === state.model)) state.model = list[0] ? list[0].id : '';
    $('#model').innerHTML = list.map(m => '<option value="' + esc(m.id) + '"' + (m.id === state.model ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('');
    fillStorage();
  }

  function fillStorage() {
    const m = currentModel();
    const sizes = m ? Object.keys(m.prices || {}).sort((a, b) => Number(a) - Number(b)) : [];
    if (!sizes.includes(state.storage)) state.storage = sizes[0] || '';
    $('#storagePills').innerHTML = sizes.map(s =>
      '<label class="pill"><input type="radio" name="storage" value="' + esc(s) + '"' + (s === state.storage ? ' checked' : '') + '><span>' + esc(BS.storageLabel(s)) + '</span></label>').join('');
  }

  function batteryCard(n) {
    const b = C.battery;
    return card(n, b.label || 'Kondycja baterii',
      '<div class="range-wrap"><input type="range" id="battery" min="' + (Number(b.min) || 50) + '" max="100" step="1" value="' + state.battery + '" aria-label="Kondycja baterii w procentach">' +
      '<div class="range-val" id="batteryVal">' + state.battery + '%</div></div>' +
      '<div class="range-hint" id="batteryHint"></div>' +
      '<p class="muted" style="font-size:13.5px;margin-top:6px">Sprawdzisz to w: Ustawienia → Bateria → Kondycja baterii.</p>');
  }

  function groupCard(n, g) {
    const gs = state.groups[g.id];
    let body;
    if (g.type === 'single') {
      body = '<div class="option-cards">' + (g.options || []).map(o =>
        '<label class="option-card"><input type="radio" name="g_' + esc(g.id) + '" value="' + esc(o.id) + '"' + (gs.selected === o.id ? ' checked' : '') + '>' +
        '<span class="oc"><b>' + esc(o.label) + '</b>' + (o.hint ? '<small>' + esc(o.hint) + '</small>' : '') +
        '<em class="impact" data-g="' + esc(g.id) + '" data-o="' + esc(o.id) + '"></em></span></label>').join('') + '</div>';
    } else {
      const checks = '<div class="check-grid">' + (g.options || []).map(o =>
        '<label class="check"><input type="checkbox" data-group="' + esc(g.id) + '" value="' + esc(o.id) + '"' + (gs.selected.has(o.id) ? ' checked' : '') + '>' +
        '<span>' + esc(o.label) + '<em class="impact" data-g="' + esc(g.id) + '" data-o="' + esc(o.id) + '"></em></span></label>').join('') + '</div>';
      const note = g.note && g.note.label
        ? '<div class="field" style="margin:14px 0 0"><label for="note_' + esc(g.id) + '">' + esc(g.note.label) + '</label>' +
          '<textarea class="textarea" rows="2" id="note_' + esc(g.id) + '" data-note="' + esc(g.id) + '" placeholder="' + esc(g.note.placeholder || '') + '"></textarea></div>'
        : '';
      if (g.gate) {
        body = '<div class="gate"><span class="gate-q">' + esc(g.gate) + '</span>' +
          '<div class="segmented" role="radiogroup">' +
            '<label><input type="radio" name="gate_' + esc(g.id) + '" value="no"' + (!gs.gate ? ' checked' : '') + '><span>Nie</span></label>' +
            '<label><input type="radio" name="gate_' + esc(g.id) + '" value="yes"' + (gs.gate ? ' checked' : '') + '><span>Tak</span></label>' +
          '</div></div>' +
          '<div class="gate-body' + (gs.gate ? '' : ' hidden') + '" id="gb_' + esc(g.id) + '">' + checks + note + '</div>';
      } else {
        body = checks + note;
      }
    }
    return card(n, g.title, body);
  }

  function renderSteps() {
    let n = 1;
    let html = deviceCard(n++);
    if (C.battery && C.battery.enabled) html += batteryCard(n++);
    (C.groups || []).forEach(g => { if ((g.options || []).length) html += groupCard(n++, g); });
    $('#steps').innerHTML = html;
    fillModels();
    updateBattery();
  }

  function updateBattery() {
    const r = $('#battery');
    if (!r) return;
    const min = Number(r.min), pct = ((state.battery - min) / (100 - min)) * 100;
    r.style.setProperty('--p', pct + '%');
    $('#batteryVal').textContent = state.battery + '%';
    const m = currentModel();
    const base = m ? Number((m.prices || {})[state.storage]) || 0 : 0;
    const tiers = (C.battery.tiers || []).slice().sort((a, b) => a.below - b.below);
    const t = tiers.find(x => state.battery < Number(x.below));
    const hint = $('#batteryHint');
    if (!t) { hint.innerHTML = '<span style="color:var(--green)">●</span> Bardzo dobra bateria, bez potrąceń'; return; }
    const v = base ? amount(base, t.value, t.unit, t) : null;
    hint.innerHTML = '<span style="color:var(--amber)">●</span> Poniżej ' + esc(t.below) + '%' + (v != null ? ': ' + esc(signed(v, (C.settings || {}).currency || 'zł')) : '');
  }

  /* ---------- Podsumowanie ---------- */
  function animatePrice(el, from, to) {
    const start = performance.now(), dur = 450;
    const cur = (C.settings || {}).currency;
    const id = (el._anim || 0) + 1;
    el._anim = id;
    const step = t => {
      if (el._anim !== id) return;
      const k = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = BS.price(from + (to - from) * e, cur);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // Gdy karta jest w tle, animacja może stanąć – ostateczna cena i tak musi się pokazać
    setTimeout(() => { if (el._anim === id) el.textContent = BS.price(to, cur); }, dur + 60);
  }

  // Przy każdej opcji pokaż, ile zmienia cenę wybranego telefonu
  function updateImpacts() {
    const m = currentModel();
    const base = m ? Number((m.prices || {})[state.storage]) || 0 : 0;
    const cur = (C.settings || {}).currency || 'zł';
    document.querySelectorAll('.impact').forEach(el => {
      const g = (C.groups || []).find(x => x.id === el.dataset.g);
      const o = g && (g.options || []).find(x => x.id === el.dataset.o);
      const v = o && base ? amount(base, o.value, o.unit, o) : 0;
      el.textContent = v ? signed(v, cur) : '';
      el.className = 'impact' + (v > 0 ? ' pos' : v < 0 ? ' neg' : '');
    });
  }

  function updateSummary() {
    const m = currentModel();
    const r = compute();
    $('#sDevice').textContent = m ? m.name + (state.storage ? ' · ' + BS.storageLabel(state.storage) : '') : 'Wybierz model';
    const priceEl = $('#sPrice');
    if (r.na) {
      priceEl.classList.add('na');
      priceEl._anim = (priceEl._anim || 0) + 1;
      priceEl.textContent = (C.texts && C.texts.noPrice) || 'Wycena indywidualna';
      $('#mbPrice').textContent = 'Indywidualna';
      $('#sBreak').innerHTML = '';
      lastPrice = 0;
    } else {
      priceEl.classList.remove('na');
      if (lastPrice && lastPrice !== r.total && !matchMedia('(prefers-reduced-motion: reduce)').matches) animatePrice(priceEl, lastPrice, r.total);
      else { priceEl._anim = (priceEl._anim || 0) + 1; priceEl.textContent = BS.price(r.total, r.cur); }
      lastPrice = r.total;
      $('#mbPrice').textContent = BS.price(r.total, r.cur);
      $('#sBreak').innerHTML =
        '<li><span>Cena bazowa</span><b>' + BS.price(r.base, r.cur) + '</b></li>' +
        r.lines.filter(l => l.value).map(l => '<li><span>' + esc(l.label) + '</span><b class="' + (l.value > 0 ? 'pos' : 'neg') + '">' + esc(signed(l.value, r.cur)) + '</b></li>').join('') +
        (r.minApplied ? '<li><span>Minimalna cena skupu</span><b>' + BS.price(r.total, r.cur) + '</b></li>' : '');
    }
    updateBattery();
    updateImpacts();
  }

  // Co klient zaznaczył: [{ title, value, single }]
  function selections() {
    const out = [];
    (C.groups || []).forEach(g => {
      const gs = state.groups[g.id];
      if (!gs) return;
      let picked;
      if (g.type === 'single') {
        const o = (g.options || []).find(x => x.id === gs.selected);
        picked = o ? o.label : '-';
      } else if (g.gate && !gs.gate) {
        picked = 'nie';
      } else {
        picked = (g.options || []).filter(o => gs.selected.has(o.id)).map(o => o.label).join(', ') || 'brak';
      }
      if (gs.note && (!g.gate || gs.gate)) picked += '\n' + (g.note && g.note.label ? g.note.label : 'Uwagi') + ': ' + gs.note;
      out.push({ title: g.title, value: picked, single: g.type === 'single' });
    });
    return out;
  }
  function deviceName() {
    const m = currentModel();
    return (m ? m.name : '-') + (state.storage ? ' ' + BS.storageLabel(state.storage) : '');
  }
  function priceText() {
    const r = compute();
    return r.na ? 'wycena indywidualna' : BS.price(r.total, r.cur).replace(/\u00a0/g, ' ');
  }

  function summaryText() {
    const lines = ['Numer wyceny: ' + ref, 'Urządzenie: ' + deviceName()];
    if (C.battery && C.battery.enabled) lines.push('Bateria: ' + state.battery + '%');
    selections().forEach(x => lines.push(x.title + ': ' + x.value.replace(/\n/g, '\n  ')));
    lines.push('Szacowana wartość: ' + priceText());
    return lines.join('\n');
  }

  // Wiadomość na Discorda (webhook)
  function discordPayload(k) {
    const cut = (v, n) => {
      v = String(v == null ? '' : v).trim();
      return !v ? '—' : v.length > n ? v.slice(0, n - 1) + '…' : v;
    };
    const device = deviceName(), price = priceText();
    const fields = [
      { name: 'Wycena', value: cut(price, 100), inline: true },
      { name: 'Numer wyceny', value: cut(ref, 50), inline: true }
    ];
    if (C.battery && C.battery.enabled) fields.push({ name: 'Bateria', value: state.battery + '%', inline: true });
    selections().forEach(x => fields.push({ name: cut(x.title, 200), value: cut(x.value, 900), inline: x.single }));
    fields.push(
      { name: 'Imię', value: cut(k.name, 200), inline: true },
      { name: 'Telefon', value: cut(k.phone, 100), inline: true },
      { name: 'E-mail', value: cut(k.email, 200), inline: true }
    );
    if (k.msg) fields.push({ name: 'Wiadomość', value: cut(k.msg, 1000) });
    return {
      username: 'BanSwap – wyceny',
      content: cut('Nowe zgłoszenie z wyceny: ' + device + ' – ' + price, 300),
      allowed_mentions: { parse: [] },
      embeds: [{
        title: cut(device + ' – ' + price, 250),
        color: 0x3b82f6,
        fields: fields.slice(0, 25),
        timestamp: new Date().toISOString(),
        footer: { text: 'Kalkulator wyceny · ' + location.hostname }
      }]
    };
  }

  /* ---------- Zdarzenia ---------- */
  function bind() {
    const steps = $('#steps');
    steps.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'brand') { state.brand = t.value; fillModels(); }
      else if (t.id === 'model') { state.model = t.value; fillStorage(); }
      else if (t.name === 'storage') { state.storage = t.value; }
      else if (t.name && t.name.startsWith('gate_')) {
        const id = t.name.slice(5);
        state.groups[id].gate = t.value === 'yes';
        document.getElementById('gb_' + id).classList.toggle('hidden', !state.groups[id].gate);
      } else if (t.name && t.name.startsWith('g_')) {
        state.groups[t.name.slice(2)].selected = t.value;
      } else if (t.dataset.group) {
        const set = state.groups[t.dataset.group].selected;
        if (t.checked) set.add(t.value); else set.delete(t.value);
      }
      updateSummary();
    });
    steps.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'battery') { state.battery = Number(t.value); updateSummary(); }
      if (t.dataset.note) state.groups[t.dataset.note].note = t.value.trim();
    });

    $('#sellBtn').addEventListener('click', () => {
      ref = 'BS-' + Math.floor(100000 + Math.random() * 900000);
      $('#refNo').textContent = ref;
      formOpenedAt = Date.now();
      $('#formBox').classList.remove('hidden');
      $('#sellBtn').classList.add('hidden');
      renderAlt();
      $('#fName').focus();
    });

    $('#leadForm').addEventListener('submit', async e => {
      e.preventDefault();
      const name = $('#fName').value.trim();
      const phone = $('#fPhone').value.trim();
      const email = $('#fEmail').value.trim();
      const msg = $('#fMsg').value.trim();
      if (!name) return showMsg('err', 'Podaj swoje imię.');
      if (!phone && !email) return showMsg('err', 'Podaj telefon lub e-mail, żebyśmy mogli się odezwać.');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showMsg('err', 'Adres e-mail wygląda na niepoprawny.');

      const text = summaryText() + '\n\nKontakt:\nImię: ' + name + (phone ? '\nTelefon: ' + phone : '') + (email ? '\nE-mail: ' + email : '') + (msg ? '\nWiadomość: ' + msg : '');
      const c = (site && site.contact) || {};
      const endpoint = BS.safeUrl(c.formEndpoint);
      const hook = BS.discordHook(c.discordHook);
      const btn = $('#sendBtn');
      const done = () => {
        localStorage.setItem('bs_lead_ts', String(Date.now()));
        $('#leadForm').classList.add('hidden');
        showMsg('ok', 'Dziękujemy! Zgłoszenie ' + ref + ' zostało wysłane. Odezwiemy się najszybciej, jak to możliwe.');
      };

      // Ochrona przed botami: człowiek nie wypełni formularza w mniej niż 3 sekundy
      if (Date.now() - formOpenedAt < 3000) { done(); return; }
      const last = Number(localStorage.getItem('bs_lead_ts')) || 0;
      if (Date.now() - last < 60000) return showMsg('err', 'Zgłoszenie zostało już wysłane. Jeśli chcesz wysłać kolejne, spróbuj za minutę.');

      if (hook || endpoint) {
        btn.disabled = true;
        btn.textContent = 'Wysyłanie…';
        let ok = false;
        if (hook) {
          try {
            const res = await fetch(hook + '?wait=true', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(discordPayload({ name, phone, email, msg }))
            });
            ok = res.ok;
          } catch (err) { /* spróbuj innej drogi */ }
        }
        if (endpoint) {
          try {
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
              body: JSON.stringify({ _subject: 'Wycena ' + ref, ref, name, phone, email, message: text })
            });
            ok = ok || res.ok;
          } catch (err) { /* obsłużone niżej */ }
        }
        btn.disabled = false;
        btn.textContent = 'Wyślij zgłoszenie';
        if (ok) { done(); return; }
        showMsg('err', 'Nie udało się wysłać zgłoszenia. Skorzystaj z kontaktu poniżej i podaj numer wyceny ' + ref + '.');
        return;
      }
      if (c.email) {
        location.href = 'mailto:' + c.email + '?subject=' + encodeURIComponent('Wycena ' + ref) + '&body=' + encodeURIComponent(text);
        showMsg('ok', 'Otworzyliśmy Twój program pocztowy z gotową wiadomością. Wystarczy ją wysłać.');
        return;
      }
      copy(text);
      showMsg('ok', 'Skopiowaliśmy podsumowanie wyceny. Wyślij je nam jedną z metod poniżej.');
    });
  }

  function showMsg(type, text) {
    $('#formMsg').innerHTML = '<div class="form-msg ' + type + '">' + esc(text) + '</div>';
    return false;
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => BS.toast('Skopiowano wycenę'), () => {});
    }
  }

  function renderAlt() {
    const c = (site && site.contact) || {};
    const btns = [];
    if (c.whatsapp) btns.push('<a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" data-wa href="#">' + icon('chat') + 'WhatsApp</a>');
    if (BS.safeUrl(c.messenger)) btns.push('<a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" href="' + esc(BS.safeUrl(c.messenger)) + '">' + icon('chat') + 'Messenger</a>');
    if (c.phone) btns.push('<a class="btn btn-sm btn-ghost" href="tel:' + esc(BS.digits(c.phone)) + '">' + icon('phone') + 'Zadzwoń</a>');
    btns.push('<button class="btn btn-sm btn-ghost" type="button" data-copy>Kopiuj wycenę</button>');
    const box = $('#altContact');
    box.innerHTML = btns.join('');
    box.onclick = e => {
      if (e.target.closest('[data-copy]')) copy(summaryText());
      const wa = e.target.closest('[data-wa]');
      if (wa) wa.href = BS.waLink(c.whatsapp, 'Dzień dobry, chcę sprzedać telefon.\n\n' + summaryText());
    };
  }

  /* ---------- Start ---------- */
  Promise.all([BS.ready, BS.load('calculator')]).then(([s, calc]) => {
    site = s;
    C = calc;
    const t = C.texts || {};
    if (t.badge) $('#cBadge').textContent = t.badge;
    if (t.title) $('#cTitle').textContent = t.title;
    $('#cSub').textContent = t.subtitle || '';
    $('#sNote').textContent = t.disclaimer || '';

    models = (C.models || []).filter(m => m.active !== false && Object.keys(m.prices || {}).length);
    brands = Array.from(new Set(models.map(m => m.brand || 'Inne')));
    models.forEach(m => { if (!m.brand) m.brand = 'Inne'; });

    const want = new URLSearchParams(location.search).get('model');
    const pre = models.find(m => m.id === want);
    state.brand = pre ? pre.brand : brands[0] || '';
    state.model = pre ? pre.id : '';
    state.battery = Math.min(100, Math.max(Number(C.battery && C.battery.min) || 50, Number(C.battery && C.battery.default) || 90));
    (C.groups || []).forEach(g => {
      if (g.type === 'single') {
        const d = (g.options || []).find(o => o.default) || (g.options || [])[0];
        state.groups[g.id] = { selected: d ? d.id : '', gate: true, note: '' };
      } else {
        state.groups[g.id] = { selected: new Set((g.options || []).filter(o => o.default).map(o => o.id)), gate: false, note: '' };
      }
    });

    if (!models.length) {
      $('#steps').innerHTML = '<div class="empty"><h3>Kalkulator jest chwilowo niedostępny</h3><p>Napisz do nas, a wycenimy telefon indywidualnie.</p></div>';
      return;
    }
    renderSteps();
    bind();
    updateSummary();
  }).catch(err => {
    console.error(err);
    $('#steps').innerHTML = '<div class="empty"><h3>Nie udało się wczytać kalkulatora</h3><p>Odśwież stronę albo spróbuj za chwilę.</p></div>';
  });
})();
