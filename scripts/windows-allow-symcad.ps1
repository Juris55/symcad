# SymCad - allow the app in Windows Security (Defender).
#
# Windows Defender scans the program folder while SymCad runs. On a slow disk a
# scan can hold a file that the build or the autosave wants to write, and the app
# waits. This script adds the SymCad folders to the Defender exclusion list so a
# scan cannot block the program.
#
# Run it once, as administrator:
#   Right-click this file -> "Run with PowerShell" is NOT enough (no elevation).
#   Open PowerShell as administrator, then:
#     powershell -ExecutionPolicy Bypass -File scripts\windows-allow-symcad.ps1
#
# What it does: reads the folder of this project, adds every existing SymCad
# folder (app, data, installed copy) and the electron.exe / SymCad.exe processes
# to the Defender exclusions, then prints the result. Nothing else is changed.

param(
  [string]$AppFolder = ''
)

$ErrorActionPreference = 'Stop'

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host 'SymCad: šis skripts jāpalaiž ar administratora tiesībām.' -ForegroundColor Yellow
  Write-Host 'Atver PowerShell kā administrators un palaid:'
  Write-Host '  powershell -ExecutionPolicy Bypass -File scripts\windows-allow-symcad.ps1'
  exit 1
}

if (-not $AppFolder) {
  $AppFolder = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
}

if (-not (Get-Command Add-MpPreference -ErrorAction SilentlyContinue)) {
  Write-Host 'SymCad: Windows Defender cmdlets nav pieejami.' -ForegroundColor Yellow
  Write-Host 'Ja lieto citu antivīrusu (piem., Avast), pievieno SymCad mapi tā izņēmumos.'
  exit 2
}

$candidates = @(
  $AppFolder,
  (Join-Path $AppFolder 'data'),
  (Join-Path $AppFolder 'out'),
  (Join-Path $AppFolder 'node_modules\electron\dist'),
  (Join-Path $env:LOCALAPPDATA 'Programs\SymCad'),
  (Join-Path $env:APPDATA 'symcad')
)

$added = New-Object System.Collections.Generic.List[string]
foreach ($path in $candidates) {
  if (-not $path) { continue }
  if (-not (Test-Path -LiteralPath $path)) { continue }
  try {
    Add-MpPreference -ExclusionPath $path -ErrorAction Stop
    $added.Add($path)
    Write-Host "Atļauts: $path" -ForegroundColor Green
  } catch {
    Write-Host "Neizdevās atļaut: $path ($($_.Exception.Message))" -ForegroundColor Yellow
  }
}

foreach ($process in @('electron.exe', 'SymCad.exe')) {
  try {
    Add-MpPreference -ExclusionProcess $process -ErrorAction Stop
    $added.Add($process)
    Write-Host "Atļauts process: $process" -ForegroundColor Green
  } catch {
    Write-Host "Neizdevās atļaut procesu: $process ($($_.Exception.Message))" -ForegroundColor Yellow
  }
}

if ($added.Count -eq 0) {
  Write-Host 'SymCad: nekas netika pievienots. Pārbaudi mapes ceļu.' -ForegroundColor Yellow
  exit 3
}

Write-Host ''
Write-Host "Gatavs. Pievienoti $($added.Count) ieraksti." -ForegroundColor Cyan
Write-Host 'Palaid SymCad vēlreiz. Ja antivīruss joprojām bloķē, pievieno to pašu mapi arī sava antivīrusa izņēmumos.'
