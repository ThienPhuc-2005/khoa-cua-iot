"""Sinh vector-nhung.h (vector thử nhúng vào firmware cho lệnh Serial `tukiem`) từ ../mqtt/vector-thu.json.

vector-thu.json là nguồn chung của 3 cài đặt giao thức v2: Python (mqtt/tao-vector-thu.py), TS
(dashboard/may-chu/ky-lenh.ts) và firmware này. Script chép NGUYÊN mọi ca vào mảng C, để firmware đọc
đúng chuỗi payload byte-theo-byte bằng bộ đọc JSON của chính nó rồi chạy đúng thứ tự kiểm:
  - 10 lệnh hợp lệ  (so cả chuỗi chuẩn đem ký, không chỉ kết quả)
  - 3 phanhoi       (so chuỗi chuẩn + chữ ký)
  - 29 ca sai       (lenh_sai: object -> JSON gọn như server gửi; kết quả + id phanhoi phải mang)
  - 10 tin thô      (tin_tho: chuỗi payload đúng từng byte — 7.0, khóa trùng, NaN, CRLF...)
Khóa trong file là khóa THỬ công khai (K_goc = byte 00..1f) — firmware chỉ nhận K_cua thử của 2 cửa,
không nhận K_goc thử, và không bao giờ dùng chúng cho cửa thật.

Chạy:  python tao-vector-nhung.py            (ghi vector-nhung.h cạnh file này)
       python tao-vector-nhung.py --kiem     (chỉ báo vector-nhung.h có khớp vector-thu.json không)
Đổi vector-thu.json (python ../mqtt/tao-vector-thu.py) thì chạy lại script này rồi biên dịch lại firmware.
"""
import argparse
import json
import sys
from pathlib import Path

DAY = Path(__file__).resolve().parent
NGUON = DAY.parent / "mqtt" / "vector-thu.json"
DICH = DAY / "vector-nhung.h"


def c_chuoi(s: str | None) -> str:
    """Chuỗi Python -> hằng chuỗi C giữ đúng từng byte UTF-8. Ký tự lạ viết bát phân 3 chữ số
    (\\ooo luôn dừng sau 3 chữ số, khác \\xHH ăn tiếp mọi chữ số hex theo sau)."""
    if s is None:
        return "nullptr"
    ra = []
    for b in s.encode("utf-8"):
        c = chr(b)
        if c == "\\":
            ra.append("\\\\")
        elif c == '"':
            ra.append('\\"')
        elif c == "?":
            ra.append("\\?")          # tránh trigraph ??x
        elif 0x20 <= b < 0x7F:
            ra.append(c)
        else:
            ra.append(f"\\{b:03o}")
    return '"' + "".join(ra) + '"'


def gon(tin) -> str:
    """JSON gọn như server gửi (taoLenh -> JSON.stringify): không dấu cách, giữ thứ tự khóa."""
    return json.dumps(tin, separators=(",", ":"), ensure_ascii=False)


def sinh(du: dict) -> str:
    dong = [
        "// SINH TỰ ĐỘNG bởi tao-vector-nhung.py từ khoa-cua/mqtt/vector-thu.json — ĐỪNG SỬA TAY.",
        "// Vector thử giao thức v2 cho lệnh Serial `tukiem`. Khóa THỬ CÔNG KHAI (K_goc thử = byte 00..1f):",
        "// chỉ có K_cua thử của 2 cửa, không có K_goc, không liên quan khóa thật trong cau-hinh.h.",
        "#pragma once",
        "",
        "struct VtKhoa { const char* cua; uint8_t k[32]; };",
        "struct VtLenh { const char* ten; const char* cua; const char* nonce; const char* tho; const char* chuoiChuan; };",
        "struct VtPhanHoi { const char* ten; const char* cua; const char* id; const char* lydo; const char* nonceMoi;",
        "                   const char* chuoiChuan; const char* ky; };",
        "struct VtSuKien { const char* ten; const char* cua; uint32_t boot; uint32_t stt; bool coT; uint32_t t;",
        "                  const char* suKien; const char* cach; const char* ma; int sai; const char* lyDo;",
        "                  const char* chuoiChuan; const char* ky; };",
        "struct VtTrangThai { const char* ten; const char* cua; uint32_t boot; bool coT; uint32_t t; const char* cuaTt;",
        "                     const char* cheDo; int sai; int soThe; bool vanTay; int soVt; const char* nonce;",
        "                     int mucKhoa; bool haiLop; unsigned long conLai; const char* chuoiChuan; const char* ky; };",
        "// idCuoi = nullptr: chưa có lệnh trước; idTraLoi = nullptr: không trả lời (trung_id)",
        "struct VtCa { const char* ten; const char* cua; const char* nonce; const char* idCuoi; const char* tho;",
        "              const char* ketQua; const char* idTraLoi; };",
        "",
        f"static const char VT_NHA[] = {c_chuoi(du['nha'])};",
        "static const VtKhoa VT_KHOA[] = {",
    ]
    for k in du["khoa_cua"]:
        b = bytes.fromhex(k["k_cua_hex"])
        dong.append(f"  {{{c_chuoi(k['cua'])}, {{{', '.join(f'0x{x:02x}' for x in b)}}}}},")
    dong += ["};", "", "static const VtLenh VT_LENH[] = {"]
    for ca in du["lenh"]:
        dong.append(f"  {{{c_chuoi(ca['ten'])}, {c_chuoi(ca['cua'])}, {c_chuoi(ca['tin']['nonce'])},")
        dong.append(f"   {c_chuoi(gon(ca['tin']))},")
        dong.append(f"   {c_chuoi(ca['chuoi_chuan'])}}},")
    dong += ["};", "", "static const VtPhanHoi VT_PHAN_HOI[] = {"]
    for ca in du["phan_hoi"]:
        t = ca["tin"]
        dong.append(f"  {{{c_chuoi(ca['ten'])}, {c_chuoi(ca['cua'])}, {c_chuoi(t['id'])}, {c_chuoi(t['lydo'])}, "
                    f"{c_chuoi(t['nonce_moi'])},")
        dong.append(f"   {c_chuoi(ca['chuoi_chuan'])},")
        dong.append(f"   {c_chuoi(ca['ky'])}}},")
    dong += ["};", "", "static const VtSuKien VT_SU_KIEN[] = {"]
    for ca in du.get("su_kien", []):
        t = ca["tin"]
        co_t = "true" if t["t"] is not None else "false"
        t_val = t["t"] if t["t"] is not None else 0
        dong.append(
            f"  {{{c_chuoi(ca['ten'])}, {c_chuoi(ca['cua'])}, {t['boot']}u, {t['stt']}u, {co_t}, {t_val}u, "
            f"{c_chuoi(t['su_kien'])}, {c_chuoi(t.get('cach'))}, {c_chuoi(t.get('ma'))}, {t['sai']}, {c_chuoi(t.get('lydo'))},"
        )
        dong.append(f"   {c_chuoi(ca['chuoi_chuan'])},")
        dong.append(f"   {c_chuoi(ca['ky'])}}},")
    dong += ["};", "", "static const VtTrangThai VT_TRANG_THAI[] = {"]
    for ca in du.get("trang_thai", []):
        t = ca["tin"]
        co_t = "true" if t["t"] is not None else "false"
        t_val = t["t"] if t["t"] is not None else 0
        vt = "true" if t["van_tay"] else "false"
        hl = "true" if t.get("hai_lop") else "false"
        dong.append(
            f"  {{{c_chuoi(ca['ten'])}, {c_chuoi(ca['cua'])}, {t['boot']}u, {co_t}, {t_val}u, {c_chuoi(t['cua'])}, "
            f"{c_chuoi(t['che_do'])}, {t['sai']}, {t['so_the']}, {vt}, {t['so_van_tay']}, {c_chuoi(t['nonce'])}, "
            f"{t.get('muc_khoa', 0)}, {hl}, {t.get('con_lai', 0)}ul,"
        )
        dong.append(f"   {c_chuoi(ca['chuoi_chuan'])},")
        dong.append(f"   {c_chuoi(ca['ky'])}}},")
    dong += ["};", "", "// lenh_sai (object -> JSON gọn) rồi tin_tho (chuỗi thô nguyên văn)", "static const VtCa VT_CA[] = {"]
    for nhom, lay_tho in (("lenh_sai", lambda ca: gon(ca["tin"])), ("tin_tho", lambda ca: ca["tho"])):
        for ca in du[nhom]:
            dong.append(f"  {{{c_chuoi(f'[{nhom}] ' + ca['ten'])}, {c_chuoi(ca['cua'])}, {c_chuoi(ca['nonce_hien_tai'])}, "
                        f"{c_chuoi(ca['id_cuoi'])},")
            dong.append(f"   {c_chuoi(lay_tho(ca))},")
            dong.append(f"   {c_chuoi(ca['ket_qua'])}, {c_chuoi(ca['id_tra_loi'])}}},")
    dong += ["};", ""]
    so = (
        len(du["lenh"]),
        len(du["phan_hoi"]),
        len(du.get("su_kien", [])),
        len(du.get("trang_thai", [])),
        len(du["lenh_sai"]) + len(du["tin_tho"]),
    )
    dong.append(f"// {so[0]} lenh + {so[1]} phanhoi + {so[2]} sukien + {so[3]} trangthai + {so[4]} ca sai/tin tho = {sum(so)} ca")
    return "\n".join(dong) + "\n"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--kiem", action="store_true", help="chỉ kiểm vector-nhung.h có khớp vector-thu.json không")
    a = ap.parse_args()
    noi_dung = sinh(json.loads(NGUON.read_text(encoding="utf-8")))
    if a.kiem:
        cu = DICH.read_text(encoding="utf-8") if DICH.exists() else ""
        print("vector-nhung.h KHỚP vector-thu.json" if cu == noi_dung else
              "vector-nhung.h LỆCH vector-thu.json -> chạy lại: python tao-vector-nhung.py")
        sys.exit(0 if cu == noi_dung else 1)
    DICH.write_text(noi_dung, encoding="utf-8", newline="\n")
    print(f"Đã ghi {DICH.name}: {noi_dung.splitlines()[-1][3:]}")


if __name__ == "__main__":
    main()
