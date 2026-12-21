@echo off
setlocal
cd /d "%~dp0" || exit /b 1
call runtime.cmd || exit /b 1
"build\node.exe" "mcp\dist\server.js"
exit /b %errorlevel%
