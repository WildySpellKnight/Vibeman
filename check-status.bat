@echo off
echo ========================================
echo Vibeman System Status Check
echo ========================================
echo.

echo [1] Checking Backend (port 3001)...
netstat -ano | findstr ":3001" > nul
if %errorlevel% equ 0 (
    echo [OK] Backend is running on port 3001
) else (
    echo [FAIL] Backend is NOT running! Start it with: cd server ^&^& npm run dev
)

echo.
echo [2] Checking Dashboard (port 3000)...
netstat -ano | findstr ":3000" > nul
if %errorlevel% equ 0 (
    echo [OK] Dashboard is running on port 3000
) else (
    echo [FAIL] Dashboard is NOT running! Start it with: cd dashboard ^&^& npm run dev
)

echo.
echo [3] Testing Backend API...
curl -s http://localhost:3001 > nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Backend API responds
) else (
    echo [FAIL] Backend API not responding
)

echo.
echo ========================================
echo To start the system:
echo 1. Terminal 1: cd server ^&^& npm run dev
echo 2. Terminal 2: cd dashboard ^&^& npm run dev  
echo 3. Terminal 3: cd agent ^&^& python demo_privileged_user.py
echo ========================================
pause
