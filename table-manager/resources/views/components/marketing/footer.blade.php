<footer class="border-t border-white/10 bg-vtt-panel/90">
    <div class="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-gray-200 sm:px-6">
        <p class="text-base font-semibold text-white">FreeRoll VTT</p>
        <p>Darmowy wirtualny stół do sesji RPG online. Wybierz klasyczną planszę ze scenami lub elastyczny pulpit widgetów — wszystko działa w przeglądarce.</p>
        <p>
            <a href="{{ route('tutorial') }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Jak grać</a>
            <span aria-hidden="true"> · </span>
            <a href="{{ route('widgets') }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Widgety</a>
            <span aria-hidden="true"> · </span>
            <a href="{{ route('sheets') }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Karty postaci</a>
            <span aria-hidden="true"> · </span>
            <a href="{{ route('changelog') }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4">Zmiany</a>
        </p>
        <p>
            <a href="{{ \App\Support\MarketingCopy::GITHUB }}" class="font-semibold text-white underline decoration-white/40 underline-offset-4" target="_blank" rel="noopener noreferrer">
                Kod źródłowy na GitHubie
            </a>
        </p>
        <p>To projekt hobbystyczny. Dla bezpieczeństwa użyj unikalnego hasła, którego nie wykorzystujesz w innych serwisach.</p>
    </div>
</footer>
