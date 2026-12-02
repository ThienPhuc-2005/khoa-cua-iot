#!/usr/bin/env bash
# Phòng thí nghiệm MQTT để TẬN MẮT xem retained và di chúc (LWT) — bài thử "Đoán → Nhìn → Giải thích".
# Broker Mosquitto TRẦN (không TLS, không tài khoản) trong mạng docker riêng "phongtn", KHÔNG mở cổng ra
# máy: không đụng broker thật khoacua-broker, Velxio hay bi-mat/. Topic giả lập cây thật: khoacua/tn/cua-chinh/...
#
# Chạy TRONG WSL (Git Bash: MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\thi-nghiem\mqtt' -- bash phong-tn.sh <lệnh>):
#   bat                 dựng broker phòng thí nghiệm (dựng lại từ đầu nếu đã có: mọi tin giữ lại mất hết)
#   tat                 xóa mọi container + mạng của phòng thí nghiệm
#   nghe [giay]         một subscriber MỚI nối vào, nghe khoacua/# ; mỗi dòng: giờ | giữ lại? | topic | nội dung
#   tn1                 chạy trọn thí nghiệm 1 của PHIEU-DU-DOAN.md (dựng lại broker trống trước)
#   gui <kenh> <nd> [giu]   publish vào khoacua/tn/cua-chinh/<kenh>; thêm chữ "giu" = cờ retain
#   cua-bat [keepalive] cửa giả nối vào (mặc định keepalive 10 s), gửi sẵn di chúc, rồi báo "online" (giữ lại)
#   cua-tat-gon         cửa ngắt kết nối đàng hoàng (gửi gói DISCONNECT)
#   cua-chet            tiến trình của cửa bị giết đột ngột (hệ điều hành vẫn đóng kết nối TCP)
#   cua-mat-dien        cửa đứng hình hoàn toàn: không gửi gì nữa, kể cả đóng kết nối (giống rút điện / rớt WiFi)
#   nhat-ky [n]         n dòng log cuối của broker (mặc định 15)
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

IMG="eclipse-mosquitto:2.0.22"
MANG="phongtn"
BROKER="tn-broker"
CUA="tn-cua"
GOC_TOPIC="khoacua/tn/cua-chinh"

gio() { date +%H:%M:%S; }

go_cua() {
    docker unpause "$CUA" >/dev/null 2>&1 || true
    docker rm -f "$CUA" >/dev/null 2>&1 || true
}

case "${1:-}" in
bat)
    go_cua
    docker rm -f "$BROKER" >/dev/null 2>&1 || true
    docker network inspect "$MANG" >/dev/null 2>&1 || docker network create "$MANG" >/dev/null
    docker run -d --name "$BROKER" --network "$MANG" "$IMG" sh -c \
        'printf "listener 1883\nallow_anonymous true\nlog_timestamp_format %%H:%%M:%%S\n" > /tmp/m.conf && exec mosquitto -c /tmp/m.conf' \
        >/dev/null
    sleep 1
    echo "[$(gio)] broker phong thi nghiem: $(docker inspect -f '{{.State.Status}}' "$BROKER")"
    ;;
tat)
    go_cua
    docker rm -f "$BROKER" >/dev/null 2>&1 || true
    docker network rm "$MANG" >/dev/null 2>&1 || true
    echo "[$(gio)] da go phong thi nghiem"
    ;;
nghe)
    # nghe [giây]: có số giây thì tự thôi nghe sau ngần ấy giây (mosquitto_sub -W), không có thì nghe tới Ctrl-C
    echo "[$(gio)] subscriber MOI vua noi vao. Cot: gio | giu_lai(1=co) | topic | noi dung"
    het=()
    [[ -n "${2:-}" ]] && het=(-W "$2")
    docker run --rm -i --network "$MANG" "$IMG" \
        mosquitto_sub -h "$BROKER" -t 'khoacua/#' -F '%I | %r | %t | %p' "${het[@]}" || true
    [[ -n "${2:-}" ]] && echo "[$(gio)] het $2 giay nghe"
    ;;
tn1)
    bash "$0" bat
    echo; echo "Buoc 1: cua gui ketnoi = online, BAT co giu lai"
    bash "$0" gui ketnoi online giu
    echo; echo "Buoc 2: cua gui nhatky = mo cua, KHONG bat co"
    bash "$0" gui nhatky '{"su_kien":"mo"}'
    echo; echo "Buoc 3: chua co dashboard nao mo. Doi 3 giay..."
    sleep 3
    echo; echo "Buoc 4: bay gio moi MO dashboard (subscriber moi), nghe 5 giay:"
    bash "$0" nghe 5
    ;;
gui)
    kenh="${2:?thieu ten kenh, vd: nhatky}"
    nd="${3:?thieu noi dung}"
    co=()
    [[ "${4:-}" == "giu" ]] && co=(-r)
    docker run --rm --network "$MANG" "$IMG" \
        mosquitto_pub -h "$BROKER" -q 1 -t "$GOC_TOPIC/$kenh" -m "$nd" "${co[@]}"
    echo "[$(gio)] da gui $GOC_TOPIC/$kenh = $nd ${4:+(giu lai)}"
    ;;
cua-bat)
    ka="${2:-10}"
    go_cua
    # Bản thật: một kết nối vừa gửi di chúc lúc CONNECT vừa publish "online". mosquitto_sub không publish được,
    # nên tách: kết nối chính (mosquitto_sub, id cua-chinh) mang di chúc và ngồi nghe lenh; "online" gửi riêng.
    docker run -d --name "$CUA" --network "$MANG" "$IMG" mosquitto_sub -h "$BROKER" -i cua-chinh \
        -t "$GOC_TOPIC/lenh" -k "$ka" \
        --will-topic "$GOC_TOPIC/ketnoi" --will-payload offline --will-retain --will-qos 1 >/dev/null
    sleep 1
    docker run --rm --network "$MANG" "$IMG" \
        mosquitto_pub -h "$BROKER" -q 1 -r -t "$GOC_TOPIC/ketnoi" -m online
    echo "[$(gio)] cua da noi (keepalive $ka s), da gui di chuc + bao online"
    ;;
cua-tat-gon)
    docker stop -t 5 "$CUA" >/dev/null
    echo "[$(gio)] cua da ngat ket noi dang hoang"
    ;;
cua-chet)
    docker kill "$CUA" >/dev/null
    echo "[$(gio)] tien trinh cua bi giet dot ngot"
    ;;
cua-mat-dien)
    docker pause "$CUA" >/dev/null
    echo "[$(gio)] cua dung hinh hoan toan (mat dien gia)"
    ;;
nhat-ky)
    docker logs --tail "${2:-15}" "$BROKER" 2>&1
    ;;
*)
    sed -n '2,18p' "$0"
    exit 1
    ;;
esac
