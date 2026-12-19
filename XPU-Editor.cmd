@echo off
cd /d "%~dp0"
build\studio.exe --editor
if errorlevel 1 pause