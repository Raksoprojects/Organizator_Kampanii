@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Zainstaluj Node.js 24 lub nowszy i uruchom ponownie.
  pause
  exit /b 1
)
if not exist "node_modules\yaml\package.json" (
  call npm ci --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
set PORT=4310
node -e "fetch('http://127.0.0.1:4310/api/me').then(r=>r.json()).then(x=>process.exit(typeof x.setup==='boolean'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4310"
  exit /b 0
)
echo Kroniki - zamknij okno, aby zatrzymac serwer.
node server\index.mjs --open
if errorlevel 1 pause
