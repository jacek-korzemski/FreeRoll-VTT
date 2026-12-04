<?php

namespace App\Support;

class Changelog
{
    public static function version(): int
    {
        foreach (self::versionPaths() as $path) {
            $version = self::readVersion($path);
            if ($version !== null) {
                return $version;
            }
        }

        return 0;
    }

    /**
     * @return list<array{version: int, items: list<string>}>
     */
    public static function entries(): array
    {
        $path = resource_path('changelog.php');
        if (! is_file($path)) {
            return [];
        }

        $loaded = require $path;
        if (! is_array($loaded)) {
            return [];
        }

        $clean = [];
        $seen = [];

        foreach ($loaded as $entry) {
            if (! is_array($entry)) {
                continue;
            }

            $version = (int) ($entry['version'] ?? 0);
            if ($version < 1 || isset($seen[$version])) {
                continue;
            }

            $items = [];
            foreach ($entry['items'] ?? [] as $item) {
                if (is_string($item) && $item !== '') {
                    $items[] = $item;
                }
            }

            if ($items === []) {
                continue;
            }

            $seen[$version] = true;
            $clean[] = [
                'version' => $version,
                'items' => $items,
            ];
        }

        usort($clean, fn (array $a, array $b): int => $b['version'] <=> $a['version']);

        return $clean;
    }

    /**
     * @return list<string>
     */
    private static function versionPaths(): array
    {
        $paths = [];
        $root = dirname(base_path());

        if (is_dir($root.DIRECTORY_SEPARATOR.'tables')) {
            $paths[] = $root.DIRECTORY_SEPARATOR.'VERSION';
        }

        $paths[] = base_path('current-source'.DIRECTORY_SEPARATOR.'mode_1'.DIRECTORY_SEPARATOR.'VERSION');
        $paths[] = base_path('current-source'.DIRECTORY_SEPARATOR.'mode_2'.DIRECTORY_SEPARATOR.'VERSION');

        return $paths;
    }

    private static function readVersion(string $path): ?int
    {
        if (! is_file($path)) {
            return null;
        }

        $raw = trim((string) file_get_contents($path));
        if (preg_match('/^[1-9][0-9]*$/', $raw) !== 1) {
            return null;
        }

        return (int) $raw;
    }
}
