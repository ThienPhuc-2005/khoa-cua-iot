"""Chạy trong bao-cao/word/: python -I ve-nguyen-ly.py rồi node svg-png.mjs nguyen-ly.svg.
Sinh bao-cao/hinh/nguyen-ly.svg: sơ đồ nguyên lý (schematic) của thiết bị, vẽ bằng ký hiệu điện và nhãn lưới (net label).
Chân, linh kiện, giá trị lấy đúng theo bao-cao/phan-cung.md mục 3 (sơ đồ chân) và mục 4 (nguồn); thứ tự chân của J2, J3
trùng bản vẽ PCB (ve-pcb.py). Đây là bản vẽ sơ bộ bằng script: chưa nhập vào KiCad, chưa chạy kiểm tra quy tắc điện (ERC)."""
import os
from xml.sax.saxutils import escape

W, H = 1120, 720
o = []
MUC = "#1F2328"
XAM = "#5B6573"
DO = "#B42318"     # nguồn 12 V
CAM = "#B54708"    # nguồn 5 V
LA = "#1E7B34"     # 3,3 V
XANH = "#1D4F91"   # tín hiệu
NEN_KHOI = "#F6F8FA"


def t(x, y, s, size=13.5, anchor="start", bold=False, fill=MUC, italic=False):
    o.append('<text x="%.1f" y="%.1f" font-size="%.1f" text-anchor="%s"%s%s fill="%s">%s</text>' % (
        x, y, size, anchor, ' font-weight="700"' if bold else "", ' font-style="italic"' if italic else "", fill, escape(s)))


def ln(x1, y1, x2, y2, mau=MUC, w=1.6, net=False):
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"%s/>' % (
        x1, y1, x2, y2, mau, w, ' stroke-dasharray="7 5"' if net else ""))


def hop(x, y, w, h, mau=MUC, nen="#FFFFFF", rx=3, sw=1.6, net=False):
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%d" fill="%s" stroke="%s" stroke-width="%.1f"%s/>' % (
        x, y, w, h, rx, nen, mau, sw, ' stroke-dasharray="8 6"' if net else ""))


def cham(x, y, mau=MUC):
    o.append('<circle cx="%.1f" cy="%.1f" r="3.4" fill="%s"/>' % (x, y, mau))


def mau_luoi(ten):
    if ten in ("+12V", "LOCK+"):
        return DO
    if ten == "+5V":
        return CAM
    if ten == "+3V3":
        return LA
    if ten == "GND":
        return MUC
    return XANH


def nhan(x, y, ten, huong="phai"):
    """Nhãn lưới hình lá cờ, đầu nhọn chạm dây ở (x, y). huong = phía chữ chạy ra."""
    mau = mau_luoi(ten)
    w = 9 + 7.6 * len(ten)
    h = 17
    if huong == "phai":
        d = [(x, y), (x + 7, y - h / 2), (x + 7 + w, y - h / 2), (x + 7 + w, y + h / 2), (x + 7, y + h / 2)]
        tx = x + 7 + w / 2
    else:
        d = [(x, y), (x - 7, y - h / 2), (x - 7 - w, y - h / 2), (x - 7 - w, y + h / 2), (x - 7, y + h / 2)]
        tx = x - 7 - w / 2
    o.append('<polygon points="%s" fill="#FFFFFF" stroke="%s" stroke-width="1.3"/>' % (
        " ".join("%.1f,%.1f" % p for p in d), mau))
    t(tx, y + 4.6, ten, 12.5, "middle", True, mau)


def dat(x, y):
    """Ký hiệu GND, dây đi xuống từ (x, y)."""
    ln(x, y, x, y + 10)
    ln(x - 11, y + 10, x + 11, y + 10, w=1.8)
    ln(x - 7, y + 14, x + 7, y + 14, w=1.8)
    ln(x - 3, y + 18, x + 3, y + 18, w=1.8)


def nguon(x, y, ten):
    """Ký hiệu nguồn (thanh ngang + tên) ở đầu dây đi lên từ (x, y)."""
    mau = mau_luoi(ten)
    ln(x, y, x, y - 12, mau)
    ln(x - 10, y - 12, x + 10, y - 12, mau, 2.2)
    t(x, y - 17, ten, 12.5, "middle", True, mau)


def khong_noi(x, y):
    ln(x - 5, y - 5, x + 5, y + 5, DO, 1.6)
    ln(x - 5, y + 5, x + 5, y - 5, DO, 1.6)


def module(x, y, w, ref, ten, phu, chan_trai=(), chan_phai=(), buoc=21, dau=44, chan=34):
    """Khối module, chân hai bên. Trả về (dict tên chân -> (x đầu dây, y), chiều cao). Tên chân phải duy nhất."""
    n = max(len(chan_trai), len(chan_phai))
    h = dau + n * buoc + 8
    hop(x, y, w, h, MUC, NEN_KHOI, 4, 1.8)
    t(x + w / 2, y + 17, ref + "  " + ten, 13.5, "middle", True)
    t(x + w / 2, y + 33, phu, 11.5, "middle", fill=XAM)
    kq = {}
    for i, c in enumerate(chan_trai):
        yy = y + dau + 6 + i * buoc
        ln(x - chan, yy, x, yy)
        t(x + 6, yy + 4.5, c.strip(), 12, "start")
        assert c not in kq, c
        kq[c] = (x - chan, yy)
    for i, c in enumerate(chan_phai):
        yy = y + dau + 6 + i * buoc
        ln(x + w, yy, x + w + chan, yy)
        t(x + w - 6, yy + 4.5, c.strip(), 12, "end")
        assert c not in kq, c
        kq[c] = (x + w + chan, yy)
    return kq, h


# ------------------------------------------------------------------------------------------- tiêu đề
o.append('<rect x="0" y="0" width="%d" height="%d" fill="#FFFFFF"/>' % (W, H))
t(W / 2, 27, "Sơ đồ nguyên lý của thiết bị khóa cửa (ESP32 DevKit V1 30 chân)", 18, "middle", True)
t(W / 2, 47, "Bản vẽ sơ bộ bằng script, theo sơ đồ chân và cây nguồn của Chương 3 — chưa nhập KiCad, chưa chạy ERC, "
  "chưa kiểm trên mạch thật", 12.5, "middle", fill=XAM)

# ------------------------------------------------------------------------------------------- khối nguồn
hop(14, 62, 300, 286, XAM, "#FFFFFF", 6, 1.2, net=True)
t(24, 80, "NGUỒN (khối trong)", 13, bold=True, fill=XAM)
hop(40, 116, 50, 60, MUC, NEN_KHOI, 3, 1.6)                    # J1 jack DC
t(65, 108, "J1 jack DC", 12.5, "middle", True)
t(65, 192, "adapter 12 V 2 A", 11.5, "middle", fill=XAM)
t(47, 134, "1", 11, fill=XAM)
t(47, 166, "2", 11, fill=XAM)
ln(90, 130, 124, 130, DO)
ln(90, 162, 106, 162)
dat(106, 162)
cham(124, 130, DO)
nguon(124, 130, "+12V")
k2, h2 = module(160, 100, 92, "U2", "LM2596", "hạ áp xung 3 A", ("IN+", "IN−"), ("OUT+", "OUT−"), buoc=32, dau=46, chan=20)
x, y = k2["IN+"]
ln(124, 130, 124, y, DO)
ln(124, y, x, y, DO)
x, y = k2["IN−"]
ln(x, y, x - 8, y)
dat(x - 8, y)
xo, yo = k2["OUT+"]
xc = 280
ln(xo, yo, 300, yo, CAM)
cham(xc, yo, CAM)
nguon(300, yo, "+5V")
xo2, yo2 = k2["OUT−"]
ln(xo2, yo2, xc, yo2)
ln(xc, yo, xc, 238, CAM)                                         # C1 tụ hóa dọc
ln(xc - 12, 238, xc + 12, 238, MUC, 2.4)
o.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" fill="none" stroke="%s" stroke-width="2.4"/>' % (
    xc - 12, 250, xc, 243, xc + 12, 250, MUC))
t(xc + 16, 236, "+", 13, "middle", True)
ln(xc, 247, xc, 264)
cham(xc, yo2)
dat(xc, 264)
t(xc - 18, 244, "C1 470–1000 µF", 11.5, "end", True)
t(xc - 18, 259, "≥ 16 V, sát OUT+", 11, "end", fill=XAM)
t(24, 226, "U2: chỉnh biến trở", 11.5, fill=CAM)
t(24, 240, "ra 5,0 V trước khi", 11.5, fill=CAM)
t(24, 254, "nối ESP32", 11.5, fill=CAM)
t(24, 300, "GND nối hình sao về OUT− của U2.", 11.5, fill=XAM)
t(24, 315, "Dây 12 V của chốt đi riêng, ngắn, dày.", 11.5, fill=XAM)
t(24, 330, "VIN lúc chốt hút phải ≥ khoảng 4,7 V.", 11.5, fill=XAM)

# ------------------------------------------------------------------------------------------- relay, chốt, nút Exit
hop(14, 360, 300, 346, XAM, "#FFFFFF", 6, 1.2, net=True)
t(24, 378, "CHẤP HÀNH (khối trong + chốt ở mép cửa)", 13, bold=True, fill=XAM)
kk, hk = module(112, 394, 100, "K1", "relay opto", "1 kênh, jumper H", ("VCC", "IN", "GND"), ("COM", "NC", "NO"),
                buoc=28, dau=48, chan=24)
x, y = kk["VCC"]
nguon(x, y, "+5V")
x, y = kk["IN"]
nhan(x, y, "RELAY_IN", "trai")
x, y = kk["GND"]
dat(x, y)
xc2, yc2 = kk["COM"]
xnc, ync = kk["NC"]
xn, yn = kk["NO"]
khong_noi(xnc, ync)
ln(xc2, yc2, 268, yc2, DO)
nguon(268, yc2, "+12V")
XL, XD, YT, YD = 248, 292, 556, 664      # L1, D1 nằm giữa LOCK+ (YT) và GND (YD)
ln(xn, yn, XL, yn, DO)
ln(XL, yn, XL, YT, DO)
cham(XL, YT, DO)
ln(XL, YT, XD, YT, DO)
t(XL - 6, YT - 6, "LOCK+", 11.5, "end", True, DO)
ln(XL, YT, XL, 574, DO)
for i in range(4):
    yy = 574 + i * 14
    o.append('<path d="M%.1f,%.1f A7,7 0 0 1 %.1f,%.1f" fill="none" stroke="%s" stroke-width="1.8"/>' % (
        XL, yy, XL, yy + 14, MUC))
ln(XL, 630, XL, YD)
t(XL - 14, 590, "L1 chốt G51", 12, "end", True)
t(XL - 14, 605, "12 V 0,6 A", 11, "end", fill=XAM)
t(XL - 14, 619, "cấp điện là mở", 11, "end", fill=XAM)
ln(XD, YT, XD, 594, DO)
o.append('<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="#FFFFFF" stroke="%s" stroke-width="1.8"/>' % (
    XD - 10, 616, XD + 10, 616, XD, 596, MUC))              # tam giác hướng lên: anốt dưới, catốt trên
ln(XD - 11, 595, XD + 11, 595, MUC, 2.4)                    # vạch catốt
ln(XD, 616, XD, YD)
t(XD + 13, 604, "D1", 12, "start", True)
t(XD + 13, 618, "1N5406", 11, "start", fill=XAM)
ln(XL, YD, XD, YD)
cham((XL + XD) / 2, YD)
dat((XL + XD) / 2, YD)
t(24, 698, "D1 ngược chiều: dập điện áp cảm ứng khi relay nhả.", 11, fill=XAM)
nhan(58, 600, "EXIT", "trai")                                 # SW1: EXIT (D32, INPUT_PULLUP) -- nút -- GND
ln(58, 600, 66, 600)
o.append('<circle cx="70" cy="600" r="3.6" fill="#FFFFFF" stroke="%s" stroke-width="1.6"/>' % MUC)
o.append('<circle cx="110" cy="600" r="3.6" fill="#FFFFFF" stroke="%s" stroke-width="1.6"/>' % MUC)
ln(66, 587, 114, 587, MUC, 2)
ln(90, 587, 90, 576, MUC, 2)
ln(82, 576, 98, 576, MUC, 2)
ln(114, 600, 126, 600)
dat(126, 600)
t(30, 642, "SW1 nút Exit (mặt trong", 11.5, bold=True)
t(30, 656, "cửa), nhấn = nối GND", 11.5, bold=True)

# ------------------------------------------------------------------------------------------- ESP32
XE, YE, WE = 412, 112, 142
CHAN_TRAI = [("VIN", "+5V"), ("GND", "GND"), ("D25", "BUZ"), ("D26", "RELAY_IN"), ("D27", "RC_RST"), ("D32", "EXIT")]
CHAN_PHAI = [("3V3", "+3V3"), ("GND ", "GND"), ("D5", "RC_SS"), ("D18", "SCK"), ("D19", "MISO"), ("D23", "MOSI"),
             ("D15", "TFT_CS"), ("D2", "TFT_DC"), ("D4", "TFT_RST"), ("D21", "TFT_LED"), ("RX2 D16", "FP_TX"),
             ("TX2 D17", "FP_RX")]
ke, he = module(XE, YE, WE, "U1", "ESP32 DevKit V1", "30 chân · 3V3 từ AMS1117", [c for c, _ in CHAN_TRAI],
                [c for c, _ in CHAN_PHAI], buoc=27, dau=50, chan=30)
for c, net in CHAN_TRAI:
    x, y = ke[c]
    if net == "+5V":
        nguon(x, y, "+5V")
    else:
        nhan(x, y, net, "trai")
for c, net in CHAN_PHAI:
    x, y = ke[c]
    if net == "+3V3":
        nguon(x, y, "+3V3")
    else:
        nhan(x, y, net, "phai")
t(XE + WE / 2, YE + he + 17, "D2, D15: chân strapping (đọc lúc khởi động);", 11, "middle", fill=XAM)
t(XE + WE / 2, YE + he + 31, "không dùng D12; D34–D39 chỉ vào", 11, "middle", fill=XAM)

# ------------------------------------------------------------------------------------------- khối ngoài
hop(690, 62, 420, 452, XANH, "#FFFFFF", 6, 1.3, net=True)
t(700, 80, "KHỐI NGOÀI (mặt ngoài cửa) — nối với khối trong qua J2, J3", 13, bold=True, fill=XANH)


def gan(kq, bang):
    for c, net in bang:
        x, y = kq[c]
        if net is None:
            khong_noi(x, y)
        else:
            nhan(x, y, net, "trai")


kr, hr = module(814, 92, 102, "U3", "RC522", "RFID, SPI", ("SDA", "SCK", "MOSI", "MISO", "IRQ", "GND", "RST", "3.3V"),
                buoc=19, dau=42, chan=30)
gan(kr, [("SDA", "RC_SS"), ("SCK", "SCK"), ("MOSI", "MOSI"), ("MISO", "MISO"), ("IRQ", None), ("GND", "GND"),
         ("RST", "RC_RST"), ("3.3V", "+3V3")])
kt, ht = module(814, 304, 102, "U4", "TFT 1,8\"", "ST7735", ("VCC", "GND", "CS", "RESET", "A0", "SDA", "SCK", "LED"),
                buoc=19, dau=42, chan=30)
gan(kt, [("VCC", "+3V3"), ("GND", "GND"), ("CS", "TFT_CS"), ("RESET", "TFT_RST"), ("A0", "TFT_DC"), ("SDA", "MOSI"),
         ("SCK", "SCK"), ("LED", "TFT_LED")])
kv, hv = module(1004, 92, 94, "U5", "AS608", "vân tay, UART", ("V+", "TX", "RX", "GND"), buoc=20, dau=42, chan=30)
gan(kv, [("V+", "+3V3"), ("TX", "FP_TX"), ("RX", "FP_RX"), ("GND", "GND")])
kb, hb = module(1004, 244, 94, "BZ1", "còi", "module 3 chân", ("I/O", "VCC", "GND"), buoc=20, dau=42, chan=30)
gan(kb, [("I/O", "BUZ"), ("VCC", "+3V3"), ("GND", "GND")])
gn = ["Chỉ cấp 3,3 V cho cả bốn", "module khối ngoài.", "AS608 57600 baud:", "Serial2.begin(…, 16, 17).",
      "IRQ của RC522 để trống (X).", "LED của TFT: đo dòng rồi", "mới nối thẳng D21.", "SCK, MOSI, MISO rẽ nhánh",
      "ngay trong khối ngoài."]
for i, s in enumerate(gn):
    t(944, 370 + i * 15.5, s, 11.5, fill=XAM)

# ------------------------------------------------------------------------------------------- J2, J3 (cáp giữa hai khối)
J2 = ["BUZ", "RC_RST", "+3V3", "RC_SS", "SCK", "MISO", "MOSI", "GND"]
J3 = ["TFT_LED", "FP_RX", "FP_TX", "TFT_RST", "TFT_DC", "TFT_CS", "+3V3", "GND"]


def dau_noi(x, y, ref, ghi, danh):
    hop(x, y, 150, 22 + 8 * 17 + 8, MUC, NEN_KHOI, 4, 1.6)
    t(x + 75, y + 16, ref + " — " + ghi, 12.5, "middle", True)
    for i, net in enumerate(danh):
        yy = y + 22 + 13 + i * 17
        t(x + 14, yy, str(i + 1), 11.5, "middle", fill=XAM)
        o.append('<circle cx="%.1f" cy="%.1f" r="3.2" fill="#FFFFFF" stroke="%s" stroke-width="1.3"/>' % (x + 30, yy - 4, MUC))
        t(x + 42, yy, net, 12, fill=mau_luoi(net), bold=True)


dau_noi(352, 540, "J2", "cáp 8 lõi số 1", J2)
dau_noi(516, 540, "J3", "cáp 8 lõi số 2", J3)

hop(690, 530, 420, 176, XAM, "#FFFFFF", 6, 1.2)
t(702, 550, "Cách đọc", 13, bold=True, fill=XAM)
gc = [
    ("Nhãn cùng tên (lá cờ) là cùng một dây, ví dụ mọi chân SCK nối nhau.", MUC),
    ("Màu: đỏ = 12 V (chốt), cam = 5 V, xanh lá = 3,3 V, xanh dương = tín hiệu.", MUC),
    ("J2, J3: hai cáp 8 lõi ≤ 50 cm qua lỗ xuyên cửa (14 đường + 3V3/GND đôi);", MUC),
    ("thứ tự chân trùng bản vẽ PCB. Relay jumper H: ESP32 khởi động lại /", MUC),
    ("mất điện → IN thả nổi → relay nghỉ, chốt khóa; treo thì watchdog 10 s.", MUC),
    ("Linh kiện, giá trị theo BOM (Bảng 3.1). Chân và kích thước module chưa", DO),
    ("đo trên hàng thật: đo lại khi linh kiện về rồi vẽ lại trong KiCad.", DO),
]
for i, (s, m) in enumerate(gc):
    t(702, 571 + i * 18.5, s, 12, fill=m)

svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
       "<title>Sơ đồ nguyên lý của thiết bị khóa cửa</title>",
       '<g font-family="Segoe UI, Arial, Helvetica, sans-serif">'] + o + ["</g></svg>"]
ra = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hinh", "nguyen-ly.svg")
open(ra, "w", encoding="utf-8", newline="\n").write("\n".join(svg) + "\n")
print("xong", ra, W, H)
