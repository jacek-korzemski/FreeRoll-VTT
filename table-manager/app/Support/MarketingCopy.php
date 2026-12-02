<?php

namespace App\Support;

class MarketingCopy
{
    public const GITHUB = 'https://github.com/jacek-korzemski/FreeRoll-VTT';

    public static function homeMeta(): array
    {
        return [
            'title' => 'Darmowy stół VTT do gier RPG online | FreeRoll',
            'description' => 'Darmowy stół VTT do gier RPG online. Klasyczny stół ze scenami albo pulpit widgetów: mapa, kości, karty postaci i własne moduły. Graj w przeglądarce, bez instalacji u graczy.',
        ];
    }

    public static function tutorialMeta(): array
    {
        return [
            'title' => 'Jak zagrać na darmowym stole VTT | FreeRoll',
            'description' => 'Tutorial FreeRoll: jak założyć stół, wybrać tryb klasyczny albo widgety, załączyć globalne assety i poprowadzić sesję. Mapa, mgła, przygoda albo pulpit modułów. Wystarczy przeglądarka.',
        ];
    }

    public static function sheetsMeta(): array
    {
        return [
            'title' => 'Karty postaci i szablony VTT | FreeRoll',
            'description' => 'Karty postaci w darmowym stole VTT: pola, rzuty i szablony HTML. Ten sam plik działa w notatniku klasycznego stołu i w widgecie karty na pulpicie. MG składa kartę w edytorze albo wgrywa plik.',
        ];
    }

    public static function widgetsMeta(): array
    {
        return [
            'title' => 'Widgety i moduły stołu VTT | FreeRoll',
            'description' => 'Jak zbudować moduł na stole z widgetami: plik HTML, manifest i stan VTT. Rzut z karty, czytanie pól innego okna i wgranie przez Pliki oraz + Widget.',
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
            'Plansza FreeRoll: siatka, tło mapy i tokeny postaci podczas sesji RPG w przeglądarce.',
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
                'text' => 'Wystarczy imię, nazwa użytkownika, e-mail i hasło. Nazwa użytkownika wchodzi w adres Twoich stołów i później się nie zmienia.',
                'href' => route('register'),
            ],
            [
                'title' => 'Utwórz stół',
                'text' => 'Podajesz nazwę, hasła, język i motyw. Wybierasz klasyczny stół albo stół z widgetami i możesz załączyć globalne assety. Na koncie są trzy stoły, a na własne pliki 50 MB.',
                'href' => route('tutorial').'#stol',
            ],
            [
                'title' => 'Zaproś drużynę',
                'text' => 'Wysyłasz link do stołu. Gracze wchodzą hasłem gracza, Ty hasłem MG. Wszyscy widzą tę samą scenę albo ten sam pulpit, bez instalowania programu.',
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
                'text' => 'Jedna plansza dla całej drużyny. Sceny przełączasz okiem: mapa taktyczna, mapa bitewna albo scena narracyjna. Mgła, przygoda i notatniki zostają przy tej samej sesji.',
                'href' => route('tutorial').'#mapa',
                'points' => [
                    'Siatka, tokeny, mgła wojny i ping',
                    'Przygoda MG z linkami i rzutami w tekście',
                    'Karty postaci w notatniku i przy tokenie',
                ],
                'image' => self::image(
                    'mapa.webp',
                    'Klasyczny stół FreeRoll: siatka, tło mapy i tokeny podczas sesji RPG.',
                ),
            ],
            [
                'title' => 'Stół z widgetami',
                'text' => 'Pulpit z oknami, które MG układa sam. Mapa, kości, karta i własne moduły stoją obok siebie. Gotowy układ sesji przełącza drużynę jednym kliknięciem.',
                'href' => route('widgets'),
                'points' => [
                    'Moduł to jeden plik HTML, bez budowania aplikacji',
                    'Oczko pokazuje okno graczom, kłódka puszcza im zapis',
                    'Ta sama karta postaci działa też tutaj',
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
                'text' => 'Mapa taktyczna, mapa bitewna i scena narracyjna to osobne sceny. MG podgląda jedną u siebie, a oko pokazuje drużynie tę, na której gracie.',
                'href' => $tutorial.'#sceny',
            ],
            [
                'title' => 'Scena narracyjna',
                'text' => 'Karty z portretem, tytułem i opisem leżą na tle sceny. MG układa je i ukrywa. Gracz czyta, a długi tekst przewija w karcie.',
                'href' => $tutorial.'#narracja',
            ],
            [
                'title' => 'Mapa bitewna',
                'text' => 'Portrety na tle sceny. Klik otwiera imię, punkty życia i notatkę. MG prowadzi licznik tury, drużyna widzi numer.',
                'href' => $tutorial.'#walka',
            ],
            [
                'title' => 'Tło i siatka',
                'text' => 'Plansza opiera się na polu 64×64 pikseli. Tło przesuwasz, skalujesz i resetujesz, a siatkę możesz schować, gdy rysunek ma zostać czystą ilustracją.',
                'href' => $tutorial.'#mapa',
            ],
            [
                'title' => 'Tokeny i elementy mapy',
                'text' => 'Postacie i przedmioty stawiasz na polach. Źródło Stół bierze pliki tego pokoju, Globalne wspólną bibliotekę. Edycja elementów obraca i skaluje to, co już stoi, a gumka sprząta planszę.',
                'href' => $tutorial.'#tokeny',
            ],
            [
                'title' => 'Mgła wojny',
                'text' => 'Mistrz Gry odkrywa i zakrywa pola pędzlem. Gracze widzą tylko to, co im pokażesz. Podgląd 50% zostawia mapę widoczną dla Ciebie.',
                'href' => $tutorial.'#mgla',
            ],
            [
                'title' => 'Kości',
                'text' => 'd4, d6, d8, d10, d12, d20 i d100, modyfikator i wspólna historia rzutów.',
                'href' => $tutorial.'#kosci',
            ],
            [
                'title' => 'Notatki i szablony',
                'text' => 'Do trzech notatników naraz. Zwykły tekst albo szablon HTML, na przykład karta postaci, z zapisem do JSON i eksportem do HTML.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Przygoda',
                'text' => 'Wpisy Mistrza Gry łączysz linkami. Klik w formułę rzuca kośćmi na stół, a całość da się otworzyć w osobnym oknie. Eksport i import przenoszą przygodę między sesjami. Gracze tego nie widzą.',
                'href' => $tutorial.'#przygoda',
            ],
            [
                'title' => 'Makra',
                'text' => 'Rzut zapisujesz raz, na przykład 2d6+@str. Makro czyta pola z karty w notatniku i wrzuca wynik do historii kości.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Czytnik PDF',
                'text' => 'Podręczniki z serwera otwierasz przy mapie. Lokalny PDF zostaje tylko w Twojej przeglądarce i nie zajmuje limitu stołu.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Ping',
                'text' => 'Mistrz Gry klika pole, a widok drużyny przewija się tam z podświetleniem. Ping da się zdjąć, żeby nie ciągnął kolejnych graczy.',
                'href' => $tutorial.'#ping',
            ],
            [
                'title' => 'Liczniki',
                'text' => 'Ręczne albo czasowe. Mogą zostać u Ciebie albo pojawić się u wszystkich przy stole, na przykład jako runda albo pochodnia.',
                'href' => $tutorial.'#panel',
            ],
            [
                'title' => 'Globalne assety',
                'text' => 'Wspólna biblioteka map, tokenów i teł. Pliki zostają w bibliotece i nie wchodzą w limit 50 MB stołu. Włączasz je przy tworzeniu stołu albo później w jego ustawieniach.',
                'href' => $tutorial.'#stol',
            ],
            [
                'title' => 'Pulpit widgetów',
                'text' => 'Drugi tryb stołu to siatka okien. MG dodaje moduły przyciskiem + Widget, pokazuje je drużynie oczkiem i zapisuje układy sesji.',
                'href' => $tutorial.'#pulpit',
            ],
            [
                'title' => 'Układy sesji',
                'text' => 'Pigułka na górnym pasku, na przykład Narracja, Walka albo Mapa, przełącza wszystkim pozycję okien, oczko i kłódkę. Widgety spoza układu schodzą na półkę i trzymają swoje dane.',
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
                'a' => 'Tak. Konto i gra nic nie kosztują. Kod FreeRoll jest otwarty i leży na GitHubie.',
            ],
            [
                'q' => 'Czy gracze muszą coś instalować?',
                'a' => 'Nie. Wystarczy przeglądarka, link do stołu i hasło. Nie ma aplikacji na telefon ani programu na komputer.',
            ],
            [
                'q' => 'Czym różni się hasło gracza od hasła Mistrza Gry?',
                'a' => 'Hasło gracza otwiera stół uczestnika: mapa, kości, notatki, PDF. Hasło MG dodaje prowadzenie. Na klasycznym stole są to mgła, sceny, pliki, ping i przygoda. Na pulpicie: dodawanie widgetów, oczko, kłódka i układy. Oba hasła ustawiasz przy tworzeniu stołu i możesz je później zmienić w panelu.',
            ],
            [
                'q' => 'Ile stołów mogę założyć?',
                'a' => 'Domyślnie trzy na konto. Każdy ma własny adres, własne hasła i 50 MB na własne materiały: tokeny, elementy mapy, tła, szablony HTML i PDF. Globalna biblioteka, gdy ją załączysz, do tego limitu nie wchodzi.',
            ],
            [
                'q' => 'Czy mogę postawić FreeRoll u siebie?',
                'a' => 'Tak. Jedna paczka PHP to jeden pokój, klasyczny albo z widgetami. Table Manager obsługuje wiele stołów na jednym hostingu i przy tworzeniu stołu pyta o tryb. Ta strona informacyjna włącza się tylko przy SEO=true. Własna instalacja domyślnie pokazuje sam ekran logowania.',
            ],
            [
                'q' => 'Czy mogę użyć zwykłego hasła i głównego e-maila?',
                'a' => 'Lepiej nie. FreeRoll to projekt hobbystyczny, prowadzony po godzinach. Załóż konto na adresie, którego nie używasz do banku i poczty, i wymyśl hasło tylko do tego stołu.',
            ],
            [
                'q' => 'Czym różni się klasyczny stół od stołu z widgetami?',
                'a' => 'Klasyczny stół to jedna plansza ze scenami, mgłą i przygodą MG. Stół z widgetami to pulpit okien: mapę, kości, kartę i własne moduły układasz obok siebie i zapisujesz jako układ sesji. Oba mają te same hasła, motyw i globalne assety.',
            ],
            [
                'q' => 'Czy mogę później zmienić tryb stołu?',
                'a' => 'Tryb wybierasz raz, przy tworzeniu stołu, i zostaje na stałe. Klasyczny stół i stół z widgetami to osobne aplikacje, więc drugi tryb to drugi stół na koncie.',
            ],
            [
                'q' => 'Czym są globalne assety?',
                'a' => 'To wspólna biblioteka map, tokenów i teł. Pliki nie są kopiowane na stół i nie wliczają się do limitu 50 MB. Zaznaczasz „Załącz globalne assety” przy tworzeniu stołu albo później w jego ustawieniach. Na klasycznym stole wybierasz źródło Stół albo Globalne. Na pulpicie ta sama biblioteka jest w widgecie Assety.',
            ],
            [
                'q' => 'Czy stół aktualizuje się sam?',
                'a' => 'Właściciel klika „Aktualizuj stół” w panelu, gdy paczka na serwerze jest nowsza. Logowanie tego nie robi. Zostają hasła, wgrane pliki i stan sesji. Podmienia się kod stołu.',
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
                    'Po zalogowaniu widzisz swoje stoły i formularz „Nowy stół”. Wpisujesz nazwę, hasło gracza, hasło Mistrza Gry, język interfejsu (polski albo angielski) i szablon kolorystyczny. Potem wybierasz tryb: klasyczny stół albo stół z widgetami. Tryb zostaje na stałe, bo to dwie osobne aplikacje.',
                    'Checkbox „Załącz globalne assety” podpina wspólną bibliotekę map, tokenów i teł. Pliki zostają w bibliotece i nie wliczają się do limitu 50 MB. Da się to włączyć też później, w ustawieniach tego stołu.',
                    'Każdy stół dostaje własny adres, w postaci /vtt/user/twoja-nazwa/…. Na koncie mieszczą się trzy takie pokoje. Limit własnych plików to 50 MB na stół. Hasła zmienisz później przy stole, bez ruszania konta.',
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
                    'Stół ma osobną stronę logowania, niezależną od konta w panelu. Gracze wpisują hasło gracza. Ty, gdy prowadzisz, wpisujesz hasło MG.',
                    'Drużynie wysyłasz link i hasło gracza. Hasła MG nie podawaj przy stole, jeśli odkrywanie mapy i zmiana scen mają zostać u Ciebie.',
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
                    'Plansza to siatka o polu 64×64 pikseli. Tło, czyli rysunek lochu, lasu albo wnętrza, MG wybiera z biblioteki albo wgrywa w sekcji „Dodaj materiały”.',
                    'Tło da się przesunąć, powiększyć i zresetować. Siatkę można ukryć, kiedy ilustracja ma być czysta. Lupa zmienia powiększenie Twojego widoku.',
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
                    'W bocznym panelu są dwie listy: elementy mapy (drzwi, meble, znaczniki) i tokeny postaci. Przy każdej jest źródło: Stół albo Globalne. Stół to pliki tego pokoju, także w folderach. Globalne to wspólna biblioteka, gdy załączyłeś ją w panelu.',
                    'Jedno pole przyjmuje jedną rzecz, więc tokeny nie wchodzą sobie na głowy. Gumka zdejmuje obiekty. Edycja elementów przesuwa, obraca i skaluje to, co już stoi. Prawy przycisk myszy usuwa rzecz z pola.',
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
                    'Mgła jest narzędziem MG. Włączasz ją, wchodzisz w edycję i pędzlem odkrywasz albo zakrywasz pola. Rozmiar pędzla zmieniasz suwakiem.',
                    'Są też akcje „Odkryj wszystko” i „Zakryj wszystko”. Podgląd z przezroczystością 50% pokazuje Tobie mapę pod mgłą, podczas gdy gracze widzą tylko odkryte pola.',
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
                    'Jedna sesja to często kilka miejsc. MG dodaje scenę, zmienia jej nazwę, duplikuje albo usuwa. Ołówek otwiera typ: mapa taktyczna, mapa bitewna albo scena narracyjna. Zmiana typu zostawia na scenie to, co już leży.',
                    'Klik w nazwę to podgląd tylko u Ciebie. Oko „Pokaż tę scenę graczom” przełącza widok drużyny. Gracze nie wybierają sceny sami. Mgła i siatka są przy mapie taktycznej. Tło da się ustawić przy każdym typie.',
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
                    'Tło wypełnia całą scenę. Kartę dodajesz z tokenu albo elementu mapy zaznaczonego w bocznym panelu. Obrazek siedzi obok tytułu i opisu. Większą grafikę otwiera klik.',
                    'MG układa karty przyciskami „Przesuń w górę” i „Przesuń w dół” oraz ukrywa pojedynczą kartę. „Ukryj wszystko” chowa karty tylko na Twoim ekranie. Układ kart to poziome, dwie kolumny, karty pionowe, kronika albo wyróżniona. Gracz widzi tytuł i opis. Długi tekst przewija się w karcie.',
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
                    'Tło wypełnia scenę. Zaznaczony token dodajesz jako wroga albo gracza. Na stole widać portret. Klik otwiera imię, punkty życia i notatkę. Imię wpisujesz sam, nie bierze się z nazwy tokenu. Otwarta jest jedna postać naraz.',
                    'Licznik tury jest na górze. MG zmienia numer, gracze widzą „Tura: n”. W edycji sceny opcja „Ukryj HP” chowa liczby życia.',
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
                    'Panel „Rzut kośćmi” ma d4, d6, d8, d10, d12, d20 i d100. Składasz pulę, dopisujesz modyfikator i rzucasz. Imię gracza zostaje zapisane w przeglądarce.',
                    'Wynik wpada do wspólnej historii, więc widzą go pozostali przy stole.',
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
                    'Dolny panel trzyma narzędzia sesji. Notatniki, do trzech naraz, przyjmują tekst albo szablon HTML, na przykład kartę postaci. Zapiszesz je jako JSON albo wyeksportujesz do HTML.',
                    'Makra rzucają z wyrażeń takich jak 2d6+@str i czytają nazwane pola z szablonu w notatniku. Czytnik PDF otwiera pliki z serwera oraz lokalne PDF-y, które zostają tylko u Ciebie. Liczniki, ręczne albo czasowe, MG może pokazać całej drużynie.',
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
                    'Przycisk „Przygoda” jest na górze bocznego panelu i widzi go tylko Mistrz Gry. Otwiera wpisy zamiast mapy; sidebar, kości i dolny panel zostają. Strzałka obok nazwy, z etykietą „Otwórz w nowym oknie”, otwiera ten sam panel w osobnym oknie, na adresie stołu z ?view=adventure.',
                    'Plus dodaje wpis. Zaznaczasz tekst i wybierasz „Link do wpisu”, żeby połączyć go z innym. Klik otwiera małe okno tylko do czytania; edycja zostaje w zakładce wpisu. Formuła w tekście, na przykład 2d6+2, staje się rzutem: klik idzie do tej samej historii kości co panel „Rzut kośćmi”. Obraz wstawiasz z elementu mapy, tokenu albo tła zaznaczonego w sidebarze. W osobnym oknie sidebara nie ma. Eksport zapisuje przygodę do pliku. Import wstawia paczkę na ten stół i zastępuje obecne wpisy.',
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
                    'Narzędzie „Przyciągnij uwagę” jest dla MG. Klikasz pole na mapie, a widok pozostałych przewija się w to miejsce i podświetla je.',
                    'Ping da się usunąć. Dzięki temu ktoś, kto dołączy później, nie zostanie ściągnięty do starego znacznika.',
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
                    'Stół z widgetami to jedna siatka okien. Każde okno to moduł: mapa, kości, karta, tekst. MG dodaje je przyciskiem „+ Widget”. Pusty pulpit podpowiada właśnie ten przycisk.',
                    'Nowy widget staje najpierw w prawo. Przeciągasz go za nagłówek, a rozmiar zmieniasz prawą krawędzią, dolną krawędzią albo prawym dolnym rogiem. Gracze widzą pokazane okna w tym samym miejscu co Ty.',
                ],
                'image' => self::image(
                    'widgety-pulpit.webp',
                    'Pulpit widgetów FreeRoll z mapą, inicjatywą i tekstem na wspólnej siatce.',
                ),
            ],
            [
                'id' => 'oczko',
                'title' => 'Oczko i kłódka',
                'paragraphs' => [
                    'W nagłówku widgetu MG ma oczko i kłódkę. Otwarte oczko pokazuje okno drużynie w tym samym miejscu siatki. Zamknięte chowa widget razem z danymi: gracze ich nie dostają.',
                    'Otwarta kłódka pozwala graczom zapisywać dane tego okna. Zamknięta zostawia im odczyt. MG zapisuje zawsze. Przycisk @ pokazuje alias używany w formułach, na przykład @karta-a.str. Dwuklik w tytuł zmienia nazwę okna.',
                ],
                'image' => self::image(
                    'widgety-pulpit.webp',
                    'Nagłówki widgetów na pulpicie: oczko, kłódka i alias przy mapie, inicjatywie i tekście.',
                ),
            ],
            [
                'id' => 'uklady',
                'title' => 'Układy i półka',
                'paragraphs' => [
                    'Pigułki na górnym pasku to gotowe układy, na przykład Narracja, Walka albo Mapa. Plus zapisuje bieżące rozmieszczenie pod nową nazwą. Klik w pigułkę przełącza wszystkich naraz. Układ pamięta pozycję każdego widgetu, oczko, kłódkę i rozmiar siatki. Gwiazdka przy nazwie znaczy, że pulpit zmienił się od zapisu.',
                    'Widgety spoza wybranego układu schodzą na półkę. Zostają ich dane, gracze ich nie widzą i nie zajmują komórek, więc inny układ może użyć tego samego miejsca. MG widzi je jako pigułki na dole. Klik kładzie widget z powrotem. Minimalizacja i powiększenie na cały ekran zostają tylko na Twoim monitorze.',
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
                    'Widgety Mapa i Assety składają scenę taktyczną obok innych okien. W Assetach przełączasz elementy albo tokeny oraz źródło Stół albo Globalne. Klik grafiki bierze ją do ręki, a upuszczenie stawia ją na mapie.',
                    'Na mapie stawiasz tokeny i elementy, gumka je zdejmuje, edycja obraca i skaluje, a ping ściąga widok drużyny. Osobne narzędzia klasycznego stołu, czyli sceny narracji, walki i przygoda, zostają przy tamtym trybie.',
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
            'totalTime' => 'PT25M',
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
                'Edytor szablonów Mistrza Gry: sekcje, wiersze pól i przycisk zapisu karty postaci.',
            ),
            'sheet' => self::image(
                'karta-notatnik.webp',
                'Karta postaci w notatniku stołu, z polami do uzupełnienia i przyciskiem rzutu kością.',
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
                'Panel Pliki Mistrza Gry z folderem widgets i wgranym modułem HTML.',
            ),
            'mapa' => self::image(
                'widgety-mapa.webp',
                'Widget Assety ze źródłem Globalne obok mapy z postawionym tokenem.',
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
}
