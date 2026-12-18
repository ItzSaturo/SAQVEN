@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 (
 echo Install Node.js 24 or newer with npm first.
 goto finish
)
call npm ci --include=dev --no-audit --no-fund --ignore-scripts
if errorlevel 1 goto finish
call npm run build
if errorlevel 1 goto finish
call npm test
if errorlevel 1 goto finish
node deploy.mjs
:finish
pause
