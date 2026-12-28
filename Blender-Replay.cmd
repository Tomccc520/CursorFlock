@echo off
rem @copyright Tomda (https://www.tomda.top)
rem @copyright UIED技术团队 (https://fsuied.com)
rem @author UIED技术团队
rem @createDate 2026-12-28
rem 独立运行，无需注册插件。
python "%~dp0Tools\preview_blender.py" %*
if errorlevel 1 pause
