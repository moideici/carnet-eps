@echo off
cd /d "%~dp0"
node src\serveur.mjs --ouvrir
if errorlevel 1 pause
