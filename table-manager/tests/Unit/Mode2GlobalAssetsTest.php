<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

class Mode2GlobalAssetsTest extends TestCase
{
    private string $tempRoot;

    public static function setUpBeforeClass(): void
    {
        if (! defined('VTT2_NO_DISPATCH')) {
            define('VTT2_NO_DISPATCH', true);
        }
        require_once dirname(__DIR__, 2).'/../tables/mode_2/api.php';
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->tempRoot = sys_get_temp_dir().DIRECTORY_SEPARATOR.'vtt2-global-'.uniqid('', true);
        mkdir($this->tempRoot.'/map', 0777, true);
        mkdir($this->tempRoot.'/tokens/beasts', 0777, true);
        mkdir($this->tempRoot.'/backgrounds', 0777, true);
        file_put_contents($this->tempRoot.'/secret.png', 'nope');
        file_put_contents($this->tempRoot.'/tokens/hero.png', 'ok');
        file_put_contents($this->tempRoot.'/tokens/beasts/wolf.png', 'wolf');
        file_put_contents($this->tempRoot.'/tokens/notes.txt', 'skip');
    }

    protected function tearDown(): void
    {
        if (is_dir($this->tempRoot)) {
            $this->removeDir($this->tempRoot);
        }
        parent::tearDown();
    }

    public function test_parent_segments_are_rejected_and_a_library_file_resolves(): void
    {
        $env = [
            'VTT_GLOBAL_ASSETS' => '1',
            'VTT_GLOBAL_ASSETS_PATH' => $this->tempRoot,
        ];

        $this->assertNull(vtt2ResolveGlobalFile('global/map/../../secret.png', $env));
        $this->assertNull(vtt2ResolveGlobalFile('../secret.png', $env));
        $this->assertNull(vtt2ResolveGlobalFile('global/tokens/../secret.png', $env));

        $resolved = vtt2ResolveGlobalFile('global/tokens/hero.png', $env);
        $this->assertNotNull($resolved);
        $this->assertSame('ok', file_get_contents($resolved));

        $nested = vtt2ResolveGlobalFile('global/tokens/beasts/wolf.png', $env);
        $this->assertNotNull($nested);
        $this->assertSame('wolf', file_get_contents($nested));
    }

    public function test_disabled_flag_and_missing_path_return_nothing(): void
    {
        $off = [
            'VTT_GLOBAL_ASSETS' => '0',
            'VTT_GLOBAL_ASSETS_PATH' => $this->tempRoot,
        ];
        $this->assertNull(vtt2GlobalRoot($off));
        $this->assertNull(vtt2ResolveGlobalFile('global/tokens/hero.png', $off));
        $this->assertSame([], vtt2ListGlobalEntries($off));

        $missing = [
            'VTT_GLOBAL_ASSETS' => 'true',
            'VTT_GLOBAL_ASSETS_PATH' => $this->tempRoot.'/missing-library',
        ];
        $this->assertNull(vtt2GlobalRoot($missing));
        $this->assertNull(vtt2ResolveGlobalFile('global/tokens/hero.png', $missing));
    }

    public function test_list_includes_images_and_skips_other_files(): void
    {
        $env = [
            'VTT_GLOBAL_ASSETS' => 'yes',
            'VTT_GLOBAL_ASSETS_PATH' => $this->tempRoot,
        ];
        $paths = array_column(vtt2ListGlobalEntries($env), 'path');

        $this->assertContains('global', $paths);
        $this->assertContains('global/tokens', $paths);
        $this->assertContains('global/tokens/hero.png', $paths);
        $this->assertContains('global/tokens/beasts/wolf.png', $paths);
        $this->assertNotContains('global/tokens/notes.txt', $paths);
        $this->assertNotContains('global/secret.png', $paths);
    }

    private function removeDir(string $dir): void
    {
        $items = scandir($dir);
        if ($items === false) {
            return;
        }
        foreach ($items as $item) {
            if ($item === '.' || $item === '..') {
                continue;
            }
            $path = $dir.DIRECTORY_SEPARATOR.$item;
            if (is_dir($path)) {
                $this->removeDir($path);
            } else {
                unlink($path);
            }
        }
        rmdir($dir);
    }
}
