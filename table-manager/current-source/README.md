# current-source

Dwie gotowe paczki stołu. Table Manager kopiuje wybraną do `public/vtt/user/<username>/<slug>/` i zapisuje świeży `.env`. Tego katalogu nie serwuje HTTP.

- `mode_1/` — klasyczny stół. Wynik `scripts/build.bat` albo `scripts/build_pl.bat` (`build/mode_1/`). Potrzebne: `index.php`, `assets/index.js`, `backend/api.php`, `backend/vendor/autoload.php`, `backend/src/Ttrpg/`, `deploy-env.php`.
- `mode_2/` — stół z widgetami. Wynik `scripts/build_mode2.bat` (`build/mode_2/`) plus `VERSION` i katalog `widgets/l5r`. Potrzebne: `index.php`, `api.php`, `app/index.js`, `widgets/dice.html`.

Obie paczki mają moduł L5R w środku. O włączeniu na konkretnym stole decyduje `VTT_ENABLE_L5R` w jego `.env`, ustawiane z panelu admina. Wybór `mode_1` albo `mode_2` przy tworzeniu stołu jest trwały.

GitHub Actions uruchamia Composer dla mode_1 i wgrywa `current-source/mode_1/backend/vendor`. Katalogu `vendor/` panelu Laravel ten krok nie rusza. Stare płaskie resztki w `current-source/` (`index.php`, `backend/`, `assets/`) FTP zostawia — można je usunąć ręcznie.
