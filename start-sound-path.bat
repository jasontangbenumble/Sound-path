@echo off
rem Sound Path - one-click launcher
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================
echo    Sound Path - one-click launcher
echo ============================================
echo.

rem If port 5173 is already in use, just open browser
netstat -ano | findstr ":5173" | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
  echo [SoundPath] Server already running, opening browser...
  start "" "http://localhost:5173"
  timeout /t 2 >nul
  exit /b 0
)

echo [SoundPath] Building (takes a few seconds)...
call npm run build
if errorlevel 1 (
  echo [SoundPath] Build failed. Please run "npm install" first.
  pause
  exit /b 1
)

echo [SoundPath] Starting server and opening browser...
start "" "http://localhost:5173"
call npx vite preview --host --port 5173 --strictPort

echo.
echo [SoundPath] Server stopped.
pause
