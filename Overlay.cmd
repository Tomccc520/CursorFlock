@echo off
rem Copyright Tomda https://www.tomda.top - UIED https://fsuied.com
setlocal
cd /d "%~dp0"
if not exist "dist\Windows\CursorFlock.exe" (
  echo Desktop build not found. Opening the browser player.
  start "" "web\index.html"
  exit /b
)
start "" "dist\Windows\CursorFlock.exe" --overlay --long-demo
