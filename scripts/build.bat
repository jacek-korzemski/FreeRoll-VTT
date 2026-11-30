@echo off
REM @appgraff job.build-vtt, artifact.vtt-package
setlocal enabledelayedexpansion
chcp 65001 >nul 2>nul

if defined CI set "NO_PAUSE=1"
if defined BUILD_NONINTERACTIVE set "NO_PAUSE=1"

echo.
echo  ========================================
echo   FreeRoll VTT - Build Script
echo  ========================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed!
    echo Download from: https://nodejs.org/
    call :maybe_pause
    exit /b 1
)

where composer >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Composer is not installed!
    echo Download from: https://getcomposer.org/
    call :maybe_pause
    exit /b 1
)

if not defined NO_PAUSE (
    echo  This script will guide you through the build process.
    echo  Press ENTER to use default values shown in [brackets].
    echo.
)

set "PROMPT_LOCALE=en"
set "CONFIRM_LABEL=build"
call "%~dp0config-prompts.inc.bat"
if !errorlevel! equ 2 (
    echo.
    echo  Build cancelled.
    call :maybe_pause
    exit /b 0
)

echo.

for %%I in ("%~dp0..") do set "ROOT=%%~fI"
cd /d "!ROOT!"

echo [1/6] Creating build folder...
if exist "build\mode_1" rmdir /s /q "build\mode_1"
mkdir "build\mode_1"
mkdir "build\mode_1\backend"
mkdir "build\mode_1\backend\data"
mkdir "build\mode_1\backend\assets"
mkdir "build\mode_1\backend\assets\map"
mkdir "build\mode_1\backend\assets\tokens"
mkdir "build\mode_1\backend\assets\backgrounds"
mkdir "build\mode_1\backend\assets\papers"
mkdir "build\mode_1\backend\assets\templates"
mkdir "build\mode_1\assets"

echo [2/6] Building frontend (this may take a while)...
if exist "!ROOT!\tables\mode_1\frontend\.env" (
    ren "!ROOT!\tables\mode_1\frontend\.env" ".env.devbackup"
)
(
    echo VITE_BASE_PATH=/vtt/room1/
    echo VITE_API_PATH=backend/api.php
    echo VITE_LANGUAGE=en
    echo VITE_ENABLE_L5R=true
) > "!ROOT!\tables\mode_1\frontend\.env"

cd /d "!ROOT!\tables\mode_1\frontend"

if not exist "node_modules" (
    echo [INFO] Installing npm dependencies...
    call npm install
    if !errorlevel! neq 0 (
        echo [ERROR] npm install failed!
        cd /d "!ROOT!"
        call :restore_frontend_env
        call :maybe_pause
        exit /b 1
    )
)

call npm run build
if !errorlevel! neq 0 (
    echo [ERROR] Frontend build failed!
    cd /d "!ROOT!"
    call :restore_frontend_env
    call :maybe_pause
    exit /b 1
)

cd /d "!ROOT!"
call :restore_frontend_env

echo [3/6] Copying files...
xcopy /s /y "tables\mode_1\frontend\dist\assets\*" "build\mode_1\assets\" >nul 2>nul
copy /y "tables\mode_1\backend\api.php" "build\mode_1\backend\" >nul
copy /y "tables\mode_1\index.php" "build\mode_1\" >nul
copy /y "tables\mode_1\deploy-env.php" "build\mode_1\" >nul
copy /y "tables\mode_1\frontend\src\themes\themes.json" "build\mode_1\themes.json" >nul

if exist "tables\mode_1\backend\assets\templates\*.html" (
    xcopy /y "tables\mode_1\backend\assets\templates\*.html" "build\mode_1\backend\assets\templates\" >nul 2>nul
)

echo [4/6] Installing TTRPG backend (Composer)...
call "%~dp0install-ttrpg-vendor.inc.bat"
if !errorlevel! neq 0 (
    call :maybe_pause
    exit /b 1
)

(
    echo ^<FilesMatch "^\.env"^>
    echo     Order Allow,Deny
    echo     Deny from all
    echo ^</FilesMatch^>
    echo.
    echo ^<FilesMatch "state\.json$^|rolls\.json$^|ttrpg\.sqlite$^|ttrpg\.sqlite-(journal^|wal^|shm)$^|secrets\.json$"^>
    echo     Order Allow,Deny
    echo     Deny from all
    echo ^</FilesMatch^>
    echo.
    echo Options -Indexes
) > "build\mode_1\backend\.htaccess"

(
    echo Order Allow,Deny
    echo Deny from all
) > "build\mode_1\backend\data\.htaccess"

powershell -Command "'' | Out-File -FilePath 'build\mode_1\backend\assets\map\.gitkeep' -Encoding ASCII"
powershell -Command "'' | Out-File -FilePath 'build\mode_1\backend\assets\tokens\.gitkeep' -Encoding ASCII"
powershell -Command "'' | Out-File -FilePath 'build\mode_1\backend\assets\backgrounds\.gitkeep' -Encoding ASCII"
powershell -Command "'' | Out-File -FilePath 'build\mode_1\backend\assets\papers\.gitkeep' -Encoding ASCII"
powershell -Command "'' | Out-File -FilePath 'build\mode_1\backend\data\.gitkeep' -Encoding ASCII"

echo [5/6] Writing deployment configuration...
powershell -ExecutionPolicy Bypass -File "%~dp0write-deploy-env.ps1" -OutputPath "build\mode_1\.env" -Password "%PASSWORD%" -GmPassword "%GM_PASSWORD%" -BasePath "%BASE_PATH%" -Language "%LANGUAGE%" -EnableL5r "%ENABLE_L5R%" -AllowedOrigins "%ALLOWED_ORIGINS%" -ColorTemplate "%COLOR_TEMPLATE%"
if !errorlevel! neq 0 (
    echo [ERROR] Writing build\.env failed!
    call :maybe_pause
    exit /b 1
)

echo [6/6] Creating .htaccess files...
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
) > "build\mode_1\.htaccess"

call "%~dp0copy-package-version.inc.bat"
if !errorlevel! neq 0 (
    call :maybe_pause
    exit /b 1
)

call "%~dp0sync-current-source.inc.bat"
if !errorlevel! neq 0 (
    call :maybe_pause
    exit /b 1
)

echo.
echo  ========================================
echo   BUILD COMPLETE!
echo  ========================================
echo.
echo   The 'build\mode_1' folder contains the package.
echo   Deployment settings are in build\mode_1\.env
echo.
echo   Configuration used:
echo     Player password: %PASSWORD%
echo     GM password:     %GM_PASSWORD%
echo     Base path:       %BASE_PATH%
    echo     Language:        %LANGUAGE%
    echo     Color template:  %COLOR_TEMPLATE%
    echo     L5R runtime .env: %ENABLE_L5R%
    echo     L5R in JS bundle: true
echo.
echo   Next steps:
echo   1. Upload contents of 'build\mode_1' folder to server
echo      at location: %BASE_PATH%
echo   2. Or create a table in Table Manager (current-source is already updated)
echo   3. Or run scripts\clone.bat to create another room from this build
echo   4. Add images to backend/assets/ on the server
echo   5. Ensure backend/data/ folder is writable
echo.
echo  ========================================
echo.

call :maybe_pause
exit /b 0

:maybe_pause
if defined NO_PAUSE goto :eof
pause
goto :eof

:restore_frontend_env
for %%I in ("%~dp0..") do set "ROOT=%%~fI"
if exist "!ROOT!\tables\mode_1\frontend\.env.devbackup" (
    del "!ROOT!\tables\mode_1\frontend\.env" >nul 2>nul
    ren "!ROOT!\tables\mode_1\frontend\.env.devbackup" ".env"
)
goto :eof
