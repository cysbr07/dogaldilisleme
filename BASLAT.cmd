@echo off
cd /d "%~dp0"
set "PY=.venv\Scripts\python.exe"
if exist "%PY%" goto ready
if exist "..\.venv\Scripts\python.exe" (
 set "PY=..\.venv\Scripts\python.exe"
 goto ready
)
where py >nul 2>&1
if errorlevel 1 (
 python -m venv .venv
) else (
 py -3.12 -m venv .venv
)
if errorlevel 1 goto fail
:ready
"%PY%" -c "import transformers,torch,numpy" 2>nul
if errorlevel 1 (
 "%PY%" -m pip install -r requirements.txt
 if errorlevel 1 goto fail
)
"%PY%" models.py || goto fail
"%PY%" retrieval.py || goto fail
"%PY%" server.py --open
:fail
pause
