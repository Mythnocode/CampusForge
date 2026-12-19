@echo off
cd /d "%~dp0"
build\studio.exe --web
if errorlevel 1 pause