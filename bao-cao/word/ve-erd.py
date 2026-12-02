"""Chạy trong bao-cao/word/: python -I ve-erd.py rồi node svg-png.mjs. Sinh bao-cao/hinh/erd-csdl.svg từ lược đồ trong dashboard/may-chu/so-ghi.ts (chép tay, kiểm lại khi đổi lược đồ)."""
import os
from xml.sax.saxutils import escape

W = 860
F = 15
MONO = "Consolas, 'Courier New', monospace"
o = []


def t(x, y, s, size=F, anchor="start", bold=False, fill="#1F2328", mono=False):
    o.append('<text x="%.1f" y="%.1f" font-size="%.1f" text-anchor="%s"%s%s fill="%s">%s</text>' % (
        x, y, size, anchor, ' font-weight="700"' if bold else "", ' font-family="%s"' % MONO if mono else "", fill, escape(s)))


DONG = 21


def bang(x, y, w, ten, mo_ta, cot, mau, chi_muc=None):
    h = 34 + len(cot) * DONG + 10 + (DONG if chi_muc else 0)
    o.append('<rect x="%d" y="%d" width="%d" height="%d" rx="6" fill="#FFFFFF" stroke="%s" stroke-width="1.6"/>' % (x, y, w, h, mau))
    o.append('<path d="M%d,%d h%d v28 h-%d z" fill="%s"/>' % (x + 1, y + 1, w - 2, w - 2, mau))
    o.append('<rect x="%d" y="%d" width="%d" height="28" rx="5" fill="%s"/>' % (x + 1, y + 1, w - 2, mau))
    t(x + 10, y + 20, ten, 16, bold=True, fill="#FFFFFF", mono=True)
    t(x + w - 10, y + 20, mo_ta, 13.5, "end", fill="#FFFFFF")
    yy = y + 34
    vitri = {}
    for c in cot:
        ten_cot, kieu, khoa = c
        mau_chu = "#A65A0E" if khoa else "#1F2328"
        t(x + 10, yy + 15, ("🔑 " if False else "") + ten_cot, F, bold=bool(khoa), fill=mau_chu, mono=True)
        t(x + w - 10, yy + 15, kieu + (("  " + khoa) if khoa else ""), 13.5, "end", fill="#555555")
        vitri[ten_cot] = yy + 10
        yy += DONG
    if chi_muc:
        t(x + 10, yy + 17, chi_muc, 13, fill="#2B5C9E")
    return y + h, vitri


o.append('<rect x="0" y="0" width="%d" height="HH" fill="#FFFFFF"/>' % W)
t(W / 2, 30, "Sơ đồ quan hệ CSDL SQLite của máy ghi (dashboard/du-lieu/nhat-ky.sqlite)", 19, "middle", bold=True)
t(W / 2, 53, "PK: khóa chính · FK: khóa ngoại · nét liền: khóa ngoại khai báo · nét đứt: quan hệ logic qua cột chung", 14, "middle", fill="#555555")

XANH, LA, TIM, DO, CAM, XAM = "#2B5C9E", "#2E7D46", "#6B3FA0", "#C62828", "#A65A0E", "#5B6573"
C1, C2, C3 = 14, 300, 586
WB = 260

y1, v_tin = bang(C1, 72, WB, "tin", "nhatky + canhbao", [
    ("id", "INTEGER", "PK"), ("nha", "TEXT", ""), ("cua", "TEXT", ""), ("kenh", "nhatky|canhbao", ""),
    ("noi_dung", "TEXT (JSON gốc)", ""), ("nhan_luc", "INTEGER ms", ""), ("boot, stt", "INTEGER", ""),
    ("t", "INTEGER giây", ""), ("su_kien, cach", "TEXT", ""), ("ma", "TEXT (UID / ID)", ""), ("mo_phong", "0 | 1", "")],
    XANH, "chỉ mục (nha, nhan_luc), (nha, cua, kenh)")
y1b, v_the = bang(C1, y1 + 58, WB, "the_nguoi", "tên người", [
    ("nha", "TEXT", "PK"), ("loai", "the|van_tay", "PK"), ("ma", "TEXT", "PK"), ("ten", "TEXT", ""),
    ("ghi_chu", "TEXT", ""), ("cap_nhat", "INTEGER ms", "")], LA)

y2, v_ph = bang(C2, 72, WB, "phanhoi", "phản hồi thiết bị", [
    ("id", "INTEGER", "PK"), ("nha, cua", "TEXT", ""), ("id_lenh", "TEXT", ""), ("ok", "INTEGER", ""),
    ("lydo", "TEXT", ""), ("nonce_moi", "TEXT", ""), ("kiem", "hop_le|ky_sai|…", ""), ("noi_dung", "TEXT", ""),
    ("nhan_luc", "INTEGER ms", "")], TIM, "chỉ mục (nha, nhan_luc)")
y2b, v_lenh = bang(C2, y2 + 58, WB, "lenh_gui", "lệnh server đã ký", [
    ("id", "TEXT 16 hex", "PK"), ("nha, cua", "TEXT", ""), ("lenh, tham_so", "TEXT", ""), ("nguoi_gui", "TEXT", ""),
    ("gui_luc", "INTEGER ms", ""), ("ket_qua", "xong|chet|…", ""), ("lydo, nhan", "TEXT", ""), ("xong_luc", "INTEGER ms", ""),
    ("tre", "JSON", "")], TIM, "chỉ mục (nha, gui_luc)")

y3, v_kn = bang(C3, 72, WB, "ket_noi", "online / offline", [
    ("id", "INTEGER", "PK"), ("nha, cua", "TEXT", ""), ("trang_thai", "online|offline", ""), ("luc", "INTEGER ms", ""),
    ("mo_phong", "0 | 1", "")], CAM, "chỉ mục (nha, cua, luc)")
y3b, v_bm = bang(C3, y3 + 26, WB, "bao_mat", "nhật ký bảo mật", [
    ("id", "INTEGER", "PK"), ("nha, cua", "TEXT", ""), ("loai", "TEXT", ""), ("muc", "thong_tin|canh_bao", ""),
    ("nhan", "TEXT", ""), ("chi_tiet", "JSON", ""), ("luc", "INTEGER ms", "")], DO, "chỉ mục (nha, luc)")
y3c, v_ng = bang(C3, y3b + 26, WB, "nha_ghi", "nhà đang ghi", [
    ("nha", "TEXT", "PK"), ("tu_luc", "INTEGER ms", "")], XAM)
y3d, v_tb = bang(C3, y3c + 26, WB, "thiet_bi", "thiết bị đã đăng ký", [
    ("nha", "TEXT", "PK, FK"), ("cua", "TEXT", "PK"), ("ten", "TEXT", ""), ("trang_thai", "hoat_dong|thu_hoi", ""),
    ("dang_ky_luc", "INTEGER ms", ""), ("thu_hoi_luc", "INTEGER ms", ""), ("ly_do", "TEXT", "")], XAM, "lược đồ v2 (vòng sửa 2)")

# quan hệ logic
def net(pts, mau, nhan=None, xn=0, yn=0):
    d = "M" + " L".join("%.1f,%.1f" % p for p in pts)
    o.append('<path d="%s" fill="none" stroke="%s" stroke-width="1.6" stroke-dasharray="6 4"/>' % (d, mau))
    if nhan:
        t(xn, yn, nhan, 13.5, fill=mau)


# tin.ma (+ cach) -> the_nguoi (loai, ma)
net([(C1 + WB, v_tin["ma"]), (C1 + WB + 14, v_tin["ma"]), (C1 + WB + 14, v_the["ma"]), (C1 + WB, v_the["ma"])], LA)
t(C1 + 18, y1 + 22, "tin (cach, ma) → the_nguoi (loai, ma)", 13.5, fill=LA)
t(C1 + 18, y1 + 40, "nhiều — 0..1", 13.5, fill=LA)
# phanhoi.id_lenh -> lenh_gui.id
net([(C2 + WB, v_ph["id_lenh"]), (C2 + WB + 14, v_ph["id_lenh"]), (C2 + WB + 14, v_lenh["id"]), (C2 + WB, v_lenh["id"])], TIM)
t(C2 + 18, y2 + 22, "phanhoi.id_lenh → lenh_gui.id", 13.5, fill=TIM)
t(C2 + 18, y2 + 40, "nhiều — 0..1", 13.5, fill=TIM)

# thiet_bi.nha -> nha_ghi.nha: khóa ngoại khai báo (nét liền)
o.append('<path d="M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f L%.1f,%.1f" fill="none" stroke="%s" stroke-width="1.8"/>' % (
    C3 + WB, v_tb["nha"], C3 + WB + 10, v_tb["nha"], C3 + WB + 10, v_ng["nha"], C3 + WB, v_ng["nha"], XAM))
t(C3 + 10, y3c + 18, "FK: thiet_bi.nha → nha_ghi.nha", 13, fill=XAM)

yghi = max(y1b, y2b, y3d) + 26
ghi = [
    "Mọi bảng (trừ nha_ghi) có cột nha; tin, ket_noi, phanhoi, lenh_gui, bao_mat có thêm (nha, cua) — liên hệ logic với thiet_bi.",
    "Khóa ngoại chỉ khai báo ở thiet_bi.nha → nha_ghi.nha (PRAGMA foreign_keys = ON). Các bảng nhật ký không khai báo: tin",
    "từ broker có thể của cửa lạ / đã thu hồi, phản hồi cho lệnh không do server gửi vẫn phải ghi để báo động, và SQLite",
    "phải dựng lại bảng mới thêm được khóa ngoại. Không có UNIQUE(boot, stt): Velxio xóa flash nên boot lặp lại (mục 6.5).",
]
for i, s in enumerate(ghi):
    t(14, yghi + i * 20, s, 13.5, fill="#555555")
H = int(yghi + len(ghi) * 20 + 6)
svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
       "<title>Sơ đồ quan hệ CSDL SQLite</title>", '<g font-family="Segoe UI, Arial, Helvetica, sans-serif">'] + \
    [s.replace("HH", str(H)) for s in o] + ["</g></svg>"]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hinh", "erd-csdl.svg"), "w", encoding="utf-8", newline="\n").write("\n".join(svg) + "\n")
print("xong", W, H)
