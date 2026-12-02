#!/usr/bin/env bash
# Broker GIẢ chiếm địa chỉ của broker thật (10.89.0.10) — thử kiểu tấn công 1 "Fake Control Server" với FIRMWARE
# BẢN NỘP (PT8). Kẻ tấn công trong mạng (ARP/DNS giả, Wi-Fi giả) làm thiết bị nối tới máy của hắn ở đúng địa chỉ broker.
#
#   bash broker-gia.sh bat ca-la     chứng chỉ do CA CỦA KẺ TẤN CÔNG ký, chép y tên CA + tên server thật
#                                    (CN khoacua-broker, SAN IP 10.89.0.10) -> thiết bị phải từ chối (CA lạ)
#   bash broker-gia.sh bat sai-ten   chứng chỉ do CA THẬT của nhóm ký nhưng cho tên khác (SAN IP 10.89.0.66) —
#                                    giả lập chứng chỉ hợp lệ của một máy khác bị đem dùng -> phải từ chối (sai tên)
#   bash broker-gia.sh tat           gỡ broker giả, bật lại broker thật
# Broker giả nhận MỌI client (allow_anonymous true) và ghi log đầy đủ: nếu thiết bị lỡ tin nó, log sẽ có gói CONNECT
# kèm tài khoản. Chứng chỉ / khóa giả nằm trong /tmp/khoacua-broker-gia của WSL, xóa khi `tat`.
# Gọi từ Git Bash: MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash broker-gia.sh bat ca-la
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
GOC="$(dirname "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)")"
BI_MAT_THAT="$GOC/bi-mat"
THAT="khoacua-broker"
GIA="khoacua-broker-gia"
DIR=/tmp/khoacua-broker-gia
IMG="eclipse-mosquitto:2.0.22"

tat() {
    docker rm -f "$GIA" >/dev/null 2>&1 || true
    rm -rf "$DIR"
    docker start "$THAT" >/dev/null
    for _ in $(seq 1 30); do
        [[ "$(docker container inspect -f '{{.State.Running}}' "$THAT")" == "true" ]] && break
        sleep 1
    done
    echo "broker that: $(docker container inspect -f '{{.State.Status}} {{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$THAT")"
}

bat() {
    local bien_the="$1"
    docker rm -f "$GIA" >/dev/null 2>&1 || true
    rm -rf "$DIR" && mkdir -p "$DIR" && cd "$DIR"
    openssl ecparam -name prime256v1 -genkey -noout -out server.khoa 2>/dev/null
    if [[ "$bien_the" == "ca-la" ]]; then
        # CA của kẻ tấn công, đặt TRÙNG TÊN với CA thật của nhóm (tên thì ai cũng chép được)
        openssl ecparam -name prime256v1 -genkey -noout -out ca-gia.khoa 2>/dev/null
        openssl req -x509 -new -key ca-gia.khoa -days 7 -subj "/O=Nhom 3 IT4735/CN=Khoa cua CA nhom3" -out ca-gia.crt
        openssl req -new -key server.khoa -subj "/O=Nhom 3 IT4735/CN=khoacua-broker" -out server.csr
        printf 'subjectAltName=IP:10.89.0.10,IP:127.0.0.1,DNS:localhost,DNS:khoacua-broker\n' > san.txt
        openssl x509 -req -in server.csr -CA ca-gia.crt -CAkey ca-gia.khoa -CAcreateserial -days 7 -extfile san.txt \
            -out server.crt 2>/dev/null
    elif [[ "$bien_the" == "sai-ten" ]]; then
        # Chứng chỉ THẬT của CA nhóm nhưng cấp cho tên khác (SAN không có 10.89.0.10)
        openssl req -new -key server.khoa -subj "/O=Nhom 3 IT4735/CN=khoacua-broker-gia" -out server.csr
        printf 'subjectAltName=IP:10.89.0.66,DNS:khoacua-broker-gia\n' > san.txt
        openssl x509 -req -in server.csr -CA "$BI_MAT_THAT/ca.crt" -CAkey "$BI_MAT_THAT/ca.khoa" -CAserial "$DIR/ca.srl" \
            -CAcreateserial -days 7 -extfile san.txt -out server.crt 2>/dev/null
    else
        echo "bien the: ca-la | sai-ten" >&2; exit 2
    fi
    cat > mosquitto.conf <<'EOF'
listener 8883
certfile /mosquitto/config/server.crt
keyfile /mosquitto/config/server.khoa
allow_anonymous true
log_dest stdout
log_type all
connection_messages true
EOF
    chmod 644 ./*
    echo "chung chi broker gia ($bien_the):"
    openssl x509 -in server.crt -noout -subject -issuer -ext subjectAltName | sed 's/^/  /'
    docker stop "$THAT" >/dev/null
    docker run -d --name "$GIA" --network khoacua --ip 10.89.0.10 -v "$DIR:/mosquitto/config:ro" "$IMG" >/dev/null
    sleep 1
    echo "broker gia: $(docker container inspect -f '{{.State.Status}} {{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$GIA")"
}

case "${1:-}" in
    bat) bat "${2:-ca-la}" ;;
    tat) tat ;;
    log) docker logs "$GIA" 2>&1 | tail -n "${2:-40}" ;;
    *) echo "dung: bash broker-gia.sh bat ca-la|sai-ten | log [n] | tat" >&2; exit 2 ;;
esac
