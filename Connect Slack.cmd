@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -File ".\slack\connect.ps1"
pause
