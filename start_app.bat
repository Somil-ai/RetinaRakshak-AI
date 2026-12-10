@echo off
echo Starting RetinaRakshak AI...

start "RetinaRakshak Backend" cmd /k "cd /d D:\RetinaRakshak_AI\backend && venv\Scripts\activate && uvicorn app.main:app --reload --port 8000"
start "RetinaRakshak Frontend" cmd /k "cd /d D:\RetinaRakshak_AI\frontend && npm run dev"

timeout /t 4 /nobreak >nul
start http://localhost:5173