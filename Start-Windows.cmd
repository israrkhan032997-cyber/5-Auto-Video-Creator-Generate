@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS from https://nodejs.org/ and reopen this file.
 pause
 exit /b 1
)
if not exist dist\index.html (
 call npm ci --ignore-scripts
 if errorlevel 1 goto fail
 call npm run build
 if errorlevel 1 goto fail
)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:4188"
if exist runtime.cjs (
 node runtime.cjs
) else (
 node server.mjs
)
:fail
pause
