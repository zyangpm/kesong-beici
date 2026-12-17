@echo off
chcp 936 >nul
title CET4
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "start.ps1"
echo.
pause
