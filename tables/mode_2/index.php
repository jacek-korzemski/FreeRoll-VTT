<?php
/**
 * FreeRoll mode_2 - logowanie i start aplikacji.
 * Konfiguracja w .env: VTT_PASSWORD, VTT_GM_PASSWORD, VTT_LANGUAGE (pl|en).
 * Bez .env na localhost dziala tryb dev (bez logowania; w dev uzywaj Vite, patrz docs).
 */
define('VTT2_NO_DISPATCH', true);
require_once __DIR__ . '/api.php';

$env = vtt2Env();
$lang = strtolower($env['VTT_LANGUAGE'] ?? 'en') === 'pl' ? 'pl' : 'en';
$L = $lang === 'pl' ? [
    'title' => 'FreeRoll VTT - widgety',
    'subtitle' => 'Podaj haslo, aby wejsc do gry',
    'name' => 'Twoje imie (opcjonalnie)',
    'password' => 'Haslo...',
    'gm' => 'Jestem Mistrzem Gry',
    'submit' => 'Wejdz do gry',
    'error' => 'Nieprawidlowe haslo!',
    'logout' => 'Wyloguj',
] : [
    'title' => 'FreeRoll VTT - widgets',
    'subtitle' => 'Enter the password to join',
    'name' => 'Your name (optional)',
    'password' => 'Password...',
    'gm' => "I'm Game Master",
    'submit' => 'Enter game',
    'error' => 'Invalid password!',
    'logout' => 'Logout',
];

vtt2StartSession();
$error = '';

if (isset($_GET['logout'])) {
    $_SESSION = [];
    header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?'));
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['password'])) {
    $isGm = !empty($_POST['is_gm']);
    $expected = $isGm ? ($env['VTT_GM_PASSWORD'] ?? '') : ($env['VTT_PASSWORD'] ?? '');
    if ($expected !== '' && hash_equals($expected, (string)$_POST['password'])) {
        session_regenerate_id(true);
        $_SESSION['vtt2_auth'] = true;
        $_SESSION['vtt2_gm'] = $isGm;
        $_SESSION['vtt2_name'] = mb_substr(trim((string)($_POST['name'] ?? '')), 0, 40);
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit;
    }
    $error = $L['error'];
}

$authed = vtt2IsDev() || !empty($_SESSION['vtt2_auth']);

if (!$authed):
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= htmlspecialchars($L['title']) ?></title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #14151a; color: #eee; }
form { background: #1f2129; border: 1px solid #333844; border-radius: 12px; padding: 2rem; width: min(92vw, 380px); display: flex; flex-direction: column; gap: .9rem; }
h1 { font-size: 1.5rem; text-align: center; color: #e0b050; }
p { text-align: center; color: #9aa; font-size: .9rem; }
input[type=text], input[type=password] { padding: .8rem; border-radius: 8px; border: 1px solid #3a4050; background: #14151a; color: #eee; font-size: 1rem; }
label.gm { display: flex; gap: .5rem; align-items: center; font-size: .9rem; color: #bbb; }
button { padding: .8rem; border: 0; border-radius: 8px; background: #e0b050; color: #1a1305; font-weight: 700; font-size: 1rem; cursor: pointer; }
.err { background: rgba(200,60,60,.2); border: 1px solid #c04040; border-radius: 6px; padding: .6rem; text-align: center; font-size: .9rem; }
</style>
</head>
<body>
<form method="POST">
<h1>FreeRoll VTT</h1>
<p><?= htmlspecialchars($L['subtitle']) ?></p>
<?php if ($error): ?><div class="err"><?= htmlspecialchars($error) ?></div><?php endif; ?>
<input type="text" name="name" maxlength="40" placeholder="<?= htmlspecialchars($L['name']) ?>">
<input type="password" name="password" placeholder="<?= htmlspecialchars($L['password']) ?>" required autofocus>
<label class="gm"><input type="checkbox" name="is_gm" value="1"> <?= htmlspecialchars($L['gm']) ?></label>
<button type="submit"><?= htmlspecialchars($L['submit']) ?></button>
</form>
</body>
</html>
<?php
    exit;
endif;

$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/';
$config = ['apiPath' => $base . 'api.php', 'language' => $lang, 'logoutUrl' => '?logout=1'];
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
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
