@echo off
cd /d "%~dp0"
where pyw >nul 2>nul && (start "" pyw -3 studio.py %* & exit /b)
where pythonw >nul 2>nul && (start "" pythonw studio.py %* & exit /b)
where python >nul 2>nul && (python studio.py %* && exit /b)
echo Python 3.9 or later is needed: https://www.python.org/downloads/
pause
