/* BanSwap Team – kalkulator wyceny (dane z data/calculator.json) */
(function () {
  'use strict';
  const { esc, icon } = BS;
  const $ = s => document.querySelector(s);

  let C, site, models = [], brands = [];
  // Ostatnia pozycja na liście modeli: telefon spoza cennika, wyceniany ręcznie
  const OTHER = '__inny';
  const OTHER_SIZES = ['32', '64', '128', '256', '512', '1024', '2048'];
  const state = { brand: '', model: '', storage: '', battery: 90, groups: {}, otherName: '', otherSize: '' };
  let lastPrice = 0, ref = '', formOpenedAt = 0, sending = false, lastSent = 0;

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
  const isOther = () => state.model === OTHER;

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
  function card(n, title, body, right, id) {
    return '<section class="calc-card"' + (id ? ' id="' + id + '"' : '') + '><div class="calc-card-head"><span class="n">' + n + '</span><h2>' + esc(title) + '</h2>' +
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
      '<div id="listedBox"><div class="field" style="margin-bottom:0"><span class="label">Pamięć</span><div class="pills" id="storagePills"></div></div>' +
        '<p class="calc-tip">Nie ma Twojego modelu? <button class="linkish" type="button" id="pickOther">Zgłoś inny telefon</button></p></div>' +
      '<div class="two-col hidden" id="otherBox">' +
        '<div class="field"><label for="otherName">Marka i model</label><input class="input" id="otherName" maxlength="80" autocomplete="off" placeholder="np. Samsung Galaxy S23"></div>' +
        '<div class="field"><label for="otherSize">Pamięć</label><select class="select" id="otherSize"><option value="">Nie wiem</option>' +
          OTHER_SIZES.map(s => '<option value="' + s + '">' + esc(BS.storageLabel(s)) + '</option>').join('') + '</select></div>' +
        '<p class="calc-tip span-2">Zaznacz stan telefonu i wyślij zgłoszenie. Odpowiemy z ceną.</p>' +
      '</div>');
  }

  function fillModels() {
    const list = models.filter(m => !state.brand || m.brand === state.brand);
    if (!isOther() && !list.find(m => m.id === state.model)) state.model = list[0] ? list[0].id : OTHER;
    $('#model').innerHTML = list.map(m => '<option value="' + esc(m.id) + '"' + (m.id === state.model ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') +
      '<option value="' + OTHER + '"' + (isOther() ? ' selected' : '') + '>Inny telefon (wpiszesz model)</option>';
    fillStorage();
  }

  function fillStorage() {
    // Telefon spoza listy: zamiast pamięci i baterii (na Androidzie jej nie widać) klient wpisuje model
    $('#listedBox').classList.toggle('hidden', isOther());
    $('#otherBox').classList.toggle('hidden', !isOther());
    const bat = $('#batteryCard');
    if (bat) bat.classList.toggle('hidden', isOther());
    document.querySelectorAll('#steps .calc-card:not(.hidden) .n').forEach((el, i) => { el.textContent = i + 1; });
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
      '<p class="calc-tip" style="margin-top:6px">Sprawdzisz to w: Ustawienia → Bateria → Kondycja baterii.</p>', '', 'batteryCard');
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
    $('#sDevice').textContent = isOther() ? (state.otherName ? deviceName() : 'Wpisz markę i model')
      : m ? m.name + (state.storage ? ' · ' + BS.storageLabel(state.storage) : '') : 'Wybierz model';
    const priceEl = $('#sPrice');
    if (r.na) {
      priceEl.classList.add('na');
      priceEl._anim = (priceEl._anim || 0) + 1;
      priceEl.textContent = (C.texts && C.texts.noPrice) || 'Wycena indywidualna';
      $('#mbPrice').textContent = 'Indywidualna';
      $('#sBreak').innerHTML = '';
      lastPrice = 0;
      announce(priceEl.textContent);
    } else {
      priceEl.classList.remove('na');
      if (lastPrice && lastPrice !== r.total && !matchMedia('(prefers-reduced-motion: reduce)').matches) animatePrice(priceEl, lastPrice, r.total);
      else { priceEl._anim = (priceEl._anim || 0) + 1; priceEl.textContent = BS.price(r.total, r.cur); }
      lastPrice = r.total;
      $('#mbPrice').textContent = BS.price(r.total, r.cur);
      announce('Szacowana wartość: ' + BS.price(r.total, r.cur));
      $('#sBreak').innerHTML =
        '<li><span>Cena bazowa</span><b>' + BS.price(r.base, r.cur) + '</b></li>' +
        r.lines.filter(l => l.value).map(l => '<li><span>' + esc(l.label) + '</span><b class="' + (l.value > 0 ? 'pos' : 'neg') + '">' + esc(signed(l.value, r.cur)) + '</b></li>').join('') +
        (r.minApplied ? '<li><span>Minimalna cena skupu</span><b>' + BS.price(r.total, r.cur) + '</b></li>' : '');
    }
    updateBattery();
    updateImpacts();
  }

  // Czytniki ekranu dostają tylko gotową cenę, a nie każdy krok animacji
  let liveTimer = 0;
  function announce(text) {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { const el = $('#sLive'); if (el && el.textContent !== text) el.textContent = text; }, 700);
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
    if (isOther()) return (state.otherName || 'Inny telefon') + (state.otherSize ? ' ' + BS.storageLabel(state.otherSize) : '');
    const m = currentModel();
    return (m ? m.name : '-') + (state.storage ? ' ' + BS.storageLabel(state.storage) : '');
  }
  function priceText() {
    const r = compute();
    return r.na ? 'wycena indywidualna' : BS.price(r.total, r.cur).replace(/\u00a0/g, ' ');
  }

  const hasBattery = () => C.battery && C.battery.enabled && !isOther();
  const today = () => new Date().toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });

  function summaryText(k) {
    const lines = ['Numer wyceny: ' + ref + ' z dnia ' + today(), 'Urządzenie: ' + deviceName()];
    if (hasBattery()) lines.push('Bateria: ' + state.battery + '%');
    selections().forEach(x => lines.push(x.title + ': ' + x.value.replace(/\n/g, '\n  ')));
    lines.push('Szacowana wartość: ' + priceText());
    if (k && (k.name || k.phone || k.email || k.msg)) {
      lines.push('', 'Kontakt:');
      if (k.name) lines.push('Imię: ' + k.name);
      if (k.phone) lines.push('Telefon: ' + k.phone);
      if (k.email) lines.push('E-mail: ' + k.email);
      if (k.msg) lines.push('Wiadomość: ' + k.msg);
    }
    return lines.join('\n');
  }
  // To samo w jednym krótkim SMS-ie
  function smsText(k) {
    const parts = [deviceName()];
    if (hasBattery()) parts.push('bateria ' + state.battery + '%');
    selections().forEach(x => { if (x.value !== 'nie' && x.value !== 'brak') parts.push(x.title.toLowerCase() + ': ' + x.value.replace(/\n/g, ', ')); });
    parts.push(priceText());
    return 'Dzień dobry, chcę sprzedać telefon. Wycena ' + ref + ' (' + today() + '): ' + parts.join('; ') + '.' +
      (k && k.name ? ' ' + k.name : '') + (k && k.email ? ', ' + k.email : '') + (k && k.msg ? '. ' + k.msg : '');
  }
  function formData() {
    const v = id => $(id).value.trim();
    return { name: v('#fName'), phone: v('#fPhone'), email: v('#fEmail'), msg: v('#fMsg') };
  }

  // Wiadomość na Discorda (webhook)
  function discordPayload(k) {
    // Znaki formatowania Discorda pokazujemy dosłownie, żeby nikt nie wkleił ukrytego linku
    const cut = (v, n) => {
      v = String(v == null ? '' : v).trim();
      return !v ? '—' : (v.length > n ? v.slice(0, n - 1) + '…' : v).replace(/([\\*_~`|>[\]])/g, '\\$1');
    };
    const device = deviceName(), price = priceText();
    const fields = [
      { name: 'Wycena', value: cut(price, 100), inline: true },
      { name: 'Numer wyceny', value: cut(ref, 50), inline: true }
    ];
    if (hasBattery()) fields.push({ name: 'Bateria', value: state.battery + '%', inline: true });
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

  /* ---------- Wysyłanie zgłoszenia ---------- */
  // Przy chwilowym błędzie albo ograniczeniu po stronie serwera próbujemy jeszcze dwa razy
  async function post(url, payload) {
    const body = JSON.stringify(payload), start = Date.now();
    for (let i = 0; i < 3; i++) {
      let wait = 1500 * (i + 1);
      try {
        const res = await BS.request(url, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body
        }, 12000);
        if (res.ok) return true;
        if (res.status === 429) {
          const d = await res.json().catch(() => ({}));
          wait = Math.min(8000, (Number(d.retry_after) || 2) * 1000 + 300);
        } else if (res.status < 500) return false; // np. usunięty webhook, ponawianie nic nie da
      } catch (e) { /* brak zasięgu albo przekroczony czas */ }
      // Klient nie czeka w nieskończoność, a po długiej ciszy zgłoszenie mogło już dojść, więc go nie powtarzamy
      if (i === 2 || Date.now() - start > 11000) break;
      await BS.sleep(wait);
    }
    return false;
  }

  async function deliver(k) {
    // Dane kontaktowe mogły się nie wczytać przy słabym zasięgu – ostatnia próba przed wysłaniem
    if (site.failed) { try { site = await BS.load('site'); renderAlt(); } catch (e) { return false; } }
    const c = site.contact || {};
    const hook = BS.discordHook(c.discordHook), endpoint = BS.safeUrl(c.formEndpoint);
    const jobs = [];
    if (!hook && !endpoint) return null; // zgłoszenie wysyła sam klient: SMS-em albo e-mailem
    if (hook) jobs.push(post(hook + '?wait=true', discordPayload(k)));
    if (endpoint) jobs.push(post(endpoint, { _subject: 'Wycena ' + ref, ref, name: k.name, phone: k.phone, email: k.email, message: summaryText(k) }));
    return (await Promise.all(jobs)).some(Boolean);
  }

  function setSending(on) {
    const btn = $('#sendBtn');
    sending = on;
    btn.disabled = on;
    btn.textContent = on ? 'Wysyłanie…' : 'Wyślij zgłoszenie';
  }

  function sentOk() {
    lastSent = Date.now();
    BS.store.set('bs_lead_ts', String(lastSent));
    $('#leadForm').classList.add('hidden');
    $('#altContact').classList.add('hidden');
    $('#formTitle').textContent = 'Zgłoszenie wysłane';
    showMsg('ok', 'Dziękujemy! Mamy Twoje zgłoszenie ' + ref + ' i odezwiemy się najszybciej, jak to możliwe.');
    const again = document.createElement('button');
    again.className = 'btn btn-ghost btn-block';
    again.type = 'button';
    again.style.marginTop = '12px';
    again.textContent = 'Wyceń kolejny telefon';
    again.addEventListener('click', () => location.reload());
    $('#formMsg').appendChild(again);
  }

  // Nigdy nie udajemy, że zgłoszenie poszło: klient dostaje gotową wiadomość do wysłania inną drogą
  function sendFailed(byHand) {
    const c = site.contact || {};
    const ways = [c.phone && 'SMS-em', c.email && 'e-mailem'].filter(Boolean).join(' albo ');
    const how = ways ? 'Wyślij je ' + ways + ', treść jest już gotowa.' : 'Spróbuj jeszcze raz za chwilę.';
    showMsg(byHand ? 'ok' : 'err', byHand ? 'Jeszcze jeden krok. ' + how.replace('Wyślij je', 'Wyślij zgłoszenie') : 'Nie udało się wysłać zgłoszenia. ' + how);
    renderAlt(true);
  }

  async function submitLead() {
    if (sending) return;
    const k = formData();
    if (isOther() && !state.otherName) { askOther(); return; }
    if (!k.name) return showMsg('err', 'Podaj swoje imię.', '#fName');
    if (!k.phone && !k.email) return showMsg('err', 'Podaj telefon lub e-mail, żebyśmy mogli się odezwać.', '#fPhone');
    if (k.phone && k.phone.replace(/\D/g, '').length < 9) return showMsg('err', 'Numer telefonu jest za krótki, powinien mieć 9 cyfr.', '#fPhone');
    if (k.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k.email)) return showMsg('err', 'Adres e-mail wygląda na niepoprawny.', '#fEmail');
    const last = Math.max(lastSent, Number(BS.store.get('bs_lead_ts')) || 0);
    if (Date.now() - last < 60000 && Date.now() >= last) return showMsg('err', 'Zgłoszenie zostało już wysłane. Jeśli chcesz wysłać kolejne, spróbuj za minutę.');
    showMsg();
    setSending(true);
    let ok = false;
    try {
      // Pole-pułapka jest niewidoczne, wypełniają je tylko boty; one też zwykle wysyłają formularz od razu
      if (!$('#fExtra').value) {
        await BS.sleep(Math.max(0, 2500 - (Date.now() - formOpenedAt)));
        ok = await deliver(k);
      }
    } catch (e) { console.error(e); }
    setSending(false);
    if (ok) sentOk(); else sendFailed(ok === null);
  }

  function askOther() {
    const f = $('#otherName');
    f.setAttribute('aria-invalid', 'true');
    BS.toast('Wpisz markę i model telefonu');
    f.focus({ preventScroll: true });
    f.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ---------- Zdarzenia ---------- */
  function bind() {
    const steps = $('#steps');
    $('#pickOther').addEventListener('click', () => {
      state.model = $('#model').value = OTHER;
      fillStorage();
      updateSummary();
      $('#otherName').focus();
    });
    steps.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'brand') { state.brand = t.value; fillModels(); }
      else if (t.id === 'model') { state.model = t.value; fillStorage(); }
      else if (t.id === 'otherSize') { state.otherSize = t.value; }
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
      if (t.id === 'otherName') { state.otherName = t.value.trim(); t.removeAttribute('aria-invalid'); updateSummary(); }
      if (t.dataset.note) state.groups[t.dataset.note].note = t.value.trim();
    });

    // Dolny pasek na telefonie znika przy podsumowaniu, żeby nie zasłaniał formularza
    const bar = $('#mobileBar');
    if (bar && 'IntersectionObserver' in window) {
      new IntersectionObserver(es => bar.classList.toggle('off', es[es.length - 1].isIntersecting), { rootMargin: '0px 0px -35% 0px' }).observe($('#summary'));
    }

    $('#sellBtn').addEventListener('click', () => {
      if (isOther() && !state.otherName) { askOther(); return; }
      ref = 'BS-' + Math.floor(100000 + Math.random() * 900000);
      $('#refNo').textContent = ref;
      formOpenedAt = Date.now();
      $('#formBox').classList.remove('hidden');
      $('#sellBtn').classList.add('hidden');
      renderAlt();
      $('#fName').focus();
    });

    $('#leadForm').addEventListener('submit', e => { e.preventDefault(); submitLead(); });
    window.addEventListener('beforeunload', e => { if (sending) { e.preventDefault(); e.returnValue = ''; } });
  }

  function showMsg(type, text, field) {
    document.querySelectorAll('#leadForm [aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
    $('#formMsg').innerHTML = type ? '<div class="form-msg ' + type + '">' + esc(text) + '</div>' : '';
    if (field) { $(field).setAttribute('aria-invalid', 'true'); $(field).focus(); }
  }

  function copy(text) {
    const fail = () => BS.toast('Nie udało się skopiować');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => BS.toast('Skopiowano wycenę'), fail);
    } else fail();
  }

  // Inne drogi kontaktu; treść wiadomości powstaje dopiero po kliknięciu, więc zawsze jest aktualna
  function renderAlt(failed) {
    const c = site.contact || {};
    const btn = (key, ic, label, strong, ext) => '<a class="btn btn-sm' + (strong ? '' : ' btn-ghost') + '" data-way="' + key + '" href="#"' +
      (ext ? ' target="_blank" rel="noopener"' : '') + '>' + icon(ic) + label + '</a>';
    const btns = [];
    if (c.phone) btns.push(btn('sms', 'chat', 'Wyślij SMS', failed));
    if (c.email) btns.push(btn('mail', 'mail', 'Wyślij e-mail', failed));
    if (c.whatsapp) btns.push(btn('wa', 'chat', 'WhatsApp', false, true));
    if (BS.safeUrl(c.messenger)) btns.push('<a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" href="' + esc(BS.safeUrl(c.messenger)) + '">' + icon('chat') + 'Messenger</a>');
    if (c.phone) btns.push('<a class="btn btn-sm btn-ghost" href="tel:' + esc(BS.digits(c.phone)) + '">' + icon('phone') + 'Zadzwoń</a>');
    btns.push('<button class="btn btn-sm btn-ghost" type="button" data-copy>Kopiuj wycenę</button>');
    const box = $('#altContact');
    box.innerHTML = btns.join('');
    box.onclick = e => {
      if (e.target.closest('[data-copy]')) { copy(summaryText(formData())); return; }
      const a = e.target.closest('[data-way]');
      if (!a) return;
      const k = formData();
      a.href = a.dataset.way === 'sms' ? BS.smsLink(c.phone, smsText(k))
        : a.dataset.way === 'wa' ? BS.waLink(c.whatsapp, 'Dzień dobry, chcę sprzedać telefon.\n\n' + summaryText(k))
        : 'mailto:' + c.email + '?subject=' + encodeURIComponent('Wycena ' + ref) + '&body=' + encodeURIComponent(('Dzień dobry, chcę sprzedać telefon.\n\n' + summaryText(k)).replace(/\n/g, '\r\n'));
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
    state.model = pre ? pre.id : want === 'inny' ? OTHER : '';
    state.battery = Math.min(100, Math.max(Number(C.battery && C.battery.min) || 50, Number(C.battery && C.battery.default) || 90));
    (C.groups || []).forEach(g => {
      if (g.type === 'single') {
        const d = (g.options || []).find(o => o.default) || (g.options || [])[0];
        state.groups[g.id] = { selected: d ? d.id : '', gate: true, note: '' };
      } else {
        state.groups[g.id] = { selected: new Set((g.options || []).filter(o => o.default).map(o => o.id)), gate: false, note: '' };
      }
    });

    renderSteps();
    bind();
    updateSummary();
  }).catch(err => {
    console.error(err);
    BS.loadError($('#steps'), 'Nie udało się wczytać kalkulatora');
    $('#summary').classList.add('hidden');
    $('#mobileBar').classList.add('hidden');
  });
})();
