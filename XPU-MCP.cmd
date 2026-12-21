@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>&1 || goto missing
if exist mcp\dist\server.js if exist mcp\node_modules\@modelcontextprotocol\sdk\package.json goto run
where npm.cmd >nul 2>&1 || goto missing
call npm.cmd --prefix mcp ci --include=dev --ignore-scripts --no-audit --no-fund 1>&2 || exit /b 1
call npm.cmd --prefix mcp run build 1>&2 || exit /b 1
:run
node mcp\dist\server.js
exit /b %errorlevel%
:missing
echo Install Node.js LTS with npm to use CampusForge MCP. 1>&2
exit /b 1
