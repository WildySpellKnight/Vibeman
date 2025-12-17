@echo off
echo ============================================
echo  Vibeman Monitoring System - Quick Start
echo ============================================
echo.

echo [1/3] Starting Backend Server...
start "Vibeman Server" cmd /k "cd server && npm run dev"
timeout /t 3 /nobreak >nul

echo [2/3] Starting Dashboard...
start "Vibeman Dashboard" cmd /k "cd dashboard && npm run dev"
timeout /t 3 /nobreak >nul

echo [3/3] Opening Dashboard in Browser...
timeout /t 5 /nobreak >nul
start http://localhost:3000

echo.
echo ============================================
echo  System Started Successfully!
echo ============================================
echo.
echo  Backend:   http://localhost:3001
echo  Dashboard: http://localhost:3000
echo.
echo  To start an agent, run in new terminal:
echo  cd agent
echo  python agent.py
echo.
echo  Or run demo:
echo  cd agent
echo  python demo_privileged_user.py
echo.
echo  Press any key to exit this window...
pause >nul
