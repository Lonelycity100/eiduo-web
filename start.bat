@echo off
title Eiduo Score Query - Keep This Window Open
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo Node.js was not found. Please install Node.js 18 or newer:
    echo   https://nodejs.org/
    pause
    exit /b 1
)

echo.
echo Keep this window open while you use the web page.
echo Close this window or press Ctrl+C to stop the local service.
echo.

node server.js
echo.
echo Server stopped.
pause
