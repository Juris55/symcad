@echo off
rem SymCad - build-then-start launcher.
rem
rem Synchronous mode kept on purpose: it compares sources with out\, rebuilds
rem first, and only then starts the app. Use it after installing dependencies,
rem after big changes, or when you want to be sure the window that opens is the
rem exact current build. SymCad.bat starts instantly instead and rebuilds in the
rem background.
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

rem Stale builds were the reason "new" features only worked in the agent's own
rem session: the sources are newer than out\, so rebuild whenever that happens.
where node >nul 2>nul
if not errorlevel 1 (
  node scripts\ensure-build.mjs
  if errorlevel 1 (
    echo.
    echo Build failed. Fix the errors above and try again.
    pause
    exit /b 1
  )
) else if not exist "out\renderer\index.html" (
  echo Building SymCad from the current sources...
  call npm run build
  if errorlevel 1 (
    echo.
    echo Build failed. Fix the errors above and try again.
    pause
    exit /b 1
  )
)

rem Hand over to Electron directly: no PowerShell, no Windows Script Host and no
rem wscript.exe, which antivirus products commonly inspect or block.
start "" "%ELECTRON%" . --no-sandbox --hardware
exit /b 0
