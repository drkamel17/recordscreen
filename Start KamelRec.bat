@echo off
cd /d "%~dp0"

echo 1 - Mode developpement (npm run dev)
echo 2 - Executable portable
choice /c 12 /n /m "Choix [1/2] : "
if errorlevel 2 goto exe

call npm run dev
exit /b 0

:exe
if exist "dist\KamelRec-1.0.0-Portable.exe" (
  start "" "dist\KamelRec-1.0.0-Portable.exe"
  exit /b 0
)
echo Executable introuvable. Lancez "npm run dist:portable" pour le creer.
pause
