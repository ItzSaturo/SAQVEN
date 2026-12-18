@echo off
cd /d "%~dp0"
if not exist node_modules\@simplewebauthn\server call npm ci --no-audit --no-fund --ignore-scripts
if errorlevel 1 goto finish
start "" http://localhost:4173
if exist .env (node --env-file=.env server.mjs) else (node server.mjs)
:finish
pause
