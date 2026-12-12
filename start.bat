@echo off
chcp 65001 >nul
rem RealTax one-click start (Windows): double-click this file.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18+ is required: https://nodejs.org
  pause
  exit /b 1
)
node scripts\dev.mjs %*
if errorlevel 1 pause
