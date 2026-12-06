# Adds Plainproof to the Start menu and the desktop. Run once: right-click > Run with PowerShell.
$root = $PSScriptRoot
$shell = New-Object -ComObject WScript.Shell
$targets = @(
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Plainproof.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Plainproof.lnk')
)
foreach ($path in $targets) {
  $lnk = $shell.CreateShortcut($path)
  $lnk.TargetPath = (Get-Command powershell.exe).Source
  $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$root\launch.ps1`""
  $lnk.WorkingDirectory = $root
  $lnk.IconLocation = "$root\app\plainproof.ico"
  $lnk.WindowStyle = 7
  $lnk.Description = 'Plainproof writing assistant'
  $lnk.Save()
  Write-Host "Created $path"
}
Write-Host 'Done. Search "Plainproof" in the Start menu.'
