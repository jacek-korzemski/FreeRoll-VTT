# current-source

Tutaj wgraj **zawartość** katalogu `build/mode_1/` z FreeRoll VTT (wynik `scripts/build.bat` / `scripts/build_pl.bat`).

Wymagane pliki:

- `index.php`
- `assets/index.js`
- `backend/api.php`
- `backend/vendor/autoload.php` (wynik `composer install` w `scripts/build.bat`)
- `backend/src/Ttrpg/`
- `backend/include/telemetry.php`
- `deploy-env.php`

Ten katalog nie jest dostępny przez HTTP. Table Manager kopiuje go do `public/vtt/user/<username>/<slug>/` przy tworzeniu stołu i zapisuje świeży `.env` (hasła, `VTT_BASE_PATH`, język).
