<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SeoLandingTest extends TestCase
{
    use RefreshDatabase;

    public function test_seo_off_keeps_login_on_the_home_page(): void
    {
        config(['vtt.seo' => false]);

        $this->get('/')
            ->assertOk()
            ->assertSee('Zaloguj się')
            ->assertSee('Załóż konto')
            ->assertDontSee('Jak grać', false)
            ->assertDontSee('Darmowy stół VTT do sesji RPG online', false)
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');

        $this->get('/jak-grac')->assertNotFound();
        $this->get('/widgety')->assertNotFound();
        $this->get('/karty-postaci')->assertNotFound();
        $this->get('/changelog')->assertNotFound();
        $this->get('/sitemap.xml')->assertNotFound();

        $this->get('/robots.txt')
            ->assertOk()
            ->assertHeader('Content-Type', 'text/plain; charset=UTF-8')
            ->assertSee("Disallow: /\n", false)
            ->assertDontSee('Sitemap:', false);

        $this->get('/dashboard')->assertRedirect('/');

        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertDontSee('Jak grać', false)
            ->assertDontSee('Kod źródłowy na GitHubie', false)
            ->assertSee('href="'.e(route('dashboard')).'" wire:navigate', false);
    }

    public function test_seo_on_serves_the_marketing_site(): void
    {
        config(['vtt.seo' => true]);

        $home = $this->get('/');

        $home->assertOk()
            ->assertSee('<h1', false)
            ->assertSee('Darmowy stół VTT do sesji RPG online', false)
            ->assertDontSee('Legend of the Five Rings', false)
            ->assertDontSee('L5R', false)
            ->assertSee('<link rel="canonical" href="'.e(route('home')).'"', false)
            ->assertSee('application/ld+json', false)
            ->assertSee('SoftwareApplication', false)
            ->assertSee('FAQPage', false)
            ->assertSee('<meta name="twitter:image:alt"', false)
            ->assertSee('https://github.com/jacek-korzemski/FreeRoll-VTT', false)
            ->assertSee('target="_blank"', false)
            ->assertSee('Jak grać', false)
            ->assertSee('Widgety', false)
            ->assertSee('Globalne assety', false)
            ->assertSee('Przygoda', false)
            ->assertDontSee('Zapamiętaj mnie', false)
            ->assertHeaderMissing('X-Robots-Tag');

        $this->assertSame(1, substr_count($home->getContent(), '<h1'));

        $tutorial = $this->get('/jak-grac');

        $tutorial->assertOk()
            ->assertSee('<h1', false)
            ->assertSee('Jak rozpocząć sesję na stole VTT', false)
            ->assertSee('Przygoda', false)
            ->assertSee('przygoda.webp', false)
            ->assertSee('Scena narracyjna', false)
            ->assertSee('walka.webp', false)
            ->assertDontSee('Legend of the Five Rings', false)
            ->assertDontSee('L5R', false)
            ->assertSee('HowTo', false)
            ->assertSee('<link rel="canonical" href="'.e(route('tutorial')).'"', false)
            ->assertHeaderMissing('X-Robots-Tag');

        $this->assertSame(1, substr_count($tutorial->getContent(), '<h1'));

        $widgets = $this->get('/widgety');

        $widgets->assertOk()
            ->assertSee('<h1', false)
            ->assertSee('Jak stworzyć własny widget', false)
            ->assertSee('vtt-manifest', false)
            ->assertSee('VTT.state', false)
            ->assertSee('global/map', false)
            ->assertSee('widgety-pulpit.webp', false)
            ->assertSee('docs/mode_2-widgets-pl.md', false)
            ->assertSee('target="_blank"', false)
            ->assertDontSee('Legend of the Five Rings', false)
            ->assertDontSee('L5R', false)
            ->assertSee('TechArticle', false)
            ->assertSee('<link rel="canonical" href="'.e(route('widgets')).'"', false)
            ->assertHeaderMissing('X-Robots-Tag');

        $this->assertSame(1, substr_count($widgets->getContent(), '<h1'));

        $sheets = $this->get('/karty-postaci');

        $sheets->assertOk()
            ->assertSee('<h1', false)
            ->assertSee('Karty postaci i szablony', false)
            ->assertDontSee('Legend of the Five Rings', false)
            ->assertDontSee('L5R', false)
            ->assertSee('Stwórz w edytorze', false)
            ->assertSee('data-field', false)
            ->assertSee('data-roll-check', false)
            ->assertSee('docs/TWORZENIE-SZABLONÓW.md', false)
            ->assertSee('target="_blank"', false)
            ->assertSee('<link rel="canonical" href="'.e(route('sheets')).'"', false)
            ->assertHeaderMissing('X-Robots-Tag');

        $this->assertSame(1, substr_count($sheets->getContent(), '<h1'));

        $this->get('/login')
            ->assertOk()
            ->assertSee('Zapamiętaj mnie')
            ->assertSee('Jak grać', false)
            ->assertSee('Kod źródłowy na GitHubie', false)
            ->assertSee('target="_blank"', false)
            ->assertSee('<meta name="robots" content="noindex, nofollow">', false)
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');

        $this->get('/dashboard')->assertRedirect('/login');

        $this->get('/robots.txt')
            ->assertOk()
            ->assertSee('Allow: /', false)
            ->assertSee('Disallow: /dashboard', false)
            ->assertSee('Sitemap: '.route('sitemap'), false);

        $this->get('/sitemap.xml')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/xml; charset=UTF-8')
            ->assertSee(route('home'), false)
            ->assertSee(route('tutorial'), false)
            ->assertSee(route('widgets'), false)
            ->assertSee(route('sheets'), false)
            ->assertSee(route('changelog'), false);

        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/')
            ->assertOk()
            ->assertSee('Twoje stoły');

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertSee('Jak grać', false)
            ->assertSee('Kod źródłowy na GitHubie', false)
            ->assertSee('href="'.e(route('home')).'" class="inline-flex items-center"', false);
    }
}
