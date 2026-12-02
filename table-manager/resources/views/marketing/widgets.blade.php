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

        <h1 class="mt-6 text-4xl font-semibold leading-tight text-white sm:text-5xl">Jak zbudować widget</h1>
        <p class="mt-5 max-w-3xl text-lg leading-relaxed text-gray-200">
            Na stole z widgetami każde okno to moduł: jeden plik HTML z własnym stylem i skryptem. Stół wstrzykuje obiekt <code class="text-blue-200">VTT</code>, synchronizuje dane i pozwala oknom czytać swoje pola. Aplikacji budować nie trzeba.
        </p>
    </div>

    <article id="pulpit" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Gdzie moduł staje na stole</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Pulpit to siatka. MG dodaje okno przyciskiem „+ Widget”, przeciąga je za nagłówek i zmienia rozmiar krawędzią. Oczko pokazuje je graczom, kłódka puszcza im zapis. Gotowe układy na górnym pasku przełączają całą drużynę.
            <a href="{{ route('tutorial') }}#pulpit" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Jak grać na pulpicie</a>
            prowadzi przez te gesty krok po kroku.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            W paczce są już moduły: Tekst, Obrazek, Rzuty kością, Karta postaci, Mapa, Assety, Inicjatywa, Zegary postępu, Talia kart, Tabele losowe, Przeglądarka pomocy, Karty bezpieczeństwa, Podgląd drużyny oraz Czat i dziennik. Własny plik dokładujesz obok nich.
        </p>
        <div class="mt-6">
            <x-marketing.shot :shot="$images['pulpit']" />
        </div>
    </article>

    <article id="plik" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Jeden plik HTML</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Plik jest w UTF-8. Styl w <code class="text-blue-200">&lt;style&gt;</code>, skrypt gdziekolwiek w dokumencie. Zewnętrznych skryptów i arkuszy ramka nie uruchamia. Praca zaczyna się w <code class="text-blue-200">VTT.ready</code>, gdy stół poda dane okna. Kolory bierz ze zmiennych motywu: <code class="text-blue-200">--bg</code>, <code class="text-blue-200">--panel</code>, <code class="text-blue-200">--text</code>, <code class="text-blue-200">--accent</code>. Wtedy moduł pasuje do każdego szablonu kolorystycznego stołu.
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
            Opcjonalny blok JSON o id <code class="text-blue-200">vtt-manifest</code>. Serwer czyta go, gdy MG dodaje widget. <code class="text-blue-200">name</code> to tytuł, który MG może potem zmienić. <code class="text-blue-200">size</code> to szerokość i wysokość w komórkach siatki. <code class="text-blue-200">singleton: true</code> pozwala na jedno takie okno, na przykład kości. <code class="text-blue-200">exports</code> to klucze, które inne okna mogą czytać. <code class="text-blue-200">["*"]</code> eksportuje wszystko, brak listy zostawia dane u siebie. <code class="text-blue-200">rolls: true</code> dostarcza wspólną historię rzutów.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Manifest zapisuje się w chwili dodania okna. Po zmianie pliku usuń widget i dodaj go jeszcze raz, żeby stół wczytał nowy blok.
        </p>
    </article>

    <article id="stan" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Stan, który widzą wszyscy</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <code class="text-blue-200">VTT.state.get</code> czyta klucz, <code class="text-blue-200">VTT.state.set</code> go zapisuje, <code class="text-blue-200">VTT.state.onChange</code> reaguje na zmiany u Ciebie i u reszty stołu. Zapis zwraca fałsz i nic nie robi, gdy kłódka jest zamknięta dla gracza. MG zapisuje zawsze. Klucze kończące się na <code class="text-blue-200">Html</code> trzymają tekst, który serwer czyści do bezpiecznych znaczników.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <code class="text-blue-200">VTT.me</code> mówi, czy to MG czy gracz, i podaje imię. <code class="text-blue-200">VTT.widget</code> ma id, alias i tytuł tego okna. Tekst wpisywany często zapisuj z opóźnieniem, bo stół odświeża stan co około dwie sekundy.
        </p>
    </article>

    <article id="rzuty" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Rzut i pola</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <code class="text-blue-200">VTT.roll</code> rzuca na serwerze i dopisuje wynik do wspólnej historii. Formuła wygląda tak samo jak na karcie postaci: <code class="text-blue-200">d20+@str</code> bierze liczbę z własnych danych okna. <code class="text-blue-200">@alias.klucz</code> albo <code class="text-blue-200">@{alias.klucz}</code> czyta pole wyeksportowane przez inne okno. Nawiasy są potrzebne, gdy alias ma myślnik.
        </p>
        <pre class="mt-6 overflow-x-auto rounded-lg bg-black/40 p-4 text-sm leading-relaxed text-gray-100"><code>VTT.roll('d20+@str', { label: 'Siła' });
VTT.roll('d20+@{karta-a.str}', { label: 'Atak' });</code></pre>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Alias ustawiasz przyciskiem @ w nagłówku. To odczyt: tą drogą nie zapiszesz nic w cudzym oknie. Drugi sposób to przeciągnięcie przedmiotu z okna do okna. Obie zmiany idą jedną transakcją, więc przedmiot nie dubluje się i nie znika w połowie drogi. Składnia transferu jest w pełnym przewodniku.
        </p>
    </article>

    <article id="czytanie" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Czytanie innego okna</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Gdy manifest karty eksportuje <code class="text-blue-200">str</code>, licznik obok może wziąć tę liczbę po aliasie. Klucz spoza <code class="text-blue-200">exports</code> zostaje prywatny.
        </p>
        <pre class="mt-6 overflow-x-auto rounded-lg bg-black/40 p-4 text-sm leading-relaxed text-gray-100"><code>VTT.read('karta-a', 'str').then(function (n) {
  document.getElementById('sila').textContent = n;
});

VTT.watch('karta-a', 'str', function (n) {
  document.getElementById('sila').textContent = n;
});</code></pre>
    </article>

    <article id="wgranie" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Wgranie na stół</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Jako MG otwórz „Pliki”, załóż folder <code class="text-blue-200">widgets</code> i wgraj tam <code class="text-blue-200">licznik.html</code>. Potem „+ Widget” i nazwa z manifestu. Otwórz oczko, żeby drużyna widziała okno, i kłódkę, jeśli ma klikać.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Panel przyjmuje PDF, HTML, JSON i obrazy JPG, PNG, GIF oraz WebP, do 20 MB. Gracze plików nie przeglądają. Obraz w module ładujesz przez <code class="text-blue-200">VTT.assets.url('ścieżka')</code>, względnie wobec katalogu plików stołu. Gdy stół ma globalne assety, to samo wywołanie czyta wspólną bibliotekę: <code class="text-blue-200">global/map</code>, <code class="text-blue-200">global/tokens</code> i <code class="text-blue-200">global/backgrounds</code>. Tych plików z poziomu stołu się nie zmienia.
        </p>
        <div class="mt-6">
            <x-marketing.shot :shot="$images['plik']" />
        </div>
    </article>

    <article id="karta" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Karta postaci z gotowego HTML</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Widget „Karta postaci” wczytuje szablony znane z klasycznego stołu. Zostają pola <code class="text-blue-200">data-field</code>, przyciski <code class="text-blue-200">data-roll</code> i style. Skrypt szablonu jest wycinany, więc liczenie modyfikatorów przez obiekt <code class="text-blue-200">vtt</code> zostaje przy klasycznym notatniku. Na pulpicie wartości pól są danymi okna i inne moduły czytają je po aliasie.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            <a href="{{ route('sheets') }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Karty postaci i szablony</a>
            opisują edytor MG i atrybuty <code class="text-blue-200">data-field</code>. Tu dokładujesz obok karty własny licznik, tabelę albo obraz.
        </p>
        <div class="mt-6">
            <x-marketing.shot :shot="$images['mapa']" />
        </div>
    </article>

    <article id="bezpieczenstwo" class="mt-16 scroll-mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
        <h2 class="text-3xl font-semibold text-white">Co moduł może, a czego nie</h2>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Okno działa w ramce bez dostępu do ciasteczek i do reszty strony. Nie woła serwera samo: wszystko idzie przez <code class="text-blue-200">VTT</code>. Wgrywaj moduły od osób, którym ufasz. Złośliwy plik może oszukać tylko w swoim oknie, ale i to wystarczy, żeby pokazać graczom fałszywy rzut.
        </p>
        <p class="mt-4 max-w-3xl text-lg leading-relaxed text-gray-200">
            Pełne API, transfer między oknami i przykłady wbudowanych modułów są w instrukcji w repozytorium.
            <a href="{{ $guide }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4" target="_blank" rel="noopener noreferrer">Przewodnik widgetów na GitHubie</a>.
        </p>
    </article>

    <section class="mt-20 rounded-xl border border-white/10 bg-vtt-panel/95 p-6 sm:p-10" aria-labelledby="po-widgetach">
        <h2 id="po-widgetach" class="text-3xl font-semibold text-white">Połóż moduł na pulpicie</h2>
        <p class="mt-3 max-w-3xl text-lg text-gray-200">
            Stół z widgetami wybierasz przy tworzeniu pokoju. Plik HTML wgrywasz już przy sesji, hasłem MG.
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
