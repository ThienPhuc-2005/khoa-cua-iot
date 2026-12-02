#!/usr/bin/env bash
# Tạo chứng chỉ TLS cho broker khóa cửa (chạy TRONG WSL, cần OpenSSL 3).
#
#   CA riêng của nhóm : ECDSA P-256, hạn 10 năm  -> bi-mat/ca.khoa (khóa CA, KHÔNG vào volume) + bi-mat/ca.crt
#   Chứng chỉ server  : ECDSA P-256, hạn 5 năm   -> bi-mat/server.khoa + bi-mat/server.crt
#                       SAN = IP:10.89.0.10, IP:127.0.0.1, DNS:localhost, DNS:khoacua-broker (+ THEM_SAN)
#
# Client (ESP32, server Node, nghe.py...) chỉ cần bi-mat/ca.crt. Khóa CA chỉ dùng để ký lại chứng chỉ
# server, nên giữ ngoài volume và ngoài git (bi-mat/ nằm trong .gitignore).
#
# Chạy (trong WSL):      bash /mnt/c/dev/iot-hoc/khoa-cua/broker/tao-chung-chi.sh
# Từ Windows (Git Bash): MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash tao-chung-chi.sh
#
# Tham số:
#   (không có)      Có rồi thì giữ nguyên (chỉ tạo lại chứng chỉ server nếu SAN đổi hoặc không khớp CA).
#   --lam-lai       Tạo lại chứng chỉ server (CA giữ nguyên -> client KHÔNG phải đổi ca.crt).
#   --lam-lai-ca    Tạo lại cả CA. Mọi client phải chép lại ca.crt (firmware phải nạp lại).
# Biến môi trường:
#   THEM_SAN="IP:192.168.1.50,DNS:khoacua.local"  thêm tên/IP vào SAN (vd khi cho ESP32 thật nối qua LAN).
#
# Chạy xong nhớ chạy lại chay-broker.sh để nạp chứng chỉ mới vào broker.
set -euo pipefail
# WSL nối thêm ~50 thư mục Windows (/mnt/c/..., đi qua 9p) vào PATH; docker CLI dò PATH lúc khởi động
# nên mỗi lệnh docker mất 1-4 s. Dùng PATH gọn của Linux: mỗi lệnh docker còn vài chục ms.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

THU_MUC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KHOA_CUA="$(dirname "$THU_MUC")"
BI_MAT="${BI_MAT:-$KHOA_CUA/bi-mat}"
IP_BROKER="${IP_BROKER:-10.89.0.10}"
THEM_SAN="${THEM_SAN:-}"
NGAY_CA=3650
NGAY_SERVER=1825

LAM_LAI=0
LAM_LAI_CA=0
for thamso in "$@"; do
    case "$thamso" in
        --lam-lai)    LAM_LAI=1 ;;
        --lam-lai-ca) LAM_LAI_CA=1; LAM_LAI=1 ;;
        -h|--help)    sed -n '2,24p' "$0"; exit 0 ;;
        *) echo "Tham so khong hieu: $thamso (xem --help)" >&2; exit 2 ;;
    esac
done

command -v openssl >/dev/null || { echo "Thieu openssl (chay script nay trong WSL)" >&2; exit 1; }
case "$(openssl version)" in
    "OpenSSL 3"*) ;;
    *) echo "Can OpenSSL 3, dang co: $(openssl version)" >&2; exit 1 ;;
esac

umask 077
mkdir -p "$BI_MAT"
TAM="$(mktemp -d)"
trap 'rm -rf "$TAM"' EXIT

SAN="IP:${IP_BROKER},IP:127.0.0.1,DNS:localhost,DNS:khoacua-broker${THEM_SAN:+,$THEM_SAN}"

# Cấu hình OpenSSL riêng (không dựa vào /etc/ssl/openssl.cnf để kết quả giống nhau ở mọi máy).
cat > "$TAM/openssl.cnf" <<EOF
[ req ]
distinguished_name = dn
prompt             = no
[ dn ]
CN = khoacua
[ v3_ca ]
basicConstraints       = critical, CA:TRUE, pathlen:0
keyUsage               = critical, keyCertSign, cRLSign
subjectKeyIdentifier   = hash
[ v3_server ]
basicConstraints       = critical, CA:FALSE
keyUsage               = critical, digitalSignature
extendedKeyUsage       = serverAuth
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid:always
subjectAltName         = $SAN
EOF

tao_khoa_ec() {   # $1 = file đích: khóa riêng EC P-256 (PKCS#8)
    openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -pkeyopt ec_param_enc:named_curve -out "$1"
}

# SAN mong muốn, viết theo kiểu OpenSSL in ra ("IP Address:..., DNS:...") rồi sắp xếp để so sánh.
san_chuan() { tr ',' '\n' | sed -e 's/^ *//' -e 's/^IP Address:/IP:/' | sort; }
SAN_MONG_MUON="$(printf '%s' "$SAN" | san_chuan)"

# ---------- CA ----------
if [[ -s "$BI_MAT/ca.khoa" && -s "$BI_MAT/ca.crt" && $LAM_LAI_CA -eq 0 ]]; then
    echo "CA: da co, giu nguyen ($BI_MAT/ca.crt)"
else
    if [[ -s "$BI_MAT/ca.crt" ]]; then
        echo "CA: TAO LAI -> moi client (ESP32, server, nghe.py) phai chep lai ca.crt moi" >&2
    fi
    tao_khoa_ec "$TAM/ca.khoa"
    openssl req -x509 -new -key "$TAM/ca.khoa" -sha256 -days "$NGAY_CA" \
        -subj "/O=Nhom 3 IT4735/CN=Khoa cua CA nhom3" \
        -config "$TAM/openssl.cnf" -extensions v3_ca -out "$TAM/ca.crt"
    cp "$TAM/ca.khoa" "$BI_MAT/ca.khoa"
    cp "$TAM/ca.crt" "$BI_MAT/ca.crt"
    LAM_LAI=1
    echo "CA: da tao $BI_MAT/ca.crt (han $NGAY_CA ngay)"
fi

# ---------- Chứng chỉ server ----------
can_tao_server=$LAM_LAI
if [[ $can_tao_server -eq 0 ]]; then
    if [[ ! -s "$BI_MAT/server.khoa" || ! -s "$BI_MAT/server.crt" ]]; then
        can_tao_server=1
    elif ! openssl verify -CAfile "$BI_MAT/ca.crt" "$BI_MAT/server.crt" >/dev/null 2>&1; then
        echo "Server: chung chi cu khong khop CA hien tai -> tao lai"
        can_tao_server=1
    else
        san_hien_tai="$(openssl x509 -in "$BI_MAT/server.crt" -noout -ext subjectAltName | tail -n +2 | san_chuan)"
        if [[ "$san_hien_tai" != "$SAN_MONG_MUON" ]]; then
            echo "Server: SAN doi -> tao lai"
            can_tao_server=1
        fi
    fi
fi

if [[ $can_tao_server -eq 1 ]]; then
    tao_khoa_ec "$TAM/server.khoa"
    openssl req -new -key "$TAM/server.khoa" -subj "/O=Nhom 3 IT4735/CN=khoacua-broker" \
        -config "$TAM/openssl.cnf" -out "$TAM/server.csr"
    openssl x509 -req -in "$TAM/server.csr" -CA "$BI_MAT/ca.crt" -CAkey "$BI_MAT/ca.khoa" \
        -set_serial "0x$(openssl rand -hex 16)" -days "$NGAY_SERVER" -sha256 \
        -extfile "$TAM/openssl.cnf" -extensions v3_server -out "$TAM/server.crt" 2>/dev/null
    openssl verify -CAfile "$BI_MAT/ca.crt" "$TAM/server.crt" >/dev/null
    cp "$TAM/server.khoa" "$BI_MAT/server.khoa"
    cp "$TAM/server.crt" "$BI_MAT/server.crt"
    echo "Server: da tao $BI_MAT/server.crt (han $NGAY_SERVER ngay)"
else
    echo "Server: da co, SAN khop, giu nguyen ($BI_MAT/server.crt)"
fi

# ---------- In thông tin (không có gì bí mật) ----------
ngay() { openssl x509 -in "$1" -noout -enddate | cut -d= -f2; }
ngay_vn() { date -u -d "$(ngay "$1")" +%d/%m/%Y; }
VAN_TAY_CA="$(openssl x509 -in "$BI_MAT/ca.crt" -noout -fingerprint -sha256 | cut -d= -f2)"
echo
echo "CA     : $(openssl x509 -in "$BI_MAT/ca.crt" -noout -subject | cut -d= -f2-)"
echo "         het han $(ngay "$BI_MAT/ca.crt")"
echo "         SHA-256 $VAN_TAY_CA"
echo "Server : $(openssl x509 -in "$BI_MAT/server.crt" -noout -subject | cut -d= -f2-)"
echo "         het han $(ngay "$BI_MAT/server.crt")"
echo "         SAN     $(openssl x509 -in "$BI_MAT/server.crt" -noout -ext subjectAltName | tail -n +2 | sed 's/^ *//')"

# ---------- Ghi ngày hết hạn vào README (giữa 2 dấu mốc) ----------
README="$THU_MUC/README.md"
if [[ -f "$README" ]] && command -v python3 >/dev/null; then
    HET_HAN_CA="$(ngay_vn "$BI_MAT/ca.crt")" \
    HET_HAN_SERVER="$(ngay_vn "$BI_MAT/server.crt")" \
    TAO_SERVER="$(date -u -d "$(openssl x509 -in "$BI_MAT/server.crt" -noout -startdate | cut -d= -f2)" +%d/%m/%Y)" \
    VAN_TAY_CA="$VAN_TAY_CA" \
    SAN_IN="$(openssl x509 -in "$BI_MAT/server.crt" -noout -ext subjectAltName | tail -n +2 | sed 's/^ *//')" \
    python3 - "$README" <<'PY'
import os, re, sys
tep = sys.argv[1]
e = os.environ
khoi = (
    "<!-- het-han:dau (tao-chung-chi.sh tự ghi phần này) -->\n\n"
    "| Chứng chỉ | Hết hạn | Ghi chú |\n"
    "| --- | --- | --- |\n"
    f"| CA (`bi-mat/ca.crt`) | **{e['HET_HAN_CA']}** | ECDSA P-256, 10 năm. SHA-256: `{e['VAN_TAY_CA']}` |\n"
    f"| Server (`bi-mat/server.crt`) | **{e['HET_HAN_SERVER']}** | ECDSA P-256, 5 năm, tạo {e['TAO_SERVER']}. SAN: `{e['SAN_IN']}` |\n"
    "\n<!-- het-han:cuoi -->"
)
noi_dung = open(tep, encoding="utf-8").read()
moi = re.sub(r"<!-- het-han:dau.*?<!-- het-han:cuoi -->", lambda _: khoi, noi_dung, flags=re.S)
if moi != noi_dung:
    open(tep, "w", encoding="utf-8", newline="\n").write(moi)
    print("Da ghi ngay het han vao broker/README.md")
PY
fi
