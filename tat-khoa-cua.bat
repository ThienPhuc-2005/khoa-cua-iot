@echo off
rem Tat moi thu Khoa-Cua.exe bat ngam:
rem   1. server dashboard o cong 5320 (npm run preview / npm run dev, kem may ghi nhat ky) va MOI tien trinh
rem      con cua no (vd thiet bi gia chay trong server) - taskkill /t
rem   2. container Velxio va broker MQTT khoacua-broker (Docker trong WSL, goi docker voi PATH gon)
rem Tham so: nopause = khong dung o cuoi (khi goi tu script khac).
setlocal
set "CO=0"
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /C:":5320 " ^| findstr LISTENING') do (
  set "CO=1"
  taskkill /f /t /pid %%p >nul 2>&1
)

rem Cho cong 5320 trong han (toi da ~10 s). Dung ping de cho vi "timeout" loi khi stdin khong phai ban phim.
set /a LAN=0
:cho_cong
netstat -ano | findstr /C:":5320 " | findstr LISTENING >nul
if errorlevel 1 goto cong_trong
set /a LAN+=1
if %LAN% geq 10 goto cong_con
ping -n 2 127.0.0.1 >nul
goto cho_cong

:cong_con
echo CANH BAO: cong 5320 van con tien trinh nghe sau 10 giay:
netstat -ano | findstr /C:":5320 " | findstr LISTENING
goto docker

:cong_trong
if "%CO%"=="1" goto da_tat_server
echo Server dashboard khong chay - cong 5320 trong.
goto docker
:da_tat_server
echo Da tat server dashboard - cong 5320 da trong.

:docker
rem WSL chua bat thi container cung khong chay: dung bat WSL len chi de tat.
set "WSL_UTF8=1"
where wsl >nul 2>&1
if errorlevel 1 goto khong_wsl
wsl -l --running -q 2>nul | findstr /x /i "Ubuntu" >nul
if errorlevel 1 goto wsl_tat
echo Dang tat Velxio va broker MQTT - vai giay...
set "LOI_DOCKER=0"
rem Velxio: PID 1 la bash (entrypoint.sh) khong chuyen SIGTERM cho uvicorn/nginx, cho bao lau thi cuoi cung
rem van bi SIGKILL (thoat 137) -> chi cho 2 s thay vi 10 s mac dinh. Khong pkill uvicorn truoc: entrypoint
rem thoat vi "tien trinh con chet" thi Docker coi la container tu chet va co the tu bat lai theo restart policy.
wsl -d Ubuntu --exec /usr/bin/env PATH=/usr/sbin:/usr/bin:/sbin:/bin docker stop -t 2 velxio
if errorlevel 1 set "LOI_DOCKER=1"
rem Broker: mosquitto nhan SIGTERM va thoat ngay, giu thoi gian cho mac dinh de no ghi xong persistence.
wsl -d Ubuntu --exec /usr/bin/env PATH=/usr/sbin:/usr/bin:/sbin:/bin docker stop khoacua-broker
if errorlevel 1 set "LOI_DOCKER=1"
if "%LOI_DOCKER%"=="1" goto docker_loi
echo Da tat Velxio va broker MQTT.
goto het

:docker_loi
echo CANH BAO: docker stop bao loi o tren - container nao chua co thi bo qua duoc.
goto het
:wsl_tat
echo WSL Ubuntu khong chay - Velxio va broker da tat san.
goto het
:khong_wsl
echo Khong co WSL - bo qua Velxio va broker.

:het
echo Xong. Dong cua so nay duoc roi.
if /i not "%~1"=="nopause" pause
