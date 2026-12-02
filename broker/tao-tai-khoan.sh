#!/usr/bin/env bash
# Tạo tài khoản MQTT cho broker khóa cửa + khóa gốc HMAC (chạy TRONG WSL, cần docker + python3).
#
# Sinh ra (đều nằm trong khoa-cua/bi-mat/, thư mục này bị .gitignore — KHÔNG commit):
#   tai-khoan.json   tên tài khoản + mật khẩu ngẫu nhiên (32 ký tự A-Z a-z 0-9 - _ , ~192 bit)
#   passwd           bản băm PBKDF2-SHA512 cho Mosquitto (sinh bằng mosquitto_passwd trong image,
#                    vì cả Windows lẫn WSL không cài sẵn công cụ mosquitto)
#   khoa-hmac.txt    K_goc 32 byte (64 ký tự hex) để ký lệnh — chỉ tạo khi CHƯA có, không bao giờ ghi đè
#
# Tài khoản mặc định:
#   cua-chinh, cua-sau, cua-gia   thiết bị (mỗi cửa chỉ ghi/đọc nhánh topic của chính nó)
#   may-chu                       cổng server: đọc toàn bộ nhà, ghi kênh lệnh
# Chỉ khi bật chế độ demo (DEMO_TAN_CONG=1):
#   ke-tan-cong                   thử nghiệm mô hình B: đọc trạng thái + đọc/ghi lệnh (cảnh 4, thu-dau-cuoi.ts)
#   Tắt (mặc định của bản nộp) thì ke-tan-cong bị XÓA khỏi tai-khoan.json và passwd (mật khẩu cũ hết dùng được).
#
# Chạy:      bash tao-tai-khoan.sh                  (giữ mật khẩu cũ, chỉ thêm tài khoản còn thiếu)
#            bash tao-tai-khoan.sh --doi-mat-khau   (đổi MỌI mật khẩu -> phải nạp lại firmware/server)
#            bash tao-tai-khoan.sh cua-ben cua-kho  (thêm cửa mới; tên: chữ thường, số, gạch nối)
# Biến môi trường: NHA (mặc định lấy trong tai-khoan.json, không có thì nhom3-a7f2);
#   DEMO_TAN_CONG=1 / 0 (bật / tắt tài khoản ke-tan-cong, ghi nhớ vào bi-mat/demo-tan-cong.txt; không đặt thì
#   theo lần chọn trước, chưa chọn lần nào = tắt). Thường đặt cờ này cho chay-broker.sh, nó tự gọi script này.
#
# Script không in mật khẩu ra màn hình. Chạy xong nhớ chạy lại chay-broker.sh để nạp passwd mới.
set -euo pipefail
# WSL nối thêm ~50 thư mục Windows (/mnt/c/..., đi qua 9p) vào PATH; docker CLI dò PATH lúc khởi động
# nên mỗi lệnh docker mất 1-4 s. Dùng PATH gọn của Linux: mỗi lệnh docker còn vài chục ms.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

THU_MUC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KHOA_CUA="$(dirname "$THU_MUC")"
BI_MAT="${BI_MAT:-$KHOA_CUA/bi-mat}"
IMAGE="${IMAGE:-eclipse-mosquitto:2.0.22}"
TEP_TK="$BI_MAT/tai-khoan.json"
TEP_DEMO="$BI_MAT/demo-tan-cong.txt"

DOI_MOI=0
CUA_THEM=()
for thamso in "$@"; do
    case "$thamso" in
        --doi-mat-khau) DOI_MOI=1 ;;
        -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
        -*) echo "Tham so khong hieu: $thamso (xem --help)" >&2; exit 2 ;;
        *)
            if [[ ! "$thamso" =~ ^[a-z0-9][a-z0-9-]{0,22}$ ]]; then
                echo "Ten cua khong hop le: '$thamso' (chu thuong, so, gach noi, toi da 23 ky tu)" >&2; exit 2
            fi
            CUA_THEM+=("$thamso") ;;
    esac
done

# Chế độ demo kịch bản B: cờ DEMO_TAN_CONG (0/1) thắng; không đặt thì theo lần chọn trước (file nhớ).
case "${DEMO_TAN_CONG:-}" in
    1|0) DEMO="$DEMO_TAN_CONG" ;;
    "")  if [[ -f "$TEP_DEMO" ]]; then DEMO=1; else DEMO=0; fi ;;
    *)   echo "DEMO_TAN_CONG phai la 0 hoac 1 (dang la '$DEMO_TAN_CONG')" >&2; exit 2 ;;
esac

command -v docker  >/dev/null || { echo "Thieu docker (chay trong WSL)" >&2; exit 1; }
command -v python3 >/dev/null || { echo "Thieu python3" >&2; exit 1; }
command -v openssl >/dev/null || { echo "Thieu openssl" >&2; exit 1; }
docker image inspect "$IMAGE" >/dev/null 2>&1 || docker pull "$IMAGE"

umask 077
mkdir -p "$BI_MAT"
TAM="$(mktemp -d)"
trap 'rm -rf "$TAM"' EXIT
if [[ -n "${DEMO_TAN_CONG:-}" ]]; then   # chọn tường minh -> nhớ cho các lần chạy không cờ (launcher)
    if [[ "$DEMO" == 1 ]]; then
        printf '%s\n' 1 "# Che do demo kich ban B: tai khoan ke-tan-cong DANG BAT. Tat: DEMO_TAN_CONG=0 bash broker/chay-broker.sh" > "$TEP_DEMO"
    else
        rm -f "$TEP_DEMO"
    fi
fi

# ---------- 1. tai-khoan.json (giữ mật khẩu cũ trừ khi --doi-mat-khau) ----------
NHA="${NHA:-}" python3 - "$TEP_TK" "$DOI_MOI" "$DEMO" "${CUA_THEM[@]}" <<'PY'
import datetime, json, os, re, secrets, sys

tep, doi_moi, demo, *cua_them = sys.argv[1:]
doi_moi = doi_moi == "1"
demo = demo == "1"

MAC_DINH = [
    ("cua-chinh",   "thiet-bi",   "Cửa chính (ESP32 thật hoặc Velxio)"),
    ("cua-sau",     "thiet-bi",   "Cửa sau (dùng cho phép thử ACL giữa hai cửa)"),
    ("cua-gia",     "thiet-bi",   "Thiết bị giả chạy trong server (mặc định của tab Thiết bị giả)"),
    ("may-chu",     "may-chu",    "Cổng server: máy ghi SQLite + API ký lệnh. Đọc khoacua/<nha>/#, ghi +/lenh"),
]
# Tài khoản demo kịch bản B: chỉ có khi bật DEMO_TAN_CONG=1. Tắt thì bị bỏ khỏi file (kể cả khi lần trước có),
# passwd được băm lại không có nó => mật khẩu cũ hết dùng được.
TEN_DEMO = "ke-tan-cong"
if demo:
    MAC_DINH.append((TEN_DEMO, "thu-nghiem", "Mô hình B (kẻ tấn công đã vào broker): đọc trangthai, đọc/ghi lenh. CHỈ BẬT KHI DEMO"))
if TEN_DEMO in cua_them:
    sys.exit("ke-tan-cong khong phai cua: bat bang DEMO_TAN_CONG=1")

def mat_khau_moi() -> str:
    # token_urlsafe(24) = 32 ký tự; tránh ký tự đầu là '-' cho khỏi lẫn với tham số dòng lệnh.
    while True:
        mk = secrets.token_urlsafe(24)
        if mk[0].isalnum():
            return mk

cu = {}
if os.path.exists(tep):
    with open(tep, encoding="utf-8") as f:
        cu = json.load(f)
tk_cu = cu.get("tai_khoan", {})

danh_sach = list(MAC_DINH)
ten_da_co = {t for t, _, _ in danh_sach}
for ten, v in tk_cu.items():                       # giữ các cửa đã thêm ở lần trước
    if ten == TEN_DEMO and not demo:               # chế độ demo đã tắt: gỡ
        continue
    if ten not in ten_da_co:
        danh_sach.append((ten, v.get("vai_tro", "thiet-bi"), v.get("mo_ta", "Cửa thêm")))
        ten_da_co.add(ten)
for ten in cua_them:
    if ten not in ten_da_co:
        danh_sach.append((ten, "thiet-bi", "Cửa thêm"))
        ten_da_co.add(ten)

tk, moi, giu = {}, [], []
for ten, vai_tro, mo_ta in danh_sach:
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,22}", ten):
        sys.exit(f"Ten tai khoan khong hop le trong {tep}: {ten!r}")
    cu_tk = tk_cu.get(ten)
    if cu_tk and cu_tk.get("mat_khau") and not doi_moi:
        mk = cu_tk["mat_khau"]; giu.append(ten)
    else:
        mk = mat_khau_moi(); moi.append(ten)
    tk[ten] = {"mat_khau": mk, "vai_tro": vai_tro, "mo_ta": mo_ta}

nha = os.environ.get("NHA") or cu.get("nha") or "nhom3-a7f2"
if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,40}", nha):
    sys.exit(f"Ma nha khong hop le: {nha!r}")

du_lieu = {
    "ghi_chu": "BÍ MẬT - không commit, không gửi qua chat. Sinh bởi khoa-cua/broker/tao-tai-khoan.sh.",
    "nha": nha,
    "broker": {
        "tls_tu_windows_va_wsl": "mqtts://127.0.0.1:8883",
        "tls_trong_mang_docker": "mqtts://10.89.0.10:8883 (hoặc khoacua-broker:8883)",
        "khong_tls": "không có (listener 1883 đã tắt ở bản nộp)",
        "ca": "khoa-cua/bi-mat/ca.crt",
    },
    "cap_nhat": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
    "tai_khoan": tk,
}
with open(tep, "w", encoding="utf-8", newline="\n") as f:
    json.dump(du_lieu, f, ensure_ascii=False, indent=2)
    f.write("\n")
go = sorted(set(tk_cu) - set(tk))
print(f"tai-khoan.json: nha={nha}; tao moi {len(moi)} ({', '.join(moi) or '-'}); giu {len(giu)} ({', '.join(giu) or '-'})"
      + (f"; go {', '.join(go)}" if go else ""))
print(f"ke-tan-cong (demo kich ban B): {'BAT' if demo else 'tat'}")
PY

# ---------- 2. passwd (băm bằng mosquitto_passwd -U, mật khẩu đi qua stdin, không lộ trên dòng lệnh) ----------
# Mỗi lần băm ra muối mới => passwd đổi => chay-broker.sh tạo lại container. Để tránh việc đó khi tài khoản
# không đổi, giữ dấu vân tay SHA-256 của danh sách "tên:mật khẩu" trong passwd.dau và chỉ băm lại khi khác.
liet_ke_tk() {
    python3 -c '
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    for ten, v in sorted(json.load(f)["tai_khoan"].items()):
        print(ten + ":" + v["mat_khau"])
' "$TEP_TK"
}
DAU_MOI="$(liet_ke_tk | sha256sum | cut -d' ' -f1)"
so_tk="$(python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1],encoding="utf-8"))["tai_khoan"]))' "$TEP_TK")"
if [[ -s "$BI_MAT/passwd" && "$(cat "$BI_MAT/passwd.dau" 2>/dev/null)" == "$DAU_MOI" ]]; then
    echo "passwd: tai khoan khong doi, giu nguyen $BI_MAT/passwd"
else
    liet_ke_tk | docker run --rm -i --network none --entrypoint sh "$IMAGE" -c \
        'umask 077; cat > /tmp/passwd && mosquitto_passwd -U /tmp/passwd && cat /tmp/passwd' > "$TAM/passwd"
    so_dong_bam="$(grep -c -E '^[a-z0-9-]+:\$7\$' "$TAM/passwd" || true)"
    if [[ "$so_dong_bam" != "$so_tk" ]]; then
        echo "LOI: passwd co $so_dong_bam dong bam, mong doi $so_tk" >&2; exit 1
    fi
    cp "$TAM/passwd" "$BI_MAT/passwd"
    printf '%s\n' "$DAU_MOI" > "$BI_MAT/passwd.dau"
    echo "passwd: $so_dong_bam tai khoan, bam PBKDF2-SHA512 (\$7\$) -> $BI_MAT/passwd"
fi

# ---------- 3. K_goc HMAC (không ghi đè nếu đã có) ----------
TEP_HMAC="$BI_MAT/khoa-hmac.txt"
if [[ -s "$TEP_HMAC" ]]; then
    if grep -qE '^[0-9a-f]{64}$' "$TEP_HMAC"; then
        echo "khoa-hmac.txt: da co, giu nguyen"
    else
        echo "CANH BAO: $TEP_HMAC khong dung dinh dang 64 ky tu hex - khong ghi de, hay kiem tra tay" >&2
    fi
else
    openssl rand -hex 32 > "$TEP_HMAC"
    echo "khoa-hmac.txt: da tao K_goc 32 byte ngau nhien"
fi

echo
echo "Tai khoan (mat khau trong $TEP_TK):"
python3 -c '
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    d = json.load(f)
for ten, v in d["tai_khoan"].items():
    print("  %-13s %-11s %s" % (ten, v["vai_tro"], v["mo_ta"]))
' "$TEP_TK"
if [[ -z "${TU_CHAY_BROKER:-}" ]]; then
    echo
    echo "Nho chay lai chay-broker.sh de broker nap passwd moi."
fi
