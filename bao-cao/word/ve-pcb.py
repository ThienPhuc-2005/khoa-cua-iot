"""Chạy trong bao-cao/word/: python -I ve-pcb.py rồi node svg-png.mjs pcb-khoi-trong.svg.
Sinh bao-cao/hinh/pcb-khoi-trong.svg: bản vẽ layout sơ bộ PCB 2 lớp 80 × 60 mm cho khối trong (bo mang ESP32 DevKit V1
cắm trên header cái, cùng đầu nối tới module LM2596, module relay, chốt, nút Exit và hai cáp sang khối ngoài).
Toạ độ tính bằng mm, gốc ở góc trên trái của bo. Chân và lưới khớp sơ đồ nguyên lý (ve-nguyen-ly.py). Bản vẽ bằng script:
chưa nhập KiCad, chưa chạy DRC, chưa gia công; khoảng cách hai hàng chân ESP32 (25,4 mm) phải đo lại trên bo thật."""
import os
from xml.sax.saxutils import escape

K = 6.0                      # đơn vị vẽ / mm
BO_W, BO_H = 80.0, 60.0
W, H = 1080, 660
PX = (40, 580)               # gốc hai khung: lớp trên, lớp dưới
PY = 96
o = []
MUC, XAM = "#1F2328", "#5B6573"
DONG_TREN = "#C8372D"
DONG_DUOI = "#2F6EBA"
PHU_DUOI = "#D3E2F4"
PAD = "#C9A227"
NEN_BO = "#F4F7F1"
SILK = "#2B2B2B"


def t(x, y, s, size=12, anchor="start", bold=False, fill=MUC, xoay=0):
    tr = ' transform="rotate(%d %.1f %.1f)"' % (xoay, x, y) if xoay else ""
    o.append('<text x="%.1f" y="%.1f" font-size="%.1f" text-anchor="%s"%s fill="%s"%s>%s</text>' % (
        x, y, size, anchor, ' font-weight="700"' if bold else "", fill, tr, escape(s)))


def P(k, x, y):
    return PX[k] + x * K, PY + y * K


# ------------------------------------------------------------------------------------------- dữ liệu bo
XK = [10 + 2.54 * k for k in range(15)]
Y_TREN, Y_DUOI = 16.0, 41.4
HANG_TREN = ["VIN", "GND", "D13", "D12", "D14", "D27", "D26", "D25", "D33", "D32", "D35", "D34", "VN", "VP", "EN"]
HANG_DUOI = ["3V3", "GND", "D15", "D2", "D4", "D16", "D17", "D5", "D18", "D19", "D21", "RX0", "TX0", "D22", "D23"]
LO = [(3.5, 3.5), (76.5, 3.5), (3.5, 56.5), (76.5, 56.5)]

# pad: (x, y, bán kính mm, vuông?, lưới)
pads = []
for k in range(15):
    pads.append((XK[k], Y_TREN, 0.85, k == 0, "GND" if HANG_TREN[k] == "GND" else HANG_TREN[k]))
    pads.append((XK[k], Y_DUOI, 0.85, False, "GND" if HANG_DUOI[k] == "GND" else HANG_DUOI[k]))
J2 = ["D25", "D27", "3V3", "D5", "D18", "D19", "D23", "GND"]           # BUZ, RC_RST, 3V3, RC_SS, SCK, MISO, MOSI, GND
J3 = ["D21", "D17", "D16", "D4", "D2", "D15", "3V3", "GND"]           # TFT_LED, FP_RX, FP_TX, TFT_RST, TFT_DC, TFT_CS
for i, n in enumerate(J2):
    pads.append((74.0, 10 + 2.54 * i, 0.85, i == 0, n))
for i, n in enumerate(J3):
    pads.append((74.0, 33 + 2.54 * i, 0.85, i == 0, n))
pads += [(10.0, 7.0, 0.85, True, "5V"), (12.54, 7.0, 0.85, False, "GND"), (15.08, 7.0, 0.85, False, "D26")]   # J5
pads += [(32.86, 6.5, 1.3, True, "D32"), (37.94, 6.5, 1.3, False, "GND")]                                   # J7
pads += [(8.0, 56.0, 1.3, True, "GND"), (13.08, 56.0, 1.3, False, "12V")]                                  # J1
pads += [(18.0, 56.0, 0.85, True, "12V"), (20.54, 56.0, 0.85, False, "GND"), (23.08, 56.0, 0.85, False, "GND"),
         (25.62, 56.0, 0.85, False, "5V")]                                                                  # J4
pads += [(29.5, 56.0, 0.9, True, "5V"), (33.0, 56.0, 0.9, False, "GND")]                                   # C1
pads += [(40.0, 56.0, 1.3, True, "12V"), (45.08, 56.0, 1.3, False, "LOCK+")]                               # J8
pads += [(60.0, 56.0, 1.3, True, "LOCK+"), (65.08, 56.0, 1.3, False, "GND")]                               # J6
pads += [(49.84, 51.6, 1.5, True, "LOCK+"), (65.08, 51.6, 1.5, False, "GND")]   # D1 1N5406: chân cách 15,24 mm, lỗ 1,5 mm

# vết lớp trên: (điểm, bề rộng mm)
tren = []
# nhóm J2 qua khoảng giữa hai hàng chân
NHOM_J2 = [  # (x nguồn, y nguồn, mức, x rẽ, y chân J2)
    (XK[7], Y_TREN, 20.0, 50.0, 10.0),      # D25 -> BUZ
    (XK[5], Y_TREN, 22.0, 51.6, 12.54),     # D27 -> RC_RST
    (XK[0], Y_DUOI, 24.5, 53.2, 15.08),     # 3V3
    (XK[7], Y_DUOI, 26.5, 54.8, 17.62),     # D5 -> RC_SS
    (XK[8], Y_DUOI, 28.5, 56.4, 20.16),     # D18 -> SCK
    (XK[9], Y_DUOI, 30.5, 58.0, 22.70),     # D19 -> MISO
    (XK[14], Y_DUOI, 32.5, 59.6, 25.24),    # D23 -> MOSI
]
for x0, y0, muc, xr, yj in NHOM_J2:
    tren.append(([(x0, y0), (x0, muc), (xr, muc), (xr, yj), (74.0, yj)], 0.5 if x0 == XK[0] else 0.3))
# nhóm J3 qua kênh dưới ESP32
NHOM_J3 = [
    (XK[10], 44.0, 62.0, 33.0),     # D21 -> TFT_LED
    (XK[6], 45.0, 63.6, 35.54),     # D17 -> FP_RX
    (XK[5], 46.0, 65.2, 38.08),     # D16 -> FP_TX
    (XK[4], 47.0, 66.8, 40.62),     # D4 -> TFT_RST
    (XK[3], 48.0, 68.4, 43.16),     # D2 -> TFT_DC
    (XK[2], 49.0, 70.0, 45.70),     # D15 -> TFT_CS
    (XK[0], 50.0, 71.6, 48.24),     # 3V3
]
for x0, muc, xr, yj in NHOM_J3:
    tren.append(([(x0, Y_DUOI), (x0, muc), (xr, muc), (xr, yj), (74.0, yj)], 0.5 if x0 == XK[0] else 0.3))
tren.append(([(XK[6], Y_TREN), (XK[6], 10.5), (15.08, 10.5), (15.08, 7.0)], 0.3))      # D26 -> J5 IN
tren.append(([(XK[9], Y_TREN), (XK[9], 6.5)], 0.3))                                     # D32 -> J7
tren.append(([(XK[0], Y_TREN), (10.0, 7.0)], 0.8))                                      # 5V: VIN -> J5 VCC
tren.append(([(13.08, 56.0), (13.08, 53.5), (40.0, 53.5), (40.0, 56.0)], 1.6))          # 12V: J1 -> J8 COM
tren.append(([(18.0, 53.5), (18.0, 56.0)], 1.6))                                        # 12V -> J4 IN+
tren.append(([(25.62, 56.0), (29.5, 56.0)], 1.0))                                       # 5V: J4 OUT+ -> C1+
tren.append(([(45.08, 56.0), (60.0, 56.0)], 1.6))                                       # J8 NO -> J6 LOCK+
tren.append(([(49.84, 51.6), (49.84, 56.0)], 1.2))                                      # D1 catốt -> LOCK+
tren.append(([(65.08, 51.6), (65.08, 56.0)], 1.2))                                      # D1 anốt -> LOCK-
# vết lớp dưới
duoi = [([(25.62, 56.0), (25.62, 53.0), (5.5, 53.0), (5.5, 18.5), (8.0, 16.0), (10.0, 16.0)], 1.2)]   # 5V trục


def duong(k, diem, w, mau, them=0.0):
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%.2f" stroke-linecap="round" stroke-linejoin="round"/>' % (
        " ".join("%.1f,%.1f" % P(k, x, y) for x, y in diem), mau, (w + them) * K))


def ve_pad(k, x, y, r, vuong, mau=PAD):
    cx, cy = P(k, x, y)
    if vuong:
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="#7A5C00" stroke-width="0.8"/>' % (
            cx - r * K, cy - r * K, 2 * r * K, 2 * r * K, mau))
    else:
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="#7A5C00" stroke-width="0.8"/>' % (cx, cy, r * K, mau))
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#FFFFFF"/>' % (cx, cy, r * K * 0.45))


def khung_bo(k, nen):
    x, y = P(k, 0, 0)
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s" stroke="%s" stroke-width="2"/>' % (
        x, y, BO_W * K, BO_H * K, 1.5 * K, nen, MUC))


def lo_vit(k):
    for (x, y) in LO:
        cx, cy = P(k, x, y)
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#FFFFFF" stroke="%s" stroke-width="1.2"/>' % (cx, cy, 3.0 * K, XAM))
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#FFFFFF" stroke="%s" stroke-width="1.6"/>' % (cx, cy, 1.6 * K, MUC))


def silk_hop(k, x, y, w, h, net=False):
    X, Y = P(k, x, y)
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="1.1"%s/>' % (
        X, Y, w * K, h * K, SILK, ' stroke-dasharray="5 4"' if net else ""))


def silk_chu(k, x, y, s, size=11, anchor="middle", bold=True, xoay=0):
    X, Y = P(k, x, y)
    t(X, Y, s, size, anchor, bold, SILK, xoay)


# ------------------------------------------------------------------------------------------- tiêu đề
o.append('<rect x="0" y="0" width="%d" height="%d" fill="#FFFFFF"/>' % (W, H))
t(W / 2, 28, "Layout sơ bộ PCB 2 lớp cho khối trong (80 × 60 mm, nhìn từ mặt trên)", 18, "middle", True)
t(W / 2, 49, "Vẽ bằng script theo sơ đồ nguyên lý — chưa nhập KiCad, chưa chạy DRC, chưa gia công; chân ESP32 và kích "
  "thước đầu nối phải đo lại trên linh kiện thật", 12.5, "middle", fill=XAM)
t(PX[0] + BO_W * K / 2, 84, "Lớp trên (F.Cu) + chữ in linh kiện", 14.5, "middle", True, DONG_TREN)
t(PX[1] + BO_W * K / 2, 84, "Lớp dưới (B.Cu): phủ GND, trục 5 V", 14.5, "middle", True, DONG_DUOI)

# ------------------------------------------------------------------------------------------- khung lớp trên
khung_bo(0, NEN_BO)
silk_hop(0, 2.3, 14.7, 51.0, 28.0, net=True)                     # thân ESP32 (cắm trên header)
silk_hop(0, 0.6, 25.2, 6.5, 6.6)                                  # cổng USB ở mép trái
silk_chu(0, 3.9, 29.6, "USB", 9.5)
silk_chu(0, 18.6, 35.2, "U1", 12.5)
silk_chu(0, 18.6, 37.5, "ESP32 DevKit V1", 9.5)
silk_chu(0, 18.6, 39.6, "header cái 2 × 1×15", 9, bold=False)
silk_hop(0, 72.4, 8.4, 3.2, 21.0)
silk_chu(0, 77.2, 18.9, "J2", 11, "middle", True, -90)
silk_hop(0, 72.4, 31.4, 3.2, 21.0)
silk_chu(0, 77.2, 41.9, "J3", 11, "middle", True, -90)
silk_hop(0, 8.4, 5.4, 8.3, 3.2)
silk_chu(0, 12.54, 4.4, "J5 relay", 10)
silk_hop(0, 30.0, 3.9, 10.8, 5.2)
silk_chu(0, 35.4, 2.9, "J7 nút Exit", 10)
silk_hop(0, 5.2, 53.4, 10.7, 5.2)
silk_chu(0, 10.5, 62.8, "J1 12 V", 10)
silk_hop(0, 16.4, 54.4, 10.8, 3.2)
silk_chu(0, 21.8, 62.8, "J4 LM2596", 10)
o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="1.1"/>' % (*P(0, 31.25, 56.0), 4.0 * K, SILK))
silk_chu(0, 31.25, 62.8, "C1", 10)
silk_hop(0, 37.2, 53.4, 10.7, 5.2)
silk_chu(0, 42.5, 62.8, "J8 COM·NO", 10)
silk_hop(0, 57.2, 54.4, 10.7, 4.2)                                # thấp xuống chừa chỗ thân D1
silk_chu(0, 62.5, 62.8, "J6 chốt", 10)
silk_hop(0, 52.71, 48.95, 9.5, 5.3)                               # thân DO-201AD 9,5 × 5,3 mm
X, Y = P(0, 52.71, 48.95)
o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>' % (X, Y, 1.0 * K, 5.3 * K, SILK))
silk_chu(0, 47.8, 52.3, "D1", 10, "end")
for d, w in tren:
    duong(0, d, w, DONG_TREN)
for (x, y, r, vuong, n) in pads:
    ve_pad(0, x, y, r, vuong)
lo_vit(0)
# nhãn chân J2, J3 bên ngoài bo
TEN_J2 = ["BUZ", "RC_RST", "3V3", "RC_SS", "SCK", "MISO", "MOSI", "GND"]
TEN_J3 = ["TFT_LED", "FP_RX", "FP_TX", "TFT_RST", "TFT_DC", "TFT_CS", "3V3", "GND"]
# kích thước
x0, y0 = P(0, 0, 0)
x1, y1 = P(0, BO_W, BO_H)
o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>' % (x0, y1 + 30, x1, y1 + 30, XAM))
t((x0 + x1) / 2, y1 + 45, "80 mm", 12.5, "middle", True, XAM)
o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>' % (x0 - 16, y0, x0 - 16, y1, XAM))
t(x0 - 21, (y0 + y1) / 2, "60 mm", 12.5, "middle", True, XAM, -90)

# ------------------------------------------------------------------------------------------- khung lớp dưới
khung_bo(1, NEN_BO)
bx, by = P(1, 0.6, 0.6)
o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s"/>' % (
    bx, by, (BO_W - 1.2) * K, (BO_H - 1.2) * K, 1.2 * K, PHU_DUOI))
for (x, y) in LO:                                                 # không phủ quanh lỗ vít
    cx, cy = P(1, x, y)
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (cx, cy, 3.4 * K, NEN_BO))
for d, w in duoi:                                                 # khoảng hở quanh trục 5 V
    duong(1, d, w, NEN_BO, 1.0)
for (x, y, r, vuong, n) in pads:
    cx, cy = P(1, x, y)
    if n == "GND":                                                # nối GND kiểu thermal: 4 nan
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (cx, cy, (r + 0.5) * K, NEN_BO))
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"/>' % (
                cx, cy, cx + dx * (r + 0.6) * K, cy + dy * (r + 0.6) * K, DONG_DUOI, 0.5 * K))
    else:
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (cx, cy, (r + 0.5) * K, NEN_BO))
for d, w in duoi:
    duong(1, d, w, DONG_DUOI)
for (x, y, r, vuong, n) in pads:
    ve_pad(1, x, y, r, vuong)
lo_vit(1)
t(*P(1, 40.0, 30.5), "GND phủ toàn mặt dưới", 15, "middle", True, DONG_DUOI)
t(*P(1, 40.0, 34.0), "(nối các pad GND bằng 4 nan)", 12, "middle", False, DONG_DUOI)
t(*P(1, 9.0, 36.0), "trục 5 V tới VIN", 11, "start", True, DONG_DUOI, -90)

# ------------------------------------------------------------------------------------------- nhãn chân hai đầu nối (giữa hai khung)
xg = PX[0] + BO_W * K + 8
for i, n in enumerate(TEN_J2):
    t(xg, PY + (10 + 2.54 * i) * K + 4, "%d %s" % (i + 1, n), 10.5, "start", n == "3V3", "#1D4F91")
for i, n in enumerate(TEN_J3):
    t(xg, PY + (33 + 2.54 * i) * K + 4, "%d %s" % (i + 1, n), 10.5, "start", n == "3V3", "#1D4F91")

# ------------------------------------------------------------------------------------------- chú giải
yl = PY + BO_H * K + 66
mau = [(DONG_TREN, "đồng lớp trên"), (PHU_DUOI, "đồng lớp dưới (phủ GND)"), (DONG_DUOI, "vết lớp dưới"), (PAD, "pad xuyên lỗ (vuông = chân 1)")]
xx = 40
for m, s in mau:
    o.append('<rect x="%.1f" y="%.1f" width="22" height="13" fill="%s" stroke="%s" stroke-width="0.8"/>' % (xx, yl - 11, m, XAM))
    t(xx + 28, yl, s, 12.5)
    xx += 40 + 7.2 * len(s)
gc = [
    "Bề rộng vết: tín hiệu 0,3 mm · 3V3 0,5 mm · 5 V 0,8–1,2 mm · 12 V và nhánh chốt 1,6 mm. Bo 2 lớp FR-4 1,6 mm, đồng 35 µm, 4 lỗ M3.",
    "J1 12 V vào · J4 module LM2596 (IN+, IN−, OUT−, OUT+) · J5 module relay (VCC, GND, IN) · J8 tiếp điểm relay (COM, NO) · J6 chốt G51",
    "(D1 1N5406 ngay tại đầu nối, chân cách 15,24 mm, catốt về LOCK+) · J7 nút Exit · J2, J3 hai cáp 8 lõi sang khối ngoài · C1 470–1000 µF sát OUT+ của LM2596.",
    "Vết nhóm J2 đi giữa hai hàng chân, nhóm J3 đi dưới ESP32, nên không cần lỗ xuyên (via); GND nối qua lớp dưới. Cổng USB nằm ở mép bo.",
]
for i, s in enumerate(gc):
    t(40, yl + 24 + i * 19, s, 12.5, fill=MUC if i < 3 else XAM)

svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
       "<title>Layout sơ bộ PCB 2 lớp cho khối trong</title>",
       '<g font-family="Segoe UI, Arial, Helvetica, sans-serif">'] + o + ["</g></svg>"]
ra = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hinh", "pcb-khoi-trong.svg")
open(ra, "w", encoding="utf-8", newline="\n").write("\n".join(svg) + "\n")
print("xong", ra, W, H)
