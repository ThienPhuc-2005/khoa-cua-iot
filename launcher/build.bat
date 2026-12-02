@echo off
rem Build Khoa-Cua.exe tu launcher.cs (dung csc.exe co san cua Windows, khong can cai gi)
rem Tham so bat ky (vd nopause) = khong dung o cuoi. Ma thoat: 0 = build xong, 1 = loi.
rem setlocal: "cd" ben duoi tu hoan lai khi xong, script goi no (tao-shortcut.bat) khong bi doi thu muc.
setlocal
cd /d "%~dp0"
if not exist khoa-cua.ico powershell -NoProfile -ExecutionPolicy Bypass -File make-icon.ps1
"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /out:..\Khoa-Cua.exe /win32icon:khoa-cua.ico /r:System.Windows.Forms.dll /r:System.Drawing.dll launcher.cs
set "MA=0"
if errorlevel 1 (
  set "MA=1"
  echo Build LOI - xem thong bao o tren.
) else (
  echo Xong! Khoa-Cua.exe nam trong thu muc khoa-cua.
)
if "%~1"=="" pause
exit /b %MA%
