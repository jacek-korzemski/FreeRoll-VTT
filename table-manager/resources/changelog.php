<?php

// Najnowsza wersja na górze.
// Element: ['version' => int, 'items' => list<string>]
// Wpis 19 opisuje zmiany pulpitu, które przy numerze 19 czekały na commit.
// Skill /changelog dopisuje tylko nowsze numery i nie zmienia starych zdań.

return [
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
