@echo off
cd /d "%~dp0"
build\studio.exe
if errorlevel 1 pause