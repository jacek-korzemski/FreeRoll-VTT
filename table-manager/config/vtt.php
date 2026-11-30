<?php

// @appgraff state.tm-config, state.global-assets

return [
    'max_tables' => (int) env('VTT_MAX_TABLES', 3),

    'max_table_upload_mb' => (int) env('VTT_TABLE_UPLOAD_QUOTA_MB', 50),

    'max_user_upload_mb' => env('VTT_USER_UPLOAD_QUOTA_MB'),

    // Parent of the mode_1/ and mode_2/ packages. A table copies source_path/{engine}.
    'source_path' => env('VTT_SOURCE_PATH', base_path('current-source')),

    'tables_path' => env('VTT_TABLES_PATH', public_path('vtt/user')),

    'global_assets_path' => env('VTT_GLOBAL_ASSETS_PATH', public_path('vtt/global')),

    'slug_length' => 10,

    'allowed_origins' => env('VTT_ALLOWED_ORIGINS', '*'),

    // Public marketing site. false keeps "/" as the login screen.
    'seo' => filter_var(env('SEO', false), FILTER_VALIDATE_BOOLEAN),
];
