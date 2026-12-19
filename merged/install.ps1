# Lume Merged 10.0.2 one-click build + install (double-click install.bat)
# Clean start: independent identity, independent data dir, no data carried over.
$ErrorActionPreference = 'Continue'
$env:https_proxy = 'http://127.0.0.1:7897'
$env:http_proxy = 'http://127.0.0.1:7897'
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
Set-Location $PSScriptRoot

Write-Host '=== 1/5 Check Rust ===' -ForegroundColor Cyan
cargo --version
if ($LASTEXITCODE -ne 0) { Write-Host 'cargo not found. Install Rust first.'; pause; exit 1 }

Write-Host '=== 2/5 Stop running copies and clear pre-rename autostart ===' -ForegroundColor Cyan
$oldExe = 'lume-' + 'dock'
Stop-Process -Name 'LumeShell','LumeLauncher',$oldExe,('Lume ' + 'Dock'),'lume-merged' -Force -ErrorAction SilentlyContinue
schtasks.exe /Delete /TN (('Lume' + 'Dock') + 'AutoStart') /F 2>$null | Out-Null
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name ('Lume ' + 'Dock') -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

Write-Host '=== 3/5 Fresh data directory (previous merged data backed up, not reused) ===' -ForegroundColor Cyan
foreach ($base in @($env:APPDATA, $env:LOCALAPPDATA)) {
  $dir = Join-Path $base 'com.lumemerged.app'
  if (Test-Path $dir) {
    $bak = $dir + '.bak-' + (Get-Date -Format 'yyyyMMddHHmmss')
    Rename-Item $dir $bak -ErrorAction SilentlyContinue
    Write-Host "backed up $dir"
  }
}

Write-Host '=== 4/5 Build (first run downloads dependencies, be patient) ===' -ForegroundColor Cyan
npx --yes @tauri-apps/cli@2 build --bundles nsis
if ($LASTEXITCODE -ne 0) {
  Write-Host 'BUILD FAILED. Screenshot the error above and send it to Miku.' -ForegroundColor Red
  pause; exit 1
}

Write-Host '=== 5/5 Install and launch ===' -ForegroundColor Cyan
$setup = Get-ChildItem 'src-tauri\target\release\bundle\nsis\*.exe' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $setup) { Write-Host 'Setup exe not found.'; pause; exit 1 }
Start-Process $setup.FullName -Wait
$exe = Join-Path $env:LOCALAPPDATA 'Lume Merged\lume-merged.exe'
if (Test-Path $exe) {
  Start-Process $exe
  Start-Sleep -Seconds 4
  if (Get-Process 'lume-merged' -ErrorAction SilentlyContinue) {
    Write-Host 'OK: Lume Merged is running. Bottom dock + top island + left widgets. Pin your apps again (clean start).' -ForegroundColor Green
  } else {
    Write-Host 'App exited right after launch. Check %TEMP%\lume-merged-panic.log and send it to Miku.' -ForegroundColor Red
  }
} else {
  Write-Host "Installed but exe not found at $exe - launch it from Start menu." -ForegroundColor Yellow
}
Write-Host 'Bluetooth mouse/keyboard/headset battery shows after switching them to Bluetooth.'
Write-Host 'Ctrl+Alt+I toggles the island.'
pause
