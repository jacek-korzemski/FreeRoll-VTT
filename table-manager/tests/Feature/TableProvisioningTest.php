<?php

namespace Tests\Feature;

use App\Exceptions\VttSourceMissingException;
use App\Livewire\Admin\TableShow;
use App\Livewire\TablesDashboard;
use App\Models\User;
use App\Services\TableProvisioner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Validation\ValidationException;
use Livewire\Livewire;
use Tests\TestCase;

class TableProvisioningTest extends TestCase
{
    use RefreshDatabase;

    private string $tempRoot;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tempRoot = storage_path('framework/testing/vtt-'.uniqid('', true));
        $sourceRoot = $this->tempRoot.DIRECTORY_SEPARATOR.'source';
        $source = $sourceRoot.DIRECTORY_SEPARATOR.'mode_1';
        $tables = $this->tempRoot.DIRECTORY_SEPARATOR.'tables';

        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'assets');
        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'data');
        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'vendor');
        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'src'.DIRECTORY_SEPARATOR.'Ttrpg');
        File::put($source.DIRECTORY_SEPARATOR.'index.php', "<?php echo 'vtt';\n");
        File::put($source.DIRECTORY_SEPARATOR.'assets'.DIRECTORY_SEPARATOR.'index.js', "console.log('ok');\n");
        File::put($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'vendor'.DIRECTORY_SEPARATOR.'autoload.php', "<?php\n");
        File::put($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'src'.DIRECTORY_SEPARATOR.'Ttrpg'.DIRECTORY_SEPARATOR.'Actions.php', "<?php\n");
        File::put($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'state.json', '{"version":1}');
        File::put($source.DIRECTORY_SEPARATOR.'.env', "VTT_ENABLE_L5R=true\nVTT_PASSWORD=old\n");
        File::put($source.DIRECTORY_SEPARATOR.'themes.json', json_encode([
            'default' => 'crimson',
            'themes' => [
                'crimson' => ['name' => ['en' => 'Crimson', 'pl' => 'Karmazyn'], 'tokens' => []],
                'ember' => ['name' => ['en' => 'Ember', 'pl' => 'Żar'], 'tokens' => []],
            ],
        ], JSON_UNESCAPED_UNICODE));

        config([
            'vtt.source_path' => $sourceRoot,
            'vtt.tables_path' => $tables,
            'vtt.max_tables' => 3,
        ]);
    }

    protected function tearDown(): void
    {
        if (isset($this->tempRoot) && File::isDirectory($this->tempRoot)) {
            File::deleteDirectory($this->tempRoot);
        }

        parent::tearDown();
    }

    public function test_create_copies_source_writes_env_and_resets_state(): void
    {
        $user = User::factory()->create(['username' => 'janek']);
        $provisioner = app(TableProvisioner::class);

        $table = $provisioner->create($user, [
            'name' => 'Sesja 1',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
            'color_template' => 'ember',
        ]);

        $dir = $table->absolutePath();
        $this->assertFileExists($dir.DIRECTORY_SEPARATOR.'index.php');
        $this->assertFileExists($dir.DIRECTORY_SEPARATOR.'assets'.DIRECTORY_SEPARATOR.'index.js');
        $this->assertFileExists($dir.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'vendor'.DIRECTORY_SEPARATOR.'autoload.php');
        $this->assertFileDoesNotExist($dir.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'state.json');

        $env = File::get($dir.DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_PASSWORD=gracze', $env);
        $this->assertStringContainsString('VTT_GM_PASSWORD=mistrz', $env);
        $this->assertStringContainsString('VTT_BASE_PATH=/vtt/user/janek/'.$table->slug.'/', $env);
        $this->assertStringContainsString('VTT_LANGUAGE=pl', $env);
        $this->assertStringContainsString('VTT_COLOR_TEMPLATE=ember', $env);
        $this->assertStringContainsString('VTT_ENABLE_L5R=false', $env);
        $this->assertSame('mode_1', $table->engine);
        $this->assertFalse($table->l5rEnabled());
        $this->assertStringContainsString('VTT_TABLE_UPLOAD_QUOTA_MB=50', $env);
        $this->assertStringNotContainsString('VTT_GLOBAL_ASSETS', $env);
    }

    public function test_global_assets_env_is_written_only_when_enabled(): void
    {
        config(['vtt.global_assets_path' => 'C:/lib/global assets']);
        $user = User::factory()->create(['username' => 'global-user']);
        $provisioner = app(TableProvisioner::class);
        $payload = [
            'name' => 'Sesja',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
        ];

        $off = $provisioner->create($user, $payload);
        $offEnv = File::get($off->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertFalse($off->global_assets);
        $this->assertStringNotContainsString('VTT_GLOBAL_ASSETS', $offEnv);

        $on = $provisioner->create($user, $payload + ['global_assets' => true]);
        $this->assertTrue($on->global_assets);
        $onEnv = File::get($on->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_GLOBAL_ASSETS=1', $onEnv);
        $this->assertStringContainsString('VTT_GLOBAL_ASSETS_PATH="C:/lib/global assets"', $onEnv);

        $provisioner->updateSettings($on, [
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
            'color_template' => 'crimson',
            'global_assets' => false,
        ]);
        $on->refresh();
        $rewritten = File::get($on->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertFalse($on->global_assets);
        $this->assertStringNotContainsString('VTT_GLOBAL_ASSETS', $rewritten);
    }

    public function test_livewire_create_can_attach_global_assets(): void
    {
        $user = User::factory()->create(['username' => 'global-live']);

        Livewire::actingAs($user)
            ->test(TablesDashboard::class)
            ->assertSee('Załącz globalne assety')
            ->set('name', 'Kampania')
            ->set('player_password', 'players')
            ->set('gm_password', 'gmsecret')
            ->set('language', 'en')
            ->set('color_template', 'ember')
            ->set('global_assets', true)
            ->call('createTable')
            ->assertHasNoErrors();

        $table = $user->vttTables()->first();
        $this->assertNotNull($table);
        $this->assertTrue($table->global_assets);
        $env = File::get($table->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_GLOBAL_ASSETS=1', $env);
        $this->assertStringContainsString('VTT_GLOBAL_ASSETS_PATH=', $env);
    }

    public function test_user_cannot_create_more_than_three_tables(): void
    {
        $user = User::factory()->create(['username' => 'limit-user']);
        $provisioner = app(TableProvisioner::class);
        $payload = [
            'name' => 'Stół',
            'player_password' => 'p',
            'gm_password' => 'g',
            'language' => 'en',
        ];

        $provisioner->create($user, $payload);
        $provisioner->create($user, $payload);
        $provisioner->create($user, $payload);

        $this->expectException(ValidationException::class);
        $provisioner->create($user, $payload);
    }

    public function test_raised_max_tables_allows_a_fourth_table(): void
    {
        $user = User::factory()->create([
            'username' => 'raised-limit',
            'max_tables' => 4,
        ]);
        $provisioner = app(TableProvisioner::class);
        $payload = [
            'name' => 'Stół',
            'player_password' => 'p',
            'gm_password' => 'g',
            'language' => 'en',
        ];

        $provisioner->create($user, $payload);
        $provisioner->create($user, $payload);
        $provisioner->create($user, $payload);
        $fourth = $provisioner->create($user, $payload);

        $this->assertSame(4, $user->vttTables()->count());
        $this->assertNotNull($fourth->id);

        $this->expectException(ValidationException::class);
        $provisioner->create($user, $payload);
    }

    public function test_write_env_uses_table_upload_quota(): void
    {
        $user = User::factory()->create(['username' => 'quota-env']);
        $provisioner = app(TableProvisioner::class);
        $table = $provisioner->create($user, [
            'name' => 'Sesja',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
        ]);
        $table->upload_quota_mb = 200;
        $table->save();

        $provisioner->writeEnv($table);

        $env = File::get($table->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_TABLE_UPLOAD_QUOTA_MB=200', $env);
    }

    public function test_destroy_removes_files_and_record(): void
    {
        $user = User::factory()->create(['username' => 'deleter']);
        $provisioner = app(TableProvisioner::class);
        $table = $provisioner->create($user, [
            'name' => 'Do skasowania',
            'player_password' => 'p',
            'gm_password' => 'g',
            'language' => 'pl',
        ]);
        $dir = $table->absolutePath();
        $this->assertDirectoryExists($dir);

        $provisioner->destroy($table);

        $this->assertDirectoryDoesNotExist($dir);
        $this->assertDatabaseMissing('vtt_tables', ['id' => $table->id]);
    }

    public function test_missing_source_throws(): void
    {
        config(['vtt.source_path' => $this->tempRoot.DIRECTORY_SEPARATOR.'missing']);
        $user = User::factory()->create(['username' => 'nosource']);

        $this->expectException(VttSourceMissingException::class);
        app(TableProvisioner::class)->create($user, [
            'name' => 'X',
            'player_password' => 'p',
            'gm_password' => 'g',
            'language' => 'pl',
        ]);
    }

    public function test_source_without_vendor_is_not_ready(): void
    {
        File::delete($this->tempRoot.DIRECTORY_SEPARATOR.'source'.DIRECTORY_SEPARATOR.'mode_1'.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'vendor'.DIRECTORY_SEPARATOR.'autoload.php');

        $this->assertFalse(app(TableProvisioner::class)->sourceIsReady());
    }

    public function test_livewire_can_create_a_table(): void
    {
        $user = User::factory()->create(['username' => 'livewire-user']);

        Livewire::actingAs($user)
            ->test(TablesDashboard::class)
            ->set('name', 'Kampania')
            ->set('player_password', 'players')
            ->set('gm_password', 'gmsecret')
            ->set('language', 'en')
            ->set('color_template', 'ember')
            ->call('createTable')
            ->assertHasNoErrors();

        $this->assertDatabaseHas('vtt_tables', [
            'user_id' => $user->id,
            'name' => 'Kampania',
            'language' => 'en',
            'color_template' => 'ember',
        ]);
    }

    public function test_create_form_renders_native_inputs(): void
    {
        $user = User::factory()->create(['username' => 'inputs']);

        $html = Livewire::actingAs($user)
            ->test(TablesDashboard::class)
            ->html();

        $this->assertStringContainsString('wire:model="name"', $html);
        $this->assertStringContainsString('wire:model="engine"', $html);
        $this->assertStringContainsString('Klasyczny stół', $html);
        $this->assertStringContainsString('Stół z widgetami', $html);
        $this->assertStringContainsString('Tego wyboru nie można później zmienić.', $html);
        $this->assertStringContainsString('wire:model="color_template"', $html);
        $this->assertStringContainsString('openThemePreview', $html);
        $this->assertStringContainsString('<input', $html);
        $this->assertStringNotContainsString('<x-text-input', $html);
    }

    public function test_create_table_shows_polish_validation_errors(): void
    {
        $user = User::factory()->create(['username' => 'walidacja']);

        Livewire::actingAs($user)
            ->test(TablesDashboard::class)
            ->call('createTable')
            ->assertHasErrors(['name', 'player_password', 'gm_password'])
            ->assertSee('Podaj nazwę stołu.')
            ->assertSee('Podaj hasło gracza.')
            ->assertSee('Podaj hasło Mistrza Gry.');
    }

    public function test_update_settings_rewrites_color_template(): void
    {
        $user = User::factory()->create(['username' => 'theme-user']);
        $provisioner = app(TableProvisioner::class);
        $table = $provisioner->create($user, [
            'name' => 'Sesja',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
            'color_template' => 'crimson',
        ]);

        $provisioner->updateSettings($table, [
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'en',
            'color_template' => 'ember',
        ]);

        $env = File::get($table->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_LANGUAGE=en', $env);
        $this->assertStringContainsString('VTT_COLOR_TEMPLATE=ember', $env);
    }

    public function test_theme_preview_modal_can_select_template(): void
    {
        $user = User::factory()->create(['username' => 'preview']);

        Livewire::actingAs($user)
            ->test(TablesDashboard::class)
            ->assertSet('showThemePreview', false)
            ->call('openThemePreview', 'create')
            ->assertSet('showThemePreview', true)
            ->assertSee('Szablony kolorystyczne')
            ->call('pickColorTemplate', 'ember')
            ->assertSet('showThemePreview', false)
            ->assertSet('color_template', 'ember');
    }

    public function test_write_env_keeps_l5r_from_the_table_not_the_package(): void
    {
        $user = User::factory()->create(['username' => 'l5r-keep']);
        $provisioner = app(TableProvisioner::class);
        $table = $provisioner->create($user, [
            'name' => 'Sesja',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
        ]);
        $table->l5r_enabled = null;
        $table->save();
        File::put($table->absolutePath().DIRECTORY_SEPARATOR.'.env', "VTT_PASSWORD=gracze\nVTT_GM_PASSWORD=mistrz\nVTT_ENABLE_L5R=true\n");

        $provisioner->updateSettings($table->fresh(), [
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'en',
            'color_template' => 'crimson',
            'engine' => 'mode_2',
            'l5r_enabled' => false,
        ]);

        $fresh = $table->fresh();
        $this->assertSame('mode_1', $fresh->engine);
        $this->assertTrue($fresh->l5rEnabled());
        $env = File::get($fresh->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_ENABLE_L5R=true', $env);
        $this->assertStringContainsString('VTT_LANGUAGE=en', $env);
    }

    public function test_create_mode_2_copies_the_widget_package(): void
    {
        $this->seedMode2Package();
        $user = User::factory()->create(['username' => 'widget-user']);
        $table = app(TableProvisioner::class)->create($user, [
            'name' => 'Pulpit',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
            'engine' => 'mode_2',
        ]);

        $dir = $table->absolutePath();
        $this->assertSame('mode_2', $table->engine);
        $this->assertFalse($table->l5rEnabled());
        $this->assertSame("<?php echo 'mode2';\n", File::get($dir.DIRECTORY_SEPARATOR.'index.php'));
        $this->assertFileExists($dir.DIRECTORY_SEPARATOR.'api.php');
        $this->assertFileExists($dir.DIRECTORY_SEPARATOR.'app'.DIRECTORY_SEPARATOR.'index.js');
        $this->assertFileDoesNotExist($dir.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'state.json');
        $this->assertFileDoesNotExist($dir.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'presence.json');
        $this->assertStringContainsString('VTT_ENABLE_L5R=false', File::get($dir.DIRECTORY_SEPARATOR.'.env'));
    }

    public function test_admin_l5r_toggle_writes_env_and_settings_save_keeps_it(): void
    {
        $user = User::factory()->create(['username' => 'l5r-admin']);
        $provisioner = app(TableProvisioner::class);
        $table = $provisioner->create($user, [
            'name' => 'Sesja',
            'player_password' => 'gracze',
            'gm_password' => 'mistrz',
            'language' => 'pl',
        ]);

        session(['admin_authenticated' => true]);
        Livewire::test(TableShow::class, ['table' => $table->fresh()])
            ->set('l5rEnabled', true)
            ->call('saveL5r')
            ->assertHasNoErrors()
            ->assertSee('Zapisano ustawienie wsparcia L5R.');

        $fresh = $table->fresh();
        $this->assertTrue($fresh->l5rEnabled());
        $this->assertStringContainsString('VTT_ENABLE_L5R=true', File::get($fresh->absolutePath().DIRECTORY_SEPARATOR.'.env'));

        $provisioner->updateSettings($fresh, [
            'player_password' => 'gracze',
            'gm_password' => 'nowe',
            'language' => 'pl',
            'color_template' => 'crimson',
        ]);

        $env = File::get($table->absolutePath().DIRECTORY_SEPARATOR.'.env');
        $this->assertStringContainsString('VTT_ENABLE_L5R=true', $env);
        $this->assertStringContainsString('VTT_GM_PASSWORD=nowe', $env);
        $this->assertTrue($table->fresh()->l5rEnabled());
    }

    private function seedMode2Package(): void
    {
        $source = $this->tempRoot.DIRECTORY_SEPARATOR.'source'.DIRECTORY_SEPARATOR.'mode_2';
        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'app');
        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'widgets');
        File::ensureDirectoryExists($source.DIRECTORY_SEPARATOR.'data');
        File::put($source.DIRECTORY_SEPARATOR.'index.php', "<?php echo 'mode2';\n");
        File::put($source.DIRECTORY_SEPARATOR.'api.php', "<?php echo 'api';\n");
        File::put($source.DIRECTORY_SEPARATOR.'app'.DIRECTORY_SEPARATOR.'index.js', "widget-js\n");
        File::put($source.DIRECTORY_SEPARATOR.'widgets'.DIRECTORY_SEPARATOR.'dice.html', '<div>dice</div>');
        File::put($source.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'state.json', '{"version":1}');
        File::put($source.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'presence.json', '{}');
        File::put($source.DIRECTORY_SEPARATOR.'.env', "VTT_ENABLE_L5R=true\n");
    }
}
