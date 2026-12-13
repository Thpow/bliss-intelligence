@echo off
cd /d "%~dp0"
if not exist "%APPDATA%\obsidian\obsidian.json" (
  node register-vault.mjs
)
start "" "%LOCALAPPDATA%\Programs\Obsidian\Obsidian.exe" "obsidian://open?vault=vault&file=Meridian"
