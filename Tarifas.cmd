@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "NEXT_TELEMETRY_DISABLED=1"
node -e "process.exit(process.versions.node.split('.')[0] === '24' ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Node.js 24.x is required. See README.md for Windows setup.
  pause
  popd
  exit /b 1
)
node tools\local.mjs --setup
set "status=%errorlevel%"
if not "%status%"=="0" pause
popd
exit /b %status%
