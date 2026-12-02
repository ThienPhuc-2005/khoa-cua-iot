"""Chạy trong bao-cao/word/: python -I ve-luu-do.py rồi node svg-png.mjs. Sinh bao-cao/hinh/luu-do-firmware.svg (lưu đồ hai luồng của firmware bản nộp)."""
import os
from xml.sax.saxutils import escape

W = 860
F = 15.5  # cỡ chữ thân
o = []
XANH, LA, CAM, DO, XAM = "#2B5C9E", "#2E7D46", "#A65A0E", "#C62828", "#5B6573"


def t(x, y, s, size=F, anchor="middle", bold=False, fill="#1F2328"):
    o.append('<text x="%.1f" y="%.1f" font-size="%.1f" text-anchor="%s"%s fill="%s">%s</text>' % (
        x, y, size, anchor, ' font-weight="700"' if bold else "", fill, escape(s)))


def hop(cx, y, w, dong, mau, nen="#FFFFFF", h=None, size=F):
    h = h or (len(dong) * (size + 5) + 12)
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="6" fill="%s" stroke="%s" stroke-width="1.5"/>' % (
        cx - w / 2, y, w, h, nen, mau))
    for i, d in enumerate(dong):
        t(cx, y + 6 + (i + 1) * (size + 5) - 4, d, size)
    return y + h


def oval(cx, y, w, s, mau):
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="32" rx="16" fill="%s" stroke="%s" stroke-width="1.5"/>' % (
        cx - w / 2, y, w, "#F1F3F6", mau))
    t(cx, y + 21, s, F, bold=True)
    return y + 32


def thoi(cx, y, w, s, mau, h=46):
    o.append('<path d="M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f L%.1f,%.1f Z" fill="#FFFDF5" stroke="%s" stroke-width="1.5"/>' % (
        cx, y, cx + w / 2, y + h / 2, cx, y + h, cx - w / 2, y + h / 2, mau))
    t(cx, y + h / 2 + 5, s, F - 0.5)
    return y + h


def mui(x1, y1, x2, y2, mau=XAM, dash=False):
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"%s marker-end="url(#m%s)"/>' % (
        x1, y1, x2, y2, mau, ' stroke-dasharray="6 4"' if dash else "", mau[1:]))


def duong(pts, mau=XAM, mui_ten=True):
    d = "M" + " L".join("%.1f,%.1f" % p for p in pts)
    o.append('<path d="%s" fill="none" stroke="%s" stroke-width="1.6"%s/>' % (
        d, mau, ' marker-end="url(#m%s)"' % mau[1:] if mui_ten else ""))


def kiem(cx, y, cau, viec, mau, x_vong):
    """Thoi hỏi; 'có' đi xuống hộp việc; 'không' vòng qua bên trái (x_vong) tới sau hộp."""
    yd = thoi(cx, y, 236, cau, mau)
    mui(cx, yd, cx, yd + 12, mau)
    t(cx + 8, yd + 11, "có", 13.5, "start", fill=mau)
    yh = hop(cx, yd + 12, 300, viec, mau)
    yra = yh + 14
    duong([(cx - 118, y + 23), (x_vong, y + 23), (x_vong, yra - 6), (cx - 4, yra - 6)], XAM)
    t(x_vong + 4, y + 18, "không", 13.5, "start", fill=XAM)
    mui(cx, yh, cx, yra - 6, mau)
    return yra


# ---------------------------------------------------------------- khung
o.append('<rect x="0" y="0" width="%d" height="HH" fill="#FFFFFF"/>' % W)
t(W / 2, 30, "Lưu đồ firmware bản nộp: hai luồng nối nhau bằng hai hàng đợi", 20, bold=True)
t(W / 2, 54, "loop() không bao giờ chờ mạng · chỉ tacVuMang đụng WiFi / TLS / MQTT · chỉ loop() đụng nonce, thẻ, chốt", 14.5, fill="#555555")

LX, RX = 190, 672
t(LX, 86, "loop() — luồng cửa", 17, bold=True, fill=XANH)
t(RX, 86, "tacVuMang — luồng mạng", 17, bold=True, fill=LA)

# ---------------------------------------------------------------- luồng cửa
y = oval(LX, 98, 260, "BẮT ĐẦU (cấp điện / reset)", XANH)
mui(LX, y, LX, y + 12, XANH)
y = hop(LX, y + 12, 330, ["setup(): đọc NVS (thẻ, bậc khóa, 2 lớp)", "khởi động RC522, AS608, TFT, ngắt Exit",
                          "tạo hangGui, hangLenh; chạy tacVuMang", "bật watchdog loop() 10 s"], XANH, "#EEF4FC")
mui(LX, y, LX, y + 14, XANH)
y_vong = y + 14
y = hop(LX, y_vong, 300, ["choAnWatchdog(): đầu mỗi vòng"], XANH, "#EEF4FC")
mui(LX, y, LX, y + 12, XANH)
y = y + 12
y_lenh = y
y = kiem(LX, y, "Có tin trong hangLenh?", ["\"vừa nối\": đổi nonce, gửi trangthai", "lệnh: kiểm 10 bước → hợp lệ thì đổi", "nonce rồi làm; luôn xếp phanhoi"], XANH, 30)
y = kiem(LX, y, "Cờ ngắt nút Exit?", ["mở chốt 4 s; xếp nhatky"], XANH, 30)
y_the = y
y = kiem(LX, y, "Có thẻ? (hỏi mỗi 50 ms)", ["so danh sách: mở hoặc từ chối, đếm sai,", "khóa tạm tăng dần; xếp nhatky"], XANH, 30)
y = kiem(LX, y, "Có vân tay? (mỗi 100 ms)", ["như thẻ; 2 lớp: thẻ rồi vân tay trong 10 s"], XANH, 30)
y_nhip = y
y = kiem(LX, y, "Nonce đủ 60 s tuổi?", ["đổi nonce; xếp trangthai (chỉ giữ 1 bản)"], XANH, 30)
y = hop(LX, y, 300, ["hết 4 s thì khóa chốt; vẽ TFT; nghỉ 5 ms"], XANH, "#EEF4FC")
y_cuoi_trai = y
duong([(LX, y), (LX, y + 16), (16, y + 16), (16, y_vong + 15), (LX - 150, y_vong + 15)], XANH)

# ---------------------------------------------------------------- luồng mạng
y = oval(RX, 98, 260, "chạy từ setup()", LA)
mui(RX, y, RX, y + 12, LA)
y_dau_mang = y + 12
y = hop(RX, y_dau_mang, 300, ["WiFi mất thì nối lại (chờ, không", "chặn loop()); modem sleep bật"], LA, "#EEF7F0")
mui(RX, y, RX, y + 12, LA)
y = y + 12
yd = thoi(RX, y, 236, "MQTT đã nối?", LA)
t(RX + 122, y + 18, "có", 13.5, "start", fill=XAM)
# nhánh "không": hộp nối broker bên dưới-phải? đặt ngay dưới, nhánh "có" vòng phải
mui(RX, yd, RX, yd + 12, LA)
t(RX + 8, yd + 11, "không", 13.5, "start", fill=LA)
y = hop(RX, yd + 12, 300, ["nối TLS 8883, kiểm CA + SAN;", "CONNECT: phiên sạch, keepalive 30 s,", "di chúc \"offline\"; hỏng: chờ 2 → 60 s;",
                            "được: \"vừa nối\" vào hangLenh"], LA)
y_noi = y
y_hoi_mqtt = yd
mui(RX, y, RX, y + 14, LA)
y = y + 14
y_loop = y
y = hop(RX, y, 300, ["mqtt.loop(): lệnh tới → hangLenh;", "gửi PINGREQ giữ kết nối"], LA)
duong([(RX + 118, y_hoi_mqtt - 23), (848, y_hoi_mqtt - 23), (848, y_loop + 22), (RX + 152, y_loop + 22)], XAM)
mui(RX, y, RX, y + 12, LA)
y = y + 12
y_gui = y
yd = thoi(RX, y, 236, "hangGui có tin?", LA)
mui(RX, yd, RX, yd + 12, LA)
t(RX + 8, yd + 11, "có", 13.5, "start", fill=LA)
y_peek = yd + 12
y = hop(RX, yd + 12, 300, ["xem đầu hàng (peek); trangthai", "mang nonce cũ thì bỏ; publish QoS 0;", "báo được mới lấy khỏi hàng"], LA)
duong([(RX, y), (RX, y + 14), (RX + 176, y + 14), (RX + 176, y_gui + 23), (RX + 122, y_gui + 23)], LA)
# không -> về đầu vòng mạng
duong([(RX - 118, y_gui + 23), (512, y_gui + 23), (512, y_dau_mang + 20), (RX - 150, y_dau_mang + 20)], XAM)
t(RX - 118, y_gui + 16, "không", 13.5, "end", fill=XAM)
y_ghichu = y + 34
y = hop(RX, y_ghichu, 316, ["Khoảng mù HT18: mạng đứt mà firmware chưa", "phát hiện (tới ≈ 2 × keepalive, đo 32–61 s)",
                            "thì publish vẫn báo được → tin bị lấy khỏi", "hàng và mất; server thấy nhờ stt nhảy cóc"], DO, "#FDECEC", size=14.5)
y_cuoi_phai = y

# ---------------------------------------------------------------- hai hàng đợi ở giữa
def hang_doi(cx, y, ten, so, mau):
    o.append('<rect x="%.1f" y="%.1f" width="104" height="66" rx="5" fill="#FFF8EE" stroke="%s" stroke-width="1.6"/>' % (cx - 52, y, mau))
    for i in range(6):
        o.append('<rect x="%.1f" y="%.1f" width="12" height="18" fill="#FFFFFF" stroke="%s" stroke-width="1"/>' % (cx - 46 + i * 15.5, y + 40, mau))
    t(cx, y + 18, ten, 15, bold=True, fill=mau)
    t(cx, y + 35, so, 13.5, fill=mau)


QX = 431
hang_doi(QX, y_lenh - 4, "hangLenh", "6 tin, đi vào", CAM)
YQG = y_peek + 6
hang_doi(QX, YQG, "hangGui", "30 tin, đi ra", CAM)
# mạng -> hangLenh -> loop
duong([(RX - 150, y_loop + 22), (496, y_loop + 22), (496, y_lenh + 29), (QX + 52, y_lenh + 29)], CAM)
mui(QX - 52, y_lenh + 29, LX + 118 + 2, y_lenh + 23, CAM)
# loop -> hangGui -> mạng
mui(LX + 150, YQG + 33, QX - 52, YQG + 33, CAM)
mui(QX + 52, YQG + 33, RX - 150, YQG + 33, CAM)

H = int(max(y_cuoi_trai + 30, y_cuoi_phai + 14))
defs = ["<defs>"]
for m in (XANH, LA, CAM, DO, XAM):
    defs.append('<marker id="m%s" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="%s"/></marker>' % (m[1:], m))
defs.append("</defs>")
svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
       "<title>Lưu đồ firmware bản nộp: loop() và tacVuMang</title>"] + defs + [
    '<g font-family="Segoe UI, Arial, Helvetica, sans-serif">'] + [s.replace("HH", str(H)) for s in o] + ["</g></svg>"]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hinh", "luu-do-firmware.svg"), "w", encoding="utf-8", newline="\n").write("\n".join(svg) + "\n")
print("xong", W, H)
