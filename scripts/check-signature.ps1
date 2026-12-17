# Reports the Authenticode signature of the built SymCad files.
# Run after `npm run build:win`:   npm run check:signature
# An unsigned file is what makes Avast and SmartScreen warn about the app.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
if (-not (Test-Path $dist)) {
  Write-Host "Nav mapes $dist - vispirms palaid: npm run build:win"
  exit 1
}

$files = @()
$files += Get-ChildItem $dist -Filter 'SymCad-*' -ErrorAction SilentlyContinue |
  Where-Object { $_.Extension -in '.exe', '.msi' }
# The installed application and its uninstaller live inside the unpacked
# folder. Both carry a signature, and both are worth checking.
$unpacked = Join-Path $dist 'win-unpacked'
if (Test-Path $unpacked) {
  $files += Get-ChildItem $unpacked -Filter '*.exe' -ErrorAction SilentlyContinue
}
if (-not $files) {
  Write-Host 'Dist mapa nav SymCad instalatoru.'
  exit 1
}

$unsigned = 0
foreach ($file in $files) {
  $signature = Get-AuthenticodeSignature -FilePath $file.FullName
  $status = $signature.Status
  $subject = if ($signature.SignerCertificate) { $signature.SignerCertificate.Subject } else { '-' }
  $hash = (Get-FileHash -Algorithm SHA256 -Path $file.FullName).Hash
  Write-Host ("{0}: {1} ({2})" -f $file.Name, $status, $subject)
  Write-Host ("  SHA-256 {0}" -f $hash)
  if ($status -ne 'Valid') { $unsigned += 1 }
}

if ($unsigned -gt 0) {
  Write-Host ''
  Write-Host "Neparakstiti faili: $unsigned. Bez paraksta Avast var bridinat."
  Write-Host 'Skatit docs/security-lv.md sadalu "Koda paraksts".'
  exit 2
}
Write-Host 'Visi faili ir parakstiti un paraksts ir derigs.'
