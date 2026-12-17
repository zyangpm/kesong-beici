@echo off
chcp 936 >nul
title 四级背词台 · 正式版
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo 没检测到 Node.js。请先装 Node 20 或更高版本：https://nodejs.org
  echo 装完再双击本文件即可。
  pause
  exit /b 1
)

echo [1/2] 构建前端（src\web 九个模块 -^> public\app.js）
call node scripts\build.mjs
if errorlevel 1 (
  echo 构建失败，先别急着打开，把上面的报错发出来。
  pause
  exit /b 1
)

echo [2/2] 启动本地服务 http://127.0.0.1:8788
start "cet4-server" /min cmd /c "node src\server.js"
timeout /t 2 >nul

rem 用 Edge 打开（不走默认浏览器）
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE="

if defined EDGE start "" "%EDGE%" "http://127.0.0.1:8788/"
if not defined EDGE start "" "http://127.0.0.1:8788/"

echo.
echo 已经用 Edge 打开 http://127.0.0.1:8788/
echo 关掉这个黑窗口不会停服务；要停服务就把 "cet4-server" 那个最小化窗口关掉。
echo.
pause
