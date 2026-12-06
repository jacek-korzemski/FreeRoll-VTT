<?php

// Najnowsza wersja na górze.
// Element: ['version' => int, 'items' => list<string>]
// Wpis 19 opisuje zmiany pulpitu, które przy numerze 19 czekały na commit.
// Skill /changelog dopisuje tylko nowsze numery i nie zmienia starych zdań.

return [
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
