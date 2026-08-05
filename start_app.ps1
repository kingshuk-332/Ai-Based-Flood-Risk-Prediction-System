# FloodGuard Assam PowerShell Launcher
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

$NodeExe = "C:\Users\tehji\AppData\Local\OpenAI\Codex\runtimes\cua_node\fb8898c05a62885e\bin\node.exe"

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "          Launching FloodGuard Assam" -ForegroundColor Cyan
Write-Host "===================================================" -ForegroundColor Cyan

# 1. Start Backend
Write-Host "Starting Backend API on Port 8000..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$ScriptDir`" && .\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000"

# 2. Start Frontend
Write-Host "Starting Frontend UI on Port 5173..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$ScriptDir`" && `"$NodeExe`" `"node_modules\vite\bin\vite.js`""

# 3. Wait and open browser
Start-Sleep -Seconds 3
Write-Host "Opening http://localhost:5173 in browser..." -ForegroundColor Green
Start-Process "http://localhost:5173"
