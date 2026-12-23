$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
python.exe -m PyInstaller --noconfirm --onefile --windowed --name Guangchi --add-data "index.html;." --add-data "src;src" desktop.py
if ($LASTEXITCODE) { throw 'Build failed' }
Copy-Item -LiteralPath 'dist/Guangchi.exe' -Destination '逛吃计划.exe' -Force
