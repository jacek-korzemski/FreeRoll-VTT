# FreeRoll Table Manager

Panel do zakładania i kasowania stołów FreeRoll VTT. Laravel + Livewire + SQLite.
Każdy stół to kopia paczki z `current-source/mode_1/` albo `current-source/mode_2/`. Wybór przy tworzeniu jest trwały.

## Wymagania

- PHP 8.3+
- Composer
- Node.js 18+ (tylko do zbudowania CSS/JS panelu: `npm run build`)
- Apache z `mod_rewrite` (albo nginx — patrz niżej)
- Gotowa paczka VTT z `scripts/build.bat` w katalogu głównym repozytorium FreeRoll

## Instalacja

```bash
cd table-manager
composer install
copy .env.example .env   # Windows: copy  |  Linux: cp .env.example .env
php artisan key:generate
```

Upewnij się, że w `.env` jest `DB_CONNECTION=sqlite`. Utwórz plik bazy i migracje:

```bash
php artisan migrate
npm install
npm run build
```

Katalogi `database/` oraz `storage/` i `public/vtt/` muszą być zapisywalne przez użytkownika serwera WWW.

Domyślnie `SEO=false`: adres `/` to logowanie, tak jak dotychczas. `SEO=true` włącz tylko na witrynie, która ma być w wyszukiwarce (razem z prawdziwym `APP_URL`). Wtedy `/` jest stroną o stole, a `/jak-grac` tutorialem. Deploy FTP nie wgrywa `.env`; flagę ustawia sekret GitHub `SEO` (`true` albo `false`) w środowisku `FTP_SERVER`. Pusty sekret zostawia wartość już zapisaną na serwerze. Jeśli na serwerze leży `bootstrap/cache/config.php`, ten krok go usuwa, żeby Laravel przeczytał nową flagę.

## Paczka źródłowa (`current-source/`)

1. W katalogu głównym FreeRoll odpal `scripts/build.bat` (albo `scripts/build_pl.bat`) oraz `scripts/build_mode2.bat`. Wymaga **Node.js** i **Composer** (Composer tylko dla mode_1).
2. Skrypty wgrywają gotowe paczki do `table-manager/current-source/mode_1/` i `current-source/mode_2/`.
3. W `current-source/mode_1/` muszą być m.in.:
   - `index.php`
   - `assets/index.js`
   - `backend/api.php`
   - `backend/vendor/autoload.php`
   - `backend/src/Ttrpg/`
   - `backend/include/telemetry.php`
   - `backend/include/storage-quota.php`
   - `deploy-env.php`
4. W `current-source/mode_2/` muszą być `index.php`, `api.php`, `app/index.js`, `widgets/dice.html` i `widgets/l5r/`.

Table Manager **nie** odpala `npm run build` ani `composer install` przy tworzeniu stołu. Paczka musi być już złożona. Obie paczki zawierają moduł L5R. Nowy stół ma L5R wyłączone. Admin włącza je na stronie stołu w `/admin`. Flaga zostaje w `.env` stołu, więc „Aktualizuj stół” jej nie kasuje.

Deploy FTP sam uruchamia Composer i wgrywa `current-source/mode_1/backend/vendor`. Katalog `vendor/` Laravela zostaje na serwerze. FTP nie kasuje plików usuniętych z repozytorium, więc stare płaskie resztki w `current-source/` (`index.php`, `backend/`, `assets/`) można usunąć ręcznie.

## Apache

**DocumentRoot musi wskazywać na `table-manager/public`.**

Panel: `https://domena.pl/` (logowanie, rejestracja, lista stołów).  
Stoły: `https://domena.pl/vtt/user/<username>/<slug>/`

Laravelowe `.htaccess` serwuje istniejące pliki i katalogi bez przepisywania do `index.php`, więc sklonowane stoły działają jak zwykłe paczki PHP.

## nginx (szkic)

```nginx
root /ścieżka/table-manager/public;
index index.php;

location /vtt/ {
    try_files $uri $uri/ $uri/index.php?$query_string;
}

location / {
    try_files $uri $uri/ /index.php?$query_string;
}

location ~ \.php$ {
    include fastcgi_params;
    fastcgi_pass unix:/run/php/php-fpm.sock;
    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
}
```

Zablokuj odczyt `.env` i `backend/data/*.json` (paczka VTT ma własne `.htaccess`; na nginx trzeba to powtórzyć w `location`).

## Użytkownicy i stoły

- Rejestracja: imię, **username** (slug w URL, bez zmian później), e-mail, hasło.
- Maks. **3 stoły** na konto.
- Limit wgranych materiałów: **50 MB na stół** (tokeny, mapy, tła, szablony HTML, PDF). Przy 3 stołach to **150 MB na konto**. Zmiana: `VTT_TABLE_UPLOAD_QUOTA_MB` w `.env` Table Managera (trafia do `.env` każdego stołu).
- Przy tworzeniu: nazwa, hasło gracza, hasło MG, język (`pl` / `en`).
- Hasła można potem zmienić w panelu (zapis do SQLite i do `.env` stołu).
- Usunięcie stołu kasuje katalog i rekord.

Adres stołu: `/vtt/user/{username}/{slug}/`  
To samo trafia do `VTT_BASE_PATH` w `.env` instancji.

## Panel admina

Dostęp **tylko** przez bezpośredni adres `/admin` (brak linku w UI gracza). Login i hasło są w [`config/admin.php`](config/admin.php), nie w bazie — zmień je przed produkcją.

Domyślnie: `admin` / `freeroll-admin`.

Panel pokazuje stoły, hasła VTT (gracz/MG), pliki uploadów, `state.json` i analitykę (logowania, sesje obecności, interakcje). Telemetria powstaje w instancji VTT (`backend/data/telemetry/`) po zbudowaniu nowej paczki i utworzeniu stołu.

## Dev lokalnie

```bash
php artisan serve
```

Wbudowany serwer PHP serwuje pliki z `public/`, więc stoły pod `/vtt/user/...` też działają, o ile `current-source/mode_1/` i `current-source/mode_2/` są wgrane.
