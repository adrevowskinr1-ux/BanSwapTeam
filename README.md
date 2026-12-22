# BanSwap Team – strona

Strona skupu i sprzedaży telefonów, hostowana na GitHub Pages:
https://adrevowskinr1-ux.github.io/BanSwapTeam/

## Strony

| Plik | Co to jest |
| --- | --- |
| `index.html` | Strona główna |
| `wycena.html` | Kalkulator wyceny (stary adres `kalkulator1.html` przekierowuje tutaj) |
| `ogloszenia.html` | Lista telefonów na sprzedaż |
| `ogloszenie.html?id=…` | Pojedyncze ogłoszenie z przyciskiem „Kup na OLX / Allegro Lokalnie” |
| `regulamin.html`, `polityka-prywatnosci.html` | Dokumenty, treść z `data/legal.json` (edycja: panel → Treść strony) |
| `admin/` | Ukryty panel admina (nie jest podlinkowany na stronie) |

## Panel admina

Adres: https://adrevowskinr1-ux.github.io/BanSwapTeam/admin/
(albo kliknij 5 razy szybko w „©” w stopce dowolnej strony).

W panelu można:

- dodawać, edytować i usuwać ogłoszenia (zdjęcia, cena, link do OLX/Allegro, status: dostępne / zarezerwowane / sprzedane / ukryte),
- zmieniać ceny w kalkulatorze (też hurtowo o % lub zł), dodawać modele, warianty pamięci, pytania i opcje,
- brać ceny z rynku: automatyczny skan OLX (raz dziennie albo przyciskiem „Skanuj teraz”) albo plik CSV
  (np. statystyki OLX: Model, Pamięć, Mediana, Liczba), z podglądem zmian, ustawieniem procentu mediany
  i automatycznym pomijaniem podejrzanych cen; pod każdą ceną modelu widać medianę z OLX,
- sprawdzić i wyrównać ceny (większa pamięć droższa, nowszy i lepszy model nie tańszy),
- edytować teksty strony, FAQ, regulamin, politykę prywatności, dane właściciela i kontakt, linki do profili i pasek z promocją,
- ustawić webhook Discorda, na który przychodzą zgłoszenia z kalkulatora (Kontakt i linki),
- oglądać podgląd zmian przed publikacją,
- sprawdzić „Stan strony” na pulpicie: czy dochodzą zgłoszenia, czy skan jest świeży, czy linki do ogłoszeń żyją,
- cofnąć zmiany: Ustawienia → Cofnij zmiany wczytuje wcześniejszą wersję cen, tekstów albo dokumentów.

Przed zapisaniem cen panel ostrzega, gdy coś wygląda na literówkę: zmiana o ponad 40% albo cena skupu
nie niższa niż typowa cena na rynku.

### Jak to działa

Strona nie ma serwera. Panel zapisuje zmiany jako commity w tym repozytorium
(pliki w `data/` i zdjęcia w `uploads/`) przez API GitHuba, a GitHub Pages
publikuje je automatycznie w ok. 1 minutę.

Przy pierwszym logowaniu na danym urządzeniu panel prosi o token GitHub:

1. https://github.com/settings/personal-access-tokens/new (token „fine-grained”).
2. Repository access → *Only select repositories* → `BanSwapTeam`.
3. Permissions → `Contents: Read and write` i `Actions: Read and write` (import z OLX/Allegro i skan rynku),
   opcjonalnie `Pages: Read-only`, żeby panel pokazywał postęp publikacji.
4. Wklej token w panelu i ustal hasło. Token jest szyfrowany tym hasłem i zostaje tylko w tej przeglądarce.

Kolejne logowania na tym urządzeniu wymagają już tylko hasła.

### Import ogłoszenia z linku

W edytorze ogłoszenia wystarczy wkleić link do oferty z OLX albo Allegro Lokalnie.
Panel uruchamia workflow `.github/workflows/import-offer.yml` (GitHub Actions), który skryptem
`.github/scripts/import_offer.py` pobiera tytuł, cenę, model, pamięć, kolor, stan, baterię,
miasto, opis i zdjęcia, zapisuje je w `imports/<id>.json` i `uploads/listings/<id>/`,
a panel wypełnia nimi formularz. Wypełniane jest tylko to, co jest podane w ogłoszeniu.
Niezapisane importy są automatycznie sprzątane po 3 dniach.
Przycisk „Dodaj na moją stronę” we wtyczce *Deal Analyzer* otwiera `/admin/#/ogloszenia/nowe/<zakodowany link>`,
czyli ten sam formularz z wklejonym już linkiem.

### Skan rynku OLX

Workflow `.github/workflows/market-scan.yml` uruchamia się sam raz dziennie (zaplanowany na noc, ale GitHub zwykle opóźnia go do ok. 10:00), a na żądanie
przyciskiem „Skanuj teraz” (Kalkulator → Modele i ceny → Ceny z rynku). Skrypt `.github/scripts/market_scan.py`
przegląda na OLX używane telefony każdego aktywnego modelu z kalkulatora (najnowsze ogłoszenia, ok. 50 na stronę),
odrzuca oferty firm, telefony uszkodzone, zablokowane, części i ceny odstające, a z ofert jasno opisanych
jako sprawne liczy medianę, kwartyle, średnią, minimum i maksimum dla każdej pamięci (do 30 ogłoszeń na wariant
i więcej). Reguły rozpoznawania usterek są takie same jak we wtyczce *OLX iPhone Market Analyzer 1.2.0*.

Wersje, które mają na OLX mniej niż 10 ogłoszeń (np. 512 GB i 1 TB), skrypt uzupełnia prywatnymi ogłoszeniami
z Allegro Lokalnie. Cena musi przy tym pasować do mediany tej samej albo najbliższej pamięci, bo wiszą tam też
stare, mocno zawyżone oferty. Jeśli Allegro Lokalnie odmówi, zostają same ceny z OLX.

Wynik trafia do `data/market.json` — zapisywane są tylko liczby, bez tytułów, opisów i danych sprzedających.
Ten sam plik jest dostępny publicznie pod adresem strony (`/data/market.json`), więc mogą z niego korzystać
też inne narzędzia. Wtyczka *OLX iPhone Deal Analyzer* bierze z niego mediany, a z `data/calculator.json` ceny skupu
(propozycja dla sprzedającego nigdy ich nie przekracza). Skan trwa zwykle 30–40 minut. Jeśli któregoś modelu nie uda się
sprawdzić, zostają jego ceny z poprzedniego skanu (z datą). Ręcznie, w zakładce Actions na GitHubie, można też
uruchomić skan tylko wybranych modeli albo w trybie testowym.

GitHub wyłącza zaplanowane workflow w repozytoriach bez aktywności przez 60 dni. Codzienne skany i kontrola strony
temu zapobiegają, a gdyby mimo to się wyłączyły, na pulpicie panelu pojawi się przycisk „Włącz”.

Skan rozpoznaje też przyszłe modele (iPhone 19, 20 itd., także Air, Fold i Ultra). Wystarczy dodać model w kalkulatorze
pod taką nazwą, jaką ma w filtrach OLX.

### Codzienna kontrola strony

Workflow `.github/workflows/site-check.yml` uruchamia raz dziennie skrypt `.github/scripts/site_check.py`, który sprawdza:

- czy otwierają się wszystkie strony, ich pliki i dane i czy strona pokazuje ostatnio zapisane zmiany,
- czy webhook Discorda działa (tylko go odczytuje, nic nie wysyła),
- czy skan rynku nie jest starszy niż 3 dni,
- czy ogłoszenia na OLX i Allegro Lokalnie są jeszcze aktywne (OLX zdejmuje je zwykle po 30 dniach),
- czy strona nie zbliża się do limitu miejsca GitHuba.

Problemy zapisuje w `data/health.json` (widać je na pulpicie panelu), a o nowych wysyła jedną wiadomość na kanał
ze zgłoszeniami. Przy poważnym problemie zadanie kończy się błędem i GitHub wysyła e-mail do właściciela.
Skrypt sprząta też niezapisane importy ogłoszeń starsze niż 3 dni.

### Co trzeba robić samodzielnie

- **Raz w roku nowy token GitHub.** Panel przypomina 30 dni wcześniej, jeśli wpiszesz datę ważności (Ustawienia).
- **Ogłoszenia:** oznaczyć jako sprzedane albo wkleić nowy link, gdy kontrola zgłosi, że oferta wygasła.
- **Zgłoszenia na Discordzie:** usuwać te starsze niż okres podany w polityce prywatności (domyślnie 12 miesięcy).
- **Nowe iPhone'y:** dodać model w kalkulatorze po premierze.

### Zmiana adresu strony

Adres jest wpisany w kilku miejscach: `<link rel="canonical">` i znaczniki `og:` w plikach `*.html`, `sitemap.xml`, `robots.txt`, ten plik
oraz stała `SITE_BASE` we wtyczce *Deal Analyzer*. Codzienna kontrola bierze go z `index.html`.

### Edycja plików lokalnie

Panel robi commity bezpośrednio na GitHubie, więc przed edycją plików na komputerze
zrób `git pull`, żeby mieć najnowsze ogłoszenia i ceny.

## Struktura

```
assets/css/style.css   wspólny wygląd
assets/js/common.js    nagłówek, stopka, ikony, wczytywanie danych
assets/js/*.js         skrypty poszczególnych stron
data/site.json         treści strony, kontakt, linki
data/calculator.json   modele, ceny i opcje kalkulatora
data/listings.json     ogłoszenia
data/legal.json        regulamin, polityka prywatności i dane właściciela
data/market.json       mediany cen z ostatniego skanu OLX
data/health.json       wynik codziennej kontroli strony
uploads/               zdjęcia wgrane z panelu
admin/                 panel admina
```
