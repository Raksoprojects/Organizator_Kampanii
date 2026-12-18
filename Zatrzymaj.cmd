@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; foreach($port in 4310,4312){$listener=Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $port -State Listen -ErrorAction SilentlyContinue; if(-not $listener){continue}; $proc=Get-CimInstance Win32_Process -Filter ('ProcessId='+$listener.OwningProcess); $script=if($port -eq 4310){'server/index.mjs'}else{'scripts/demo.mjs'}; if($proc.Name -ne 'node.exe' -or ($proc.CommandLine.Replace('\','/') -notmatch (' '+[regex]::Escape($script)+'( --open)?$'))){continue}; $icon=(Invoke-WebRequest -UseBasicParsing -Uri ('http://127.0.0.1:'+$port+'/seal.svg')).Content; if($icon -is [byte[]]){$icon=[Text.Encoding]::UTF8.GetString($icon)}; if($icon.Trim() -eq (Get-Content -Raw -LiteralPath 'public/seal.svg').Trim()){Stop-Process -Id $proc.ProcessId; Write-Output ('Zatrzymano Kroniki na porcie '+$port)}}"
if errorlevel 1 pause
