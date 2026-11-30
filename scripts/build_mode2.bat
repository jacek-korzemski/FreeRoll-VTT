@echo off
REM FreeRoll mode_2 - build (tables\mode_2 -> build\mode_2, potem current-source\mode_2).
setlocal enabledelayedexpansion
chcp 65001 >nul 2>nul

if defined CI set "NO_PAUSE=1"
if defined BUILD_NONINTERACTIVE set "NO_PAUSE=1"

for %%I in ("%~dp0..") do set "ROOT=%%~fI"
cd /d "!ROOT!"

set "SRC=!ROOT!\tables\mode_2"
set "OUT=!ROOT!\build\mode_2"

echo.
echo  ========================================
echo   FreeRoll mode_2 - Build
echo  ========================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed!
    call :maybe_pause
    exit /b 1
)

echo [1/4] Building frontend...
cd /d "!SRC!\frontend"
if not exist "node_modules" (
    call npm install
    if !errorlevel! neq 0 (
        echo [ERROR] npm install failed!
        cd /d "!ROOT!"
        call :maybe_pause
        exit /b 1
    )
)
call npm run build
if !errorlevel! neq 0 (
    echo [ERROR] Frontend build failed!
    cd /d "!ROOT!"
    call :maybe_pause
    exit /b 1
)
cd /d "!ROOT!"

echo [2/4] Creating build\mode_2...
if exist "!OUT!" rmdir /s /q "!OUT!"
mkdir "!OUT!"
mkdir "!OUT!\app"
mkdir "!OUT!\data"
mkdir "!OUT!\files"
mkdir "!OUT!\files\widgets"
mkdir "!OUT!\files\templates"

echo [3/4] Copying files...
xcopy /s /y /q "!SRC!\frontend\dist\app\*" "!OUT!\app\" >nul
copy /y "!SRC!\api.php" "!OUT!\" >nul
copy /y "!SRC!\index.php" "!OUT!\" >nul
copy /y "!SRC!\themes.json" "!OUT!\" >nul
xcopy /s /y /q "!SRC!\widgets" "!OUT!\widgets\" >nul
if exist "!SRC!\files\templates\*.html" xcopy /y /q "!SRC!\files\templates\*.html" "!OUT!\files\templates\" >nul
if not exist "!SRC!\.env.example" (
    echo [ERROR] Missing tables\mode_2\.env.example
    call :maybe_pause
    exit /b 1
)
copy /y "!SRC!\.env.example" "!OUT!\.env" >nul

echo [4/4] Writing .htaccess files...
(
    echo Options -Indexes
    echo.
    echo ^<FilesMatch "^\.env$"^>
    echo     Order Allow,Deny
    echo     Deny from all
    echo ^</FilesMatch^>
    echo.
    echo ^<IfModule mod_mime.c^>
    echo     AddType application/javascript .js
    echo     AddType application/javascript .mjs
    echo ^</IfModule^>
) > "!OUT!\.htaccess"
(
    echo Order Allow,Deny
    echo Deny from all
) > "!OUT!\data\.htaccess"
(
    echo Order Allow,Deny
    echo Deny from all
) > "!OUT!\files\.htaccess"

echo.
echo  ========================================
echo   BUILD COMPLETE
echo  ========================================
echo.
echo   Package: build\mode_2
echo   1. Edit build\mode_2\.env (passwords, language)
echo   2. Upload the CONTENTS of build\mode_2 to your server (PHP 7.4+)
echo   3. data\ and files\ must be writable by the web server
echo   Table Manager package: current-source\mode_2 includes widgets\l5r
echo.

call "%~dp0sync-current-source-mode2.inc.bat"
if !errorlevel! neq 0 (
    call :maybe_pause
    exit /b 1
)

call :maybe_pause
exit /b 0

:maybe_pause
if defined NO_PAUSE goto :eof
pause
goto :eof
