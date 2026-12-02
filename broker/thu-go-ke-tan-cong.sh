#!/usr/bin/env bash
# Kiểm cơ chế bật / gỡ tài khoản `ke-tan-cong` bằng cờ DEMO_TAN_CONG (../bao-mat/README.md mục 2) TRÊN BẢN SAO,
# chạy TRONG WSL. Không đụng broker thật, bi-mat thật hay script thật: chép broker/ + bi-mat/ vào /tmp, dựng một
# broker thử riêng (container khoacua-broker-sb, 10.89.0.69 trong mạng khoacua, 127.0.0.1:18883, volume riêng)
# bằng chính chay-broker.sh (chỉ đổi tên / IP / cổng / volume), rồi:
#   A. bật demo (DEMO_TAN_CONG=1 bash chay-broker.sh): ke-tan-cong nối được (CONNACK 0), ACL có 2 dòng quyền;
#   B. chạy lại chay-broker.sh KHÔNG cờ (như launcher mỗi lần bật): vẫn bật — lựa chọn được nhớ, không lật ngầm;
#   C. gỡ (DEMO_TAN_CONG=0 bash chay-broker.sh): ke-tan-cong + mật khẩu cũ -> CONNACK 5; không còn trong
#      tai-khoan.json lẫn passwd của broker; ACL chỉ còn `user ke-tan-cong` + `topic deny`; cua-chinh, may-chu
#      vẫn nối được;
#   D. chạy lại tao-tai-khoan.sh rồi chay-broker.sh không cờ: ke-tan-cong không quay lại.
# Xong thì xóa broker thử, volume thử và bản sao. Không in mật khẩu.
# Chạy: MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash thu-go-ke-tan-cong.sh
set -uo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# Bản chép đọc BI_MAT="${BI_MAT:-...}": shell còn export BI_MAT (vd trỏ vào bi-mat THẬT) thì broker thử sẽ ghi đè
# tai-khoan.json / passwd / khoa-hmac.txt ở đó. Bỏ biến; mọi lần gọi bản chép đều truyền BI_MAT = bản sao.
unset BI_MAT DEMO_TAN_CONG
GOC="$(dirname "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)")"
SB="$(mktemp -d /tmp/go-ktc.XXXXXX)"
TEN=khoacua-broker-sb
IP=10.89.0.69
CONG=127.0.0.1:18883
VOL1=khoacua-sb-cauhinh
VOL2=khoacua-sb-dulieu
don() {
    docker rm -f -v "$TEN" >/dev/null 2>&1
    docker volume rm "$VOL1" "$VOL2" >/dev/null 2>&1
    rm -rf "$SB"
}
trap don EXIT
umask 077
mkdir -p "$SB/khoa-cua/broker" "$SB/khoa-cua/bi-mat"
cp "$GOC"/broker/{chay-broker.sh,tao-tai-khoan.sh,tao-chung-chi.sh,acl.mau,mosquitto.conf} "$SB/khoa-cua/broker/"
# Bí mật thật chép vào bản sao (tài khoản cửa / may-chu giữ nguyên để thử "các tài khoản khác vẫn nối được").
# KHÔNG chép demo-tan-cong.txt: bản sao bắt đầu ở cấu hình bản nộp (tắt).
for f in tai-khoan.json passwd passwd.dau ca.crt server.crt server.khoa khoa-hmac.txt; do
    [[ -e "$GOC/bi-mat/$f" ]] && cp "$GOC/bi-mat/$f" "$SB/khoa-cua/bi-mat/"
done
B="$SB/khoa-cua/broker"; M="$SB/khoa-cua/bi-mat"
# Broker thu: doi ten, IP, cong, volume (moi thu khac giu nguyen logic cua chay-broker.sh)
sed -i -e "s/^TEN=\"khoacua-broker\"/TEN=\"$TEN\"/" \
       -e "s/^IP_BROKER=\"10.89.0.10\"/IP_BROKER=\"$IP\"/" \
       -e "s/^VOL_CAUHINH=.*/VOL_CAUHINH=\"$VOL1\"/" \
       -e "s/^VOL_DULIEU=.*/VOL_DULIEU=\"$VOL2\"/" \
       -e "s/^CONG_TLS=.*/CONG_TLS=\"$CONG\"/" "$B/chay-broker.sh"
# Kiểm đủ MỌI biến đã đổi và không còn tên thật nào (sed trượt = broker thử gắn nhầm volume / IP của broker thật)
for mau in "^TEN=\"$TEN\"\$" "^IP_BROKER=\"$IP\"\$" "^VOL_CAUHINH=\"$VOL1\"\$" "^VOL_DULIEU=\"$VOL2\"\$" "^CONG_TLS=\"$CONG\"\$"; do
    grep -q "$mau" "$B/chay-broker.sh" || { echo "LOI: sed ban sao hong (thieu $mau)"; exit 1; }
done
if grep -qE '^(TEN="khoacua-broker"|IP_BROKER="10\.89\.0\.10"|VOL_CAUHINH="khoacua-broker-cauhinh"|VOL_DULIEU="khoacua-broker-dulieu"|CONG_TLS="127\.0\.0\.1:8883")$' "$B/chay-broker.sh"; then
    echo "LOI: ban sao chay-broker.sh con tro vao broker that"; exit 1
fi

cat > "$SB/thu.py" <<'PY'
# python3 thu.py <ten> <tep mat khau | json:ten> <hanh dong...>: noi MQTT 3.1.1 qua TLS 127.0.0.1:18883, in CONNACK
import json, socket, ssl, struct, sys, time
ten, nguon, *viec = sys.argv[1:]
M = sys.argv[0].rsplit("/", 1)[0] + "/khoa-cua/bi-mat"
if nguon.startswith("json:"):
    mk = json.load(open(M + "/tai-khoan.json", encoding="utf-8"))["tai_khoan"][nguon[5:]]["mat_khau"]
else:
    mk = open(nguon, encoding="utf-8").read().strip()
def chuoi(s):
    b = s.encode(); return struct.pack("!H", len(b)) + b
def goi(loai, than):
    n, dau = len(than), bytearray([loai])
    while True:
        d, n = n % 128, n // 128
        dau.append(d | (0x80 if n else 0))
        if not n: break
    return bytes(dau) + than
ctx = ssl.create_default_context(cafile=M + "/ca.crt")
s = ctx.wrap_socket(socket.create_connection(("127.0.0.1", 18883), timeout=10), server_hostname="127.0.0.1")
cid = "thu-go-" + ten + "-" + str(int(time.time() * 1000) % 100000)
s.sendall(goi(0x10, chuoi("MQTT") + bytes([4, 0xC2]) + struct.pack("!H", 30) + chuoi(cid) + chuoi(ten) + chuoi(mk)))
try:
    r = s.recv(4)
except Exception as e:
    r = b""
rc = r[3] if len(r) >= 4 and r[0] == 0x20 else None
print(f"  {ten}: CONNACK {rc if rc is not None else '(khong co, bi dong)'}")
if rc == 0:
    for topic in viec:
        s.sendall(goi(0x30, chuoi(topic) + b"thu-go-ke-tan-cong"))
        print(f"  {ten}: PUBLISH QoS0 -> {topic}")
    time.sleep(0.5)
    s.sendall(bytes([0xE0, 0]))
s.close()
PY

NHA="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["nha"])' "$M/tai-khoan.json")"
co_json() { python3 -c 'import json,sys; print(1 if "ke-tan-cong" in json.load(open(sys.argv[1]))["tai_khoan"] else 0)' "$M/tai-khoan.json"; }
# Trạng thái THẬT trong container broker thử (không phải file trên đĩa): dòng passwd + dòng ACL có hiệu lực
trong_broker() {
    local p a
    p="$(docker exec "$TEN" grep -c '^ke-tan-cong:' /mosquitto/config/passwd 2>/dev/null)"
    a="$(docker exec "$TEN" sh -c "grep -v '^#' /mosquitto/config/acl | grep -A3 '^user ke-tan-cong' | grep -E '^(user|topic)' | grep -v '^user may-chu'" 2>/dev/null | sed 's/^/        /')"
    echo "     tai-khoan.json co ke-tan-cong: $(co_json); passwd trong broker: ${p:-?} dong ke-tan-cong"
    echo "     ACL co hieu luc cua ke-tan-cong trong broker:"
    echo "$a"
}
bat() {   # bat [DEMO_TAN_CONG]: chạy bản chép chay-broker.sh, in các dòng chính
    if [[ -n "${1:-}" ]]; then
        BI_MAT="$M" DEMO_TAN_CONG="$1" VELXIO=khong-co-velxio bash "$B/chay-broker.sh" 2>&1
    else
        BI_MAT="$M" VELXIO=khong-co-velxio bash "$B/chay-broker.sh" 2>&1
    fi | grep -E "^(Da |Cau hinh|Broker|LOI|== Tai khoan|   tai-khoan|   passwd|   ke-tan-cong|  ke-tan-cong)" | sed 's/^/     /'
}

echo "== 0. Ban sao bat dau o cau hinh ban nop (khong co demo-tan-cong.txt)"
bat
trong_broker
python3 "$SB/thu.py" cua-chinh json:cua-chinh

echo
echo "== A. Bat demo: DEMO_TAN_CONG=1 bash chay-broker.sh"
bat 1
trong_broker
python3 "$SB/thu.py" ke-tan-cong json:ke-tan-cong
# Chep mat khau ke-tan-cong ra file tam de thu o buoc C (khong in)
python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["tai_khoan"]["ke-tan-cong"]["mat_khau"])' "$M/tai-khoan.json" > "$SB/mk-cu"

echo
echo "== B. Chay lai chay-broker.sh KHONG co (nhu launcher): lua chon duoc nho"
bat
trong_broker
python3 "$SB/thu.py" ke-tan-cong "$SB/mk-cu"

echo
echo "== C. Go: DEMO_TAN_CONG=0 bash chay-broker.sh"
bat 0
trong_broker
python3 "$SB/thu.py" ke-tan-cong "$SB/mk-cu" "khoacua/$NHA/ke-tan-cong/nhatky" "khoacua/$NHA/cua-chinh/lenh"
python3 "$SB/thu.py" cua-chinh json:cua-chinh
python3 "$SB/thu.py" may-chu json:may-chu
echo "  log broker:"
docker logs "$TEN" 2>&1 | grep -E "ke-tan-cong" | grep -iE "not auth|denied|disconnect|Sending CONNACK" | tail -3 | sed 's/^/    /'

echo
echo "== D. Chay lai tao-tai-khoan.sh roi chay-broker.sh khong co: ke-tan-cong KHONG quay lai"
BI_MAT="$M" bash "$B/tao-tai-khoan.sh" 2>&1 | grep -E "^(tai-khoan.json|passwd|ke-tan-cong)" | sed 's/^/     /'
bat
trong_broker
python3 "$SB/thu.py" ke-tan-cong "$SB/mk-cu"
echo "== Xong (don broker thu + ban sao)"
