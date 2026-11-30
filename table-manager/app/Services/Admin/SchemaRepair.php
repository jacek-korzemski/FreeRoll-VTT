<?php

namespace App\Services\Admin;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class SchemaRepair
{
    /**
     * @return list<string>
     */
    public function ensure(): array
    {
        $notes = [];

        if (! Schema::hasTable('vtt_tables')) {
            return $notes;
        }

        if (! Schema::hasColumn('vtt_tables', 'color_template')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->string('color_template', 32)->default('crimson');
            });
            $notes[] = 'Dodano brakującą kolumnę vtt_tables.color_template.';
        }

        if (Schema::hasTable('users') && ! Schema::hasColumn('users', 'max_tables')) {
            Schema::table('users', function (Blueprint $table) {
                $table->unsignedInteger('max_tables')->nullable();
            });
            $notes[] = 'Dodano brakującą kolumnę users.max_tables.';
        }

        if (! Schema::hasColumn('vtt_tables', 'upload_quota_mb')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->unsignedInteger('upload_quota_mb')->nullable();
            });
            $notes[] = 'Dodano brakującą kolumnę vtt_tables.upload_quota_mb.';
        }

        if (! Schema::hasColumn('vtt_tables', 'engine')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->string('engine', 16)->default('mode_1');
            });
            $notes[] = 'Dodano brakującą kolumnę vtt_tables.engine.';
        }

        if (! Schema::hasColumn('vtt_tables', 'l5r_enabled')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->boolean('l5r_enabled')->nullable()->default(null);
            });
            $notes[] = 'Dodano brakującą kolumnę vtt_tables.l5r_enabled.';
        }

        return $notes;
    }

    /**
     * @return array<string, bool>
     */
    public function columnStatus(): array
    {
        return [
            'vtt_tables.color_template' => Schema::hasTable('vtt_tables')
                && Schema::hasColumn('vtt_tables', 'color_template'),
            'users.max_tables' => Schema::hasTable('users')
                && Schema::hasColumn('users', 'max_tables'),
            'vtt_tables.upload_quota_mb' => Schema::hasTable('vtt_tables')
                && Schema::hasColumn('vtt_tables', 'upload_quota_mb'),
            'vtt_tables.engine' => Schema::hasTable('vtt_tables')
                && Schema::hasColumn('vtt_tables', 'engine'),
            'vtt_tables.l5r_enabled' => Schema::hasTable('vtt_tables')
                && Schema::hasColumn('vtt_tables', 'l5r_enabled'),
        ];
    }
}
