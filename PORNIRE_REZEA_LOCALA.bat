@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
echo ========================================
echo   Event Photo App - Pornire Rețea Locală
echo ========================================
echo.
echo IMPORTANT: Acest script configurează aplicația pentru acces
echo            din toate dispozitivele conectate la aceeași WiFi!
echo.

REM Obține IP-ul local corect - metodă simplificată care funcționează cu caractere non-ASCII
set IP=localhost
set FOUND=0

REM Extrage IP-uri direct din output-ul ipconfig
REM Caută linii cu IPv4 și extrage IP-ul (ultima parte după ":")
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i /r "IPv4.*[0-9]"') do (
    REM Elimină spațiile
    set "TEMPIP=%%a"
    set "TEMPIP=!TEMPIP: =!"
    if not "!TEMPIP!"=="" (
        REM Verifică că este un IP valid (format xxx.xxx.xxx.xxx)
        echo !TEMPIP! | findstr /r "^[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*$" >nul 2>&1
        if !errorlevel!==0 (
            REM Exclude loopback (127.x.x.x) și link-local (169.254.x.x)
            echo !TEMPIP! | findstr /r "^127\." >nul 2>&1
            if !errorlevel!==1 (
                echo !TEMPIP! | findstr /r "^169\.254\." >nul 2>&1
                if !errorlevel!==1 (
                    REM IP valid găsit! Preferă IP-uri care nu se termină cu .1 (router-uri/virtuale)
                    echo !TEMPIP! | findstr /r "\.1$" >nul 2>&1
                    if !errorlevel!==0 (
                        REM Acesta se termină cu .1 - salvează-l ca fallback, dar continuă căutarea
                        if "!FOUND!"=="0" (
                            set "IP=!TEMPIP!"
                            set FOUND=1
                        )
                    ) else (
                        REM IP mai bun găsit (nu se termină cu .1) - folosește-l imediat
                        set "IP=!TEMPIP!"
                        set FOUND=1
                        goto :found_ip
                    )
                )
            )
        )
    )
)

:found_ip
echo.
echo ========================================
echo   📍 IP Local: !IP!
echo ========================================
echo.

if "!FOUND!"=="0" (
    echo ⚠️  Nu s-a putut detecta IP-ul local!
    echo    Verifică manual cu: ipconfig
    echo.
) else (
    echo ✅ IP Local detectat: !IP!
    echo.
)

echo ========================================
echo   Informații de Acces
echo ========================================
echo.
echo 🖥️  Backend (PC):  http://localhost:5000
echo 🌐 Backend (Rețea): http://!IP!:5000
echo.
echo 🖥️  Frontend (PC):  http://localhost:3000
echo 🌐 Frontend (Rețea): http://!IP!:3000
echo.
echo 📱 Pentru Android/iOS:
echo    Accesează: http://!IP!:3000
echo.
echo ========================================
echo.

REM Verifică și creează backend/.env
if not exist "backend\.env" (
    echo [⚠️] Fișierul backend\.env nu există!
    if exist "backend\env.example" (
        echo Copiez env.example în .env...
        copy "backend\env.example" "backend\.env" >nul
        echo ✅ Fișierul .env creat!
    )
)

REM Verifică și creează frontend/.env
if not exist "frontend\.env" (
    echo [⚠️] Fișierul frontend\.env nu există!
    echo Creez fișierul .env pentru frontend...
    (
        echo REACT_APP_API_URL=http://localhost:5000/api
    ) > frontend\.env
    echo ✅ Fișierul .env creat în frontend!
)

echo.
echo ========================================
echo   Oprind procesele existente...
echo ========================================
echo.
echo Verific și opresc procesele de pe porturile 5000 și 3000...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr :5000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr :3000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)
timeout /t 2 >nul

echo.
echo ========================================
echo   Pornesc Backend-ul...
echo ========================================
echo.
start "Event Photo App - Backend" cmd /k "cd backend && echo Backend rulează pe toate interfețele (0.0.0.0) && npm start"

REM Așteaptă 5 secunde pentru ca backend-ul să pornească
timeout /t 5 >nul

echo.
echo ========================================
echo   Pornesc Frontend-ul cu acces din rețea...
echo ========================================
echo.
echo IMPORTANT: Frontend-ul va rula pe toate interfețele de rețea!
echo            Va fi accesibil de pe ORICE dispozitiv din aceeași WiFi!
echo.

cd frontend

echo Configurare:
echo   - HOST=0.0.0.0 (ascultă pe toate interfețele)
echo   - PORT=3000
echo   - WDS_SOCKET_HOST=0.0.0.0 (Hot Reload din rețea)
echo   - WDS_SOCKET_PORT=3000
echo.

REM Setează toate variabilele de mediu necesare pentru acces din rețea
set HOST=0.0.0.0
set PORT=3000
set BROWSER=none
set WDS_SOCKET_HOST=0.0.0.0
set WDS_SOCKET_PORT=3000

echo Pornesc React Development Server...
echo Așteaptă câteva secunde pentru compilare...
echo.
echo IMPORTANT: După ce pornește, verifică că vezi în consolă:
echo            "On Your Network:  http://!IP!:3000"
echo.
echo 📱 Acces de pe telefon:
echo    http://!IP!:3000
echo.

npm start

