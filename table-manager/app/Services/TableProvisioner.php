<?php

// @appgraff action.tm-create-table, state.user-tables

namespace App\Services;

use App\Exceptions\VttSourceMissingException;
use App\Models\User;
use App\Models\VttTable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TableProvisioner
{
    public function sourceRoot(): string
    {
        return rtrim((string) config('vtt.source_path'), '/\\');
    }

    public function sourcePath(?string $engine = null): string
    {
        return $this->sourceRoot().DIRECTORY_SEPARATOR.VttTable::normalizeEngine($engine);
    }

    public function sourceIsReady(?string $engine = null): bool
    {
        $engine = VttTable::normalizeEngine($engine);
        $source = $this->sourcePath($engine);

        if ($engine === VttTable::ENGINE_MODE_2) {
            return File::isFile($source.DIRECTORY_SEPARATOR.'index.php')
                && File::isFile($source.DIRECTORY_SEPARATOR.'api.php')
                && File::isFile($source.DIRECTORY_SEPARATOR.'app'.DIRECTORY_SEPARATOR.'index.js')
                && File::isFile($source.DIRECTORY_SEPARATOR.'widgets'.DIRECTORY_SEPARATOR.'dice.html');
        }

        return File::isFile($source.DIRECTORY_SEPARATOR.'index.php')
            && File::isFile($source.DIRECTORY_SEPARATOR.'assets'.DIRECTORY_SEPARATOR.'index.js')
            && File::isFile($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'vendor'.DIRECTORY_SEPARATOR.'autoload.php')
            && File::isFile($source.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'src'.DIRECTORY_SEPARATOR.'Ttrpg'.DIRECTORY_SEPARATOR.'Actions.php');
    }

    public function assertSourceReady(?string $engine = null): void
    {
        $engine = VttTable::normalizeEngine($engine);
        if (! $this->sourceIsReady($engine)) {
            throw VttSourceMissingException::make($this->sourcePath($engine), $engine);
        }
    }

    /**
     * @param  array{name: string, player_password: string, gm_password: string, language: string, color_template?: string, global_assets?: bool, engine?: string}  $data
     */
    public function create(User $user, array $data): VttTable
    {
        if (array_key_exists('engine', $data) && ! in_array($data['engine'], [VttTable::ENGINE_MODE_1, VttTable::ENGINE_MODE_2], true)) {
            throw ValidationException::withMessages([
                'engine' => 'Wybierz tryb stołu.',
            ]);
        }

        $engine = VttTable::normalizeEngine($data['engine'] ?? null);
        $this->assertSourceReady($engine);

        return DB::transaction(function () use ($user, $data, $engine) {
            $locked = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();

            $maxTables = $locked->maxTables();
            if ($locked->vttTables()->count() >= $maxTables) {
                throw ValidationException::withMessages([
                    'name' => 'Możesz mieć maksymalnie '.$maxTables.' stoły.',
                ]);
            }

            $table = $locked->vttTables()->create([
                'name' => $data['name'],
                'slug' => $this->uniqueSlug(),
                'player_password' => $data['player_password'],
                'gm_password' => $data['gm_password'],
                'language' => $data['language'],
                'color_template' => $data['color_template'] ?? app(ThemeCatalog::class)->defaultId(),
                'global_assets' => ! empty($data['global_assets']),
                'engine' => $engine,
                'l5r_enabled' => false,
            ]);

            $table->setRelation('user', $locked);

            try {
                $this->provisionFiles($table);
            } catch (\Throwable $e) {
                $this->removeFiles($table);
                throw $e;
            }

            return $table;
        });
    }

    public function updateSettings(VttTable $table, array $data): VttTable
    {
        unset($data['engine'], $data['l5r_enabled'], $data['slug'], $data['user_id'], $data['id']);
        $table->fill($data);
        $table->save();
        $table->loadMissing('user');
        $this->writeEnv($table);

        return $table;
    }

    public function setL5rEnabled(VttTable $table, bool $enabled): VttTable
    {
        $table->l5r_enabled = $enabled;
        $table->save();
        $table->loadMissing('user');
        $this->writeEnv($table);

        return $table;
    }

    public function destroy(VttTable $table): void
    {
        $table->loadMissing('user');
        $this->removeFiles($table);
        $table->delete();
    }

    public function removeFiles(VttTable $table): void
    {
        $dir = $table->absolutePath();
        if (File::isDirectory($dir)) {
            File::deleteDirectory($dir);
        }

        $parent = dirname($dir);
        if (File::isDirectory($parent) && $this->isEmptyDirectory($parent)) {
            File::deleteDirectory($parent);
        }
    }

    public function provisionFiles(VttTable $table): void
    {
        if (function_exists('set_time_limit')) {
            set_time_limit(120);
        }

        $engine = $table->engineName();
        $this->assertSourceReady($engine);

        $dest = $table->absolutePath();
        File::ensureDirectoryExists(dirname($dest));

        if (File::isDirectory($dest)) {
            File::deleteDirectory($dest);
        }

        File::copyDirectory($this->sourcePath($engine), $dest);
        $this->clearCopiedState($dest, $engine);
        $this->writeEnv($table);
    }

    public function writeEnv(VttTable $table): void
    {
        $dest = $table->absolutePath();
        File::ensureDirectoryExists($dest);

        $lines = [
            'VTT_PASSWORD='.$table->player_password,
            'VTT_GM_PASSWORD='.$table->gm_password,
            'VTT_BASE_PATH='.$table->publicPath(),
            'VTT_LANGUAGE='.$table->language,
            'VTT_COLOR_TEMPLATE='.($table->color_template ?: 'crimson'),
            'VTT_ENABLE_L5R='.($this->resolveL5rEnabled($table) ? 'true' : 'false'),
            'VTT_TABLE_UPLOAD_QUOTA_MB='.$table->uploadQuotaMb(),
            'ALLOWED_ORIGINS='.config('vtt.allowed_origins'),
        ];
        if ($table->global_assets) {
            $lines[] = 'VTT_GLOBAL_ASSETS=1';
            $path = rtrim((string) config('vtt.global_assets_path'), "/\\");
            $lines[] = $this->envAssign('VTT_GLOBAL_ASSETS_PATH', $path);
        }
        $content = implode("\n", $lines)."\n";

        File::put($dest.DIRECTORY_SEPARATOR.'.env', $content);
    }

    /**
     * Null in the database means the table still has whatever its .env says.
     * The first read stores that value so a later settings save cannot flip it.
     */
    public function resolveL5rEnabled(VttTable $table): bool
    {
        if ($table->l5rIsSet()) {
            return $table->l5rEnabled();
        }

        $enabled = $this->readTableL5rFlag($table);
        if ($table->exists) {
            $table->l5r_enabled = $enabled;
            $table->save();
        }

        return $enabled;
    }

    private function clearCopiedState(string $dest, string $engine): void
    {
        if ($engine === VttTable::ENGINE_MODE_2) {
            $dataDir = $dest.DIRECTORY_SEPARATOR.'data';
            File::ensureDirectoryExists($dataDir);
            foreach (['state.json', 'presence.json'] as $file) {
                $path = $dataDir.DIRECTORY_SEPARATOR.$file;
                if (File::exists($path)) {
                    File::delete($path);
                }
            }

            return;
        }

        $dataDir = $dest.DIRECTORY_SEPARATOR.'backend'.DIRECTORY_SEPARATOR.'data';
        File::ensureDirectoryExists($dataDir);
        foreach (['state.json', 'rolls.json'] as $file) {
            $path = $dataDir.DIRECTORY_SEPARATOR.$file;
            if (File::exists($path)) {
                File::delete($path);
            }
        }
    }

    private function readTableL5rFlag(VttTable $table): bool
    {
        $envPath = $table->absolutePath().DIRECTORY_SEPARATOR.'.env';
        if (! File::isFile($envPath)) {
            return false;
        }

        foreach (File::lines($envPath) as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }
            [$key, $value] = array_pad(explode('=', $line, 2), 2, '');
            if (trim($key) !== 'VTT_ENABLE_L5R') {
                continue;
            }
            $raw = strtolower(trim($value, " \t\"'"));

            return $raw === 'true' || $raw === '1';
        }

        return false;
    }

    private function envAssign(string $key, string $value): string
    {
        if ($value === '' || preg_match('/[\s#"]/', $value) === 1) {
            return $key.'="'.str_replace('"', '', $value).'"';
        }

        return $key.'='.$value;
    }

    private function uniqueSlug(): string
    {
        $length = (int) config('vtt.slug_length', 10);

        do {
            $slug = Str::lower(Str::random($length));
        } while (VttTable::query()->where('slug', $slug)->exists());

        return $slug;
    }

    private function isEmptyDirectory(string $path): bool
    {
        $items = array_diff(scandir($path) ?: [], ['.', '..']);

        return $items === [];
    }
}
