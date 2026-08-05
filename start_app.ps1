# Universal FloodGuard Assam PowerShell Launcher
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

# 1. Locate Python executable (prefer project .venv, fallback to system python)
$PythonExe = if (Test-Path "$ScriptDir\.venv\Scripts\python.exe") {
    "$ScriptDir\.venv\Scripts\python.exe"
} else {
    Get-Command python -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
}

if (-not $PythonExe) {
    $PythonExe = "python"
}

# 2. Locate Node.exe executable (check PATH, then standard Windows install locations)
$NodeExe = Get-Command node -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $NodeExe) {
    $PossiblePaths = @(
        "C:\Program Files\nodejs\node.exe",
        "C:\Program Files (x86)\nodejs\node.exe",
        "$env:LocalAppData\Programs\node\node.exe",
        "$env:LocalAppData\OpenAI\Codex\runtimes\cua_node\fb8898c05a62885e\bin\node.exe"
    )
    foreach ($path in $PossiblePaths) {
        if (Test-Path $path) {
            $NodeExe = $path
            break
        }
    }
}

if (-not $NodeExe) {
    $NodeExe = "node"
}

Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "          Launching FloodGuard Assam" -ForegroundColor Cyan
Write-Host "===================================================" -ForegroundColor Cyan
Write-Host "Python Runtime: $PythonExe" -ForegroundColor Gray
Write-Host "Node Runtime:   $NodeExe" -ForegroundColor Gray
Write-Host ""

# 3. Start Backend
Write-Host "Starting Backend API on Port 8000..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$ScriptDir`" && `"$PythonExe`" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"

# 4. Start Frontend
Write-Host "Starting Frontend UI on Port 5173..." -ForegroundColor Yellow
Start-Process cmd.exe -ArgumentList "/k cd /d `"$ScriptDir`" && `"$NodeExe`" `"node_modules\vite\bin\vite.js`""

# 5. Wait and open browser
Start-Sleep -Seconds 3
Write-Host "Opening http://localhost:5173 in browser..." -ForegroundColor Green
Start-Process "http://localhost:5173"
