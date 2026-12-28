@echo off
rem Copyright Tomda https://www.tomda.top - UIED https://fsuied.com
setlocal
cd /d "%~dp0"
if not exist "dist\Windows\CursorFlock.exe" (
  start "" "web\index.html"
  exit /b
)
if not exist "dist\long-task.jsonl" (
  py -3 examples\long_task.py dist\long-task.jsonl
  if errorlevel 1 exit /b 1
)
start "" "dist\Windows\CursorFlock.exe" --record "%~dp0dist\long-task.jsonl"
