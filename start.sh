#!/bin/bash

echo "============================================"
echo " Vibeman Monitoring System - Quick Start"
echo "============================================"
echo ""

echo "[1/3] Starting Backend Server..."
cd server && npm run dev &
SERVER_PID=$!
cd ..
sleep 3

echo "[2/3] Starting Dashboard..."
cd dashboard && npm run dev &
DASHBOARD_PID=$!
cd ..
sleep 3

echo ""
echo "============================================"
echo " System Started Successfully!"
echo "============================================"
echo ""
echo "  Backend:   http://localhost:3001"
echo "  Dashboard: http://localhost:3000"
echo ""
echo "  To start an agent, run in new terminal:"
echo "  cd agent"
echo "  python3 agent.py"
echo ""
echo "  Or run demo:"
echo "  cd agent"
echo "  python3 demo_privileged_user.py"
echo ""
echo "  Press Ctrl+C to stop all services..."
echo ""

trap "kill $SERVER_PID $DASHBOARD_PID; exit" INT TERM

wait
