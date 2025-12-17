#!/bin/bash

echo "============================================"
echo " Vibeman Monitoring System - Installation"
echo "============================================"
echo ""

echo "[1/3] Installing root dependencies..."
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to install root dependencies"
    exit 1
fi

echo ""
echo "[2/3] Installing server dependencies..."
cd server
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to install server dependencies"
    exit 1
fi
cd ..

echo ""
echo "[3/3] Installing dashboard dependencies..."
cd dashboard
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: Failed to install dashboard dependencies"
    exit 1
fi
cd ..

echo ""
echo "============================================"
echo " Installation Complete!"
echo "============================================"
echo ""
echo "  To install Python agent dependencies:"
echo "  cd agent"
echo "  python3 -m pip install -r requirements.txt"
echo ""
echo "  To start the system:"
echo "  npm run dev"
echo ""
echo "  Or use:"
echo "  ./start.sh"
echo ""
