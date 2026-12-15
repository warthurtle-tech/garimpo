@echo off
chcp 65001 >nul
title Montador de sites do Garimpo
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta o Node.js neste computador. Instale em https://nodejs.org e abra de novo.
  pause
  exit /b 1
)
node montador.mjs
pause
