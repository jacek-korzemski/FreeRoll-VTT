@php
    $meta = \App\Support\MarketingCopy::widgetsMeta();
    $images = \App\Support\MarketingCopy::widgetImages();
    $guide = \App\Support\MarketingCopy::widgetsGuideUrl();
@endphp

<x-marketing-layout current="widgets">
    <x-slot:meta>
        <x-marketing.meta
            :title="$meta['title']"
            :description="$meta['description']"
            :canonical="route('widgets')"
            :schema="\App\Support\MarketingCopy::widgetsSchema()"
        />
    </x-slot:meta>

    <div class="rounded-2xl bg-vtt-panel/95 p-6 sm:p-8">
        <nav aria-label="Okruszki" class="text-sm text-gray-200">
            <ol class="flex flex-wrap items-center gap-2">
                <li><a href="{{ route('home') }}" class="underline decoration-white/30 underline-offset-4">Strona główna</a></li>
                <li aria-hidden="true">/</li>
                <li><a href="{{ route('tutorial') }}" class="underline decoration-white/30 underline-offset-4">Jak grać</a></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">Widgety</li>
            </ol>
        </nav>

        <h1 class="mt-6 text-4xl font-semibold leading-tight text-white sm:text-5xl">Jak stworzyć własny widget</h1>
        <p class="mt-5 max-w-3xl text-lg leading-relaxed text-gray-200">
            Ta strona jest dla osób tworzących własne moduły. Na pulpicie każde okno jest widgetem — pojedynczym plikiem HTML z własnym stylem i skryptem. API <code class="text-blue-200">VTT</code> pozwala zapisywać dane oraz bezpiecznie wymieniać je z innymi oknami, bez budowania całej aplikacji.
        </p>
    </div>

    <article id="pulpit" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Jak widget działa na pulpicie</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Pulpit jest siatką okien. Mistrz Gry dodaje widget przyciskiem „+ Widget”, przeciąga go za nagłówek i zmienia jego rozmiar. Ikona oka udostępnia okno graczom, a ikona kłódki pozwala im zapisywać dane. Zapisane układy na górnym pasku przełączają całej drużynie rozmieszczenie widgetów.
            <a href="{{ route('tutorial') }}#pulpit" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Jak grać na pulpicie</a>
            prowadzi przez te gesty krok po kroku.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            FreeRoll zawiera między innymi widgety tekstu, obrazka, kości, karty postaci, mapy, assetów, inicjatywy, zegarów postępu, talii kart, tabel losowych, pomocy, kart bezpieczeństwa, podglądu drużyny oraz czatu i dziennika. Własny plik dodasz obok nich.
        </p>
        <div class="mt-6">
            <x-marketing.shot :shot="$images['pulpit']" />
        </div>
    </article>

    <article id="plik" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Jeden plik HTML</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Zapisz plik w kodowaniu UTF-8. Style umieść w <code class="text-blue-200">&lt;style&gt;</code>, a skrypt w dokumencie HTML. Ze względów bezpieczeństwa ramka widgetu nie uruchamia zewnętrznych skryptów ani arkuszy stylów. Kod rozpocznij w <code class="text-blue-200">VTT.ready</code>, gdy stół przekaże dane okna. Korzystaj ze zmiennych motywu: <code class="text-blue-200">--bg</code>, <code class="text-blue-200">--panel</code>, <code class="text-blue-200">--text</code> i <code class="text-blue-200">--accent</code>, aby widget pasował do każdego motywu stołu.
        </p>
        <pre class="mt-6 overflow-x-auto rounded-lg bg-black/40 p-4 text-sm leading-relaxed text-gray-100"><code>&lt;!DOCTYPE html&gt;
&lt;html&gt;
&lt;head&gt;
&lt;meta charset="utf-8"&gt;
&lt;script type="application/json" id="vtt-manifest"&gt;
{ "name": "Licznik", "size": [3, 2], "exports": ["value"] }
&lt;/script&gt;
&lt;/head&gt;
&lt;body&gt;
  &lt;p&gt;Kliknięcia: &lt;b id="n"&gt;0&lt;/b&gt;&lt;/p&gt;
  &lt;button id="b" type="button"&gt;Klik&lt;/button&gt;
&lt;script&gt;
  VTT.ready(function () {
    var n = document.getElementById('n');
    function paint() { n.textContent = VTT.state.get('value', 0); }
    paint();
    VTT.state.onChange(paint);
    document.getElementById('b').onclick = function () {
      VTT.state.set('value', VTT.state.get('value', 0) + 1);
    };
  });
&lt;/script&gt;
&lt;/body&gt;
&lt;/html&gt;</code></pre>
    </article>

    <article id="manifest" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Manifest</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Manifest to opcjonalny blok JSON o identyfikatorze <code class="text-blue-200">vtt-manifest</code>, odczytywany w chwili dodawania widgetu. Właściwość <code class="text-blue-200">name</code> określa tytuł, który Mistrz Gry może później zmienić, a <code class="text-blue-200">size</code> — szerokość i wysokość w komórkach siatki. <code class="text-blue-200">singleton: true</code> ogranicza widget do jednego okna, na przykład panelu kości. Lista <code class="text-blue-200">exports</code> wskazuje dane dostępne dla innych okien; <code class="text-blue-200">["*"]</code> udostępnia wszystko. Opcja <code class="text-blue-200">rolls: true</code> daje dostęp do wspólnej historii rzutów.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Manifest jest zapamiętywany podczas dodawania okna. Po zmianie pliku usuń istniejący widget i dodaj go ponownie, aby stół odczytał nowe ustawienia.
        </p>
    </article>

    <article id="stan" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Współdzielony stan widgetu</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <code class="text-blue-200">VTT.state.get</code> odczytuje wartość, <code class="text-blue-200">VTT.state.set</code> ją zapisuje, a <code class="text-blue-200">VTT.state.onChange</code> reaguje na zmiany u Ciebie i pozostałych osób przy stole. Zapis nie powiedzie się, gdy gracz nie ma uprawnień do edycji widgetu; Mistrz Gry może zapisywać zawsze. Klucze kończące się na <code class="text-blue-200">Html</code> przechowują treść, którą serwer oczyszcza do bezpiecznych znaczników.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <code class="text-blue-200">VTT.me</code> informuje, czy z widgetu korzysta Mistrz Gry czy gracz, oraz podaje imię użytkownika. <code class="text-blue-200">VTT.widget</code> zawiera identyfikator, alias i tytuł bieżącego okna. Tekst wpisywany często zapisuj z opóźnieniem, ponieważ stan stołu jest odświeżany co około dwie sekundy.
        </p>
    </article>

    <article id="rzuty" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Rzuty kośćmi i pola danych</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <code class="text-blue-200">VTT.roll</code> wykonuje rzut na serwerze i dodaje wynik do wspólnej historii. Formuła działa tak samo jak na karcie postaci: <code class="text-blue-200">d20+@str</code> używa wartości z własnego okna. Zapis <code class="text-blue-200">@alias.klucz</code> albo <code class="text-blue-200">@{alias.klucz}</code> odczytuje dane udostępnione przez inne okno. Nawiasy są potrzebne, gdy alias zawiera myślnik.
        </p>
        <pre class="mt-6 overflow-x-auto rounded-lg bg-black/40 p-4 text-sm leading-relaxed text-gray-100"><code>VTT.roll('d20+@str', { label: 'Siła' });
VTT.roll('d20+@{karta-a.str}', { label: 'Atak' });</code></pre>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Alias ustawisz przyciskiem „@” w nagłówku widgetu. W ten sposób można tylko odczytywać dane z innego okna, nie można ich tam zapisywać. Możesz także przenosić elementy między oknami metodą przeciągnij i upuść; transfer jest wykonywany jako jedna transakcja, więc element nie zostanie zduplikowany ani utracony. Pełną składnię transferu opisuje przewodnik API.
        </p>
    </article>

    <article id="czytanie" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Odczytywanie danych z innego okna</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Jeżeli manifest karty udostępnia pole <code class="text-blue-200">str</code>, inny widget może odczytać je przez alias. Wartości niewymienione w <code class="text-blue-200">exports</code> pozostają prywatne dla danego okna.
        </p>
        <pre class="mt-6 overflow-x-auto rounded-lg bg-black/40 p-4 text-sm leading-relaxed text-gray-100"><code>VTT.read('karta-a', 'str').then(function (n) {
  document.getElementById('sila').textContent = n;
});

VTT.watch('karta-a', 'str', function (n) {
  document.getElementById('sila').textContent = n;
});</code></pre>
    </article>

    <article id="wgranie" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Dodawanie widgetu do stołu</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Zaloguj się hasłem Mistrza Gry, otwórz „Pliki”, utwórz katalog <code class="text-blue-200">widgets</code> i prześlij do niego, na przykład, <code class="text-blue-200">licznik.html</code>. Następnie wybierz „+ Widget” i wskaż pozycję z nazwą z manifestu. Udostępnij okno drużynie ikoną oka, a jeśli gracze mają zmieniać dane, odblokuj ikonę kłódki.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Panel przyjmuje PDF, HTML, JSON oraz obrazy JPG, PNG, GIF i WebP do 20 MB. Gracze nie przeglądają tych plików. Obraz w module wczytasz przez <code class="text-blue-200">VTT.assets.url('ścieżka')</code>, podając ścieżkę względną wobec katalogu plików stołu. Jeżeli stół korzysta ze wspólnej biblioteki, tym samym wywołaniem odczytasz <code class="text-blue-200">global/map</code>, <code class="text-blue-200">global/tokens</code> i <code class="text-blue-200">global/backgrounds</code>. Materiałów z biblioteki nie można zmieniać z poziomu stołu.
        </p>
        <div class="mt-6">
            <x-marketing.shot :shot="$images['plik']" />
        </div>
    </article>

    <article id="karta" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Karta postaci z gotowego HTML</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Widget „Karta postaci” korzysta z szablonów znanych z klasycznego stołu. Zachowuje pola <code class="text-blue-200">data-field</code>, przyciski <code class="text-blue-200">data-roll</code> i style. Skrypt szablonu nie jest uruchamiany, dlatego automatyczne obliczenia przez obiekt <code class="text-blue-200">vtt</code> działają wyłącznie w klasycznym notatniku. Na pulpicie wartości pól są danymi widgetu, które inne moduły mogą odczytać przez alias.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <a href="{{ route('sheets') }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Karty postaci i szablony</a>
            opisuje edytor Mistrza Gry i atrybuty <code class="text-blue-200">data-field</code>. Obok karty możesz umieścić własny licznik, tabelę lub obraz.
        </p>
        <div class="mt-6">
            <x-marketing.shot :shot="$images['mapa']" />
        </div>
    </article>

    <article id="bezpieczenstwo" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Bezpieczeństwo własnych modułów</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Widget działa w odizolowanej ramce, bez dostępu do ciasteczek i pozostałej części strony. Komunikuje się ze stołem wyłącznie przez API <code class="text-blue-200">VTT</code>. Dodawaj tylko moduły ze źródeł, którym ufasz — złośliwy kod może wprowadzić w błąd osoby oglądające dane w swoim oknie.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Pełny opis API, transferu między oknami i przykłady wbudowanych modułów znajdziesz w dokumentacji repozytorium.
            <a href="{{ $guide }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4" target="_blank" rel="noopener noreferrer">Przewodnik widgetów na GitHubie</a>.
        </p>
    </article>

    <section class="mt-20 rounded-xl border border-white/10 bg-vtt-panel/95 p-6 sm:p-10" aria-labelledby="po-widgetach">
        <h2 id="po-widgetach" class="text-3xl font-semibold text-white">Dodaj widget do swojej sesji</h2>
        <p class="mt-3 max-w-3xl text-lg text-gray-200">
            Tryb widgetów wybierasz podczas tworzenia stołu. Gotowy plik HTML dodasz już w trakcie sesji, po zalogowaniu hasłem Mistrza Gry.
        </p>
        <div class="mt-8 flex flex-wrap gap-3">
            <a href="{{ route('tutorial') }}#stol" class="inline-flex min-h-11 items-center rounded-md bg-blue-700 px-5 font-semibold text-white hover:bg-blue-600">
                Załóż stół
            </a>
            <a href="{{ route('sheets') }}" class="inline-flex min-h-11 items-center rounded-md px-5 font-semibold text-white underline decoration-white/40 underline-offset-4">
                Karty postaci
            </a>
        </div>
    </section>
</x-marketing-layout>
