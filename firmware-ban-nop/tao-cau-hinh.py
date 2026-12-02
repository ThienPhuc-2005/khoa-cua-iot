"""Sinh cau-hinh.h cho firmware bản nộp từ bí mật của nhóm (khoa-cua/bi-mat/).

Đọc:  bi-mat/ca.crt          chứng chỉ CA (broker/tao-chung-chi.sh sinh)
      bi-mat/tai-khoan.json  mã nhà + mật khẩu MQTT của cửa (broker/tao-tai-khoan.sh sinh)
      bi-mat/khoa-hmac.txt   K_goc 64 hex — CHỈ để tính K_cua, K_goc KHÔNG được ghi vào firmware
Ghi:  cau-hinh.h cạnh file này — BÍ MẬT, đã .gitignore (**/cau-hinh.h). Mẫu không bí mật: cau-hinh.mau.h.

K_cua = HMAC-SHA256(K_goc, "cua|" + nha + "|" + cua) — đúng công thức của dashboard/may-chu/ky-lenh.ts
(khoaCua) và mqtt/tao-vector-thu.py (khoa_cua). Script dùng lại chính hàm khoa_cua của tao-vector-thu.py và
tự kiểm nó với K_cua thử trong mqtt/vector-thu.json trước khi tính khóa thật. Thiết bị chỉ biết K_cua của
chính nó: lộ flash một cửa không ký được lệnh cho cửa khác hay nhà khác, không suy ngược ra K_goc.

Cách dùng:  python tao-cau-hinh.py                            (cua-chinh, broker 10.89.0.10 = Velxio)
            python tao-cau-hinh.py --may 192.168.1.50         (mạch thật: IP máy chạy broker trên LAN —
                                                               IP này phải có trong SAN chứng chỉ, xem README)
            python tao-cau-hinh.py --master 04:A1:B2:C3       (UID thẻ master của nhóm)
            python tao-cau-hinh.py --tai-khoan cua-sau        (nạp cho cửa thứ hai)
In ra "dấu K_cua" (8 hex đầu SHA-256 của K_cua) để so với dòng firmware in lúc khởi động. Không in mật
khẩu hay khóa.
"""
import argparse
import hashlib
import importlib.util
import json
import re
import sys
from pathlib import Path

DAY = Path(__file__).resolve().parent
GOC = DAY.parent
BI_MAT = GOC / "bi-mat"
MAU_UID = re.compile(r"[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){3}")


def nap_vector_py():
    """mqtt/tao-vector-thu.py có dấu '-' trong tên -> nạp bằng importlib (main() có gác, không chạy)."""
    spec = importlib.util.spec_from_file_location("tao_vector_thu", GOC / "mqtt" / "tao-vector-thu.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def doc_k_goc(f: Path) -> str:
    """Như docKGoc() của ky-lenh.ts: bỏ khoảng trắng / xuống dòng / BOM hai đầu, đòi đúng 64 hex.
    Báo lỗi KHÔNG kèm nội dung file."""
    hex_ = f.read_text(encoding="utf-8-sig").strip()
    if not re.fullmatch(r"[0-9a-fA-F]{64}", hex_):
        raise SystemExit(f"{f} phải chứa đúng 64 ký tự hex (32 byte); đọc được {len(hex_)} ký tự sau khi bỏ khoảng trắng")
    return hex_.lower()


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tai-khoan", default="cua-chinh", help="tài khoản thiết bị = tên cửa (mặc định cua-chinh)")
    ap.add_argument("--may", default="10.89.0.10", help="IPv4 hoặc tên miền broker mà ESP32 nối tới (mặc định 10.89.0.10)")
    ap.add_argument("--master", default="A1:B2:C3:D4", help="UID thẻ master, dạng AA:BB:CC:DD (mặc định A1:B2:C3:D4)")
    ap.add_argument("--ra", default=str(DAY / "cau-hinh.h"), help="file ghi ra")
    a = ap.parse_args()

    la_ipv4 = bool(re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", a.may) and all(int(x) <= 255 for x in a.may.split(".")))
    la_host = bool(re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*", a.may))
    if not la_ipv4 and not la_host:
        raise SystemExit("--may phải là địa chỉ IPv4 hoặc tên miền hợp lệ (trùng SAN của chứng chỉ server)")
    if not MAU_UID.fullmatch(a.master):
        raise SystemExit("--master phải dạng AA:BB:CC:DD (UID 4 byte)")
    file_tk, file_ca, file_k = BI_MAT / "tai-khoan.json", BI_MAT / "ca.crt", BI_MAT / "khoa-hmac.txt"
    for f in (file_tk, file_ca, file_k):
        if not f.is_file():
            raise SystemExit(f"Thiếu {f}. Chạy broker/chay-broker.sh trong WSL trước (nó sinh chứng chỉ, tài khoản, K_goc).")

    tk = json.loads(file_tk.read_text(encoding="utf-8"))
    nha = tk["nha"]
    if a.tai_khoan not in tk["tai_khoan"]:
        raise SystemExit(f"Không có tài khoản '{a.tai_khoan}'. Có: {', '.join(tk['tai_khoan'])}")
    if tk["tai_khoan"][a.tai_khoan]["vai_tro"] != "thiet-bi":
        raise SystemExit(f"'{a.tai_khoan}' không phải tài khoản thiết bị — ACL %u sẽ chặn firmware")
    mat_khau = tk["tai_khoan"][a.tai_khoan]["mat_khau"]
    if not re.fullmatch(r"[A-Za-z0-9._~-]+", mat_khau):
        raise SystemExit("Mật khẩu có ký tự lạ, không chép được an toàn vào chuỗi C")
    ca = file_ca.read_text(encoding="ascii").strip()
    if not ca.startswith("-----BEGIN CERTIFICATE-----") or ')PEM"' in ca:
        raise SystemExit(f"{file_ca} không phải chứng chỉ PEM")

    # Công thức K_cua: dùng hàm của tao-vector-thu.py, tự kiểm với khóa THỬ trong vector-thu.json trước
    vt = nap_vector_py()
    du = json.loads((GOC / "mqtt" / "vector-thu.json").read_text(encoding="utf-8"))
    for k in du["khoa_cua"]:
        if vt.khoa_cua(du["k_goc_hex"], du["nha"], k["cua"]).hex() != k["k_cua_hex"]:
            raise SystemExit(f"Công thức K_cua lệch vector-thu.json ({k['cua']}) — không sinh cấu hình")
    k_cua = vt.khoa_cua(doc_k_goc(file_k), nha, a.tai_khoan)
    dau = hashlib.sha256(k_cua).hexdigest()[:8]

    if la_ipv4:
        ip = a.may.split(".")
        dong_may = f'#define MQTT_IP        IPAddress({ip[0]}, {ip[1]}, {ip[2]}, {ip[3]})\n#define MQTT_IP_CHU    "{a.may}"'
    else:
        dong_may = f'#define MQTT_HOST      "{a.may}"\n#define MQTT_IP_CHU    "{a.may}"'
    uid = [int(x, 16) for x in a.master.split(":")]
    mang_k = ", ".join(f"0x{b:02x}" for b in k_cua)
    noi_dung = f"""// SINH TỰ ĐỘNG bởi tao-cau-hinh.py từ khoa-cua/bi-mat/ — BÍ MẬT: đã .gitignore, không commit, không gửi.
// Sửa thì chạy lại tao-cau-hinh.py, đừng sửa tay. Mẫu không bí mật: cau-hinh.mau.h
#pragma once
#define CAU_HINH_BAN_NOP 2   // firmware kiểm số này: cau-hinh.h cũ (vd của thu-tls) thì báo lỗi biên dịch

// Broker riêng (khoa-cua/broker/). Địa chỉ / tên miền này PHẢI nằm trong SAN chứng chỉ server:
// WiFiClientSecure kiểm tên bằng đúng chuỗi này.
{dong_may}
#define MQTT_CONG_TLS  8883   // MQTT qua TLS 1.2 (mbedTLS của ESP32 bật TLS 1.2)

#define MQTT_NHA       "{nha}"
#define MQTT_TEN       "{a.tai_khoan}"   // tên cửa = tên tài khoản MQTT (ACL %u)
#define MQTT_MAT_KHAU  "{mat_khau}"

// Thẻ master: quẹt vào chế độ quản trị (thêm / xóa thẻ tại cửa). Không thêm / xóa được từ xa (the_master).
#define THE_MASTER_CAU_HINH {{0x{uid[0]:02X}, 0x{uid[1]:02X}, 0x{uid[2]:02X}, 0x{uid[3]:02X}}}

// K_cua = HMAC-SHA256(K_goc, "cua|{nha}|{a.tai_khoan}"), 32 byte. Chỉ khóa của cửa này, KHÔNG có K_goc.
// Dấu (8 hex đầu SHA-256 của K_cua) = {dau}: firmware in dòng này lúc khởi động để so với server.
static const uint8_t K_CUA[32] = {{{mang_k}}};

// CA của nhóm (khoa-cua/bi-mat/ca.crt) — chứng chỉ công khai, để cùng file cho gọn
static const char CA_CERT[] = R"PEM(
{ca}
)PEM";
"""
    Path(a.ra).write_text(noi_dung, encoding="utf-8", newline="\n")
    print(f"Đã ghi {a.ra}: cửa {a.tai_khoan}, nhà {nha}, broker {a.may}:8883, master {a.master.upper()}, "
          f"dấu K_cua {dau}. Không commit file này.")


if __name__ == "__main__":
    main()
