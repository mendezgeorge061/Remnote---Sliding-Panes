@echo off
set "PATH=%LOCALAPPDATA%\Programs\nodejs;C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"
npm run dev
