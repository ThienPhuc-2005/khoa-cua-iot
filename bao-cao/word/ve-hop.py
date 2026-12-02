"""Chạy trong bao-cao/word/: python -I ve-hop.py rồi node svg-png.mjs. Sinh bao-cao/hinh/ban-ve-hop.svg: bản vẽ bố trí dự kiến hai khối (mm). Kích thước module theo trang bán phổ biến."""
import os
from xml.sax.saxutils import escape

W = 770
K = 2.4  # đơn vị vẽ / mm
o = []
XANH, LA, CAM, DO, XAM = "#2B5C9E", "#2E7D46", "#A65A0E", "#C62828", "#5B6573"


def t(x, y, s, size=15, anchor="middle", bold=False, fill="#1F2328"):
    o.append('<text x="%.1f" y="%.1f" font-size="%.1f" text-anchor="%s"%s fill="%s">%s</text>' % (
        x, y, size, anchor, ' font-weight="700"' if bold else "", fill, escape(s)))


def r(x, y, w, h, mau, nen="#FFFFFF", net=False, rx=3, sw=1.5):
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%d" fill="%s" stroke="%s" stroke-width="%.1f"%s/>' % (
        x, y, w, h, rx, nen, mau, sw, ' stroke-dasharray="6 4"' if net else ""))


def mm(x0, y0, x, y, w, h):
    return x0 + x * K, y0 + y * K, w * K, h * K


def kich_thuoc_ngang(x1, x2, y, nhan):
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2" marker-start="url(#dau)" marker-end="url(#dau)"/>' % (x1, y, x2, y, XAM))
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x1, y - 6, x1, y + 10, XAM))
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x2, y - 6, x2, y + 10, XAM))
    t((x1 + x2) / 2, y - 5, nhan, 15, bold=True, fill=XAM)


def kich_thuoc_doc(x, y1, y2, nhan):
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2" marker-start="url(#dau)" marker-end="url(#dau)"/>' % (x, y1, x, y2, XAM))
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x - 6, y1, x + 10, y1, XAM))
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x - 6, y2, x + 10, y2, XAM))
    ym = (y1 + y2) / 2
    o.append('<text x="%.1f" y="%.1f" font-size="15" font-weight="700" text-anchor="middle" fill="%s" transform="rotate(-90 %.1f %.1f)">%s</text>' % (
        x - 6, ym, XAM, x - 6, ym, escape(nhan)))


o.append('<rect x="0" y="0" width="%d" height="HH" fill="#FFFFFF"/>' % W)
t(W / 2, 30, "Bản vẽ bố trí dự kiến hai khối của thiết bị (đơn vị mm)", 19, bold=True)
t(W / 2, 52, "Kích thước module lấy theo trang bán phổ biến, chưa đo trên linh kiện thật — đo lại khi hàng về", 14.5, fill="#555555")

# ---------------------------------------------------------------- khối ngoài 80 × 165 × 30
X0, Y0 = 62, 152
t(X0 + 40 * K, 84, "KHỐI NGOÀI — mặt ngoài cửa", 16, bold=True, fill=XANH)
t(X0 + 40 * K, 103, "nhìn chính diện · sâu 30", 14, fill=XANH)
r(X0, Y0, 80 * K, 165 * K, XANH, "#EEF4FC", rx=8, sw=2)
kich_thuoc_ngang(X0, X0 + 80 * K, Y0 - 14, "80")
kich_thuoc_doc(X0 - 22, Y0, Y0 + 165 * K, "165")
x, y, w, h = mm(X0, Y0, 23, 8, 34, 56)
r(x, y, w, h, XANH)
r(x + 2.5 * K, y + 6 * K, 29 * K, 36 * K, XANH, "#DCE7F5", rx=1, sw=1)
t(x + w / 2, y + 22 * K, "TFT 1,8\"", 15, bold=True)
t(x + w / 2, y + 30 * K, "ST7735", 14)
t(x + w / 2, y + 52 * K, "34 × 56", 14)
x, y, w, h = mm(X0, Y0, 10, 70, 60, 40)
r(x, y, w, h, XANH, "#FFFFFF", net=True)
t(x + w / 2, y + 13 * K, "RC522 60 × 40", 15, bold=True)
t(x + w / 2, y + 22 * K, "sau tấm nhựa mỏng", 14)
t(x + w / 2, y + 30 * K, "vùng quẹt thẻ 1–3 cm", 14)
x, y, w, h = mm(X0, Y0, 13, 116, 54, 20)
r(x, y, w, h, XANH)
r(x + 33 * K, y + 2.75 * K, 19 * K, 14.5 * K, XANH, "#DCE7F5", rx=1, sw=1)
t(x + 16 * K, y + 9 * K, "AS608", 15, bold=True)
t(x + 16 * K, y + 16.5 * K, "54 × 20", 14)
x, y, w, h = mm(X0, Y0, 23.5, 142, 33, 13)
r(x, y, w, h, XANH)
t(x + w / 2, y + 9 * K, "còi 33 × 13", 13.5)

# ---------------------------------------------------------------- khối trong 140 × 100 × 50
X1, Y1 = 334, 152
t(X1 + 70 * K, 84, "KHỐI TRONG — mặt trong cửa", 16, bold=True, fill=LA)
t(X1 + 70 * K, 103, "nhìn từ trên, đã mở nắp · hộp nhựa ABS · sâu 50", 14, fill=LA)
r(X1, Y1, 140 * K, 100 * K, LA, "#EEF7F0", rx=8, sw=2)
kich_thuoc_ngang(X1, X1 + 140 * K, Y1 - 14, "140")
kich_thuoc_doc(X1 - 20, Y1, Y1 + 100 * K, "100")
x, y, w, h = mm(X1, Y1, 5, 5, 80, 60)
r(x, y, w, h, CAM, "#FFF8EE")
t(x + w / 2, y + 66 * K, "↑ mạch đục lỗ 80 × 60", 13.5, fill=CAM)
x, y, w, h = mm(X1, Y1, 12, 12, 51, 28)
r(x, y, w, h, XANH)
t(x + w / 2, y + 12 * K, "ESP32 DevKit V1", 15, bold=True)
t(x + w / 2, y + 21 * K, "51 × 28", 14)
cx, cy = X1 + 74 * K, Y1 + 20 * K
o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#FFFFFF" stroke="%s" stroke-width="1.4"/>' % (cx, cy, 5 * K, CAM))
t(cx, cy + 5, "tụ", 13)
for i in range(3):
    x, y, w, h = mm(X1, Y1, 12 + i * 21, 44, 16, 7)
    r(x, y, w, h, XAM, "#E9ECEF", rx=1, sw=1.2)
t(X1 + 45 * K, Y1 + 58.5 * K, "cầu đấu vít: 12 V · chốt · nút Exit", 13, fill=XAM)
x, y, w, h = mm(X1, Y1, 91, 6, 43, 21)
r(x, y, w, h, DO, "#FDECEC")
t(x + w / 2, y + 9 * K, "LM2596", 15, bold=True)
t(x + w / 2, y + 16.5 * K, "43 × 21", 14)
x, y, w, h = mm(X1, Y1, 103, 32, 26, 50)
r(x, y, w, h, DO, "#FDECEC")
t(x + w / 2, y + 17 * K, "relay", 15, bold=True)
t(x + w / 2, y + 25 * K, "1 kênh", 14)
t(x + w / 2, y + 33 * K, "26 × 50", 14)
# lỗ, jack
x, y, w, h = mm(X1, Y1, 136, 9, 7, 11)
r(x, y, w, h, "#1F2328", "#1F2328", rx=1, sw=1)
t(X1 + 140 * K + 24, Y1 + 9 * K, "jack DC", 13.5, "start")
t(X1 + 140 * K + 24, Y1 + 9 * K + 17, "12 V", 13.5, "start")
x, y, w, h = mm(X1, Y1, -3, 76, 6, 10)
r(x, y, w, h, "#1F2328", "#1F2328", rx=1, sw=1)
x, y, w, h = mm(X1, Y1, 112, 97, 10, 6)
r(x, y, w, h, "#1F2328", "#1F2328", rx=1, sw=1)
t(X1 + 117 * K, Y1 + 100 * K + 28, "dây 12 V tới chốt G51", 13.5)
t(X1 + 40 * K, Y1 + 86 * K, "khoảng đi dây", 13.5, fill="#555555")

# cáp nối hai khối
xa, ya = X0 + 80 * K, Y0 + 92 * K
xb, yb = X1 - 3 * K, Y1 + 81 * K
o.append('<path d="M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="3" stroke-dasharray="2 3"/>' % (
    xa, ya, xa + 40, ya, xb - 40, yb, xb, yb, CAM))
t(X1, Y1 + 100 * K + 28, "cáp 2 × 8 lõi (14 đường)", 14, "start", fill=CAM, bold=True)
t(X1, Y1 + 100 * K + 47, "qua lỗ Ø10 xuyên cửa, có gen", 13.5, "start", fill=CAM)
t(X1, Y1 + 100 * K + 66, "cổng USB của ESP32 nằm trong hộp", 13.5, "start", fill="#555555")

# ghi chú dưới
yg = Y0 + 165 * K + 34
ghi = [
    ("Khối ngoài không chứa ESP32, relay hay bí mật: cạy ra chỉ thấy dây SPI / UART, không làm chốt hút được.", XANH),
    ("Nút Exit và lẫy mở cơ khí đặt cạnh tay nắm ở mặt trong; chốt G51 gắn ở mép cửa, dây 12 V đi riêng.", LA),
    ("Chưa phải bản vẽ gia công: kích thước chưa đo trên module thật; PCB khối trong mới là layout sơ bộ.", DO),
]
for i, (s, m) in enumerate(ghi):
    t(14, yg + i * 22, s, 14, "start", fill=m)

# ---------------------------------------------------------------- hình chiếu trục đo (isometric) của hai khối
import math
C30, S30 = math.cos(math.radians(30)), math.sin(math.radians(30))
y3 = yg + len(ghi) * 22 + 26
o.append('<line x1="14" y1="%.1f" x2="%d" y2="%.1f" stroke="#D0D7DE" stroke-width="1"/>' % (y3 - 14, W - 14, y3 - 14))
t(W / 2, y3 + 8, "Hình chiếu trục đo (3D) của hai khối — cùng kích thước dự kiến ở trên", 16, bold=True)
S3 = 1.35   # đơn vị vẽ / mm


def iso(ox, oy, x, y, z):
    """x: rộng (sang phải), y: sâu (nhô ra khỏi mặt cửa, về phía người nhìn), z: cao."""
    return ox + (x - y) * C30 * S3, oy + (x + y) * S30 * S3 - z * S3


def mat(ox, oy, diem, nen, vien, sw=1.6, net=False):
    o.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="%.1f"%s/>' % (
        " ".join("%.1f,%.1f" % iso(ox, oy, *p) for p in diem), nen, vien, sw, ' stroke-dasharray="5 4"' if net else ""))


def hop3d(ox, oy, w, d, h, vien, nen_truoc, nen_tren, nen_ben):
    # mặt trước (y = d), mặt trên (z = h), mặt phải (x = w)
    mat(ox, oy, [(0, d, 0), (w, d, 0), (w, d, h), (0, d, h)], nen_truoc, vien, 2)
    mat(ox, oy, [(0, 0, h), (w, 0, h), (w, d, h), (0, d, h)], nen_tren, vien, 2)
    mat(ox, oy, [(w, 0, 0), (w, d, 0), (w, d, h), (w, 0, h)], nen_ben, vien, 2)


def o_truoc(ox, oy, d, x1, z1, x2, z2, nen, vien, net=False):
    mat(ox, oy, [(x1, d, z1), (x2, d, z1), (x2, d, z2), (x1, d, z2)], nen, vien, 1.3, net)


def chu3d(ox, oy, x, y, z, s, size=14, anchor="middle", bold=False, fill="#1F2328"):
    X, Y = iso(ox, oy, x, y, z)
    t(X, Y, s, size, anchor, bold, fill)


# khối ngoài: rộng 80, sâu 30, cao 165
OX1 = 150
OY1 = y3 + 76 + 165 * S3
hop3d(OX1, OY1, 80, 30, 165, XANH, "#EEF4FC", "#DCE7F5", "#C9D9EE")
o_truoc(OX1, OY1, 30, 25.5, 115, 54.5, 151, "#1F2A44", XANH)                 # cửa sổ TFT
chu3d(OX1, OY1, 40, 30, 128, "TFT", 12, fill="#FFFFFF", bold=True)
o_truoc(OX1, OY1, 30, 10, 55, 70, 95, "none", XANH, net=True)               # vùng quẹt thẻ (RC522 phía sau)
chu3d(OX1, OY1, 40, 30, 72, "quẹt thẻ", 12, fill=XANH, bold=True)
o_truoc(OX1, OY1, 30, 46, 31.75, 65, 46.25, "#9FB3C8", XANH)                # mặt kính AS608
chu3d(OX1, OY1, 26, 30, 36, "vân tay", 11.5, fill=XANH)
for i in range(5):                                                          # lỗ còi
    X, Y = iso(OX1, OY1, 30 + i * 5, 30, 16)
    o.append('<circle cx="%.1f" cy="%.1f" r="1.8" fill="%s"/>' % (X, Y, XANH))
xt1 = OX1 + (80 - 30) / 2 * C30 * S3
yt1 = iso(OX1, OY1, 0, 0, 165)[1]
t(xt1, yt1 - 34, "KHỐI NGOÀI", 15, bold=True, fill=XANH)
t(xt1, yt1 - 17, "mặt ngoài cửa · 80 × 165 × 30", 13, fill=XANH)

# khối trong: rộng 140, sâu (nhô ra) 50, cao 100
CHI_SO_CAP = len(o)   # cáp vẽ trước khối trong để nằm phía sau hộp
OX2 = 440
OY2 = y3 + 76 + 100 * S3 + 70
hop3d(OX2, OY2, 140, 50, 100, LA, "#EEF7F0", "#DDEFE2", "#CBE5D3")
for (x, z) in ((6, 6), (134, 6), (6, 94), (134, 94)):                      # ốc nắp
    X, Y = iso(OX2, OY2, x, 50, z)
    o.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="#FFFFFF" stroke="%s" stroke-width="1.2"/>' % (X, Y, LA))
chu3d(OX2, OY2, 64, 50, 54, "nắp hộp ABS", 13, fill=LA, bold=True)
chu3d(OX2, OY2, 64, 50, 40, "ESP32, LM2596, relay", 11.5, fill=LA)
for i in range(6):                                                          # khe thoáng LM2596 trên mặt trên
    mat(OX2, OY2, [(92 + i * 7, 12, 100), (95 + i * 7, 12, 100), (95 + i * 7, 38, 100), (92 + i * 7, 38, 100)],
        "#9DBFA6", LA, 0.8)
X, Y = iso(OX2, OY2, 140, 25, 85)                                           # jack DC bên phải
o.append('<ellipse cx="%.1f" cy="%.1f" rx="4.5" ry="6" fill="#1F2328"/>' % (X, Y))
t(X + 12, Y + 4, "jack DC 12 V", 12.5, "start", fill="#1F2328")
X, Y = iso(OX2, OY2, 140, 25, 14)                                           # lỗ dây chốt
o.append('<ellipse cx="%.1f" cy="%.1f" rx="3.5" ry="4.5" fill="#1F2328"/>' % (X, Y))
t(X + 12, Y + 4, "dây tới chốt G51", 12.5, "start", fill="#1F2328")
xt2 = OX2 + (140 - 50) / 2 * C30 * S3
yt2 = iso(OX2, OY2, 0, 0, 100)[1]
t(xt2, yt2 - 34, "KHỐI TRONG", 15, bold=True, fill=LA)
t(xt2, yt2 - 17, "mặt trong cửa · 140 × 100 × 50", 13, fill=LA)
# cáp giữa hai khối (qua lỗ xuyên cửa, phía sau hai khối)
xa, ya = iso(OX1, OY1, 80, 15, 70)
xb, yb = iso(OX2, OY2, 0, 4, 40)
o.insert(CHI_SO_CAP, '<path d="M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="3" stroke-dasharray="2 3"/>' % (
    xa, ya, xa + 60, ya + 20, xb - 60, yb - 20, xb + 40, yb - 10, CAM))
t((xa + xb) / 2 - 24, min(ya, yb) - 44, "cáp 2 × 8 lõi", 13, bold=True, fill=CAM)
t((xa + xb) / 2 - 24, min(ya, yb) - 28, "qua lỗ Ø10 xuyên cửa", 13, bold=True, fill=CAM)
yg3 = max(iso(OX1, OY1, 80, 30, 0)[1], iso(OX2, OY2, 140, 50, 0)[1]) + 30
t(14, yg3, "Khối ngoài bắt ốc chống tháo, không có relay hay bí mật; khối trong giữ cổng USB của ESP32 bên trong hộp.", 13, "start", fill="#555555")
yg3 += 22
t(14, yg3, "Hình chiếu trục đo vẽ bằng script từ đúng các kích thước dự kiến ở trên; chưa phải mô hình CAD, chưa in / gia công.", 13, "start", fill=DO)
H = int(yg3 + 12)
defs = ('<defs><marker id="dau" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        '<path d="M0,1 L10,5 L0,9 z" fill="%s"/></marker></defs>' % XAM)
svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
       "<title>Bản vẽ bố trí dự kiến hai khối của thiết bị</title>", defs,
       '<g font-family="Segoe UI, Arial, Helvetica, sans-serif">'] + [s.replace("HH", str(H)) for s in o] + ["</g></svg>"]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hinh", "ban-ve-hop.svg"), "w", encoding="utf-8", newline="\n").write("\n".join(svg) + "\n")
print("xong", W, H)
