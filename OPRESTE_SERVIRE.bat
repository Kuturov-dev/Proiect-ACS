@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
echo ========================================
echo   Oprire Servere (Port 3000 și 5000)
echo ========================================
echo.

echo Oprind procesele de pe portul 5000 (Backend)...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr :5000 ^| findstr LISTENING') do (
    set PID=%%a
    taskkill /F /PID !PID! >nul 2>&1
    if !errorlevel!==0 (
        echo ✅ Proces oprit pe portul 5000 (PID: !PID!)
    )
)

echo Oprind procesele de pe portul 3000 (Frontend)...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr :3000 ^| findstr LISTENING') do (
    set PID=%%a
    taskkill /F /PID !PID! >nul 2>&1
    if !errorlevel!==0 (
        echo ✅ Proces oprit pe portul 3000 (PID: !PID!)
    )
)

timeout /t 2 >nul

echo.
echo ✅ Serverele au fost oprite!
echo.
pause
