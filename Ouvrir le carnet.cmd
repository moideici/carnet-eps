@echo off
cd /d "%~dp0"
node src\serveur-pc.mjs --ouvrir
if errorlevel 1 pause
