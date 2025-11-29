@echo off
chcp 65001 >nul
echo ========================================
echo   Inițializare Repository Git
echo ========================================
echo.

cd /d "%~dp0"

echo Directorul curent:
cd
echo.

echo Inițializare repository Git...
if exist .git (
    echo Repository-ul Git există deja.
    echo.
) else (
    git init
    echo.
)

echo Adăugare fișiere...
git add .gitignore
git add backend/ frontend/ *.bat

echo.
echo Verificare status...
git status --short | findstr /v "node_modules" | findstr /v ".vscode" | findstr /v "AppData" | head -20

echo.
echo ========================================
echo   Repository-ul Git este pregătit!
echo.
echo   Pentru commit, rulează:
echo   git commit -m "Mesaj commit"
echo ========================================
echo.
pause

