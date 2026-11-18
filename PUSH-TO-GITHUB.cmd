@echo off
setlocal
cd /d "%~dp0"
echo.
echo  SymCad - augsupielade GitHub
echo  ============================
echo.
echo  1. Atver https://github.com/new
echo  2. Izveido TUKSU repozitoriju (bez README, bez .gitignore)
echo  3. Nokope ta HTTPS adresi, piem.:
echo     https://github.com/tavs-vards/symcad.git
echo.
set /p REPO=  Ielime GitHub repozitorija URL: 
if "%REPO%"=="" (
  echo Nav URL. Atveru github.com/new...
  start "" "https://github.com/new"
  pause
  exit /b 1
)
git remote remove origin >nul 2>nul
git remote add origin "%REPO%"
echo.
echo  Push uz %REPO% ...
git push -u origin main
if errorlevel 1 (
  echo.
  echo  Push neizdevas. Parbaudi, vai esi piesledzies GitHub un vai repo ir tukšs.
) else (
  echo.
  echo  Gatavs! Tagad GitHub - Actions - Build and release - Run workflow.
)
pause
