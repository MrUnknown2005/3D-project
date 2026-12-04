@echo off
setlocal
pushd "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch.ps1"
set "HomeDesignerExit=%ERRORLEVEL%"
popd
if not "%HomeDesignerExit%"=="0" pause
exit /b %HomeDesignerExit%
