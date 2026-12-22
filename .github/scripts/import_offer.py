#!/usr/bin/env python3
"""Pobiera dane i zdjęcia z ogłoszenia OLX / Allegro Lokalnie.

Uruchamiane przez GitHub Actions (workflow "Import ogłoszenia") na prośbę panelu admina:

    python3 import_offer.py <link-do-ogloszenia> <id-ogloszenia> [--dry-run]

Wynik trafia do imports/<id>.json, a zdjęcia do uploads/listings/<id>/.
Skrypt zapisuje tylko to, co da się odczytać z ogłoszenia; resztę zostawia pustą.
Z --dry-run tylko sprawdza, czy ogłoszenie i zdjęcia da się pobrać, i niczego nie zapisuje.
"""
import html
import io
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0 Safari/537.36')
MAX_IMAGES = 15
MAX_SIDE = 1600
ID_RE = re.compile(r'^[a-z0-9]{4,40}$')
KEEP_IMPORTS_DAYS = 3

try:  # Pillow jest opcjonalny: zmniejsza zdjęcia, jeśli jest zainstalowany
    from PIL import Image, ImageOps
except Exception:  # pragma: no cover
    Image = None


class ImportFailed(Exception):
    pass


# ---------------------------------------------------------------- pobieranie
def fetch(url, binary=False, tries=3):
    last = None
    for attempt in range(tries):
        req = urllib.request.Request(url, headers={
            'User-Agent': UA,
            'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.5',
            'Accept': '*/*' if binary else 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        })
        try:
            with urllib.request.urlopen(req, timeout=25) as res:
                data = res.read()
                if binary:
                    return data, res.headers.get('Content-Type', '')
                return data.decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (404, 410):
                raise ImportFailed('Ogłoszenie nie istnieje albo zostało usunięte (błąd %d).' % e.code)
        except Exception as e:  # sieć, timeout
            last = e
        time.sleep(2 * (attempt + 1))
    if isinstance(last, urllib.error.HTTPError) and last.code in (403, 429):
        raise ImportFailed('Serwis zablokował automatyczne pobieranie (błąd %d). Uzupełnij dane ręcznie '
                           'albo spróbuj ponownie za kilka minut.' % last.code)
    raise ImportFailed('Nie udało się pobrać strony ogłoszenia (%s).' % last)


# ---------------------------------------------------------------- tekst
def clean_text(s):
    s = re.sub(r'<br\s*/?>[ \t]*\r?\n?', '\n', s or '', flags=re.I)
    s = re.sub(r'</p\s*>', '\n', s, flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s).replace('\r', '')
    s = re.sub(r'[ \t\u00a0]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()


def norm_storage(value):
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*(GB|TB)', value or '', re.I)
    if not m:
        return ''
    return '%s %s' % (m.group(1).replace(',', '.'), m.group(2).upper())


def find_storage(text):
    for m in re.finditer(r'(?<![\d.,])(\d{1,4})\s*(GB|TB)\b', text, re.I):
        n, unit = int(m.group(1)), m.group(2).upper()
        if unit == 'TB' and n in (1, 2):
            return '%d TB' % n
        if unit == 'GB' and n in (16, 32, 64, 128, 256, 512):
            return '%d GB' % n
    return ''


def find_iphone(text):
    m = re.search(r'\biphone\s*(se|xr|xs|x|\d{1,2})(?:\s*(pro\s*max|pro|plus|mini|max|air|ultra|fold|e))?\b', text, re.I)
    if not m:
        m = re.search(r'\biphone\s+(air|ultra|fold)\b', text, re.I)
        return 'iPhone %s' % m.group(1).capitalize() if m else ''
    gen = m.group(1).upper()
    v = re.sub(r'\s+', '', (m.group(2) or '').lower())
    if v == 'e':
        return 'iPhone %se' % gen
    variant = {'promax': 'Pro Max', 'pro': 'Pro', 'plus': 'Plus', 'mini': 'mini', 'max': 'Max',
               'air': 'Air', 'ultra': 'Ultra', 'fold': 'Fold'}.get(v, '')
    return ('iPhone %s %s' % (gen, variant)).strip()


def find_battery(text):
    patterns = [
        r'(?:bateri\w*|kondycj\w*|\bbat\b\.?)[^\d%\n]{0,30}?(\d{2,3})\s*%',
        r'(\d{2,3})\s*%\s*(?:kondycj\w*\s*)?(?:bateri\w*|kondycj\w*|\bbat\b)',
    ]
    for p in patterns:
        m = re.search(p, text, re.I)
        if m and 40 <= int(m.group(1)) <= 100:
            return int(m.group(1))
    return None


CONDITIONS = {
    'nowy': 'Nowy', 'nowe': 'Nowy', 'new': 'Nowy', 'nowy bez metki': 'Nowy', 'nowy z metką': 'Nowy',
    'jak nowy': 'Jak nowy', 'idealny': 'Jak nowy',
    'bardzo dobry': 'Bardzo dobry', 'dobry': 'Dobry',
    'dostateczny': 'Średni', 'średni': 'Średni',
    'uszkodzony': 'Uszkodzony', 'uszkodzone': 'Uszkodzony', 'damaged': 'Uszkodzony', 'na części': 'Uszkodzony',
}


def map_condition(value, text):
    key = (value or '').strip().lower()
    if key in CONDITIONS:
        return CONDITIONS[key]
    t = text.lower()
    for pattern, cond in [
        (r'jak nowy|stan idealny|idealny stan|stan perfekcyjny', 'Jak nowy'),
        (r'stan bardzo dobry|bardzo dobry stan|\bbdb\b', 'Bardzo dobry'),
        (r'stan dobry|dobry stan', 'Dobry'),
        (r'(?<!nie )\buszkodzon|\bna części\b', 'Uszkodzony'),
    ]:
        if re.search(pattern, t):
            return cond
    return ''


def guess_category(model, title, brand):
    t = ('%s %s %s' % (model, title, brand)).lower()
    if 'iphone' in t:
        return 'iPhone'
    if re.search(r'ipad|tablet|galaxy tab', t):
        return 'Tablet'
    if re.search(r'watch|zegarek|smartwatch|opaska', t):
        return 'Smartwatch'
    if re.search(r'airpods|słuchawk|ładowark|etui|kabel', t):
        return 'Akcesoria'
    if re.search(r'samsung|xiaomi|redmi|poco|pixel|oneplus|motorola|oppo|realme|huawei|honor|nothing|sony|vivo|android', t):
        return 'Android'
    return ''


def make_title(model, storage, color, fallback):
    if model:
        parts = [model]
        if storage and storage.replace(' ', '').lower() not in model.replace(' ', '').lower():
            parts.append(storage)
        if color and color.lower() not in model.lower():
            parts.append(color)
        return ' '.join(parts)
    return re.sub(r'\s+', ' ', fallback or '').strip()


def finish(title, model, storage, color, state, brand, description, price, location, platform, url, images):
    text = '%s\n%s' % (title, description)
    model = model or find_iphone(text)
    storage = norm_storage(storage) or find_storage(text)
    data = {
        'title': make_title(model, storage, color, title),
        'price': int(round(float(price))) if price else None,
        'model': model,
        'storage': storage,
        'color': color,
        'condition': map_condition(state, text),
        'battery': find_battery(text),
        'category': guess_category(model, title, brand),
        'location': location,
        'description': description,
        'platform': platform,
        'url': url,
        'originalTitle': title,
        'imageUrls': images[:MAX_IMAGES],
    }
    return {k: v for k, v in data.items() if v not in (None, '')}


# ---------------------------------------------------------------- OLX
def parse_olx(page, url):
    m = re.search(r'window\.__PRERENDERED_STATE__\s*=\s*("(?:[^"\\]|\\.)*")', page)
    if not m:
        raise ImportFailed('Nie znaleziono danych ogłoszenia na stronie OLX.')
    ad = (json.loads(json.loads(m.group(1))).get('ad') or {}).get('ad') or {}
    if not ad.get('title'):
        raise ImportFailed('Strona OLX nie zawiera danych ogłoszenia. Sprawdź link.')
    params = ad.get('params') or []

    def param(test):
        for p in params:
            key = (p.get('key') or '').lower()
            if test(key):
                return str(p.get('value') or '').strip()
        return ''

    model = param(lambda k: k == 'phonemodel' or k.endswith('model'))
    storage = param(lambda k: k.startswith('builtinmemory') or 'memory' in k)
    color = param(lambda k: k.startswith('color') or k.startswith('kolor'))
    brand = param(lambda k: 'brand' in k or k.startswith('marka'))
    state = param(lambda k: k == 'state')
    price = ((ad.get('price') or {}).get('regularPrice') or {}).get('value')
    photos = [re.sub(r';s=\d+x\d+', ';s=%dx%d' % (MAX_SIDE, MAX_SIDE), p) for p in ad.get('photos') or [] if isinstance(p, str)]
    location = (ad.get('location') or {}).get('cityName') or ''
    canonical = ad.get('url') or url
    data = finish(ad.get('title', ''), model, storage, color, state, brand, clean_text(ad.get('description')),
                  price, location, 'olx', canonical, photos)
    if ad.get('isActive') is False:
        data['warning'] = 'To ogłoszenie na OLX jest nieaktywne.'
    return data


# ---------------------------------------------------------------- Allegro Lokalnie
def parse_allegro_lokalnie(page, url):
    def meta(prop):
        m = re.search(r'<meta[^>]*itemprop="%s"[^>]*content="([^"]*)"' % prop, page)
        return html.unescape(m.group(1)).strip() if m else ''

    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', page, re.S)
    title = clean_text(h1.group(1)) if h1 else meta('name')
    if not title:
        raise ImportFailed('Nie znaleziono danych ogłoszenia na stronie Allegro Lokalnie.')
    params = {}
    for name, value in re.findall(r'itemprop="name"[^>]*>([^<]+)</td>\s*<td[^>]*itemprop="value"[^>]*>([^<]+)</td>', page):
        params[html.unescape(name).strip().lower()] = html.unescape(value).strip()

    def param(*names):
        for n in names:
            for k, v in params.items():
                if k == n or k.startswith(n):
                    return v
        return ''

    images = []
    carousel = re.search(r"data-photo-carousel='([^']+)'", page)
    if carousel:
        try:
            for item in json.loads(html.unescape(carousel.group(1))).get('items') or []:
                u = item.get('normal') or item.get('original')
                if u and u not in images:
                    images.append(u)
        except ValueError:
            pass
    if not images:
        for u in re.findall(r'itemprop="image"[^>]*>\s*<meta[^>]*itemprop="url"[^>]*content="([^"]+)"', page):
            if u not in images:
                images.append(u)
    desc_m = re.search(r'class="[^"]*mlc-offer__description[^"]*"[^>]*>(.*?)</div>', page, re.S)
    description = clean_text(desc_m.group(1)) if desc_m else ''
    city = re.search(r'w mieście ([^.<"]+)\.', meta('description'))
    brand = param('marka')
    model = param('model telefonu', 'model')
    if model and brand and brand.lower() not in model.lower() and brand.lower() != 'apple':
        model = '%s %s' % (brand, model)
    return finish(title, model, param('wbudowana pamięć', 'pamięć'), param('kolor'), param('stan'), brand,
                  description, meta('price'), city.group(1).strip() if city else '', 'allegro-lokalnie',
                  url.split('?')[0], images)


# ---------------------------------------------------------------- Allegro
def parse_allegro(page, url):
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            d = json.loads(block)
        except ValueError:
            continue
        items = d if isinstance(d, list) else [d]
        for it in items:
            if isinstance(it, dict) and it.get('@type') == 'Product':
                offers = it.get('offers') or {}
                if isinstance(offers, list):
                    offers = offers[0] if offers else {}
                img = it.get('image') or []
                img = [img] if isinstance(img, str) else [i for i in img if isinstance(i, str)]
                return finish(it.get('name', ''), '', '', '', '', (it.get('brand') or {}).get('name', '') if isinstance(it.get('brand'), dict) else '',
                              clean_text(it.get('description', '')), offers.get('price'), '', 'allegro', url.split('?')[0], img)
    raise ImportFailed('Nie udało się odczytać ogłoszenia z Allegro. Uzupełnij dane ręcznie.')


# ---------------------------------------------------------------- zdjęcia
def shrink(data, ctype):
    """Zmniejsza zdjęcie do MAX_SIDE i zapisuje jako JPEG (jeśli jest Pillow)."""
    ext = 'png' if 'png' in ctype else 'webp' if 'webp' in ctype else 'jpg'
    if Image is None:
        return data, ext
    try:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
        im.thumbnail((MAX_SIDE, MAX_SIDE))
        if im.mode not in ('RGB', 'L'):
            bg = Image.new('RGB', im.size, (255, 255, 255))
            bg.paste(im, mask=im.convert('RGBA').split()[-1])
            im = bg
        out = io.BytesIO()
        im.convert('RGB').save(out, 'JPEG', quality=84, optimize=True, progressive=True)
        return out.getvalue(), 'jpg'
    except Exception:
        return data, ext


def save_images(urls, listing_id):
    folder = os.path.join('uploads', 'listings', listing_id)
    os.makedirs(folder, exist_ok=True)
    stamp = format(int(time.time()), 'x')
    saved = []
    for i, u in enumerate(urls, 1):
        try:
            data, ctype = fetch(u, binary=True, tries=2)
        except ImportFailed:
            continue
        if len(data) < 1500:
            continue
        data, ext = shrink(data, ctype)
        name = 'imp%s-%d.%s' % (stamp, i, ext)
        with open(os.path.join(folder, name), 'wb') as f:
            f.write(data)
        saved.append('uploads/listings/%s/%s' % (listing_id, name))
    return saved


# ---------------------------------------------------------------- sprzątanie
def cleanup(current_id):
    """Usuwa stare importy, których nikt nie zapisał jako ogłoszenie."""
    try:
        with open(os.path.join('data', 'listings.json'), encoding='utf-8') as f:
            listings = {i.get('id'): i for i in json.load(f).get('items', [])}
    except Exception:
        listings = {}
    limit = datetime.now(timezone.utc) - timedelta(days=KEEP_IMPORTS_DAYS)
    if not os.path.isdir('imports'):
        return
    for name in os.listdir('imports'):
        if not name.endswith('.json'):
            continue
        lid = name[:-5]
        path = os.path.join('imports', name)
        if lid == current_id:
            continue
        try:
            with open(path, encoding='utf-8') as f:
                created = datetime.fromisoformat(json.load(f).get('created', '').replace('Z', '+00:00'))
        except Exception:
            created = limit - timedelta(days=1)
        if created > limit:
            continue
        os.remove(path)
        folder = os.path.join('uploads', 'listings', lid)
        if not os.path.isdir(folder):
            continue
        if lid not in listings:
            shutil.rmtree(folder)
        else:
            used = set(listings[lid].get('images') or [])
            for f in os.listdir(folder):
                if f.startswith('imp') and 'uploads/listings/%s/%s' % (lid, f) not in used:
                    os.remove(os.path.join(folder, f))


# ---------------------------------------------------------------- start
def platform_for(host):
    host = (host or '').lower()
    for domain, name in (('allegrolokalnie.pl', 'allegro-lokalnie'), ('olx.pl', 'olx'), ('allegro.pl', 'allegro')):
        if host == domain or host.endswith('.' + domain):
            return name
    return ''


def check_images(urls):
    """Tryb testowy: sprawdza tylko, czy pierwsze zdjęcie da się pobrać."""
    if not urls:
        return 'brak zdjęć'
    try:
        data, ctype = fetch(urls[0], binary=True, tries=2)
        small, ext = shrink(data, ctype)
        return 'zdjęcia dostępne (%d, pierwsze: %d kB, po zmniejszeniu: %d kB %s, Pillow: %s)' % (
            len(urls), len(data) // 1024, len(small) // 1024, ext, 'tak' if Image is not None else 'nie')
    except ImportFailed as e:
        return 'zdjęcia NIEDOSTĘPNE: %s' % e


def main():
    args = [a for a in sys.argv[1:] if a != '--dry-run']
    dry = '--dry-run' in sys.argv[1:]
    if len(args) != 2:
        print('Użycie: import_offer.py <link> <id> [--dry-run]')
        return 2
    url, listing_id = args[0].strip(), args[1].strip()
    if not ID_RE.match(listing_id):
        print('Nieprawidłowe ID ogłoszenia')
        return 2
    result = {'id': listing_id, 'url': url, 'created': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}
    try:
        parsed = urlparse(url)
        platform = platform_for(parsed.hostname) if parsed.scheme in ('http', 'https') else ''
        if not platform:
            raise ImportFailed('To nie jest link do OLX ani Allegro Lokalnie.')
        page = fetch(url)
        data = {'olx': parse_olx, 'allegro-lokalnie': parse_allegro_lokalnie, 'allegro': parse_allegro}[platform](page, url)
        urls = data.pop('imageUrls', [])
        if dry:
            data['images'] = check_images(urls)
        else:
            data['images'] = save_images(urls, listing_id)
        result.update(status='ok', data=data)
    except ImportFailed as e:
        result.update(status='error', message=str(e))
    except Exception as e:  # nieznany format strony
        result.update(status='error', message='Nie udało się odczytać ogłoszenia (%s).' % e.__class__.__name__)

    if dry:
        print('TRYB TESTOWY (nic nie zostało zapisane)')
        print('status:', result['status'], result.get('message', ''))
        if result.get('data'):
            print('odczytane pola:', ', '.join(k for k in result['data'] if k not in ('images', 'url', 'platform')))
            print(result['data']['images'])
        return 0 if result['status'] == 'ok' else 1

    os.makedirs('imports', exist_ok=True)
    with open(os.path.join('imports', listing_id + '.json'), 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
        f.write('\n')
    cleanup(listing_id)
    print('status:', result['status'], result.get('message', ''))
    if result.get('data'):
        print('odczytane pola:', ', '.join(k for k in result['data'] if k not in ('images', 'url', 'platform')))
        print('zdjęcia:', len(result['data'].get('images') or []))
    return 0


if __name__ == '__main__':
    sys.exit(main())
