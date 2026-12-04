<?php

namespace Tests\Feature;

use App\Support\Changelog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChangelogPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_package_version_comes_from_the_repo_file(): void
    {
        $root = dirname(base_path()).DIRECTORY_SEPARATOR.'VERSION';

        $this->assertFileExists($root);

        $expected = (int) trim((string) file_get_contents($root));

        $this->assertGreaterThan(0, $expected);
        $this->assertSame($expected, Changelog::version());
    }

    public function test_entries_keep_the_seeded_version_notes(): void
    {
        $entries = Changelog::entries();
        $versions = array_column($entries, 'version');
        $sorted = $versions;
        rsort($sorted);

        $this->assertSame($sorted, $versions);

        $nineteen = null;
        foreach ($entries as $entry) {
            if ($entry['version'] === 19) {
                $nineteen = $entry;
            }
        }

        $this->assertNotNull($nineteen);
        $blob = implode("\n", $nineteen['items']);
        $this->assertStringContainsString('PDF - legacy device', $blob);
        $this->assertStringContainsString('Nowy gracz', $blob);
        $this->assertStringNotContainsString('L5R', $blob);
    }

    public function test_changelog_is_hidden_when_seo_is_off(): void
    {
        config(['vtt.seo' => false]);

        $this->get('/changelog')->assertNotFound();
    }

    public function test_changelog_page_shows_the_package_version(): void
    {
        config(['vtt.seo' => true]);

        $version = Changelog::version();

        $page = $this->get('/changelog');

        $page->assertOk()
            ->assertSee('<h1', false)
            ->assertSee('Nowości i zmiany w FreeRoll', false)
            ->assertSee('Aktualna wersja aplikacji to', false)
            ->assertSee('>'.$version.'<', false)
            ->assertSee('Wersja 19', false)
            ->assertSee('PDF - legacy device', false)
            ->assertSee('Nowy gracz', false)
            ->assertSee('href="'.e(route('changelog')).'"', false)
            ->assertSee('<link rel="canonical" href="'.e(route('changelog')).'"', false)
            ->assertSee('"softwareVersion":"'.$version.'"', false)
            ->assertDontSee('nie jest jeszcze dopisany', false)
            ->assertHeaderMissing('X-Robots-Tag');

        $this->assertSame(1, substr_count($page->getContent(), '<h1'));

        $this->get('/')
            ->assertOk()
            ->assertSee('Zmiany', false);

        $this->get('/sitemap.xml')
            ->assertOk()
            ->assertSee(route('changelog'), false);
    }
}
