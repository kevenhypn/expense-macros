@echo off
setlocal DisableDelayedExpansion
title Expense Macros - Expo Go
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Setup-Windows.ps1"
if errorlevel 1 (
  echo.
  echo Setup or Metro stopped. Read the message above and see WINDOWS-SETUP.md.
  pause
  exit /b 1
)
endlocal
