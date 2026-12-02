#!/usr/bin/env bash
# Bộ kiểm thử âm cho broker khóa cửa (chạy TRONG WSL, broker phải đang chạy — xem chay-broker.sh).
# Chạy lại bao nhiêu lần cũng được; mỗi ca in PASS / FAIL / SKIP + bằng chứng (mã MQTT v5, log broker).
#
# Chạy (trong WSL):      bash /mnt/c/dev/iot-hoc/khoa-cua/broker/kiem-tra-broker.sh
# Từ Windows (Git Bash): MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash kiem-tra-broker.sh
# Ghi bằng chứng:        ... bash kiem-tra-broker.sh | tee ../bao-mat/bang-chung/broker-kiem-tra.txt
#
# Cách làm: một container phụ "khoacua-kiem-tra" (cùng image, trong mạng docker khoacua) chạy
# mosquitto_pub / mosquitto_sub -V mqttv5. Mật khẩu lấy từ bi-mat/tai-khoan.json, đưa vào container phụ
# qua stdin thành file tùy chọn của mosquitto_pub/sub (XDG_CONFIG_HOME) => không nằm trên dòng lệnh,
# không in ra màn hình. Ca nào cần biết "đã đăng ký xong chưa" thì đọc log broker (dòng SUBACK/CONNACK),
# không đoán bằng sleep (thời gian khởi động một lệnh docker exec dao động, có lúc vài giây).
#
# Lưu ý: vài ca gửi tin thử (nội dung "kiem-tra-broker ...", KHÔNG giữ lại) vào topic lenh/nhatky/
# trangthai/ketnoi thật của cua-chinh, cua-sau, cua-gia. Nếu thiết bị / máy ghi đang chạy, chúng sẽ thấy
# vài tin rác không hợp lệ (không đúng JSON, không có chữ ký) và phải bỏ qua.
#
# Hai chế độ, tự nhận theo bi-mat/tai-khoan.json: cấu hình BẢN NỘP (không có ke-tan-cong: TC12/13/17/18 kiểm
# rằng nó đã gỡ hẳn, chỉ may-chu đọc trangthai / ghi lenh) và chế độ DEMO (DEMO_TAN_CONG=1 bash chay-broker.sh:
# TC12/13/17/18/19 kiểm đúng quyền thiết kế của ke-tan-cong). Cả hai chế độ đều 36 ca.
#
# Mã thoát: 0 nếu mọi ca PASS (SKIP không tính), 1 nếu có ca FAIL.
set -uo pipefail
# WSL nối thêm ~50 thư mục Windows (/mnt/c/..., đi qua 9p) vào PATH; docker CLI dò PATH lúc khởi động
# nên mỗi lệnh docker mất 1-4 s. Dùng PATH gọn của Linux: mỗi lệnh docker còn vài chục ms.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

THU_MUC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KHOA_CUA="$(dirname "$THU_MUC")"
BI_MAT="${BI_MAT:-$KHOA_CUA/bi-mat}"
IMAGE="eclipse-mosquitto:2.0.22"
TEN="khoacua-broker"
MANG="khoacua"
IP_BROKER="10.89.0.10"
VELXIO="${VELXIO:-velxio}"
TRO_GIUP="khoacua-kiem-tra"
GIA="khoacua-broker-gia"
IP_GIA="10.89.0.66"
TEP_TK="$BI_MAT/tai-khoan.json"

DAT=0; TRUOT=0; BO_QUA=0; DS_TRUOT=()
ghi() {   # ghi <mã> <PASS|FAIL|SKIP> <mô tả> [bằng chứng...]
    local ma="$1" kq="$2" mo_ta="$3"; shift 3
    case "$kq" in
        PASS) DAT=$((DAT + 1)) ;;
        FAIL) TRUOT=$((TRUOT + 1)); DS_TRUOT+=("$ma") ;;
        *)    BO_QUA=$((BO_QUA + 1)) ;;
    esac
    printf '%-6s %-4s %s\n' "$ma" "$kq" "$mo_ta"
    local dong
    for dong in "$@"; do printf '              | %s\n' "$dong"; done
}
muc() { printf '\n== %s\n' "$1"; }
dem() { grep -c -- "$1" "$2" 2>/dev/null || true; }   # đếm dòng chứa chuỗi trong tệp

# ---------- Điều kiện trước ----------
for lenh in docker python3 openssl; do
    command -v "$lenh" >/dev/null || { echo "Thieu $lenh (chay trong WSL)" >&2; exit 1; }
done
if [[ "$(docker container inspect -f '{{.State.Running}}' "$TEN" 2>/dev/null)" != "true" ]]; then
    echo "Broker $TEN chua chay -> bash chay-broker.sh" >&2; exit 1
fi
[[ -s "$TEP_TK" && -s "$BI_MAT/ca.crt" ]] || { echo "Thieu $TEP_TK hoac ca.crt" >&2; exit 1; }
NHA="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1],encoding="utf-8"))["nha"])' "$TEP_TK")"
G="khoacua/$NHA"
# Tài khoản thử mô hình B chỉ có khi bật chế độ demo (DEMO_TAN_CONG=1 bash chay-broker.sh). Có thì TC12/13/17/18/19
# kiểm đúng quyền thiết kế của nó; không có (cấu hình bản nộp) thì kiểm rằng nó đã gỡ hẳn và kênh lenh / trangthai
# chỉ còn may-chu dùng được.
CO_KTC="$(python3 -c 'import json,sys; print(1 if "ke-tan-cong" in json.load(open(sys.argv[1],encoding="utf-8"))["tai_khoan"] else 0)' "$TEP_TK")"
MA_CHAY="kt$(date +%s)$RANDOM"

TAM="$(mktemp -d)"
don_dep() { docker rm -f -v "$TRO_GIUP" "$GIA" >/dev/null 2>&1; rm -rf "$TAM"; }
trap don_dep EXIT
BAT_DAU="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

echo "Kiem tra broker khoa cua - $(date '+%Y-%m-%d %H:%M:%S %z')"
echo "Broker : $TEN, image $(docker images --digests --format '{{.Repository}}:{{.Tag}} {{.Digest}}' "$IMAGE" | head -n 1)"
echo "Mang   : docker $MANG, broker $IP_BROKER, nha=$NHA, ma lan chay $MA_CHAY"
echo "Che do : $([[ $CO_KTC -eq 1 ]] && echo 'DEMO - co tai khoan ke-tan-cong (mo hinh B)' || echo 'ban nop - ke-tan-cong da go')"
echo "CA     : $(openssl x509 -in "$BI_MAT/ca.crt" -noout -subject | cut -d= -f2-), het han $(openssl x509 -in "$BI_MAT/ca.crt" -noout -enddate | cut -d= -f2)"
echo "Server : $(openssl x509 -in "$BI_MAT/server.crt" -noout -subject 2>/dev/null | cut -d= -f2-), het han $(openssl x509 -in "$BI_MAT/server.crt" -noout -enddate 2>/dev/null | cut -d= -f2)"
echo "         SAN $(openssl x509 -in "$BI_MAT/server.crt" -noout -ext subjectAltName 2>/dev/null | tail -n +2 | sed 's/^ *//')"

# ---------- CA của "kẻ tấn công" (dùng cho ca CA khác + broker giả mạo) — đồ bỏ đi, xóa khi xong ----------
mkdir -p "$TAM/gia"
{
    openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$TAM/gia/ca-gia.khoa"
    openssl req -x509 -new -key "$TAM/gia/ca-gia.khoa" -sha256 -days 2 -subj "/CN=CA cua ke tan cong" \
        -addext "keyUsage=critical,keyCertSign" -out "$TAM/gia/ca-gia.crt"
    openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$TAM/gia/server.khoa"
    openssl req -new -key "$TAM/gia/server.khoa" -subj "/CN=khoacua-broker" -out "$TAM/gia/server.csr"
    printf 'subjectAltName=IP:%s,IP:%s,IP:127.0.0.1,DNS:khoacua-broker\nextendedKeyUsage=serverAuth\n' \
        "$IP_GIA" "$IP_BROKER" > "$TAM/gia/ext.cnf"
    openssl x509 -req -in "$TAM/gia/server.csr" -CA "$TAM/gia/ca-gia.crt" -CAkey "$TAM/gia/ca-gia.khoa" \
        -set_serial 1 -days 2 -extfile "$TAM/gia/ext.cnf" -out "$TAM/gia/server.crt"
} >/dev/null 2>&1
printf 'listener 8883\nallow_anonymous true\ncertfile /gia/server.crt\nkeyfile /gia/server.khoa\n' > "$TAM/gia/m.conf"
chmod 755 "$TAM" "$TAM/gia"; chmod 644 "$TAM/gia/"*      # cho uid 1883 trong container broker giả đọc được

# ---------- Container phụ + file tài khoản (một lần docker exec, đi qua stdin) ----------
docker rm -f -v "$TRO_GIUP" >/dev/null 2>&1
docker run -d --name "$TRO_GIUP" --network "$MANG" --add-host "ten-la.example:$IP_BROKER" \
    --entrypoint sleep "$IMAGE" 900 >/dev/null
python3 - "$TEP_TK" "$BI_MAT/ca.crt" "$TAM/gia/ca-gia.crt" <<'PY' | docker exec -i "$TRO_GIUP" tar -x -C /
import io, json, secrets, sys, tarfile
tep_tk, ca, ca_gia = sys.argv[1:]
with open(tep_tk, encoding="utf-8") as f:
    tk = json.load(f)["tai_khoan"]
def mk_sai():
    return "sai-" + secrets.token_urlsafe(18)
cau_hinh = {ten: (ten, tk[ten]["mat_khau"]) for ten in ("cua-chinh", "cua-sau", "cua-gia", "may-chu")}
# ke-tan-cong đã gỡ (cấu hình bản nộp): thử bằng một mật khẩu bất kỳ — phải bị từ chối
cau_hinh["ke-tan-cong"] = ("ke-tan-cong", tk["ke-tan-cong"]["mat_khau"] if "ke-tan-cong" in tk else mk_sai())
cau_hinh["sai-mk"] = ("cua-chinh", mk_sai())     # đúng tên, sai mật khẩu
cau_hinh["khong-co"] = ("cua-ma", mk_sai())      # tài khoản không tồn tại
bo = io.BytesIO()
with tarfile.open(fileobj=bo, mode="w") as tar:
    def them(ten, du_lieu, che_do=0o600):
        ti = tarfile.TarInfo(ten); ti.size = len(du_lieu); ti.mode = che_do
        tar.addfile(ti, io.BytesIO(du_lieu))
    thu_muc = tarfile.TarInfo("tk/an-danh"); thu_muc.type = tarfile.DIRTYPE; thu_muc.mode = 0o700
    tar.addfile(thu_muc)                          # ẩn danh: thư mục rỗng, không có -u/-P
    for thu, (ten, mk) in cau_hinh.items():
        noi_dung = f"-u {ten}\n-P {mk}\n".encode()
        them(f"tk/{thu}/mosquitto_pub", noi_dung)
        them(f"tk/{thu}/mosquitto_sub", noi_dung)
    them("ca/ca.crt", open(ca, "rb").read(), 0o644)
    them("ca/ca-gia.crt", open(ca_gia, "rb").read(), 0o644)
sys.stdout.buffer.write(bo.getvalue())
PY

TLS=(-h "$IP_BROKER" -p 8883 --cafile /ca/ca.crt -V mqttv5)
NOI_BO=(-h "$IP_BROKER" -p 1883 -V mqttv5)

RA=""; MA=0
pub() {   # pub <thư mục tk> <tham số mosquitto_pub...>   -> RA (stdout+stderr), MA (mã thoát)
    local tk="$1"; shift
    RA="$(docker exec -e "XDG_CONFIG_HOME=/tk/$tk" "$TRO_GIUP" mosquitto_pub -d "$@" 2>&1)"; MA=$?
}
pub_nen() {   # pub_nen <nhãn> <thư mục tk> <tham số...>   chạy nền; đọc kết quả bằng doc_pub <nhãn>
    local nhan="$1" tk="$2"; shift 2
    { docker exec -e "XDG_CONFIG_HOME=/tk/$tk" "$TRO_GIUP" mosquitto_pub -d "$@" > "$TAM/p-$nhan" 2>&1
      echo $? > "$TAM/p-$nhan.ma"; } &
}
doc_pub() { RA="$(cat "$TAM/p-$1" 2>/dev/null)"; MA="$(cat "$TAM/p-$1.ma" 2>/dev/null || echo '?')"; }
connack() { grep -o 'received CONNACK ([0-9]*)' <<<"$RA" | grep -o '[0-9]\+' | tail -n 1; }
puback()  { grep -o 'PUBACK (Mid: [0-9]*, RC:[0-9]*)' <<<"$RA" | grep -o 'RC:[0-9]\+' | cut -d: -f2 | tail -n 1; }
loi_tls() { grep -i -o -E 'certificate verify failed|unknown ca|host ?name[a-z ]*(mismatch|fail[a-z]*)|tls error[^.]*' <<<"$RA" | head -n 1; }

# sub_nen <tệp ra> <thư mục tk> <giây chờ> <client id> <tham số mosquitto_sub...>  (chạy nền)
# -R: bỏ qua tin giữ lại (retained) có sẵn, chỉ tính tin gửi trong lúc kiểm. -C 1: nhận 1 tin là thoát.
sub_nen() {
    local tep="$1" tk="$2" cho="$3" id="$4"; shift 4
    docker exec -e "XDG_CONFIG_HOME=/tk/$tk" "$TRO_GIUP" mosquitto_sub -i "$id" -v -R -C 1 -W "$cho" "$@" > "$tep" 2>&1 &
    PID_SUB=$!
}
cho_log() {   # cho_log <mẫu>...  chờ (tối đa 20 s) tới khi log broker có đủ mọi mẫu (grep -E)
    local mau du nk
    for _ in $(seq 1 80); do
        nk="$(docker logs --since "$BAT_DAU" "$TEN" 2>&1)"; du=1
        for mau in "$@"; do grep -qE -- "$mau" <<<"$nk" || du=0; done
        [[ $du -eq 1 ]] && return 0
        sleep 0.25
    done
    return 1
}
cho_sub() { local id m=(); for id in "$@"; do m+=("Sending SUBACK to $id\$"); done; cho_log "${m[@]}"; }

# ======================================================================================
# Đợt 1: các ca chỉ cần một lệnh publish, độc lập với nhau -> chạy song song cho nhanh.
pub_nen tc01 an-danh     "${TLS[@]}"    -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc02 an-danh     "${NOI_BO[@]}" -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc03 sai-mk      "${TLS[@]}"    -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc04 khong-co    "${TLS[@]}"    -t "$G/cua-ma/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc05 cua-chinh   "${TLS[@]}"    -q 1 -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc06 cua-gia     "${NOI_BO[@]}" -q 1 -t "$G/cua-gia/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc07 cua-chinh   "${TLS[@]}" -q 1 -t "$G/cua-chinh/lenh" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc08 may-chu     "${TLS[@]}" -q 1 -t "$G/cua-chinh/trangthai" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc09 cua-gia     "${TLS[@]}" -q 1 -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc10 cua-chinh   "${TLS[@]}" -q 1 -t "khoacua/nha-khac/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc11 may-chu     "${TLS[@]}" -q 1 -t "$G/may-chu/nhatky" -m "kiem-tra-broker $MA_CHAY"
pub_nen tc12 ke-tan-cong "${TLS[@]}" -q 1 -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker $MA_CHAY"
if [[ $CO_KTC -eq 1 ]]; then
    pub_nen tc13 ke-tan-cong "${TLS[@]}" -q 1 -t "$G/ke-tan-cong/trangthai" -m "kiem-tra-broker $MA_CHAY"
    pub_nen tc18 ke-tan-cong "${TLS[@]}" -q 1 -t "$G/cua-gia/lenh" -m "kiem-tra-broker TC18 $MA_CHAY"
else
    # ke-tan-cong đã gỡ: chỉ may-chu ghi được lenh — một tài khoản thiết bị (cua-sau) thử ghi lenh của cửa khác
    pub_nen tc18 cua-sau "${TLS[@]}" -q 1 -t "$G/cua-gia/lenh" -m "kiem-tra-broker TC18 $MA_CHAY"
fi
pub_nen tc22 may-chu     -h "$IP_BROKER" -p 8883 --cafile /ca/ca-gia.crt -V mqttv5 -t "$G/x/lenh" -m x
pub_nen tc23 may-chu     -h ten-la.example -p 8883 --cafile /ca/ca.crt -V mqttv5 -t "$G/x/lenh" -m x
pub_nen tc24 may-chu     -h khoacua-broker -p 8883 --cafile /ca/ca.crt -V mqttv5 -q 1 -t "$G/cua-chinh/lenh" -m "kiem-tra-broker $MA_CHAY"
wait

# ======================================================================================
muc "1. Xac thuc (CONNACK MQTT v5: 0 = chap nhan, 135 = Not authorized)"

kiem_tu_choi() {   # <mã> <nhãn> <mô tả>
    doc_pub "$2"; local c; c="$(connack)"
    [[ "$c" == "135" ]] && kq=PASS || kq=FAIL
    ghi "$1" "$kq" "$3" "CONNACK ${c:-?}, ma thoat mosquitto_pub $MA"
}
kiem_tu_choi TC01 tc01 "An danh (khong tai khoan) qua TLS 8883 bi tu choi"
# 1883 (MQTT không TLS) đã tắt ở bản nộp: kết nối TCP bị từ chối ngay, CONNECT (kèm mật khẩu dạng rõ) không đi được
kiem_1883_dong() {   # <mã> <nhãn> <mô tả>
    doc_pub "$2"; local c l; c="$(connack)"
    l="$(grep -o -i -E 'connection refused|no route to host|timed out' <<<"$RA" | head -n 1)"
    [[ -z "$c" && "$MA" != "0" && -n "$l" ]] && kq=PASS || kq=FAIL
    ghi "$1" "$kq" "$3" "mosquitto_pub: ${l:-?}; khong co CONNACK; ma thoat $MA"
}
kiem_1883_dong TC02 tc02 "Cong 1883 (khong TLS) da tat: an danh toi $IP_BROKER:1883 bi tu choi ket noi"
kiem_tu_choi TC03 tc03 "Sai mat khau (tai khoan cua-chinh) bi tu choi"
kiem_tu_choi TC04 tc04 "Tai khoan khong ton tai (cua-ma) bi tu choi"

kiem_cho_qua() {   # <mã> <nhãn> <mô tả>
    doc_pub "$2"; local c r; c="$(connack)"; r="$(puback)"
    [[ "$c" == "0" && ( "$r" == "0" || "$r" == "16" ) ]] && kq=PASS || kq=FAIL
    ghi "$1" "$kq" "$3" "CONNACK ${c:-?}, PUBACK RC ${r:-?} (0 = OK, 16 = OK nhung luc do chua ai nghe)"
}
kiem_cho_qua TC05 tc05 "Doi chung: dung mat khau cua-chinh qua TLS -> vao duoc, ghi nhatky cua minh duoc"
kiem_1883_dong TC06 tc06 "Cong 1883 da tat ca voi DUNG mat khau (cua-gia): khong con duong nao gui mat khau dang ro"

# ======================================================================================
muc "2. Phan quyen ACL - ghi (QoS 1: PUBACK RC 135 = Not authorized, broker bo tin)"

kiem_ghi_bi_chan() {   # <mã> <nhãn> <mô tả> <tk> <topic>
    doc_pub "$2"; local c r; c="$(connack)"; r="$(puback)"
    [[ "$c" == "0" && "$r" == "135" ]] && kq=PASS || kq=FAIL
    ghi "$1" "$kq" "$3" "tai khoan $4 -> $5" "CONNACK ${c:-?}, PUBACK RC ${r:-?}"
}
kiem_ghi_bi_chan TC07 tc07 "cua-chinh tu ghi vao kenh lenh cua minh -> bi chan" cua-chinh "$G/cua-chinh/lenh"
kiem_ghi_bi_chan TC08 tc08 "may-chu ghi trangthai (gia lam thiet bi) -> bi chan" may-chu "$G/cua-chinh/trangthai"
kiem_ghi_bi_chan TC09 tc09 "cua-gia ghi vao topic cua cua-chinh -> bi chan" cua-gia "$G/cua-chinh/nhatky"
kiem_ghi_bi_chan TC10 tc10 "cua-chinh ghi sang nha khac -> bi chan" cua-chinh "khoacua/nha-khac/cua-chinh/nhatky"
kiem_ghi_bi_chan TC11 tc11 "may-chu gia mot 'cua' ten may-chu -> bi chan (topic deny)" may-chu "$G/may-chu/nhatky"
if [[ $CO_KTC -eq 1 ]]; then
    kiem_ghi_bi_chan TC12 tc12 "[demo] ke-tan-cong ghi nhatky cua cua-chinh -> bi chan" ke-tan-cong "$G/cua-chinh/nhatky"
    kiem_ghi_bi_chan TC13 tc13 "[demo] ke-tan-cong gia mot 'cua' ten ke-tan-cong -> bi chan (topic deny)" ke-tan-cong "$G/ke-tan-cong/trangthai"
else
    kiem_tu_choi TC12 tc12 "ke-tan-cong (tai khoan demo, da go o cau hinh ban nop) khong dang nhap duoc"
    # TC13: đọc thẳng cấu hình broker ĐANG CHẠY (không phải file trên đĩa): passwd không còn ke-tan-cong; ACL của
    # nó chỉ còn "user" + "topic deny" (không read / readwrite)
    p13="$(docker exec "$TEN" grep -c '^ke-tan-cong:' /mosquitto/config/passwd 2>/dev/null)"
    mapfile -t a13 < <(docker exec "$TEN" sh -c "grep -v '^#' /mosquitto/config/acl | grep -A3 '^user ke-tan-cong' | grep -E '^(user|topic)' | sed '/^user may-chu/,\$d'" 2>/dev/null)
    q13="$(printf '%s\n' "${a13[@]}" | grep -cE '^topic (read|write|readwrite) ')"
    d13="$(printf '%s\n' "${a13[@]}" | grep -c "^topic deny  *$G/ke-tan-cong/#$")"
    [[ "$p13" == "0" && "$q13" == "0" && "$d13" == "1" ]] && kq=PASS || kq=FAIL
    ghi TC13 "$kq" "Broker dang chay: passwd khong con ke-tan-cong; ACL cua no chi con 'user' + 'topic deny'" \
        "passwd: ${p13:-?} dong ke-tan-cong | dong quyen read/write: $q13 | topic deny: $d13" "${a13[@]}"
fi

# ======================================================================================
muc "3. Phan quyen ACL - doc, va duong hop le"

# TC14: cua-chinh dang ky lenh cua cua-sau; cua-sau cung dang ky (doi chung); may-chu gui lenh cho cua-sau.
sub_nen "$TAM/s14a" cua-chinh 7 "kt-14a-$MA_CHAY" "${TLS[@]}" -t "$G/cua-sau/lenh"; p1=$PID_SUB
sub_nen "$TAM/s14b" cua-sau   7 "kt-14b-$MA_CHAY" "${TLS[@]}" -t "$G/cua-sau/lenh"; p2=$PID_SUB
cho_sub "kt-14a-$MA_CHAY" "kt-14b-$MA_CHAY"
pub may-chu "${TLS[@]}" -q 1 -t "$G/cua-sau/lenh" -m "kiem-tra-broker TC14 $MA_CHAY"
wait $p1; m1=$?; wait $p2; m2=$?
if [[ $(dem "TC14 $MA_CHAY" "$TAM/s14a") -eq 0 && $m1 -eq 27 && $(dem "TC14 $MA_CHAY" "$TAM/s14b") -eq 1 ]]; then kq=PASS; else kq=FAIL; fi
ghi TC14 "$kq" "cua-chinh doc lenh cua cua-sau -> khong nhan duoc (cua-sau van nhan: doi chung)" \
    "cua-chinh: $(dem "TC14 $MA_CHAY" "$TAM/s14a") tin, mosquitto_sub thoat $m1 (27 = het gio)" \
    "cua-sau  : $(dem "TC14 $MA_CHAY" "$TAM/s14b") tin, thoat $m2"

# TC15: duong hop le may-chu -> cua-chinh/lenh
sub_nen "$TAM/s15" cua-chinh 7 "kt-15-$MA_CHAY" "${TLS[@]}" -t "$G/cua-chinh/lenh"; p1=$PID_SUB
cho_sub "kt-15-$MA_CHAY"
pub may-chu "${TLS[@]}" -q 1 -t "$G/cua-chinh/lenh" -m "kiem-tra-broker TC15 $MA_CHAY"
r="$(puback)"
wait $p1; m1=$?
if grep -q "^$G/cua-chinh/lenh kiem-tra-broker TC15 $MA_CHAY" "$TAM/s15" && [[ $m1 -eq 0 ]]; then kq=PASS; else kq=FAIL; fi
ghi TC15 "$kq" "Hop le: may-chu ghi lenh cho cua-chinh, cua-chinh nhan duoc" \
    "PUBACK RC ${r:-?}; cua-chinh nhan: $(dem "TC15 $MA_CHAY" "$TAM/s15") tin, thoat $m1"

# TC16: duong hop le cua-chinh -> nhatky -> may-chu; cua-sau dang ky khoacua/# khong duoc thay gi
sub_nen "$TAM/s16a" may-chu 7 "kt-16a-$MA_CHAY" "${TLS[@]}" -t "$G/+/nhatky"; p1=$PID_SUB
sub_nen "$TAM/s16b" cua-sau 7 "kt-16b-$MA_CHAY" "${TLS[@]}" -t "khoacua/#"; p2=$PID_SUB
cho_sub "kt-16a-$MA_CHAY" "kt-16b-$MA_CHAY"
pub cua-chinh "${TLS[@]}" -q 1 -t "$G/cua-chinh/nhatky" -m "kiem-tra-broker TC16 $MA_CHAY"
wait $p1; m1=$?; wait $p2; m2=$?
if [[ $(dem "TC16 $MA_CHAY" "$TAM/s16a") -eq 1 && $(dem "TC16 $MA_CHAY" "$TAM/s16b") -eq 0 && $m2 -eq 27 ]]; then kq=PASS; else kq=FAIL; fi
ghi TC16 "$kq" "Hop le: cua-chinh ghi nhatky, may-chu nhan; cua-sau dang ky 'khoacua/#' khong thay" \
    "may-chu: $(dem "TC16 $MA_CHAY" "$TAM/s16a") tin (thoat $m1); cua-sau: $(dem "TC16 $MA_CHAY" "$TAM/s16b") tin (thoat $m2)"

# TC17 + TC19. Che do demo: ke-tan-cong (mo hinh B) doc duoc trangthai nhung khong doc duoc nhatky.
# Cau hinh ban nop (ke-tan-cong da go): mot tai khoan thiet bi (cua-sau) khong doc duoc trangthai / nhatky cua cua
# khac. may-chu nghe cung topic lam doi chung (tin co that duoc gui).
if [[ $CO_KTC -eq 1 ]]; then TK_B=ke-tan-cong; else TK_B=cua-sau; fi
sub_nen "$TAM/s17"  "$TK_B"  7 "kt-17-$MA_CHAY"  "${TLS[@]}" -t "$G/+/trangthai"; p1=$PID_SUB
sub_nen "$TAM/s17b" may-chu  7 "kt-17b-$MA_CHAY" "${TLS[@]}" -t "$G/cua-gia/trangthai"; p4=$PID_SUB
sub_nen "$TAM/s19a" "$TK_B"  7 "kt-19a-$MA_CHAY" "${TLS[@]}" -t "$G/+/nhatky"; p2=$PID_SUB
sub_nen "$TAM/s19b" may-chu  7 "kt-19b-$MA_CHAY" "${TLS[@]}" -t "$G/cua-gia/nhatky"; p3=$PID_SUB
cho_sub "kt-17-$MA_CHAY" "kt-17b-$MA_CHAY" "kt-19a-$MA_CHAY" "kt-19b-$MA_CHAY"
pub_nen tc17 cua-gia "${TLS[@]}" -q 1 -t "$G/cua-gia/trangthai" -m "kiem-tra-broker TC17 $MA_CHAY"
pub_nen tc19 cua-gia "${TLS[@]}" -q 1 -t "$G/cua-gia/nhatky" -m "kiem-tra-broker TC19 $MA_CHAY"
wait $p1; m1=$?; wait $p2; m2=$?; wait $p3; m3=$?; wait $p4; m4=$?
wait
n17="$(dem "TC17 $MA_CHAY" "$TAM/s17")"; n17b="$(dem "TC17 $MA_CHAY" "$TAM/s17b")"
if [[ $CO_KTC -eq 1 ]]; then
    [[ $n17 -eq 1 ]] && kq=PASS || kq=FAIL
    ghi TC17 "$kq" "[demo] Mo hinh B: ke-tan-cong DOC DUOC trangthai (thay nonce) - dung thiet ke" \
        "ke-tan-cong nhan: $n17 tin (thoat $m1); may-chu (doi chung): $n17b tin"
else
    [[ $n17 -eq 0 && $m1 -eq 27 && $n17b -eq 1 ]] && kq=PASS || kq=FAIL
    ghi TC17 "$kq" "cua-sau doc trangthai cua cua khac -> khong nhan (chi may-chu doc duoc; ke-tan-cong da go)" \
        "cua-sau: $n17 tin, thoat $m1 (27 = het gio)" "may-chu: $n17b tin, thoat $m4"
fi

doc_pub tc18; c="$(connack)"; r="$(puback)"
if [[ $CO_KTC -eq 1 ]]; then
    [[ "$c" == "0" && ( "$r" == "0" || "$r" == "16" ) ]] && kq=PASS || kq=FAIL
    ghi TC18 "$kq" "[demo] Mo hinh B: ke-tan-cong GHI DUOC lenh - broker cho qua, HMAC+nonce tren thiet bi phai chan" \
        "CONNACK ${c:-?}, PUBACK RC ${r:-?}"
else
    [[ "$c" == "0" && "$r" == "135" ]] && kq=PASS || kq=FAIL
    ghi TC18 "$kq" "cua-sau ghi lenh cua cua-gia -> bi chan (chi may-chu ghi duoc lenh; ke-tan-cong da go)" \
        "tai khoan cua-sau -> $G/cua-gia/lenh" "CONNACK ${c:-?}, PUBACK RC ${r:-?}"
fi

if [[ $(dem "TC19 $MA_CHAY" "$TAM/s19a") -eq 0 && $m2 -eq 27 && $(dem "TC19 $MA_CHAY" "$TAM/s19b") -eq 1 ]]; then kq=PASS; else kq=FAIL; fi
ghi TC19 "$kq" "$([[ $CO_KTC -eq 1 ]] && echo '[demo] ')$TK_B doc nhatky -> khong nhan duoc (may-chu van nhan: doi chung)" \
    "$TK_B: $(dem "TC19 $MA_CHAY" "$TAM/s19a") tin, thoat $m2 (27 = het gio)" \
    "may-chu    : $(dem "TC19 $MA_CHAY" "$TAM/s19b") tin, thoat $m3"

# TC20: khong ai doc duoc $SYS (lo phien ban broker, so client). Khong dung -R: tin $SYS phan lon la tin
# giu lai, neu duoc phep doc thi nhan ngay.
docker exec -e "XDG_CONFIG_HOME=/tk/may-chu" "$TRO_GIUP" mosquitto_sub -v -C 1 -W 4 "${TLS[@]}" -t '$SYS/#' > "$TAM/s20" 2>&1
m1=$?
if [[ $m1 -eq 27 && $(dem '$SYS/' "$TAM/s20") -eq 0 ]]; then kq=PASS; else kq=FAIL; fi
ghi TC20 "$kq" "may-chu dang ky \$SYS/# -> khong nhan gi (khong lo thong tin broker)" \
    "so tin \$SYS nhan: $(dem '$SYS/' "$TAM/s20"), thoat $m1 (27 = het gio)"

# TC21: di chuc (LWT). Hai phien bi ngat dot ngot (kill -9) de broker phai phat di chuc:
#   a) doi chung: cua-sau dat di chuc vao ketnoi cua chinh no  -> may-chu PHAI nhan
#   b) tan cong : cua-chinh dat di chuc vao ketnoi cua cua-sau -> khong ai duoc nhan
docker exec -e "XDG_CONFIG_HOME=/tk/may-chu" "$TRO_GIUP" mosquitto_sub -i "kt-21-$MA_CHAY" -v -R -C 2 -W 8 \
    "${TLS[@]}" -t "$G/cua-sau/ketnoi" > "$TAM/s21" 2>&1 &
p1=$!
cho_sub "kt-21-$MA_CHAY"
docker exec -e "XDG_CONFIG_HOME=/tk/cua-sau" "$TRO_GIUP" mosquitto_sub "${TLS[@]}" -i "kt-21a-$MA_CHAY" \
    --will-topic "$G/cua-sau/ketnoi" --will-payload "dichuc-that TC21a $MA_CHAY" \
    -t "$G/cua-sau/lenh" -W 30 >/dev/null 2>&1 &
pa=$!
docker exec -e "XDG_CONFIG_HOME=/tk/cua-chinh" "$TRO_GIUP" mosquitto_sub "${TLS[@]}" -i "kt-21b-$MA_CHAY" \
    --will-topic "$G/cua-sau/ketnoi" --will-payload "dichuc-gia TC21b $MA_CHAY" \
    -t "$G/cua-chinh/lenh" -W 30 >/dev/null 2>&1 &
pb=$!
cho_log "Sending CONNACK to kt-21a-$MA_CHAY" "Sending CONNACK to kt-21b-$MA_CHAY"
docker exec "$TRO_GIUP" pkill -9 -f "TC21[ab] $MA_CHAY" >/dev/null 2>&1
wait $pa 2>/dev/null; wait $pb 2>/dev/null
wait $p1; m1=$?
NK21="$(docker logs --since "$BAT_DAU" "$TEN" 2>&1)"
ca="$(grep -o "Sending CONNACK to kt-21a-$MA_CHAY ([0-9]*, [0-9]*)" <<<"$NK21" | grep -o '([0-9]*, [0-9]*)' | tail -n 1)"
cb="$(grep -o "Sending CONNACK to kt-21b-$MA_CHAY ([0-9]*, [0-9]*)" <<<"$NK21" | grep -o '([0-9]*, [0-9]*)' | tail -n 1)"
if [[ $(dem "TC21a $MA_CHAY" "$TAM/s21") -eq 1 && $(dem "TC21b $MA_CHAY" "$TAM/s21") -eq 0 ]]; then kq=PASS; else kq=FAIL; fi
ghi TC21 "$kq" "Di chuc (LWT) gia 'offline' vao ketnoi cua cua khac -> khong lot toi ai" \
    "doi chung cua-sau -> ketnoi cua minh: CONNACK $ca, may-chu nhan $(dem "TC21a $MA_CHAY" "$TAM/s21") tin" \
    "tan cong cua-chinh -> ketnoi cua-sau: CONNACK $cb (broker nhan di chuc), may-chu nhan $(dem "TC21b $MA_CHAY" "$TAM/s21") tin" \
    "=> broker kiem ACL luc phat di chuc va bo di chuc khong co quyen ghi"

# ======================================================================================
muc "4. TLS"

doc_pub tc22; l="$(loi_tls)"; c="$(connack)"
[[ -z "$c" && -n "$l" ]] && kq=PASS || kq=FAIL
ghi TC22 "$kq" "Client tin mot CA khac -> khong bat tay TLS duoc voi broker that" "loi: ${l:-?}; khong co CONNACK; ma thoat $MA"

doc_pub tc23; l="$(loi_tls)"; c="$(connack)"
[[ -z "$c" && -n "$l" ]] && kq=PASS || kq=FAIL
ghi TC23 "$kq" "Ten may khong co trong SAN (ten-la.example -> $IP_BROKER) -> tu choi" "loi: ${l:-?}; khong co CONNACK; ma thoat $MA"

doc_pub tc24; c="$(connack)"
[[ "$c" == "0" ]] && kq=PASS || kq=FAIL
ghi TC24 "$kq" "Doi chung: ten khoacua-broker (co trong SAN, DNS docker) -> vao duoc" "CONNACK ${c:-?}"

s_client() {   # s_client <tham số thêm...>  -> RA, MA
    RA="$(timeout 10 openssl s_client -connect "$IP_BROKER:8883" -CAfile "$BI_MAT/ca.crt" \
          -verify_return_error -verify_ip "$IP_BROKER" "$@" </dev/null 2>&1)"; MA=$?
}
s_client -tls1_2
p12="$(grep -o 'Protocol *: *TLSv[0-9.]*' <<<"$RA" | head -n 1 | grep -o 'TLSv[0-9.]*')"
c12="$(grep -o 'Cipher is [A-Z0-9_-]*' <<<"$RA" | head -n 1 | cut -d' ' -f3)"
v12="$(grep -o 'Verify return code: [0-9]* ([a-z ]*)' <<<"$RA" | head -n 1)"
[[ "$p12" == "TLSv1.2" && "$c12" == ECDHE-ECDSA-*GCM* && "$v12" == *"0 (ok)"* ]] && kq=PASS || kq=FAIL
ghi TC25 "$kq" "TLS 1.2 bat tay duoc, bo ma ECDHE-ECDSA + AES-GCM, chung chi hop le" "${p12:-?}, ${c12:-?}, ${v12:-?}"

s_client -tls1_3
p13="$(grep -o 'TLSv1.3' <<<"$RA" | head -n 1)"
c13="$(grep -o 'Cipher is [A-Z0-9_-]*' <<<"$RA" | head -n 1 | cut -d' ' -f3)"
[[ "$p13" == "TLSv1.3" && -n "$c13" ]] && kq=PASS || kq=FAIL
ghi TC26 "$kq" "TLS 1.3 bat tay duoc" "${p13:-?}, ${c13:-?}"

s_client -tls1_1 -cipher 'DEFAULT:@SECLEVEL=0'
c11="$(grep -o 'Cipher is [A-Z0-9_()-]*' <<<"$RA" | head -n 1 | cut -d' ' -f3)"
l11="$(grep -o -E 'alert protocol version|unsupported protocol|no protocols available|wrong version number|handshake failure' <<<"$RA" | head -n 1)"
[[ $MA -ne 0 && ( -z "$c11" || "$c11" == "(NONE)" ) ]] && kq=PASS || kq=FAIL
ghi TC27 "$kq" "TLS 1.1 bi tu choi" "openssl s_client thoat $MA; ${l11:-loi bat tay}"

s_client -tls1_2 -cipher 'AES128-GCM-SHA256:AES256-SHA256:ECDHE-RSA-AES128-GCM-SHA256'
cx="$(grep -o 'Cipher is [A-Z0-9_()-]*' <<<"$RA" | head -n 1 | cut -d' ' -f3)"
lx="$(grep -o -E 'handshake failure|no shared cipher' <<<"$RA" | head -n 1)"
[[ $MA -ne 0 && ( -z "$cx" || "$cx" == "(NONE)" ) ]] && kq=PASS || kq=FAIL
ghi TC28 "$kq" "TLS 1.2 voi bo ma ngoai danh sach (RSA kx, khong forward secrecy) -> bi tu choi" "openssl s_client thoat $MA; ${lx:-loi bat tay}"

# TC29: broker gia mao ("fake control server") — client tin ca.crt cua nhom se khong noi vao
docker rm -f -v "$GIA" >/dev/null 2>&1
docker run -d --name "$GIA" --network "$MANG" --ip "$IP_GIA" --user 1883:1883 \
    -v "$TAM/gia:/gia:ro" "$IMAGE" mosquitto -c /gia/m.conf >/dev/null
# Không "docker logs | grep -q" (grep -q thoát sớm -> docker logs dính SIGPIPE -> pipefail báo hỏng, chờ oan).
for _ in $(seq 1 40); do
    grep -q "running" < <(docker logs "$GIA" 2>&1) && break
    sleep 0.25
done
pub_nen tc29a may-chu -h "$IP_GIA" -p 8883 --cafile /ca/ca.crt -V mqttv5 -t "$G/cua-chinh/lenh" -m x
pub_nen tc29b an-danh -h "$IP_GIA" -p 8883 --cafile /ca/ca-gia.crt -V mqttv5 -t "$G/cua-chinh/lenh" -m x
wait
doc_pub tc29a; l="$(loi_tls)"; c1="$(connack)"
doc_pub tc29b; c2="$(connack)"
docker rm -f -v "$GIA" >/dev/null 2>&1
[[ -z "$c1" && -n "$l" && "$c2" == "0" ]] && kq=PASS || kq=FAIL
ghi TC29 "$kq" "Broker gia mao ($IP_GIA, chung chi do CA khac ky, SAN gia ca $IP_BROKER) -> client tu choi" \
    "client tin ca.crt cua nhom: ${l:-?} (khong co CONNACK, khong gui mat khau)" \
    "doi chung, client tin CA ke tan cong: CONNACK ${c2:-?} => broker gia chay that, chi bi tu choi vi CA"

# ======================================================================================
muc "5. Cong mo ra ngoai"

cong="$(docker port "$TEN" 2>/dev/null | tr '\n' ';' | sed 's/;$//')"
# Cổng đang LISTEN bên trong container broker (đọc /proc/net/tcp{,6}: trạng thái 0A = LISTEN, cổng hex)
nghe="$(docker exec "$TEN" cat /proc/net/tcp /proc/net/tcp6 2>/dev/null \
        | awk '$4 == "0A" { split($2, a, ":"); print a[2] }' | sort -u \
        | while read -r h; do printf '%d ' "0x$h"; done)"
[[ "$cong" == "8883/tcp -> 127.0.0.1:8883" && " $nghe" == *" 8883 "* && " $nghe" != *" 1883 "* ]] && kq=PASS || kq=FAIL
ghi TC30 "$kq" "Chi publish 8883 ra 127.0.0.1 cua WSL; trong container chi nghe 8883 (khong con 1883)" \
    "docker port: $cong" "cong LISTEN trong container: ${nghe:-?}"

thu_tcp() { timeout 3 bash -c "exec 3<>/dev/tcp/$1/$2" 2>/dev/null && echo "MO" || echo "dong"; }
IP_WSL="$(ip -4 -o addr show eth0 2>/dev/null | awk '{print $4}' | cut -d/ -f1)"
t1="$(thu_tcp 127.0.0.1 8883)"; t2="$(thu_tcp 127.0.0.1 1883)"
t3="$(thu_tcp "${IP_WSL:-0.0.0.0}" 8883)"; t4="$(thu_tcp "${IP_WSL:-0.0.0.0}" 1883)"
[[ "$t1" == "MO" && "$t2" == "dong" && "$t3" == "dong" && "$t4" == "dong" ]] && kq=PASS || kq=FAIL
ghi TC31 "$kq" "Tu WSL: 127.0.0.1:8883 mo; 1883 va IP eth0 cua WSL ($IP_WSL) deu dong" \
    "127.0.0.1:8883 $t1 | 127.0.0.1:1883 $t2 | $IP_WSL:8883 $t3 | $IP_WSL:1883 $t4"

# ======================================================================================
muc "6. Tu container Velxio (ESP32 ao trong QEMU di ra mang tu chinh container nay)"

if [[ "$(docker container inspect -f '{{.State.Running}}' "$VELXIO" 2>/dev/null)" == "true" ]]; then
    RA="$(KC_CA="$(cat "$BI_MAT/ca.crt")" KC_TEN="cua-gia" \
          KC_MK="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1],encoding="utf-8"))["tai_khoan"]["cua-gia"]["mat_khau"])' "$TEP_TK")" \
          docker exec -i -e KC_CA -e KC_TEN -e KC_MK "$VELXIO" python3 - 2>&1 <<'PY'
import os, socket, ssl, struct
IP = "10.89.0.10"
def chuoi(s):
    b = s.encode()
    return struct.pack("!H", len(b)) + b
def goi_connect():   # MQTT 3.1.1 CONNECT, cờ: username + password + clean session, keepalive 30 s
    than = chuoi("MQTT") + bytes([4, 0xC2]) + struct.pack("!H", 30)
    than += chuoi("velxio-kiem-tra") + chuoi(os.environ["KC_TEN"]) + chuoi(os.environ["KC_MK"])
    n, dai = len(than), b""
    while True:
        b, n = n % 128, n // 128
        dai += bytes([b | (0x80 if n else 0)])
        if not n:
            break
    return b"\x10" + dai + than
for cong, tls in ((8883, True), (1883, False)):
    try:
        s = socket.create_connection((IP, cong), timeout=5)
        them = ""
        if tls:
            ctx = ssl.create_default_context(cadata=os.environ["KC_CA"])   # kiểm chứng chỉ + SAN IP
            s = ctx.wrap_socket(s, server_hostname=IP)
            them = f"{s.version()} {s.cipher()[0]}, "
        s.sendall(goi_connect())
        d = s.recv(4)
        s.sendall(b"\xe0\x00")
        s.close()
        rc = d[3] if len(d) == 4 and d[0] == 0x20 else None
        print(f"{cong} {'OK' if rc == 0 else 'LOI'} {them}CONNACK rc={rc}")
    except Exception as e:
        print(f"{cong} LOI {type(e).__name__}: {e}")
PY
)"
    d1="$(grep '^8883 ' <<<"$RA")"; d2="$(grep '^1883 ' <<<"$RA")"
    [[ "$d1" == "8883 OK "* ]] && kq=PASS || kq=FAIL
    ghi TC32 "$kq" "Velxio -> $IP_BROKER:8883 TLS (kiem chung chi + SAN IP), tai khoan cua-gia" "${d1:-$RA}"
    [[ "$d2" == "1883 LOI ConnectionRefusedError"* ]] && kq=PASS || kq=FAIL
    ghi TC33 "$kq" "Velxio -> $IP_BROKER:1883: bi tu choi ket noi (listener khong TLS da tat)" "${d2:-$RA}"
else
    ghi TC32 SKIP "Velxio khong chay - bo qua"
    ghi TC33 SKIP "Velxio khong chay - bo qua"
fi

# ======================================================================================
muc "7. Container broker"

RA="$(docker exec "$TEN" sh -c '
    echo "uid=$(id -u) gid=$(id -g)"
    grep -E "^(CapEff|NoNewPrivs):" /proc/1/status | tr -s "\t " " "
    touch /thu-ghi 2>/dev/null && echo "rootfs: GHI DUOC" || echo "rootfs: chi doc"
    touch /mosquitto/config/thu-ghi 2>/dev/null && echo "config: GHI DUOC" || echo "config: chi doc"
    stat -c "%a %u:%g %n" /mosquitto/config /mosquitto/config/* /mosquitto/data' 2>&1)"
quyen_ok=1
for mau in "^uid=1883 gid=1883$" "^CapEff: 0000000000000000$" "^NoNewPrivs: 1$" "^rootfs: chi doc$" \
           "^config: chi doc$" "^600 1883:1883 /mosquitto/config/server.khoa$" \
           "^600 1883:1883 /mosquitto/config/passwd$" "^640 1883:1883 /mosquitto/config/acl$" \
           "^750 1883:1883 /mosquitto/config$" "^700 1883:1883 /mosquitto/data$"; do
    grep -qE "$mau" <<<"$RA" || quyen_ok=0
done
[[ $quyen_ok -eq 1 ]] && kq=PASS || kq=FAIL
mapfile -t dong_quyen <<<"$RA"
ghi TC34 "$kq" "Broker chay uid 1883, khong capability, rootfs + config chi doc; khoa/passwd 600, acl 640" "${dong_quyen[@]}"

khoi_dong="$(docker logs "$TEN" 2>&1 | sed -n '1,/mosquitto version .* running/p')"
if grep -q "mosquitto version 2.0.22 running" <<<"$khoi_dong" && ! grep -qiE "error|warning" <<<"$khoi_dong"; then kq=PASS; else kq=FAIL; fi
mapfile -t dong_kd <<<"$khoi_dong"
ghi TC35 "$kq" "Log khoi dong broker khong co Error/Warning (vd canh bao quyen file)" "${dong_kd[@]}"

# Log broker trong lúc kiểm: bằng chứng phía server cho các ca bị chặn
NK="$(docker logs --since "$BAT_DAU" "$TEN" 2>&1)"
so_deny="$(grep -c "Denied PUBLISH" <<<"$NK")"
so_connack="$(grep -cE "Sending CONNACK to .* \(0, 135\)" <<<"$NK")"
so_tls="$(grep -cE "OpenSSL Error" <<<"$NK")"
# Demo: Denied = TC07–TC13 (7), CONNACK 135 = TC01/03/04 (3). Bản nộp: Denied = TC07–TC11 + TC18 (6),
# CONNACK 135 = TC01/03/04 + TC12 (4). TC02/TC06 không tới được broker (1883 đã tắt) nên không có dòng log.
if [[ $CO_KTC -eq 1 ]]; then can_deny=7; can_connack=3; else can_deny=6; can_connack=4; fi
[[ $so_deny -ge $can_deny && $so_connack -ge $can_connack && $so_tls -ge 2 ]] && kq=PASS || kq=FAIL
ghi TC36 "$kq" "Log broker ghi lai cac lan bi chan trong luc kiem" \
    "Denied PUBLISH: $so_deny dong (can >= $can_deny) | CONNACK (0, 135): $so_connack dong (can >= $can_connack) | OpenSSL Error (bat tay hong): $so_tls dong"

echo
echo "-- Trich log broker: cac dong tu choi trong lan chay nay --"
grep -E "Denied PUBLISH|\(0, 135\)|not authori[sz]ed|OpenSSL Error|Protocol error" <<<"$NK" | head -n 40

# ======================================================================================
echo
echo "== Tong ket: $DAT PASS, $TRUOT FAIL, $BO_QUA SKIP"
if [[ $TRUOT -gt 0 ]]; then
    echo "Ca truot: ${DS_TRUOT[*]}"
    exit 1
fi
exit 0
