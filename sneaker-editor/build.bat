@echo off
rem Збірка SneakerEditor.exe (потрібен Python 3.10+ з python.org, галочка "Add to PATH")
cd /d "%~dp0"
python -m pip install -r requirements.txt pyinstaller || goto :err
python -m PyInstaller --noconfirm --onefile --windowed --name SneakerEditor --add-data "fonts;fonts" --collect-data imageio_ffmpeg --collect-all tkinterdnd2 app.py || goto :err
echo.
echo Готово: dist\SneakerEditor.exe
pause
exit /b 0
:err
echo Помилка збірки
pause
exit /b 1
