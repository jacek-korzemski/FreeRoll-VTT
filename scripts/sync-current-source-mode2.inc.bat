@echo off
:: Copy build\mode_2 into table-manager\current-source\mode_2.
:: Always restores widgets\l5r from the source tree and copies root VERSION.
:: Requires: ROOT, delayed expansion.

if /i "%PROMPT_LOCALE%"=="pl" (
    set "CS2_SKIP=[INFO] Brak katalogu table-manager — pomijam current-source\mode_2."
    set "CS2_INFO=Kopiowanie paczki do table-manager\current-source\mode_2..."
    set "CS2_ERR=[BLAD] Kopiowanie do current-source\mode_2 nie powiodlo sie!"
    set "CS2_OK=Paczka VTT mode_2 jest w table-manager\current-source\mode_2."
) else (
    set "CS2_SKIP=[INFO] table-manager folder not found — skipping current-source\mode_2 sync."
    set "CS2_INFO=Copying package to table-manager\current-source\mode_2..."
    set "CS2_ERR=[ERROR] Copy to current-source\mode_2 failed!"
    set "CS2_OK=VTT mode_2 package is in table-manager\current-source\mode_2."
)

if not exist "!ROOT!\table-manager\" (
    echo !CS2_SKIP!
    exit /b 0
)

echo !CS2_INFO!

set "CS=!ROOT!\table-manager\current-source"
set "DEST=!CS!\mode_2"
if not exist "!CS!" mkdir "!CS!"
if exist "!DEST!" (
    for /d %%D in ("!DEST!\*") do rmdir /s /q "%%D"
    del /q "!DEST!\*" >nul 2>nul
) else (
    mkdir "!DEST!"
)

xcopy /E /I /Y /Q "!ROOT!\build\mode_2\*" "!DEST!\" >nul
if errorlevel 4 (
    echo !CS2_ERR!
    exit /b 1
)

if exist "!ROOT!\tables\mode_2\widgets\l5r" (
    xcopy /E /I /Y /Q "!ROOT!\tables\mode_2\widgets\l5r" "!DEST!\widgets\l5r\" >nul
)

if exist "!ROOT!\VERSION" (
    copy /y "!ROOT!\VERSION" "!ROOT!\build\mode_2\VERSION" >nul
    copy /y "!ROOT!\VERSION" "!DEST!\VERSION" >nul
)

if not exist "!DEST!\index.php" (
    echo !CS2_ERR!
    exit /b 1
)
if not exist "!DEST!\api.php" (
    echo !CS2_ERR!
    exit /b 1
)
if not exist "!DEST!\widgets\l5r" (
    echo !CS2_ERR!
    exit /b 1
)

echo !CS2_OK!
exit /b 0
