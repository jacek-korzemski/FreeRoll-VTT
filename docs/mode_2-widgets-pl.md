# mode_2: tworzenie widgetów (PL)

English version: [mode_2-widgets-en.md](mode_2-widgets-en.md)

`tables/mode_2` to stół-pulpit z widgetami. Ekran to jedna siatka (kolumny x wiersze). Każde okno na niej to **widget**: jeden zwykły plik `.html` z własnym `<style>` i `<script>`. Stół opakowuje go, synchronizuje jego dane i pozwala widgetom ze sobą rozmawiać. Do napisania widgetu nie potrzeba żadnego buildu.

- [Szybki start](#szybki-start)
- [Budowa widgetu](#budowa-widgetu)
- [Manifest](#manifest)
- [Dokumentacja API `VTT`](#dokumentacja-api-vtt)
- [Rzuty i `@pola`](#rzuty-i-pola)
- [Rozmowa między widgetami](#rozmowa-między-widgetami)
- [Przykład: pula tokenów losu i karta postaci](#przykład-pula-tokenów-losu-i-karta-postaci)
- [Własne widgety gracza](#własne-widgety-gracza)
- [Oczko, kłódka i uprawnienia](#oczko-kłódka-i-uprawnienia)
- [Pliki (assety)](#pliki-assety)
- [Stary szablon jako karta postaci](#stary-szablon-jako-karta-postaci)
- [Bezpieczeństwo](#bezpieczeństwo)
- [Uruchamianie mode_2](#uruchamianie-mode_2)

## Szybki start

1. Zapisz jako `hello.html`:

```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<script type="application/json" id="vtt-manifest">
{ "name": "Hello", "size": [3, 2] }
</script>
<style>
  button { font-size: 18px; }
</style>
</head>
<body>
  <p>Kliknięcia: <b id="n">0</b></p>
  <button id="b">Klik</button>
<script>
  VTT.ready(function () {
    var n = document.getElementById('n');
    n.textContent = VTT.state.get('clicks', 0);
    VTT.state.onChange(function () { n.textContent = VTT.state.get('clicks', 0); });
    document.getElementById('b').onclick = function () {
      VTT.state.set('clicks', VTT.state.get('clicks', 0) + 1);
    };
  });
</script>
</body>
</html>
```

2. Otwórz **Files** (MG), utwórz folder `widgets` i wgraj tam `hello.html` (`files/widgets/hello.html`).
3. Kliknij **+ Widget** i wybierz „Hello”. Otwórz oczko, żeby pokazać go graczom, i kłódkę, żeby mogli klikać.

Widgety wbudowane leżą w `tables/mode_2/widgets/` i są napisane dokładnie tak samo. To najlepsze przykłady: `text.html`, `image.html`, `images.html`, `card.html`, `cards.html`, `dice.html`, `dice3d.html`, `fate-die.html`, `l5r.html`, `sheet.html`, `map.html`, `whiteboard.html`, `assets.html`, `pool.html`, `initiative.html`, `clocks.html`, `torch.html`, `deck.html`, `tables.html`, `datatables.html`, `handout.html`, `safety.html`, `party.html`, `chat.html`, `adventure.html`, `pdf.html`, `pdf-legacy.html`. `dice.html` ma zwykłe kości, kości Losu i L5R. `fate-die.html` to same kości Losu, `l5r.html` to same kości L5R. Obrazki ścianek L5R są w `widgets/l5r/`. `images.html` („Obrazki”) to galeria: wiele grafik w jednym widgecie, przewijanie strzałkami, miniaturami i gestem, dopasowanie jak w Obrazku. Edytuje ten, kto ma odblokowany widget; pozostali tylko przewijają. Ramka widgetu Karta (`card.html`) jest w `widgets/card/`: białe tło wycięte, górne pole przyjmuje grafikę (`VTT.assets.pick` albo upuszczenie `map-asset`), dolny pergamin to tekst ze scrollem. Przycisk „Graczom” zapisuje kopię w widgecie Karty (`cards.html`). `cards.html` („Karty”, singleton, `gm_only`) to talia: MG buduje karty, przełącza je na pasku i puszcza pojedyncze graczom. Gracze widzą karuzelę samych udostępnionych kart. Kopia zostaje w talii, więc zamknięcie widgetu Karta jej nie zabiera. Karty może dołączyć później, dopóki źródłowa Karta jeszcze jest na stole: wtedy zabiera oczekującą kopię. `torch.html` („Pochodnia”) to pasek odliczania: MG ustawia czas i klika start, a ogień z `widgets/torch/` schodzi za ramką, bez cyfr. `adventure.html` („Przygoda”, singleton, `gm_only`) to notes MG z listą wpisów, zakładkami, edytorem WYSIWYG z widokiem HTML (własny kod i tabelki wklejone ze strony), linkami między wpisami, klikalnymi formułami kości, obrazkami z assetów oraz eksportem/importem ZIP. Dane trzyma w kluczach `gm:adv.*`, więc gracze ich nie dostają nawet wtedy, gdy widget zostanie pokazany. `dice3d.html` („Kości 3D”) to rzuty 3D, patrz niżej. `pdf.html` i `pdf-legacy.html` to tylko manifest z polem `host`: stół rysuje je sam, nie w ramce.

`assets.html` („Assety”) i `map.html` („Mapa”) składają scenę taktyczną. Narzędzie (zaznaczanie, stawianie, gumki, edycja elementów, ping) to kursor tego klienta: `VTT.tool`. Żyje tylko w pamięci przeglądarki, nie w `state.json`, i znika po odświeżeniu. Escape, prawy przycisk i zamknięcie widgetu, który narzędzie ustawił, też je odkładają. Ten sam kursor działa na każdej otwartej mapie; tokeny i elementy zostają osobne dla każdej mapy.

Assety pokazują bibliotekę: zakładka elementy albo tokeny, źródło stół albo `global/map|tokens`. Klik grafiki bierze ją do ręki, ponowny klik odkłada. Przeciągnięcie (`map-asset`) stawia obiekt na mapie pod kursorem i nie zmienia narzędzia.

Mapa trzyma każdy token w kluczu `tok.<id>`, a każdy element mapy w `el.<id>` (pole `n` to kolejność rysowania). Notatka MG przy tokenie to `gm:note.<id>` i nie idzie do graczy. Starszy zapis w tablicach `tokens`, `elements` i obiekcie `gm:notes` jest nadal czytany, a gdy da się zapisać, przenoszony jedną paczką `VTT.state.commit` z `expect`. Bez narzędzia lewy przycisk przesuwa mapę, a na tokenie przenosi token. Spacja i lewy przycisk przesuwają mapę także wtedy, gdy narzędzie jest w ręce.

Ping zapisuje `ping` jako `{ x, y, id, by, ts }`. `by` to znacznik instancji mapy. Każda mapa pokazuje animację, a każda poza tą, która ping wysłała, przewija się tak, żeby kratka była na środku. Przy otwarciu widgetu aktualny ping jest tylko zapamiętany, bez animacji. Świeżość nie zależy od zegara klienta.

Mgła wojny jest w publicznym kluczu `fog`: `{ on, mode, grid, shapes }`. `mode` to `grid` albo `shapes`. Aktywny jest jeden tryb, drugi zostaje zapisany. Po włączeniu cała plansza jest zakryta. `grid` to bitmapa kratek (`c`, `r`, `bits` w base64, bit 1 = odkryte). `shapes` to warstwa kształtów: prostokąt, elipsa, wielokąt i odręczny obrys, w jednostkach kratki. `reveal` wycina dziurę, `hide` nakłada mgłę z powrotem, a późniejszy kształt przykrywa wcześniejszy. Zaznaczenie kształtu przełącza akcję na jego stan, a Pokaż albo Schowaj zapisuje ten stan z powrotem, więc komnatę da się schować przed sesją i odsłonić później. Pasek mgły widzi tylko rola `gm` (nie wchodzi do `VTT.tool`). Krycie jest stałe: 75% przy roli `gm`, 100% przy roli `player`, także gdy MG ogląda stół gracza. Poza edycją mgła nie łapie kliknięć. Ping zostaje nad nią.

`whiteboard.html` („Tablica”) to wspólny rysunek w grupie Scena. Każdy obiekt jest w `o.<id>` (`pen`, `rect`, `ellipse`, `line`, `arrow`, `text`, `image`; pole `n` to kolejność), a kolor tła w `paper`. Rysuje ten, kto ma `VTT.canEdit`. Obrazek to ścieżka assetu: przycisk woła `VTT.assets.pick`, a upuszczenie `map-asset` stawia grafikę pod kursorem. Cofanie i ponawianie żyje tylko w tej przeglądarce. Dane widgetu mają limit około 400 KB.

`dice3d.html` („Kości 3D”) to rzuty 3D (three.js: d4, d6, d8, d10, d12, d20 i d100 jako dwa d10, dziesiątki + jedności). To osobny widget, a nie tryb zwykłych kości, więc o wyglądzie decyduje gracz: kto ma mocny komputer, dokłada Kości 3D, kto nie, zostaje przy zwykłych kościach albo karcie postaci. Widget ma `"rolls": true`, więc dostaje każdy rzut stołu (z karty postaci, z „Rzutów kością”, z własnego przycisku). Wynik losuje serwer jak zawsze; widget tylko animuje kości tak, żeby wylądowały dokładnie na wylosowanych ściankach. Dzięki temu stół ze zwykłymi kośćmi i Kośćmi 3D pokazuje ten sam wynik. Gdy kości się zatrzymają, pole przygasa i wynik pojawia się na środku. Rzuty Losu i L5R widać tylko jako tekst wyniku. Nie ma `gm_only`: gracz może dodać go jako własny widget, a MG jako widget stołu. Przycisk **Cienie** wyłącza cienie i obniża rozdzielczość (słabszy sprzęt); `prefers-reduced-motion` pomija animację kości i pojawienie się wyniku. Gdy WebGL jest niedostępny, widać sam wynik. Kości rysują się tylko podczas animacji, w spoczynku widget nie zużywa GPU.

Plik jest składany: three.js nie da się załadować z sieci (CSP ramki), więc `three.min.js` (r149) jest wklejony inline. Źródło edytujesz w `tables/mode_2/widgets-src/dice3d/dice3d.src.html`, potem `node scripts/build-dice3d.mjs` zapisuje `widgets/dice3d.html` (commitowany). Manifest musi zostać na początku pliku: serwer czyta z widgetu tylko pierwsze 16 KB.

## Budowa widgetu

- Jeden plik UTF-8. `<style>` w `<head>`, `<script>` gdziekolwiek. Bez zewnętrznych skryptów i arkuszy (ramka je blokuje).
- Działa w `<iframe sandbox="allow-scripts">`. Nie czyta ciasteczek ani DOM stołu i nie woła serwera. Wszystko idzie przez `window.VTT`, które stół wstrzykuje przed Twoim pierwszym skryptem.
- Stół dodaje styl bazowy zgodny z motywem kolorów stołu (te same motywy co w mode_1, patrz [Uruchamianie mode_2](#uruchamianie-mode_2)). Zmienne CSS: `--bg --panel --panel2 --text --dim --accent --accent-text --border --danger --ok`. Używaj ich zamiast stałych kolorów, a widget będzie pasował do każdego motywu. Możesz je dowolnie nadpisać.
- Zaczynaj pracę zawsze w `VTT.ready(function () { ... })`.
- Obrazy i pliki: `VTT.assets.url(ścieżka)`. Identyfikatory `data:` też działają.

## Manifest

Opcjonalny blok JSON na stronie. Serwer czyta go, gdy ktoś dodaje widget:

```html
<script type="application/json" id="vtt-manifest">
{
  "name": "Karta postaci",
  "category": "sheets",
  "size": [5, 5],
  "singleton": false,
  "exports": ["name", "fate"],
  "accepts": ["fate-token"],
  "rolls": false
}
</script>
```

| Pole | Znaczenie |
|---|---|
| `name` | Domyślny tytuł (MG może go zmienić). |
| `category` | Grupa w menu **+ Widget**. Dozwolone: `dice` (Kości), `handouts` (Handouty), `session` (Przebieg), `comms` (Komunikacja), `scene` (Scena), `sheets` (Postacie), `draw` (Losowanie). Puste albo inne trafia do grupy Własne. |
| `size` | Domyślna szerokość i wysokość w komórkach siatki 16×16 px. Minimum to około 8×6 kratek, żeby pasek tytułu dało się chwycić. |
| `singleton` | `true` = może istnieć tylko jedna instancja (np. okno kości). Serwer odrzuci drugą. |
| `exports` | Klucze, które inne widgety mogą czytać. `["*"]` eksportuje wszystko. Brak na liście = prywatne. |
| `accepts` | Rodzaje przeciąganych obiektów, które widget przyjmuje jako cel (`"*"` = każdy). |
| `rolls` | `true` = stół wysyła Ci wspólną historię rzutów (`VTT.rolls`). |
| `chat` | `true` = stół wysyła dziennik czatu (`VTT.chat`). Osobny plik, nie dane widgetu. Dziennik otwiera tylko widget stołu, własny widget gracza go nie otwiera. |
| `gm_only` | `true` = typ może dodać tylko MG. Gracz nie widzi go w **+ Widget**, a serwer odrzuca jego `add` (403). MG dodaje go normalnie i pokazuje okiem, więc wszyscy widzą tę samą instancję. Pole mają `dice`, `fate-die`, `l5r`, `safety`, `party`, `chat` i `cards`; własny plik z `files/widgets/` może ustawić to samo. |
| `host` | Tylko wbudowane widgety. `pdf` albo `pdf-legacy`: stół rysuje komponent zamiast ramki. W `files/widgets/` to pole jest ignorowane. |

Menu **+ Widget** układa typy według `category`, a wewnątrz grupy alfabetycznie. Szukajka łapie też nazwę grupy. Wbudowane:

- `dice`: `dice`, `dice3d`, `fate-die`, `l5r`
- `handouts`: `text`, `image`, `card` (Karta: grafika na górze, tekst na dole), `cards` (Karty: talia MG i karuzela graczy), `handout` (przeglądarka pomocy: obrazek albo list), `pdf`, `pdf-legacy`
- `session` (Przebieg): `clocks` (zegar, licznik i minutnik), `torch` (pochodnia, pasek odliczania), `initiative`, `party`, `pool` (pula tokenów losu)
- `comms`: `chat`, `safety`
- `scene`: `map`, `whiteboard`, `assets`
- `sheets`: `sheet`
- `draw` (Losowanie): `tables`, `deck`

Manifest zapisuje się w momencie dodania widgetu. Żeby go zmienić, usuń widget i dodaj ponownie. Grupa w menu nie bierze się z tej kopii: lista czyta `category` z pliku przy każdym otwarciu.

## Dokumentacja API `VTT`

### Podstawy

| Wywołanie | Znaczenie |
|---|---|
| `VTT.ready(fn)` | Wywoła `fn`, gdy stół przekaże widgetowi dane. |
| `VTT.me` | `{ role: 'gm' \| 'player', name, id, spectator?, actorName? }`. `id` to stabilny profil (`pid`): skrót imienia, ten sam po ponownym logowaniu i na innym komputerze. Prywatne klucze to `priv:<pid>:`. `spectator` znaczy, że MG ogląda stół tego gracza. W **własnym widgecie gracza** (patrz niżej) `role` to `'gm'`: właściciel jest jego gospodarzem i ma narzędzia MG tego widgetu. |
| `VTT.widget` | `{ id, alias, title, own }`. `own` jest `true` dla własnego widgetu gracza. |
| `VTT.canEdit` | `true`, jeśli ten klient może zapisywać dane widgetu (MG zawsze może). |
| `VTT.onPermission(fn)` | Wywołane z nowym `canEdit`, gdy MG przełączy kłódkę. |
| `VTT.players.list()` / `onChange(fn)` | Lista aktywnych graczy przy stole (`[{ id, name, role }]`). |
| `VTT.banner.get()` / `show(opts)` / `clear()` / `onChange(fn)` | Anonimowy komunikat lub pauza na ekranie (`{ title, text, tone, pause, audience: 'all' \| 'gm' }`). `show` działa nawet przy zamkniętej kłódce. |

### Stan (synchronizowany ze wszystkimi, którzy widzą widget)

| Wywołanie | Znaczenie |
|---|---|
| `VTT.state.get(klucz, domyślna)` | Odczyt. |
| `VTT.state.all()` | Kopia wszystkich danych. |
| `VTT.state.set(klucz, wartość)` / `set({a:1, b:2})` | Zapis. Zwraca `false` (i nic nie robi), gdy `!VTT.canEdit`. |
| `VTT.state.unset(klucz)` | Usuwa klucz. |
| `VTT.state.push(klucz, element, { limit })` | Atomowo dopisuje element na koniec tablicy (zwraca obietnicę; domyślny limit 200, maks. 500). |
| `VTT.state.commit({ set, unset, expect, push })` | Atomowy zapis z opcjonalnym `expect` (compare-and-set, zwraca obietnicę). |
| `VTT.state.onChange(fn)` | `fn(zmiany, wszystko)` dla zmian lokalnych i zdalnych. `zmiany` mapuje klucz na nową wartość. |

Zasady: klucze `[A-Za-z0-9_.:*-]`, maks. 64 znaki. Wartość to dowolny JSON. Dane jednego widgetu to maks. ok. 400 KB. Klucze **kończące się na `Html`** trzymają tekst, który serwer sanityzuje (dozwolone tagi `p br div span b strong i em u s h1-h3 ul ol li blockquote hr a img font table`, style `color`, `background`, `background-color`, `font-size`, `text-align`, `vertical-align`, `width`; sanitizer zachowuje też zweryfikowane znaczniki przygody: `adv-entry-link`, `adv-roll`, `adv-table`, `adv-ref` z `data-entry-id`/`data-roll`/`data-src`, a dla `adv-table` także `data-table-id` i `data-widget` (tekst znacznika to nazwa tabeli losowej)). Często wpisywany tekst zapisuj z opóźnieniem (debounce, patrz `text.html`); polling działa co 2 sekundy.

Prywatne prefiksy kluczy (wymuszane przez serwer):
- `gm:<nazwa>` — widoczne i zapisywalne tylko dla MG (nie trafia w odpowiedziach JSON do graczy). Wyjątek: we własnym widgecie gracza ma je gracz-właściciel, bo nikt inny tego widgetu nie widzi (tak samo `inbox:` i wzorzec `priv:*`).
- `priv:<id>:<nazwa>` — `id` to `pid` profilu. Widzi je ten profil. MG w swoim widoku ich nie dostaje, ale w zakładce gracza (podgląd `as`) widzi i może je zmieniać. MG może też usuwać wzorcem `priv:*` lub `priv:*:<sufiks>`. Stare klucze `priv:c_…` (identyfikator sesji) zostały osierocone.
- `inbox:<nazwa>` — widoczne tylko dla MG, ale gracze mogą dopisywać nowe pozycje przez `VTT.state.push` (np. szept gracza do MG).

### Rzuty

| Wywołanie | Znaczenie |
|---|---|
| `VTT.roll(formuła, { label, check, target, name })` | Rzut na serwerze, zwraca obietnicę z wpisem. `check` to `lte`, `lt`, `gte` albo `gt` względem `target`. `name` to imię przy rzucie. |
| `VTT.focus()` | Prosi pulpit, żeby ten widget wyszedł na wierzch. Jeśli był zminimalizowany, wraca z paska. |
| `VTT.injectVttStyles()` | Wstawia do ramki zestaw styli karty (pola z ramką, przyciski, listy, okna) oparty na tokenach motywu. Drugie wywołanie tylko odświeża ten sam arkusz. |
| `VTT.clearVttStyles()` | Zdejmuje zestaw z `injectVttStyles()`. |
| `VTT.hotkeys.set(skróty)` | Rejestruje skróty tego widgetu na tym komputerze. Lista do 40 pozycji: `{ id, code, alt, ctrl, shift, meta }`. `code` to `KeyboardEvent.code` (`KeyQ`, `Digit1`). Pulpit dostaje klawisz także z innej ramki i odpala skrót, gdy widget jest zminimalizowany (ramka dalej żyje). Przytrzymanie nie powtarza (`repeat` jest ignorowany), a po puszczeniu ten sam skrót ma 450 ms przerwy. W polu tekstowym skrót milczy. |
| `VTT.hotkeys.onFire(fn)` | `fn(id)` gdy pulpit dopasuje skrót. |
| `VTT.hotkeys.suspend(włącz)` | Wstrzymuje odpalanie na czas łapania nowego skrótu. Samo puszcza po 8 s. |
| `VTT.rollFate({ name, count, modifier })` | Serwer losuje kości Losu. `count` od 1 do 10 (domyślnie 4). Ścianki to `+1`, `0` i `−1`, po dwie na sześciu. Zapisuje `dice`, `modifier` i `total`. |
| `VTT.rollL5r({ name, label, dice, totals })` | Zapisuje rzut L5R (ścianki losuje widget). |
| `VTT.rolls.list()` / `VTT.rolls.onChange(fn)` / `VTT.rolls.clear()` | Wspólna historia (wymaga `"rolls": true` w manifeście). `clear` jest tylko dla MG. |
| `VTT.expand(tekst)` | Podstawia `@pola` w tekście. |

### Czat (`VTT.chat`)

Wymaga `"chat": true` w manifeście. Dziennik jest w `data/chat/log.jsonl`, nie w danych widgetu i nie podbija `state.version`. Polling co 2 s dopisuje tylko nowe linie (`check` z `chat` i `chatEpoch`); klient pyta o czat tylko, gdy na planszy stoi widget z `chat`. Serwer odmawia odczytu i zapisu (403), gdy takiego widgetu gracz nie widzi (zapis: także gdy jest zablokowany kłódką). Szept (`to` puste = publiczny, `@gm` albo `pid`) dostaje nadawca, adresat i MG.

| Wywołanie | Znaczenie |
|---|---|
| `VTT.chat.list()` | Wiadomości już pobrane (`{ seq, ts, from, name, role, to, toName, text }`). |
| `VTT.chat.more()` | `true`, gdy da się doczytać starsze. |
| `VTT.chat.onMessage(fn)` | `fn(lista)` po każdej aktualizacji. |
| `VTT.chat.send({ text, to, toName })` | Wysyła. Autor i rola biorą się z sesji. |
| `VTT.chat.loadOlder()` | Starsza strona. |
| `VTT.chat.clear()` | Czyści dziennik. Tylko MG. Podbija epokę, klient wyrzuca bufor. |

Stary czat trzymał wiadomości w `messages` i `priv:*:whispers` widgetu. Tego zapisu nowy widget nie czyta.

### Assety

| Wywołanie | Znaczenie |
|---|---|
| `VTT.assets.url(ścieżka)` | URL do `<img src>` itp. Ścieżka względem `files/`. `global/map`, `global/tokens` i `global/backgrounds` to wspólna biblioteka (tylko odczyt), gdy stół ma włączone globalne assety. |
| `VTT.assets.read(ścieżka, 'text' \| 'json' \| 'binary')` | Obietnica z zawartością pliku; `binary` zwraca `ArrayBuffer`. |
| `VTT.assets.pick({ types: ['image'] })` | Otwiera przeglądarkę plików, zwraca ścieżkę albo `null`. Gracz tylko wybiera istniejący plik (bez wgrywania). Typy: `image`, `html`, `json`, `pdf`. |
| `VTT.assets.list()` | Obietnica z listą plików. Odczyt dla każdego, wgrywanie i kasowanie tylko MG. |
| `VTT.assets.upload(ścieżka, dane, typ?)` | Wgrywa `ArrayBuffer`/typed array jako plik (serwer sprawdza typ jak przy panelu Files). Host przyjmuje to tylko z widgetu stołu, gdy MG jest na własnym widoku: nie z widgetu gracza i nie z zakładki, w której MG ogląda stół gracza. Zwraca zapisaną ścieżkę. |
| `VTT.assets.remove(ścieżka)` | Kasuje plik w `files/`. To samo ograniczenie wywołującego co przy `upload`. Ścieżki `global/` są odrzucane. |
| `VTT.download(nazwa, dane, typ?)` | Zapisuje binaria jako pobierany plik po stronie okna stołu. To samo ograniczenie wywołującego co przy `upload`. Limit mostka: 64 MB. |

### Kursor (`VTT.tool`)

Jedno narzędzie na przeglądarkę, wspólne dla wszystkich widgetów tego klienta. Nie jest zapisywane i nie trafia do innych graczy. Odświeżenie strony je zeruje.

| Wywołanie | Znaczenie |
|---|---|
| `VTT.tool.get()` | `null` albo `{ id, asset?, owner }`. |
| `VTT.tool.set({ id, asset })` | Ustawia narzędzie. Zwraca `false`, gdy `id` jest nieznane albo asset do postawienia jest niepoprawny. |
| `VTT.tool.clear()` | Odkłada narzędzie. |
| `VTT.tool.onChange(fn)` | `fn(narzędzie)` przy każdej zmianie. Zwraca funkcję wypisującą. |

`id` obsługiwane przez mapę i assety: `place-element`, `place-token` (oba wymagają `asset: { src, name }`), `erase-token`, `erase-element`, `edit-element`, `ping`. `null` znaczy zaznaczanie i przesuwanie mapy. Widget może połknąć pierwszy Escape (`preventDefault` w fazie capture), na przykład żeby zamknąć własne menu; kolejny Escape narzędzie odkłada. `owner` dopisuje stół i służy do zerowania, gdy ta ramka zniknie.

### Inne widgety

| Wywołanie | Znaczenie |
|---|---|
| `VTT.read(alias lub id, klucz)` | Obietnica z wartością eksportowaną przez inny widget (obsługuje też `'*'` dla wszystkich publicznych eksportów). |
| `VTT.watch(alias, klucz, fn)` | `fn(wartość)` przy każdej zmianie (obsługuje `'*'`); zwraca funkcję `unwatch`. |
| `VTT.widgets()` | Obietnica z `[{ id, alias, title, src, exports }]`. |
| `VTT.onWidgets(fn)` | `fn(lista)` przy zmianie widocznej listy widgetów; zwraca funkcję wypisującą. |
| `VTT.emit(temat, dane, { to })` | Wysyła zdarzenie do wszystkich (albo do aliasu `to`, albo `'@gm'` tylko do MG). |
| `VTT.on(temat, fn)` | `fn(dane, { topic, id })`. `'*'` nasłuchuje wszystkiego. |
| `VTT.drag.start(opts, onCommit, onCancel)` | Patrz niżej. |
| `VTT.drop.on(rodzaj, handler)` | Patrz niżej. `info.x` i `info.y` to piksele ramki celu. |
| `VTT.drop.hover(rodzaj, fn)` | Podgląd w trakcie przeciągania: `fn(payload, { x, y, active })`. `active === false` kończy podgląd. |

## Rzuty i `@pola`

Formuły: `d20`, `2d6+3`, `d20-1`, `4d6+d4+2`. Limity: 100 kości łącznie, 2-1000 ścian.

`@nazwa` pobiera wartość z własnych danych widgetu (te same zasady co w szablonach kart):

- `d20+@str` dodaje liczbę zapisaną pod `str`.
- Jeśli pole zawiera kości (`d4`), kości są dodawane do rzutu.
- `d20+@athletics+@prof?@athletics_prof` dodaje `@prof` tylko wtedy, gdy `athletics_prof` jest zaznaczone (`true`).
- Etykiety też mogą używać pól: `"Atak: @weapon"`.

Wartości z innych widgetów: `@alias.klucz` albo `@{alias.klucz}` (nawiasy, gdy alias ma `-`): `d20+@{karta-a.str}`. Klucz musi być na liście `exports` tamtego widgetu. Warunek też: `d20+@karta.mod+@karta.prof?@karta.flaga`, a przy myślniku w aliasie `+@{karta-2.prof}?@{karta-2.flaga}`.

## Rozmowa między widgetami

Są trzy narzędzia. Wybierz najlżejsze, które wystarczy.

### 1. Czytanie wspólnych pól (exports)

Widget A eksportuje `["fate"]`. Widget B:

```js
VTT.read('karta-a', 'fate').then(function (n) { /* ... */ });
VTT.watch('karta-a', 'fate', function (n) { /* na żywo */ });
```

Alias widać w podpowiedzi przycisku `@` w nagłówku widgetu; MG może go zmienić. To tylko odczyt: tą drogą nie zapiszesz niczego w cudzym widgecie.

### 2. Przenoszenie rzeczy między widgetami (transfer drag and drop)

Widget źródłowy zaczyna przeciąganie, widget docelowy je przyjmuje, a **obie zmiany zapisują się w jednej atomowej transakcji na serwerze**: albo obie, albo żadna. Moneta nie może się zdublować ani zginąć.

Źródło:

```js
img.addEventListener('pointerdown', function (e) {
  VTT.drag.start(
    { kind: 'fate-token', payload: { value: 1 }, ghost: 'tokens/coin.png', x: e.clientX, y: e.clientY },
    function onCommit() {            // tylko jeśli cel przyjął
      var n = VTT.state.get('coins', 0);
      if (n < 1) return false;       // false anuluje cały transfer
      VTT.state.set('coins', n - 1);
    }
  );
});
```

Cel (jego manifest musi mieć ten rodzaj w `accepts`):

```js
VTT.drop.on('fate-token', function (payload, info) {
  if (!VTT.canEdit) return false;     // false = odrzuć
  VTT.state.set('fate', VTT.state.get('fate', 0) + payload.value);
});
```

Szczegóły:
- `ghost` to ścieżka assetu (obraz), URL obrazu / `data:` albo krótki tekst/emoji.
- Zapisy `VTT.state.*` wykonane w `onCommit` i w handlerze celu nie idą osobno. Stół je zbiera, dokłada zabezpieczenie compare-and-set na poprzednich wartościach i wysyła jedno żądanie. Jeśli ktoś w międzyczasie zmienił te wartości, serwer odpowie „stan się zmienił” i transfer się cofnie (widgety się zsynchronizują).
- Cel musi być widoczny i edytowalny dla osoby, która upuszcza (MG zawsze może). Serwer sprawdza uprawnienia do obu widgetów.
- Handler może zwrócić obietnicę.
- `info.x` i `info.y` (także w `VTT.drop.hover`) są liczone od lewego górnego rogu ramki celu, nie od strony stołu. `VTT.drop.hover(rodzaj, fn)` woła `fn(payload, { x, y, active: true })` nad celem i `fn(null, { active: false })`, gdy kursor z niego schodzi.

### 3. Zdarzenia

```js
VTT.emit('highlight', { id: 'goblin-1' });
VTT.on('highlight', function (data) { /* ... */ });
```

Zdarzenia to krótki wspólny dziennik (ostatnie 60). Trafiają do klientów online, bez gwarancji dostarczenia. Nie używaj ich do zmiany stanu: do tego służy transfer powyżej albo zapis w stanie własnego widgetu.

## Przykład: pula tokenów losu i karta postaci

Oba są w repo: `widgets/pool.html` („Pula tokenów losu”) i `widgets/sheet.html` („Karta postaci”).

1. Dodaj jedną pulę i dwie karty. Manifest karty ma `"accepts": ["fate-token"]` i `"exports": ["*"]`.
2. Otwórz kłódkę puli i karty A, jeśli gracze mają przesuwać monety. MG zawsze może.
3. Przeciągnij monetę z puli na kartę A: w puli ubywa monety, a pole `fate` karty rośnie o jeden, w jednej transakcji. Moneta z paska na karcie wraca do puli po przeciągnięciu.

## Własne widgety gracza

W tym samym `state.json` żyją dwa rodzaje widgetów:

- **Widget stołu** (`owner` puste): jedna instancja danych. Dodaje go MG, oko pokazuje go graczom, kłódka puszcza im zapis. Pozycja na pulpicie gracza nie jest pozycją MG.
- **Własny widget** (`owner` = `pid` gracza): gracz dodaje go przyciskiem **+ Widget** (z listy bez typów `gm_only`). MG na stole tego gracza ma ten sam przycisk i tę samą listę. Okno i dane widzi tylko ten gracz oraz MG w zakładce tego gracza. Prywatny nie wchodzi w siatkę MG, w gotowe układy ani w wolne miejsca MG, a podgląd drużyny i inicjatywa u MG nie czytają kart, które gracz postawił tylko u siebie. Serwer ustawia mu `editable: true` i `visible: true`, kłódka i oko go nie dotyczą. Dopóki jest prywatny, nie zajmuje kratek stołu MG.

Na własnym widgecie gracz ma zamknięcie, zmianę tytułu (dwuklik) i oko udostępniania, bez oka widoczności, kłódki i aliasu. Może w nim wybrać plik z `files/` (także PDF, obrazek, mapę, szablon karty), ale nie może wgrywać, zakładać folderów ani kasować plików. Limit to 60 widgetów stołu i osobno 20 własnych na gracza. Własny widget nie otwiera czatu ani dziennika stołu i nie ustawia banera.

### Udostępnianie własnego widgetu

Własny widget ma na pasku **oko z menu** (co innego niż oko widoczności u MG). Menu ma trzy pozycje:

- **Tylko ja (prywatny)** — stan początkowy: widget widzisz ty i MG w twojej zakładce.
- **Pokaż Mistrzowi Gry** — widget ląduje na pierwszym wolnym miejscu wspólnej siatki u MG. MG może go tam przesuwać, zmieniać rozmiar i edytować dane bez pytania o zgodę.
- **Pokaż wszystkim przy stole** — widget widać u wszystkich graczy. U każdego z nich ląduje na pierwszej wolnej kratce jego własnego pulpitu.

Inni gracze **nigdy** nie mogą edytować takiego widgetu: mają tylko podgląd (`VTT.canEdit` jest dla nich `false`), nie mogą też go zamknąć ani przemianować. Właściciel i MG mogą zawsze. MG może też zmienić albo cofnąć udostępnienie bez zgody gracza — ma to samo oko z menu na swoim stole. Udostępniony widget zajmuje kratki wspólnej siatki (blokuje jej zwężanie, a gotowe układy przycinają go do nowego rozmiaru, nie wysyłając na półkę). Cofnięcie udostępnienia zdejmuje go ze stołu MG i z ekranów innych graczy, u właściciela zostaje bez zmian.

Kolory podpowiadają, skąd widget pochodzi:

- **Złoty gradientowy pasek i złota poświata** — widget pokazany przez MG (widok gracza).
- **Zielonkawa poświata** przy zwykłym pasku — widget udostępniony przez gracza. W motywie forest poświata jest fioletowa, bo zieleń zlewałaby się z motywem. Plakietka przy tytule mówi, czyj to widget: u właściciela `u MG` albo `przy stole`, u reszty imię właściciela.

## Oczko, kłódka i uprawnienia

Nagłówek każdego widgetu ma:

- **Oczko** (MG): otwarte = gracze widzą widget w tym samym miejscu siatki; zamknięte = ukryty. Ukryty widget (i jego dane) w ogóle nie jest wysyłany graczom.
- **Kłódka** (MG): otwarta = gracze mogą zapisywać dane widgetu (`VTT.canEdit` jest dla nich `true`); zamknięta = tylko odczyt. MG zawsze może.
- **@** (MG): pokazuje i zmienia alias (`a-z 0-9 _ -`) używany w `@alias.pole` i `VTT.read`.
- **minimalizuj**: widget znika z pulpitu i zostaje na dolnym pasku; kliknięcie przywraca go w te same komórki i kładzie na wierzchu. Lokalnie, tylko na Twoim ekranie.
- **maksymalizuj**: zajmuje pulpit między górnym paskiem a dolnym paskiem widgetów. Lokalnie, tylko na Twoim ekranie.

Dwuklik na tytule zmienia nazwę (MG, a gracz we własnym widgecie).

## Układ, gotowe układy i półka

Kratka ma zawsze 16×16 px, bez odstępu. Pulpit wypełnia okno, a kratki są schowane. Od szerokości 1024 px kolumn jest tyle, ile wejdzie. Poniżej 1024 px kolumn zostaje 64, a plansza przewija się w bok, gdy coś wystaje. Wiersze wypełniają okno i rosną, gdy widget schodzi niżej. Nie ma ręcznego licznika kolumn ani wierszy. Zmiana szerokości okna nie przestawia widgetów.

Nie ma trybu edycji układu: **przeciągasz widget za nagłówek** i **zmieniasz rozmiar prawą krawędzią, dolną krawędzią albo prawym dolnym rogiem**, zawsze, ze skokiem do kratki. W trakcie przesuwania i zmiany rozmiaru siatka jest ledwo widoczna i widać docelowe miejsce. Upuszczenie na inny widget **nie rozpycha** go: okna mogą na sobie leżeć. Na wierzchu jest ten, który złapiesz, przywrócisz z dolnego paska albo który wywoła `VTT.focus()`. Widgetu nie da się zwęzić poniżej około 8×6 kratek.

Nowy widget wpada w **pierwsze wolne miejsce**: od lewej, wiersz po wierszu, w kolumnach, które widać (albo w 64 kolumnach na wąskim ekranie), z jedną pustą kratką od krawędzi siatki i od innych okien. W dół spada dopiero, gdy w tej szerokości nie ma prostokąta.

Dolny pasek pokazuje widgety jak pasek zadań. Przycisk jest szeroki na napis. Obok otwartego okna jest ikona zaokrąglonego prostokąta, obok zminimalizowanego pozioma kreska. Klik wysuwa zasłonięty na wierzch. Zminimalizowany zostaje tylko na tym pasku.

MG ma na górnym pasku **Mój stół | Lista graczy**. Lista otwiera stoły graczy, jeśli jakieś są. Nieaktywny gracz (nie MG) ma w tej liście krzyżyk. Usuwa jego profil i widgety, w tym kartę. Aktywnego gracza nie da się usunąć. Jeśli zaloguje się w trakcie usuwania albo później tym samym imieniem, dostaje pusty profil i czystą kartę.

- **MG**: układ stołu jest wspólny, a oko, kłódka i gotowe układy działają na nim.
- **Gracz** nie czyta współrzędnych MG. Widget, który MG mu pokaże (oko, zejście z półki), i jego własny nowy widget trafiają na **pierwszą wolną kratkę jego pulpitu** (od lewej, wiersz po wierszu, w szerokości jego pulpitu, z jedną pustą kratką od krawędzi i od innych okien; gdy brak miejsca, dochodzi wiersz tylko u niego). Rozmiar bierze się z widgetu w chwili położenia. Pozycje zapisują się w profilu gracza (`ui.grid`): przesunięcie albo zmiana rozmiaru u MG nie rusza kopii u gracza, a widget, który już leży i dalej jest widoczny, zostaje tam, gdzie gracz go położył. Schowanie widgetu okiem albo półką kasuje zapis, więc następne pokazanie znowu szuka wolnego miejsca. **Resetuj mój układ** czyści pozycje i układa od nowa wszystko, co gracz właśnie widzi (nie przywraca współrzędnych MG). Z listy graczy MG układa jego pulpit tak samo i może dodać mu widget tym samym **+ Widget** oraz tą samą listą, którą widzi gracz.
- **Gotowe układy (MG)**: pigułki w górnym pasku (np. `Narracja | Walka | Mapa`). Przycisk `+` zapisuje bieżące rozmieszczenie pod nową nazwą, a klik w pigułkę przełącza wszystkich naraz. Układ pamięta dla każdego widgetu pozycję, oko (pokazany lub ukryty) i kłódkę oraz rozmiar siatki. Przy aktywnym układzie `*` znaczy "zmieniony od zapisu". Wtedy przycisk ze strzałkami nadpisuje układ bieżącym stanem, ołówek zmienia nazwę, a krzyżyk usuwa układ. Maksymalnie 20 układów.
- **Półka**: przełączenie na układ zdejmuje z planszy widgety, których w nim nie ma. Zachowują dane, gracze ich nie widzą i nie zajmują miejsca, więc różne układy mogą używać tych samych komórek. MG widzi je jako przerywane przyciski na dolnym pasku; klik kładzie widget w pierwsze wolne miejsce, z tą samą jedną kratką odstępu, bez rozpychania sąsiadów. Minimalizacja i maksymalizacja są lokalne dla ekranu i nie należą do układów.

**Makra** (`macros.html`) mają trzy zakładki. **Wszystkie** to rzuty z kart (`data-roll`; puste `data-roll` bierze kość z pola obok, np. broń Mörk Borg) i własne makra, w grupach według sekcji karty. **Własne** to tylko własne, ze skrótem klawisza. **Dodaj nowe** składa makro z kości, liczby i pól karty, także `+@premia?@kratka`. Szukajka jest na liście i przy polach. Formuła `@pole` jest czytana jako `@alias.pole` (albo `@{alias.pole}`, gdy alias ma `-`). Gdy kart jest więcej, nazwa dostaje przedrostek aliasu; drugi taki sam widget ma alias z `-2`. Skrót działa też przy zminimalizowanym widgecie: klawisz łapie pulpit. Przytrzymanie nie powtarza rzutu, a po puszczeniu jest krótka przerwa. W polu tekstowym skrót milczy.

**Karty** (`cards.html`): gracze widzą pasek miniaturek, tak jak MG. Gdy MG pokaże nową kartę, u gracza wychodzi ona na wierzch z animacją, a widget talii dostaje fokus (`VTT.focus()`), także gdy był zminimalizowany.

**Karta postaci** bierze kolory z motywu stołu. Po wczytaniu szablonu innego niż L5R widget woła `VTT.injectVttStyles()`: pola, listy, przyciski i okna mają wspólny wygląd, input zawsze ma ramkę, a font jest fontem stołu. Karta L5R (`l5r_5e.html`) tej funkcji nie dostaje i zostaje jak była. Przy broni i pancerzu, gdzie lista jest zamknięta (Shadowdark v2, pancerz Neuroshimy), jest opcja wpisania własnej rzeczy. Poprzednie pliki kart leżą w `tables/mode_2/archive/templates/`.

W panelu zarządzania stołami, na karcie stołu z widgetami, **Widgety** otwiera listę typów (wbudowane i pliki z `files/widgets`). Odznaczenie chowa typ z menu i z pulpitu. Dane zostają w `data/state.json`. Lista wyłączeń jest w `data/disabled-widgets.json` i przeżywa aktualizację stołu.

## Pliki (assety)

Panel **Files** (MG) to mała przeglądarka plików dla `files/`. Przyjmowane typy: `.pdf`, `.html`, `.json`, `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp` (maks. 20 MB). Bez SVG i skryptów. Pliki można przeciągnąć na panel, żeby je wgrać.

- Panel **Files** i wgrywanie są tylko dla MG. Gracz może wybrać istniejący plik dla swojego widgetu (przeglądarka w trybie odczytu), a widgety pokazują każdy plik przez `VTT.assets.url`. `VTT.assets.upload` i `VTT.assets.remove` działają z widgetu stołu na własnym widoku MG. `remove` nie kasuje wspólnej biblioteki.
- Widgety do menu **+ Widget** wrzucasz do `files/widgets/*.html`.
- Szablony kart postaci mogą leżeć gdziekolwiek, np. w `files/templates/`.

Widget **PDF** pokazuje plik wybrany przez MG (ścieżka w danych widgetu) w natywnej przeglądarce PDF. Widget **PDF - legacy device** rysuje te same pliki przez pdf.js (jak dolny panel mode_1) i działa na starszych tabletach, na przykład iPadzie z 2015. W obu każdy gracz może też otworzyć PDF z własnego dysku. Plik zostaje w IndexedDB tej przeglądarki. Na serwer idzie tylko lista nazw (`pdfs` w profilu), więc na innym komputerze pozycja jest wyszarzona, dopóki pliku nie ma lokalnie.

Imię przy logowaniu jest wymagane. Z niego wynika profil `data/profiles/<pid>.json`: układ własny gracza, zminimalizowane widgety i lista lokalnych PDF. Przy wejściu serwer nadpisuje pamięć przeglądarki. MG wybiera stół gracza z listy „Lista graczy” i może w nim układać widgety oraz edytować dane (także klucze `priv:` tego gracza). Imię zapisane w tej przeglądarce wraca jako lista; „Nowy gracz” dopisuje kolejne.

## Stary szablon jako karta postaci

Widget karty wczytuje te same szablony HTML co mode_1 (`data-field`, `data-roll`, `data-roll-label`, `data-roll-check`, `@pole`, `+@a?@b`). Pliki mode_1 są w `tables/mode_1/backend/assets/templates/`, kopia na pulpicie w `tables/mode_2/files/templates/`. Jako MG dodaj „Karta postaci” i wybierz szablon z listy. Wartości pól trafiają do danych widgetu pod nazwą pola, więc inne widgety mogą je czytać (`@{karta-a.str}`). Nazwy `template` i `fate` są zarezerwowane.

Skrypty w szablonie są domyślnie usuwane. Szablon może je jawnie włączyć przez `<meta name="vtt-template-scripts" content="enabled">`; wtedy widget uruchamia lokalne `<script>` bez `src` z API zgodnym z mode_1: `vtt.root`, `vtt.fields`, `getField`, `setField`, `onFieldChange`, `onMount` i `onDestroy`. `setField` respektuje kłódkę/uprawnienia widgetu. `<iframe>`, `<link>` i zewnętrzne skrypty są nadal usuwane, a style szablonu zostają. Atrybut `data-roll-check` rozumie `lte` i `gte`.

Jeśli gracz nie ma jeszcze danego pola w danych widgetu, niepusty atrybut `value` (oraz `checked` przy checkboxie) jest zapisywany przy pierwszym otwarciu. Opcja listy z atrybutem `data-set` w postaci `pole=wartość|pole2=wartość` wpisuje te pola przy zmianie wyboru.

Widget karty sam woła `VTT.injectVttStyles()` po wczytaniu szablonu, poza plikiem, którego ścieżka zawiera `l5r`. Style szablonu zostają, a pola, przyciski i listy i tak biorą ramkę i font stołu. Oryginały przebudowanych kart są w `tables/mode_2/archive/templates/`.

## Bezpieczeństwo

- Widgety działają bez `allow-same-origin`, z CSP (`default-src 'none'`), które blokuje `fetch`, XHR, WebSocket, formularze i ramki zagnieżdżone. Z innych domen mogą się ładować tylko obrazy, media i fonty. Nie dosięgną sesji, DOM stołu ani innych widgetów bezpośrednio.
- Wgrane pliki są serwowane wyłącznie przez API z `X-Content-Type-Options: nosniff`, a HTML dostaje `Content-Security-Policy: sandbox`.
- Serwer egzekwuje wszystko: akcje tylko dla MG, `gm_only`, właściciela widgetu, widoczność, kłódkę, typ pliku, path traversal, singleton.
- Mimo to używaj tylko widgetów od zaufanych osób. Złośliwy widget może podszyć się pod to, co pokazuje jego własne okno.

## Uruchamianie mode_2

Development (dwa terminale):

```bash
cd tables/mode_2 && php -S localhost:8080
cd tables/mode_2/frontend && npm install && npm run dev   # http://localhost:5173
```

W trybie dev nie ma logowania (brak `.env` i klient z localhost). Przycisk w prawym dolnym rogu przełącza MG i gracza. Dane dev: `tables/mode_2/data/state.json`.

Schemat kolorów dev (oba stoły) to `VTT_COLOR_SCHEME` w `/.env` w korzeniu repo: 1 karmazyn, 2 żar, 3 las, 4 ocean, 5 fiolet. Nieznana cyfra oznacza karmazyn. Kości Losu i kości L5R są zawsze dostępne; `VTT_ENABLE_L5R` ich w mode_2 nie włącza.

Produkcja: uruchom `scripts\build_mode2.bat`. Paczka zawsze zawiera `widgets/l5r` oraz widgety `fate-die.html` i `l5r.html`. Edytuj w `build\mode_2\.env` `VTT_PASSWORD`, `VTT_GM_PASSWORD`, `VTT_LANGUAGE`, opcjonalnie `VTT_COLOR_TEMPLATE` (`crimson`, `ember`, `forest`, `ocean`, `violet`) oraz, dla wspólnej biblioteki, `VTT_GLOBAL_ASSETS=1` i `VTT_GLOBAL_ASSETS_PATH`. Wgraj zawartość `build/mode_2/` (PHP 7.4+). `data/` i `files/` muszą być zapisywalne. Stan, rzuty i wgrane pliki zostają w `data/` i `files/`.

Table Manager kopiuje tę paczkę do `current-source/mode_2` razem z `widgets/l5r`. Commit źródeł mode_2 podbija wspólny `VERSION` i przebudowuje też mode_1. Globalne assety właściciel załącza przy tworzeniu stołu albo w jego ustawieniach.
