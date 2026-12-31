@echo off
title Lost and Boom
cd /d "%~dp0game"
"%~dp0runtime\node.exe" server.mjs --wifi
echo.
pause
