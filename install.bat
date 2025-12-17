@echo off
echo ============================================
echo  Vibeman Monitoring System - Installation
echo ============================================
echo.

echo [1/3] Installing root dependencies...
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install root dependencies
    pause
    exit /b 1
)

echo.
echo [2/3] Installing server dependencies...
cd server
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install server dependencies
    pause
    exit /b 1
)
cd ..

echo.
echo [3/3] Installing dashboard dependencies...
cd dashboard
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install dashboard dependencies
    pause
    exit /b 1
)
cd ..

echo.
echo ============================================
echo  Installation Complete!
echo ============================================
echo.
echo  To install Python agent dependencies:
echo  cd agent
echo  python -m pip install -r requirements.txt
echo.
echo  To start the system:
echo  npm run dev
echo.
echo  Or use:
echo  start.bat
echo.
pause
