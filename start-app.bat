@echo off
title Snab-Expert v2.0 - Local Self-Hosted Server
chcp 65001 > nul

echo ======================================================================
echo        SNAB-EXPERT v2.0 - LOCAL SERVER (SQLite, No Cloud Required)
echo ======================================================================
echo.

:: Check Node.js installation
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed on this computer!
    echo Please download and install Node.js 22 LTS from:
    echo https://nodejs.org/
    echo After installation, run this file again.
    echo.
    pause
    exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -v') do set NODE_MAJOR=%%v
set NODE_MAJOR=%NODE_MAJOR:v=%
echo [OK] Detected Node.js v%NODE_MAJOR%
if %NODE_MAJOR% LSS 22 (
    echo.
    echo [WARNING] Snab-Expert uses Node.js 22 built-in SQLite.
    echo Please install Node.js 22 LTS from https://nodejs.org/
    pause
    exit /b 1
)

:: Install dependencies if missing
if not exist node_modules (
    echo [INFO] Installing dependencies... Please wait...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install dependencies. Check your internet connection.
        pause
        exit /b 1
    )
    echo [OK] Dependencies installed!
)

:: Build production bundle if dist does not exist
if not exist dist\server.cjs (
    echo [INFO] Building production server bundle...
    call npm run build
    if %errorlevel% neq 0 (
        echo [ERROR] Build failed.
        pause
        exit /b 1
    )
)

echo.
echo ======================================================================
echo   SERVER URL:  http://localhost:3000
echo   DATABASE:    .\data\snab-expert.db (Local SQLite)
echo   Keep this window open while users are working in Snab-Expert.
echo ======================================================================
echo.

set NODE_ENV=production
start "" http://localhost:3000
call npm run start

pause
