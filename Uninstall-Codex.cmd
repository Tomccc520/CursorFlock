@echo off
rem Copyright Tomda https://www.tomda.top - UIED https://fsuied.com
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set PYTHONUTF8=1
where py >nul 2>&1
if errorlevel 1 (
  python Tools\connect.py uninstall
) else (
  py -3 Tools\connect.py uninstall
)
if errorlevel 1 echo Check Python 3 and Codex CLI.
pause
