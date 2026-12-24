@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   VMVT vaistu korteliu ir oficialiu PDF parsiuntejas
echo ============================================================
echo.
echo Nutempk i si langa savo programos JSON kopija (pvz. vet_kopija_....json),
echo data.gov.lt JSON kataloga arba .txt vaistu sarasa ir spausk Enter:
set /p INPUT_FILE=Failo kelias: 
set "INPUT_FILE=%INPUT_FILE:"=%"

if "%INPUT_FILE%"=="" (
  echo Failas nenurodytas. Darbas baigtas.
  pause
  exit /b 1
)

where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "%~dp0vmvt_parsiuntejas.py" "%INPUT_FILE%" --only-lt
) else (
  python "%~dp0vmvt_parsiuntejas.py" "%INPUT_FILE%" --only-lt
)

echo.
echo Baigta! Rezultatai issaugoti aplanke: %~dp0vmvt_duomenys
pause
