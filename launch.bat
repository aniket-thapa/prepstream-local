@echo off
setlocal
cd /d "%~dp0"

if "%PORT%"=="" set "PORT=3456"
set "URL=http://localhost:%PORT%"

where node >nul 2>&1
if errorlevel 1 (
  echo [PrepStream] Node.js 22 LTS is required. Install Node.js and try again.
  pause
  exit /b 1
)

where ffmpeg >nul 2>&1
if errorlevel 1 echo [PrepStream] Warning: ffmpeg not found. Thumbnails and codec fallback will be limited.

if not exist "node_modules" (
  echo [PrepStream] Installing dependencies...
  call npm install || goto :error
)

if not exist "server\dist\index.js" goto :build
if not exist "server\public\index.html" goto :build
goto :run

:build
echo [PrepStream] Building PrepStream Local...
call npm run setup || goto :error
call npm run build || goto :error

:run
echo [PrepStream] Starting PrepStream Local at %URL%
node server\dist\index.js
exit /b 0

:error
echo [PrepStream] Setup failed.
pause
exit /b 1
