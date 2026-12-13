<?php

// Najnowsza wersja na górze.
// Element: ['version' => int, 'items' => list<string>]
// Wpis 19 opisuje zmiany pulpitu, które przy numerze 19 czekały na commit.
// Skill /changelog dopisuje tylko nowsze numery i nie zmienia starych zdań.

return [
    [
        'version' => 37,
        'items' => [
            'Na pulpicie okna mogą na sobie leżeć. Przesunięcie i zmiana rozmiaru skaczą do kratki i nie spychają sąsiadów. Na wierzchu zostaje okno złapane za pasek tytułu, przywrócone z dołu albo wysunięte przez sam widget. Kratki są schowane i ledwo widać je przy przesuwaniu. Pulpit wypełnia okno, a wiersze rosną, gdy widget schodzi niżej. Nowy widget szuka pierwszego wolnego miejsca, z jedną pustą kratką od krawędzi i od innych okien. Zmiana szerokości okna nie przestawia widgetów. Zniknęły auto-układ, jednorazowe układanie kafelków i wolny układ.',
            'Dolny pasek działa jak pasek zadań. Przycisk jest szeroki na napis: przy otwartym oknie jest ikona prostokąta, przy zminimalizowanym kreska. Klik zasłoniętego wysuwa go na wierzch. Zminimalizowany zostaje tylko na tym pasku. Maksymalizacja wypełnia pulpit między górnym paskiem a dolnym. U MG widgety zdjęte układem są na tym pasku przerywane, a klik kładzie je w pierwsze wolne miejsce, z tą samą pustą kratką.',
            'U MG zakładki graczy zastąpił przełącznik Mój stół i Lista graczy. Z listy otwiera się stół tej osoby, a krzyżyk nieaktywnego gracza jest w tej liście. Na tym stole MG dodaje widget tym samym przyciskiem + Widget i tą samą listą, którą widzi gracz.',
            'Widget Makra ma zakładki Wszystkie, Własne i Dodaj nowe. Wszystkie zbiera rzuty z kart i własne makra. Rzuty z karty są w grupach według sekcji. Gdy przycisk nie ma własnej kości, bierze ją z pola w tej samej kratce, na przykład kość broni. Dodaj nowe składa makro z kości, liczby i pól karty. Da się dodać wartość tylko wtedy, gdy kratka na karcie jest zaznaczona. Na liście i przy polach jest szukajka.',
            'Własne makro dostaje skrót klawisza. Działa też, gdy widget jest zminimalizowany. Przytrzymanie nie powtarza rzutu, a po puszczeniu jest krótka przerwa. W polu tekstowym skrót milczy.',
            'W kościach 3D, gdy kości się zatrzymają, pole przygasa i wynik wychodzi na środku.',
        ],
    ],
    [
        'version' => 36,
        'items' => [
            'Na pulpicie kratka ma 16 pikseli, bez odstępu. Stary układ przelicza się raz, więc okna zostają tej samej wielkości. Od szerokości 1024 pikseli kolumn jest tyle, ile wejdzie w okno. Węższy pulpit zostaje przy 64 kolumnach i przewija się w bok. Wiersze biorą się z widgetów: puste miejsce pod ostatnim jest ucinane, a brakujące dokładają się przy stawianiu. Najmniejszy widget ma około osiem na sześć kratek, żeby pasek tytułu dało się chwycić.',
            'Na pasku widgetu jest wolny układ. Taki widget schodzi z siatki, nie spycha innych i może na nich leżeć. Pozycja zostaje tylko na tym ekranie. Wyłączenie wstawia go z powrotem w kratki. Wyjęcie z paska albo złapanie kładzie go na wierzchu, a auto-układ go pomija.',
            'Doszedł widget Makra. Zbiera przyciski rzutów z kart postaci. Gdy kart jest więcej, nazwa dostaje przedrostek karty. Własne makro wpisuje się w tym oknie i może brać liczbę z wybranej karty.',
            'W talii Kart gracze widzą pasek miniaturek, tak jak MG. Gdy MG pokaże nową kartę, u gracza wychodzi ona na wierzch z animacją, a okno talii wraca na pulpit, także gdy było zminimalizowane.',
            'Na karcie postaci na pulpicie jest przełącznik jasnego i ciemnego wyglądu. Widzi go cały stół. Przełącznik jest na kartach poza szablonem L5R.',
            'Na karcie Shadowdark da się wpisać własną broń i własny pancerz. Na karcie Neuroshimy własny pancerz ma nazwę, bazę KP i limit Zręczności.',
            'U MG zakładka gracza, który jest offline, ma krzyżyk. Usuwa jego profil, kartę i widgety. Gdy ta osoba wejdzie ponownie tym samym imieniem, dostaje czystą kartę.',
            'W panelu stołów, przy stole z pulpitem, jest przycisk Widgety. Odznaczenie typu chowa go z menu i ze stołu. Postawione kopie znikają, dane zostają, a ponowne zaznaczenie je przywraca. Ten wybór zostaje po aktualizacji stołu.',
        ],
    ],
    [
        'version' => 35,
        'items' => [
            'Obok auto-układu jest przycisk, który raz układa kafelki bez przerw między nimi. Kafelek może urosnąć o jedną albo dwie kratki, żeby domknąć szczelinę. Zminimalizowane lądują pod spodem i po wyjęciu z paska zostają na końcu.',
            'Doszedł widget Obrazki: kilka grafik w jednym oknie, przewijane strzałkami, miniaturami i gestem. Dopasowanie działa jak w Obrazku. Edytuje ten, kto ma odblokowany widget, a pozostali tylko przewijają.',
            'W Przygodzie jest widok HTML. Wkleja się tam kod albo tabelkę skopiowaną ze strony, a powrót do edytora zostawia oczyszczony tekst.',
            'W Tabelkach nazwę zmienia się w polu na pasku. Usunięcie pyta w tym samym pasku, zanim tabela zniknie.',
        ],
    ],
    [
        'version' => 34,
        'items' => [
            'Na pulpicie doszedł widget Tabelki. MG wkleja albo wczytuje CSV, TSV albo JSON, także z plików stołu, i trzyma kilka tabel w jednym oknie. Da się szukać i sortować kolumny. Gracze te tabele widzą.',
        ],
    ],
    [
        'version' => 33,
        'items' => [
            'W Przygodzie lista wpisów rysuje linie drzewa między grupą a tym, co jest w środku. Szerokość listy da się przeciągnąć i zostaje zapisana. Przyciski zmiany nazwy i usunięcia wychodzą po najechaniu, a na ekranie dotykowym są widoczne od razu.',
        ],
    ],
    [
        'version' => 32,
        'items' => [
            'Na mapie pulpitu zaznaczony kształt mgły przejmuje akcję Pokaż albo Schowaj. Schowanie zostawia kształt na planszy, więc komnatę da się przygotować przed sesją i odsłonić później. Schowany kształt ma przerywany obrys.',
        ],
    ],
    [
        'version' => 31,
        'items' => [
            'W Przygodzie wpisy układają się w grupy, także grupa w grupie. Usunięcie grupy zostawia to, co było w środku, razem z treścią i linkami.',
            'Podgląd PDF ma strzałkę, która chowa listę plików. Wybór zostaje w tej przeglądarce.',
            'Wynik tabeli losowej da się zamknąć krzyżykiem, zanim MG pokaże go graczom.',
            'Tekst udostępnionej karty jest większy i stoi na jaśniejszym polu pergaminu.',
        ],
    ],
    [
        'version' => 30,
        'items' => [
            'Ramka i rewers widgetu Karta mają nową grafikę.',
        ],
    ],
    [
        'version' => 29,
        'items' => [
            'Przygoda losuje z widgetu Tabele losowe. Zapis [[nazwa tabeli]] albo przycisk kości wstawia rzut, a wynik można pokazać graczom. Widget tabel musi zostać otwarty na stole.',
        ],
    ],
    [
        'version' => 28,
        'items' => [
            'Na pulpicie doszedł widget Przygoda, tylko dla MG. To notes z wpisami, zakładkami i edytorem: linki między wpisami, klikalne rzuty kości, obrazki oraz eksport i import ZIP. Gracze tych notatek nie dostają.',
            'Rozmiar siatki pulpitu ustawia się strzałkami przy liczbie kolumn i wierszy.',
            'Nowy widget przy dodaniu nie jest wyższy niż pięć kratek. Później nadal da się go rozciągnąć.',
        ],
    ],
    [
        'version' => 27,
        'items' => [
            'Doszedł widget Karty, tylko dla MG. MG zbiera talię, przełącza karty na pasku i puszcza pojedyncze graczom. Gracze widzą karuzelę samych udostępnionych kart. Kopia zostaje w talii po zamknięciu widgetu Karta.',
            'Na widgecie Karta przycisk „Graczom” zapisuje kopię w tej talii.',
        ],
    ],
    [
        'version' => 26,
        'items' => [
            'Doszedł widget Karta: grafika na górze, tekst na dolnym pergaminie. Obrazek wybiera się z biblioteki albo upuszcza na kartę.',
            'Doszedł widget Pochodnia. MG ustawia czas i klika start, a ogień schodzi wzdłuż paska, bez cyfr.',
            'Karta Shadowdark ma kreator postaci.',
        ],
    ],
    [
        'version' => 25,
        'items' => [
            'Doszedł szablon karty Shadowdark, na klasycznym stole i na pulpicie. Ma cechy, ataki, czary i rzuty prosto z karty.',
            'Karta postaci na pulpicie liczy pola skryptem szablonu, tak jak na klasycznym stole.',
        ],
    ],
    [
        'version' => 24,
        'items' => [
            'Na mapie pulpitu doszła mgła wojny. MG maluje kratki albo kształty: prostokąt, elipsę, wielokąt i odręczny obrys. Pokaż wycina dziurę, Schowaj nakłada mgłę z powrotem. U MG mgła jest półprzezroczysta, u graczy pełna.',
            'Doszedł widget Tablica: wspólny rysunek ołówkiem, figurami, tekstem i obrazkami. Cofanie zostaje w tej przeglądarce.',
            'Token na mapie ma menu po najechaniu: rozmiar i nazwa, notatka MG, duplikat i usunięcie. Mapa ma przycisk powiększenia.',
        ],
    ],
    [
        'version' => 23,
        'items' => [
            'Na pulpicie widgetów doszedł widget „Kości 3D”. Animuje rzut d4, d6, d8, d10, d12, d20 i d100 tak, że kości lądują na ściankach wylosowanych przez stół, więc wynik jest ten sam co przy zwykłych kościach. Rzuty Losu i L5R widać tylko jako tekst. Przycisk „Cienie” wyłącza cienie na słabszym sprzęcie. Gdy przeglądarka nie rysuje trójwymiaru, zostaje sam wynik. Gracz może dodać ten widget u siebie, a MG na stole.',
            'Menu „+ Widget” układa typy w grupach: Kości, Handouty, Przebieg, Komunikacja, Scena, Postacie, Losowanie i Własne. Szukajka łapie też nazwę grupy. Typ tylko dla MG nadal ma plakietkę.',
            'Nowy stół startuje z 12 kolumnami i 6 wierszami. Widget przy dodaniu nie jest wyższy niż sześć kratek, a później można go rozciągnąć, także powyżej sześciu.',
        ],
    ],
    [
        'version' => 22,
        'items' => [
            'Menu „+ Widget” ma pole szukania. U MG lista dzieli się na „Tylko MG” i „Pozostałe”.',
            'Na karcie postaci na pulpicie puste pola dostają wartości z szablonu przy pierwszym otwarciu. Wybór z listy może uzupełnić inne pola tej samej karty, na przykład kości, zasięg i odrzut broni.',
            'Doszedł szablon karty „Neuroshima: Ostatnia Era”, na klasycznym stole i na pulpicie widgetów.',
        ],
    ],
    [
        'version' => 21,
        'items' => [
            'Gracz dodaje własny widget przyciskiem „+ Widget”. Okno i dane widzi tylko on oraz MG w jego zakładce. Kości, kości Losu, L5R, karty bezpieczeństwa, podgląd drużyny i czat zostają przy MG. Własnych widgetów może być do dwudziestu.',
            'Oko na własnym widgecie otwiera menu: tylko ja, pokaż Mistrzowi Gry albo pokaż wszystkim przy stole. Inni mają podgląd i nie mogą widgetu zamknąć ani przemianować. MG może udostępnienie cofnąć. Złota poświata oznacza widget od MG, a zielonkawa widget gracza. W motywie Las ta poświata jest fioletowa.',
            'Pulpit gracza nie kopiuje miejsc MG. Widget pokazany przez MG i własny widget gracza lądują na pierwszej wolnej kratce jego siatki. Przesunięcie u MG zostawia układ gracza. „Resetuj mój układ” układa od nowa to, co gracz właśnie widzi.',
            'Gracz może wybrać istniejący plik do swojego widgetu. Wgrywanie i kasowanie plików zostają przy MG.',
        ],
    ],
    [
        'version' => 20,
        'items' => [
            'Zmiany pulpitu widgetów z numeru 19 weszły do tej paczki i są opisane przy poprzedniej wersji.',
            'Na stronie serwisu widać oba tryby stołu. Doszła podstrona o własnych widgetach i lista zmian, a poradnik „Jak grać” prowadzi też przez pulpit.',
            'Strona kart postaci opisuje ten sam szablon na pulpicie widgetów oraz warunek sukcesu przy rzucie z karty.',
            'W panelu stołów komunikaty logowania, zmiany hasła i błędów formularza są po polsku. Tytuł karty mówi „Zaloguj się”, „Twoje stoły” albo „Profil”.',
        ],
    ],
    [
        'version' => 19,
        'items' => [
            'Na pulpicie widgetów doszedł podgląd PDF. MG wybiera plik ze stołu, a okno pokazuje go w przeglądarce. Drugi widget, „PDF - legacy device”, rysuje ten sam plik na starszym tablecie, na którym przeglądarka nie pokaże PDF sama.',
            'Gracz może otworzyć PDF z własnego dysku. Plik zostaje w tej przeglądarce. Na serwer idzie tylko nazwa, więc na innym komputerze pozycja jest wyszarzona, dopóki pliku nie ma lokalnie.',
            'Przy wejściu na pulpit imię jest wymagane. Z niego powstaje profil gracza: własny układ okien, zminimalizowane widgety i lista lokalnych PDF. Po zalogowaniu stół przywraca ten układ.',
            'MG ma osobną zakładkę dla każdego gracza. W niej układa widgety tej osoby i poprawia jej dane, także pola widoczne tylko dla niej.',
            'Imiona wpisane w tej przeglądarce wracają na liście przy logowaniu. Pozycja „Nowy gracz” dopisuje kolejne.',
            'Czat trzyma dziennik osobno od planszy. Szept dociera do nadawcy, adresata i MG. Zapis stołu nie kasuje historii. Stare wiadomości zapisane w widgecie nie przechodzą do nowego dziennika.',
            'Ping na mapie widać na każdej otwartej mapie. Pozostałe mapy przesuwają się do wskazanej kratki. Samo otwarcie mapy nie odtwarza animacji pingu, który już leży na stole.',
            'Prywatne notatki gracza są przypisane do imienia, nie do jednorazowej sesji przeglądarki. Po ponownym wejściu tym samym imieniem zostają przy tej osobie. Starsze wpisy z poprzedniej sesji nie są już pokazywane.',
        ],
    ],
];
