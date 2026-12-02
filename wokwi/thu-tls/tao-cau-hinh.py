"""Sinh cau-hinh.h cho sketch thử TLS từ bí mật của broker riêng.

Đọc:  khoa-cua/bi-mat/ca.crt          (chứng chỉ CA, broker/tao-chung-chi.sh sinh ra)
      khoa-cua/bi-mat/tai-khoan.json  (mật khẩu MQTT, broker/tao-tai-khoan.sh sinh ra)
Ghi:  cau-hinh.h cạnh file này — BÍ MẬT, đã .gitignore (**/cau-hinh.h). File mẫu: cau-hinh.mau.h.

Cách dùng:  python tao-cau-hinh.py                    (tài khoản cua-chinh, broker 10.89.0.10)
            python tao-cau-hinh.py --tai-khoan cua-sau
            python tao-cau-hinh.py --may 192.168.1.50 (ESP32 thật qua LAN: IP phải có trong SAN, xem
                                                       THEM_SAN trong broker/tao-chung-chi.sh)
Không in mật khẩu ra màn hình.
"""
import argparse
import json
import re
import sys
from pathlib import Path

DAY = Path(__file__).resolve().parent
BI_MAT = DAY.parent.parent / "bi-mat"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tai-khoan", default="cua-chinh", help="tài khoản thiết bị (mặc định cua-chinh)")
    ap.add_argument("--may", default="10.89.0.10", help="IP broker mà ESP32 nối tới (mặc định 10.89.0.10)")
    ap.add_argument("--ra", default=str(DAY / "cau-hinh.h"), help="file ghi ra")
    a = ap.parse_args()

    if not re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", a.may):
        raise SystemExit("--may phải là địa chỉ IPv4 (sketch dùng IPAddress, SAN của chứng chỉ ghi IP)")
    file_tk, file_ca = BI_MAT / "tai-khoan.json", BI_MAT / "ca.crt"
    for f in (file_tk, file_ca):
        if not f.is_file():
            raise SystemExit(f"Thiếu {f}. Chạy broker/chay-broker.sh trong WSL trước (nó tự sinh chứng chỉ + tài khoản).")

    tk = json.loads(file_tk.read_text(encoding="utf-8"))
    if a.tai_khoan not in tk["tai_khoan"]:
        raise SystemExit(f"Không có tài khoản '{a.tai_khoan}'. Có: {', '.join(tk['tai_khoan'])}")
    if tk["tai_khoan"][a.tai_khoan]["vai_tro"] != "thiet-bi":
        raise SystemExit(f"'{a.tai_khoan}' không phải tài khoản thiết bị — ACL sẽ chặn sketch này")
    mat_khau = tk["tai_khoan"][a.tai_khoan]["mat_khau"]
    # Mật khẩu do tao-tai-khoan.sh sinh chỉ gồm chữ/số; kiểm lại để chắc không phá chuỗi C
    if not re.fullmatch(r"[A-Za-z0-9._~-]+", mat_khau):
        raise SystemExit("Mật khẩu có ký tự lạ, không chép được an toàn vào chuỗi C")
    ca = file_ca.read_text(encoding="ascii").strip()
    if not ca.startswith("-----BEGIN CERTIFICATE-----") or ')PEM"' in ca:
        raise SystemExit(f"{file_ca} không phải chứng chỉ PEM")

    ip = a.may.split(".")
    noi_dung = f"""// SINH TỰ ĐỘNG bởi tao-cau-hinh.py từ khoa-cua/bi-mat/ — BÍ MẬT: đã .gitignore, không commit, không gửi.
// Sửa thì chạy lại tao-cau-hinh.py, đừng sửa tay. File mẫu (không có bí mật): cau-hinh.mau.h
#pragma once

// Broker riêng (khoa-cua/broker/). Velxio: ESP32 ảo đi ra từ container velxio, tới broker qua mạng docker
// "khoacua". IP này PHẢI nằm trong SAN của chứng chỉ server, vì WiFiClientSecure kiểm tên bằng chính IP.
#define MQTT_IP        IPAddress({ip[0]}, {ip[1]}, {ip[2]}, {ip[3]})
#define MQTT_IP_CHU    "{a.may}"
#define MQTT_CONG_TLS  8883   // MQTT qua TLS 1.2 (mbedTLS của ESP32 chỉ bật TLS 1.2)
#define MQTT_CONG_MK   1883   // dự phòng: MQTT thường + mật khẩu, chỉ mở trong mạng docker

#define MQTT_NHA       "{tk['nha']}"
#define MQTT_TEN       "{a.tai_khoan}"
#define MQTT_MAT_KHAU  "{mat_khau}"

// CA của nhóm (khoa-cua/bi-mat/ca.crt) — chỉ là chứng chỉ công khai, nhưng để cùng file cho gọn
static const char CA_CERT[] = R"PEM(
{ca}
)PEM";
"""
    Path(a.ra).write_text(noi_dung, encoding="utf-8", newline="\n")
    print(f"Đã ghi {a.ra} (tài khoản {a.tai_khoan}, broker {a.may}, nhà {tk['nha']}). Không commit file này.")


if __name__ == "__main__":
    main()
