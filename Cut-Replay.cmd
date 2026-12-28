@echo off
rem @copyright Tomda (https://www.tomda.top)
rem @copyright UIED技术团队 (https://fsuied.com)
rem @author UIED技术团队
rem @createDate 2026-12-28
setlocal
set "input=%~f1"
cd /d "%~dp0"
if not defined input set "input=%CD%\examples\editor.flockcut.json"
if not exist "dist\Windows\web\cut.js" (
  start "" "web\index.html"
  exit /b
)
start "" "dist\Windows\CursorFlock.exe" --record "%input%" --cursors 48 --collaboration
