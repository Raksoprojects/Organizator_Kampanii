@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(parseInt(process.versions.node,10) >= 24 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Zainstaluj Node.js 24 lub nowszy z npm i ponownie uruchom ten skrypt.
  pause
  exit /b 1
)
node -e "for(const dep of Object.keys(require('./package.json').dependencies))require.resolve(dep)" >nul 2>nul
if errorlevel 1 (
  where npm.cmd >nul 2>nul
  if errorlevel 1 (
    echo Brak npm. Zainstaluj Node.js z npm i ponownie uruchom ten skrypt.
    pause
    exit /b 1
  )
  echo Brakuje pakietow. Pobranie zaleznosci wymaga internetu.
  call npm.cmd ci --omit=dev
  if errorlevel 1 (
    echo Instalacja pakietow nie powiodla sie. Sprawdz polaczenie i komunikat powyzej.
    pause
    exit /b 1
  )
)
node -e "fetch('http://127.0.0.1:4312/api/me').then(r=>r.json()).then(x=>process.exit(x.user?.role==='gm'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4312"
  exit /b 0
)
echo Demo - po zamknieciu znikna wpisy. Dodane obrazy zostaja w .tmp\demo\files.
node scripts\demo.mjs --open
if errorlevel 1 pause
