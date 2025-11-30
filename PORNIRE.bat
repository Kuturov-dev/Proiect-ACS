@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
echo ========================================
echo   Event Photo App - Pornire
echo ========================================
echo.

REM Detecteaza IP-ul WiFi real (nu VMware, nu localhost)
REM Foloseste scriptul Node.js pentru detectare precisa
set IP=NOT_FOUND

REM Verifica daca Node.js este disponibil si backend-ul exista
where node >nul 2>&1
if !errorlevel!==0 (
    if exist "backend\scripts\get-ip.js" (
        REM Foloseste scriptul Node.js pentru detectare IP
        pushd backend
        for /f "delims=" %%i in ('node scripts\get-ip.js 2^>nul') do (
            set "IP=%%i"
            popd
            goto :ip_found
        )
        popd
    )
)

REM Fallback la metoda batch daca Node.js nu este disponibil
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4 Address"') do (
    set "TEMPIP=%%a"
    set "TEMPIP=!TEMPIP: =!"
    if not "!TEMPIP!"=="" (
        echo !TEMPIP! | findstr /r "^[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*$" >nul 2>&1
        if !errorlevel!==0 (
            echo !TEMPIP! | findstr /r "^127\." >nul 2>&1
            if !errorlevel!==1 (
                echo !TEMPIP! | findstr /r "^169\.254\." >nul 2>&1
                if !errorlevel!==1 (
                    echo !TEMPIP! | findstr /r "^192\.168\.52\." >nul 2>&1
                    if !errorlevel!==1 (
                        echo !TEMPIP! | findstr /r "^192\.168\.232\." >nul 2>&1
                        if !errorlevel!==1 (
                            set "IP=!TEMPIP!"
                            goto :ip_found
                        )
                    )
                )
            )
        )
    )
)

:ip_found
if "!IP!"=="NOT_FOUND" (
    echo [EROARE] Nu s-a gasit IP WiFi/LAN valid
    echo Verifica conexiunea la WiFi
    set IP=localhost
) else (
    echo [OK] IP WiFi detectat: !IP!
)

echo.

REM Opreste procesele existente
echo Oprind procesele existente...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr :5000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr :3000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)
timeout /t 2 >nul

echo.
echo Pornesc Backend-ul...
start "Event Photo App - Backend" cmd /k "cd backend && npm start"

timeout /t 5 >nul

echo.
echo Pornesc Frontend-ul...
cd frontend

REM Creeaza .env daca nu exista (pentru configurare acces din retea)
if not exist ".env" (
    echo HOST=0.0.0.0 > .env
    echo PORT=3000 >> .env
    echo BROWSER=none >> .env
    echo WDS_SOCKET_HOST=0.0.0.0 >> .env
    echo WDS_SOCKET_PORT=3000 >> .env
    echo [INFO] Fisier .env creat pentru acces din retea
)

REM Foloseste 0.0.0.0 pentru a permite acces pe localhost SI din retea
REM React Scripts va citi din .env, dar setam si aici pentru siguranta
set HOST=0.0.0.0
set PORT=3000
set BROWSER=none
set WDS_SOCKET_HOST=0.0.0.0
set WDS_SOCKET_PORT=3000

echo.
echo ========================================
echo   Servere pornite!
echo ========================================
echo.
echo Local:  http://localhost:3000
if "!IP!"=="NOT_FOUND" (
    echo Retea:  IP-ul nu a fost detectat
    echo.
    echo NOTA: Backend-ul va afisa IP-ul corect cand pornește
) else (
    echo Retea:  http://!IP!:3000
    echo.
    echo Pentru acces de pe telefon:
    echo    http://!IP!:3000
)
echo.

npm start

