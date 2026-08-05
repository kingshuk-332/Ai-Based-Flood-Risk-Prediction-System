@echo off
title FloodGuard Assam Launcher
cd /d "%~dp0"

echo ===================================================
echo           Launching FloodGuard Assam
echo ===================================================
echo.

set "PYTHON_EXE="
if exist "%~dp0.venv\Scripts\python.exe" set "PYTHON_EXE=%~dp0.venv\Scripts\python.exe"
if not defined PYTHON_EXE set "PYTHON_EXE=python"

set "NODE_EXE="
where node >nul 2>nul
if not errorlevel 1 set "NODE_EXE=node"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE if exist "%LocalAppData%\Programs\node\node.exe" set "NODE_EXE=%LocalAppData%\Programs\node\node.exe"
if not defined NODE_EXE if exist "%LocalAppData%\OpenAI\Codex\runtimes\cua_node\fb8898c05a62885e\bin\node.exe" set "NODE_EXE=%LocalAppData%\OpenAI\Codex\runtimes\cua_node\fb8898c05a62885e\bin\node.exe"

echo Python Runtime: %PYTHON_EXE%
echo Node Runtime:   %NODE_EXE%
echo.

echo Starting Backend API (Port 8000)...
start "FloodGuard Backend API" cmd /k "cd /d "%~dp0" && "%PYTHON_EXE%" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"

echo Starting Frontend UI (Port 5173)...
start "FloodGuard Frontend UI" cmd /k "cd /d "%~dp0" && "%NODE_EXE%" node_modules\vite\bin\vite.js"

timeout /t 3 /nobreak >nul
start http://localhost:5173

echo.
echo ===================================================
echo App launched! Both servers are running.
echo Access URL: http://localhost:5173
echo ===================================================
timeout /t 5 >nul
