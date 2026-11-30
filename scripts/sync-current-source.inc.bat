@echo off
:: Copy build\mode_1 into table-manager\current-source\mode_1.
:: Leaves current-source\mode_2 and current-source\README.md in place.
:: Requires: ROOT, delayed expansion. Uses PROMPT_LOCALE (en/pl) for messages.

if /i "%PROMPT_LOCALE%"=="pl" (
    set "CS_SKIP=[INFO] Brak katalogu table-manager — pomijam current-source."
    set "CS_INFO=Kopiowanie paczki do table-manager\current-source\mode_1..."
    set "CS_ERR=[BLAD] Kopiowanie do current-source\mode_1 nie powiodlo sie!"
    set "CS_OK=Paczka VTT mode_1 jest w table-manager\current-source\mode_1."
) else (
    set "CS_SKIP=[INFO] table-manager folder not found — skipping current-source sync."
    set "CS_INFO=Copying package to table-manager\current-source\mode_1..."
    set "CS_ERR=[ERROR] Copy to current-source\mode_1 failed!"
    set "CS_OK=VTT mode_1 package is in table-manager\current-source\mode_1."
)

if not exist "!ROOT!\table-manager\" (
    echo !CS_SKIP!
    exit /b 0
)

echo !CS_INFO!

set "CS=!ROOT!\table-manager\current-source"
set "DEST=!CS!\mode_1"
if not exist "!CS!" mkdir "!CS!"
if not exist "!DEST!" mkdir "!DEST!"

for /d %%D in ("!DEST!\*") do rmdir /s /q "%%D"
del /q "!DEST!\*" >nul 2>nul

xcopy /E /I /Y /Q "!ROOT!\build\mode_1\*" "!DEST!\" >nul
if errorlevel 4 (
    echo !CS_ERR!
    exit /b 1
)

if not exist "!DEST!\backend\vendor\autoload.php" (
    echo !CS_ERR!
    exit /b 1
)

echo !CS_OK!
exit /b 0
