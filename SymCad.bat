@echo off
rem SymCad - launcher.
rem
rem The build is refreshed BEFORE the window starts. Starting first and
rem rebuilding in the background left the old window (and the old hole/sketch
rem behaviour) in front, which looked like "nothing was fixed". A build that is
rem already up to date takes a fraction of a second; a real rebuild is short.
setlocal EnableExtensions
cd /d "%~dp0"

set "ELECTRON=%~dp0node_modules\electron\dist\electron.exe"

if not exist "%ELECTRON%" (
  echo SymCad runtime is missing.
  echo Run SymCad-sinhrona-pabuve.bat once to install dependencies and build.
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if not errorlevel 1 (
  node scripts\ensure-build.mjs
  if errorlevel 1 (
    echo.
    echo Build failed. Fix the errors above and try again.
    pause
    exit /b 1
  )
)

rem Close any previous SymCad/Electron window first. Otherwise Windows focuses the
rem old build and the user keeps seeing the previous version even after an update.
taskkill /F /IM electron.exe >nul 2>&1

rem Fix the Windows integrity label on the Electron binary. Some installers and
rem sandboxes mark electron.exe "Low integrity"; Windows then refuses every write
rem outside the app folder ("you need administrator rights") and can even block
rem opening Downloads in Explorer, with no antivirus involved. Medium is the
rem normal level for a program the user starts.
icacls "%ELECTRON%" /setintegritylevel Medium >nul 2>&1
icacls "%~dp0node_modules\electron\dist" /setintegritylevel "(OI)(CI)Medium" >nul 2>&1

rem Hand over to Electron directly. The old launcher used wscript.exe/SymCad.vbs,
rem which some antivirus products block as a script host; a direct executable
rem start needs no PowerShell, no Windows Script Host and no console helper.
start "" "%ELECTRON%" . --no-sandbox --hardware
exit /b 0
