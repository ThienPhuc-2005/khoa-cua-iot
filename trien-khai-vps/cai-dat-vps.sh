#!/usr/bin/env bash
# Cài đặt và dựng hệ thống Khóa Cửa IoT (Mosquitto TLS :8883 + Node server độc lập :5320 + Nginx HTTPS)
# trên Ubuntu 24.04 VPS (tối ưu cho máy 1 GB RAM: dùng Mosquitto bản gốc + Node chạy dist/ tĩnh, KHÔNG Docker).
#
# Chạy với quyền root/sudo trên VPS sau khi đã đồng bộ /opt/khoacua/:
#   sudo TEN_MIEN=khoa.thienphuc.tech bash /opt/khoacua/trien-khai-vps/cai-dat-vps.sh
set -euo pipefail

TEN_MIEN="${TEN_MIEN:-khoa.thienphuc.tech}"
NHA="${NHA:-nhom3-a7f2}"
APP="/opt/khoacua"
BI_MAT="/etc/khoacua/bi-mat"
DU_LIEU="/var/lib/khoacua/du-lieu"

echo "== [1/6] Cài gói hệ thống (mosquitto, openssl, python3, nodejs 22) =="
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq mosquitto mosquitto-clients openssl python3 curl ca-certificates gnupg

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq
  apt-get install -y -qq nodejs
fi
echo "   Node: $(node -v) | Mosquitto: $(mosquitto -h 2>&1 | head -n 1 || true)"

echo "== [2/6] Tạo user khoacua & thư mục bí mật / dữ liệu =="
id -u khoacua >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin khoacua
mkdir -p "$BI_MAT" "$DU_LIEU" /etc/mosquitto/khoacua /var/lib/mosquitto
chown -R khoacua:khoacua /var/lib/khoacua /etc/khoacua
chmod 750 /etc/khoacua "$BI_MAT" /var/lib/khoacua "$DU_LIEU"

echo "== [3/6] Sinh CA riêng, chứng chỉ TLS (SAN có DNS:${TEN_MIEN}), tài khoản & K_goc độc lập trên VPS =="
# Luật 10: VPS có bộ bí mật & K_goc RIÊNG, không dùng chung khoa-hmac.txt với laptop
THEM_SAN="DNS:${TEN_MIEN}" BI_MAT="$BI_MAT" bash "$APP/broker/tao-chung-chi.sh"

# Sinh tài khoản + K_goc bằng mosquitto_passwd bản gốc (không cần Docker)
if [ ! -s "$BI_MAT/khoa-hmac.txt" ]; then
  openssl rand -hex 32 > "$BI_MAT/khoa-hmac.txt"
  chmod 600 "$BI_MAT/khoa-hmac.txt"
fi
if [ ! -s "$BI_MAT/tai-khoan.json" ]; then
  python3 - "$BI_MAT/tai-khoan.json" "$NHA" "$TEN_MIEN" <<'PY'
import json, secrets, string, sys
tep, nha, domain = sys.argv[1], sys.argv[2], sys.argv[3]
bang = string.ascii_letters + string.digits + "-_"
def mk(): return "".join(secrets.choice(bang) for _ in range(32))
du = {
    "nha": nha,
    "broker": {
        "tls_tu_windows_va_wsl": "mqtts://127.0.0.1:8883",
        "tls_tu_internet": f"mqtts://{domain}:8883",
    },
    "tai_khoan": {
        "cua-chinh": {"mat_khau": mk(), "vai_tro": "thiet-bi", "mo_ta": "ESP32 cua chinh"},
        "cua-sau":   {"mat_khau": mk(), "vai_tro": "thiet-bi", "mo_ta": "ESP32 cua sau"},
        "cua-gia":   {"mat_khau": mk(), "vai_tro": "thiet-bi", "mo_ta": "Thiet bi gia TS"},
        "may-chu":   {"mat_khau": mk(), "vai_tro": "may-chu",  "mo_ta": "Server web + may ghi + ky lenh"},
    },
}
with open(tep, "w", encoding="utf-8") as f:
    json.dump(du, f, indent=2, ensure_ascii=False)
    f.write("\n")
PY
  chmod 600 "$BI_MAT/tai-khoan.json"
fi

# Băm mật khẩu cho Mosquitto bản gốc
rm -f "$BI_MAT/passwd"
install -m 600 /dev/null "$BI_MAT/passwd"
python3 - "$BI_MAT/tai-khoan.json" "$BI_MAT/passwd" <<'PY'
import json, subprocess, sys
du = json.load(open(sys.argv[1], encoding="utf-8"))
dst = sys.argv[2]
for u, info in du["tai_khoan"].items():
    subprocess.run(["mosquitto_passwd", "-b", dst, u, info["mat_khau"]], check=True)
PY
chmod 600 "$BI_MAT/passwd"

# Sinh ACL từ acl.mau (bản nộp: không có ke-tan-cong)
sed -e "s/{{NHA}}/${NHA}/g" -e '/^#DEMO_TAN_CONG#/d' "$APP/broker/acl.mau" > "$BI_MAT/acl"

# Chép tệp cần thiết vào /etc/mosquitto/khoacua với quyền chuẩn cho user mosquitto
cp "$BI_MAT/ca.crt" "$BI_MAT/server.crt" "$BI_MAT/server.khoa" "$BI_MAT/passwd" "$BI_MAT/acl" /etc/mosquitto/khoacua/
chown -R mosquitto:mosquitto /etc/mosquitto/khoacua
chmod 600 /etc/mosquitto/khoacua/server.khoa /etc/mosquitto/khoacua/passwd
chmod 644 /etc/mosquitto/khoacua/ca.crt /etc/mosquitto/khoacua/server.crt /etc/mosquitto/khoacua/acl

# Quyền thư mục bí mật cho user khoacua
chown -R khoacua:khoacua "$BI_MAT"
chmod 600 "$BI_MAT/ca.khoa" "$BI_MAT/server.khoa" "$BI_MAT/khoa-hmac.txt" "$BI_MAT/tai-khoan.json"

echo "== [4/6] Cấu hình Mosquitto bản gốc (CHỈ cổng 8883 TLS, tắt hẳn 1883) =="
# Lưu ý: /etc/mosquitto/mosquitto.conf của Ubuntu đã đặt sẵn persistence + persistence_location + log_dest file
cat > /etc/mosquitto/conf.d/khoacua.conf <<'EOF'
per_listener_settings false
allow_anonymous false
password_file /etc/mosquitto/khoacua/passwd
acl_file /etc/mosquitto/khoacua/acl
autosave_interval 300
persistent_client_expiration 7d
max_packet_size 32768
max_connections 64
sys_interval 0
log_type error
log_type warning
log_type notice
log_type information
connection_messages true

listener 8883 0.0.0.0
protocol mqtt
certfile /etc/mosquitto/khoacua/server.crt
keyfile /etc/mosquitto/khoacua/server.khoa
cafile /etc/mosquitto/khoacua/ca.crt
require_certificate false
tls_version tlsv1.2
ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305
EOF
systemctl enable --now mosquitto
systemctl restart mosquitto

# Mở cổng 8883 trong iptables nếu chưa có (chèn trước dòng REJECT cuối)
if ! iptables -C INPUT -p tcp -m state --state NEW -m tcp --dport 8883 -j ACCEPT 2>/dev/null; then
  REJ_LINE="$(iptables -L INPUT --line-numbers -n | awk '/REJECT/{print $1; exit}')"
  if [ -n "$REJ_LINE" ]; then
    iptables -I INPUT "$REJ_LINE" -p tcp -m state --state NEW -m tcp --dport 8883 -j ACCEPT
  else
    iptables -A INPUT -p tcp -m state --state NEW -m tcp --dport 8883 -j ACCEPT
  fi
  if command -v netfilter-persistent >/dev/null; then
    netfilter-persistent save || true
  fi
fi

echo "== [5/6] Cài dependency tối thiểu & chạy service khoacua-web (:5320 chỉ loopback) =="
cd "$APP/dashboard"
npm ci --omit=dev --no-audit --no-fund
# tsx nằm ở devDependencies nhưng server độc lập cần tsx (nhẹ ~10 MB)
if [ ! -x "$APP/dashboard/node_modules/.bin/tsx" ]; then
  npm install --no-save --no-audit --no-fund tsx
fi
chown -R khoacua:khoacua "$APP/dashboard" "$DU_LIEU"

sed "s|https://khoa.thienphuc.tech|https://${TEN_MIEN}|g" \
  "$APP/trien-khai-vps/khoacua-web.service" > /etc/systemd/system/khoacua-web.service
systemctl daemon-reload
systemctl enable --now khoacua-web
systemctl restart khoacua-web

echo "== [6/6] Cấu hình Nginx cho ${TEN_MIEN} (giữ nguyên các site khác) =="
sed "s|khoa.thienphuc.tech|${TEN_MIEN}|g" \
  "$APP/trien-khai-vps/nginx-khoa.conf" > "/etc/nginx/sites-available/${TEN_MIEN}"
ln -sf "/etc/nginx/sites-available/${TEN_MIEN}" "/etc/nginx/sites-enabled/${TEN_MIEN}"
nginx -t
systemctl reload nginx

echo "HOAN TAT CAI DAT CO BAN. Chay tiep certbot --nginx -d ${TEN_MIEN} khi DNS da tro ve IP VPS."
