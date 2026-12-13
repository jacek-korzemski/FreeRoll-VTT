<?php

namespace App\Services;

use App\Models\VttTable;

/** Lista typów widgetów stołu mode_2 i plik data/disabled-widgets.json. */
class Mode2WidgetCatalog
{
    /**
     * @return list<array{src:string,name:string,category:string,origin:string,count:int,enabled:bool}>
     */
    public function rows(VttTable $table): array
    {
        $root = $table->absolutePath();
        $disabled = array_fill_keys($this->readDisabled($root), true);
        $counts = $this->counts($root);
        $rows = array_merge(
            $this->scan($root.DIRECTORY_SEPARATOR.'widgets', 'builtin:', 'Wbudowany'),
            $this->scan($root.DIRECTORY_SEPARATOR.'files'.DIRECTORY_SEPARATOR.'widgets', 'file:widgets/', 'Dodany plikiem'),
        );
        foreach ($rows as $i => $row) {
            $rows[$i]['count'] = $counts[$row['src']] ?? 0;
            $rows[$i]['enabled'] = ! isset($disabled[$row['src']]);
        }
        usort($rows, function ($a, $b) {
            return strcmp($a['name'], $b['name']);
        });

        return $rows;
    }

    /**
     * @param  list<string>  $enabledSrcs
     */
    public function saveEnabled(VttTable $table, array $enabledSrcs): void
    {
        $known = [];
        foreach ($this->rows($table) as $row) {
            $known[$row['src']] = true;
        }
        $enabled = [];
        foreach ($enabledSrcs as $src) {
            if (is_string($src) && isset($known[$src])) {
                $enabled[$src] = true;
            }
        }
        $disabled = [];
        foreach (array_keys($known) as $src) {
            if (! isset($enabled[$src])) {
                $disabled[] = $src;
            }
        }
        $dir = $table->absolutePath().DIRECTORY_SEPARATOR.'data';
        if (! is_dir($dir) && ! @mkdir($dir, 0775, true) && ! is_dir($dir)) {
            throw new \RuntimeException('Nie można zapisać listy widgetów.');
        }
        $path = $dir.DIRECTORY_SEPARATOR.'disabled-widgets.json';
        $json = json_encode(['disabled' => array_values($disabled)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
        if ($json === false) {
            throw new \RuntimeException('Nie można zapisać listy widgetów.');
        }
        $tmp = $path.'.tmp';
        if (file_put_contents($tmp, $json) === false || ! @rename($tmp, $path)) {
            @unlink($tmp);
            throw new \RuntimeException('Nie można zapisać listy widgetów.');
        }
    }

    /**
     * @return list<string>
     */
    private function readDisabled(string $root): array
    {
        $path = $root.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'disabled-widgets.json';
        if (! is_file($path)) {
            return [];
        }
        $data = json_decode((string) file_get_contents($path), true);
        $list = (is_array($data) && isset($data['disabled']) && is_array($data['disabled'])) ? $data['disabled'] : [];
        $out = [];
        foreach ($list as $src) {
            if (is_string($src) && preg_match('#^(?:builtin:[A-Za-z0-9_-]{1,60}\.html|file:widgets/[^/]+\.html)$#', $src)) {
                $out[] = $src;
            }
        }

        return $out;
    }

    /**
     * @return array<string, int>
     */
    private function counts(string $root): array
    {
        $path = $root.DIRECTORY_SEPARATOR.'data'.DIRECTORY_SEPARATOR.'state.json';
        if (! is_file($path)) {
            return [];
        }
        $data = json_decode((string) file_get_contents($path), true);
        $widgets = (is_array($data) && isset($data['widgets']) && is_array($data['widgets'])) ? $data['widgets'] : [];
        $counts = [];
        foreach ($widgets as $widget) {
            if (! is_array($widget)) {
                continue;
            }
            $src = (string) ($widget['src'] ?? '');
            if ($src === '') {
                continue;
            }
            $counts[$src] = ($counts[$src] ?? 0) + 1;
        }

        return $counts;
    }

    /**
     * @return list<array{src:string,name:string,category:string,origin:string,count:int,enabled:bool}>
     */
    private function scan(string $dir, string $prefix, string $origin): array
    {
        if (! is_dir($dir)) {
            return [];
        }
        $rows = [];
        foreach ((array) glob($dir.DIRECTORY_SEPARATOR.'*.html') as $path) {
            if (! is_file($path)) {
                continue;
            }
            $base = basename($path);
            if (! preg_match('/^[A-Za-z0-9_-]{1,60}\.html$/', $base)) {
                continue;
            }
            $manifest = $this->manifest($path, $base);
            $rows[] = [
                'src' => $prefix.$base,
                'name' => $manifest['name'],
                'category' => $manifest['category'],
                'origin' => $origin,
                'count' => 0,
                'enabled' => true,
            ];
        }

        return $rows;
    }

    /**
     * @return array{name:string,category:string}
     */
    private function manifest(string $path, string $base): array
    {
        $head = (string) file_get_contents($path, false, null, 0, 16384);
        $name = pathinfo($base, PATHINFO_FILENAME);
        $category = 'Własne';
        if (preg_match('#<script[^>]*id=["\']vtt-manifest["\'][^>]*>(.*?)</script>#is', $head, $m)) {
            $data = json_decode(trim($m[1]), true);
            if (is_array($data)) {
                if (isset($data['name']) && is_string($data['name']) && trim($data['name']) !== '') {
                    $name = mb_substr(trim($data['name']), 0, 60);
                }
                $labels = [
                    'dice' => 'Kości',
                    'handouts' => 'Materiały',
                    'session' => 'Sesja',
                    'comms' => 'Komunikacja',
                    'scene' => 'Scena',
                    'sheets' => 'Karty postaci',
                    'draw' => 'Losowanie',
                ];
                $key = isset($data['category']) && is_string($data['category']) ? $data['category'] : '';
                if (isset($labels[$key])) {
                    $category = $labels[$key];
                }
            }
        }

        return ['name' => $name, 'category' => $category];
    }
}
