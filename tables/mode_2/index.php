<?php
/**
 * FreeRoll mode_2 - logowanie i start aplikacji.
 * Konfiguracja w .env: VTT_PASSWORD, VTT_GM_PASSWORD, VTT_LANGUAGE (pl|en).
 * Bez .env na localhost dziala tryb dev (bez logowania; w dev uzywaj Vite, patrz docs).
 */
define('VTT2_NO_DISPATCH', true);
require_once __DIR__ . '/api.php';

$env = vtt2Env();

/** Motyw kolorow jak w mode_1: tokeny z themes.json, wybor przez .env VTT_COLOR_TEMPLATE (domyslnie crimson). */
function vtt2Theme($env)
{
    $file = __DIR__ . '/themes.json';
    $catalog = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
    $themes = is_array($catalog) && isset($catalog['themes']) && is_array($catalog['themes']) ? $catalog['themes'] : [];
    $default = is_array($catalog) && isset($catalog['default']) ? (string)$catalog['default'] : 'crimson';
    $id = strtolower(trim((string)($env['VTT_COLOR_TEMPLATE'] ?? '')));
    if ($id === '' || !isset($themes[$id])) {
        $scheme = trim((string)($env['VTT_COLOR_SCHEME'] ?? ''));
        if ($scheme === '') {
            $repoFile = dirname(__DIR__, 2) . '/.env';
            $scheme = is_file($repoFile) ? (vtt2ParseEnvFile($repoFile)['VTT_COLOR_SCHEME'] ?? '') : '';
        }
        $map = [1 => 'crimson', 2 => 'ember', 3 => 'forest', 4 => 'ocean', 5 => 'violet'];
        $mapped = $map[(int)trim((string)$scheme)] ?? '';
        $id = ($mapped !== '' && isset($themes[$mapped]))
            ? $mapped
            : (isset($themes[$default]) ? $default : (count($themes) ? (string)key($themes) : 'crimson'));
    }
    $tokens = isset($themes[$id]['tokens']) && is_array($themes[$id]['tokens']) ? $themes[$id]['tokens'] : [];
    $parts = [];
    foreach ($tokens as $key => $value) {
        if (!is_string($key) || !is_string($value) || !preg_match('/^[a-z0-9-]{1,40}$/', $key) || !preg_match('/^[#0-9a-zA-Z(),.% -]{1,60}$/', $value)) {
            continue;
        }
        $parts[] = '--' . $key . ':' . $value;
        if ($value[0] === '#' && preg_match('/^#([0-9a-fA-F]{6})$/', $value, $m)) {
            $n = hexdec($m[1]);
            $parts[] = '--' . $key . '-rgb:' . (($n >> 16) & 255) . ', ' . (($n >> 8) & 255) . ', ' . ($n & 255);
        }
    }
    return ['id' => $id, 'style' => implode(';', $parts)];
}

$theme = vtt2Theme($env);
$themeAttrs = 'data-theme="' . htmlspecialchars($theme['id'], ENT_QUOTES) . '" style="' . htmlspecialchars($theme['style'], ENT_QUOTES) . '"';
$lang = strtolower($env['VTT_LANGUAGE'] ?? 'en') === 'pl' ? 'pl' : 'en';
$L = $lang === 'pl' ? [
    'title' => 'FreeRoll VTT - widgety',
    'subtitle' => 'Podaj imie i haslo, aby wejsc do gry',
    'name' => 'Twoje imie',
    'password' => 'Haslo...',
    'gm' => 'Jestem Mistrzem Gry',
    'submit' => 'Wejdz do gry',
    'error' => 'Nieprawidlowe haslo!',
    'nameRequired' => 'Imie jest wymagane.',
    'newPlayer' => 'Nowy gracz',
    'logout' => 'Wyloguj',
] : [
    'title' => 'FreeRoll VTT - widgets',
    'subtitle' => 'Enter your name and the password to join',
    'name' => 'Your name',
    'password' => 'Password...',
    'gm' => "I'm Game Master",
    'submit' => 'Enter game',
    'error' => 'Invalid password!',
    'nameRequired' => 'A name is required.',
    'newPlayer' => 'New player',
    'logout' => 'Logout',
];

vtt2StartSession();
$error = '';

if (isset($_GET['logout'])) {
    if (!empty($_SESSION['vtt2_cid'])) {
        vtt2RemovePresence($_SESSION['vtt2_cid']);
    }
    $_SESSION = [];
    header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?'));
    exit;
}

$postedName = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['password'])) {
    $isGm = !empty($_POST['is_gm']);
    $postedName = mb_substr(trim((string)($_POST['name'] ?? '')), 0, 40);
    if ($postedName === '' || $postedName === '__new__') {
        $error = $L['nameRequired'];
        $postedName = '';
    } else {
        $expected = $isGm ? ($env['VTT_GM_PASSWORD'] ?? '') : ($env['VTT_PASSWORD'] ?? '');
        if ($expected !== '' && hash_equals($expected, (string)$_POST['password'])) {
            session_regenerate_id(true);
            $_SESSION['vtt2_auth'] = true;
            $_SESSION['vtt2_gm'] = $isGm;
            $_SESSION['vtt2_name'] = $postedName;
            $_SESSION['vtt2_pid'] = vtt2Pid($postedName, $isGm);
            $_SESSION['vtt2_cid'] = 'c_' . bin2hex(random_bytes(8));
            try {
                vtt2ProfileEnsure([
                    'pid' => $_SESSION['vtt2_pid'],
                    'name' => $postedName,
                    'gm' => $isGm,
                ]);
            } catch (Throwable $e) {
                // Pierwszy odczyt stanu sprobuje jeszcze raz.
            }
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit;
        }
        $error = $L['error'];
    }
}

$authed = vtt2IsDev() || !empty($_SESSION['vtt2_auth']);

if (!$authed):
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>" <?= $themeAttrs ?>>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= htmlspecialchars($L['title']) ?></title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background:
      radial-gradient(ellipse 80% 50% at 50% 0%, rgba(var(--color-accent-rgb), 0.1), transparent 65%),
      linear-gradient(180deg, var(--color-bg-deep) 0%, var(--color-bg-deeper) 100%);
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-strong);
}
.login-container {
    background: linear-gradient(180deg, rgba(var(--color-panel-alt-rgb), 0.92) 0%, rgba(var(--color-bg-deep-rgb), 0.98) 100%);
    padding: 2rem 3rem;
    border-radius: 14px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65), 0 0 28px rgba(var(--color-accent-rgb), 0.1), inset 0 1px 0 rgba(var(--color-text-strong-rgb), 0.08);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(var(--color-accent-rgb), 0.3);
    text-align: center;
    max-width: 400px;
    width: 90%;
}
h1 { margin-bottom: 0.5rem; color: var(--color-accent); font-size: 2rem; }
.subtitle { color: var(--color-text-dim); margin-bottom: 2rem; font-size: 0.9rem; }
.error {
    background: rgba(var(--color-accent-rgb), 0.2);
    border: 1px solid var(--color-accent);
    color: var(--color-accent-hover);
    padding: 0.75rem;
    border-radius: 6px;
    margin-bottom: 1rem;
    font-size: 0.9rem;
}
form { display: flex; flex-direction: column; gap: 1rem; }
input[type="password"], input[type="text"], select {
    padding: 0.875rem 1rem;
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.05);
    color: var(--color-text-strong);
    font-size: 1rem;
    transition: border-color 0.2s;
    width: 100%;
}
input[type="password"]:focus, input[type="text"]:focus, select:focus { outline: none; border-color: var(--color-accent); }
select option { color: #111; }
input::placeholder { color: var(--color-text-dim); }
.gm-checkbox { display: flex; align-items: center; gap: 0.5rem; padding: 0.5rem; cursor: pointer; user-select: none; }
.gm-checkbox input[type="checkbox"] { width: 1.2rem; height: 1.2rem; cursor: pointer; accent-color: var(--color-accent); }
.gm-checkbox label { cursor: pointer; font-size: 0.9rem; color: var(--color-text-muted); }
button {
    padding: 0.875rem;
    background: linear-gradient(180deg, var(--color-accent) 0%, color-mix(in srgb, var(--color-accent) 76%, #000) 100%);
    color: var(--color-text-strong);
    border: 1px solid rgba(var(--color-accent-hover-rgb), 0.72);
    border-radius: 8px;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 4px 14px rgba(var(--color-accent-rgb), 0.32);
    transition: filter 0.2s, transform 0.1s;
}
button:hover { filter: brightness(1.08); }
button:active { transform: scale(0.98); }
.dice { font-size: 3rem; margin-bottom: 1rem; }
</style>
</head>
<body>
<div class="login-container">
<div class="dice">&#127922;</div>
<h1>FreeRoll VTT</h1>
<p class="subtitle"><?= htmlspecialchars($L['subtitle']) ?></p>
<?php if ($error): ?><div class="error"><?= htmlspecialchars($error) ?></div><?php endif; ?>
<form method="POST">
<div id="name-field" data-posted="<?= htmlspecialchars($postedName, ENT_QUOTES) ?>" data-new="<?= htmlspecialchars($L['newPlayer'], ENT_QUOTES) ?>">
<input type="text" name="name" id="player-name" maxlength="40" required placeholder="<?= htmlspecialchars($L['name']) ?>" value="<?= htmlspecialchars($postedName, ENT_QUOTES) ?>">
</div>
<input type="password" name="password" placeholder="<?= htmlspecialchars($L['password']) ?>" required autofocus>
<div class="gm-checkbox">
<input type="checkbox" id="is_gm" name="is_gm" value="1">
<label for="is_gm"><?= htmlspecialchars($L['gm']) ?></label>
</div>
<button type="submit"><?= htmlspecialchars($L['submit']) ?></button>
</form>
</div>
<script>
(function () {
  var field = document.getElementById('name-field');
  var input = document.getElementById('player-name');
  if (!field || !input) return;
  var names = [];
  try { names = JSON.parse(localStorage.getItem('vtt2_names') || '[]'); } catch (e) { names = []; }
  if (!Array.isArray(names)) names = [];
  var seen = {};
  names = names.filter(function (n) {
    if (typeof n !== 'string') return false;
    n = n.trim();
    if (!n || n === '__new__' || seen[n]) return false;
    seen[n] = true;
    return true;
  });
  if (!names.length) return;
  var posted = field.getAttribute('data-posted') || '';
  var select = document.createElement('select');
  select.id = 'player-select';
  names.forEach(function (n) {
    var opt = document.createElement('option');
    opt.value = n;
    opt.textContent = n;
    select.appendChild(opt);
  });
  var neu = document.createElement('option');
  neu.value = '__new__';
  neu.textContent = field.getAttribute('data-new') || 'New player';
  select.appendChild(neu);
  field.insertBefore(select, input);
  function useSelect(value) {
    select.name = 'name';
    select.value = value;
    input.removeAttribute('name');
    input.required = false;
    input.hidden = true;
    input.value = '';
  }
  function useInput() {
    select.removeAttribute('name');
    input.name = 'name';
    input.required = true;
    input.hidden = false;
    input.focus();
  }
  select.addEventListener('change', function () {
    if (select.value === '__new__') useInput();
    else useSelect(select.value);
  });
  if (posted && names.indexOf(posted) === -1) {
    select.value = '__new__';
    useInput();
    input.value = posted;
  } else {
    useSelect(posted && names.indexOf(posted) !== -1 ? posted : names[0]);
  }
})();
</script>
</body>
</html>
<?php
    exit;
endif;

$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/';
$config = ['apiPath' => $base . 'api.php', 'language' => $lang, 'logoutUrl' => '?logout=1', 'colorTemplate' => $theme['id'], 'globalAssets' => vtt2GlobalRoot() !== null];
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>" <?= $themeAttrs ?>>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= htmlspecialchars($L['title']) ?></title>
<script>window.__VTT2__=<?= json_encode($config, JSON_UNESCAPED_SLASHES) ?>;</script>
<script type="module" crossorigin src="<?= htmlspecialchars($base) ?>app/index.js"></script>
<link rel="stylesheet" crossorigin href="<?= htmlspecialchars($base) ?>app/index.css">
</head>
<body>
<div id="root"></div>
</body>
</html>
