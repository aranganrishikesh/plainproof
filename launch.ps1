# Opens Plainproof in its own app window (Microsoft Edge app mode, falls back to Chrome).
$ErrorActionPreference = 'Stop'
$index = Join-Path $PSScriptRoot 'app\index.html'
$uri = ([System.Uri](Resolve-Path $index).Path).AbsoluteUri
$profileDir = Join-Path $env:LOCALAPPDATA 'Plainproof\profile'
# Versions up to 0.2.0 were called Frammarly. Move their profile (documents, settings, dictionary) on first run.
$oldProfile = Join-Path $env:LOCALAPPDATA 'Frammarly\profile'
if ((Test-Path $oldProfile) -and -not (Test-Path $profileDir)) {
  New-Item -ItemType Directory -Force -Path (Split-Path $profileDir) | Out-Null
  Move-Item -Path $oldProfile -Destination $profileDir
}
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
$candidates = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$browser = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browser) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show('Plainproof needs Microsoft Edge or Google Chrome to run.', 'Plainproof') | Out-Null
  exit 1
}
Start-Process -FilePath $browser -ArgumentList @("--app=$uri", "--user-data-dir=`"$profileDir`"", '--window-size=1320,860', '--no-first-run', '--no-default-browser-check', '--disable-features=Translate')
