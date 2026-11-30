<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('vtt_tables', 'engine')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->string('engine', 16)->default('mode_1');
            });
        }

        if (! Schema::hasColumn('vtt_tables', 'l5r_enabled')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->boolean('l5r_enabled')->nullable()->default(null);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('vtt_tables', 'l5r_enabled')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->dropColumn('l5r_enabled');
            });
        }

        if (Schema::hasColumn('vtt_tables', 'engine')) {
            Schema::table('vtt_tables', function (Blueprint $table) {
                $table->dropColumn('engine');
            });
        }
    }
};
