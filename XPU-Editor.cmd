@echo off
setlocal
cd /d "%~dp0" || exit /b 1
call runtime.cmd || echo Optional generator runtime unavailable. Extract the entire ZIP first.
build\studio.exe --editor
if errorlevel 1 pause