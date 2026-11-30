<?php

// @appgraff action.tm-manage-table, state.tm-db

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['user_id', 'name', 'slug', 'player_password', 'gm_password', 'language', 'color_template', 'upload_quota_mb', 'global_assets', 'engine', 'l5r_enabled'])]
class VttTable extends Model
{
    public const ENGINE_MODE_1 = 'mode_1';

    public const ENGINE_MODE_2 = 'mode_2';

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'player_password' => 'encrypted',
            'gm_password' => 'encrypted',
            'upload_quota_mb' => 'integer',
            'global_assets' => 'boolean',
        ];
    }

    public static function normalizeEngine(?string $engine): string
    {
        return $engine === self::ENGINE_MODE_2 ? self::ENGINE_MODE_2 : self::ENGINE_MODE_1;
    }

    public function engineName(): string
    {
        $raw = $this->attributes['engine'] ?? null;

        return self::normalizeEngine(is_string($raw) ? $raw : null);
    }

    public function isWidgetTable(): bool
    {
        return $this->engineName() === self::ENGINE_MODE_2;
    }

    public function engineLabel(): string
    {
        return $this->isWidgetTable() ? 'Widgety' : 'Klasyczny';
    }

    public function l5rIsSet(): bool
    {
        return array_key_exists('l5r_enabled', $this->attributes) && $this->attributes['l5r_enabled'] !== null;
    }

    public function l5rEnabled(): bool
    {
        if (! $this->l5rIsSet()) {
            return false;
        }

        $raw = $this->attributes['l5r_enabled'];
        if (is_bool($raw)) {
            return $raw;
        }

        return filter_var($raw, FILTER_VALIDATE_BOOLEAN);
    }

    public function uploadQuotaMb(): int
    {
        if ($this->upload_quota_mb !== null) {
            return max(0, (int) $this->upload_quota_mb);
        }

        return max(0, (int) config('vtt.max_table_upload_mb', 50));
    }

    public function publicPath(): string
    {
        return '/vtt/user/'.$this->user->username.'/'.$this->slug.'/';
    }

    public function publicUrl(): string
    {
        return url($this->publicPath());
    }

    public function absolutePath(): string
    {
        return rtrim((string) config('vtt.tables_path'), '/\\')
            .DIRECTORY_SEPARATOR.$this->user->username
            .DIRECTORY_SEPARATOR.$this->slug;
    }
}
