@echo off
rem Pixel Campus Dou Dizhu - local server. ASCII only on purpose (cmd codepage).
cd /d "%~dp0"
set PORT=8128
netstat -ano | findstr ":%PORT% " | findstr LISTENING >nul
if not errorlevel 1 (
  echo [ERROR] port %PORT% is already in use.
  echo Close the other program, or edit PORT in this file.
  pause
  exit /b 1
)
echo.
echo   Pixel Campus - Dou Dizhu
echo   http://127.0.0.1:%PORT%/
echo   (close this window to stop)
echo.
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:%PORT%/"
python -m http.server %PORT% --bind 127.0.0.1
