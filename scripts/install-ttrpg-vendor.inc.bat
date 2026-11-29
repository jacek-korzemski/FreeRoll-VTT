@echo off
:: Copy TTRPG PHP sources into build\backend and run composer install --no-dev.
:: Requires: ROOT, delayed expansion. Uses PROMPT_LOCALE (en/pl) for messages.

if /i "%PROMPT_LOCALE%"=="pl" (
    set "TV_ERR_COMPOSER=[BLAD] Composer nie jest zainstalowany albo nie ma go w PATH."
    set "TV_ERR_COMPOSER_HINT=Pobierz z: https://getcomposer.org/"
    set "TV_ERR_JSON=[BLAD] Brak backend\composer.json"
    set "TV_ERR_INSTALL=[BLAD] composer install nie powiodl sie!"
    set "TV_ERR_AUTOLOAD=[BLAD] Brak build\backend\vendor\autoload.php po composer install."
    set "TV_INFO=Instalowanie zaleznosci PHP (Composer, --no-dev)..."
) else (
    set "TV_ERR_COMPOSER=[ERROR] Composer is not installed or not in PATH."
    set "TV_ERR_COMPOSER_HINT=Download from: https://getcomposer.org/"
    set "TV_ERR_JSON=[ERROR] Missing backend\composer.json"
    set "TV_ERR_INSTALL=[ERROR] composer install failed!"
    set "TV_ERR_AUTOLOAD=[ERROR] Missing build\backend\vendor\autoload.php after composer install."
    set "TV_INFO=Installing PHP dependencies (Composer, --no-dev)..."
)

if not exist "!ROOT!\tables\mode_1\backend\composer.json" (
    echo !TV_ERR_JSON!
    exit /b 1
)

where composer >nul 2>nul
if errorlevel 1 (
    echo !TV_ERR_COMPOSER!
    echo !TV_ERR_COMPOSER_HINT!
    exit /b 1
)

echo !TV_INFO!

if not exist "!ROOT!\build\mode_1\backend\src" mkdir "!ROOT!\build\mode_1\backend\src"
xcopy /E /I /Y /Q "!ROOT!\tables\mode_1\backend\src" "!ROOT!\build\mode_1\backend\src\" >nul
if exist "!ROOT!\tables\mode_1\backend\include" (
    if not exist "!ROOT!\build\mode_1\backend\include" mkdir "!ROOT!\build\mode_1\backend\include"
    xcopy /E /I /Y /Q "!ROOT!\tables\mode_1\backend\include" "!ROOT!\build\mode_1\backend\include\" >nul
)
copy /y "!ROOT!\tables\mode_1\backend\composer.json" "!ROOT!\build\mode_1\backend\" >nul
if exist "!ROOT!\tables\mode_1\backend\composer.lock" copy /y "!ROOT!\tables\mode_1\backend\composer.lock" "!ROOT!\build\mode_1\backend\" >nul

cd /d "!ROOT!\build\mode_1\backend"
call composer install --no-dev --optimize-autoloader --no-interaction
set "TV_CERR=!errorlevel!"
cd /d "!ROOT!"
if not "!TV_CERR!"=="0" (
    echo !TV_ERR_INSTALL!
    exit /b 1
)

if not exist "!ROOT!\build\mode_1\backend\vendor\autoload.php" (
    echo !TV_ERR_AUTOLOAD!
    exit /b 1
)

(
    echo Order Allow,Deny
    echo Deny from all
) > "!ROOT!\build\mode_1\backend\vendor\.htaccess"

(
    echo Order Allow,Deny
    echo Deny from all
) > "!ROOT!\build\mode_1\backend\src\.htaccess"

if exist "!ROOT!\build\mode_1\backend\include" (
    (
        echo Order Allow,Deny
        echo Deny from all
    ) > "!ROOT!\build\mode_1\backend\include\.htaccess"
)

exit /b 0
