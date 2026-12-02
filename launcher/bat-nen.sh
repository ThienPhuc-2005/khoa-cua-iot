#!/usr/bin/env bash
# Phần Khoa-Cua.exe chạy ngầm trong WSL, lần lượt (bước hỏng không chặn bước sau, như "a; b; c"):
#   1. chờ Docker daemon (systemd bật nó theo WSL, ngay sau khi WSL khởi động có thể chưa sẵn sàng)
#   2. docker start velxio, rồi wokwi/tao-lai-velxio.sh: Velxio phải chỉ publish 127.0.0.1:3080 (rủi ro 21);
#      container cũ publish 0.0.0.0:3080 thì được tạo lại một lần (giữ volume), đã đúng thì thoát ngay
#   3. bash broker/chay-broker.sh       (broker MQTT TLS, nối velxio vào mạng khoacua)
#   4. bash wokwi/cho-nhung-velxio.sh   (chờ /health, cho app ở cổng 5320 nhúng Velxio)
# Broker đứng TRƯỚC bước nhúng: broker không cần Velxio sẵn sàng (network connect chạy được ngay khi container
# velxio có mặt), còn bước nhúng chờ /health tới 1-2 phút sau khi bật máy. Đặt sau thì suốt lúc đó dashboard và
# thiết bị giả không có MQTT.
# Mỗi bước in mốc "@@ buoc <ten>" và "@@ ket-qua <ten> <ma>"; cuối cùng "@@ xong <so buoc hong>".
# Launcher đọc các mốc này từ file log (%TEMP%\khoa-cua\wsl.log) để hiện tiến độ.
#
# Chạy tay để xem lỗi (Git Bash):
#   MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua' -- bash launcher/bat-nen.sh
set -uo pipefail
# Gộp stderr vào stdout NGAY TRONG Linux: launcher hứng cả hai vào một file qua "> log 2>&1" của cmd, nhưng
# wsl.exe ghi hai luồng với vị trí ghi riêng nên chúng đè lên nhau (đã gặp: thông báo lỗi đè mất các mốc @@).
exec 2>&1
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

hong=0
moc() { echo "@@ $*"; }
ket_qua() {   # $1 = tên bước, $2 = mã thoát
    moc ket-qua "$1" "$2"
    (( $2 == 0 )) || hong=$(( hong + 1 ))
}

echo "Bat nen khoa cua: $(date '+%F %T')"

moc buoc docker
for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 1; done
docker info >/dev/null 2>&1
ma=$?; ket_qua docker $ma
if (( ma != 0 )); then
    echo "Docker daemon chua chay sau 60 s. Thu trong WSL: sudo service docker start" >&2
    moc xong "$hong"
    exit 1
fi

moc buoc velxio
docker start velxio
ma=$?
if (( ma == 0 )); then
    bash wokwi/tao-lai-velxio.sh
    ma=$?
fi
ket_qua velxio $ma

moc buoc broker
bash broker/chay-broker.sh
ket_qua broker $?

moc buoc nhung
bash wokwi/cho-nhung-velxio.sh
ket_qua nhung $?

echo "Ket thuc: $(date '+%F %T')"
moc xong "$hong"
exit $(( hong > 0 ))
