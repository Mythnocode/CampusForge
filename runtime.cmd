@echo off
cd /d "%~dp0" || exit /b 1
set "PATH=%CD%\build;%PATH%"
if exist build\ready-960684c9c8f1 if exist build\node.exe if exist mcp\node_modules\@modelcontextprotocol\sdk\package.json exit /b 0
if not exist runtime.zip exit /b 1
"%SystemRoot%\System32\tar.exe" -xf runtime.zip 1>&2
if errorlevel 1 exit /b 1
type nul >build\ready-960684c9c8f1
exit /b 0
