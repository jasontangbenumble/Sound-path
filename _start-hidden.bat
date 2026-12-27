@echo off
rem Sound Path - silent launcher for auto-start (build + serve, no browser, no window)
chcp 65001 >nul
cd /d "%~dp0"

rem If already running, exit
netstat -ano | findstr ":5173" | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 exit /b 0

rem Build latest code, then serve (--host: allow phone/LAN access)
call npm run build >nul 2>&1
call npx vite preview --host --port 5173 --strictPort
