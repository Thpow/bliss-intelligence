@echo off
cd /d "%~dp0"
curl.exe -fsS http://127.0.0.1:4317/ -o NUL 2>NUL || start "Meridian" node server.mjs
for /l %%i in (1,1,15) do (
  curl.exe -fsS http://127.0.0.1:4317/ -o NUL 2>NUL && goto ready
  timeout /t 1 >NUL
)
echo Check the server window for startup errors.
pause
exit /b 1
:ready
start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:4317
