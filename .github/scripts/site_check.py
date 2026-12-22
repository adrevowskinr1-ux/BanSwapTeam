#!/usr/bin/env python3
"""Codzienna kontrola strony (workflow "Kontrola strony").

Sprawdza to, co z czasem przestaje działać bez niczyjej winy:
  - czy strona, jej pliki i dane się otwierają i czy widać na niej ostatnie zmiany,
  - czy Discord nadal przyjmuje zgłoszenia od klientów (tylko odczyt, nic nie wysyła),
  - czy skan rynku robi się na bieżąco,
  - czy ogłoszenia na OLX i Allegro Lokalnie, do których prowadzi strona, są jeszcze aktywne.
Przy okazji sprząta stare, niezapisane importy ogłoszeń.

Problemy trafiają do data/health.json (pokazuje je panel admina), a nowe także na kanał Discord
ze zgłoszeniami. Przy poważnym problemie skrypt kończy się błędem i GitHub wysyła e-mail.

    python3 site_check.py [--dry-run] [--base https://adres-strony/] [--max-minutes 8]
"""
import argparse
import base64
import html
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import import_offer  # noqa: E402

DATA = ('site', 'calculator', 'listings', 'market', 'legal')
PAGES = ('', 'wycena', 'ogloszenia', 'ogloszenie', 'regulamin', 'polityka-prywatnosci', 'admin/')
HEALTH = os.path.join('data', 'health.json')
SCAN_MAX_DAYS = 3        # po tylu dniach bez skanu zgłaszamy problem
PUBLISH_MINUTES = 30     # tyle czasu ma hosting na opublikowanie zmian
KEEPALIVE_DAYS = 30      # GitHub wyłącza zadania w repozytorium bez zmian przez 60 dni
MAX_SITE_MB = 800        # GitHub zaleca repozytoria do 1 GB
MAX_FILES = 18000        # darmowe Cloudflare Pages przyjmuje do 20 000 plików
HOOK_RE = re.compile(r'^https://(?:(?:canary|ptb)\.)?discord(?:app)?\.com/api/webhooks/\d+/[\w-]+$')
CHECK_UA = 'Mozilla/5.0 (compatible; site-check/1.0)'
PAUSE = {'olx': (3, 6), 'allegro-lokalnie': (12, 18)}
ENDED_RE = re.compile(r'ta oferta jest niedostępna|ogłoszenie nieaktualne|sprzedaż zakończona|licytacja zakończona|'
                      r'sprzedający zakończył publikację', re.I)

problems = []


def problem(pid, level, text, **extra):
    """level: 'bad' = trzeba naprawić od razu, 'warn' = warto poprawić."""
    if not any(p['id'] == pid for p in problems):
        problems.append(dict({'id': pid, 'level': level, 'text': text}, **extra))
        print(('PROBLEM: ' if level == 'bad' else 'UWAGA: ') + text)


# ---------------------------------------------------------------- pobieranie
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def get(url, ua=CHECK_UA, tries=3, wait=8):
    """Zwraca (kod, adres końcowy, treść). Kod 0 = brak połączenia, 'petla' = przekierowania w kółko."""
    code = 0
    for attempt in range(tries):
        target, seen = url, set()
        try:
            while True:
                req = urllib.request.Request(target, headers={
                    'User-Agent': ua, 'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.5', 'Cache-Control': 'no-cache'})
                try:
                    with OPENER.open(req, timeout=25) as res:
                        return res.status, target, res.read()
                except urllib.error.HTTPError as e:
                    code = e.code
                    if e.code in (301, 302, 303, 307, 308) and e.headers.get('Location'):
                        seen.add(target)
                        target = urljoin(target, e.headers['Location'])
                        if target in seen or len(seen) > 5:
                            return 'petla', target, b''
                        continue
                    if e.code < 500 and e.code not in (408, 429):
                        return e.code, target, e.read()
                    break
        except Exception as e:  # sieć, przekroczony czas
            print('  %s: %s' % (target, e.__class__.__name__))
            code = 0
        if attempt < tries - 1:
            time.sleep(wait * (attempt + 1))
    return code, url, b''


def parse_time(value):
    return datetime.fromisoformat(str(value).replace('Z', '+00:00'))


# ---------------------------------------------------------------- dane i strona
def load_data():
    docs = {}
    for name in DATA:
        path = 'data/%s.json' % name
        try:
            with open(path, encoding='utf-8') as f:
                docs[name] = json.load(f)
        except Exception as e:
            docs[name] = None
            problem('data:' + name, 'bad', 'Plik %s jest uszkodzony albo go brakuje (%s).' % (path, e.__class__.__name__))
    calc = docs['calculator'] or {}
    active = [m for m in calc.get('models') or [] if m.get('active') is not False]
    if docs['calculator'] is not None and not any(to_num(p) > 0 for m in active for p in (m.get('prices') or {}).values()):
        problem('calc:empty', 'bad', 'W kalkulatorze nie ma ani jednego modelu z ceną.')
    return docs


def to_num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0


def site_address():
    with open('index.html', encoding='utf-8') as f:
        m = re.search(r'<link rel="canonical" href="(https://[^"]+/)"', f.read())
    if not m:
        raise SystemExit('BŁĄD: w index.html brakuje adresu strony (link rel="canonical").')
    return m.group(1)


def last_commit_age():
    try:
        out = subprocess.run(['git', 'log', '-1', '--format=%ct'], capture_output=True, text=True, timeout=20).stdout.strip()
        return time.time() - int(out)
    except Exception:
        return 0


def check_live(base, pages_age):
    found = {}

    def one(path):
        code, _, body = get(urljoin(base, path))
        return path, code, body

    with ThreadPoolExecutor(6) as pool:
        for path, code, body in pool.map(one, PAGES):
            text = body.decode('utf-8', 'replace')
            name = path or 'strona główna'
            if code != 200:
                problem('page:' + (path or 'index'), 'bad', 'Nie otwiera się %s (błąd %s).' % (name, code or 'połączenia'))
            elif 'BanSwap' not in text:
                problem('page:' + (path or 'index'), 'bad', 'Pod adresem %s jest inna treść niż powinna.' % name)
            for ref in re.findall(r'(?:src|href)="((?:\.\./)?assets/[^"#]+|admin\.(?:js|css)[^"]*)"', text):
                found.setdefault(urljoin(urljoin(base, path), ref), name)
        for url, code, _ in pool.map(lambda u: (u,) + get(u)[:2], sorted(found)):
            if code != 200:
                rel = url[len(base):].split('?')[0]
                problem('file:' + rel, 'bad', 'Brakuje pliku %s, którego używa %s (błąd %s).' % (rel, found[url], code or 'połączenia'))
        stale = []
        for path, code, body in pool.map(one, ['data/%s.json' % n for n in DATA]):
            try:
                live = json.loads(body.decode('utf-8'))
            except ValueError:
                live = None
            if code != 200 or live is None:
                problem('live:' + path, 'bad', 'Strona nie może wczytać %s (błąd %s).' % (path, code or 'połączenia'))
                continue
            try:
                with open(path, encoding='utf-8') as f:
                    if json.load(f) != live:
                        stale.append(path)
            except Exception:
                pass
    if stale and pages_age > PUBLISH_MINUTES * 60:
        problem('publish', 'bad', 'Strona nie pokazuje ostatnich zmian (%s). Zapisz w panelu dowolną zmianę, a gdy to nie pomoże, '
                'sprawdź publikacje na koncie Cloudflare (Workers & Pages → projekt strony → Deployments).' % ', '.join(stale))
    print('Strona: %d podstron, %d plików, dane: %s' % (len(PAGES), len(found), 'nieaktualne: ' + ', '.join(stale) if stale else 'aktualne'))


def hook_address(site):
    v = str(((site or {}).get('contact') or {}).get('discordHook') or '').strip()
    if v.startswith('b64r:'):
        try:
            v = base64.b64decode(v[5:]).decode('ascii')[::-1]
        except Exception:
            return ''
    return v if HOOK_RE.match(v) else ''


def check_hook(site):
    hook = hook_address(site)
    contact = (site or {}).get('contact') or {}
    if not hook:
        if not contact.get('formEndpoint'):
            problem('hook:none', 'warn', 'Zgłoszenia z wyceny nie trafiają na Discorda, bo nie ustawiono webhooka (panel → Kontakt i linki).')
        return ''
    code, _, _ = get(hook)
    print('Discord: %s' % ('webhook działa' if code == 200 else 'odpowiedź %s' % code))
    if code in (401, 403, 404):
        problem('hook:dead', 'bad', 'Discord nie przyjmuje zgłoszeń: webhook został usunięty. Utwórz nowy i wklej go w panelu → Kontakt i linki.')
        return ''
    return hook


def check_scan(market):
    if not market:
        return
    try:
        age = datetime.now(timezone.utc) - parse_time(market.get('updatedAt'))
    except ValueError:
        problem('scan:old', 'bad', 'Nie wiadomo, kiedy był ostatni skan rynku.')
        return
    print('Skan rynku: %.1f dnia temu' % (age.total_seconds() / 86400))
    if age > timedelta(days=SCAN_MAX_DAYS):
        problem('scan:old', 'bad', 'Skan rynku nie zrobił się od ponad %d dni. Uruchom go w panelu: Kalkulator → Ceny z rynku → Skanuj teraz.' % SCAN_MAX_DAYS)


# ---------------------------------------------------------------- ogłoszenia
def offer_state(platform, code, final, body):
    """'ok', 'dead' albo 'unknown' (np. serwis nie wpuścił automatu)."""
    if code in (404, 410) or (code == 'petla' and platform == 'allegro-lokalnie'):
        return 'dead'
    if code != 200:
        return 'unknown'
    text = body.decode('utf-8', 'replace')
    if platform == 'olx':
        if '/oferta/' not in urlparse(final).path:
            return 'dead'  # OLX przeniósł na listę ogłoszeń
        m = re.search(r'window\.__PRERENDERED_STATE__\s*=\s*("(?:[^"\\]|\\.)*")', text)
        try:
            ad = json.loads(json.loads(m.group(1))).get('ad') or {}
        except (AttributeError, ValueError):
            return 'unknown'
        if ad.get('statusCode') in (404, 410) or (ad.get('ad') or {}).get('isActive') is False:
            return 'dead'
        return 'ok' if (ad.get('ad') or {}).get('title') else 'unknown'
    if platform == 'allegro-lokalnie':
        plain = html.unescape(text)
        if re.search(r'"isAvailable"\s*:\s*false', plain):
            return 'dead'
        shown = re.sub(r'\s+', ' ', html.unescape(re.sub(r'(?s)<(script|style)[^>]*>.*?</\1>|<[^>]+>', ' ', text)))
        if ENDED_RE.search(shown):
            return 'dead'
        return 'ok' if re.search(r'"isAvailable"\s*:\s*true', plain) else 'unknown'
    return 'ok'


def check_listings(listings, deadline):
    items = [i for i in (listings or {}).get('items') or [] if i.get('status') in ('active', 'reserved') and i.get('url')]
    items.sort(key=lambda i: str(i.get('id')))
    if items:  # przy wielu ogłoszeniach każdego dnia zaczynamy od innego
        first = datetime.now(timezone.utc).toordinal() * 7 % len(items)
        items = items[first:] + items[:first]
    count = {'ok': 0, 'dead': 0, 'unknown': 0}
    blocked, last = set(), {}
    for it in items:
        url = str(it['url'])
        platform = import_offer.platform_for(urlparse(url).hostname) or 'other'
        if platform == 'allegro' or platform in blocked or time.time() > deadline:
            count['unknown'] += 1
            continue
        lo, hi = PAUSE.get(platform, (1, 2))
        time.sleep(max(0, last.get(platform, 0) + random.uniform(lo, hi) - time.time()))
        code, final, body = get(url, ua=import_offer.UA, tries=2, wait=20)
        last[platform] = time.time()
        if code in (403, 429):
            blocked.add(platform)
        state = offer_state(platform, code, final, body)
        count[state] += 1
        if state == 'dead':
            problem('listing:%s' % it.get('id'), 'warn', 'Ogłoszenie „%s” na %s jest już nieaktywne. Oznacz je jako sprzedane albo wklej nowy link.' % (
                it.get('title') or 'bez tytułu', {'olx': 'OLX', 'allegro-lokalnie': 'Allegro Lokalnie'}.get(platform, 'podanej stronie')), listing=it.get('id'), url=url)
    print('Ogłoszenia: %d aktywnych, linki działają: %d, nieaktywne: %d, nie sprawdzono: %d' % (len(items), count['ok'], count['dead'], count['unknown']))


def check_size():
    total = count = 0
    for folder, dirs, files in os.walk('.'):
        if '.git' in dirs:
            dirs.remove('.git')
        total += sum(os.path.getsize(os.path.join(folder, f)) for f in files)
        count += len(files)
    mb = total / 1048576
    print('Rozmiar strony: %.0f MB, plików: %d' % (mb, count))
    if mb > MAX_SITE_MB or count > MAX_FILES:
        problem('size', 'warn', 'Strona zajmuje %.0f MB i ma %d plików, a mieści się najwyżej ok. 1000 MB i 20 000 plików. '
                'Usuń stare, sprzedane ogłoszenia ze zdjęciami.' % (mb, count))


# ---------------------------------------------------------------- wynik
def notify(hook, new):
    lines = ['• ' + p['text'] for p in new]
    body = json.dumps({
        'username': 'BanSwap – kontrola strony', 'allowed_mentions': {'parse': []},
        'content': ('⚠️ Codzienna kontrola strony:\n' + '\n'.join(lines))[:1900],
    }).encode('utf-8')
    for _ in range(3):
        try:
            req = urllib.request.Request(hook + '?wait=true', data=body, headers={'Content-Type': 'application/json', 'User-Agent': CHECK_UA})
            with urllib.request.urlopen(req, timeout=20):
                print('Wysłano powiadomienie na Discorda.')
                return
        except Exception as e:
            print('Discord: nie udało się wysłać powiadomienia (%s)' % getattr(e, 'code', e.__class__.__name__))
            time.sleep(5)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true', help='tylko sprawdź: nic nie zapisuj, nie sprzątaj i nie wysyłaj')
    ap.add_argument('--base', default='', help='adres strony (domyślnie z index.html)')
    ap.add_argument('--max-minutes', type=float, default=8, help='limit czasu na sprawdzanie ogłoszeń')
    args = ap.parse_args()

    base = args.base or site_address()
    age = last_commit_age()
    docs = load_data()
    check_live(base, age)
    hook = check_hook(docs['site']) if docs['site'] else ''
    check_scan(docs['market'])
    check_listings(docs['listings'], time.time() + args.max_minutes * 60)
    check_size()

    try:
        with open(HEALTH, encoding='utf-8') as f:
            before = json.load(f)
    except Exception:
        before = {}
    known = {p.get('id') for p in before.get('problems') or []}
    new = [p for p in problems if p['id'] not in known]
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    if args.dry_run:
        print('Tryb testowy: nic nie zapisano i nic nie wysłano. Nowe problemy: %d' % len(new))
    else:
        import_offer.cleanup('')
        # Zapis tylko przy zmianie (albo raz na miesiąc, żeby GitHub nie wyłączył zadań)
        if before.get('problems') != problems or age > KEEPALIVE_DAYS * 86400:
            with open(HEALTH, 'w', encoding='utf-8', newline='\n') as f:
                json.dump({'changedAt': now, 'problems': problems}, f, ensure_ascii=False, indent=1)
                f.write('\n')
        if new and hook:
            notify(hook, new)

    bad = [p for p in problems if p['level'] == 'bad']
    summary = '\n'.join('- %s %s' % ('❌' if p['level'] == 'bad' else '⚠️', p['text']) for p in problems) or '✅ Wszystko działa.'
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write('## Kontrola strony\n\n%s\n' % summary)
        for p in problems:
            print('::%s::%s' % ('error' if p['level'] == 'bad' else 'warning', p['text']))
    print('\n' + summary)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
