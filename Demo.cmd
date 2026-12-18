@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\yaml\package.json" (
  call npm ci --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node -e "fetch('http://127.0.0.1:4312/api/me').then(r=>r.json()).then(x=>process.exit(x.user?.role==='gm'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4312"
  exit /b 0
)
echo Demo - zamkniecie okna usuwa tymczasowe dane.
node scripts\demo.mjs --open
if errorlevel 1 pause
