@echo off
rem Tao MOT icon "Khoa Cua" o Desktop va Start Menu (bam phim Windows go "Khoa" la thay).
rem Icon mo app khoa cua; Velxio va thiet bi gia nam trong cac tab cua app.
rem Ban truoc tao 3 icon: script nay XOA 2 icon cu "Velxio mo phong" va "Thiet bi gia" o ca hai noi.
rem Desktop va Start Menu lay bang [Environment]::GetFolderPath (Desktop co the nam trong OneDrive).
rem Tham so: nopause = khong dung o cuoi. Ma thoat: 0 = xong, 1 = loi (script khac goi biet ma dung).
rem Moi duong dan deu tuyet doi theo %~dp0: build.bat tu "cd" sang thu muc launcher, khong dua vao thu muc hien tai.
rem Build lai Khoa-Cua.exe (csc mat 1-2 s) khi CHUA CO exe, hoac exe CU HON launcher\launcher.cs / launcher\khoa-cua.ico.
rem Ly do: exe bi .gitignore nen git pull khong cap nhat no, nhung git pull ghi lai launcher.cs (gio sua = luc pull)
rem nen exe cu se cu hon file nguon -> script build lai, khong chay launcher cu (khong bat broker, khong nhung Velxio).
rem Exe da moi thi KHONG build: tranh bao loi oan khi Khoa-Cua.exe dang mo (csc khong ghi de duoc exe dang chay).
rem Muon ep build: chay launcher\build.bat.
rem Build loi ma con exe cu (thuong do Khoa-Cua.exe dang mo) thi canh bao, van tao icon; chua co exe thi bao loi.
setlocal
set "MA=0"
set "BUILD_LOI=0"
set "KC_GOC=%~dp0"
cd /d "%~dp0"
if not exist "%~dp0Khoa-Cua.exe" goto build
rem PowerShell thoat 0 = exe moi hon ca hai file nguon; khac 0 (2 = co file moi hon, hoac PowerShell loi) -> build cho chac.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$g = $env:KC_GOC.TrimEnd('\'); $exe = (Get-Item -LiteralPath (Join-Path $g 'Khoa-Cua.exe')).LastWriteTimeUtc; foreach ($f in @('launcher\launcher.cs', 'launcher\khoa-cua.ico')) { $p = Join-Path $g $f; if ((Test-Path -LiteralPath $p) -and ((Get-Item -LiteralPath $p).LastWriteTimeUtc -gt $exe)) { Write-Host ('  ' + $f + ' moi hon Khoa-Cua.exe'); exit 2 } }; exit 0"
if errorlevel 1 goto build
echo Khoa-Cua.exe moi hon launcher.cs - khong can build lai.
goto sau_build

:build
echo Build lai Khoa-Cua.exe (chua co exe, hoac exe cu hon launcher\launcher.cs / khoa-cua.ico)...
call "%~dp0launcher\build.bat" nopause
if errorlevel 1 set "BUILD_LOI=1"
cd /d "%~dp0"

:sau_build
if not exist "%~dp0Khoa-Cua.exe" goto loi_exe
if "%BUILD_LOI%"=="1" echo CANH BAO: build lai Khoa-Cua.exe LOI - van dung exe CU. Dong het cua so Khoa Cua roi chay lai script nay.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference = 'Stop'; $goc = $env:KC_GOC.TrimEnd('\'); $exe = Join-Path $goc 'Khoa-Cua.exe'; $ws = New-Object -ComObject WScript.Shell; $noi = @(@('Desktop', [Environment]::GetFolderPath('Desktop')), @('Start Menu', (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'))); foreach ($n in $noi) { foreach ($cu in @('Velxio mo phong.lnk', 'Thiet bi gia.lnk')) { $p = Join-Path $n[1] $cu; if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force; Write-Host ('  ' + $n[0] + ': da xoa icon cu ' + $cu) } }; $lnk = $ws.CreateShortcut((Join-Path $n[1] 'Khoa Cua.lnk')); $lnk.TargetPath = $exe; $lnk.Arguments = ''; $lnk.WorkingDirectory = $goc; $lnk.IconLocation = $exe + ',0'; $lnk.Description = 'Do an khoa cua van tay + RFID'; $lnk.Save(); Write-Host ('  ' + $n[0] + ': da tao Khoa Cua.lnk') }"
if errorlevel 1 goto loi_ps
echo Xong! Chi con MOT icon "Khoa Cua" o Desktop va Start Menu.
echo - Bam phim Windows go "Khoa" la thay.
echo - Muon ghim taskbar: chuot phai icon trong Start, "Ghim vao thanh tac vu".
echo - Icon cu da ghim taskbar van chay: mo app o dung tab Mo phong / Thiet bi gia.
echo - Sau moi lan git pull: chay lai tao-shortcut.bat (exe cu hon launcher.cs se duoc build lai).
if "%BUILD_LOI%"=="1" echo LUU Y: Khoa-Cua.exe van la ban CU vi build loi - xem CANH BAO o tren.
goto het

:loi_exe
set "MA=1"
echo Loi: chua co Khoa-Cua.exe va build khong duoc - xem thong bao cua launcher\build.bat o tren.
goto het
:loi_ps
set "MA=1"
echo Loi: khong tao duoc shortcut. Xem thong bao loi cua PowerShell o tren.

:het
if /i not "%~1"=="nopause" pause
exit /b %MA%
