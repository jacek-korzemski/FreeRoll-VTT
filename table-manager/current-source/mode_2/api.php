<?php
/**
 * FreeRoll mode_2 - jedno lekkie API.
 *
 * Stan gry: data/state.json. Pliki uzytkownika: files/. Polling: ?action=check&version=N.
 * Profile graczy: data/profiles/<pid>.json (indeks index.json). Czat: data/chat/log.jsonl.
 * PHP 7.4+. Bez zaleznosci.
 *
 * index.php wczytuje ten plik z VTT2_NO_DISPATCH, zeby uzyc helperow sesji i .env.
 */

// ---------------------------------------------------------------- konfiguracja

const VTT2_DATA_DIR = __DIR__ . '/data';
const VTT2_STATE_FILE = VTT2_DATA_DIR . '/state.json';
const VTT2_LOCK_FILE = VTT2_DATA_DIR . '/state.lock';
const VTT2_PRESENCE_FILE = VTT2_DATA_DIR . '/presence.json';
const VTT2_PRESENCE_LOCK = VTT2_DATA_DIR . '/presence.lock';
const VTT2_PRESENCE_TTL = 45;
const VTT2_PROFILES_DIR = VTT2_DATA_DIR . '/profiles';
const VTT2_PROFILES_INDEX = VTT2_PROFILES_DIR . '/index.json';
const VTT2_PROFILES_LOCK = VTT2_PROFILES_DIR . '/profiles.lock';
const VTT2_PROFILE_MAX_BYTES = 200000;
const VTT2_CHAT_DIR = VTT2_DATA_DIR . '/chat';
const VTT2_CHAT_LOG = VTT2_CHAT_DIR . '/log.jsonl';
const VTT2_CHAT_OLD = VTT2_CHAT_DIR . '/log.1.jsonl';
const VTT2_CHAT_META = VTT2_CHAT_DIR . '/meta.json';
const VTT2_CHAT_LOCK = VTT2_CHAT_DIR . '/chat.lock';
const VTT2_CHAT_MAX_BYTES = 2000000;
const VTT2_FILES_DIR = __DIR__ . '/files';
const VTT2_WIDGETS_DIR = __DIR__ . '/widgets';
const VTT2_MAX_STATE_BYTES = 4000000;
const VTT2_MAX_WIDGET_DATA_BYTES = 400000;
const VTT2_MAX_UPLOAD_BYTES = 20971520;
const VTT2_MAX_PRESETS = 20;
const VTT2_CELL = 16;
const VTT2_LOCKED_COLS = 64;
const VTT2_GRID_MAX_COLS = 256;
const VTT2_GRID_MAX_ROWS = 400;
const VTT2_MIN_W = 8;
const VTT2_MIN_H = 6;
/** Pusta kratka między automatycznie położonym widgetem a krawędzią siatki i innymi oknami. */
const VTT2_PLACE_GAP = 1;
const VTT2_LAYOUT_V = 2;
const VTT2_MAX_OPS = 80;
const VTT2_ALLOWED_EXT = ['pdf', 'html', 'json', 'jpg', 'jpeg', 'png', 'gif', 'webp'];
const VTT2_BLOCKED_PARTS = [
    'php', 'php3', 'php4', 'php5', 'php7', 'php8', 'phtml', 'pht', 'phar', 'phps',
    'cgi', 'pl', 'py', 'sh', 'exe', 'bat', 'cmd', 'htaccess', 'htpasswd', 'asp', 'aspx', 'jsp', 'ini',
];

class Vtt2Error extends Exception
{
    public $httpCode;

    public function __construct($message, $httpCode = 400)
    {
        parent::__construct($message);
        $this->httpCode = $httpCode;
    }
}

// ---------------------------------------------------------------- env i sesja

function vtt2ParseEnvFile($path)
{
    $env = [];
    if (!is_file($path)) {
        return $env;
    }
    foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
            continue;
        }
        list($k, $v) = explode('=', $line, 2);
        $env[trim($k)] = trim(trim($v), '"\'');
    }
    return $env;
}

function vtt2Env()
{
    static $env = null;
    if ($env !== null) {
        return $env;
    }
    return $env = vtt2ParseEnvFile(__DIR__ . '/.env');
}

function vtt2IsLoopback()
{
    $addr = $_SERVER['REMOTE_ADDR'] ?? '';
    return $addr === '127.0.0.1' || $addr === '::1';
}

/** Dev: brak .env i polaczenie z localhost. Wtedy brak logowania, rola z naglowka X-Dev-Role. */
function vtt2IsDev()
{
    return !is_file(__DIR__ . '/.env') && vtt2IsLoopback();
}

function vtt2GlobalAssetTypes()
{
    return ['map', 'tokens', 'backgrounds'];
}

function vtt2GlobalImageExtensions()
{
    return ['png', 'jpg', 'jpeg', 'gif', 'webp'];
}

function vtt2GlobalAssetsEnabled(array $env)
{
    $raw = strtolower(trim((string)(isset($env['VTT_GLOBAL_ASSETS']) ? $env['VTT_GLOBAL_ASSETS'] : '')));
    return $raw === '1' || $raw === 'true' || $raw === 'yes';
}

/** Env stołu. W dev (brak lokalnego .env) czyta /.env repo. */
function vtt2GlobalEnv()
{
    $env = vtt2Env();
    if ($env === [] && !is_file(__DIR__ . '/.env')) {
        return vtt2ParseEnvFile(dirname(__DIR__, 2) . '/.env');
    }
    return $env;
}

/**
 * Katalog biblioteki, gdy flaga jest włączona i ścieżka istnieje.
 * Ustawiona, ale nieistniejąca ścieżka nie spada na katalog deweloperski.
 * Brak ścieżki i brak lokalnego .env może wskazać table-manager/public/vtt/global.
 *
 * @param array<string, string>|null $env
 * @return string|null
 */
function vtt2GlobalRoot($env = null)
{
    if ($env === null) {
        $env = vtt2GlobalEnv();
    }
    if (!vtt2GlobalAssetsEnabled($env)) {
        return null;
    }
    $configured = trim((string)(isset($env['VTT_GLOBAL_ASSETS_PATH']) ? $env['VTT_GLOBAL_ASSETS_PATH'] : ''));
    if ($configured !== '') {
        $real = realpath($configured);
        if ($real === false || !is_dir($real)) {
            return null;
        }
        return $real;
    }
    if (is_file(__DIR__ . '/.env')) {
        return null;
    }
    $fallback = realpath(dirname(__DIR__, 2) . '/table-manager/public/vtt/global');
    if ($fallback === false || !is_dir($fallback)) {
        return null;
    }
    return $fallback;
}

function vtt2IsGlobalRel($path)
{
    $path = str_replace('\\', '/', (string)$path);
    $path = trim($path, '/');
    return $path === 'global' || strpos($path, 'global/') === 0;
}

/** Jak mode_1: ukośniki w jedną stronę, na Windowsie bez znaczenia wielkości liter. */
function vtt2PathsInside($root, $path)
{
    $root = rtrim(str_replace('\\', '/', (string)$root), '/');
    $path = rtrim(str_replace('\\', '/', (string)$path), '/');
    if (DIRECTORY_SEPARATOR === '\\') {
        $root = strtolower($root);
        $path = strtolower($path);
    }
    return $path === $root || strpos($path, $root . '/') === 0;
}

/**
 * @param array<string, string>|null $env
 * @return string|null Absolutna ścieżka pliku obrazka albo null.
 */
function vtt2ResolveGlobalFile($relative, $env = null)
{
    $root = vtt2GlobalRoot($env);
    if ($root === null) {
        return null;
    }
    $relative = str_replace('\\', '/', (string)$relative);
    $relative = trim($relative, '/');
    if (strpos($relative, 'global/') === 0) {
        $relative = substr($relative, strlen('global/'));
    }
    if ($relative === '' || strpos($relative, '..') !== false) {
        return null;
    }
    $parts = explode('/', $relative);
    if (count($parts) < 2 || !in_array($parts[0], vtt2GlobalAssetTypes(), true)) {
        return null;
    }
    foreach ($parts as $part) {
        if ($part === '' || $part === '.' || $part === '..' || $part[0] === '.') {
            return null;
        }
    }
    $ext = strtolower(pathinfo($relative, PATHINFO_EXTENSION));
    if (!in_array($ext, vtt2GlobalImageExtensions(), true)) {
        return null;
    }
    $full = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relative);
    $real = realpath($full);
    if ($real === false || !is_file($real)) {
        return null;
    }
    if (!vtt2PathsInside($root, $real)) {
        return null;
    }
    return $real;
}

/**
 * @param array<string, string>|null $env
 * @return list<array<string, mixed>>
 */
function vtt2ListGlobalEntries($env = null)
{
    $root = vtt2GlobalRoot($env);
    if ($root === null) {
        return [];
    }
    $out = [
        ['path' => 'global', 'name' => 'global', 'type' => 'dir', 'readonly' => true],
    ];
    foreach (vtt2GlobalAssetTypes() as $type) {
        $dir = $root . DIRECTORY_SEPARATOR . $type;
        if (!is_dir($dir)) {
            continue;
        }
        $out[] = ['path' => 'global/' . $type, 'name' => $type, 'type' => 'dir', 'readonly' => true];
        vtt2WalkGlobal($dir, 'global/' . $type, $out);
    }
    return $out;
}

/**
 * @param list<array<string, mixed>> $out
 */
function vtt2WalkGlobal($dir, $relPrefix, &$out)
{
    $items = @scandir($dir);
    if ($items === false) {
        return;
    }
    sort($items, SORT_NATURAL | SORT_FLAG_CASE);
    foreach ($items as $item) {
        if ($item === '.' || $item === '..' || $item === '' || $item[0] === '.') {
            continue;
        }
        $full = $dir . DIRECTORY_SEPARATOR . $item;
        $rel = $relPrefix . '/' . $item;
        if (is_dir($full)) {
            $out[] = ['path' => $rel, 'name' => $item, 'type' => 'dir', 'readonly' => true];
            vtt2WalkGlobal($full, $rel, $out);
            continue;
        }
        if (!is_file($full)) {
            continue;
        }
        $ext = strtolower(pathinfo($item, PATHINFO_EXTENSION));
        if (!in_array($ext, vtt2GlobalImageExtensions(), true)) {
            continue;
        }
        $out[] = [
            'path' => $rel,
            'name' => $item,
            'type' => 'file',
            'ext' => $ext,
            'size' => filesize($full),
            'mtime' => filemtime($full),
            'readonly' => true,
        ];
    }
}

function vtt2StartSession()
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    session_name('vtt2');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => $path,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** Stabilne id profilu: skrót dokładnego imienia. `p` gracz, `g` MG. Puste imię tylko w dev. */
function vtt2Pid($name, $isGm)
{
    $name = trim((string)$name);
    // Ten sam napis z innej klawiatury/systemu (np. "ą" złożone vs rozłożone) ma dać ten sam profil.
    if ($name !== '' && class_exists('Normalizer')) {
        $norm = Normalizer::normalize($name, Normalizer::FORM_C);
        if ($norm !== false && $norm !== null) {
            $name = $norm;
        }
    }
    $prefix = $isGm ? 'g' : 'p';
    if ($name === '') {
        return $prefix . 'dev';
    }
    return $prefix . substr(hash('sha256', $name), 0, 20);
}

function vtt2ValidPid($pid)
{
    return is_string($pid) && preg_match('/^(?:[pg][a-f0-9]{20}|[pg]dev)$/', $pid) === 1;
}

/** Zwraca [authenticated, gm, name, cid, pid] i zamyka sesje (brak blokady przy pollingu). */
function vtt2Auth()
{
    if (vtt2IsDev()) {
        $role = $_SERVER['HTTP_X_DEV_ROLE'] ?? 'gm';
        $rawName = rawurldecode((string)($_SERVER['HTTP_X_DEV_NAME'] ?? ''));
        $name = mb_substr(trim($rawName), 0, 40);
        $isGm = $role !== 'player';
        $rawCid = (string)($_SERVER['HTTP_X_VTT_CLIENT'] ?? '');
        $cid = preg_match('/^[A-Za-z0-9_-]{4,36}$/', $rawCid)
            ? 'dev_' . $rawCid
            : 'dev_' . ($isGm ? 'gm' : 'player');
        return [
            'authenticated' => true,
            'gm' => $isGm,
            'name' => $name !== '' ? $name : 'Dev',
            'cid' => $cid,
            'pid' => vtt2Pid($name, $isGm),
        ];
    }
    vtt2StartSession();
    $authed = !empty($_SESSION['vtt2_auth']);
    if ($authed && empty($_SESSION['vtt2_cid'])) {
        $_SESSION['vtt2_cid'] = 'c_' . bin2hex(random_bytes(8));
    }
    $isGm = !empty($_SESSION['vtt2_gm']);
    $name = (string)($_SESSION['vtt2_name'] ?? '');
    $pid = (string)($_SESSION['vtt2_pid'] ?? '');
    if ($authed && !vtt2ValidPid($pid)) {
        $pid = vtt2Pid($name, $isGm);
        $_SESSION['vtt2_pid'] = $pid;
    }
    $auth = [
        'authenticated' => $authed,
        'gm' => $isGm,
        'name' => $name,
        'cid' => (string)($_SESSION['vtt2_cid'] ?? ''),
        'pid' => $pid,
    ];
    session_write_close();
    return $auth;
}

// ---------------------------------------------------------------- obecnosc graczy (lekki plik obok state.json)

function vtt2TouchPresence($auth, $force = false)
{
    if (empty($auth['authenticated']) || empty($auth['cid'])) {
        return;
    }
    if (!is_dir(VTT2_DATA_DIR)) {
        @mkdir(VTT2_DATA_DIR, 0775, true);
    }
    $lock = @fopen(VTT2_PRESENCE_LOCK, 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        if ($lock) {
            fclose($lock);
        }
        return;
    }
    try {
        $now = time();
        $map = [];
        if (is_file(VTT2_PRESENCE_FILE)) {
            $decoded = json_decode((string)@file_get_contents(VTT2_PRESENCE_FILE), true);
            if (is_array($decoded)) {
                $map = $decoded;
            }
        }
        $pruned = false;
        foreach ($map as $k => $entry) {
            if (!is_array($entry) || ($now - (int)($entry['ts'] ?? 0)) > VTT2_PRESENCE_TTL) {
                unset($map[$k]);
                $pruned = true;
            }
        }
        $cid = (string)$auth['cid'];
        $name = mb_substr(trim((string)($auth['name'] ?? '')), 0, 40);
        $role = !empty($auth['gm']) ? 'gm' : 'player';
        $pid = (string)($auth['pid'] ?? '');
        if (!vtt2ValidPid($pid)) {
            $pid = vtt2Pid($name, $role === 'gm');
        }
        $prev = $map[$cid] ?? null;
        if (
            !$force &&
            !$pruned &&
            is_array($prev) &&
            ($prev['name'] ?? '') === $name &&
            ($prev['role'] ?? '') === $role &&
            ($prev['pid'] ?? '') === $pid &&
            ($now - (int)($prev['ts'] ?? 0)) < 10
        ) {
            return;
        }
        $map[$cid] = ['id' => $cid, 'pid' => $pid, 'name' => $name, 'role' => $role, 'ts' => $now];
        $json = json_encode($map, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json !== false) {
            $tmp = VTT2_PRESENCE_FILE . '.tmp';
            if (@file_put_contents($tmp, $json) !== false) {
                @rename($tmp, VTT2_PRESENCE_FILE);
            }
        }
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function vtt2RemovePresence($cid)
{
    $cid = (string)$cid;
    if ($cid === '' || !is_file(VTT2_PRESENCE_FILE)) {
        return;
    }
    $lock = @fopen(VTT2_PRESENCE_LOCK, 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        if ($lock) {
            fclose($lock);
        }
        return;
    }
    try {
        $map = json_decode((string)@file_get_contents(VTT2_PRESENCE_FILE), true);
        if (!is_array($map) || !isset($map[$cid])) {
            return;
        }
        unset($map[$cid]);
        $json = json_encode($map, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json !== false) {
            $tmp = VTT2_PRESENCE_FILE . '.tmp';
            if (@file_put_contents($tmp, $json) !== false) {
                @rename($tmp, VTT2_PRESENCE_FILE);
            }
        }
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function vtt2ReadPlayers()
{
    if (!is_file(VTT2_PRESENCE_FILE)) {
        return [];
    }
    $raw = @file_get_contents(VTT2_PRESENCE_FILE);
    $map = json_decode((string)$raw, true);
    if (!is_array($map)) {
        return [];
    }
    $now = time();
    $byPid = [];
    foreach ($map as $id => $entry) {
        if (!is_array($entry) || ($now - (int)($entry['ts'] ?? 0)) > VTT2_PRESENCE_TTL) {
            continue;
        }
        $role = (($entry['role'] ?? '') === 'gm') ? 'gm' : 'player';
        $name = (string)($entry['name'] ?? '');
        $pid = (string)($entry['pid'] ?? '');
        if (!vtt2ValidPid($pid)) {
            $pid = vtt2Pid($name, $role === 'gm');
        }
        $row = [
            'id' => $pid,
            'name' => $name,
            'role' => $role,
            'ts' => (int)($entry['ts'] ?? 0),
        ];
        if (!isset($byPid[$pid]) || $row['ts'] > $byPid[$pid]['ts']) {
            $byPid[$pid] = $row;
        }
    }
    $out = [];
    foreach ($byPid as $row) {
        unset($row['ts']);
        $out[] = $row;
    }
    usort($out, function ($a, $b) {
        if ($a['role'] !== $b['role']) {
            return $a['role'] === 'gm' ? -1 : 1;
        }
        return strcasecmp($a['name'] ?: $a['id'], $b['name'] ?: $b['id']);
    });
    return $out;
}

// ---------------------------------------------------------------- narzedzia

function vtt2Json($data, $code = 200)
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}

function vtt2Fail($message, $code = 400)
{
    vtt2Json(['success' => false, 'error' => $message], $code);
}

function vtt2Ensure()
{
    foreach ([VTT2_DATA_DIR, VTT2_FILES_DIR, VTT2_FILES_DIR . '/widgets', VTT2_FILES_DIR . '/templates', VTT2_PROFILES_DIR, VTT2_CHAT_DIR] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
    }
    $deny = "Order Allow,Deny\nDeny from all\n<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n";
    foreach ([VTT2_DATA_DIR, VTT2_FILES_DIR] as $dir) {
        $ht = $dir . '/.htaccess';
        if (is_dir($dir) && !is_file($ht)) {
            @file_put_contents($ht, $deny);
        }
    }
}

/** Stara kratka 112 px z odstępem 12 px, wyrażona w komórkach 16 px. */
function vtt2ScaleSpan($n)
{
    $v = max(0, (int)$n);
    if ($v <= 0) {
        return 0;
    }
    return max(1, (int)round(($v * 112 + ($v - 1) * 12) / VTT2_CELL));
}

function vtt2ScaleGrid($g)
{
    if (!is_array($g)) {
        $g = [];
    }
    $w = max(VTT2_MIN_W, min(VTT2_GRID_MAX_COLS, vtt2ScaleSpan((int)($g['w'] ?? 1))));
    $h = max(VTT2_MIN_H, min(VTT2_GRID_MAX_ROWS, vtt2ScaleSpan((int)($g['h'] ?? 1))));
    $c = 1 + (int)round((max(1, (int)($g['c'] ?? 1)) - 1) * 124 / VTT2_CELL);
    $r = 1 + (int)round((max(1, (int)($g['r'] ?? 1)) - 1) * 124 / VTT2_CELL);
    if ($c + $w - 1 > VTT2_GRID_MAX_COLS) {
        $c = max(1, VTT2_GRID_MAX_COLS - $w + 1);
    }
    if ($r + $h - 1 > VTT2_GRID_MAX_ROWS) {
        $r = max(1, VTT2_GRID_MAX_ROWS - $h + 1);
    }
    return ['c' => $c, 'r' => $r, 'w' => $w, 'h' => $h];
}

/** Jednorazowo: stary układ (v < 2) na kratkę 16 px. Zwraca true, gdy stan się zmienił. */
function vtt2MigrateLayout(&$state)
{
    $v = (int)($state['layout']['v'] ?? 0);
    if ($v >= VTT2_LAYOUT_V) {
        return false;
    }
    $right = 1;
    $bottom = 1;
    if (!isset($state['widgets']) || !is_array($state['widgets'])) {
        $state['widgets'] = [];
    }
    foreach ($state['widgets'] as $i => $w) {
        $grid = vtt2ScaleGrid(isset($w['grid']) && is_array($w['grid']) ? $w['grid'] : []);
        $state['widgets'][$i]['grid'] = $grid;
        $right = max($right, $grid['c'] + $grid['w'] - 1);
        $bottom = max($bottom, $grid['r'] + $grid['h'] - 1);
    }
    if (!isset($state['presets']) || !is_array($state['presets'])) {
        $state['presets'] = [];
    }
    foreach ($state['presets'] as $pi => $preset) {
        if (!is_array($preset)) {
            continue;
        }
        $items = isset($preset['items']) && is_array($preset['items']) ? $preset['items'] : [];
        $pRight = 1;
        $pBottom = 1;
        foreach ($items as $ii => $item) {
            if (!is_array($item)) {
                continue;
            }
            $grid = vtt2ScaleGrid(isset($item['grid']) && is_array($item['grid']) ? $item['grid'] : []);
            $state['presets'][$pi]['items'][$ii]['grid'] = $grid;
            $pRight = max($pRight, $grid['c'] + $grid['w'] - 1);
            $pBottom = max($pBottom, $grid['r'] + $grid['h'] - 1);
        }
        $state['presets'][$pi]['cols'] = max(VTT2_LOCKED_COLS, min(VTT2_GRID_MAX_COLS, $pRight));
        $state['presets'][$pi]['rows'] = max(1, min(VTT2_GRID_MAX_ROWS, $pBottom));
    }
    $state['layout']['cols'] = max(VTT2_LOCKED_COLS, min(VTT2_GRID_MAX_COLS, $right));
    $state['layout']['rows'] = max(1, min(VTT2_GRID_MAX_ROWS, $bottom));
    $state['layout']['v'] = VTT2_LAYOUT_V;
    return true;
}

function vtt2WriteState($state)
{
    $json = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new Vtt2Error('Stan nie daje sie zapisac', 500);
    }
    if (strlen($json) > VTT2_MAX_STATE_BYTES) {
        throw new Vtt2Error('Stan jest za duzy', 413);
    }
    $tmp = VTT2_STATE_FILE . '.tmp';
    if (file_put_contents($tmp, $json) === false || !@rename($tmp, VTT2_STATE_FILE)) {
        throw new Vtt2Error('Zapis stanu nie powiodl sie', 500);
    }
}

/** Zapisuje przeliczenie siatki, zanim klient dostanie stan. Nic nie robi, gdy v jest już 2. */
function vtt2PersistLayoutMigration()
{
    vtt2Ensure();
    $lock = fopen(VTT2_LOCK_FILE, 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        if ($lock) {
            fclose($lock);
        }
        return;
    }
    try {
        if (!is_file(VTT2_STATE_FILE)) {
            return;
        }
        $raw = json_decode((string)@file_get_contents(VTT2_STATE_FILE), true);
        $diskV = is_array($raw) ? (int)($raw['layout']['v'] ?? 0) : 0;
        if ($diskV >= VTT2_LAYOUT_V) {
            return;
        }
        $state = vtt2ReadState();
        if ((int)($state['layout']['v'] ?? 0) < VTT2_LAYOUT_V) {
            return;
        }
        $state['version'] = (int)$state['version'] + 1;
        vtt2WriteState($state);
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function vtt2DefaultState()
{
    return [
        'version' => 1,
        'layout' => ['cols' => VTT2_LOCKED_COLS, 'rows' => 1, 'v' => VTT2_LAYOUT_V],
        'nextId' => 1,
        'widgets' => [],
        'events' => [],
        'eventSeq' => 0,
        'rolls' => [],
        'rollSeq' => 0,
        'presets' => [],
        'activePreset' => null,
        'presetSeq' => 0,
        'banner' => null,
        'bannerSeq' => 0,
    ];
}

function vtt2ReadState()
{
    $state = vtt2DefaultState();
    if (is_file(VTT2_STATE_FILE)) {
        $raw = @file_get_contents(VTT2_STATE_FILE);
        $data = json_decode((string)$raw, true);
        if (is_array($data)) {
            $state = array_merge($state, $data);
        }
    }
    if (!isset($state['layout']['cols'])) {
        $state['layout'] = ['cols' => VTT2_LOCKED_COLS, 'rows' => 1, 'v' => VTT2_LAYOUT_V];
    }
    vtt2MigrateLayout($state);
    foreach ($state['widgets'] as $i => $w) {
        // json_decode(assoc) zamienia {} na [] - klient zawsze dostaje obiekt
        if (empty($w['data'])) {
            $state['widgets'][$i]['data'] = new stdClass();
        }
        // starsze zapisy nie maja tych pol
        if (!isset($w['gv'])) {
            $state['widgets'][$i]['gv'] = 0;
        }
        if (!isset($w['shelf'])) {
            $state['widgets'][$i]['shelf'] = false;
        }
        // brak wlasciciela = widget stolu
        if (!isset($w['owner']) || !is_string($w['owner'])) {
            $state['widgets'][$i]['owner'] = '';
        }
        // udostepnienie wlasnego widgetu: '' = prywatny, 'gm' = widzi tez MG, 'all' = widzi caly stol
        $share = isset($w['share']) && is_string($w['share']) ? $w['share'] : '';
        if (!in_array($share, ['', 'gm', 'all'], true) || $state['widgets'][$i]['owner'] === '') {
            $share = '';
        }
        $state['widgets'][$i]['share'] = $share;
    }
    if (!is_array($state['presets'])) {
        $state['presets'] = [];
    }
    if (!isset($state['banner']) || !is_array($state['banner'])) {
        $state['banner'] = null;
    }
    vtt2RefreshManifests($state);
    return $state;
}

/** Manifest z pliku widgetu, żeby stary zapis dostał nowe accepts i exports. */
function vtt2RefreshManifests(&$state)
{
    if (!isset($state['widgets']) || !is_array($state['widgets'])) {
        return;
    }
    static $cache = [];
    foreach ($state['widgets'] as $i => $w) {
        try {
            $path = vtt2ResolveWidgetSrc((string)($w['src'] ?? ''));
        } catch (Vtt2Error $e) {
            continue;
        }
        if (!is_file($path)) {
            continue;
        }
        $mtime = @filemtime($path);
        $builtin = strpos((string)($w['src'] ?? ''), 'builtin:') === 0;
        $cacheKey = $path . '|' . $mtime . '|' . ($builtin ? '1' : '0');
        if (!isset($cache[$cacheKey])) {
            $html = vtt2ReadManifestSource($path);
            $fallback = pathinfo($path, PATHINFO_FILENAME);
            $cache[$cacheKey] = vtt2NormalizeManifest(vtt2ParseManifest($html), $fallback, $builtin);
        }
        $state['widgets'][$i]['manifest'] = $cache[$cacheKey];
    }
}

/** Wykonuje $fn(&$state) pod blokada. Jesli rzuci wyjatek, nic nie jest zapisane. */
function vtt2Mutate(callable $fn)
{
    vtt2Ensure();
    $lock = fopen(VTT2_LOCK_FILE, 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        throw new Vtt2Error('Nie mozna zablokowac stanu', 500);
    }
    try {
        $state = vtt2ReadState();
        $result = $fn($state);
        $state['version'] = (int)$state['version'] + 1;
        $json = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) {
            throw new Vtt2Error('Stan nie daje sie zapisac', 500);
        }
        if (strlen($json) > VTT2_MAX_STATE_BYTES) {
            throw new Vtt2Error('Stan jest za duzy', 413);
        }
        $tmp = VTT2_STATE_FILE . '.tmp';
        if (file_put_contents($tmp, $json) === false || !@rename($tmp, VTT2_STATE_FILE)) {
            throw new Vtt2Error('Zapis stanu nie powiodl sie', 500);
        }
        return [$state, $result];
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

/**
 * Widget z `owner` widzi zawsze wlasciciel (i MG w jego zakladce). Udostepniony (`share`):
 * 'gm' dodatkowo w widoku samego MG, 'all' u wszystkich przy stole. Prywatny tylko u wlasciciela.
 * Widget stolu: MG zawsze, gracz gdy widoczny i nie na polce.
 */
function vtt2WidgetInView($w, $isGm, $viewPid)
{
    $owner = (string)($w['owner'] ?? '');
    if ($owner !== '') {
        if ((string)$viewPid !== '' && $owner === (string)$viewPid) {
            return true;
        }
        $share = (string)($w['share'] ?? '');
        if ($share === 'all') {
            return true;
        }
        return $share === 'gm' && $isGm;
    }
    return $isGm || (!empty($w['visible']) && empty($w['shelf']));
}

/** MG moze ruszac kazdy widget (takze przez zakladke gracza). Gracz tylko to, co ma w swoim widoku. */
function vtt2WidgetAccessible($w, $isGm, $pid)
{
    return $isGm || vtt2WidgetInView($w, false, $pid);
}

function vtt2WidgetOwnedBy($w, $pid)
{
    $owner = (string)($w['owner'] ?? '');
    return $owner !== '' && $owner === (string)$pid;
}

/** Gracz moze zmieniac i usuwac tylko swoje widgety. Cudzego nie widzi (404), widget stolu jest tylko dla MG (403). */
function vtt2RequireOwnWidget($w, $pid)
{
    $owner = (string)($w['owner'] ?? '');
    if ($owner === '') {
        throw new Vtt2Error('Tylko MG', 403);
    }
    if ($owner !== (string)$pid) {
        throw new Vtt2Error('Brak widgetu', 404);
    }
}

function vtt2KeyScope($key)
{
    if (strpos($key, 'gm:') === 0) {
        return ['scope' => 'gm', 'owner' => null];
    }
    if (strpos($key, 'inbox:') === 0) {
        return ['scope' => 'inbox', 'owner' => null];
    }
    if (strpos($key, 'priv:') === 0) {
        $rest = substr($key, 5);
        $colon = strpos($rest, ':');
        $owner = $colon === false ? $rest : substr($rest, 0, $colon);
        return ['scope' => 'priv', 'owner' => $owner];
    }
    return ['scope' => 'public', 'owner' => null];
}

function vtt2FilterWidgetData($data, $isGm, $owner, $widgetOwner = '')
{
    // W swoim widgecie gracz jest gospodarzem: widzi tez klucze gm: i inbox:. Gdy widget jest udostepniony,
    // reszta stolu nie jest gospodarzem, wiec te klucze sa przed nia wycinane jak zwykle.
    $manager = $isGm || ((string)$widgetOwner !== '' && (string)$widgetOwner === (string)$owner);
    $out = [];
    foreach ((array)$data as $k => $v) {
        $info = vtt2KeyScope((string)$k);
        if (($info['scope'] === 'gm' || $info['scope'] === 'inbox') && !$manager) {
            continue;
        }
        if ($info['scope'] === 'priv' && $info['owner'] !== $owner) {
            continue;
        }
        $out[$k] = $v;
    }
    return $out === [] ? new stdClass() : $out;
}

/**
 * Widok stanu dla klienta. Gracz nie dostaje ukrytych widgetow, sekretow MG ani cudzych kluczy priv:.
 * $owner to pid: klucze priv:<pid>: widzi ten profil (oraz, przy osobnym podgladzie, MG ogladajacy go).
 */
function vtt2DisabledSrcs()
{
    static $map = null;
    if ($map !== null) {
        return $map;
    }
    $map = [];
    $path = VTT2_DATA_DIR . '/disabled-widgets.json';
    if (!is_file($path)) {
        return $map;
    }
    $data = json_decode((string)@file_get_contents($path), true);
    $list = (is_array($data) && isset($data['disabled']) && is_array($data['disabled'])) ? $data['disabled'] : [];
    foreach ($list as $src) {
        if (is_string($src) && preg_match('#^(?:builtin:[A-Za-z0-9_-]{1,60}\.html|file:widgets/[^/]+\.html)$#', $src)) {
            $map[$src] = true;
        }
    }
    return $map;
}

function vtt2SrcDisabled($src)
{
    $map = vtt2DisabledSrcs();
    return isset($map[(string)$src]);
}

function vtt2View($state, $isGm, $owner = '')
{
    $widgets = [];
    $visibleIds = [];
    $hiddenOwned = [];
    foreach ($state['widgets'] as $w) {
        if (vtt2SrcDisabled((string)($w['src'] ?? ''))) {
            continue;
        }
        if (vtt2WidgetInView($w, $isGm, $owner)) {
            $w['data'] = vtt2FilterWidgetData($w['data'], $isGm, $owner, (string)($w['owner'] ?? ''));
            $widgets[] = $w;
            $visibleIds[$w['id']] = true;
        } elseif ((string)($w['owner'] ?? '') !== '') {
            $hiddenOwned[$w['id']] = true;
        }
    }
    $events = [];
    foreach ($state['events'] as $e) {
        if (!$isGm && ($e['to'] ?? null) === '@gm') {
            continue;
        }
        if (empty($e['scope']) || isset($visibleIds[$e['scope']]) || ($isGm && !isset($hiddenOwned[$e['scope']]))) {
            $events[] = $e;
        }
    }
    $banner = $state['banner'] ?? null;
    if (is_array($banner)) {
        $bScope = (string)($banner['scope'] ?? '');
        $bAud = (string)($banner['audience'] ?? 'all');
        if (
            (!$isGm && ($bAud === 'gm' || ($bScope !== '' && !isset($visibleIds[$bScope]))))
            || ($bScope !== '' && isset($hiddenOwned[$bScope]))
        ) {
            $banner = null;
        }
    } else {
        $banner = null;
    }
    $view = [
        'version' => (int)$state['version'],
        'layout' => $state['layout'],
        'widgets' => $widgets,
        'events' => $events,
        'rolls' => $state['rolls'],
        'banner' => $banner,
        'players' => vtt2ReadPlayers(),
    ];
    if ($isGm) {
        // uklady (gotowce) widzi tylko MG
        $view['presets'] = array_values($state['presets']);
        $view['activePreset'] = $state['activePreset'];
    }
    return $view;
}

function vtt2FindWidget(&$state, $id)
{
    foreach ($state['widgets'] as $i => $w) {
        if ($w['id'] === $id) {
            return $i;
        }
    }
    return -1;
}

// ---------------------------------------------------------------- sciezki i widgety

/** Normalizuje sciezke wzgledna. Rzuca przy `..`, bezwzglednych i ukrytych segmentach. */
function vtt2SafeRel($path, $allowEmpty = false)
{
    $path = str_replace('\\', '/', (string)$path);
    $path = trim($path, '/');
    if ($path === '') {
        if ($allowEmpty) {
            return '';
        }
        throw new Vtt2Error('Pusta sciezka');
    }
    if (strlen($path) > 200 || preg_match('/[\x00-\x1f]/', $path)) {
        throw new Vtt2Error('Nieprawidlowa sciezka');
    }
    $parts = explode('/', $path);
    foreach ($parts as $part) {
        if ($part === '' || $part === '.' || $part === '..' || $part[0] === '.') {
            throw new Vtt2Error('Nieprawidlowa sciezka');
        }
    }
    return implode('/', $parts);
}

function vtt2FilePath($rel)
{
    return VTT2_FILES_DIR . '/' . $rel;
}

function vtt2ExtOf($name)
{
    return strtolower(pathinfo($name, PATHINFO_EXTENSION));
}

function vtt2CleanFileName($name)
{
    $name = basename(str_replace('\\', '/', (string)$name));
    $name = preg_replace('/[^\p{L}\p{N}._ \-()]/u', '_', $name);
    $name = trim($name, ". \t");
    if ($name === '' || strlen($name) > 120) {
        throw new Vtt2Error('Nieprawidlowa nazwa pliku');
    }
    $parts = explode('.', strtolower($name));
    array_shift($parts);
    foreach ($parts as $p) {
        if (in_array($p, VTT2_BLOCKED_PARTS, true)) {
            throw new Vtt2Error('Zabroniona nazwa pliku');
        }
    }
    if (!in_array(vtt2ExtOf($name), VTT2_ALLOWED_EXT, true)) {
        throw new Vtt2Error('Niedozwolone rozszerzenie. Dozwolone: ' . implode(', ', VTT2_ALLOWED_EXT));
    }
    return $name;
}

/** Manifest stoi na poczatku pliku, wiec duzy widget (np. z wklejona biblioteka) nie jest czytany w calosci. */
function vtt2ReadManifestSource($path)
{
    $head = (string)file_get_contents($path, false, null, 0, 16384);
    if (preg_match('#<script[^>]*id=["\']vtt-manifest["\'][^>]*>.*?</script>#is', $head)) {
        return $head;
    }
    return (string)file_get_contents($path);
}

function vtt2ParseManifest($html)
{
    $m = [];
    if (preg_match('#<script[^>]*id=["\']vtt-manifest["\'][^>]*>(.*?)</script>#is', $html, $m)) {
        $data = json_decode(trim($m[1]), true);
        if (is_array($data)) {
            return $data;
        }
    }
    return [];
}

function vtt2NormalizeManifest($raw, $fallbackName, $builtin = false)
{
    $size = [4, 3];
    if (isset($raw['size']) && is_array($raw['size']) && count($raw['size']) === 2) {
        // wysokosc startowa max 5 kratek; pozniejszy resize moze urosnac do 24
        $size = [
            max(VTT2_MIN_W, min(VTT2_GRID_MAX_COLS, (int)$raw['size'][0])),
            max(VTT2_MIN_H, min(VTT2_GRID_MAX_ROWS, (int)$raw['size'][1])),
        ];
    }
    $list = function ($v) {
        $out = [];
        if (is_array($v)) {
            foreach ($v as $item) {
                if (is_string($item) && preg_match('/^[A-Za-z0-9_.:*-]{1,64}$/', $item)) {
                    $out[] = $item;
                }
            }
        }
        return $out;
    };
    $manifest = [
        'name' => isset($raw['name']) && is_string($raw['name']) ? mb_substr($raw['name'], 0, 60) : $fallbackName,
        'singleton' => !empty($raw['singleton']),
        'size' => $size,
        'exports' => $list($raw['exports'] ?? []),
        'accepts' => $list($raw['accepts'] ?? []),
        'rolls' => !empty($raw['rolls']),
        'chat' => !empty($raw['chat']),
        'gm_only' => !empty($raw['gm_only']),
    ];
    // category: grupa w menu + Widget. Nieznana wartosc odpada, klient kladzie taki widget w "Wlasne".
    $categories = ['dice', 'handouts', 'session', 'comms', 'scene', 'sheets', 'draw'];
    if (isset($raw['category']) && is_string($raw['category']) && in_array($raw['category'], $categories, true)) {
        $manifest['category'] = $raw['category'];
    }
    // host: widget rysowany przez stol, nie w ramce. Tylko wbudowane pliki, znane wartosci.
    if ($builtin && isset($raw['host']) && in_array($raw['host'], ['pdf', 'pdf-legacy'], true)) {
        $manifest['host'] = $raw['host'];
    }
    return $manifest;
}

/** src: "builtin:nazwa.html" albo "file:sciezka/w/files.html". Zwraca [path, relTag]. */
function vtt2ResolveWidgetSrc($src)
{
    $src = (string)$src;
    if (strpos($src, 'builtin:') === 0) {
        $name = substr($src, 8);
        if (!preg_match('/^[A-Za-z0-9_-]{1,60}\.html$/', $name)) {
            throw new Vtt2Error('Nieprawidlowy widget');
        }
        $path = VTT2_WIDGETS_DIR . '/' . $name;
    } elseif (strpos($src, 'file:') === 0) {
        $rel = vtt2SafeRel(substr($src, 5));
        if (vtt2ExtOf($rel) !== 'html') {
            throw new Vtt2Error('Widget musi byc plikiem .html');
        }
        $path = vtt2FilePath($rel);
    } else {
        throw new Vtt2Error('Nieznane zrodlo widgetu');
    }
    if (!is_file($path)) {
        throw new Vtt2Error('Nie znaleziono pliku widgetu', 404);
    }
    return $path;
}

// ---------------------------------------------------------------- sanitizacja HTML

function vtt2SanitizeStyle($style)
{
    $out = [];
    foreach (explode(';', (string)$style) as $decl) {
        $pair = explode(':', $decl, 2);
        if (count($pair) !== 2) {
            continue;
        }
        $prop = strtolower(trim($pair[0]));
        $val = trim($pair[1]);
        if (in_array($prop, ['color', 'background', 'background-color'], true) && preg_match('/^(#[0-9a-f]{3,8}|rgba?\([0-9 ,.%]+\)|[a-z]{3,20})$/i', $val)) {
            $out[] = $prop . ':' . $val;
        } elseif ($prop === 'font-size' && preg_match('/^[0-9.]{1,5}(px|em|rem|%|pt)$/i', $val)) {
            $out[] = $prop . ':' . $val;
        } elseif ($prop === 'text-align' && preg_match('/^(left|right|center|justify)$/i', $val)) {
            $out[] = $prop . ':' . $val;
        } elseif ($prop === 'vertical-align' && preg_match('/^(top|middle|bottom|baseline)$/i', $val)) {
            $out[] = $prop . ':' . $val;
        } elseif ($prop === 'width' && preg_match('/^[0-9.]{1,6}(px|em|rem|%)$/i', $val)) {
            $out[] = $prop . ':' . $val;
        }
    }
    return implode(';', $out);
}

function vtt2SanitizeImagePath($src)
{
    $src = str_replace('\\', '/', trim((string)$src));
    if ($src === '' || strlen($src) > 240 || preg_match('#[\x00-\x1f<>"\']#', $src)) {
        return null;
    }
    if (preg_match('#(?:^|/)api\.php\?#i', $src)) {
        $query = (string)parse_url($src, PHP_URL_QUERY);
        $args = [];
        parse_str($query, $args);
        if (($args['action'] ?? '') !== 'asset-file' || !isset($args['path'])) {
            return null;
        }
        $src = (string)$args['path'];
    }
    if (preg_match('#^[a-z][a-z0-9+.-]*:#i', $src) || strpos($src, '//') !== false || strpos($src, '?') !== false || strpos($src, '#') !== false) {
        return null;
    }
    $backendAt = strpos($src, 'backend/assets/');
    if ($backendAt !== false) {
        $src = substr($src, $backendAt + strlen('backend/assets/'));
    } elseif (strpos($src, '/vtt/global/') === 0) {
        $src = 'global/' . substr($src, strlen('/vtt/global/'));
    }
    $src = trim($src, '/');
    try {
        $src = vtt2SafeRel($src);
    } catch (Exception $e) {
        return null;
    }
    if (strpos($src, 'global/') === 0 && !preg_match('#^global/(map|tokens|backgrounds)/#', $src)) {
        return null;
    }
    if (!preg_match('#\.(png|jpe?g|gif|webp)$#i', $src)) {
        return null;
    }
    return $src;
}

function vtt2ClipPlain($text, $max)
{
    $clean = preg_replace('/\s+/u', ' ', (string)$text);
    $text = trim(is_string($clean) ? $clean : (string)$text);
    $max = (int)$max;
    if ($max < 1) {
        return '';
    }
    if (function_exists('mb_strlen') && function_exists('mb_substr')) {
        if (mb_strlen($text) > $max) {
            $text = trim(mb_substr($text, 0, $max));
        }
        return $text;
    }
    if (strlen($text) > $max) {
        $text = trim(substr($text, 0, $max));
    }
    return $text;
}

function vtt2SanitizeDiceExpr($expr)
{
    $expr = trim((string)$expr);
    if ($expr === '' || strlen($expr) > 120) {
        return null;
    }
    if (!preg_match('/^(?:\d*d\d+)(?:\s*[+-]\s*(?:\d*d\d+|\d+))*$/i', $expr)) {
        return null;
    }
    return preg_replace('/\s+/', '', $expr);
}

function vtt2SanitizeNode(DOMNode $node)
{
    static $allowed = [
        'p', 'br', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'h1', 'h2', 'h3',
        'ul', 'ol', 'li', 'blockquote', 'hr', 'a', 'img', 'font', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
    ];
    static $dropWhole = ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta', 'svg', 'math'];

    $children = [];
    foreach ($node->childNodes as $child) {
        $children[] = $child;
    }
    foreach ($children as $child) {
        if ($child->nodeType === XML_COMMENT_NODE) {
            $node->removeChild($child);
            continue;
        }
        if ($child->nodeType !== XML_ELEMENT_NODE) {
            continue;
        }
        $tag = strtolower($child->nodeName);
        if (in_array($tag, $dropWhole, true)) {
            $node->removeChild($child);
            continue;
        }
        vtt2SanitizeNode($child);
        if (!in_array($tag, $allowed, true)) {
            while ($child->firstChild) {
                $node->insertBefore($child->firstChild, $child);
            }
            $node->removeChild($child);
            continue;
        }

        $entryId = null;
        $rollExpr = null;
        $imagePath = null;
        $tableLabel = null;
        $tableId = '';
        $tableWidget = '';
        if ($tag === 'a' && $child->hasAttribute('data-entry-id')) {
            $candidate = (string)$child->getAttribute('data-entry-id');
            if ($candidate !== '0' && preg_match('/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/', $candidate)) {
                $entryId = $candidate;
            }
        } elseif ($tag === 'span' && $child->hasAttribute('data-roll')) {
            $rollExpr = vtt2SanitizeDiceExpr((string)$child->getAttribute('data-roll'));
        } elseif ($tag === 'img') {
            $imagePath = vtt2SanitizeImagePath((string)$child->getAttribute('data-src'));
            if ($imagePath === null) {
                $imagePath = vtt2SanitizeImagePath((string)$child->getAttribute('src'));
            }
        }
        if ($tag === 'span' && $rollExpr === null) {
            $spanClass = (string)$child->getAttribute('class');
            $spanIsTable = preg_match('/(?:^|\s)adv-table(?:\s|$)/', $spanClass)
                || $child->hasAttribute('data-table-id')
                || $child->hasAttribute('data-widget');
            if ($spanIsTable) {
                $label = vtt2ClipPlain($child->textContent, 80);
                if ($label !== '') {
                    $tableLabel = $label;
                    $candidate = (string)$child->getAttribute('data-table-id');
                    if (preg_match('/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/', $candidate)) {
                        $tableId = $candidate;
                    }
                    $widget = (string)$child->getAttribute('data-widget');
                    if (preg_match('/^[A-Za-z0-9_-]{1,32}$/', $widget)) {
                        $tableWidget = $widget;
                    }
                }
            }
        }

        $attrs = [];
        foreach ($child->attributes as $attr) {
            $attrs[] = $attr->nodeName;
        }
        foreach ($attrs as $name) {
            $value = $child->getAttribute($name);
            $keep = false;
            $lname = strtolower($name);
            if ($lname === 'style') {
                $clean = vtt2SanitizeStyle($value);
                if ($clean !== '') {
                    $child->setAttribute('style', $clean);
                    $keep = true;
                }
            } elseif ($lname === 'class' && in_array($value, ['adv-entry-link', 'adv-roll', 'adv-table', 'adv-ref', 'swysiwyg-table'], true)) {
                $keep = true;
            } elseif ($tag === 'a' && $lname === 'href' && preg_match('#^(https?:|mailto:|\#)#i', $value)) {
                $keep = true;
            } elseif ($tag === 'a' && $lname === 'data-entry-id' && $entryId !== null && $value === $entryId) {
                $keep = true;
            } elseif ($tag === 'span' && $lname === 'data-roll' && $rollExpr !== null) {
                $keep = true;
            } elseif ($tag === 'span' && $lname === 'data-table-id' && $tableLabel !== null && $tableId !== '' && $value === $tableId) {
                $keep = true;
            } elseif ($tag === 'span' && $lname === 'data-widget' && $tableLabel !== null && $tableWidget !== '' && $value === $tableWidget) {
                $keep = true;
            } elseif ($tag === 'img' && $lname === 'data-src' && $imagePath !== null && vtt2SanitizeImagePath($value) !== null) {
                $keep = true;
            } elseif ($tag === 'img' && $lname === 'data-asset-type' && in_array(strtolower($value), ['map', 'token', 'background'], true)) {
                $keep = true;
            } elseif ($lname === 'contenteditable' && strtolower($value) === 'false' && in_array($tag, ['a', 'span', 'img'], true)) {
                $keep = true;
            } elseif ($tag === 'img' && $lname === 'src') {
                if (preg_match('#^(https?://|api\.php\?action=asset-file|data:image/(png|jpeg|gif|webp);base64,)#i', $value) || vtt2SanitizeImagePath($value) !== null) {
                    $keep = true;
                }
            } elseif ($tag === 'img' && in_array($lname, ['alt', 'width', 'height'], true)) {
                $keep = true;
            } elseif ($tag === 'font' && in_array($lname, ['color', 'size'], true)) {
                $keep = true;
            } elseif (in_array($tag, ['td', 'th'], true) && in_array($lname, ['colspan', 'rowspan'], true) && ctype_digit($value)) {
                $keep = true;
            } elseif (in_array($tag, ['td', 'th', 'tr', 'caption'], true) && $lname === 'align' && preg_match('/^(left|right|center|justify)$/i', $value)) {
                $keep = true;
            } elseif (in_array($tag, ['td', 'th', 'tr'], true) && $lname === 'valign' && preg_match('/^(top|middle|bottom|baseline)$/i', $value)) {
                $keep = true;
            } elseif (in_array($tag, ['table', 'td', 'th'], true) && $lname === 'width' && preg_match('/^\d{1,4}(%|px)?$/i', $value)) {
                $keep = true;
            }
            if (!$keep) {
                $child->removeAttribute($name);
            }
        }

        if ($tag === 'a') {
            if ($entryId !== null) {
                $child->setAttribute('data-entry-id', $entryId);
                $child->setAttribute('class', 'adv-entry-link');
                $child->setAttribute('href', '#');
                $child->setAttribute('contenteditable', 'false');
                $child->removeAttribute('rel');
                $child->removeAttribute('target');
            } else {
                if ($child->getAttribute('class') === 'adv-entry-link') {
                    $child->removeAttribute('class');
                }
                $child->setAttribute('rel', 'noopener noreferrer');
                $child->setAttribute('target', '_blank');
            }
        }

        if ($tag === 'span') {
            if ($rollExpr !== null) {
                while ($child->firstChild) {
                    $child->removeChild($child->firstChild);
                }
                $child->appendChild($child->ownerDocument->createTextNode($rollExpr));
                $child->setAttribute('class', 'adv-roll');
                $child->setAttribute('data-roll', $rollExpr);
                $child->setAttribute('contenteditable', 'false');
                $child->removeAttribute('style');
            } elseif ($tableLabel !== null) {
                while ($child->firstChild) {
                    $child->removeChild($child->firstChild);
                }
                $child->appendChild($child->ownerDocument->createTextNode($tableLabel));
                $child->setAttribute('class', 'adv-table');
                $child->setAttribute('contenteditable', 'false');
                $child->removeAttribute('style');
                if ($tableId !== '') {
                    $child->setAttribute('data-table-id', $tableId);
                } else {
                    $child->removeAttribute('data-table-id');
                }
                if ($tableWidget !== '') {
                    $child->setAttribute('data-widget', $tableWidget);
                } else {
                    $child->removeAttribute('data-widget');
                }
            } elseif ($child->getAttribute('class') === 'adv-roll' || $child->getAttribute('class') === 'adv-table') {
                $child->removeAttribute('class');
            }
        }

        if ($tag === 'img' && $imagePath !== null) {
            $type = strtolower((string)$child->getAttribute('data-asset-type'));
            if (!in_array($type, ['map', 'token', 'background'], true)) {
                $type = strpos($imagePath, 'tokens/') !== false ? 'token' : (strpos($imagePath, 'backgrounds/') !== false ? 'background' : 'map');
            }
            $child->setAttribute('class', 'adv-ref');
            $child->setAttribute('src', $imagePath);
            $child->setAttribute('data-src', $imagePath);
            $child->setAttribute('data-asset-type', $type);
            $child->setAttribute('contenteditable', 'false');
            $child->removeAttribute('width');
            $child->removeAttribute('height');
        } elseif ($tag === 'img' && $child->getAttribute('class') === 'adv-ref') {
            $child->removeAttribute('class');
        }
    }
}

function vtt2SanitizeHtml($html)
{
    $html = (string)$html;
    if (trim($html) === '') {
        return '';
    }
    if (strlen($html) > 200000) {
        throw new Vtt2Error('Tresc HTML jest za duza', 413);
    }
    if (!class_exists('DOMDocument')) {
        return htmlspecialchars(strip_tags($html), ENT_QUOTES, 'UTF-8');
    }
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8" ?><div id="vtt-root">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
    libxml_clear_errors();
    $root = $doc->getElementById('vtt-root');
    if (!$root) {
        return '';
    }
    vtt2SanitizeNode($root);
    $out = '';
    foreach ($root->childNodes as $child) {
        $out .= $doc->saveHTML($child);
    }
    return $out;
}

// ---------------------------------------------------------------- kosci

function vtt2RollFormula($formula)
{
    $f = preg_replace('/\s+/', '', strtolower((string)$formula));
    if ($f === '' || strlen($f) > 120) {
        throw new Vtt2Error('Nieprawidlowa formula');
    }
    if (!preg_match('/^([+-]?(\d*d\d+|\d+))+$/', $f)) {
        throw new Vtt2Error('Nieprawidlowa formula');
    }
    preg_match_all('/([+-]?)(?:(\d*)d(\d+)|(\d+))/', $f, $terms, PREG_SET_ORDER);
    $total = 0;
    $dice = 0;
    $parts = [];
    foreach ($terms as $t) {
        $sign = $t[1] === '-' ? -1 : 1;
        if (isset($t[4]) && $t[4] !== '') {
            $total += $sign * (int)$t[4];
            $parts[] = ['sign' => $sign, 'const' => (int)$t[4]];
            continue;
        }
        $n = $t[2] === '' ? 1 : (int)$t[2];
        $d = (int)$t[3];
        $dice += $n;
        if ($n < 1 || $d < 2 || $d > 1000 || $dice > 100) {
            throw new Vtt2Error('Za duzo kosci albo zly rozmiar');
        }
        $rolls = [];
        for ($i = 0; $i < $n; $i++) {
            $rolls[] = random_int(1, $d);
        }
        $total += $sign * array_sum($rolls);
        $parts[] = ['sign' => $sign, 'n' => $n, 'd' => $d, 'rolls' => $rolls];
    }
    return ['formula' => $f, 'parts' => $parts, 'total' => $total];
}

// ---------------------------------------------------------------- operacje na stanie

function vtt2CleanKey($key)
{
    if (!is_string($key) || !preg_match('/^[A-Za-z0-9_.:\-]{1,64}$/', $key)) {
        throw new Vtt2Error('Nieprawidlowy klucz danych');
    }
    return $key;
}

function vtt2ValidateGrid($grid, $layout)
{
    if (!is_array($grid)) {
        throw new Vtt2Error('Brak pozycji');
    }
    $c = (int)($grid['c'] ?? 0);
    $r = (int)($grid['r'] ?? 0);
    $w = (int)($grid['w'] ?? 0);
    $h = (int)($grid['h'] ?? 0);
    if ($c < 1 || $r < 1 || $w < 1 || $h < 1 || $w > VTT2_GRID_MAX_COLS || $h > VTT2_GRID_MAX_ROWS
        || $c + $w - 1 > $layout['cols'] || $r + $h - 1 > $layout['rows']) {
        throw new Vtt2Error('Pozycja poza siatka');
    }
    return ['c' => $c, 'r' => $r, 'w' => $w, 'h' => $h];
}

/** Pozycja własnego widgetu gracza: jego pulpit, nie wspólna siatka stołu. */
function vtt2ValidateOwnGrid($grid, $layout)
{
    if (!is_array($grid)) {
        throw new Vtt2Error('Brak pozycji');
    }
    $c = (int)($grid['c'] ?? 0);
    $r = (int)($grid['r'] ?? 0);
    $w = (int)($grid['w'] ?? 0);
    $h = (int)($grid['h'] ?? 0);
    unset($layout);
    if ($c < 1 || $r < 1 || $w < VTT2_MIN_W || $h < VTT2_MIN_H
        || $c + $w - 1 > VTT2_GRID_MAX_COLS || $r + $h - 1 > VTT2_GRID_MAX_ROWS) {
        throw new Vtt2Error('Pozycja poza siatka');
    }
    return ['c' => $c, 'r' => $r, 'w' => $w, 'h' => $h];
}

function vtt2FindPreset(&$state, $id)
{
    foreach ($state['presets'] as $i => $p) {
        if ($p['id'] === $id) {
            return $i;
        }
    }
    return -1;
}

/** Przycina pozycje do siatki (rozmiar i polozenie). */
function vtt2ClampGrid($g, $cols, $rows)
{
    $w = max(1, min($cols, (int)($g['w'] ?? 1)));
    $h = max(1, min($rows, (int)($g['h'] ?? 1)));
    $c = max(1, min($cols - $w + 1, (int)($g['c'] ?? 1)));
    $r = max(1, min($rows - $h + 1, (int)($g['r'] ?? 1)));
    return ['c' => $c, 'r' => $r, 'w' => $w, 'h' => $h];
}

function vtt2GridOverlaps($a, $b)
{
    return $a['c'] < $b['c'] + $b['w'] && $b['c'] < $a['c'] + $a['w']
        && $a['r'] < $b['r'] + $b['h'] && $b['r'] < $a['r'] + $a['h'];
}

function vtt2SpotFree($state, $cand)
{
    foreach ($state['widgets'] as $other) {
        // prywatne widgety graczy nie leza na stole MG; udostepnione juz tak
        if (!empty($other['shelf'])) {
            continue;
        }
        if ((string)($other['owner'] ?? '') !== '' && (string)($other['share'] ?? '') === '') {
            continue;
        }
        if (vtt2GridOverlaps($cand, $other['grid'])) {
            return false;
        }
    }
    return true;
}

/**
 * Pierwszy prostokąt z marginesem $gap od krawędzi ($cols × $rowLimit) i od zajętych kratek.
 * $isFree($cand) mówi, czy ten prostokąt (już w ramce marginesu) nie styka się z innymi.
 */
function vtt2FindGappedSpot($w, $h, $cols, $rowLimit, $gap, callable $isFree)
{
    $cols = max(1, (int)$cols);
    $rowLimit = max(1, (int)$rowLimit);
    $gap = max(0, (int)$gap);
    $innerW = $cols - 2 * $gap;
    $innerH = $rowLimit - 2 * $gap;
    if ($innerW < VTT2_MIN_W || $innerH < VTT2_MIN_H) {
        return null;
    }
    $width = max(VTT2_MIN_W, min((int)$w, $innerW));
    $height = max(VTT2_MIN_H, min((int)$h, $innerH));
    $cHi = $cols - $gap;
    $rHi = $rowLimit - $gap;
    for ($r = 1 + $gap; $r + $height - 1 <= $rHi; $r++) {
        for ($c = 1 + $gap; $c + $width - 1 <= $cHi; $c++) {
            $cand = ['c' => $c, 'r' => $r, 'w' => $width, 'h' => $height];
            if ($isFree($cand)) {
                return $cand;
            }
        }
    }
    return null;
}

function vtt2GapZone($rect, $gap)
{
    return [
        'c' => $rect['c'] - $gap,
        'r' => $rect['r'] - $gap,
        'w' => $rect['w'] + 2 * $gap,
        'h' => $rect['h'] + 2 * $gap,
    ];
}

/** Wolne miejsce wsrod widgetow jednego gracza (tylko gdy klient nie podal pozycji). Nie rusza wspolnej siatki. */
function vtt2FindOwnSpot($state, $pid, $w, $h)
{
    $taken = [];
    foreach ($state['widgets'] as $other) {
        if (vtt2WidgetOwnedBy($other, $pid)) {
            $taken[] = $other['grid'];
        }
    }
    $found = vtt2FindGappedSpot($w, $h, VTT2_GRID_MAX_COLS, VTT2_GRID_MAX_ROWS, VTT2_PLACE_GAP, function ($cand) use ($taken) {
        foreach ($taken as $g) {
            if (is_array($g) && vtt2GridOverlaps(vtt2GapZone($g, VTT2_PLACE_GAP), $cand)) {
                return false;
            }
        }
        return true;
    });
    if (!$found) {
        throw new Vtt2Error('Brak miejsca');
    }
    return $found;
}

/**
 * Wolne miejsce: najpierw w prawo (także w kolumnach widocznych na ekranie),
 * wiersze dopiero gdy w tej szerokości nie ma prostokąta.
 * Zostawia jedną kratkę od krawędzi siatki i od innych okien.
 *
 * @param int|null $maxCols Ile kolumn wolno użyć (widok MG). Null = tylko zapisane layout.cols.
 */
function vtt2FindFreeSpot(&$state, $w, $h, $maxCols = null)
{
    $layoutCols = (int)$state['layout']['cols'];
    $cap = $layoutCols;
    if ($maxCols !== null) {
        $cap = max($layoutCols, min(VTT2_GRID_MAX_COLS, (int)$maxCols));
    }
    $rows = (int)$state['layout']['rows'];
    $isFree = function ($cand) use ($state) {
        return vtt2SpotFree($state, vtt2GapZone($cand, VTT2_PLACE_GAP));
    };
    $found = vtt2FindGappedSpot($w, $h, $cap, $rows, VTT2_PLACE_GAP, $isFree);
    if (!$found) {
        $found = vtt2FindGappedSpot($w, $h, $cap, VTT2_GRID_MAX_ROWS, VTT2_PLACE_GAP, $isFree);
    }
    if (!$found) {
        throw new Vtt2Error('Brak miejsca');
    }
    $needCols = $found['c'] + $found['w'] - 1;
    $needRows = $found['r'] + $found['h'] - 1;
    if ($needCols > (int)$state['layout']['cols']) {
        $state['layout']['cols'] = min(VTT2_GRID_MAX_COLS, $needCols);
    }
    if ($needRows > (int)$state['layout']['rows']) {
        $state['layout']['rows'] = min(VTT2_GRID_MAX_ROWS, $needRows);
    }
    return $found;
}

function vtt2SlugAlias($text, $state, $ignoreId = null)
{
    $slug = strtolower(preg_replace('/[^a-z0-9_-]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', (string)$text) ?: (string)$text));
    $slug = trim($slug, '-');
    if ($slug === '') {
        $slug = 'widget';
    }
    $slug = substr($slug, 0, 28);
    $candidate = $slug;
    $n = 2;
    while (true) {
        $taken = false;
        foreach ($state['widgets'] as $w) {
            if ($w['alias'] === $candidate && $w['id'] !== $ignoreId) {
                $taken = true;
                break;
            }
        }
        if (!$taken) {
            return $candidate;
        }
        $candidate = $slug . '-' . $n++;
    }
}

function vtt2LooseEqual($a, $b)
{
    return json_encode($a) === json_encode($b) || $a == $b;
}

/** $owns: zapis we własnym widgecie gracza, gdzie gracz jest gospodarzem (klucze gm: i inbox: jak u MG). */
function vtt2RequireKeyPerm($key, $mode, $isGm, $cid, $owns = false)
{
    $info = vtt2KeyScope($key);
    $manager = $isGm || $owns;
    if ($info['scope'] === 'gm' && !$manager) {
        throw new Vtt2Error('Tylko MG', 403);
    }
    if ($info['scope'] === 'inbox') {
        if ($mode !== 'push' && !$manager) {
            throw new Vtt2Error('Tylko MG', 403);
        }
    } elseif ($info['scope'] === 'priv') {
        if (!$isGm && $info['owner'] !== $cid) {
            throw new Vtt2Error('Brak uprawnien do klucza', 403);
        }
    }
}

function vtt2ApplyOp(&$state, $op, $isGm, $name, $cid = '', $asPid = null)
{
    $type = $op['op'] ?? '';
    if (in_array($type, ['layout', 'preset-save', 'preset-rename', 'preset-apply', 'preset-delete'], true) && !$isGm) {
        throw new Vtt2Error('Tylko MG', 403);
    }

    switch ($type) {
        case 'add':
            $src = (string)($op['src'] ?? '');
            if (vtt2SrcDisabled($src)) {
                throw new Vtt2Error('Ten widget jest wylaczony', 403);
            }
            // Gracz dodaje wlasny widget (owner = jego pid). MG na stole gracza (`as`) robi to samo.
            // MG na wlasnym stole dodaje widget stolu.
            $forPid = ($isGm && is_string($asPid) && $asPid !== '') ? $asPid : '';
            $isOwn = !$isGm || $forPid !== '';
            $ownerPid = '';
            if ($isOwn) {
                $ownerPid = $forPid !== '' ? $forPid : (string)$cid;
                if (!vtt2ValidPid($ownerPid)) {
                    throw new Vtt2Error('Brak profilu gracza', 403);
                }
                if (!preg_match('#^(?:builtin:[A-Za-z0-9_-]{1,60}\.html|file:widgets/[^/]+\.html)$#', $src)) {
                    throw new Vtt2Error('Tego widgetu nie mozna dodac', 403);
                }
            }
            $path = vtt2ResolveWidgetSrc($src);
            $html = vtt2ReadManifestSource($path);
            $fallbackName = pathinfo($path, PATHINFO_FILENAME);
            $manifest = vtt2NormalizeManifest(vtt2ParseManifest($html), $fallbackName, strpos($src, 'builtin:') === 0);
            if ($isOwn && $manifest['gm_only']) {
                throw new Vtt2Error('Ten widget moze dodac tylko MG', 403);
            }
            $inScope = 0;
            foreach ($state['widgets'] as $w) {
                if ((string)($w['owner'] ?? '') !== $ownerPid) {
                    continue;
                }
                $inScope++;
                if ($manifest['singleton'] && $w['src'] === $src) {
                    throw new Vtt2Error('Ten widget moze wystapic tylko raz', 409);
                }
            }
            if ($inScope >= ($isOwn ? 20 : 60)) {
                throw new Vtt2Error('Za duzo widgetow');
            }
            if ($isOwn) {
                $grid = isset($op['grid'])
                    ? vtt2ValidateOwnGrid($op['grid'], $state['layout'])
                    : vtt2FindOwnSpot($state, $ownerPid, $manifest['size'][0], $manifest['size'][1]);
            } else {
                $maxCols = isset($op['maxCols']) ? max(1, min(VTT2_GRID_MAX_COLS, (int)$op['maxCols'])) : null;
                $grid = isset($op['grid'])
                    ? vtt2ValidateGrid($op['grid'], $state['layout'])
                    : vtt2FindFreeSpot($state, $manifest['size'][0], $manifest['size'][1], $maxCols);
            }
            $title = isset($op['title']) && is_string($op['title']) && trim($op['title']) !== ''
                ? mb_substr(trim($op['title']), 0, 60) : $manifest['name'];
            $alias = $isGm && isset($op['alias']) && is_string($op['alias']) && preg_match('/^[a-z0-9_-]{1,32}$/', $op['alias'])
                ? $op['alias'] : $title;
            $id = 'w' . $state['nextId']++;
            $state['widgets'][] = [
                'id' => $id,
                'src' => $src,
                'alias' => vtt2SlugAlias($alias, $state),
                'title' => $title,
                'grid' => $grid,
                'visible' => $isOwn ? true : !empty($op['visible']),
                'editable' => $isOwn,
                'shelf' => false,
                'gv' => 0,
                'owner' => $ownerPid,
                'share' => '',
                'manifest' => $manifest,
                'data' => new stdClass(),
            ];
            return ['id' => $id];

        case 'remove':
            $i = vtt2FindWidget($state, (string)($op['id'] ?? ''));
            if ($i < 0) {
                throw new Vtt2Error('Brak widgetu', 404);
            }
            if (!$isGm) {
                vtt2RequireOwnWidget($state['widgets'][$i], $cid);
            }
            $removedId = $state['widgets'][$i]['id'];
            array_splice($state['widgets'], $i, 1);
            if (!empty($state['banner']) && ($state['banner']['scope'] ?? '') === $removedId) {
                $state['banner'] = null;
            }
            return null;

        case 'update':
            $i = vtt2FindWidget($state, (string)($op['id'] ?? ''));
            if ($i < 0) {
                throw new Vtt2Error('Brak widgetu', 404);
            }
            $set = isset($op['set']) && is_array($op['set']) ? $op['set'] : [];
            if (!$isGm) {
                // gracz zmienia tylko tytul swojego widgetu: oko, kłódka, alias, półka i siatka zostają przy MG
                vtt2RequireOwnWidget($state['widgets'][$i], $cid);
                if (array_diff(array_keys($set), ['title']) !== []) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
            }
            $w = &$state['widgets'][$i];
            $isOwnedWidget = (string)($w['owner'] ?? '') !== '';
            if (isset($set['title']) && is_string($set['title'])) {
                $w['title'] = mb_substr(trim($set['title']), 0, 60);
            }
            if (isset($set['alias'])) {
                if (!is_string($set['alias']) || !preg_match('/^[a-z0-9_-]{1,32}$/', $set['alias'])) {
                    throw new Vtt2Error('Nieprawidlowy alias');
                }
                foreach ($state['widgets'] as $other) {
                    if ($other['alias'] === $set['alias'] && $other['id'] !== $w['id']) {
                        throw new Vtt2Error('Alias jest zajety', 409);
                    }
                }
                $w['alias'] = $set['alias'];
            }
            if (isset($set['grid'])) {
                // prywatny widget gracza ma wlasna siatke; udostepniony lezy juz na wspolnej siatce stolu
                if ($isOwnedWidget && (string)($w['share'] ?? '') === '') {
                    $w['grid'] = vtt2ValidateOwnGrid($set['grid'], $state['layout']);
                } else {
                    $newGrid = vtt2ValidateGrid($set['grid'], $state['layout']);
                    if ($newGrid !== $w['grid']) {
                        $w['gv'] = (int)($w['gv'] ?? 0) + 1;
                    }
                    $w['grid'] = $newGrid;
                }
            }
            if (array_key_exists('shelf', $set)) {
                $w['shelf'] = (bool)$set['shelf'];
            }
            if (array_key_exists('visible', $set)) {
                $w['visible'] = (bool)$set['visible'];
            }
            if (array_key_exists('editable', $set)) {
                $w['editable'] = (bool)$set['editable'];
            }
            unset($w);
            return null;

        case 'share':
            // Udostepnienie wlasnego widgetu: 'gm' ląduje na stole MG, 'all' u wszystkich, '' znowu prywatny.
            // Zgoda nie jest wymagana w druga strone: MG moze zmienic albo cofnac udostepnienie zawsze.
            $i = vtt2FindWidget($state, (string)($op['id'] ?? ''));
            if ($i < 0) {
                throw new Vtt2Error('Brak widgetu', 404);
            }
            $w = &$state['widgets'][$i];
            $owner = (string)($w['owner'] ?? '');
            if ($owner === '') {
                throw new Vtt2Error('Udostepniac mozna tylko wlasne widgety', 400);
            }
            if (!$isGm && $owner !== (string)$cid) {
                throw new Vtt2Error('Brak widgetu', 404);
            }
            $mode = isset($op['mode']) && is_string($op['mode']) ? $op['mode'] : '';
            if (!in_array($mode, ['', 'gm', 'all'], true)) {
                throw new Vtt2Error('Nieprawidlowy tryb udostepnienia');
            }
            $wasShared = (string)($w['share'] ?? '') !== '';
            $w['share'] = $mode;
            if ($mode !== '' && !$wasShared) {
                // widget wchodzi na wspolna siatke: pierwsze wolne miejsce u MG, moze dolożyć wiersze
                $w['grid'] = vtt2FindFreeSpot($state, (int)$w['grid']['w'], (int)$w['grid']['h']);
            }
            unset($w);
            return null;

        case 'layout':
            $cols = max(1, min(VTT2_GRID_MAX_COLS, (int)($op['cols'] ?? $state['layout']['cols'])));
            $rows = max(1, min(VTT2_GRID_MAX_ROWS, (int)($op['rows'] ?? $state['layout']['rows'])));
            foreach ($state['widgets'] as $w) {
                // prywatne widgety graczy i półka nie trzymają szerokości wspólnej siatki
                if (!empty($w['shelf'])) {
                    continue;
                }
                if ((string)($w['owner'] ?? '') !== '' && (string)($w['share'] ?? '') === '') {
                    continue;
                }
                if ($w['grid']['c'] + $w['grid']['w'] - 1 > $cols || $w['grid']['r'] + $w['grid']['h'] - 1 > $rows) {
                    throw new Vtt2Error('Siatka za mala dla istniejacych widgetow');
                }
            }
            $state['layout'] = ['cols' => $cols, 'rows' => $rows, 'v' => VTT2_LAYOUT_V];
            return null;

        case 'preset-save':
            $name = isset($op['name']) && is_string($op['name']) ? mb_substr(trim($op['name']), 0, 40) : '';
            $items = [];
            foreach ($state['widgets'] as $w) {
                if (!empty($w['shelf']) || (string)($w['owner'] ?? '') !== '') {
                    continue;
                }
                $items[] = [
                    'id' => $w['id'],
                    'grid' => $w['grid'],
                    'visible' => !empty($w['visible']),
                    'editable' => !empty($w['editable']),
                ];
            }
            if (isset($op['id'])) {
                $pi = vtt2FindPreset($state, (string)$op['id']);
                if ($pi < 0) {
                    throw new Vtt2Error('Brak ukladu', 404);
                }
                if ($name !== '') {
                    $state['presets'][$pi]['name'] = $name;
                }
                $state['presets'][$pi]['cols'] = $state['layout']['cols'];
                $state['presets'][$pi]['rows'] = $state['layout']['rows'];
                $state['presets'][$pi]['items'] = $items;
                $presetId = $state['presets'][$pi]['id'];
            } else {
                if (count($state['presets']) >= VTT2_MAX_PRESETS) {
                    throw new Vtt2Error('Za duzo ukladow');
                }
                $state['presetSeq'] = (int)$state['presetSeq'] + 1;
                $presetId = 'p' . $state['presetSeq'];
                $state['presets'][] = [
                    'id' => $presetId,
                    'name' => $name !== '' ? $name : 'Uklad ' . $state['presetSeq'],
                    'cols' => $state['layout']['cols'],
                    'rows' => $state['layout']['rows'],
                    'items' => $items,
                ];
            }
            $state['activePreset'] = $presetId;
            return ['id' => $presetId];

        case 'preset-rename':
            $pi = vtt2FindPreset($state, (string)($op['id'] ?? ''));
            if ($pi < 0) {
                throw new Vtt2Error('Brak ukladu', 404);
            }
            $name = isset($op['name']) && is_string($op['name']) ? mb_substr(trim($op['name']), 0, 40) : '';
            if ($name === '') {
                throw new Vtt2Error('Pusta nazwa');
            }
            $state['presets'][$pi]['name'] = $name;
            return null;

        case 'preset-delete':
            $pi = vtt2FindPreset($state, (string)($op['id'] ?? ''));
            if ($pi < 0) {
                throw new Vtt2Error('Brak ukladu', 404);
            }
            array_splice($state['presets'], $pi, 1);
            if ($state['activePreset'] === ($op['id'] ?? null)) {
                $state['activePreset'] = null;
            }
            return null;

        case 'preset-apply':
            $pi = vtt2FindPreset($state, (string)($op['id'] ?? ''));
            if ($pi < 0) {
                throw new Vtt2Error('Brak ukladu', 404);
            }
            $preset = $state['presets'][$pi];
            $cols = max(1, min(VTT2_GRID_MAX_COLS, (int)$preset['cols']));
            $rows = max(1, min(VTT2_GRID_MAX_ROWS, (int)$preset['rows']));
            $state['layout'] = ['cols' => $cols, 'rows' => $rows, 'v' => VTT2_LAYOUT_V];
            $byId = [];
            foreach ($preset['items'] as $item) {
                $byId[$item['id']] = $item;
            }
            foreach ($state['widgets'] as $wi => $w) {
                if ((string)($w['owner'] ?? '') !== '') {
                    // udostepniony lezy na wspolnej siatce: tylko przyciecie do nowego rozmiaru, bez okna i półki
                    if ((string)($w['share'] ?? '') !== '') {
                        $state['widgets'][$wi]['grid'] = vtt2ClampGrid($w['grid'], $cols, $rows);
                    }
                    continue;
                }
                if (isset($byId[$w['id']])) {
                    $item = $byId[$w['id']];
                    $state['widgets'][$wi]['grid'] = vtt2ClampGrid($item['grid'], $cols, $rows);
                    $state['widgets'][$wi]['visible'] = !empty($item['visible']);
                    $state['widgets'][$wi]['editable'] = !empty($item['editable']);
                    $state['widgets'][$wi]['shelf'] = false;
                } else {
                    $state['widgets'][$wi]['grid'] = vtt2ClampGrid($w['grid'], $cols, $rows);
                    $state['widgets'][$wi]['shelf'] = true;
                }
                $state['widgets'][$wi]['gv'] = (int)($w['gv'] ?? 0) + 1;
            }
            $state['activePreset'] = $preset['id'];
            return null;

        case 'data':
            $i = vtt2FindWidget($state, (string)($op['id'] ?? ''));
            if ($i < 0) {
                throw new Vtt2Error('Brak widgetu', 404);
            }
            $w = &$state['widgets'][$i];
            // wlasny widget: wlasciciel pisze zawsze (kłódka go nie dotyczy), inni gracze nigdy
            // (nawet udostepnionego). Widget stolu: widoczny i odblokowany. MG pisze wszedzie.
            $owns = vtt2WidgetOwnedBy($w, $cid);
            if (!$isGm) {
                if ((string)($w['owner'] ?? '') !== '') {
                    if (!$owns) {
                        if ((string)($w['share'] ?? '') === 'all') {
                            throw new Vtt2Error('Tylko wlasciciel moze edytowac ten widget', 403);
                        }
                        throw new Vtt2Error('Brak widgetu', 404);
                    }
                } elseif (empty($w['visible']) || !empty($w['shelf']) || empty($w['editable'])) {
                    throw new Vtt2Error('Widget jest zablokowany', 403);
                }
            }
            $data = (array)$w['data'];
            if (!empty($op['expect']) && is_array($op['expect'])) {
                foreach ($op['expect'] as $key => $expected) {
                    $key = vtt2CleanKey((string)$key);
                    vtt2RequireKeyPerm($key, 'expect', $isGm, $cid, $owns);
                    $current = array_key_exists($key, $data) ? $data[$key] : null;
                    if (!vtt2LooseEqual($current, $expected)) {
                        throw new Vtt2Error('Stan widgetu sie zmienil, sprobuj ponownie', 409);
                    }
                }
            }
            foreach ((array)($op['unset'] ?? []) as $rawKey) {
                if (($isGm || $owns) && is_string($rawKey) && preg_match('/^priv:\*(:[A-Za-z0-9_.:\-]{1,40})?$/', $rawKey, $wm)) {
                    $suffix = $wm[1] ?? '';
                    foreach (array_keys($data) as $existingKey) {
                        if (strpos($existingKey, 'priv:') === 0 && ($suffix === '' || substr($existingKey, -strlen($suffix)) === $suffix)) {
                            unset($data[$existingKey]);
                        }
                    }
                    continue;
                }
                $key = vtt2CleanKey((string)$rawKey);
                vtt2RequireKeyPerm($key, 'unset', $isGm, $cid, $owns);
                unset($data[$key]);
            }
            foreach ((array)($op['set'] ?? []) as $key => $value) {
                $key = vtt2CleanKey((string)$key);
                vtt2RequireKeyPerm($key, 'set', $isGm, $cid, $owns);
                if (is_string($value) && substr($key, -4) === 'Html') {
                    $value = vtt2SanitizeHtml($value);
                }
                $data[$key] = $value;
            }
            foreach ((array)($op['push'] ?? []) as $key => $spec) {
                $key = vtt2CleanKey((string)$key);
                vtt2RequireKeyPerm($key, 'push', $isGm, $cid, $owns);
                $val = is_array($spec) && array_key_exists('value', $spec) ? $spec['value'] : $spec;
                $limit = is_array($spec) && isset($spec['limit']) ? max(1, min(500, (int)$spec['limit'])) : 200;
                if (is_string($val) && substr($key, -4) === 'Html') {
                    $val = vtt2SanitizeHtml($val);
                }
                $arr = isset($data[$key]) && is_array($data[$key]) ? array_values($data[$key]) : [];
                $arr[] = $val;
                if (count($arr) > $limit) {
                    $arr = array_slice($arr, -$limit);
                }
                $data[$key] = $arr;
            }
            if (strlen((string)json_encode($data)) > VTT2_MAX_WIDGET_DATA_BYTES) {
                throw new Vtt2Error('Dane widgetu sa za duze', 413);
            }
            $w['data'] = $data === [] ? new stdClass() : $data;
            unset($w);
            return null;

        case 'emit':
            $topic = (string)($op['topic'] ?? '');
            if (!preg_match('/^[A-Za-z0-9_.:\-]{1,48}$/', $topic)) {
                throw new Vtt2Error('Nieprawidlowy temat zdarzenia');
            }
            $scope = isset($op['scope']) && is_string($op['scope']) ? $op['scope'] : null;
            if ($scope !== null) {
                $i = vtt2FindWidget($state, $scope);
                if ($i < 0 || !vtt2WidgetAccessible($state['widgets'][$i], $isGm, $cid)) {
                    throw new Vtt2Error('Brak widgetu', 404);
                }
            } elseif (!$isGm) {
                throw new Vtt2Error('Brak zakresu zdarzenia', 403);
            }
            $payload = $op['data'] ?? null;
            if (strlen((string)json_encode($payload)) > 4096) {
                throw new Vtt2Error('Zdarzenie jest za duze', 413);
            }
            $to = isset($op['to']) && is_string($op['to']) && preg_match('/^(?:@gm|[A-Za-z0-9_-]{1,32})$/', $op['to']) ? $op['to'] : null;
            $state['events'][] = [
                'id' => ++$state['eventSeq'],
                'ts' => time(),
                'topic' => $topic,
                'data' => $payload,
                'scope' => $scope,
                'to' => $to,
            ];
            if (count($state['events']) > 60) {
                $state['events'] = array_slice($state['events'], -60);
            }
            return null;

        case 'banner':
            $scope = (string)($op['scope'] ?? '');
            $i = vtt2FindWidget($state, $scope);
            if ($i < 0 || !vtt2WidgetAccessible($state['widgets'][$i], $isGm, $cid)) {
                throw new Vtt2Error('Brak widgetu', 404);
            }
            if ((string)($state['widgets'][$i]['owner'] ?? '') !== '') {
                // jeden baner na caly stol: wlasny widget gracza nie moze go ustawic ani zdjac
                throw new Vtt2Error('Baner tylko z widgetu stolu', 403);
            }
            $b = $op['banner'] ?? null;
            if ($b === null) {
                if (!$isGm && empty($state['widgets'][$i]['editable'])) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                $state['banner'] = null;
                return null;
            }
            if (!is_array($b)) {
                throw new Vtt2Error('Nieprawidlowy baner');
            }
            $tone = (string)($b['tone'] ?? 'calm');
            if (!in_array($tone, ['x', 'slow', 'ff', 'warn', 'info', 'calm'], true)) {
                $tone = 'calm';
            }
            $audience = ($b['audience'] ?? 'all') === 'gm' ? 'gm' : 'all';
            $state['bannerSeq'] = (int)($state['bannerSeq'] ?? 0) + 1;
            $state['banner'] = [
                'id' => 'b' . $state['bannerSeq'],
                'ts' => time(),
                'scope' => $scope,
                'kind' => mb_substr(preg_replace('/[^A-Za-z0-9_.:-]/', '', (string)($b['kind'] ?? 'notice')), 0, 32),
                'title' => mb_substr(trim((string)($b['title'] ?? '')), 0, 120),
                'text' => mb_substr(trim((string)($b['text'] ?? '')), 0, 500),
                'tone' => $tone,
                'pause' => !empty($b['pause']),
                'audience' => $audience,
            ];
            return null;
    }
    throw new Vtt2Error('Nieznana operacja');
}

// ---------------------------------------------------------------- akcje

function vtt2ReadBody()
{
    $raw = file_get_contents('php://input');
    $data = json_decode((string)$raw, true);
    return is_array($data) ? $data : [];
}

function vtt2RequirePost()
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        throw new Vtt2Error('Wymagany POST', 405);
    }
    if (($_SERVER['HTTP_X_VTT'] ?? '') !== '1') {
        throw new Vtt2Error('Brak naglowka X-VTT', 403);
    }
}

function vtt2Cleanup($rel)
{
    $path = vtt2FilePath($rel);
    if (is_dir($path)) {
        foreach (scandir($path) as $item) {
            if ($item !== '.' && $item !== '..') {
                vtt2Cleanup($rel . '/' . $item);
            }
        }
        @rmdir($path);
    } elseif (is_file($path)) {
        @unlink($path);
    }
}

function vtt2ListFiles($rel = '')
{
    $base = vtt2FilePath($rel);
    $out = [];
    if (!is_dir($base)) {
        return $out;
    }
    $items = scandir($base);
    sort($items, SORT_NATURAL | SORT_FLAG_CASE);
    foreach ($items as $item) {
        if ($item[0] === '.') {
            continue;
        }
        $itemRel = $rel === '' ? $item : $rel . '/' . $item;
        $full = $base . '/' . $item;
        if (is_dir($full)) {
            $out[] = ['path' => $itemRel, 'name' => $item, 'type' => 'dir'];
            $out = array_merge($out, vtt2ListFiles($itemRel));
        } else {
            $out[] = [
                'path' => $itemRel,
                'name' => $item,
                'type' => 'file',
                'ext' => vtt2ExtOf($item),
                'size' => filesize($full),
                'mtime' => filemtime($full),
            ];
        }
    }
    return $out;
}

function vtt2MimeFor($ext)
{
    $map = [
        'pdf' => 'application/pdf', 'html' => 'text/html; charset=utf-8', 'json' => 'application/json; charset=utf-8',
        'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp',
    ];
    return $map[$ext] ?? 'application/octet-stream';
}

function vtt2ServeFile($path, $ext)
{
    header('Content-Type: ' . vtt2MimeFor($ext));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=30');
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: inline');
    if ($ext === 'html' || $ext === 'json') {
        header("Content-Security-Policy: sandbox allow-scripts; default-src 'none'; img-src * data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'");
    }
    readfile($path);
    exit;
}

function vtt2HandleUpload()
{
    if (empty($_FILES['file']) || !is_array($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        throw new Vtt2Error('Wgranie pliku nie powiodlo sie (limit PHP albo brak pliku)');
    }
    $file = $_FILES['file'];
    if ($file['size'] > VTT2_MAX_UPLOAD_BYTES) {
        throw new Vtt2Error('Plik jest za duzy (max 20 MB)', 413);
    }
    $dir = vtt2SafeRel($_POST['dir'] ?? '', true);
    $name = vtt2CleanFileName($file['name']);
    $ext = vtt2ExtOf($name);
    $head = (string)file_get_contents($file['tmp_name'], false, null, 0, 16);
    if (in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp'], true)) {
        $info = @getimagesize($file['tmp_name']);
        if (!$info) {
            throw new Vtt2Error('To nie jest poprawny obraz');
        }
    } elseif ($ext === 'pdf') {
        if (strpos($head, '%PDF') !== 0) {
            throw new Vtt2Error('To nie jest poprawny PDF');
        }
    } elseif ($ext === 'json') {
        json_decode((string)file_get_contents($file['tmp_name']));
        if (json_last_error() !== JSON_ERROR_NONE) {
            throw new Vtt2Error('To nie jest poprawny JSON');
        }
    } elseif (strpos((string)file_get_contents($file['tmp_name']), "\0") !== false) {
        throw new Vtt2Error('To nie jest tekstowy plik HTML');
    }
    vtt2Ensure();
    $targetDir = vtt2FilePath($dir);
    if (!is_dir($targetDir) && !@mkdir($targetDir, 0775, true)) {
        throw new Vtt2Error('Nie mozna utworzyc katalogu', 500);
    }
    $target = $targetDir . '/' . $name;
    if (!move_uploaded_file($file['tmp_name'], $target)) {
        throw new Vtt2Error('Zapis pliku nie powiodl sie', 500);
    }
    return ($dir === '' ? '' : $dir . '/') . $name;
}

/** Gracz nie dostaje typow z `gm_only`. */
function vtt2ListWidgetCatalog($forGm = true)
{
    $out = [];
    foreach ((array)glob(VTT2_WIDGETS_DIR . '/*.html') as $path) {
        $html = vtt2ReadManifestSource($path);
        $manifest = vtt2NormalizeManifest(vtt2ParseManifest($html), pathinfo($path, PATHINFO_FILENAME), true);
        if (!$forGm && $manifest['gm_only']) {
            continue;
        }
        $src = 'builtin:' . basename($path);
        if (vtt2SrcDisabled($src)) {
            continue;
        }
        $out[] = [
            'src' => $src,
            'origin' => 'builtin',
            'manifest' => $manifest,
        ];
    }
    foreach ((array)glob(VTT2_FILES_DIR . '/widgets/*.html') as $path) {
        $html = vtt2ReadManifestSource($path);
        $manifest = vtt2NormalizeManifest(vtt2ParseManifest($html), pathinfo($path, PATHINFO_FILENAME), false);
        if (!$forGm && $manifest['gm_only']) {
            continue;
        }
        $src = 'file:widgets/' . basename($path);
        if (vtt2SrcDisabled($src)) {
            continue;
        }
        $out[] = [
            'src' => $src,
            'origin' => 'file',
            'manifest' => $manifest,
        ];
    }
    return $out;
}

/** Sekret stołu w data/, nie w state.json. Z niego wynika klucz obrazków dla ramek. */
function vtt2AssetSecret()
{
    vtt2Ensure();
    $path = VTT2_DATA_DIR . '/asset-secret';
    $fh = fopen($path, 'c+');
    if (!$fh) {
        throw new Vtt2Error('Brak klucza assetow', 500);
    }
    try {
        if (!flock($fh, LOCK_EX)) {
            throw new Vtt2Error('Brak klucza assetow', 500);
        }
        $raw = trim((string)stream_get_contents($fh));
        if (strlen($raw) < 32) {
            $raw = bin2hex(random_bytes(32));
            ftruncate($fh, 0);
            rewind($fh);
            fwrite($fh, $raw);
            fflush($fh);
        }
        return $raw;
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

function vtt2AssetKey()
{
    return hash_hmac('sha256', 'asset-file', vtt2AssetSecret());
}

function vtt2AssetKeyOk($given)
{
    if (!is_string($given) || strlen($given) !== 64 || !ctype_xdigit($given)) {
        return false;
    }
    return hash_equals(vtt2AssetKey(), $given);
}

// ---------------------------------------------------------------- profile graczy (data/profiles)

function vtt2WithFileLock($lockPath, callable $fn)
{
    $dir = dirname($lockPath);
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $lock = fopen($lockPath, 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        if ($lock) {
            fclose($lock);
        }
        throw new Vtt2Error('Nie mozna zablokowac pliku', 500);
    }
    try {
        return $fn();
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function vtt2WriteJsonAtomic($path, $json)
{
    $tmp = $path . '.tmp';
    if (file_put_contents($tmp, $json) === false || !@rename($tmp, $path)) {
        @unlink($tmp);
        throw new Vtt2Error('Zapis nie powiodl sie', 500);
    }
}

function vtt2ProfilePath($pid)
{
    if (!vtt2ValidPid($pid)) {
        throw new Vtt2Error('Nieprawidlowy profil');
    }
    return VTT2_PROFILES_DIR . '/' . $pid . '.json';
}

function vtt2ReadProfileIndex()
{
    if (!is_file(VTT2_PROFILES_INDEX)) {
        return [];
    }
    $decoded = json_decode((string)@file_get_contents(VTT2_PROFILES_INDEX), true);
    return is_array($decoded) ? $decoded : [];
}

function vtt2WriteProfileIndex($index)
{
    $json = json_encode($index, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new Vtt2Error('Indeks profili nie daje sie zapisac', 500);
    }
    vtt2WriteJsonAtomic(VTT2_PROFILES_INDEX, $json);
}

function vtt2ReadProfileFile($pid)
{
    $path = vtt2ProfilePath($pid);
    if (!is_file($path)) {
        return null;
    }
    $decoded = json_decode((string)@file_get_contents($path), true);
    return is_array($decoded) ? $decoded : null;
}

function vtt2ProfileIndexRow($doc)
{
    return [
        'name' => (string)($doc['name'] ?? ''),
        'gm' => !empty($doc['gm']),
        'rev' => (int)($doc['rev'] ?? 0),
        'updated' => (int)($doc['updated'] ?? time()),
    ];
}

function vtt2WriteProfileDoc($doc)
{
    $json = json_encode($doc, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new Vtt2Error('Profil nie daje sie zapisac', 500);
    }
    if (strlen($json) > VTT2_PROFILE_MAX_BYTES) {
        throw new Vtt2Error('Profil jest za duzy', 413);
    }
    vtt2WriteJsonAtomic(vtt2ProfilePath((string)$doc['pid']), $json);
}

function vtt2CleanUi($ui)
{
    if (!is_array($ui)) {
        $ui = [];
    }
    $min = [];
    if (isset($ui['min']) && is_array($ui['min'])) {
        $n = 0;
        foreach ($ui['min'] as $id => $on) {
            if ($n++ > 80) {
                break;
            }
            if (!is_string($id) || !preg_match('/^w\d{1,8}$/', $id) || !$on) {
                continue;
            }
            $min[$id] = true;
        }
    }
    $max = null;
    if (isset($ui['max']) && is_string($ui['max']) && preg_match('/^w\d{1,8}$/', $ui['max'])) {
        $max = $ui['max'];
    }
    $grid = [];
    if (isset($ui['grid']) && is_array($ui['grid'])) {
        $n = 0;
        foreach ($ui['grid'] as $id => $entry) {
            if ($n++ > 80) {
                break;
            }
            if (!is_string($id) || !preg_match('/^w\d{1,8}$/', $id) || !is_array($entry)) {
                continue;
            }
            $g = isset($entry['grid']) && is_array($entry['grid']) ? $entry['grid'] : null;
            if ($g === null) {
                continue;
            }
            $cell = [
                'c' => max(1, min(VTT2_GRID_MAX_COLS, (int)($g['c'] ?? 1))),
                'r' => max(1, min(VTT2_GRID_MAX_ROWS, (int)($g['r'] ?? 1))),
                'w' => max(1, min(VTT2_GRID_MAX_COLS, (int)($g['w'] ?? 1))),
                'h' => max(1, min(VTT2_GRID_MAX_ROWS, (int)($g['h'] ?? 1))),
            ];
            $grid[$id] = [
                'grid' => $cell,
                'gv' => max(0, min(1000000, (int)($entry['gv'] ?? 0))),
            ];
        }
    }
    $uiV = (int)($ui['v'] ?? 0);
    if ($uiV < VTT2_LAYOUT_V) {
        foreach ($grid as $id => $entry) {
            $grid[$id]['grid'] = vtt2ScaleGrid($entry['grid']);
        }
        $uiV = VTT2_LAYOUT_V;
    }
    $z = [];
    if (isset($ui['z']) && is_array($ui['z'])) {
        $n = 0;
        foreach ($ui['z'] as $id => $level) {
            if ($n++ > 80) {
                break;
            }
            if (!is_string($id) || !preg_match('/^w\d{1,8}$/', $id)) {
                continue;
            }
            $z[$id] = max(1, min(1000000, (int)$level));
        }
    }
    return [
        'min' => $min === [] ? new stdClass() : $min,
        'max' => $max,
        'grid' => $grid === [] ? new stdClass() : $grid,
        'z' => $z === [] ? new stdClass() : $z,
        'v' => $uiV,
    ];
}

function vtt2CleanPdfs($list)
{
    if (!is_array($list)) {
        return [];
    }
    $out = [];
    foreach ($list as $item) {
        if (count($out) >= 40 || !is_array($item)) {
            continue;
        }
        $id = (string)($item['id'] ?? '');
        if (!preg_match('/^local_[A-Za-z0-9_]{6,48}$/', $id)) {
            continue;
        }
        $name = mb_substr(trim((string)($item['name'] ?? '')), 0, 120);
        if ($name === '') {
            continue;
        }
        $out[] = [
            'id' => $id,
            'name' => $name,
            'size' => max(0, min(200000000, (int)($item['size'] ?? 0))),
        ];
    }
    return $out;
}

function vtt2CleanPdfOpen($map)
{
    if (!is_array($map)) {
        return new stdClass();
    }
    $out = [];
    $n = 0;
    foreach ($map as $id => $entry) {
        if ($n++ > 40) {
            break;
        }
        if (!is_string($id) || !preg_match('/^w\d{1,8}$/', $id) || !is_array($entry)) {
            continue;
        }
        $source = (($entry['source'] ?? '') === 'local') ? 'local' : 'shared';
        $localId = (string)($entry['id'] ?? '');
        if ($source === 'local' && !preg_match('/^local_[A-Za-z0-9_]{6,48}$/', $localId)) {
            continue;
        }
        $row = ['source' => $source];
        if ($source === 'local') {
            $row['id'] = $localId;
        }
        $out[$id] = $row;
    }
    return $out === [] ? new stdClass() : $out;
}

function vtt2CleanProfileData($set, $prev)
{
    if (!is_array($set)) {
        throw new Vtt2Error('Brak danych profilu');
    }
    $data = is_array($prev) ? $prev : [];
    if (array_key_exists('ui', $set)) {
        $data['ui'] = vtt2CleanUi($set['ui']);
    }
    if (array_key_exists('pdfs', $set)) {
        $data['pdfs'] = vtt2CleanPdfs($set['pdfs']);
    }
    if (array_key_exists('pdfOpen', $set)) {
        $data['pdfOpen'] = vtt2CleanPdfOpen($set['pdfOpen']);
    }
    return $data;
}

function vtt2ProfileDataForClient($data)
{
    if (!is_array($data)) {
        return new stdClass();
    }
    if (isset($data['ui']) && is_array($data['ui'])) {
        foreach (['min', 'grid'] as $key) {
            if (!isset($data['ui'][$key]) || !is_array($data['ui'][$key])) {
                $data['ui'][$key] = new stdClass();
            } else {
                $data['ui'][$key] = (object)$data['ui'][$key];
            }
        }
    }
    if (isset($data['pdfs']) && is_array($data['pdfs'])) {
        $data['pdfs'] = array_values($data['pdfs']);
    }
    if (isset($data['pdfOpen']) && is_array($data['pdfOpen'])) {
        $data['pdfOpen'] = (object)$data['pdfOpen'];
    }
    return $data === [] ? new stdClass() : $data;
}

function vtt2ProfileClient($doc)
{
    return [
        'pid' => (string)($doc['pid'] ?? ''),
        'name' => (string)($doc['name'] ?? ''),
        'gm' => !empty($doc['gm']),
        'rev' => (int)($doc['rev'] ?? 0),
        'data' => vtt2ProfileDataForClient($doc['data'] ?? []),
    ];
}

function vtt2ProfileBlank($pid, $name, $gm)
{
    $now = time();
    return [
        'pid' => $pid,
        'name' => $name !== '' ? $name : $pid,
        'gm' => (bool)$gm,
        'rev' => 0,
        'created' => $now,
        'updated' => $now,
        'data' => new stdClass(),
    ];
}

/** Tworzy plik profilu przy pierwszym wejsciu, zeby MG zobaczyl zakladke. */
function vtt2PidOnline($pid)
{
    foreach (vtt2ReadPlayers() as $player) {
        if ((string)($player['id'] ?? '') === (string)$pid) {
            return true;
        }
    }
    return false;
}

/** MG usuwa nieaktywnego gracza: profil i jego widgety. Logowanie potem dostaje pusty profil. */
function vtt2RemovePlayer($pid)
{
    if (!vtt2ValidPid($pid)) {
        throw new Vtt2Error('Nieprawidlowy gracz');
    }
    if (vtt2PidOnline($pid)) {
        throw new Vtt2Error('Gracz jest aktywny', 409);
    }
    vtt2WithFileLock(VTT2_PROFILES_LOCK, function () use ($pid) {
        $doc = vtt2ReadProfileFile($pid);
        $index = vtt2ReadProfileIndex();
        $known = is_array($doc) || isset($index[$pid]);
        if (!$known) {
            throw new Vtt2Error('Brak gracza', 404);
        }
        if ((is_array($doc) && !empty($doc['gm'])) || (!empty($index[$pid]['gm']))) {
            throw new Vtt2Error('Nie mozna usunac MG', 403);
        }
        vtt2Mutate(function (&$state) use ($pid) {
            $keep = [];
            foreach ($state['widgets'] as $w) {
                if ((string)($w['owner'] ?? '') === $pid) {
                    continue;
                }
                $keep[] = $w;
            }
            $state['widgets'] = $keep;
            return null;
        });
        $path = vtt2ProfilePath($pid);
        if (is_file($path)) {
            @unlink($path);
        }
        unset($index[$pid]);
        vtt2WriteProfileIndex($index);
    });
}

function vtt2ProfileEnsure($auth)
{
    $pid = (string)($auth['pid'] ?? '');
    if (!vtt2ValidPid($pid)) {
        return;
    }
    $name = mb_substr(trim((string)($auth['name'] ?? '')), 0, 40);
    if ($name === '') {
        $name = $pid;
    }
    $gm = !empty($auth['gm']);
    vtt2WithFileLock(VTT2_PROFILES_LOCK, function () use ($pid, $name, $gm) {
        $doc = vtt2ReadProfileFile($pid);
        $index = vtt2ReadProfileIndex();
        if (!is_array($doc)) {
            $doc = vtt2ProfileBlank($pid, $name, $gm);
            vtt2WriteProfileDoc($doc);
            $index[$pid] = vtt2ProfileIndexRow($doc);
            vtt2WriteProfileIndex($index);
            return;
        }
        $changed = false;
        if ((string)($doc['name'] ?? '') !== $name) {
            $doc['name'] = $name;
            $changed = true;
        }
        if ((!empty($doc['gm'])) !== $gm) {
            $doc['gm'] = $gm;
            $changed = true;
        }
        if ($changed) {
            $doc['updated'] = time();
            vtt2WriteProfileDoc($doc);
        }
        $row = $index[$pid] ?? null;
        if ($changed || !is_array($row) || (int)($row['rev'] ?? -1) !== (int)($doc['rev'] ?? 0) || ($row['name'] ?? '') !== $name) {
            $index[$pid] = vtt2ProfileIndexRow($doc);
            vtt2WriteProfileIndex($index);
        }
    });
}

function vtt2ProfileSave($pid, $baseRev, $set, $createName, $createGm)
{
    return vtt2WithFileLock(VTT2_PROFILES_LOCK, function () use ($pid, $baseRev, $set, $createName, $createGm) {
        $doc = vtt2ReadProfileFile($pid);
        if (!is_array($doc)) {
            if ((int)$baseRev !== 0 || $createName === null) {
                throw new Vtt2Error('Brak profilu', 404);
            }
            $doc = vtt2ProfileBlank($pid, $createName, $createGm);
        }
        $rev = (int)($doc['rev'] ?? 0);
        if ((int)$baseRev !== $rev) {
            return ['conflict' => true, 'doc' => $doc];
        }
        $doc['data'] = vtt2CleanProfileData($set, $doc['data'] ?? []);
        $doc['rev'] = $rev + 1;
        $doc['updated'] = time();
        vtt2WriteProfileDoc($doc);
        $index = vtt2ReadProfileIndex();
        $index[$pid] = vtt2ProfileIndexRow($doc);
        vtt2WriteProfileIndex($index);
        return ['conflict' => false, 'doc' => $doc];
    });
}

function vtt2ProfileTabs($index, $selfPid, $online)
{
    $out = [];
    foreach ($index as $pid => $meta) {
        if (!vtt2ValidPid((string)$pid) || (string)$pid === $selfPid || !is_array($meta)) {
            continue;
        }
        $out[] = [
            'pid' => (string)$pid,
            'name' => (string)($meta['name'] ?? ''),
            'gm' => !empty($meta['gm']),
            'rev' => (int)($meta['rev'] ?? 0),
            'online' => !empty($online[(string)$pid]),
        ];
    }
    usort($out, function ($a, $b) {
        return strcasecmp($a['name'] !== '' ? $a['name'] : $a['pid'], $b['name'] !== '' ? $b['name'] : $b['pid']);
    });
    return $out;
}

/** MG moze prosic o widok gracza (?as=pid). Gracz nie. Wlasny pid tez nie zmienia widoku MG. */
function vtt2RequestedAs($auth)
{
    $as = (string)($_GET['as'] ?? '');
    if ($as === '' || empty($auth['gm']) || !vtt2ValidPid($as)) {
        return null;
    }
    if ($as === (string)($auth['pid'] ?? '')) {
        return null;
    }
    return $as;
}

function vtt2StateView($state, $auth)
{
    $as = vtt2RequestedAs($auth);
    if ($as !== null) {
        return vtt2View($state, false, $as);
    }
    return vtt2View($state, !empty($auth['gm']), (string)($auth['pid'] ?? ''));
}

function vtt2ResolveProfilePid($auth)
{
    $pid = (string)($_GET['pid'] ?? '');
    if ($pid === '') {
        $pid = (string)($auth['pid'] ?? '');
    }
    if (!vtt2ValidPid($pid)) {
        throw new Vtt2Error('Nieprawidlowy profil');
    }
    if ($pid !== (string)($auth['pid'] ?? '') && empty($auth['gm'])) {
        throw new Vtt2Error('Tylko MG', 403);
    }
    return $pid;
}

// ---------------------------------------------------------------- czat (data/chat, bez ruszania state.json)

function vtt2ChatMeta()
{
    if (!is_file(VTT2_CHAT_META)) {
        return ['seq' => 0, 'epoch' => 1];
    }
    $decoded = json_decode((string)@file_get_contents(VTT2_CHAT_META), true);
    if (!is_array($decoded)) {
        return ['seq' => 0, 'epoch' => 1];
    }
    return [
        'seq' => max(0, (int)($decoded['seq'] ?? 0)),
        'epoch' => max(1, (int)($decoded['epoch'] ?? 1)),
    ];
}

function vtt2ChatWriteMeta($meta)
{
    $json = json_encode([
        'seq' => (int)$meta['seq'],
        'epoch' => (int)$meta['epoch'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new Vtt2Error('Czat nie daje sie zapisac', 500);
    }
    vtt2WriteJsonAtomic(VTT2_CHAT_META, $json);
}

function vtt2ChatVisible($msg, $isGm, $pid)
{
    $to = (string)($msg['to'] ?? '');
    if ($to === '' || $to === 'all') {
        return true;
    }
    if ($isGm) {
        return true;
    }
    if ((string)($msg['from'] ?? '') === $pid) {
        return true;
    }
    return $to === $pid;
}

function vtt2ChatClient($msg)
{
    return [
        'seq' => (int)($msg['seq'] ?? 0),
        'ts' => (int)($msg['ts'] ?? 0),
        'from' => (string)($msg['from'] ?? ''),
        'name' => (string)($msg['name'] ?? ''),
        'role' => (($msg['role'] ?? '') === 'gm') ? 'gm' : 'player',
        'to' => (string)($msg['to'] ?? ''),
        'toName' => (string)($msg['toName'] ?? ''),
        'text' => (string)($msg['text'] ?? ''),
    ];
}

/**
 * Czyta plik od konca. $decide zwraca keep / skip / stop.
 * Wynik: rows od najnowszej, reason = limit | stop | eof.
 */
function vtt2ScanFileBackward($file, callable $decide, $limit)
{
    $limit = max(1, (int)$limit);
    $out = [];
    if (!is_file($file)) {
        return ['rows' => [], 'reason' => 'eof'];
    }
    $size = @filesize($file);
    if ($size === false || $size === 0) {
        return ['rows' => [], 'reason' => 'eof'];
    }
    $fh = fopen($file, 'rb');
    if (!$fh) {
        return ['rows' => [], 'reason' => 'eof'];
    }
    $pos = $size;
    $carry = '';
    $reason = 'eof';
    while ($pos > 0 && count($out) < $limit) {
        $read = (int)min(16384, $pos);
        $pos -= $read;
        fseek($fh, $pos);
        $data = (string)fread($fh, $read) . $carry;
        $parts = explode("\n", $data);
        if ($pos > 0) {
            $carry = array_shift($parts);
        } else {
            $carry = '';
        }
        for ($i = count($parts) - 1; $i >= 0; $i--) {
            $line = trim($parts[$i]);
            if ($line === '') {
                continue;
            }
            $msg = json_decode($line, true);
            if (!is_array($msg)) {
                continue;
            }
            $decision = $decide($msg);
            if ($decision === 'stop') {
                $reason = 'stop';
                break 2;
            }
            if ($decision === 'keep') {
                $out[] = $msg;
                if (count($out) >= $limit) {
                    $reason = 'limit';
                    break 2;
                }
            }
        }
    }
    fclose($fh);
    return ['rows' => $out, 'reason' => $reason];
}

function vtt2ChatCollect($after, $before, $limit, $isGm, $pid)
{
    $limit = max(1, min(200, (int)$limit));
    $decide = function ($msg) use ($after, $before, $isGm, $pid) {
        $seq = (int)($msg['seq'] ?? 0);
        if ($seq < 1) {
            return 'skip';
        }
        if ($after !== null && $seq <= $after) {
            return 'stop';
        }
        if ($before !== null && $seq >= $before) {
            return 'skip';
        }
        return vtt2ChatVisible($msg, $isGm, $pid) ? 'keep' : 'skip';
    };
    $rows = [];
    $reason = 'eof';
    foreach ([VTT2_CHAT_LOG, VTT2_CHAT_OLD] as $file) {
        $need = $limit - count($rows);
        if ($need < 1) {
            break;
        }
        $res = vtt2ScanFileBackward($file, $decide, $need);
        foreach ($res['rows'] as $row) {
            $rows[] = $row;
        }
        $reason = $res['reason'];
        if ($reason === 'stop' || $reason === 'limit') {
            break;
        }
    }
    $rows = array_reverse($rows);
    $gap = false;
    if ($after !== null) {
        if ($reason === 'limit') {
            $gap = true;
        } elseif ($reason === 'eof' && $rows !== [] && (int)$rows[0]['seq'] > $after + 1) {
            $gap = true;
        }
    }
    $messages = [];
    foreach ($rows as $row) {
        $messages[] = vtt2ChatClient($row);
    }
    return [
        'messages' => $messages,
        'gap' => $gap,
        'more' => $reason === 'limit',
    ];
}

function vtt2ChatAppend($msg)
{
    return vtt2WithFileLock(VTT2_CHAT_LOCK, function () use ($msg) {
        if (!is_dir(VTT2_CHAT_DIR)) {
            @mkdir(VTT2_CHAT_DIR, 0775, true);
        }
        if (is_file(VTT2_CHAT_LOG)) {
            $size = @filesize(VTT2_CHAT_LOG);
            if ($size !== false && $size >= VTT2_CHAT_MAX_BYTES) {
                if (is_file(VTT2_CHAT_OLD)) {
                    @unlink(VTT2_CHAT_OLD);
                }
                @rename(VTT2_CHAT_LOG, VTT2_CHAT_OLD);
            }
        }
        $meta = vtt2ChatMeta();
        $meta['seq'] = (int)$meta['seq'] + 1;
        $msg['seq'] = $meta['seq'];
        $line = json_encode($msg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($line === false) {
            throw new Vtt2Error('Wiadomosc nie daje sie zapisac', 500);
        }
        if (file_put_contents(VTT2_CHAT_LOG, $line . "\n", FILE_APPEND) === false) {
            throw new Vtt2Error('Zapis czatu nie powiodl sie', 500);
        }
        vtt2ChatWriteMeta($meta);
        $msg['epoch'] = (int)$meta['epoch'];
        return $msg;
    });
}

function vtt2ChatClear()
{
    return vtt2WithFileLock(VTT2_CHAT_LOCK, function () {
        $meta = vtt2ChatMeta();
        if (is_file(VTT2_CHAT_LOG)) {
            @unlink(VTT2_CHAT_LOG);
        }
        if (is_file(VTT2_CHAT_OLD)) {
            @unlink(VTT2_CHAT_OLD);
        }
        $meta['epoch'] = (int)$meta['epoch'] + 1;
        vtt2ChatWriteMeta($meta);
        return $meta;
    });
}

function vtt2ChatDelta($clientSeq, $clientEpoch, $isGm, $pid)
{
    $peek = vtt2ChatMeta();
    if ((int)$clientEpoch === (int)$peek['epoch'] && (int)$clientSeq >= (int)$peek['seq']) {
        return null;
    }
    return vtt2WithFileLock(VTT2_CHAT_LOCK, function () use ($clientSeq, $clientEpoch, $isGm, $pid) {
        $meta = vtt2ChatMeta();
        if ((int)$clientEpoch !== (int)$meta['epoch']) {
            $pack = vtt2ChatCollect(null, null, 50, $isGm, $pid);
            return [
                'seq' => (int)$meta['seq'],
                'epoch' => (int)$meta['epoch'],
                'reset' => true,
                'messages' => $pack['messages'],
                'more' => $pack['more'],
            ];
        }
        if ((int)$clientSeq >= (int)$meta['seq']) {
            return null;
        }
        $pack = vtt2ChatCollect((int)$clientSeq, null, 100, $isGm, $pid);
        return [
            'seq' => (int)$meta['seq'],
            'epoch' => (int)$meta['epoch'],
            'messages' => $pack['messages'],
            'gap' => $pack['gap'],
            'more' => $pack['more'],
        ];
    });
}

/**
 * Czat jest dostępny tylko przy widgecie z manifestem `chat`, który stoi na planszy.
 * Gracz musi go widzieć (odczyt) i mieć odblokowanego (zapis). MG ma dostęp zawsze, gdy widget stoi na planszy.
 */
function vtt2ChatAccess($state, $viewerGm, $needEdit)
{
    foreach ($state['widgets'] as $w) {
        // wlasny widget gracza nie otwiera dziennika stolu
        if (empty($w['manifest']['chat']) || !empty($w['shelf']) || (string)($w['owner'] ?? '') !== '') {
            continue;
        }
        if ($viewerGm) {
            return true;
        }
        if (empty($w['visible']) || ($needEdit && empty($w['editable']))) {
            continue;
        }
        return true;
    }
    return false;
}

function vtt2CheckExtras($auth, $players, $state)
{
    $as = vtt2RequestedAs($auth);
    $self = (string)($auth['pid'] ?? '');
    $profilePid = $as !== null ? $as : $self;
    $index = vtt2ReadProfileIndex();
    $extras = [
        'profile' => [
            'pid' => $profilePid,
            'rev' => (int)($index[$profilePid]['rev'] ?? 0),
        ],
    ];
    if (!empty($auth['gm'])) {
        $online = [];
        foreach ($players as $player) {
            if (!empty($player['id'])) {
                $online[(string)$player['id']] = true;
            }
        }
        $extras['profiles'] = vtt2ProfileTabs($index, $self, $online);
    }
    $seeAll = !empty($auth['gm']) && $as === null;
    if (isset($_GET['chat']) && vtt2ChatAccess($state, $seeAll, false)) {
        $delta = vtt2ChatDelta((int)$_GET['chat'], (int)($_GET['chatEpoch'] ?? 0), $seeAll, $profilePid);
        if ($delta !== null) {
            $extras['chat'] = $delta;
        }
    }
    return $extras;
}

function vtt2Dispatch()
{
    $action = (string)($_GET['action'] ?? '');
    try {
        $auth = vtt2Auth();
        if ($auth['authenticated']) {
            vtt2PersistLayoutMigration();
        }
        if ($action === 'auth') {
            vtt2Json([
                'success' => true,
                'authenticated' => $auth['authenticated'],
                'isGameMaster' => $auth['authenticated'] && $auth['gm'],
                'name' => $auth['name'],
                'cid' => $auth['cid'],
                'pid' => $auth['pid'],
                'dev' => vtt2IsDev(),
                'assetKey' => $auth['authenticated'] ? vtt2AssetKey() : '',
            ]);
        }
        if (!$auth['authenticated']) {
            $keyOk = $action === 'asset-file' && vtt2AssetKeyOk((string)($_GET['k'] ?? ''));
            if (!$keyOk) {
                vtt2Fail('Brak autoryzacji', 401);
            }
        }
        $isGm = $auth['gm'];

        switch ($action) {
            case 'set-name':
                // Imie jest tozsamoscia profilu (pid). Zmiana w trakcie sesji jest wylaczona.
                vtt2RequirePost();
                vtt2Json(['success' => true, 'name' => $auth['name'], 'pid' => $auth['pid'], 'players' => vtt2ReadPlayers()]);

            case 'state':
                vtt2Ensure();
                vtt2TouchPresence($auth);
                if (vtt2RequestedAs($auth) === null) {
                    vtt2ProfileEnsure($auth);
                }
                vtt2Json(['success' => true, 'state' => vtt2StateView(vtt2ReadState(), $auth)]);

            case 'check':
                $since = (int)($_GET['version'] ?? 0);
                vtt2TouchPresence($auth);
                $state = vtt2ReadState();
                $changed = (int)$state['version'] !== $since;
                $view = $changed ? vtt2StateView($state, $auth) : null;
                $players = $view !== null ? $view['players'] : vtt2ReadPlayers();
                $payload = [
                    'success' => true,
                    'changed' => $changed,
                    'version' => $changed ? (int)$state['version'] : $since,
                ];
                if ($changed) {
                    $payload['state'] = $view;
                } else {
                    $payload['players'] = $players;
                }
                foreach (vtt2CheckExtras($auth, $players, $state) as $extraKey => $extraVal) {
                    $payload[$extraKey] = $extraVal;
                }
                vtt2Json($payload);

            case 'patch':
                vtt2RequirePost();
                vtt2TouchPresence($auth);
                $body = vtt2ReadBody();
                $ops = $body['ops'] ?? null;
                if (!is_array($ops) || $ops === [] || count($ops) > VTT2_MAX_OPS) {
                    throw new Vtt2Error('Brak operacji');
                }
                $asPid = vtt2RequestedAs($auth);
                list($state, $results) = vtt2Mutate(function (&$state) use ($ops, $isGm, $auth, $asPid) {
                    $results = [];
                    foreach ($ops as $op) {
                        $results[] = vtt2ApplyOp($state, is_array($op) ? $op : [], $isGm, $auth['name'], (string)($auth['pid'] ?? ''), $asPid);
                    }
                    return $results;
                });
                vtt2Json(['success' => true, 'results' => $results, 'state' => vtt2StateView($state, $auth)]);

            case 'roll-clear':
                vtt2RequirePost();
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                vtt2TouchPresence($auth);
                list($state) = vtt2Mutate(function (&$state) {
                    $state['rolls'] = [];
                });
                vtt2Json(['success' => true, 'state' => vtt2StateView($state, $auth)]);

            case 'roll':
                vtt2RequirePost();
                vtt2TouchPresence($auth);
                $body = vtt2ReadBody();
                if (($body['type'] ?? '') === 'l5r') {
                    $dice = [];
                    foreach (array_slice((array)($body['dice'] ?? []), 0, 20) as $die) {
                        if (!is_array($die)) {
                            continue;
                        }
                        $dieType = (($die['type'] ?? '') === 'skill') ? 'skill' : 'ring';
                        $maxFace = $dieType === 'skill' ? 12 : 6;
                        $faceId = (int)($die['faceId'] ?? 0);
                        if ($faceId < 1 || $faceId > $maxFace) {
                            throw new Vtt2Error('Nieprawidlowa scianka');
                        }
                        $dice[] = [
                            'type' => $dieType,
                            'faceId' => $faceId,
                            'success' => max(0, min(5, (int)($die['success'] ?? 0))),
                            'opportunity' => max(0, min(5, (int)($die['opportunity'] ?? 0))),
                            'strife' => !empty($die['strife']),
                            'exploded' => !empty($die['exploded']),
                        ];
                    }
                    if ($dice === []) {
                        throw new Vtt2Error('Brak kosci');
                    }
                    $totalsIn = is_array($body['totals'] ?? null) ? $body['totals'] : [];
                    $totals = [
                        'success' => max(0, (int)($totalsIn['success'] ?? 0)),
                        'opportunity' => max(0, (int)($totalsIn['opportunity'] ?? 0)),
                        'strife' => max(0, (int)($totalsIn['strife'] ?? 0)),
                    ];
                    $label = mb_substr(trim((string)($body['label'] ?? '')), 0, 80);
                    $who = mb_substr(trim((string)($body['name'] ?? $auth['name'])), 0, 40);
                    list($state) = vtt2Mutate(function (&$state) use ($dice, $totals, $label, $who, $isGm) {
                        $state['rolls'][] = [
                            'id' => ++$state['rollSeq'],
                            'ts' => time(),
                            'type' => 'l5r',
                            'name' => $who !== '' ? $who : ($isGm ? 'MG' : 'Gracz'),
                            'label' => $label,
                            'dice' => $dice,
                            'totals' => $totals,
                        ];
                        if (count($state['rolls']) > 100) {
                            $state['rolls'] = array_slice($state['rolls'], -100);
                        }
                    });
                    vtt2Json(['success' => true, 'roll' => end($state['rolls']), 'state' => vtt2StateView($state, $auth)]);
                }
                if (($body['type'] ?? '') === 'fate') {
                    $count = (int)($body['count'] ?? 4);
                    if ($count < 1) {
                        $count = 1;
                    }
                    if ($count > 10) {
                        $count = 10;
                    }
                    $modifier = (int)($body['modifier'] ?? 0);
                    if ($modifier > 99) {
                        $modifier = 99;
                    }
                    if ($modifier < -99) {
                        $modifier = -99;
                    }
                    $faces = [1, 1, 0, 0, -1, -1];
                    $dice = [];
                    $sum = 0;
                    for ($i = 0; $i < $count; $i++) {
                        $value = $faces[random_int(0, 5)];
                        $dice[] = ['value' => $value];
                        $sum += $value;
                    }
                    $who = mb_substr(trim((string)($body['name'] ?? $auth['name'])), 0, 40);
                    $total = $sum + $modifier;
                    list($state) = vtt2Mutate(function (&$state) use ($dice, $modifier, $total, $who, $isGm) {
                        $state['rolls'][] = [
                            'id' => ++$state['rollSeq'],
                            'ts' => time(),
                            'type' => 'fate',
                            'name' => $who !== '' ? $who : ($isGm ? 'MG' : 'Gracz'),
                            'dice' => $dice,
                            'modifier' => $modifier,
                            'total' => $total,
                        ];
                        if (count($state['rolls']) > 100) {
                            $state['rolls'] = array_slice($state['rolls'], -100);
                        }
                    });
                    vtt2Json(['success' => true, 'roll' => end($state['rolls']), 'state' => vtt2StateView($state, $auth)]);
                }
                $roll = vtt2RollFormula($body['formula'] ?? '');
                $label = mb_substr(trim((string)($body['label'] ?? '')), 0, 80);
                $who = mb_substr(trim((string)($body['name'] ?? $auth['name'])), 0, 40);
                $check = in_array($body['check'] ?? '', ['lte', 'lt', 'gte', 'gt'], true) ? $body['check'] : null;
                $target = isset($body['target']) && is_numeric($body['target']) ? (float)$body['target'] : null;
                $success = null;
                if ($check !== null && $target !== null) {
                    $t = $roll['total'];
                    $success = $check === 'lte' ? $t <= $target : ($check === 'lt' ? $t < $target : ($check === 'gte' ? $t >= $target : $t > $target));
                }
                list($state) = vtt2Mutate(function (&$state) use ($roll, $label, $who, $check, $target, $success, $isGm) {
                    $state['rolls'][] = [
                        'id' => ++$state['rollSeq'],
                        'ts' => time(),
                        'name' => $who !== '' ? $who : ($isGm ? 'MG' : 'Gracz'),
                        'type' => 'standard',
                        'label' => $label,
                        'formula' => $roll['formula'],
                        'parts' => $roll['parts'],
                        'total' => $roll['total'],
                        'check' => $check,
                        'target' => $target,
                        'success' => $success,
                    ];
                    if (count($state['rolls']) > 100) {
                        $state['rolls'] = array_slice($state['rolls'], -100);
                    }
                });
                vtt2Json(['success' => true, 'roll' => end($state['rolls']), 'state' => vtt2StateView($state, $auth)]);

            case 'widget-file':
                $state = vtt2ReadState();
                $i = vtt2FindWidget($state, (string)($_GET['id'] ?? ''));
                if ($i < 0 || !vtt2WidgetAccessible($state['widgets'][$i], $isGm, (string)($auth['pid'] ?? ''))) {
                    throw new Vtt2Error('Brak widgetu', 404);
                }
                $path = vtt2ResolveWidgetSrc($state['widgets'][$i]['src']);
                header('Content-Type: text/html; charset=utf-8');
                header('X-Content-Type-Options: nosniff');
                header('Content-Security-Policy: sandbox allow-scripts');
                header('Cache-Control: no-store');
                readfile($path);
                exit;

            case 'asset-file':
                $relRaw = str_replace('\\', '/', (string)($_GET['path'] ?? ''));
                if (vtt2IsGlobalRel($relRaw)) {
                    $globalPath = vtt2ResolveGlobalFile($relRaw);
                    if ($globalPath === null) {
                        throw new Vtt2Error('Brak pliku', 404);
                    }
                    vtt2ServeFile($globalPath, vtt2ExtOf($globalPath));
                }
                $rel = vtt2SafeRel($_GET['path'] ?? '');
                $ext = vtt2ExtOf($rel);
                $path = vtt2FilePath($rel);
                if (!in_array($ext, VTT2_ALLOWED_EXT, true) || !is_file($path)) {
                    throw new Vtt2Error('Brak pliku', 404);
                }
                vtt2ServeFile($path, $ext);

            case 'widgets-list':
                vtt2Ensure();
                $catalogForGm = !empty($auth['gm']) && vtt2RequestedAs($auth) === null;
                vtt2Json(['success' => true, 'widgets' => vtt2ListWidgetCatalog($catalogForGm)]);

            case 'assets-list':
                // odczyt dla kazdego zalogowanego (wybor pliku do widgetu); wgrywanie i kasowanie zostaja przy MG
                vtt2Ensure();
                vtt2Json(['success' => true, 'entries' => array_merge(vtt2ListFiles(), vtt2ListGlobalEntries()), 'allowed' => VTT2_ALLOWED_EXT, 'maxBytes' => VTT2_MAX_UPLOAD_BYTES]);

            case 'asset-upload':
                vtt2RequirePost();
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                if (vtt2IsGlobalRel((string)($_POST['dir'] ?? ''))) {
                    throw new Vtt2Error('Biblioteka globalna jest tylko do odczytu', 403);
                }
                vtt2Json(['success' => true, 'path' => vtt2HandleUpload()]);

            case 'asset-mkdir':
                vtt2RequirePost();
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                $body = vtt2ReadBody();
                if (vtt2IsGlobalRel((string)($body['path'] ?? ''))) {
                    throw new Vtt2Error('Biblioteka globalna jest tylko do odczytu', 403);
                }
                $rel = vtt2SafeRel($body['path'] ?? '');
                vtt2Ensure();
                if (!is_dir(vtt2FilePath($rel)) && !@mkdir(vtt2FilePath($rel), 0775, true)) {
                    throw new Vtt2Error('Nie mozna utworzyc katalogu', 500);
                }
                vtt2Json(['success' => true]);

            case 'asset-delete':
                vtt2RequirePost();
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                $body = vtt2ReadBody();
                if (vtt2IsGlobalRel((string)($body['path'] ?? ''))) {
                    throw new Vtt2Error('Biblioteka globalna jest tylko do odczytu', 403);
                }
                $rel = vtt2SafeRel($body['path'] ?? '');
                if (!file_exists(vtt2FilePath($rel))) {
                    throw new Vtt2Error('Brak pliku', 404);
                }
                vtt2Cleanup($rel);
                vtt2Json(['success' => true]);

            case 'profile-get':
                $pid = vtt2ResolveProfilePid($auth);
                $doc = vtt2ReadProfileFile($pid);
                if (!is_array($doc)) {
                    $own = $pid === (string)($auth['pid'] ?? '');
                    $doc = vtt2ProfileBlank($pid, $own ? (string)$auth['name'] : $pid, $own && !empty($auth['gm']));
                }
                vtt2Json(['success' => true, 'profile' => vtt2ProfileClient($doc)]);

            case 'profile-save':
                vtt2RequirePost();
                $pid = vtt2ResolveProfilePid($auth);
                $body = vtt2ReadBody();
                $createName = null;
                $createGm = false;
                if ($pid === (string)($auth['pid'] ?? '')) {
                    $createName = (string)$auth['name'];
                    $createGm = !empty($auth['gm']);
                }
                $result = vtt2ProfileSave($pid, (int)($body['baseRev'] ?? -1), $body['set'] ?? null, $createName, $createGm);
                if (!empty($result['conflict'])) {
                    vtt2Json([
                        'success' => false,
                        'error' => 'Profil sie zmienil',
                        'profile' => vtt2ProfileClient($result['doc']),
                    ], 409);
                }
                vtt2Json(['success' => true, 'profile' => vtt2ProfileClient($result['doc'])]);

            case 'profile-remove':
                vtt2RequirePost();
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                $body = vtt2ReadBody();
                $removePid = (string)($body['pid'] ?? '');
                if ($removePid === (string)($auth['pid'] ?? '')) {
                    throw new Vtt2Error('Nie mozna usunac siebie', 403);
                }
                vtt2RemovePlayer($removePid);
                vtt2Json(['success' => true]);

            case 'profile-list':
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                $online = [];
                foreach (vtt2ReadPlayers() as $player) {
                    if (!empty($player['id'])) {
                        $online[(string)$player['id']] = true;
                    }
                }
                vtt2Json([
                    'success' => true,
                    'profiles' => vtt2ProfileTabs(vtt2ReadProfileIndex(), (string)($auth['pid'] ?? ''), $online),
                ]);

            case 'chat-send':
                vtt2RequirePost();
                vtt2TouchPresence($auth);
                if (!vtt2ChatAccess(vtt2ReadState(), $isGm, true)) {
                    throw new Vtt2Error('Czat jest niedostepny', 403);
                }
                $body = vtt2ReadBody();
                $text = str_replace("\r", '', trim((string)($body['text'] ?? '')));
                if ($text === '') {
                    throw new Vtt2Error('Pusta wiadomosc');
                }
                if (mb_strlen($text) > 1000) {
                    $text = mb_substr($text, 0, 1000);
                }
                $to = trim((string)($body['to'] ?? ''));
                if ($to === 'all') {
                    $to = '';
                }
                $toName = '';
                if ($to === '@gm') {
                    if ($isGm) {
                        throw new Vtt2Error('MG nie szepcze do MG');
                    }
                    $toName = 'MG';
                } elseif ($to !== '') {
                    if (!$isGm) {
                        throw new Vtt2Error('Tylko MG', 403);
                    }
                    if (!vtt2ValidPid($to)) {
                        throw new Vtt2Error('Nieznany odbiorca');
                    }
                    foreach (vtt2ReadPlayers() as $player) {
                        if (($player['id'] ?? '') === $to) {
                            $toName = (string)$player['name'];
                            break;
                        }
                    }
                    if ($toName === '') {
                        $toName = mb_substr(trim((string)($body['toName'] ?? '')), 0, 40);
                    }
                }
                $who = trim((string)$auth['name']);
                if ($who === '') {
                    $who = $isGm ? 'MG' : 'Gracz';
                }
                $saved = vtt2ChatAppend([
                    'ts' => time(),
                    'from' => (string)$auth['pid'],
                    'name' => mb_substr($who, 0, 40),
                    'role' => $isGm ? 'gm' : 'player',
                    'to' => $to,
                    'toName' => mb_substr($toName, 0, 40),
                    'text' => $text,
                ]);
                vtt2Json([
                    'success' => true,
                    'message' => vtt2ChatClient($saved),
                    'seq' => (int)$saved['seq'],
                    'epoch' => (int)$saved['epoch'],
                ]);

            case 'chat-since':
                $before = isset($_GET['before']) ? (int)$_GET['before'] : null;
                $after = isset($_GET['after']) ? (int)$_GET['after'] : null;
                if ($before !== null && $before < 1) {
                    $before = null;
                }
                if ($after !== null && $after < 0) {
                    $after = 0;
                }
                if ($before === null && $after === null) {
                    $after = 0;
                }
                $limit = (int)($_GET['limit'] ?? ($before !== null ? 50 : 100));
                $asPid = vtt2RequestedAs($auth);
                $seeAll = $isGm && $asPid === null;
                if (!vtt2ChatAccess(vtt2ReadState(), $seeAll, false)) {
                    throw new Vtt2Error('Czat jest niedostepny', 403);
                }
                $chatPid = $asPid !== null ? $asPid : (string)($auth['pid'] ?? '');
                $pack = vtt2WithFileLock(VTT2_CHAT_LOCK, function () use ($after, $before, $limit, $seeAll, $chatPid) {
                    $meta = vtt2ChatMeta();
                    $got = vtt2ChatCollect($before !== null ? null : $after, $before, $limit, $seeAll, $chatPid);
                    $got['seq'] = (int)$meta['seq'];
                    $got['epoch'] = (int)$meta['epoch'];
                    return $got;
                });
                vtt2Json([
                    'success' => true,
                    'seq' => $pack['seq'],
                    'epoch' => $pack['epoch'],
                    'messages' => $pack['messages'],
                    'gap' => $pack['gap'],
                    'more' => $pack['more'],
                ]);

            case 'chat-clear':
                vtt2RequirePost();
                if (!$isGm) {
                    throw new Vtt2Error('Tylko MG', 403);
                }
                $meta = vtt2ChatClear();
                vtt2Json(['success' => true, 'seq' => (int)$meta['seq'], 'epoch' => (int)$meta['epoch']]);
        }
        throw new Vtt2Error('Nieznana akcja', 404);
    } catch (Vtt2Error $e) {
        vtt2Fail($e->getMessage(), $e->httpCode);
    } catch (Throwable $e) {
        vtt2Fail('Blad serwera: ' . $e->getMessage(), 500);
    }
}

if (!defined('VTT2_NO_DISPATCH')) {
    vtt2Dispatch();
}
