#!/usr/bin/env python3
"""Skan rynku używanych iPhone'ów na OLX i Allegro Lokalnie: mediany cen do kalkulatora.

Uruchamiane przez GitHub Actions (workflow "Skan rynku OLX") raz dziennie albo przyciskiem w panelu:

    python3 market_scan.py [--models "iPhone 13,iPhone 15 Pro"] [--dry-run] [--max-minutes 25]

Dla każdego aktywnego modelu z data/calculator.json pobiera strony wyników OLX (używane, najnowsze),
odrzuca oferty firm, telefony uszkodzone, zablokowane i części (te same reguły co wtyczka
OLX iPhone Market Analyzer 1.2.0) i liczy statystyki cen dla każdej pamięci.

Rzadkie wersje (mniej niż ALLEGRO_BELOW ogłoszeń na OLX) uzupełnia ogłoszeniami prywatnymi z Allegro
Lokalnie. Tam wiszą też stare, mocno zawyżone oferty bez daty, więc cena musi pasować do mediany OLX
tej samej albo najbliższej pamięci (price_window). Gdy serwis odmówi, skan od razu kończy tę część.

Wynik trafia do data/market.json. Zapisujemy wyłącznie liczby (mediana, kwartyle, liczba ogłoszeń):
żadnych tytułów, opisów, linków ani danych sprzedających, bo repozytorium jest publiczne.
Z --dry-run skrypt tylko wypisuje podsumowanie i niczego nie zapisuje.
"""
import argparse
import gzip
import html
import json
import math
import os
import random
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import quote, urlencode

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CALC_PATH = os.path.join(ROOT, 'data', 'calculator.json')
OUT_PATH = os.path.join(ROOT, 'data', 'market.json')

BASE = 'https://www.olx.pl/elektronika/telefony/smartfony-telefony-komorkowe/iphone/'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0 Safari/537.36')

TARGET = 30          # tyle sprawnych ogłoszeń na wariant w zupełności wystarcza do mediany
MAIN_PAGES = 5       # strony wyników na model (ok. 50 ogłoszeń na stronę)
EXTRA_PAGES = 3      # dodatkowe strony dla pamięci, których wciąż brakuje
DELAY = (2.5, 4.5)   # przerwa między pobraniami (s) — spokojnie, jak człowiek
MIN_PRICE = 100      # cena poniżej to zwykle „zamiana”, żart albo pomyłka
TRIM = (0.6, 1.6)    # ceny dalej niż ×0,6–×1,6 od wstępnej mediany odpadają jako odstające
MIN_NEW_SIZE = 3     # pamięć, której nie ma w kalkulatorze, musi mieć co najmniej tyle ogłoszeń

ALLEGRO = 'https://allegrolokalnie.pl'
ALLEGRO_BELOW = 10          # wariant z mniejszą liczbą ogłoszeń z OLX uzupełniamy z Allegro Lokalnie
ALLEGRO_PAGES = 2           # strony wyników na wariant
ALLEGRO_DETAILS = 12        # tyle ogłoszeń na wariant otwieramy najwyżej
ALLEGRO_DELAY = (12.0, 18.0)  # przy zapytaniu co 4–5 s Allegro Lokalnie odmówiło po 17 (błąd 429)
OWN_ANCHOR = 5              # od tylu ogłoszeń mediana danej pamięci sama wyznacza widełki cen
A = re.ASCII


class Blocked(Exception):
    pass


# ---------------------------------------------------------------- tekst
def clean(s):
    return re.sub(r'\s+', ' ', str(s or '')).strip()


def norm(s):
    t = clean(s).lower().replace('ł', 'l')
    t = unicodedata.normalize('NFD', t)
    return ''.join(ch for ch in t if not unicodedata.combining(ch))


def html_text(s):
    s = re.sub(r'<br\s*/?>', '\n', s or '', flags=re.I)
    s = re.sub(r'</p\s*>', '\n', s, flags=re.I)
    s = re.sub(r'<[^>]+>', ' ', s)
    return html.unescape(s)


# ---------------------------------------------------------------- model i pamięć
VARIANTS = r'pro\s*max|pro|max|plus|mini|air|ultra|fold|e'
MODEL_RE = re.compile(r'\biphone\s*([12][0-9])\s*(%s)?\b' % VARIANTS, A)  # od iPhone 10 do 29


def model_key(text):
    """'iPhone 16 Pro' / 'iphone-16pro' / 'iPhone 16 e' / 'iPhone Air' -> 'iphone 16 pro' itp."""
    t = re.sub(r'[^a-z0-9]+', ' ', norm(text)).strip()
    if re.fullmatch(r'iphone\s*air', t):
        return 'iphone 17 air'
    m = re.fullmatch(r'iphone\s*(\d{1,2})\s*(%s)?' % VARIANTS, t, A)
    if not m:
        # nazwy bez numeru („iPhone SE 2022”, „iPhone Fold”) porównujemy dosłownie z listą modeli OLX
        return t if re.fullmatch(r'iphone [a-z0-9 ]+', t, A) else None
    v = re.sub(r'\s+', ' ', m.group(2) or '')
    return ('iphone %s %s' % (m.group(1), v)).strip()


def unique_title_model(text):
    found = set()
    for m in MODEL_RE.finditer(norm(text)):
        v = re.sub(r'\s+', ' ', m.group(2) or '')
        found.add(('iphone %s %s' % (m.group(1), v)).strip())
    return next(iter(found)) if len(found) == 1 else None


STORAGE_PATTERNS = [(r'\b2\s*tb\b', '2048'), (r'\b1\s*tb\b', '1024'), (r'\b512\s*gb\b', '512'),
                    (r'\b256\s*gb\b', '256'), (r'\b128\s*gb\b', '128'), (r'\b64\s*gb\b', '64')]


def unique_storage(text):
    t = norm(text)
    found = {v for rx, v in STORAGE_PATTERNS if re.search(rx, t, A)}
    return next(iter(found)) if len(found) == 1 else None


def storage_value(v):
    m = re.fullmatch(r'\s*(\d+)\s*(gb|tb)\s*', norm(v), A)
    if not m:
        return None
    n = int(m.group(1)) * (1024 if m.group(2) == 'tb' else 1)
    return str(n) if n in (64, 128, 256, 512, 1024, 2048) else None


# ---------------------------------------------------------------- usterki (port common.js 1.2.0)
def is_negated(n, index, strict=False):
    before = n[max(0, index - 30):index]
    words = r'nic|bez|brak|zadn\w*' if strict else r'nie|nic|bez|brak|zadn\w*|nigdy'
    return re.search(r'\b(' + words + r')\b(\s+(jest|byl\w*|bylo|ma|mial\w*|posiada|zostal\w*|wymaga|nie))*\s*$',
                     before, A) is not None


def first_unnegated(n, pattern):
    for m in re.finditer(pattern, n, A):
        if not is_negated(n, m.start()):
            return m.start()
    return -1


PARTS = [
    (r'\bface ?id\b', 'Face ID'), (r'\btouch ?id\b', 'Touch ID'), (r'\btrue ?depth\b', 'TrueDepth'),
    (r'\b(aparat|kamer|obiektyw)\w*', 'aparat'), (r'\b(ladowan|laduje|indukcj|bezprzewodow|magsafe|gniazd)\w*', 'ładowanie'),
    (r'\bglosnik\w*', 'głośnik'), (r'\bmikrofon\w*', 'mikrofon'), (r'\bdotyk\w*', 'dotyk'),
    (r'\b(ekran|wyswietlacz)\w*', 'ekran'), (r'\b(wi-?fi|bluetooth|nfc|gps|zasieg\w*|sieci?|modem|e?sim\w*)\b', 'łączność'),
    (r'\btrue ?tone\b', 'True Tone'), (r'\b(przycisk|klawisz|power|glosnosc)\w*', 'przyciski'),
    (r'\bwibrac\w*', 'wibracje'), (r'\blatark\w*', 'latarka'), (r'\bczujnik\w*', 'czujnik'),
    (r'\bbateri\w*', 'bateria'), (r'\b(dzwiek|sluchawk)\w*', 'dźwięk'),
]


def defect_parts(n, start, length):
    after = n[start + length:start + length + 180]
    before = n[max(0, start - 70):start]
    list_mode = re.match(r'\s*(sie\s*)?[:\-–•]', after, A) is not None
    if list_mode:
        forward = re.split(r'[.!?](?:\s|$)|\bpoza tym\b|\breszta\b|\bwszystko inne\b|\bpozostale\b', after, flags=A)[0]
    else:
        forward = re.split(r'[.,;!?:]|\bale\b|\bpoza\b|\breszta\b', after, flags=A)[0][:60]
    backward = re.split(r'[.,;!?:]|\s[-–•]|\bale\b', before, flags=A)[-1]
    parts = set()
    for chunk in (forward or '', backward or ''):
        for item in re.split(r'\s[-–•]\s?|^[-–•]|[,;/]|\boraz\b|\bi\b', chunk, flags=A):
            if re.search(r'\bdziala\w*', item, A) and not re.search(r'\bnie dziala', item, A):
                continue
            for rx, label in PARTS:
                if re.search(rx, item, A):
                    parts.add(label)
    return parts


def detect_risks(text):
    """Lista usterek / blokad z tekstu (bez tych o baterii, które nie wykluczają sprawności)."""
    n = norm(text)
    found = []

    def add(x):
        if x not in found:
            found.append(x)

    def has(rx):
        return re.search(rx, n, A) is not None

    if (has(r'\bface ?id\s*(nie dziala|niesprawn\w*|uszkodzon\w*|zepsut\w*|brak)\b') or
            has(r'\b(nie dziala|niesprawn\w*|zepsut\w*)\s*(face ?id)\b') or
            has(r'\bproblem\w*\s+(z|z funkcja)\s+face ?id\b') or has(r'\bface ?id.{0,12}\bproblem\w*\b')):
        add('faceid')
    if has(r'\btrue ?depth\s*(nie dziala|niesprawn\w*|uszkodzon\w*|zepsut\w*|brak)\b') or has(r'\bproblem\w*\s+z\s+true ?depth\b'):
        add('truedepth')
    back = (has(r'\b(uszkodzon|pekniet|zbit|rozbit)\w*\s+(tyl|tylna|tylnej|pleck|obudow)\w*') or
            has(r'\b(tyl|pleck|obudow)\w*.{0,18}\b(uszkodzon|pekniet|zbit|rozbit)\w*'))
    if back:
        add('tyl')
    lens = (has(r'\b(szkielk|szklo)\w*.{0,18}\b(aparat|kamer)\w*.{0,18}\b(pekniet|zbit|uszkodzon)\w*') or
            has(r'\b(pekniet|zbit|uszkodzon)\w*.{0,18}\b(szkielk|szklo)\w*.{0,18}\b(aparat|kamer)\w*'))
    if lens:
        add('szkielko')
    if (has(r'\bglosnik\w*.{0,35}\b(wymaga|do wymiany|nie dziala|niesprawn|uszkodzon|wyczyszczen)\w*') or
            has(r'\b(wymaga wyczyszczenia|wymaga wymiany).{0,20}\bglosnik\w*')):
        add('glosnik')
    if has(r'\bmikrofon\w*.{0,25}\b(nie dziala|niesprawn|uszkodzon|problem)\w*'):
        add('mikrofon')
    if (has(r'\bnie laduje\b') or has(r'\bprzestaje ladowac\b') or has(r'\bprzerywa ladowanie\b') or
            has(r'\bladuje tylko pod katem\b') or has(r'\bgniazd\w*.{0,20}\b(uszkodzon|niesprawn|problem)\w*')):
        add('ladowanie')
    if has(r'\bdotyk\w*.{0,20}\b(nie dziala|niesprawn|uszkodzon|problem)\w*') or has(r'\bnie dziala.{0,12}\bdotyk\b'):
        add('dotyk')
    display = (has(r'\b(ekran|wyswietlacz)\w*.{0,25}\b(nie dziala|niesprawn|uszkodzon|rozlany|problem)\w*') or
               has(r'\brozlany\s+(ekran|wyswietlacz)\b'))
    if display:
        add('ekran')
    if has(r'\b(aparat|kamera)\w*((?!\bdziala\b)[^.,;!?]){0,22}\b(nie dziala|niesprawn|problem)\w*'):
        add('aparat')
    if first_unnegated(n, r'\b(zalany\w*|po zalaniu|slady zalania)') >= 0:
        add('zalanie')
    if first_unnegated(n, r'\b(zablokowan\w*|blokad\w* (icloud|aktywacji|konta|apple id|sieci|operatora|simlock\w*|wlasciciela)'
                          r'|simlock\w*|icloud lock\w*|locked to owner|activation lock|zapomnian\w* (haslo|hasla|kod\w*)'
                          r'|nie (znam|pamietam) (hasla|kodu))') >= 0:
        add('blokada')
    if first_unnegated(n, r'\bna czesci\b') >= 0:
        add('czesci')
    if has(r'\bnie (uruchamia sie|daje (zadnych )?oznak)'):
        add('nie uruchamia sie')

    not_working = (r'\bnie (dziala\w*|laduje|wlacza\w*|reaguje|lapie|wykrywa|widzi|czyta)\b|\bniesprawn\w*|\bzepsut\w*'
                   r'|\bwymaga (naprawy|wymiany)\b|\bdo (naprawy|wymiany)\b|\bproblem\w* (z|ze)\b|\busterk\w*')
    for m in re.finditer(not_working, n, A):
        phrase = m.group(0)
        if not phrase.startswith('nie '):
            if is_negated(n, m.start(), phrase.startswith('do ')):
                continue
        parts = defect_parts(n, m.start(), len(phrase))
        if parts:
            for p in sorted(parts):
                add(p)
        else:
            add('usterka')

    if not back and not lens and not display and first_unnegated(n, r'\b(zbit|rozbit|pekniet|popekan|stluczon)\w*') >= 0:
        add('pekniecie')
    if not found and first_unnegated(n, r'\buszkodzon\w*') >= 0:
        add('uszkodzenie')
    return found


WORKING = [r'\bw pelni sprawn\w*', r'\bw pelni funkcjonaln\w*', r'\b100% sprawn\w*', r'\btechnicznie sprawn\w*',
           r'\bsprawn\w* technicznie\b', r'\bwszystko dziala\b', r'\bwszystkie funkcje.{0,180}dzialaja\b',
           r'\bdziala(ja)? prawidlowo\b', r'\bbez wad\b', r'\bbez usterek\b', r'\bbez uszkodzen\b', r'\bbez zarzutow\b',
           r'\bgotowy do uzytku\b', r'\bstan idealny\b', r'\bw idealnym stanie\b', r'\bstan bardzo dobry\b',
           r'\bw bardzo dobrym stanie\b', r'\bjak nowy\b', r'\bnieuzywany\b', r'\bzaplombowany\b', r'\bfabrycznie nowy\b']
PART_TITLES = ['wyswietlacz do iphone', 'ekran do iphone', 'bateria do iphone', 'akumulator do iphone', 'plyta glowna',
               'tasma flex', 'flex do iphone', 'czesci do iphone', 'obudowa do iphone', 'szybka do iphone']


def classify(title, description, storage):
    """'WORKING' (jasno napisane, że sprawny), 'BROKEN', 'INVALID' (część / akcesorium) albo 'UNKNOWN'."""
    t, d = norm(title), norm(description)
    both = t + ' ' + d
    if re.search(r'\btelefony? (na|jako) czesci\b|\bczesci telefonow\b|\bczesci do iphone\b', both, A):
        return 'INVALID'
    if not storage and ('ekran' in t or 'wyswietlacz' in t) and any(
            x in d for x in ('wyswietlacz jest', 'ekran jest', 'dotyk dziala', 'na calej powierzchni', 'przepalen wyswietlacza')):
        return 'INVALID'
    if not storage and (t.startswith('etui ') or 'etui do iphone' in t):
        return 'INVALID'
    if any(p in t for p in PART_TITLES):
        return 'INVALID'
    if detect_risks(title + '\n' + description):
        return 'BROKEN'
    if any(first_unnegated(both, rx) >= 0 for rx in WORKING):
        return 'WORKING'
    return 'UNKNOWN'


# ---------------------------------------------------------------- pobieranie
class Site:
    name = ''
    delay = DELAY
    block_retries = 2  # ile razy spróbować jeszcze raz po odmowie (403 / 429)

    def __init__(self, deadline):
        self.deadline = deadline
        self.requests = 0
        self.errors = 0
        self.last = 0.0

    def fetch(self, url):
        last = None
        for attempt in range(3):
            wait = random.uniform(*self.delay) - (time.time() - self.last)
            if wait > 0:
                time.sleep(wait)
            req = urllib.request.Request(url, headers={
                'User-Agent': UA,
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.5',
                'Accept-Encoding': 'gzip',
            })
            self.requests += 1
            try:
                with urllib.request.urlopen(req, timeout=40) as res:
                    raw = res.read()
                    if res.headers.get('Content-Encoding', '').lower() == 'gzip':
                        raw = gzip.decompress(raw)
                    self.last = time.time()
                    return raw.decode('utf-8', 'replace')
            except urllib.error.HTTPError as e:
                last = e
                self.last = time.time()
                if e.code in (403, 429):
                    if attempt >= self.block_retries:
                        break
                    time.sleep(20 * (attempt + 1))
                elif e.code == 404:
                    return ''
            except Exception as e:  # sieć, timeout
                last = e
                self.last = time.time()
                time.sleep(5 * (attempt + 1))
        self.errors += 1
        if isinstance(last, urllib.error.HTTPError) and last.code in (403, 429):
            raise Blocked('%s zablokował pobieranie (błąd %d)' % (self.name, last.code))
        raise RuntimeError('nie udało się pobrać strony (%s)' % last)


# ---------------------------------------------------------------- OLX
class Olx(Site):
    name = 'OLX'

    def __init__(self, deadline):
        super().__init__(deadline)
        self.model_values = {}   # 'iphone 16 pro' -> 'iphone-16pro'
        self.memory_values = {}  # '256' -> '256gb'

    @staticmethod
    def state(page):
        i = page.find('window.__PRERENDERED_STATE__')
        if i < 0:
            return None
        j = page.find('"', i)
        try:
            raw, _ = json.JSONDecoder().raw_decode(page, j)
            return json.loads(raw)
        except Exception:
            return None

    def learn_filters(self, st):
        data = ((st.get('listing') or {}).get('filters') or {}).get('data') or {}
        for v in data.get('filter_enum_phonemodel') or []:
            for x in v.get('values') or []:
                k = model_key(x.get('label') or '')
                if k and x.get('value'):
                    self.model_values.setdefault(k, x['value'])
        for v in data.get('filter_enum_builtinmemory_phones') or []:
            for x in v.get('values') or []:
                s = storage_value(x.get('label') or x.get('value') or '')
                if s and x.get('value'):
                    self.memory_values.setdefault(s, x['value'])

    def search(self, model_value, page, memory_value=None):
        q = [('search[filter_enum_phonemodel][0]', model_value), ('search[filter_enum_state][0]', 'used'),
             ('search[order]', 'created_at:desc')]
        if memory_value:
            q.append(('search[filter_enum_builtinmemory_phones][0]', memory_value))
        if page > 1:
            q.append(('page', str(page)))
        st = self.state(self.fetch(BASE + '?' + urlencode(q)))
        if not st:
            raise RuntimeError('strona OLX bez danych ogłoszeń')
        self.learn_filters(st)
        lst = (st.get('listing') or {}).get('listing') or {}
        return lst.get('ads') or [], int(lst.get('totalPages') or 0)


def param(ad, key):
    for p in ad.get('params') or []:
        if p.get('key') == key:
            return p
    return None


def read_ad(ad, want):
    """Zwraca (pamięć, cena, powód_odrzucenia)."""
    if ad.get('isBusiness'):
        return None, None, 'firma'
    pr = ad.get('price') or {}
    reg = pr.get('regularPrice') or {}
    price = reg.get('value')
    if pr.get('exchange') or pr.get('free') or not isinstance(price, (int, float)) or reg.get('currencyCode', 'PLN') != 'PLN':
        return None, None, 'cena'
    if price < MIN_PRICE:
        return None, None, 'cena'
    title = clean(ad.get('title'))
    desc = clean(html_text(ad.get('description')))
    pm = param(ad, 'phonemodel')
    if pm and model_key(pm.get('value') or '') not in (None, want):
        return None, None, 'model'
    tm = unique_title_model(title)
    if tm and tm != want:
        return None, None, 'model'
    if not pm and not tm:
        return None, None, 'model'
    mem = param(ad, 'builtinmemory_phones')
    storage = storage_value((mem or {}).get('value') or '') if mem else None
    ts = unique_storage(title)
    if storage and ts and ts != storage:
        return None, None, 'pamiec'
    storage = storage or ts or unique_storage(desc)
    if not storage:
        return None, None, 'pamiec'
    status = classify(title, desc, storage)
    if status != 'WORKING':
        return None, None, status.lower()
    return storage, float(price), None


# ---------------------------------------------------------------- Allegro Lokalnie
class Allegro(Site):
    name = 'Allegro Lokalnie'
    delay = ALLEGRO_DELAY
    block_retries = 0  # po odmowie nie próbujemy dalej

    def search(self, model, storage, page):
        """Zwraca (lista ofert z danych strukturalnych strony, czy jest następna strona)."""
        size = '%dtb' % (int(storage) // 1024) if int(storage) >= 1024 else '%sgb' % storage
        query = '%s %s' % (re.sub(r'^(iphone \d+) e$', r'\1e', norm(model)), size)
        # zrodlo=lokalnie: tylko ogłoszenia prywatne, bez sklepów z Allegro
        url = '%s/oferty/q/%s?zrodlo=lokalnie%s' % (ALLEGRO, quote(query), '&page=%d' % page if page > 1 else '')
        text = self.fetch(url)
        items = []
        for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', text, re.S):
            try:
                data = json.loads(m.group(1))
            except ValueError:
                continue
            for block in data if isinstance(data, list) else [data]:
                if not isinstance(block, dict) or block.get('@type') != 'ItemList':
                    continue
                for el in block.get('itemListElement') or []:
                    it = el.get('item') or el
                    link = str(it.get('url') or '').split('?')[0]
                    if link.startswith('/'):
                        link = ALLEGRO + link
                    if link.startswith(ALLEGRO + '/oferta/'):
                        items.append({'url': link, 'title': clean(html.unescape(it.get('name') or '')),
                                      'price': to_price((it.get('offers') or {}).get('price')),
                                      'condition': str(it.get('itemCondition') or '').split('/')[-1]})
        if not items and '/oferta/' not in text and re.search(
                r'captcha|nie jestes robotem|weryfikacj\w* bezpieczenstwa|access denied', norm(text[:200000])):
            raise Blocked('Allegro Lokalnie poprosił o weryfikację')
        p = re.search(r'\spagination="([^"]+)"', text)
        try:
            more = bool(json.loads(html.unescape(p.group(1))).get('has_next_page')) if p else False
        except ValueError:
            more = False
        return items, more

    def offer(self, url):
        text = self.fetch(url)
        params = {}
        for k, v in re.findall(r'itemprop="name"[^>]*>([^<]+)</td>\s*<td[^>]*itemprop="value"[^>]*>([^<]+)</td>', text):
            params.setdefault(norm(html.unescape(k)), clean(html.unescape(v)))
        d = re.search(r'class="[^"]*mlc-offer__description[^"]*"[^>]*>(.*?)</div>', text, re.S)
        return params, clean(html_text(d.group(1))) if d else ''


def to_price(v):
    try:
        return float(str(v).replace(' ', '').replace(',', '.'))
    except ValueError:
        return None


def allegro_prices(allegro, name, want, storage, need, window, posted, own):
    """Do `need` cen sprawnych, używanych telefonów danego wariantu, mieszczących się w widełkach.

    Ten sam telefon bywa wystawiony w obu serwisach. Pomijamy ofertę z tym samym tytułem i ceną co na OLX,
    a gdy wariant ma na OLX tylko kilka ogłoszeń — już przy samej identycznej cenie.
    """
    same_phone = set(own) if len(own) < OWN_ANCHOR else set()
    lo, hi = window
    out, seen, opened = [], set(), 0
    for page in range(1, ALLEGRO_PAGES + 1):
        items, more = allegro.search(name, storage, page)
        for it in items:
            if len(out) >= need or opened >= ALLEGRO_DETAILS or time.time() > allegro.deadline:
                return out
            title, price = it['title'], it['price']
            if it['url'] in seen or it['condition'] != 'UsedCondition' or not price or not lo <= price <= hi:
                continue
            seen.add(it['url'])
            tm, ts = unique_title_model(title), unique_storage(title)
            if (tm and tm != want) or (ts and ts != storage) or (norm(title), price) in posted or price in same_phone:
                continue
            if classify(title, '', storage) in ('INVALID', 'BROKEN'):
                continue
            opened += 1
            params, desc = allegro.offer(it['url'])
            pm = model_key(re.sub(r'^apple\s+', '', norm(params.get('model telefonu') or '')))
            ps = storage_value(params.get('wbudowana pamiec') or '')
            cond = norm(params.get('stan') or '')
            if (pm or tm) != want or (ps or ts) != storage or (pm and tm and pm != tm):
                continue
            if cond.startswith('nowy') or 'uszkodz' in cond:
                continue
            if classify(title, '%s. Stan %s' % (desc, cond) if cond else desc, storage) == 'WORKING':
                out.append(price)
        if not more or time.time() > allegro.deadline:
            break
    return out


def price_window(counts, medians, storage, tight=False):
    """Rozsądne widełki ceny dla rzadkiej pamięci albo None, gdy nie ma z czym porównać.
    tight=True: węższe, dla Allegro Lokalnie, gdzie zawyżone oferty wiszą miesiącami.

    Od OWN_ANCHOR ogłoszeń wystarczy własna mediana. Przy mniejszej liczbie punktem odniesienia jest
    najbliższa pamięć tego samego modelu, która ma co najmniej ALLEGRO_BELOW ogłoszeń.
    """
    if counts.get(storage, 0) >= OWN_ANCHOR:
        lo, hi = (0.7, 1.3) if tight else TRIM
        return lo * medians[storage], hi * medians[storage]
    near = sorted((abs(math.log2(int(s) / int(storage))), s) for s, n in counts.items() if n >= ALLEGRO_BELOW and s != storage)
    if not near:
        return None
    ref = near[0][1]
    lo, hi = (0.85, 1.4 if tight else 1.5) if int(storage) > int(ref) else (0.6, 1.0 if tight else 1.1)
    return lo * medians[ref], hi * medians[ref]


# ---------------------------------------------------------------- statystyki
def quantile(sorted_vals, q):
    if not sorted_vals:
        return None
    pos = (len(sorted_vals) - 1) * q
    lo = int(pos)
    hi = min(lo + 1, len(sorted_vals) - 1)
    return sorted_vals[lo] + (sorted_vals[hi] - sorted_vals[lo]) * (pos - lo)


def stats(prices):
    vals = sorted(prices)
    if len(vals) >= 5:
        med = quantile(vals, 0.5)
        vals = [p for p in vals if TRIM[0] * med <= p <= TRIM[1] * med]
    if not vals:
        return None
    r = lambda x: int(round(x))
    return {'count': len(vals), 'trimmed': len(prices) - len(vals), 'median': r(quantile(vals, 0.5)),
            'p25': r(quantile(vals, 0.25)), 'p75': r(quantile(vals, 0.75)),
            'avg': r(sum(vals) / len(vals)), 'min': r(vals[0]), 'max': r(vals[-1])}


def size_label(s):
    return '%s GB' % s if int(s) < 1024 else '%d TB' % (int(s) // 1024)


# ---------------------------------------------------------------- główna część
def scan_model(olx, name, want, sizes):
    value = olx.model_values.get(want)
    if not value:
        raise RuntimeError('OLX nie ma takiego modelu w filtrze')
    seen, prices, rejected, posted = set(), {}, {}, set()

    def take(ads):
        new = 0
        for ad in ads:
            aid = ad.get('id')
            if aid in seen:
                continue
            seen.add(aid)
            new += 1
            storage, price, why = read_ad(ad, want)
            if why:
                rejected[why] = rejected.get(why, 0) + 1
            else:
                prices.setdefault(storage, []).append(price)
                posted.add((norm(ad.get('title')), price))
        return new

    full = lambda s: len(prices.get(s, [])) >= TARGET
    pages = 0
    seen_all = False  # przejrzeliśmy wszystkie wyniki, więc dodatkowe wyszukiwania nic nie dadzą
    for page in range(1, MAIN_PAGES + 1):
        if time.time() > olx.deadline:
            break
        ads, total = olx.search(value, page)
        pages += 1
        if not ads or not take(ads) or page >= total:
            seen_all = True
            break
        if all(full(s) for s in sizes):
            break
    for s in ([] if seen_all else sizes):
        mv = olx.memory_values.get(s)
        if full(s) or not mv:
            continue
        for page in range(1, EXTRA_PAGES + 1):
            if time.time() > olx.deadline:
                break
            ads, total = olx.search(value, page, mv)
            pages += 1
            if not ads or not take(ads) or page >= total or full(s):
                break
    return seen, prices, rejected, pages, posted


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--models', default='', help='tylko te modele (po przecinku), np. do testów')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--max-minutes', type=float, default=25, help='limit czasu na OLX')
    ap.add_argument('--allegro-minutes', type=float, default=15, help='dodatkowy limit na Allegro Lokalnie (0 = pomiń)')
    ap.add_argument('--calc', default=CALC_PATH, help='plik kalkulatora (domyślnie data/calculator.json)')
    ap.add_argument('--out', default=OUT_PATH, help='plik wyniku (domyślnie data/market.json)')
    args = ap.parse_args()

    started = time.time()
    with open(args.calc, encoding='utf-8') as f:
        calc = json.load(f)
    only = {model_key(x) for x in args.models.split(',') if x.strip()}
    calc_keys = {model_key(m.get('name') or '') for m in calc.get('models') or []}
    models = []
    for m in calc.get('models') or []:
        k = model_key(m.get('name') or '')
        if not k and m.get('active') is not False:
            print('Pomijam „%s”: skan zna tylko iPhone\'y.' % (m.get('name') or 'model bez nazwy'))
        if not k or m.get('active') is False or (only and k not in only):
            continue
        sizes = sorted((s for s in (m.get('prices') or {}) if str(s).isdigit()), key=int)
        models.append((m['name'], k, sizes))
    if not models:
        print('Brak modeli do skanowania.')
        return 1

    previous = {}
    try:
        with open(args.out, encoding='utf-8') as f:
            previous = json.load(f)
    except Exception:
        pass

    olx = Olx(started + args.max_minutes * 60)
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')
    rows, failed, ads_total, accepted, rejected_all = [], [], 0, 0, {}
    scanned = {}  # klucz modelu -> (nazwa, pamięci z kalkulatora, ceny z OLX, wystawione tytuły z cenami)

    # pierwsze pobranie uczy nazw filtrów OLX (np. „iPhone 16 Pro” -> iphone-16pro)
    try:
        olx.learn_filters(olx.state(olx.fetch(BASE)) or {})
    except Exception as e:
        print('BŁĄD: %s. Poprzednie wyniki zostają bez zmian.' % e)
        return 1
    if not olx.model_values:
        print('BŁĄD: nie udało się odczytać listy modeli z OLX. Poprzednie wyniki zostają bez zmian.')
        return 1

    for name, key, sizes in models:
        if time.time() > olx.deadline:
            failed.append((name, key, 'zabrakło czasu'))
            continue
        try:
            seen, prices, rejected, pages, posted = scan_model(olx, name, key, sizes)
        except Blocked as e:
            failed.append((name, key, str(e)))
            print('%s: %s — przerywam skan' % (name, e))
            for n2, k2, _ in models[models.index((name, key, sizes)) + 1:]:
                failed.append((n2, k2, 'skan przerwany'))
            break
        except Exception as e:
            failed.append((name, key, str(e)))
            print('%s: błąd — %s' % (name, e))
            continue
        scanned[key] = (name, sizes, prices, posted)
        ads_total += len(seen)
        for k, v in rejected.items():
            rejected_all[k] = rejected_all.get(k, 0) + v
        print('%s: %d str., %d ogłoszeń, sprawnych: %s | odrzucone: %s' % (
            name, pages, len(seen), ', '.join('%s: %d' % (size_label(s), len(prices[s])) for s in sorted(prices, key=int)) or 'brak',
            ', '.join('%s %d' % kv for kv in sorted(rejected.items())) or '—'))

    # rzadkie pamięci: najpierw odsiewamy ceny oderwane od reszty modelu, potem dobieramy z Allegro Lokalnie
    allegro = Allegro(time.time() + args.allegro_minutes * 60)
    al_started, al_note, al_variants, windows, extra, rare = time.time(), None, 0, {}, {}, []
    for key, (name, sizes, prices, posted) in scanned.items():
        st = {s: stats(p) for s, p in prices.items()}
        counts = {s: x['count'] for s, x in st.items() if x}
        medians = {s: x['median'] for s, x in st.items() if x}
        for s in sizes:
            if counts.get(s, 0) < ALLEGRO_BELOW:
                windows[key, s] = w = price_window(counts, medians, s)
                if w:
                    rare.append((counts.get(s, 0), key, s, w, price_window(counts, medians, s, tight=True)))
    # każdego dnia zaczynamy od innych wersji, żeby przy odmowie albo braku czasu nie odpadały wciąż te same
    rare.sort()
    first = datetime.now(timezone.utc).toordinal() * 7 % len(rare) if rare else 0
    for n, key, s, (lo, hi), tight in rare[first:] + rare[:first] if args.allegro_minutes > 0 else []:
        name, sizes, prices, posted = scanned[key]
        need = ALLEGRO_BELOW - sum(lo <= p <= hi for p in prices.get(s, []))
        if time.time() > allegro.deadline:
            al_note = 'zabrakło czasu'
            break
        try:
            found = allegro_prices(allegro, name, key, s, need, tight, posted, prices.get(s, []))
        except Blocked as e:
            al_note = str(e)
            print('%s — zostają same ceny z OLX' % e)
            break
        except Exception as e:
            print('Allegro Lokalnie, %s %s: błąd — %s' % (name, size_label(s), e))
            if allegro.errors >= 3:
                al_note = 'Allegro Lokalnie nie odpowiada'
                break
            continue
        al_variants += 1
        extra[key, s] = found
        print('Allegro Lokalnie, %s %s: OLX %d, dobrano %d (widełki %d–%d zł)' % (name, size_label(s), n, len(found), *tight))
    al_seconds = int(time.time() - al_started)

    al_accepted = 0
    for key, (name, sizes, prices, posted) in scanned.items():
        for s in sorted(set(prices) | {k[1] for k in extra if k[0] == key}, key=int):
            own, added = prices.get(s, []), extra.get((key, s), [])
            w = windows.get((key, s))
            fit = [p for p in own if w[0] <= p <= w[1]] if w else own
            st = stats(fit + added)
            # pamięć spoza kalkulatora (np. „iPhone 14 64 GB”) to zwykle pomyłka sprzedającego:
            # bierzemy ją dopiero, gdy potwierdza ją kilka ogłoszeń
            if not st or (s not in sizes and st['count'] < MIN_NEW_SIZE):
                continue
            st['trimmed'] += len(own) - len(fit)
            from_allegro = sum(st['min'] <= round(p) <= st['max'] for p in added)
            if from_allegro:
                st['allegro'] = from_allegro
                al_accepted += from_allegro
            accepted += st['count']
            rows.append(dict({'model': name, 'storage': s, 'scannedAt': now}, **st))

    # modele, których tym razem nie sprawdzono (błąd, brak czasu albo skan tylko wybranych modeli),
    # zachowują wyniki z poprzedniego skanu — każdy wiersz ma własną datę scannedAt
    kept = 0
    for r in previous.get('rows') or []:
        k = model_key(r.get('model') or '')
        if k in calc_keys and k not in scanned:
            rows.append(r)
            kept += 1

    order = {}
    for i, m in enumerate(calc.get('models') or []):
        order.setdefault(model_key(m.get('name') or ''), i)
    rows.sort(key=lambda r: (order.get(model_key(r['model']), 999), int(r['storage'])))
    secs = int(time.time() - started)
    out = {
        'updatedAt': now,
        'source': 'OLX + Allegro Lokalnie' if al_accepted else 'OLX',
        'complete': not failed and not only,
        'rules': {
            'state': 'używane', 'business': 'bez ofert firm', 'working': 'tylko jasno opisane jako sprawne',
            'target': TARGET, 'trim': list(TRIM), 'minPrice': MIN_PRICE, 'minNewSize': MIN_NEW_SIZE,
            'allegroBelow': ALLEGRO_BELOW,
        },
        'summary': {
            'models': len(models) - len(failed), 'ads': ads_total, 'accepted': accepted,
            'rejected': dict(sorted(rejected_all.items())), 'requests': olx.requests, 'seconds': secs,
            'failed': [{'model': n, 'reason': why} for n, _, why in failed], 'keptFromPrevious': kept,
            'allegro': {'variants': al_variants, 'accepted': al_accepted, 'requests': allegro.requests,
                        'seconds': al_seconds, 'note': al_note},
        },
        'rows': rows,
    }
    print('Razem: %d ogłoszeń z OLX, %d sprawnych w statystykach (w tym %d z Allegro Lokalnie), %d + %d pobrań, %d s%s' % (
        ads_total, accepted, al_accepted, olx.requests, allegro.requests, secs, (', nie sprawdzono: %d' % len(failed)) if failed else ''))
    if not any(r.get('scannedAt') == now for r in rows):
        print('BŁĄD: nie zebrano żadnych cen. Poprzednie wyniki zostają bez zmian.')
        return 1
    if args.dry_run:
        print('Tryb testowy — nic nie zapisano.')
        return 0
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('Zapisano %s' % os.path.relpath(os.path.abspath(args.out), os.getcwd()).replace(os.sep, '/'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
