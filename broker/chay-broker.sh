#!/usr/bin/env bash
# Bật broker MQTT riêng của đồ án khóa cửa (Eclipse Mosquitto 2.0.22, Docker trong WSL).
# Chạy lại bao nhiêu lần cũng được: cái gì có rồi thì giữ, cấu hình không đổi thì không đụng container.
#
# Chạy (trong WSL):      bash /mnt/c/dev/iot-hoc/khoa-cua/broker/chay-broker.sh
# Từ Windows (Git Bash): MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash chay-broker.sh
# Từ cmd / PowerShell:   wsl -d Ubuntu --cd C:\dev\iot-hoc\khoa-cua\broker -- bash chay-broker.sh
#
# Tham số:
#   (không có)     bật / cập nhật broker
#   --lam-moi      tạo lại container dù cấu hình không đổi
#   --tat          dừng + xóa container (volume dữ liệu, chứng chỉ, tài khoản vẫn giữ)
#   --trang-thai   in trạng thái, không thay đổi gì
# Biến môi trường: NHA (mã nhà trong topic; mặc định lấy từ bi-mat/tai-khoan.json, không có thì nhom3-a7f2).
#   DEMO_TAN_CONG=1  bật tài khoản thử "mô hình B" ke-tan-cong (cảnh 4 của buổi demo, thu-dau-cuoi.ts)
#   DEMO_TAN_CONG=0  gỡ nó (xóa khỏi tai-khoan.json + passwd, bỏ quyền ACL; mật khẩu cũ hết dùng được)
#   Không đặt: giữ lựa chọn lần trước (bi-mat/demo-tan-cong.txt); chưa chọn lần nào = TẮT (cấu hình bản nộp).
#
# Việc script làm:
#   1. Chưa có chứng chỉ / tài khoản thì gọi tao-chung-chi.sh / tao-tai-khoan.sh; tài khoản ke-tan-cong không
#      khớp chế độ demo thì gọi lại tao-tai-khoan.sh để thêm / gỡ.
#   2. Mạng docker "khoacua" 10.89.0.0/24 (IP động chỉ cấp từ .128 trở lên để không đụng IP cố định).
#   3. Volume khoacua-broker-cauhinh (conf, acl, passwd, chứng chỉ + khóa server) và khoacua-broker-dulieu.
#      Chép file vào volume, chown cho user mosquitto (uid 1883), chmod 600/640 — /mnt/c (9p) không giữ
#      được quyền file nên file nhạy cảm KHÔNG gắn thẳng từ thư mục Windows.
#   4. Container khoacua-broker ở 10.89.0.10, listener duy nhất là 8883 (TLS), publish ra 127.0.0.1 của WSL
#      (Windows tới được qua 127.0.0.1:8883). Không có 1883. Chạy bằng uid 1883, bỏ mọi capability, rootfs chỉ-đọc.
#   5. Có container velxio thì nối nó vào mạng khoacua (10.89.0.20) để ESP32 ảo tới được broker.
set -euo pipefail
# WSL nối thêm ~50 thư mục Windows (/mnt/c/..., đi qua 9p) vào PATH; docker CLI dò PATH lúc khởi động
# nên mỗi lệnh docker mất 1-4 s. Dùng PATH gọn của Linux: mỗi lệnh docker còn vài chục ms.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

THU_MUC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KHOA_CUA="$(dirname "$THU_MUC")"
BI_MAT="${BI_MAT:-$KHOA_CUA/bi-mat}"

IMAGE="eclipse-mosquitto:2.0.22"
TEN="khoacua-broker"
MANG="khoacua"
SUBNET="10.89.0.0/24"
GATEWAY="10.89.0.1"
DAI_IP_DONG="10.89.0.128/25"
IP_BROKER="10.89.0.10"
IP_VELXIO="10.89.0.20"
VELXIO="${VELXIO:-velxio}"
VOL_CAUHINH="khoacua-broker-cauhinh"
VOL_DULIEU="khoacua-broker-dulieu"
CONG_TLS="${CONG_TLS:-127.0.0.1:8883}"

CHE_DO="${1:-chay}"
case "$CHE_DO" in
    chay|--lam-moi|--tat|--trang-thai) ;;
    -h|--help) sed -n '2,28p' "$0"; exit 0 ;;
    *) echo "Tham so khong hieu: $CHE_DO (xem --help)" >&2; exit 2 ;;
esac

command -v docker >/dev/null || { echo "Thieu docker. Script nay chay trong WSL." >&2; exit 1; }
if ! docker info >/dev/null 2>&1; then
    echo "Docker daemon chua chay. Thu: sudo service docker start" >&2; exit 1
fi

container_co() { docker container inspect "$1" >/dev/null 2>&1; }
dang_chay()    { [[ "$(docker container inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" == "true" ]]; }

in_trang_thai() {
    if container_co "$TEN"; then
        echo "Container : $(docker ps -a --filter "name=^${TEN}\$" --format '{{.Names}}  {{.Status}}  {{.Image}}')"
        echo "Cong      : $(docker port "$TEN" 2>/dev/null | tr '\n' ' ')"
        echo "IP        : $(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}={{$v.IPAddress}} {{end}}' "$TEN")"
    else
        echo "Container : chua co $TEN"
    fi
    if container_co "$VELXIO"; then
        echo "Velxio    : $(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}={{$v.IPAddress}} {{end}}' "$VELXIO")"
    fi
}

if [[ "$CHE_DO" == "--trang-thai" ]]; then in_trang_thai; exit 0; fi

if [[ "$CHE_DO" == "--tat" ]]; then
    if container_co "$TEN"; then
        docker stop -t 10 "$TEN" >/dev/null || true   # dừng êm để mosquitto kịp lưu persistence
        docker rm -v "$TEN" >/dev/null                # -v: chỉ xóa volume VÔ DANH, hai volume có tên vẫn giữ
        echo "Da tat va xoa container $TEN (volume, chung chi, tai khoan van giu)"
    else
        echo "Khong co container $TEN"
    fi
    exit 0
fi

# ---------- 1. Image, chứng chỉ, tài khoản ----------
docker image inspect "$IMAGE" >/dev/null 2>&1 || docker pull "$IMAGE"
if [[ ! -s "$BI_MAT/ca.crt" || ! -s "$BI_MAT/server.crt" || ! -s "$BI_MAT/server.khoa" ]]; then
    echo "== Chua co chung chi -> tao-chung-chi.sh"
    bash "$THU_MUC/tao-chung-chi.sh"
fi
# Chế độ demo kịch bản B (tài khoản ke-tan-cong): cờ DEMO_TAN_CONG thắng, không có thì theo lần chọn trước.
TEP_DEMO="$BI_MAT/demo-tan-cong.txt"
case "${DEMO_TAN_CONG:-}" in
    1|0) DEMO="$DEMO_TAN_CONG" ;;
    "")  if [[ -f "$TEP_DEMO" ]]; then DEMO=1; else DEMO=0; fi ;;
    *)   echo "DEMO_TAN_CONG phai la 0 hoac 1 (dang la '$DEMO_TAN_CONG')" >&2; exit 2 ;;
esac
# tao-tai-khoan.sh nhận cùng cờ (và ghi nhớ nó khi cờ được đặt tường minh)
CO_DAT_CO="${DEMO_TAN_CONG:-}"
if [[ ! -s "$BI_MAT/tai-khoan.json" || ! -s "$BI_MAT/passwd" ]]; then
    echo "== Chua co tai khoan -> tao-tai-khoan.sh"
    DEMO_TAN_CONG="$DEMO" TU_CHAY_BROKER=1 bash "$THU_MUC/tao-tai-khoan.sh"
fi
co_ktc="$(python3 -c 'import json,sys; print(1 if "ke-tan-cong" in json.load(open(sys.argv[1],encoding="utf-8")).get("tai_khoan",{}) else 0)' "$BI_MAT/tai-khoan.json")"
if [[ "$co_ktc" != "$DEMO" ]]; then
    echo "== Tai khoan ke-tan-cong $([[ $DEMO == 1 ]] && echo 'chua co ma che do demo dang BAT -> tao' || echo 'con trong khi che do demo TAT -> go') (tao-tai-khoan.sh)"
    DEMO_TAN_CONG="$DEMO" TU_CHAY_BROKER=1 bash "$THU_MUC/tao-tai-khoan.sh" | grep -E "^(tai-khoan.json|passwd|ke-tan-cong|LOI)" | sed 's/^/   /'
elif [[ -n "$CO_DAT_CO" ]]; then
    # Cờ đặt tường minh mà tài khoản đã khớp: vẫn ghi nhớ lựa chọn (file nhớ do tao-tai-khoan.sh quản)
    if [[ "$DEMO" == 1 ]]; then
        printf '%s\n' 1 "# Che do demo kich ban B: tai khoan ke-tan-cong DANG BAT. Tat: DEMO_TAN_CONG=0 bash broker/chay-broker.sh" > "$TEP_DEMO"
    else
        rm -f "$TEP_DEMO"
    fi
fi
NHA="${NHA:-$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1],encoding="utf-8")).get("nha",""))' "$BI_MAT/tai-khoan.json" 2>/dev/null || true)}"
NHA="${NHA:-nhom3-a7f2}"
if [[ ! "$NHA" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]]; then
    echo "Ma nha khong hop le: '$NHA'" >&2; exit 2
fi

# ---------- 2. Mạng docker ----------
if docker network inspect "$MANG" >/dev/null 2>&1; then
    subnet_co="$(docker network inspect -f '{{range .IPAM.Config}}{{.Subnet}} {{end}}' "$MANG")"
    if [[ " $subnet_co " != *" $SUBNET "* ]]; then
        echo "Mang $MANG da co nhung subnet la '$subnet_co' (can $SUBNET). Xoa mang cu: docker network rm $MANG" >&2
        exit 1
    fi
else
    docker network create --driver bridge --subnet "$SUBNET" --gateway "$GATEWAY" \
        --ip-range "$DAI_IP_DONG" "$MANG" >/dev/null
    echo "Da tao mang docker $MANG ($SUBNET)"
fi

# ---------- 3. Chuẩn bị file cho volume ----------
umask 077
TAM="$(mktemp -d)"
trap 'rm -rf "$TAM"' EXIT
cp "$THU_MUC/mosquitto.conf" "$TAM/mosquitto.conf"
# Hai dòng quyền của ke-tan-cong mang tiền tố "#DEMO_TAN_CONG# ": chế độ demo thì bỏ tiền tố (có hiệu lực),
# không thì xóa hẳn (dòng "user ke-tan-cong" + "topic deny" luôn giữ).
if [[ "$DEMO" == 1 ]]; then SUA_DEMO='s/^#DEMO_TAN_CONG# //'; else SUA_DEMO='/^#DEMO_TAN_CONG# /d'; fi
sed -e "s/{{NHA}}/$NHA/g" -e "$SUA_DEMO" "$THU_MUC/acl.mau" > "$TAM/acl"
cp "$BI_MAT/passwd" "$BI_MAT/server.crt" "$BI_MAT/server.khoa" "$BI_MAT/ca.crt" "$TAM/"
# File có thể mang CRLF nếu ai đó sửa bằng Notepad trước khi có .gitattributes -> chuẩn hóa về LF.
sed -i 's/\r$//' "$TAM/mosquitto.conf" "$TAM/acl" "$TAM/passwd"
# Thư mục tạm giữ quyền 700/600 (umask 077); container chép file chạy bằng root nên vẫn đọc được.

THAM_SO_CHAY=(
    --name "$TEN"
    --hostname "$TEN"
    --restart unless-stopped
    --network "$MANG" --ip "$IP_BROKER"
    -p "$CONG_TLS:8883"
    -v "$VOL_CAUHINH:/mosquitto/config:ro,nocopy"
    -v "$VOL_DULIEU:/mosquitto/data:nocopy"
    # Image khai báo VOLUME /mosquitto/log; không gắn gì thì Docker tạo volume vô danh mỗi lần tạo container
    # (rác dồn dần). Log đã ra stdout nên chỉ cần một tmpfs nhỏ, rỗng.
    --mount "type=tmpfs,destination=/mosquitto/log,tmpfs-size=1m"
    --user 1883:1883
    --cap-drop ALL
    --security-opt no-new-privileges
    --read-only
    --memory 256m
    --pids-limit 64
    --log-opt max-size=10m --log-opt max-file=3
)
LENH_CHAY=(mosquitto -c /mosquitto/config/mosquitto.conf)

# Dấu vân tay của cấu hình: nội dung mọi file + image + tham số chạy. Không đổi -> không đụng container.
BAM="$( { printf '%s\n' "$IMAGE" "$NHA" "${THAM_SO_CHAY[@]}" "${LENH_CHAY[@]}";
          cat "$TAM/mosquitto.conf" "$TAM/acl" "$TAM/passwd" "$TAM/server.crt" "$TAM/server.khoa" "$TAM/ca.crt"; } \
        | sha256sum | cut -c1-16 )"

bam_cu=""
if container_co "$TEN"; then
    bam_cu="$(docker container inspect -f '{{index .Config.Labels "khoacua.bam"}}' "$TEN" 2>/dev/null || true)"
fi

# Chờ dòng "running" của LẦN BẬT NÀY. $MOC_BAT (giờ UTC) đặt ngay trước docker start / docker run:
# không có --since thì grep khớp luôn dòng "running" của lần chạy trước (log giữ qua stop/start).
# Không dùng ống "docker logs | grep -q": grep -q thoát sớm, docker logs dính SIGPIPE (mã 141) và
# pipefail coi cả ống là hỏng -> báo giả "khong khoi dong duoc" (log càng dài càng hay gặp).
cho_san_sang() {
    for _ in $(seq 1 30); do
        if ! dang_chay "$TEN"; then break; fi
        if grep -q "mosquitto version 2.0.22 running" < <(docker logs --since "$MOC_BAT" "$TEN" 2>&1); then
            return 0
        fi
        sleep 0.5
    done
    echo "LOI: broker khong khoi dong duoc. Nhat ky:" >&2
    docker logs --tail 40 "$TEN" >&2 || true
    return 1
}

if [[ "$CHE_DO" != "--lam-moi" && -n "$bam_cu" && "$bam_cu" == "$BAM" ]]; then
    if dang_chay "$TEN"; then
        echo "Broker $TEN dang chay, cau hinh khong doi (bam $BAM) -> giu nguyen"
    else
        MOC_BAT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
        docker start "$TEN" >/dev/null
        cho_san_sang
        echo "Da bat lai broker $TEN (cau hinh khong doi)"
    fi
else
    docker volume create "$VOL_CAUHINH" >/dev/null
    docker volume create "$VOL_DULIEU" >/dev/null
    # Chép vào volume bằng một container tạm (root trong container), rồi chown/chmod ngay trong volume.
    docker run --rm --network none \
        -v "$VOL_CAUHINH:/dich" -v "$VOL_DULIEU:/dulieu" -v "$TAM:/nguon:ro" \
        --entrypoint sh "$IMAGE" -c '
            set -e
            find /dich -mindepth 1 -delete
            cp /nguon/mosquitto.conf /nguon/acl /nguon/passwd /nguon/server.crt /nguon/server.khoa /nguon/ca.crt /dich/
            chown -R 1883:1883 /dich /dulieu
            chmod 750 /dich
            chmod 700 /dulieu
            chmod 600 /dich/server.khoa /dich/passwd
            chmod 640 /dich/acl /dich/mosquitto.conf
            chmod 644 /dich/server.crt /dich/ca.crt
        '
    if container_co "$TEN"; then
        docker stop -t 10 "$TEN" >/dev/null || true
        docker rm -v "$TEN" >/dev/null
        echo "Cau hinh doi (bam ${bam_cu:-?} -> $BAM): tao lai container"
    fi
    MOC_BAT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    docker run -d "${THAM_SO_CHAY[@]}" --label "khoacua.bam=$BAM" --label "khoacua.nha=$NHA" \
        "$IMAGE" "${LENH_CHAY[@]}" >/dev/null
    cho_san_sang
    echo "Da bat broker $TEN (nha=$NHA, bam $BAM)"
fi

# ---------- 5. Nối Velxio vào mạng khoacua ----------
if container_co "$VELXIO"; then
    # Đọc vào biến rồi mới so (không "docker ... | grep -qw"): cùng lý do SIGPIPE + pipefail như cho_san_sang.
    mang_velxio="$(docker container inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$VELXIO" 2>/dev/null || true)"
    if [[ " $mang_velxio " == *" $MANG "* ]]; then
        echo "Velxio da noi mang $MANG"
    elif docker network connect --ip "$IP_VELXIO" "$MANG" "$VELXIO" 2>/dev/null \
         || docker network connect "$MANG" "$VELXIO"; then
        echo "Da noi Velxio vao mang $MANG"
    else
        echo "CANH BAO: khong noi duoc Velxio vao mang $MANG" >&2
    fi
else
    echo "Khong thay container $VELXIO -> bo qua (bat Velxio roi chay lai script nay)"
fi

echo
in_trang_thai
echo
echo "Ket noi:"
echo "  Windows / WSL : mqtts://127.0.0.1:8883   (dung 127.0.0.1, KHONG dung localhost)"
echo "  Mang docker   : mqtts://$IP_BROKER:8883 hoac mqtts://$TEN:8883"
echo "  Khong TLS     : khong co (listener 1883 da tat)"
echo "  CA            : $BI_MAT/ca.crt"
echo "  Tai khoan     : $BI_MAT/tai-khoan.json"
if [[ "$DEMO" == 1 ]]; then
    echo "  ke-tan-cong   : BAT (che do demo kich ban B). Sau buoi demo go: DEMO_TAN_CONG=0 bash chay-broker.sh"
else
    echo "  ke-tan-cong   : tat (cau hinh ban nop). Bat cho buoi demo: DEMO_TAN_CONG=1 bash chay-broker.sh"
fi
