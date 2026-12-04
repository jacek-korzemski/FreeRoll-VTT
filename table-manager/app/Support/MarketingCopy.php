<?php

namespace App\Support;

class MarketingCopy
{
    public const GITHUB = 'https://github.com/jacek-korzemski/FreeRoll-VTT';

    public static function homeMeta(): array
    {
        return [
            'title' => 'Darmowy stół VTT do sesji RPG online | FreeRoll',
            'description' => 'FreeRoll to darmowy stół VTT do sesji RPG online. Przygotuj mapę, rzucaj kośćmi, prowadź karty postaci i zaproś drużynę przez link — bez instalacji.',
        ];
    }

    public static function tutorialMeta(): array
    {
        return [
            'title' => 'Jak rozpocząć sesję na stole VTT | FreeRoll',
            'description' => 'Przewodnik po FreeRoll: utwórz stół, wybierz jego tryb, przygotuj mapę i zaproś drużynę. Poznaj sceny, mgłę wojny, kości oraz pulpit widgetów.',
        ];
    }

    public static function sheetsMeta(): array
    {
        return [
            'title' => 'Karty postaci i szablony do VTT | FreeRoll',
            'description' => 'Twórz karty postaci do FreeRoll w edytorze lub z pliku HTML. Dodawaj pola, rzuty kośćmi i używaj tych samych szablonów przy klasycznym stole oraz w widgecie.',
        ];
    }

    public static function widgetsMeta(): array
    {
        return [
            'title' => 'Widgety i własne moduły VTT | FreeRoll',
            'description' => 'Przewodnik dla osób tworzących widgety FreeRoll: plik HTML, manifest, współdzielony stan, rzuty kośćmi i dodawanie własnego modułu do stołu.',
        ];
    }

    public static function ogImage(): string
    {
        return asset('marketing/og.jpg');
    }

    /**
     * @return array{src: string, alt: string, width: int, height: int}
     */
    public static function image(string $file, string $alt): array
    {
        $path = public_path('marketing/'.$file);
        $size = is_file($path) ? @getimagesize($path) : false;

        return [
            'src' => asset('marketing/'.$file),
            'alt' => $alt,
            'width' => (int) ($size[0] ?? 1600),
            'height' => (int) ($size[1] ?? 900),
        ];
    }

    public static function heroImage(): array
    {
        return self::image(
            'mapa.webp',
            'Klasyczny stół FreeRoll z mapą na siatce i tokenami postaci podczas sesji RPG.',
        );
    }

    /**
     * @return list<array{title: string, text: string, href: string}>
     */
    public static function startSteps(): array
    {
        return [
            [
                'title' => 'Załóż konto',
                'text' => 'Podaj imię, nazwę użytkownika, adres e-mail i hasło. Nazwa użytkownika stanie się częścią adresu Twoich stołów, dlatego nie można jej później zmienić.',
                'href' => route('register'),
            ],
            [
                'title' => 'Utwórz stół',
                'text' => 'Ustaw nazwę, hasła, język i motyw. Wybierz klasyczny stół albo pulpit widgetów; w razie potrzeby dołącz wspólną bibliotekę materiałów. Domyślnie konto pozwala utworzyć trzy stoły.',
                'href' => route('tutorial').'#stol',
            ],
            [
                'title' => 'Zaproś drużynę',
                'text' => 'Wyślij drużynie link i hasło gracza. Do prowadzenia sesji użyj hasła Mistrza Gry. Wszyscy korzystają z tego samego stołu w przeglądarce — bez instalowania programu.',
                'href' => route('tutorial').'#logowanie',
            ],
        ];
    }

    /**
     * @return list<array{title: string, text: string, href: string, points: list<string>, image: array{src: string, alt: string, width: int, height: int}}>
     */
    public static function modes(): array
    {
        return [
            [
                'title' => 'Klasyczny stół',
                'text' => 'Jeden wspólny stół dla całej drużyny. Przełączaj między mapą taktyczną, mapą bitewną i sceną narracyjną, a przy tej samej sesji zachowaj mgłę wojny, notatki oraz przygotowaną przygodę.',
                'href' => route('tutorial').'#mapa',
                'points' => [
                    'Siatka, tokeny, mgła wojny i ping',
                    'Panel Przygoda dla Mistrza Gry z linkami i rzutami w tekście',
                    'Karty postaci w notatniku i przy tokenach',
                ],
                'image' => self::image(
                    'mapa.webp',
                    'Klasyczny stół FreeRoll z mapą na siatce i tokenami podczas sesji RPG.',
                ),
            ],
            [
                'title' => 'Stół z widgetami',
                'text' => 'Elastyczny pulpit z oknami, które Mistrz Gry rozmieszcza według potrzeb sesji. Umieść obok siebie mapę, kości, kartę postaci i własne moduły, a następnie zapisz gotowy układ.',
                'href' => route('widgets'),
                'points' => [
                    'Własny moduł to pojedynczy plik HTML — bez budowania aplikacji',
                    'Ikona oka udostępnia okno graczom, a ikona kłódki pozwala im je edytować',
                    'Te same szablony kart postaci działają w obu trybach',
                ],
                'image' => self::image(
                    'widgety-pulpit.webp',
                    'Pulpit widgetów FreeRoll: mapa, inicjatywa i tekst ułożone na siatce okien.',
                ),
            ],
        ];
    }

    /**
     * @return list<array{title: string, text: string, href: string}>
     */
    public static function features(): array
    {
        $tutorial = route('tutorial');

        return [
            [
                'title' => 'Sceny',
                'text' => 'Mapa taktyczna, mapa bitewna i scena narracyjna są osobnymi scenami. Mistrz Gry wybiera, którą z nich udostępnia drużynie.',
                'href' => $tutorial.'#sceny',
            ],
            [
                'title' => 'Scena narracyjna',
                'text' => 'Na tle sceny możesz wyświetlać karty z portretem, tytułem i opisem. Mistrz Gry ustala ich kolejność oraz widoczność, a gracze wygodnie czytają także dłuższe treści.',
                'href' => $tutorial.'#narracja',
            ],
            [
                'title' => 'Mapa bitewna',
                'text' => 'Wyświetl portrety postaci na tle sceny. Po kliknięciu dostępne są imię, punkty życia i notatka, a licznik tury pomaga całej drużynie śledzić przebieg walki.',
                'href' => $tutorial.'#walka',
            ],
            [
                'title' => 'Tło i siatka',
                'text' => 'Dostosuj tło mapy: przesuń je, powiększ lub przywróć ustawienia początkowe. Siatkę możesz ukryć, gdy chcesz wyświetlić samą ilustrację.',
                'href' => $tutorial.'#mapa',
            ],
            [
                'title' => 'Tokeny i elementy mapy',
                'text' => 'Umieszczaj postacie i przedmioty na polach mapy, korzystając z plików stołu albo wspólnej biblioteki. Istniejące elementy możesz przesuwać, obracać, skalować i usuwać.',
                'href' => $tutorial.'#tokeny',
            ],
            [
                'title' => 'Mgła wojny',
                'text' => 'Mistrz Gry odkrywa i zakrywa wybrane pola pędzlem. Gracze widzą wyłącznie odsłonięte obszary, a podgląd z przezroczystością pomaga prowadzącemu orientować się na mapie.',
                'href' => $tutorial.'#mgla',
            ],
            [
                'title' => 'Kości',
                'text' => 'Rzucaj d4, d6, d8, d10, d12, d20 i d100, dodawaj modyfikatory i korzystaj ze wspólnej historii wyników.',
                'href' => $tutorial.'#kosci',
            ],
            [
                'title' => 'Notatki i szablony',
                'text' => 'Otwórz do trzech notatników jednocześnie. Zapisuj zwykły tekst lub korzystaj z szablonów HTML, na przykład kart postaci, które można eksportować do JSON i HTML.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Przygoda',
                'text' => 'Łącz wpisy Mistrza Gry w przygotowaną przygodę. Kliknięcie formuły wykonuje rzut na stole, a całość możesz otworzyć w osobnym oknie oraz przenosić między sesjami przez eksport i import.',
                'href' => $tutorial.'#przygoda',
            ],
            [
                'title' => 'Makra',
                'text' => 'Zapisz formułę raz, na przykład 2d6+@str. Makro odczyta wartości z karty postaci w notatniku i doda wynik do wspólnej historii rzutów.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Czytnik PDF',
                'text' => 'Otwieraj podręczniki zapisane na stole obok mapy. Lokalny plik PDF pozostaje wyłącznie w Twojej przeglądarce i nie wykorzystuje miejsca na materiały stołu.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Ping',
                'text' => 'Mistrz Gry wskazuje pole, a widok drużyny przewija się do niego i podświetla wybrane miejsce. Znacznik możesz usunąć, aby nie rozpraszał osób dołączających później.',
                'href' => $tutorial.'#ping',
            ],
            [
                'title' => 'Liczniki',
                'text' => 'Twórz liczniki ręczne lub odliczające czas. Możesz zachować je dla siebie albo udostępnić całej drużynie, na przykład jako licznik rundy lub pochodni.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Globalne assety',
                'text' => 'Wspólna biblioteka map, tokenów i teł. Pliki pozostają w jednym miejscu i nie są kopiowane na poszczególne stoły, dlatego nie wykorzystują ich limitów materiałów.',
                'href' => $tutorial.'#stol',
            ],
            [
                'title' => 'Pulpit widgetów',
                'text' => 'Drugi tryb stołu to pulpit z siatką okien. Mistrz Gry dodaje moduły przyciskiem „+ Widget”, udostępnia je drużynie i zapisuje układy na różne etapy sesji.',
                'href' => $tutorial.'#pulpit',
            ],
            [
                'title' => 'Układy sesji',
                'text' => 'Zapisany układ, na przykład Narracja, Walka lub Mapa, zmienia całej drużynie rozmieszczenie i uprawnienia okien. Moduły niewykorzystane w danym układzie trafiają na półkę, zachowując swoje dane.',
                'href' => $tutorial.'#uklady',
            ],
        ];
    }

    /**
     * @return list<array{q: string, a: string}>
     */
    public static function faqs(): array
    {
        return [
            [
                'q' => 'Czy ten stół VTT jest naprawdę darmowy?',
                'a' => 'Tak. Założenie konta i korzystanie ze stołów są bezpłatne. Kod FreeRoll jest dostępny na GitHubie.',
            ],
            [
                'q' => 'Czy gracze muszą coś instalować?',
                'a' => 'Nie. Wystarczy przeglądarka, link do stołu i hasło. Nie trzeba instalować aplikacji ani programu.',
            ],
            [
                'q' => 'Czym różni się hasło gracza od hasła Mistrza Gry?',
                'a' => 'Hasło gracza otwiera widok uczestnika z mapą, kośćmi, notatkami i plikami PDF. Hasło Mistrza Gry daje narzędzia do prowadzenia sesji, takie jak sceny, mgła wojny, pliki i ustawienia widgetów. Oba hasła ustawisz podczas tworzenia stołu, a później zmienisz je w panelu.',
            ],
            [
                'q' => 'Ile stołów mogę założyć?',
                'a' => 'Domyślnie możesz utworzyć trzy stoły na konto. Każdy ma własny adres i hasła oraz domyślnie 50 MB miejsca na materiały: tokeny, elementy mapy, tła, szablony HTML i pliki PDF. Wspólna biblioteka materiałów nie wykorzystuje tego limitu.',
            ],
            [
                'q' => 'Czy mogę postawić FreeRoll u siebie?',
                'a' => 'Tak. FreeRoll można uruchomić na własnym hostingu. Table Manager pozwala obsługiwać wiele stołów i podczas tworzenia każdego z nich wybrać tryb klasyczny lub pulpit widgetów. Instrukcję instalacji znajdziesz w repozytorium projektu.',
            ],
            [
                'q' => 'Czy mogę użyć zwykłego hasła i głównego e-maila?',
                'a' => 'Dla bezpieczeństwa użyj unikalnego hasła, którego nie stosujesz w innych serwisach. Warto też rozważyć osobny adres e-mail do projektów hobbystycznych.',
            ],
            [
                'q' => 'Czym różni się klasyczny stół od stołu z widgetami?',
                'a' => 'Klasyczny stół skupia się na wspólnej planszy ze scenami, mgłą wojny i panelem Przygoda dla Mistrza Gry. Pulpit widgetów pozwala układać obok siebie mapę, kości, karty postaci oraz własne moduły i zapisywać ich rozmieszczenie. Oba tryby korzystają z tych samych haseł, motywów i wspólnej biblioteki materiałów.',
            ],
            [
                'q' => 'Czy mogę później zmienić tryb stołu?',
                'a' => 'Nie. Tryb wybierasz podczas tworzenia stołu i pozostaje on stały. Klasyczny stół oraz pulpit widgetów są osobnymi aplikacjami, dlatego aby korzystać z obu, utwórz dwa stoły.',
            ],
            [
                'q' => 'Czym są globalne assety?',
                'a' => 'To wspólna biblioteka map, tokenów i teł. Jej pliki nie są kopiowane na stół, więc nie wykorzystują domyślnego limitu 50 MB. Dołączysz ją podczas tworzenia stołu lub później w jego ustawieniach. Na klasycznym stole wybierzesz ją jako źródło materiałów, a na pulpicie skorzystasz z widgetu Assety.',
            ],
            [
                'q' => 'Czy stół aktualizuje się sam?',
                'a' => 'Nie. Gdy dostępna jest nowsza wersja, właściciel wybiera w panelu „Aktualizuj stół”. Aktualizacja zachowuje adres, hasła, wgrane pliki i stan sesji; zmienia tylko kod aplikacji stołu.',
            ],
        ];
    }

    /**
     * @return list<array{id: string, title: string, paragraphs: list<string>, image: array{src: string, alt: string, width: int, height: int}}>
     */
    public static function steps(): array
    {
        return [
            [
                'id' => 'stol',
                'title' => 'Załóż stół w panelu',
                'paragraphs' => [
                    'Po zalogowaniu zobaczysz listę swoich stołów i formularz „Nowy stół”. Podaj nazwę, hasło gracza, hasło Mistrza Gry, język interfejsu oraz motyw kolorystyczny. Następnie wybierz tryb: klasyczny stół lub pulpit widgetów. Wybranego trybu nie można później zmienić, ponieważ są to dwie osobne aplikacje.',
                    'Opcja „Załącz globalne assety” dołącza wspólną bibliotekę map, tokenów i teł. Materiały pozostają w bibliotece i nie wykorzystują limitu miejsca stołu. W razie potrzeby włączysz tę opcję również później, w ustawieniach stołu.',
                    'Każdy stół otrzymuje własny adres. Domyślnie konto pozwala utworzyć trzy stoły, a każdy z nich ma 50 MB miejsca na własne pliki. Hasła stołu można później zmienić bez wpływu na hasło do konta.',
                ],
                'image' => self::image(
                    'panel-stol.webp',
                    'Panel FreeRoll z formularzem nowego stołu: nazwa, hasło gracza, hasło Mistrza Gry, język i szablon kolorystyczny.',
                ),
            ],
            [
                'id' => 'logowanie',
                'title' => 'Wejdź hasłem gracza albo MG',
                'paragraphs' => [
                    'Każdy stół ma własną stronę logowania, niezależną od konta w panelu. Gracze używają hasła gracza, a osoba prowadząca sesję — hasła Mistrza Gry.',
                    'Prześlij drużynie link i hasło gracza. Zachowaj hasło Mistrza Gry dla siebie, jeśli chcesz samodzielnie odkrywać mapę i zmieniać sceny.',
                ],
                'image' => self::image(
                    'logowanie-stol.webp',
                    'Ekran logowania stołu FreeRoll z polem hasła i przyciskiem wejścia do gry.',
                ),
            ],
            [
                'id' => 'mapa',
                'title' => 'Mapa, siatka i tło',
                'paragraphs' => [
                    'Plansza korzysta z siatki, a jej tłem może być mapa lochu, lasu lub wnętrza. Mistrz Gry wybiera obraz ze wspólnej biblioteki albo przesyła go w sekcji „Dodaj materiały”.',
                    'Tło można przesuwać, powiększać i przywracać do ustawień początkowych. Ukryj siatkę, gdy chcesz wyświetlić samą ilustrację. Lupa zmienia powiększenie tylko w Twoim widoku.',
                ],
                'image' => self::image(
                    'mapa.webp',
                    'Mapa sesji RPG na siatce FreeRoll, z tłem i widocznymi polami planszy.',
                ),
            ],
            [
                'id' => 'tokeny',
                'title' => 'Tokeny i elementy mapy',
                'paragraphs' => [
                    'W bocznym panelu znajdziesz listy elementów mapy, takich jak drzwi, meble i znaczniki, oraz tokenów postaci. Dla każdej listy wybierzesz materiały bieżącego stołu lub wspólną bibliotekę, jeśli została dołączona w panelu.',
                    'Na jednym polu może znaleźć się jeden element, dzięki czemu tokeny się nie nakładają. Narzędzie usuwania zdejmie obiekt z planszy, a tryb edycji pozwoli przesunąć go, obrócić lub zmienić jego rozmiar. Element usuniesz też prawym przyciskiem myszy.',
                ],
                'image' => self::image(
                    'tokeny.webp',
                    'Tokeny postaci ustawione na polach siatki, obok listy tokenów w bocznym panelu.',
                ),
            ],
            [
                'id' => 'mgla',
                'title' => 'Mgła wojny',
                'paragraphs' => [
                    'Mgła wojny jest narzędziem Mistrza Gry. Włącz tryb edycji, a następnie pędzlem odkrywaj lub zakrywaj wybrane pola. Rozmiar pędzla ustawisz suwakiem.',
                    'Dostępne są również akcje „Odkryj wszystko” i „Zakryj wszystko”. Podgląd z przezroczystością pozwala prowadzącemu widzieć mapę pod mgłą, podczas gdy gracze widzą wyłącznie odsłonięte pola.',
                ],
                'image' => self::image(
                    'mgla.webp',
                    'Mgła wojny na mapie: część pól zakryta, a w panelu MG włączona edycja pędzla.',
                ),
            ],
            [
                'id' => 'sceny',
                'title' => 'Sceny',
                'paragraphs' => [
                    'Jedna sesja może obejmować wiele miejsc. Mistrz Gry dodaje sceny, zmienia ich nazwy, duplikuje je lub usuwa. W edycji wybierzesz mapę taktyczną, mapę bitewną albo scenę narracyjną; zmiana typu zachowuje znajdujące się już na scenie elementy.',
                    'Kliknięcie nazwy sceny otwiera jej podgląd tylko dla Mistrza Gry. Ikona oka z opisem „Pokaż tę scenę graczom” przełącza widok drużyny. Gracze nie wybierają scen samodzielnie. Mgła wojny i siatka są dostępne na mapie taktycznej, a tło można ustawić dla każdego typu sceny.',
                ],
                'image' => self::image(
                    'sceny.webp',
                    'Edycja sceny w panelu MG: typy mapa taktyczna, mapa bitewna i scena narracyjna oraz oko, które pokazuje scenę graczom.',
                ),
            ],
            [
                'id' => 'narracja',
                'title' => 'Scena narracyjna',
                'paragraphs' => [
                    'Tło wypełnia całą scenę. Dodaj kartę na podstawie tokenu lub elementu mapy wybranego w bocznym panelu. Grafika pojawi się obok tytułu i opisu, a większy obraz otworzysz kliknięciem.',
                    'Mistrz Gry zmienia kolejność kart przyciskami „Przesuń w górę” i „Przesuń w dół” oraz może ukryć pojedynczą kartę. Do wyboru są układy poziomy, dwie kolumny, karty pionowe, kronika i wyróżniony. Gracze widzą tytuł oraz opis, a dłuższa treść przewija się w karcie.',
                ],
                'image' => self::image(
                    'narracja.webp',
                    'Scena narracyjna: tło na cały obszar i karta ze strażnikiem, tytułem, opisem oraz przyciskami układu.',
                ),
            ],
            [
                'id' => 'walka',
                'title' => 'Mapa bitewna',
                'paragraphs' => [
                    'Tło wypełnia scenę. Wybrany token dodaj jako postać gracza lub przeciwnika. Na stole widoczny jest portret, a kliknięcie otwiera imię, punkty życia i notatkę. Imię ustawiasz niezależnie od nazwy tokenu.',
                    'Licznik tury znajduje się u góry sceny. Mistrz Gry zmienia jego numer, a drużyna widzi aktualną turę. W ustawieniach sceny możesz ukryć wartości punktów życia.',
                ],
                'image' => self::image(
                    'walka.webp',
                    'Scena walki: tło trawy do krawędzi, licznik tury i otwarta karta postaci z imieniem, punktami życia i notatką.',
                ),
            ],
            [
                'id' => 'kosci',
                'title' => 'Kości w przeglądarce',
                'paragraphs' => [
                    'Panel „Rzut kośćmi” obsługuje d4, d6, d8, d10, d12, d20 i d100. Wybierz pulę kości, dodaj modyfikator i wykonaj rzut. Imię gracza jest zapamiętywane w jego przeglądarce.',
                    'Wynik trafia do wspólnej historii, dlatego widzą go wszyscy uczestnicy stołu.',
                ],
                'image' => self::image(
                    'kosci.webp',
                    'Panel rzutu kośćmi FreeRoll z wyborem kości, modyfikatorem i historią wyników.',
                ),
            ],
            [
                'id' => 'panel',
                'title' => 'Notatki, makra, PDF i liczniki',
                'paragraphs' => [
                    'Dolny panel zawiera narzędzia przydatne podczas sesji. Możesz otworzyć do trzech notatników jednocześnie, zapisywać w nich tekst lub korzystać z szablonów HTML, na przykład kart postaci. Notatki można zapisać jako JSON albo wyeksportować do HTML.',
                    'Makra obsługują formuły takie jak 2d6+@str i odczytują nazwane pola z kart w notatnikach. Czytnik PDF otwiera pliki stołu oraz lokalne dokumenty, które pozostają wyłącznie w Twojej przeglądarce. Mistrz Gry może też udostępnić drużynie liczniki ręczne i czasowe.',
                ],
                'image' => self::image(
                    'panel-dolny.webp',
                    'Dolny panel stołu z otwartymi notatkami i zakładkami czytnika PDF, makr oraz liczników.',
                ),
            ],
            [
                'id' => 'przygoda',
                'title' => 'Przygoda',
                'paragraphs' => [
                    'Przycisk „Przygoda” w górnej części bocznego panelu jest dostępny wyłącznie dla Mistrza Gry. Otwiera wpisy w miejscu mapy, nie zamykając pozostałych narzędzi sesji. Możesz też uruchomić panel Przygoda w osobnym oknie.',
                    'Dodawaj wpisy i łącz je przez zaznaczenie tekstu oraz polecenie „Link do wpisu”. Kliknięcie linku otwiera podgląd, a edycja pozostaje w zakładce danego wpisu. Formuła, na przykład 2d6+2, wykona rzut i zapisze wynik w tej samej historii co panel kości. Eksport zapisuje przygodę do pliku, natomiast import zastępuje obecne wpisy zawartością wybranego pliku.',
                ],
                'image' => self::image(
                    'przygoda.webp',
                    'Panel Przygoda u Mistrza Gry: lista wpisów, tekst z linkiem i formułą kości oraz okienko podglądu.',
                ),
            ],
            [
                'id' => 'ping',
                'title' => 'Ping, czyli przywołanie uwagi',
                'paragraphs' => [
                    'Narzędzie „Przyciągnij uwagę” jest dostępne dla Mistrza Gry. Wskaż pole na mapie, a widok pozostałych osób przewinie się do tego miejsca i je podświetli.',
                    'Znacznik możesz usunąć, aby osoby dołączające później nie były przenoszone do nieaktualnego miejsca.',
                ],
                'image' => self::image(
                    'ping.webp',
                    'Podświetlony ping na polu mapy, którym Mistrz Gry przywołuje widok graczy.',
                ),
            ],
            [
                'id' => 'pulpit',
                'title' => 'Pulpit i pierwszy widget',
                'paragraphs' => [
                    'Pulpit widgetów to siatka okien. Każde okno jest modułem, na przykład mapą, kośćmi, kartą postaci lub tekstem. Mistrz Gry dodaje je przyciskiem „+ Widget”.',
                    'Nowe okno możesz przeciągnąć za nagłówek, a jego rozmiar zmienić prawą lub dolną krawędzią albo prawym dolnym rogiem. Gracze widzą udostępnione okna w takim samym miejscu jak Mistrz Gry.',
                ],
                'image' => self::image(
                    'widgety-pulpit.webp',
                    'Pulpit widgetów FreeRoll z mapą, inicjatywą i tekstem na wspólnej siatce.',
                ),
            ],
            [
                'id' => 'oczko',
                'title' => 'Widoczność i edycja widgetów',
                'paragraphs' => [
                    'W nagłówku widgetu Mistrz Gry znajdzie ikonę oka i kłódki. Otwarte oko udostępnia okno drużynie w tym samym miejscu siatki, a zamknięte ukrywa je wraz z jego danymi.',
                    'Otwarta kłódka pozwala graczom zapisywać dane w tym oknie, a zamknięta daje im dostęp tylko do odczytu. Mistrz Gry może zapisywać zawsze. Przycisk „@” pokazuje alias używany w formułach, na przykład @karta-a.str. Dwuklik w tytuł pozwala zmienić nazwę okna.',
                ],
                'image' => self::image(
                    'widgety-pulpit.webp',
                    'Nagłówki widgetów na pulpicie z ikonami widoczności, edycji i aliasów.',
                ),
            ],
            [
                'id' => 'uklady',
                'title' => 'Układy i półka',
                'paragraphs' => [
                    'Zapisywane układy na górnym pasku mogą odpowiadać na przykład narracji, walce lub mapie. Przycisk „+” zapisuje bieżące rozmieszczenie pod nową nazwą. Wybranie układu zmienia całej drużynie pozycje i uprawnienia okien oraz rozmiar siatki. Gwiazdka przy nazwie oznacza, że pulpit zmienił się od ostatniego zapisu.',
                    'Widgety niewchodzące w wybrany układ trafiają na półkę. Zachowują dane, nie są widoczne dla graczy i nie zajmują miejsca na siatce. Mistrz Gry może przywrócić je z półki jednym kliknięciem. Minimalizacja oraz widok pełnoekranowy dotyczą wyłącznie Twojego ekranu.',
                ],
                'image' => self::image(
                    'widgety-uklad.webp',
                    'Górny pasek stołu z widgetami: zapisane układy sesji i pigułki widgetów na półce.',
                ),
            ],
            [
                'id' => 'mapa-widgetow',
                'title' => 'Mapa i assety na pulpicie',
                'paragraphs' => [
                    'Widgety Mapa i Assety pozwalają przygotować scenę taktyczną obok innych okien. W Assetach wybierzesz elementy mapy albo tokeny oraz materiały bieżącego stołu lub wspólnej biblioteki. Wybierz grafikę, a następnie umieść ją na mapie.',
                    'Na mapie możesz ustawiać tokeny i elementy, usuwać je, obracać, zmieniać ich rozmiar oraz wskazywać drużynie ważne miejsce. Sceny narracyjne, sceny walki i panel Przygoda są dostępne w klasycznym trybie stołu.',
                ],
                'image' => self::image(
                    'widgety-mapa.webp',
                    'Widgety Mapa i Assety: biblioteka grafik ze źródłem Stół i Globalne oraz tokeny na planszy.',
                ),
            ],
        ];
    }

    public static function homeSchema(): array
    {
        $meta = self::homeMeta();
        $home = route('home');

        return [
            '@context' => 'https://schema.org',
            '@graph' => [
                [
                    '@type' => 'WebSite',
                    '@id' => $home.'#website',
                    'name' => 'FreeRoll VTT',
                    'url' => $home,
                    'inLanguage' => 'pl-PL',
                    'description' => $meta['description'],
                ],
                [
                    '@type' => 'SoftwareApplication',
                    'name' => 'FreeRoll VTT',
                    'applicationCategory' => 'GameApplication',
                    'operatingSystem' => 'Web',
                    'url' => $home,
                    'description' => $meta['description'],
                    'offers' => [
                        '@type' => 'Offer',
                        'price' => '0',
                        'priceCurrency' => 'PLN',
                    ],
                    'isAccessibleForFree' => true,
                ],
                [
                    '@type' => 'FAQPage',
                    'mainEntity' => array_map(fn (array $faq): array => [
                        '@type' => 'Question',
                        'name' => $faq['q'],
                        'acceptedAnswer' => [
                            '@type' => 'Answer',
                            'text' => $faq['a'],
                        ],
                    ], self::faqs()),
                ],
            ],
        ];
    }

    public static function tutorialSchema(): array
    {
        $meta = self::tutorialMeta();

        return [
            '@context' => 'https://schema.org',
            '@type' => 'HowTo',
            'name' => 'Jak zagrać na darmowym stole VTT FreeRoll',
            'description' => $meta['description'],
            'inLanguage' => 'pl-PL',
            'step' => array_map(function (array $step, int $index): array {
                return [
                    '@type' => 'HowToStep',
                    'position' => $index + 1,
                    'name' => $step['title'],
                    'text' => implode(' ', $step['paragraphs']),
                    'url' => route('tutorial').'#'.$step['id'],
                    'image' => $step['image']['src'],
                ];
            }, self::steps(), array_keys(self::steps())),
        ];
    }

    public static function sheetsGuideUrl(): string
    {
        return self::GITHUB.'/blob/main/docs/TWORZENIE-SZABLONÓW.md';
    }

    public static function widgetsGuideUrl(): string
    {
        return self::GITHUB.'/blob/main/docs/mode_2-widgets-pl.md';
    }

    /**
     * @return array{src: string, alt: string, width: int, height: int}
     */
    public static function sheetImages(): array
    {
        return [
            'editor' => self::image(
                'edytor-szablonu.webp',
                'Edytor szablonów dla Mistrza Gry z sekcjami, polami i przyciskiem zapisu karty postaci.',
            ),
            'sheet' => self::image(
                'karta-notatnik.webp',
                'Karta postaci w notatniku stołu z polami do uzupełnienia i przyciskiem rzutu kośćmi.',
            ),
        ];
    }

    public static function sheetsSchema(): array
    {
        $meta = self::sheetsMeta();
        $url = route('sheets');

        return [
            '@context' => 'https://schema.org',
            '@type' => 'TechArticle',
            'headline' => 'Karty postaci i szablony w FreeRoll VTT',
            'description' => $meta['description'],
            'inLanguage' => 'pl-PL',
            'url' => $url,
            'image' => self::sheetImages()['sheet']['src'],
        ];
    }

    /**
     * @return array{pulpit: array{src: string, alt: string, width: int, height: int}, plik: array{src: string, alt: string, width: int, height: int}, mapa: array{src: string, alt: string, width: int, height: int}}
     */
    public static function widgetImages(): array
    {
        return [
            'pulpit' => self::image(
                'widgety-pulpit.webp',
                'Pulpit widgetów z kilkoma oknami: mapa, inicjatywa i tekst.',
            ),
            'plik' => self::image(
                'widgety-plik.webp',
                'Panel plików Mistrza Gry z katalogiem widgets i przesłanym modułem HTML.',
            ),
            'mapa' => self::image(
                'widgety-mapa.webp',
                'Widget Assety ze wspólną biblioteką obok mapy z umieszczonym tokenem.',
            ),
        ];
    }

    public static function widgetsSchema(): array
    {
        $meta = self::widgetsMeta();

        return [
            '@context' => 'https://schema.org',
            '@type' => 'TechArticle',
            'headline' => 'Jak zbudować widget na stole FreeRoll',
            'description' => $meta['description'],
            'inLanguage' => 'pl-PL',
            'url' => route('widgets'),
            'image' => self::widgetImages()['pulpit']['src'],
        ];
    }

    public static function changelogMeta(): array
    {
        return [
            'title' => 'Lista zmian FreeRoll VTT | Nowości i wersje',
            'description' => 'Sprawdź aktualne wersje i najważniejsze zmiany w FreeRoll: darmowym stole VTT do sesji RPG online.',
        ];
    }

    public static function changelogSchema(int $version): array
    {
        $meta = self::changelogMeta();

        return [
            '@context' => 'https://schema.org',
            '@type' => 'WebPage',
            'name' => 'Lista zmian FreeRoll VTT',
            'description' => $meta['description'],
            'inLanguage' => 'pl-PL',
            'url' => route('changelog'),
            'about' => [
                '@type' => 'SoftwareApplication',
                'name' => 'FreeRoll VTT',
                'softwareVersion' => (string) $version,
                'applicationCategory' => 'GameApplication',
                'operatingSystem' => 'Web',
            ],
        ];
    }
}
