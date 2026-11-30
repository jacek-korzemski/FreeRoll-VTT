@echo off
REM FreeRoll - lokalne srodowisko dev. Menu: stol mode 1 / stol mode 2 / Table Manager.
REM Kazdy proces startuje w osobnym oknie (zamknij okno = zatrzymaj proces).
setlocal enabledelayedexpansion
chcp 65001 >nul 2>nul

for %%I in ("%~dp0..") do set "ROOT=%%~fI"
cd /d "!ROOT!"

:menu
cls
echo.
echo  ==============================
echo   FreeRoll - srodowisko dev
echo  ==============================
echo.
echo   1^) Table mode 1   (PHP :8080 + Vite :5173)
echo   2^) Table mode 2   (PHP :8080 + Vite :5173)
echo   3^) Table manager  (php artisan serve :8000)
echo   0^) Wyjscie
echo.
echo   Uwaga: mode 1 i mode 2 uzywaja tych samych portow - uruchamiaj jeden naraz.
echo.
choice /c 1230 /n /m "Wybierz [1/2/3/0]: "
set "CH=!errorlevel!"
if "!CH!"=="4" goto :eof
if "!CH!"=="1" goto :mode1
if "!CH!"=="2" goto :mode2
if "!CH!"=="3" goto :manager
goto :menu

:mode1
call :need_cmd php "PHP" || goto :fail
call :need_cmd npm "Node.js / npm" || goto :fail
if not exist "!ROOT!\tables\mode_1\frontend\node_modules" (
  echo Instaluje zaleznosci frontendu mode 1...
  pushd "!ROOT!\tables\mode_1\frontend"
  call npm install || (popd & goto :fail)
  popd
)
start "mode_1 backend (php :8080)" /D "!ROOT!\tables\mode_1" cmd /k php -S localhost:8080
start "mode_1 frontend (vite :5173)" /D "!ROOT!\tables\mode_1\frontend" cmd /k npm run dev
call :open_url http://localhost:5173
goto :done

:mode2
call :need_cmd php "PHP" || goto :fail
call :need_cmd npm "Node.js / npm" || goto :fail
if not exist "!ROOT!\tables\mode_2\frontend\node_modules" (
  echo Instaluje zaleznosci frontendu mode 2...
  pushd "!ROOT!\tables\mode_2\frontend"
  call npm install || (popd & goto :fail)
  popd
)
start "mode_2 backend (php :8080)" /D "!ROOT!\tables\mode_2" cmd /k php -S localhost:8080
start "mode_2 frontend (vite :5173)" /D "!ROOT!\tables\mode_2\frontend" cmd /k npm run dev
call :open_url http://localhost:5173
goto :done

:manager
call :need_cmd php "PHP" || goto :fail
if not exist "!ROOT!\table-manager\vendor" (
  call :need_cmd composer "Composer" || goto :fail
  echo Instaluje zaleznosci Table Managera...
  pushd "!ROOT!\table-manager"
  call composer install || (popd & goto :fail)
  popd
)
start "table-manager (artisan :8000)" /D "!ROOT!\table-manager" cmd /k php artisan serve
call :open_url http://localhost:8000
goto :done

:need_cmd
where %1 >nul 2>nul
if errorlevel 1 (
  echo Brak %~2 w PATH ^(polecenie: %1^).
  exit /b 1
)
exit /b 0

:open_url
REM Chwila na start serwerow, potem przegladarka.
timeout /t 3 /nobreak >nul
start "" %1
exit /b 0

:fail
echo.
echo Nie udalo sie uruchomic. Popraw blad powyzej i sprobuj ponownie.
pause
goto :menu

:done
echo.
echo Uruchomiono. Zamkniecie okna procesu zatrzymuje dany serwer.
timeout /t 3 >nul
endlocal
