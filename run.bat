@echo off
title FloodGuard Assam Launcher
cd /d "%~dp0"

:: Ensure Node.js runtime is in PATH
set "PATH=%PATH%;C:\Users\tehji\AppData\Local\OpenAI\Codex\runtimes\cua_node\fb8898c05a62885e\bin"

echo ===================================================
echo           Launching FloodGuard Assam
echo ===================================================
echo Working Directory: %CD%
echo.

:: 1. Start Python FastAPI Backend
echo Starting Backend API (Port 8000)...
start "FloodGuard Backend API" cmd /k "cd /d "%~dp0" && .\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000"

:: 2. Start React Vite Frontend
echo Starting Frontend UI (Port 5173)...
start "FloodGuard Frontend UI" cmd /k "cd /d "%~dp0" && set "PATH=%%PATH%%;C:\Users\tehji\AppData\Local\OpenAI\Codex\runtimes\cua_node\fb8898c05a62885e\bin" && .\.node_modules\.bin\vite.cmd"

:: 3. Wait 3 seconds for servers to initialize
timeout /t 3 /nobreak >nul

:: 4. Open default web browser to the app
echo Opening App in Browser...
start http://localhost:5173

echo.
echo ===================================================
echo App launched! Both servers are running.
echo Access URL: http://localhost:5173
echo ===================================================
timeout /t 5 >nul
