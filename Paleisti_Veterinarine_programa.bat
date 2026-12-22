@echo off
setlocal
set "APP_URL=file:///E:/New%%20folder/vetas3.html"

set "EDGE=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="%APP_URL%"
  exit /b 0
)

set "EDGE=%PROGRAMFILES(X86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="%APP_URL%"
  exit /b 0
)

set "CHROME=%PROGRAMFILES%\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" --app="%APP_URL%"
  exit /b 0
)

start "" "file:///E:/New%%20folder/vetas3.html"
