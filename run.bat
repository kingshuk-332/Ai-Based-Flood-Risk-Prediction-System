@echo off
title FloodGuard Assam Launcher
echo ===================================================
echo           Launching FloodGuard Assam
echo ===================================================
echo.

:: 1. Start Python FastAPI Backend in background window
echo Starting Backend API (Port 8000)...
start "FloodGuard Backend API" cmd /k ".\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000"

:: 2. Start React Vite Frontend in background window
echo Starting Frontend UI (Port 5173)...
start "FloodGuard Frontend UI" cmd /k "npm run dev"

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
