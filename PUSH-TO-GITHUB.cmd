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

rem Obligatais solis: ASSET_VERSION pret dzivo vietni (skripts scripts/check-site-asset-version.mjs).
rem Bez ta versija var klusi atkapties un parlukuri paliek uz jau kesotiem URL.
rem Ja vajag push bez parbaudes (piem., nav interneta), palaid ar --skip-version-check.
if /i "%~1"=="--skip-version-check" (
  echo  !! ASSET_VERSION parbaude izlaista --skip-version-check del
  goto push
)

echo  Parbaudu ASSET_VERSION pret dzivo vietni...
call npm run --silent check:site-version
if errorlevel 1 (
  echo.
  echo  PARBAUDE NEIZDEVAS - push atcelts.
  echo  Parasti tas nozime: ASSET_VERSION views/layout.js ir zemaks par dzivo,
  echo  vai ari Node vel nav restartets pec augsupielades.
  echo  Pacel versiju ar:  npm run bump:site-version
  echo  Tad restarte Node un palaid so skriptu velreiz.
  pause
  exit /b 1
)
echo.

:push
set /p REPO=  Ielime GitHub repozitorija URL (tukss = atvert github.com/new): 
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
