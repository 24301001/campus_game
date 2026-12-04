@echo off
rem Starts the relay (port 8130) + the local web server (port 8128).
cd /d "%~dp0"
set PORT=8128
set RELAY=8130

netstat -ano | findstr ":%PORT% " | findstr LISTENING >nul
if not errorlevel 1 (
  echo [ERROR] port %PORT% is already in use. Close the other window first.
  pause
  exit /b 1
)
netstat -ano | findstr ":%RELAY% " | findstr LISTENING >nul
if not errorlevel 1 (
  echo [ERROR] port %RELAY% is already in use. Close the other window first.
  pause
  exit /b 1
)

echo Starting relay on %RELAY% ...
start "ddz-relay" cmd /c "python server\room_server.py %RELAY%"
timeout /t 2 >nul
echo Starting web server on %PORT% ...
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:%PORT%/"
python -m http.server %PORT% --bind 127.0.0.1
