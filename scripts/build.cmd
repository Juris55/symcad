@echo off
rem Builds SymCad with a project-local temp folder.
rem Windows sometimes denies esbuild the deletion of its temp file in
rem %LOCALAPPDATA%\Temp (antivirus or folder permissions); pointing TEMP/TMP at
rem .tmp inside the project avoids that and keeps the leftovers inspectable.
setlocal EnableExtensions
cd /d "%~dp0.."

if not exist ".tmp" mkdir ".tmp"
set "TEMP=%CD%\.tmp"
set "TMP=%CD%\.tmp"

call npm run build
set "CODE=%ERRORLEVEL%"
exit /b %CODE%
