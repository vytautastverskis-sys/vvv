@echo off
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 registro_jungtis.py
  pause
  exit /b
)
where python >nul 2>nul
if not errorlevel 1 (
  python registro_jungtis.py
  pause
  exit /b
)
echo Reikalingas Python 3 is https://www.python.org/downloads/
pause
