@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
.venv\Scripts\graphify.exe extract ..\sas-geo-intelligence\crates\wwv-broker\src --code-only --out . --max-workers 2 || exit /b 1
.venv\Scripts\graphify.exe export obsidian --graph graphify-out\graph.json --dir vault\Graphify || exit /b 1
echo Restart Meridian to reload the broker code graph.
