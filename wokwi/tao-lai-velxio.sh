#!/usr/bin/env bash
# Tạo lại container Velxio để cổng 3080 CHỈ nghe 127.0.0.1 của WSL (rủi ro 21, ../bao-mat/README.md mục 8).
#
# Container tạo theo hướng dẫn cũ ("docker run -p 3080:80 ...") publish 0.0.0.0:3080 + [::]:3080: trong WSL cổng
# mở trên IP mạng WSL và mạng docker, mà trang editor + API biên dịch của Velxio không xác thực. Docker không đổi
# được cổng của container có sẵn, nên phải tạo lại với -p 127.0.0.1:3080:80. Windows vẫn vào http://localhost:3080
# như cũ: wslrelay chuyển 127.0.0.1 của WSL sang 127.0.0.1 của Windows (y như broker 127.0.0.1:8883).
#
# Giữ nguyên: image (đúng bản đang chạy, không kéo bản mới), mọi volume gắn vào (velxio-data, velxio-build,
# velxio-ccache, velxio-arduino-libs, velxio-arduino-user-libs), restart policy, biến môi trường khác image, mạng
# bridge + khoacua (10.89.0.20). Mất: những gì sửa trong lớp ghi của container — nginx (cho-nhung-velxio.sh) và ẩn
# quảng cáo (an-quang-cao-velxio.sh): script chạy lại cả hai ở cuối; cache ESP-IDF trong /root/.cache (tự tải lại
# lần biên dịch đầu nếu cần).
# An toàn: dừng + đổi tên container cũ thành velxio-cu, tạo container mới, bật, chờ /health. Hỏng ở bước nào thì
# xóa cái mới, trả tên + mạng cho cái cũ và bật lại nó. Chỉ khi cái mới chạy được mới xóa cái cũ (volume giữ nguyên).
#
# Chạy (trong WSL):      bash /mnt/c/dev/iot-hoc/khoa-cua/wokwi/tao-lai-velxio.sh
# Từ Windows (Git Bash): MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\wokwi' -- bash tao-lai-velxio.sh
# Tham số:
#   (không có)   tạo lại nếu cổng chưa phải 127.0.0.1:3080 (đã đúng thì không làm gì)
#   --kiem       chỉ in cổng đang publish; mã thoát 0 = đã chỉ nghe 127.0.0.1, 3 = cần tạo lại, 4 = không có container
# launcher/bat-nen.sh gọi script này (không tham số) mỗi lần bật: đã đúng thì thoát ngay.
# Biến môi trường: CONTAINER (mặc định velxio), CONG_VELXIO (mặc định 3080).
set -uo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

THU_MUC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTAINER="${CONTAINER:-velxio}"
CONG="${CONG_VELXIO:-3080}"
CU="${CONTAINER}-cu"
MANG="khoacua"
IP_VELXIO="10.89.0.20"
CHE_DO="${1:-tao}"
case "$CHE_DO" in
    tao|--kiem) ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) echo "Tham so khong hieu: $CHE_DO (xem --help)" >&2; exit 2 ;;
esac

co() { docker container inspect "$1" >/dev/null 2>&1; }
# "80/tcp=127.0.0.1:3080 " (đúng) hoặc "80/tcp=:3080 " (HostIp rỗng = mọi địa chỉ, IPv4 lẫn IPv6)
cong_publish() {
    docker container inspect -f '{{range $p, $b := .HostConfig.PortBindings}}{{$p}}={{range $b}}{{.HostIp}}:{{.HostPort}} {{end}}{{end}}' "$1" 2>/dev/null
}
DUNG="80/tcp=127.0.0.1:$CONG "

if ! co "$CONTAINER"; then
    echo "Khong co container $CONTAINER (tao Velxio truoc: launcher/README.md muc May moi)" >&2
    exit 4
fi
hien="$(cong_publish "$CONTAINER")"
if [[ "$hien" == "$DUNG" ]]; then
    echo "Velxio ($CONTAINER) chi publish 127.0.0.1:$CONG -> dung, khong can tao lai"
    exit 0
fi
echo "Velxio ($CONTAINER) dang publish: ${hien:-khong co cong} (can: ${DUNG% })"
[[ "$CHE_DO" == "--kiem" ]] && exit 3

if co "$CU"; then
    echo "Con container $CU tu lan truoc (tao lai do dang?). Kiem tra roi xoa bang tay: docker rm $CU" >&2
    exit 1
fi

# ---------- Đọc cấu hình container cũ (không in giá trị biến môi trường) ----------
TAM="$(mktemp -d)"; chmod 700 "$TAM"
trap 'rm -rf "$TAM"' EXIT
docker container inspect "$CONTAINER" > "$TAM/cu.json" || exit 1
IMAGE_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[0]["Image"])' "$TAM/cu.json")"
docker image inspect "$IMAGE_ID" > "$TAM/image.json" || { echo "Khong doc duoc image $IMAGE_ID" >&2; exit 1; }
# Ra: thamso (tùy chọn docker create, mỗi dòng một), anh (tên image), lenh (Cmd nếu khác image, mỗi dòng một),
# moi-truong (biến môi trường khác image, quyền 600 nhờ thư mục 700)
python3 - "$TAM/cu.json" "$TAM/image.json" "$TAM" "$CONG" <<'PY' || exit 1
import json, sys
cu = json.load(open(sys.argv[1]))[0]
img = json.load(open(sys.argv[2]))[0]
tam, cong = sys.argv[3], sys.argv[4]
h, c, ic = cu["HostConfig"], cu["Config"], img.get("Config") or {}
NL = chr(10)
binds = h.get("Binds") or []
ts = ["-p", f"127.0.0.1:{cong}:80"]
for b in binds:
    ts += ["-v", b]
for m in cu.get("Mounts") or []:            # volume có tên gắn bằng --mount (không nằm trong Binds)
    if m.get("Type") == "volume" and m.get("Name") and not any(b.split(":")[0] == m["Name"] for b in binds):
        ts += ["--mount", f"type=volume,source={m['Name']},destination={m['Destination']}"
               + ("" if m.get("RW", True) else ",readonly")]
rp = (h.get("RestartPolicy") or {}).get("Name") or "no"
ts += ["--restart", rp]
env_anh = set(ic.get("Env") or [])
khac = [e for e in (c.get("Env") or []) if e not in env_anh]
with open(tam + "/moi-truong", "w") as f:
    f.write("".join(e + NL for e in khac))
if khac:
    ts += ["--env-file", tam + "/moi-truong"]
lenh = c.get("Cmd") if c.get("Cmd") and c.get("Cmd") != ic.get("Cmd") else []
open(tam + "/thamso", "w").write("".join(x + NL for x in ts))
open(tam + "/anh", "w").write(c["Image"] + NL)
open(tam + "/lenh", "w").write("".join(x + NL for x in lenh))
print(f"  volume: {len(binds)}, restart: {rp}, bien moi truong khac image: {len(khac)}, lenh rieng: {len(lenh)}")
PY
mapfile -t THAM_SO < "$TAM/thamso"
mapfile -t LENH < "$TAM/lenh"
TEN_IMAGE="$(cat "$TAM/anh")"
# Tên image có thể đã trỏ sang bản mới hơn (docker pull sau khi tạo): khi đó dùng đúng id đang chạy
if [[ "$(docker image inspect -f '{{.Id}}' "$TEN_IMAGE" 2>/dev/null)" != "$IMAGE_ID" ]]; then
    echo "  ten image $TEN_IMAGE nay tro ban khac (hoac khong con) -> dung dung id dang chay ${IMAGE_ID:7:12}"
    TEN_IMAGE="$IMAGE_ID"
fi
dang_chay="$(docker container inspect -f '{{.State.Running}}' "$CONTAINER")"
mang_cu="$(docker container inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$CONTAINER")"

tra_lai() {   # hoàn tác: xóa cái mới, trả tên + mạng cho cái cũ, bật lại nếu trước đó đang chạy
    echo "== HOAN TAC: tra lai container cu" >&2
    docker rm -f "$CONTAINER" >/dev/null 2>&1
    docker rename "$CU" "$CONTAINER" || return 1
    if [[ " $mang_cu " == *" $MANG "* ]]; then
        docker network connect --ip "$IP_VELXIO" "$MANG" "$CONTAINER" 2>/dev/null \
            || docker network connect "$MANG" "$CONTAINER" 2>/dev/null
    fi
    [[ "$dang_chay" == "true" ]] && docker start "$CONTAINER" >/dev/null
    echo "Da tra lai $CONTAINER nhu cu (cong ${hien:-?})" >&2
}

# ---------- Đổi chỗ ----------
echo "== Dung + doi ten container cu -> $CU"
docker stop -t 20 "$CONTAINER" >/dev/null || exit 1
docker rename "$CONTAINER" "$CU" || exit 1
# Nhả IP cố định 10.89.0.20 trong mạng khoacua cho container mới
[[ " $mang_cu " == *" $MANG "* ]] && docker network disconnect "$MANG" "$CU" >/dev/null 2>&1

echo "== Tao container moi: -p 127.0.0.1:$CONG:80, giu volume + restart policy"
if ! docker create --name "$CONTAINER" "${THAM_SO[@]}" "$TEN_IMAGE" "${LENH[@]}" >/dev/null; then
    tra_lai; exit 1
fi
if [[ " $mang_cu " == *" $MANG "* ]]; then
    docker network connect --ip "$IP_VELXIO" "$MANG" "$CONTAINER" 2>/dev/null \
        || docker network connect "$MANG" "$CONTAINER" || { tra_lai; exit 1; }
fi
docker start "$CONTAINER" >/dev/null || { tra_lai; exit 1; }

echo "== Cho Velxio tra loi /health (toi da 240 s)"
song=0
for _ in $(seq 1 120); do
    if [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$CONG/health" || true)" == "200" ]]; then
        song=1; break
    fi
    sleep 2
done
if (( song == 0 )); then
    echo "LOI: container moi khong tra loi /health" >&2
    docker logs --tail 30 "$CONTAINER" >&2
    tra_lai; exit 1
fi
docker rm "$CU" >/dev/null && echo "Da xoa container cu $CU (volume giu nguyen)"

echo "== Ap lai cac sua trong container (mat khi tao lai)"
bash "$THU_MUC/an-quang-cao-velxio.sh" || echo "CANH BAO: an-quang-cao-velxio.sh loi" >&2
bash "$THU_MUC/cho-nhung-velxio.sh" || echo "CANH BAO: cho-nhung-velxio.sh loi" >&2

echo
echo "Velxio ($CONTAINER): cong $(cong_publish "$CONTAINER")| mang $(docker container inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}={{$v.IPAddress}} {{end}}' "$CONTAINER")"
