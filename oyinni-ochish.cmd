@echo off
rem Ikki marta bosing: o'yin yig'iladi va brauzerda ochiladi
title Mavj
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js topilmadi. https://nodejs.org saytidan o'rnating va qayta urinib ko'ring.
  pause
  exit /b 1
)
netstat -ano | findstr /r /c:":4173 .*LISTENING" >nul
if not errorlevel 1 (
  start "" http://localhost:4173
  exit /b 0
)
if not exist node_modules call npm install
call node_modules\.bin\vite.cmd build --logLevel warn
if errorlevel 1 (
  pause
  exit /b 1
)
echo.
echo O'yin ochilmoqda. O'ynab bo'lguncha bu oynani yopmang.
call node_modules\.bin\vite.cmd preview --host --open
pause
