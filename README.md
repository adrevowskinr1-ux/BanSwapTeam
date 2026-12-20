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
| `admin/` | Ukryty panel admina (nie jest podlinkowany na stronie) |

## Panel admina

Adres: https://adrevowskinr1-ux.github.io/BanSwapTeam/admin/
(albo kliknij 5 razy szybko w „©” w stopce dowolnej strony).

W panelu można:

- dodawać, edytować i usuwać ogłoszenia (zdjęcia, cena, link do OLX/Allegro, status: dostępne / zarezerwowane / sprzedane / ukryte),
- zmieniać ceny w kalkulatorze (też hurtowo o % lub zł), dodawać modele, warianty pamięci, pytania i opcje,
- wczytać ceny z pliku CSV (np. statystyki OLX: Model, Pamięć, Mediana, Liczba) z podglądem zmian,
  ustawieniem procentu mediany i automatycznym pomijaniem podejrzanych cen,
- edytować teksty strony, FAQ, dane kontaktowe, linki do profili i pasek z promocją,
- ustawić webhook Discorda, na który przychodzą zgłoszenia z kalkulatora (Kontakt i linki),
- oglądać podgląd zmian przed publikacją.

### Jak to działa

Strona nie ma serwera. Panel zapisuje zmiany jako commity w tym repozytorium
(pliki w `data/` i zdjęcia w `uploads/`) przez API GitHuba, a GitHub Pages
publikuje je automatycznie w ok. 1 minutę.

Przy pierwszym logowaniu na danym urządzeniu panel prosi o token GitHub:

1. https://github.com/settings/personal-access-tokens/new (token „fine-grained”).
2. Repository access → *Only select repositories* → `BanSwapTeam`.
3. Permissions → `Contents: Read and write` i `Actions: Read and write` (automatyczny import z OLX/Allegro),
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
uploads/               zdjęcia wgrane z panelu
admin/                 panel admina
```
