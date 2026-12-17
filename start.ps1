$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$app  = Join-Path $root '009.正式产品源码'

Write-Host "====================================" -ForegroundColor Cyan
Write-Host "  四级背词台 - 启动" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan

if (-not (Test-Path $app)) {
  Write-Host "找不到「009.正式产品源码」文件夹，是不是被删了？" -ForegroundColor Red
  exit 1
}
Set-Location $app

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "这台电脑没装 Node.js，请先装 LTS 版：https://nodejs.org" -ForegroundColor Red
  exit 1
}

Write-Host "[1/3] 构建前端..." -ForegroundColor Yellow
node scripts/build.mjs
if ($LASTEXITCODE -ne 0) {
  Write-Host "构建失败，把上面的报错发给我。" -ForegroundColor Red
  exit 1
}

Write-Host "[2/3] 检查本地服务..." -ForegroundColor Yellow
$alive = $false
try {
  $null = Invoke-WebRequest -Uri 'http://127.0.0.1:8788/' -UseBasicParsing -TimeoutSec 2
  $alive = $true
} catch { $alive = $false }

if (-not $alive) {
  Start-Process -FilePath 'node' -ArgumentList 'src/server.js' -WorkingDirectory $app -WindowStyle Minimized
  Start-Sleep -Seconds 3
  Write-Host "      服务已启动。" -ForegroundColor Yellow
} else {
  Write-Host "      服务本来就在跑，直接复用。" -ForegroundColor Yellow
}

Write-Host "[3/3] 用 Edge 打开..." -ForegroundColor Yellow
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe' }
if (Test-Path $edge) {
  Start-Process -FilePath $edge -ArgumentList 'http://127.0.0.1:8788/'
  Write-Host "      已用 Edge 打开 http://127.0.0.1:8788/" -ForegroundColor Green
} else {
  Start-Process 'http://127.0.0.1:8788/'
  Write-Host "      没找到 Edge，用默认浏览器打开了。" -ForegroundColor Green
}

Write-Host ""
Write-Host "搞定。若 Edge 里是空白或 404，按一下 F5 刷新。" -ForegroundColor Green
Write-Host "关掉这个窗口不会停服务。" -ForegroundColor Gray
