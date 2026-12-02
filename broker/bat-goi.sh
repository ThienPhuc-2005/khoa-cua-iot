#!/usr/bin/env bash
# Bắt gói TRƯỚC / SAU khi bật TLS, chứng minh kiểu tấn công 6 "Sniff data on private network" (bao-mat
# mục 5). Bắt NGAY TRONG network namespace của broker (docker run --network container:<broker>), nên thấy
# đúng những byte đi qua card mạng của broker — không cần sửa gì trên máy.
#
# Chạy trên BROKER THỬ (broker-thu.sh), KHÔNG chạy trên broker thật: broker thử dùng tài khoản + K_goc bỏ
# đi, nên mật khẩu lọt vào pcap 1883 là mật khẩu thử (chỉ sống trong /tmp, xóa khi tắt broker thử), không
# phải mật khẩu thật. Cấu hình broker (TLS, ACL, mật mã) y hệt broker thật (broker-thu.sh chép từ cùng file).
#
#   TRƯỚC (1883, không TLS, vẫn có mật khẩu): may-chu gửi một lệnh mở cửa {"id","lenh":"mo",...} tới
#          cua-gia/lenh và một sự kiện tới cua-gia/nhatky. tcpdump -A đọc rõ username, mật khẩu, và JSON.
#   SAU (8883, TLS 1.2): cùng việc đó qua TLS. tcpdump chỉ thấy bản ghi TLS (ClientHello, Application Data).
#
# Chạy TRONG WSL (sau khi: bash broker-thu.sh bat):
#   MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash bat-goi.sh
# Kết quả:
#   bang-chung/bat-goi-truoc.pcap  bang-chung/bat-goi-sau.pcap  (pcap nhỏ, có thể mở bằng Wireshark)
#   in ra màn hình phần tóm tắt tcpdump -A (mật khẩu đã CHE bằng ***), dùng cho bat-goi-truoc-sau.txt
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

GOC="$(dirname "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)")"
TEN="${THU_TEN:-khoacua-broker-thu}"
IP="${THU_IP:-10.89.0.72}"
DIR="${THU_DIR:-/tmp/khoacua-broker-thu}"
IMG_CAP="khoacua-batgoi:tam"          # image mosquitto + tcpdump (tạo một lần, xem ghi chú cuối file)
IMG_MOSQ="eclipse-mosquitto:2.0.22"
M="$DIR/khoa-cua/bi-mat"
RA_PCAP="${RA_PCAP:-/mnt/c/dev/iot-hoc/khoa-cua/bao-mat/bang-chung}"

dang_chay() { [[ "$(docker container inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" == "true" ]]; }
dang_chay "$TEN" || { echo "Broker thu $TEN chua chay -> bash broker-thu.sh bat" >&2; exit 1; }
[[ -s "$M/tai-khoan.json" && -s "$M/ca.crt" ]] || { echo "Thieu $M/tai-khoan.json hoac ca.crt" >&2; exit 1; }
docker image inspect "$IMG_CAP" >/dev/null 2>&1 || {
    echo "Thieu image $IMG_CAP. Tao: docker run --name t --user 0 --entrypoint sh $IMG_MOSQ -c 'apk add --no-cache tcpdump'; docker commit t $IMG_CAP; docker rm t" >&2
    exit 1
}
NHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["nha"])' "$M/tai-khoan.json")"

TAM="$(mktemp -d)"
PUB="khoacua-batgoi-pub"; CAP="khoacua-batgoi-cap"
don() { docker rm -f "$PUB" "$CAP" >/dev/null 2>&1 || true; rm -rf "$TAM"; }
trap don EXIT

# ---- Container phụ chạy mosquitto_pub, mật khẩu đưa qua file tùy chọn (XDG), KHÔNG lên dòng lệnh ----
docker rm -f "$PUB" >/dev/null 2>&1 || true
docker run -d --name "$PUB" --network khoacua --add-host "khoacua-broker:$IP" \
    --entrypoint sleep "$IMG_MOSQ" 600 >/dev/null
python3 - "$M/tai-khoan.json" "$M/ca.crt" <<'PY' | docker exec -i "$PUB" tar -x -C /
import io, json, sys, tarfile
tk = json.load(open(sys.argv[1], encoding="utf-8"))["tai_khoan"]
bo = io.BytesIO()
with tarfile.open(fileobj=bo, mode="w") as tar:
    def them(ten, data, mode=0o600):
        ti = tarfile.TarInfo(ten); ti.size = len(data); ti.mode = mode
        tar.addfile(ti, io.BytesIO(data))
    noi = f"-u may-chu\n-P {tk['may-chu']['mat_khau']}\n".encode()
    them("tk/mosquitto_pub", noi)
    them("ca/ca.crt", open(sys.argv[2], "rb").read(), 0o644)
sys.stdout.buffer.write(bo.getvalue())
PY

LENH="{\"id\":\"demo-batgoi\",\"lenh\":\"mo\",\"nonce\":\"0f1e2d3c4b5a6978\",\"ky\":\"$(printf '0%.0s' {1..64})\"}"
NHATKY="{\"boot\":1,\"stt\":1,\"su_kien\":\"mo\",\"cach\":\"the\",\"ma\":\"DE:AD:BE:EF\",\"lydo\":\"The hop le\"}"
T_LENH="khoacua/$NHA/cua-gia/lenh"
T_NHATKY="khoacua/$NHA/cua-gia/nhatky"

bat_mot() {  # bat_mot <nhan> <cong> <tham so mosquitto_pub chung...>
    local nhan="$1" cong="$2"; shift 2
    docker rm -f "$CAP" >/dev/null 2>&1 || true
    # tcpdump trong net ns cua broker: thay dung nhung byte qua card mang broker
    docker run -d --name "$CAP" --network "container:$TEN" --user 0 \
        --cap-add NET_RAW --cap-add NET_ADMIN -v "$TAM:/cap" --entrypoint tcpdump "$IMG_CAP" \
        -i any -s 0 -U -w "/cap/$nhan.pcap" "tcp port $cong" >/dev/null
    # cho tcpdump san sang (log "listening on") roi them 1 s cho chac
    for _ in $(seq 1 20); do docker logs "$CAP" 2>&1 | grep -q "listening on" && break; sleep 0.2; done
    sleep 1
    # may-chu ghi mot lenh "mo" (ACL cho ghi +/lenh) + thu ghi mot su kien nhatky (ACL tu choi ghi, nhung
    # CONNECT + PUBLISH van di qua day o dang ro tren 1883 -> van la bang chung sniff). -d de in bang chung.
    { docker exec -e XDG_CONFIG_HOME=/tk "$PUB" mosquitto_pub -d "$@" -q 1 -t "$T_LENH"   -m "$LENH"
      docker exec -e XDG_CONFIG_HOME=/tk "$PUB" mosquitto_pub -d "$@" -q 1 -t "$T_NHATKY" -m "$NHATKY"
    } > "$TAM/pub-$nhan.log" 2>&1 || true
    sleep 0.8
    docker stop "$CAP" >/dev/null 2>&1 || true
}

echo "== Bat goi: broker thu $TEN ($IP), nha=$NHA, trong net ns cua broker"
echo "   Tai khoan may-chu (THU, chi song trong $DIR) gui lenh mo cua + su kien nhatky."
echo

bat_mot before 1883 -h khoacua-broker -p 1883
bat_mot after  8883 -h khoacua-broker -p 8883 --cafile /ca/ca.crt --tls-version tlsv1.2

# ---- Doc pcap, CHE mat khau ----
MKMC="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["tai_khoan"]["may-chu"]["mat_khau"])' "$M/tai-khoan.json")"
che() { sed "s/$(printf '%s' "$MKMC" | sed 's/[.[\*^$()+?{|/\\]/\\&/g')/***MAT-KHAU-DA-CHE***/g"; }

doc_pcap() {  # doc_pcap <nhan>
    docker run --rm -v "$TAM:/cap" --user 0 --entrypoint tcpdump "$IMG_CAP" \
        -n -r "/cap/$1.pcap" 2>/dev/null
}
tom_tat() {  # tom_tat <nhan>  (dong -A, che mat khau)
    docker run --rm -v "$TAM:/cap" --user 0 --entrypoint tcpdump "$IMG_CAP" \
        -n -A -r "/cap/$1.pcap" 2>/dev/null | che
}

echo "================= TRƯỚC: cổng 1883 KHÔNG TLS ================="
echo "-- Số gói, kích thước pcap:"
doc_pcap before | wc -l | sed 's/^/   goi: /'
ls -l "$TAM/before.pcap" | awk '{print "   pcap: "$5" byte"}'
echo "-- Các dòng đọc được username / mật khẩu / lệnh (tcpdump -A, mật khẩu che ***):"
tom_tat before | grep -aiE "may-chu|mo\"|lenh|nhatky|su_kien|DE:AD|MAT-KHAU-DA-CHE" | sed 's/^/   /' | head -40 || true
echo
echo "================= SAU: cổng 8883 TLS 1.2 ===================="
echo "-- Số gói, kích thước pcap:"
doc_pcap after | wc -l | sed 's/^/   goi: /'
ls -l "$TAM/after.pcap" | awk '{print "   pcap: "$5" byte"}'
echo "-- Loại bản ghi TLS trong tải (byte đầu mỗi record: 16=Handshake 17=AppData 14=ChangeCipher 15=Alert):"
# tcpdump khong tu giai ma TLS o cong 8883; nhan diNH bang byte content-type + phien ban 03 0x cua record.
hex_after() { docker run --rm -v "$TAM:/cap" --user 0 --entrypoint tcpdump "$IMG_CAP" -r /cap/after.pcap -xx 2>/dev/null; }
{ echo "   Handshake  (16 03 0x): $(hex_after | grep -aoE '1603 0[0-4]' | wc -l) record"
  echo "   AppData    (17 03 0x): $(hex_after | grep -aoE '1703 0[0-4]' | wc -l) record"
  echo "   ChangeCipher(14 03 0x): $(hex_after | grep -aoE '1403 0[0-4]' | wc -l) record"; } || true
echo "-- Thử tìm chữ 'may-chu'/'lenh'/'nhatky'/'DE:AD'/mật khẩu trong tải TLS (phải KHÔNG có):"
n="$(tom_tat after | grep -aicE "may-chu|MAT-KHAU-DA-CHE|su_kien|DE:AD|\"lenh\"|cua-gia" || true)"
echo "   so dong doc duoc: $n (0 = khong doc duoc noi dung nao)"
echo "-- Vài dòng -A đầu của tải TLS (minh hoạ: toàn byte mã hoá, không đọc được):"
tom_tat after | grep -aE "Application Data|\.{6}" | head -4 | cut -c1-90 | sed 's/^/   /' || true

# ---- Luu pcap ----
mkdir -p "$RA_PCAP"
cp "$TAM/before.pcap" "$RA_PCAP/bat-goi-truoc.pcap"
cp "$TAM/after.pcap"  "$RA_PCAP/bat-goi-sau.pcap"
echo
echo "Da luu: $RA_PCAP/bat-goi-truoc.pcap, $RA_PCAP/bat-goi-sau.pcap"
