# Builds an Avast submission pack for the newest SymCad installer.
# Run after `npm run build:win`:
#   npm run prepare:avast
#   npm run prepare:avast -- -Installer "dist\SymCad-0.14.0-setup-x64.exe" -Detection "Win32:Malware-gen" -AlertId "W123456789"
#
# The pack holds exactly one file, packed in a ZIP (Avast accepts one file per
# archive), a README with the detection details, and a SUBMIT.txt with the
# official Avast forms. Nothing is uploaded by this script.

param(
  [string]$Installer = '',
  [string]$Detection = '',
  [string]$AlertId = '',
  [string]$Email = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'

if (-not (Test-Path $dist)) {
  Write-Host "No dist folder. Run 'npm run build:win' first."
  exit 1
}

# Prefer the NSIS installer: the portable EXE unpacks itself to %TEMP%, which
# is a common source of antivirus warnings.
if (-not $Installer) {
  # A failed NSIS build leaves a small stub (a few hundred KB) that is not an
  # installer. Ignore such files and fall back to the portable EXE.
  $minSize = 20MB
  $setup = Get-ChildItem $dist -Filter 'SymCad-*-setup-*.exe' -ErrorAction SilentlyContinue |
    Where-Object { $_.Length -gt $minSize } |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $setup) {
    $setup = Get-ChildItem $dist -Filter 'SymCad-*-portable-*.exe' -ErrorAction SilentlyContinue |
      Where-Object { $_.Length -gt $minSize } |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1
  }
  if (-not $setup) {
    Write-Host 'No complete SymCad installer found in dist (the NSIS build may have failed).'
    Write-Host 'Run: npm run build:win   (add the project folder to Avast exclusions first)'
    exit 1
  }
  $Installer = $setup.FullName
}

$file = Get-Item $Installer
if (-not $file.Exists) {
  Write-Host "File not found: $Installer"
  exit 1
}
$fileVersion = $file.VersionInfo.ProductVersion
if (-not $fileVersion) { $fileVersion = $file.VersionInfo.FileVersion }
$hash = (Get-FileHash -Algorithm SHA256 -Path $file.FullName).Hash
$signature = Get-AuthenticodeSignature -FilePath $file.FullName
$signer = if ($signature.SignerCertificate) { $signature.SignerCertificate.Subject } else { '-' }
$sizeMb = [math]::Round($file.Length / 1MB, 1)

$out = Join-Path $dist 'avast-submission'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$zip = Join-Path $out ($file.BaseName + '.zip')
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path $file.FullName -DestinationPath $zip -CompressionLevel Optimal

$readme = @(
  'SymCad - Avast false positive submission',
  '========================================',
  '',
  "Product:        SymCad (local CAD workspace for Windows)",
  "File:           $($file.Name)",
  "Version:        $fileVersion",
  "Size:           $sizeMb MB",
  "SHA-256:        $hash",
  "Signature:      $($signature.Status)",
  "Signed by:      $signer",
  '',
  'Detection details (fill in from the Avast alert):',
  "Detection name: $(if ($Detection) { $Detection } else { '<copy from the Avast alert>' })",
  "Alert ID:       $(if ($AlertId) { $AlertId } else { '<copy from the bottom of the alert>' })",
  "Contact email:  $(if ($Email) { $Email } else { '<your email>' })",
  '',
  'What the program does:',
  'SymCad is a local-first CAD program. It creates and edits 3D parts, and it',
  'exports STL, OBJ, PLY and GLB files. It needs no account and no network',
  'connection for its main work. It can check for updates on GitHub, and a',
  'local AI helper is optional and off by default. It writes only to its own',
  'application folder, the chosen document folder and the user profile.',
  '',
  'The program is a normal Electron application. It does not hide its files,',
  'does not install a background service, and does not change system settings.',
  '',
  'Submission pages:',
  '  False positive: https://www.avast.com/submit-a-sample',
  '  Whitelisting:   https://www.avast.com/whitelist-program-registration',
  '',
  'Upload the ZIP file, not the EXE: Avast accepts one file inside a ZIP.',
  'The ZIP must not have a password.'
)
Set-Content -Path (Join-Path $out 'README.txt') -Value $readme -Encoding ASCII

$submit = @(
  'How to submit this pack to Avast',
  '===============================',
  '',
  'A. Report the current false positive (fastest, per file):',
  '   1. Open https://www.avast.com/submit-a-sample',
  '   2. Choose False positive, then File.',
  '   3. Fill in your email, the detection name and the Alert ID from the',
  '      Avast alert.',
  '   4. Attach the ZIP from this folder (one file only, no password).',
  '   5. Describe the program briefly (see README.txt).',
  '   6. Tick the captcha and submit. Avast does not answer every report;',
  '      check again after about 24 hours with updated virus definitions.',
  '',
  'B. Join the free Whitelisting Program (for future releases):',
  '   1. Open https://www.avast.com/whitelist-program-registration',
  '   2. Use a company domain email if you have one. A public mailbox such as',
  '      @gmail.com can be refused.',
  '   3. Describe SymCad and attach one installer (the form allows 60 MB; for',
  '      a larger file, wait for the SFTP credentials).',
  '   4. After approval you get SFTP access to whitelisting.avast.com, port 22.',
  '      Upload a ZIP to the data folder. Files are usually processed within',
  '      24 hours, and you get no reply.',
  '',
  'C. Use the same publisher identity for every release. A signed file with a',
  '   stable signer builds reputation. Upload each new installer after it is',
  '   signed, or upload the whole set once you have SFTP access.',
  '',
  'D. Check the result:',
  '   1. Update Avast virus definitions.',
  '   2. Scan the file again.',
  '   3. If it is still flagged, submit it again with the same details and',
  '      mention that the previous report was confirmed clean.'
)
Set-Content -Path (Join-Path $out 'SUBMIT.txt') -Value $submit -Encoding ASCII

Write-Host ''
Write-Host "File:      $($file.FullName)"
Write-Host "Version:   $fileVersion"
Write-Host "Size:      $sizeMb MB"
Write-Host "SHA-256:   $hash"
Write-Host "Signature: $($signature.Status) ($signer)"
Write-Host "Pack:      $zip"
Write-Host "Details:   $(Join-Path $out 'README.txt')"
Write-Host ''
if ($signature.Status -ne 'Valid') {
  Write-Host 'WARNING: the file is not signed. Avast is much more likely to flag it.'
  Write-Host 'See docs/security-lv.md, section "Koda paraksts".'
}
if ($sizeMb -gt 60) {
  Write-Host 'NOTE: the file is larger than 60 MB, so the whitelist web form will not take it.'
  Write-Host 'Use the false positive form (up to 500 MB) or the SFTP upload.'
}
Write-Host 'Nothing was uploaded. Open SUBMIT.txt for the exact steps.'
