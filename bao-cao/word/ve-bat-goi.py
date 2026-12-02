"""Vẽ hình "giải mã hai tệp pcap" (bao-cao/hinh/bat-goi-giai-ma.svg) từ bao-mat/bang-chung/bat-goi-*.pcap.

Đọc pcap bằng Python thuần (không cần Wireshark / tshark), giải gói MQTT ở cổng 1883 và loại bản ghi TLS ở cổng
8883, rồi in thành bảng theo các cột của Wireshark. Mật khẩu (thử) trong gói CONNECT được che, không ghi ra hình.
Chạy (trong bao-cao/word/): python -I ve-bat-goi.py   rồi   node svg-png.mjs
"""
import struct
from pathlib import Path
from xml.sax.saxutils import escape

GOC = Path(__file__).resolve().parent
BC = GOC.parent.parent / "bao-mat" / "bang-chung"
RA = GOC.parent / "hinh" / "bat-goi-giai-ma.svg"
CHE = "***(đã che)***"


def doc_pcap(p):
    b = Path(p).read_bytes()
    e = "<" if struct.unpack("<I", b[:4])[0] in (0xA1B2C3D4, 0xA1B23C4D) else ">"
    linktype = struct.unpack(e + "I", b[20:24])[0]
    i, goi = 24, []
    while i + 16 <= len(b):
        ts, tu, incl, _ = struct.unpack(e + "IIII", b[i:i + 16])
        i += 16
        goi.append((ts + tu / 1e6, b[i:i + incl]))
        i += incl
    return linktype, goi


def tai_tcp(linktype, d):
    l3 = {113: d[16:], 276: d[20:], 1: d[14:]}[linktype]
    if l3[0] >> 4 != 4:
        return None
    ihl = (l3[0] & 15) * 4
    tong = struct.unpack(">H", l3[2:4])[0]
    t = l3[ihl:tong]
    sp, dp = struct.unpack(">HH", t[:4])
    return sp, dp, t[13], t[(t[12] >> 4) * 4:]


def do_dai(b, i):
    nhan, gt = 1, 0
    while True:
        c = b[i]
        i += 1
        gt += (c & 127) * nhan
        if not c & 128:
            return gt, i
        nhan *= 128


def chuoi(b, i):
    n = struct.unpack(">H", b[i:i + 2])[0]
    return b[i + 2:i + 2 + n].decode("utf-8", "replace"), i + 2 + n


def mqtt(b):
    ra, i = [], 0
    while i < len(b):
        loai, qos = b[i] >> 4, (b[i] >> 1) & 3
        dai, j = do_dai(b, i + 1)
        than = b[j:j + dai]
        if loai == 1:
            _, k = chuoi(than, 0)
            co = than[k + 1]
            k += 4
            cid, k = chuoi(than, k)
            s = "Connect Command"
            if co & 0x80:
                u, k = chuoi(than, k)
                s += ', User Name: "%s"' % u
            if co & 0x40:
                s += ", Password: " + CHE
            ra.append(s)
        elif loai == 2:
            ra.append("Connect Ack (return code %d)" % than[1])
        elif loai == 3:
            t, k = chuoi(than, 0)
            if qos:
                k += 2
            ra.append("Publish Message QoS %d [%s] %s" % (qos, t, than[k:].decode("utf-8", "replace")))
        elif loai == 4:
            ra.append("Publish Ack")
        elif loai == 14:
            ra.append("Disconnect Req")
        else:
            ra.append("MQTT type %d" % loai)
        i = j + dai
    return ra


def tls(b):
    ra, i = [], 0
    while i + 5 <= len(b):
        ct, _, n = struct.unpack(">BHH", b[i:i + 5])
        if ct == 22:
            ra.append({1: "Client Hello", 2: "Server Hello"}.get(b[i + 5], "Handshake"))
        elif ct == 20:
            ra.append("Change Cipher Spec")
        elif ct == 23:
            ra.append("Application Data (%d B)" % n)
        else:
            ra.append("Alert" if ct == 21 else "?")
        i += 5 + n
    return ra


def hang(p, cong):
    lt, goi = doc_pcap(p)
    t0 = goi[0][0]
    ra = []
    for so, (ts, d) in enumerate(goi, 1):
        x = tai_tcp(lt, d)
        if not x or not x[3]:
            continue  # bỏ gói TCP thuần (SYN, ACK, FIN) cho gọn
        sp, dp, _, tai = x
        chieu = "client → broker" if dp == cong else "broker → client"
        if cong == 1883:
            ra.append((so, ts - t0, chieu, "MQTT", ", ".join(mqtt(tai))))
        else:
            ra.append((so, ts - t0, chieu, "TLSv1.3", ", ".join(tls(tai))))
    return ra, len(goi)


# ---------------------------------------------------------------- vẽ
W = 800
FONT = 15.5          # 16 cm / 800 đơn vị → 15,5 đơn vị ≈ 8,8 pt sau khi chèn vào báo cáo
MONO = "Consolas, 'Courier New', monospace"
CHAR = FONT * 0.55   # bề rộng một ký tự Consolas
COT = [(12, "Số", 40), (52, "Giờ (s)", 70), (122, "Chiều", 150), (272, "Giao thức", 92), (364, "Nội dung (Info)", W - 376)]
DONG = FONT * 1.32


def ngat(s, rong_px):
    n = max(8, int(rong_px / CHAR))
    out = []
    while len(s) > n:
        cat = s.rfind(" ", 0, n)
        if cat < n * 0.5:
            cat = n
        out.append(s[:cat])
        s = s[cat:].lstrip()
    out.append(s)
    return out


def bang(y, tieu_de, ghi_chu, ds, mau):
    o = []
    o.append('<text x="12" y="%.1f" font-size="17" font-weight="700" fill="%s">%s</text>' % (y + 18, mau, escape(tieu_de)))
    o.append('<text x="12" y="%.1f" font-size="14" fill="#555555">%s</text>' % (y + 38, escape(ghi_chu)))
    y += 50
    o.append('<rect x="8" y="%.1f" width="%d" height="%.1f" fill="#E8EEF6" stroke="#9AA8B8"/>' % (y, W - 16, DONG + 6))
    for x, ten, _ in COT:
        o.append('<text x="%d" y="%.1f" font-size="%.1f" font-weight="700">%s</text>' % (x, y + DONG - 1, FONT - 1, escape(ten)))
    y += DONG + 6
    for i, (so, t, chieu, gt, nd) in enumerate(ds):
        dong_nd = ngat(nd, COT[4][2])
        cao = DONG * len(dong_nd) + 6
        nen = "#FFFFFF" if i % 2 == 0 else "#F5F7FA"
        if "Password" in nd or ("Publish Message" in nd and gt == "MQTT"):
            nen = "#FDECEC"
        o.append('<rect x="8" y="%.1f" width="%d" height="%.1f" fill="%s" stroke="#D5DCE4" stroke-width="0.6"/>' % (y, W - 16, cao, nen))
        yb = y + DONG - 2
        o.append('<text x="12" y="%.1f" font-size="%.1f" font-family="%s">%d</text>' % (yb, FONT, MONO, so))
        o.append('<text x="52" y="%.1f" font-size="%.1f" font-family="%s">%.3f</text>' % (yb, FONT, MONO, t))
        o.append('<text x="122" y="%.1f" font-size="%.1f">%s</text>' % (yb, FONT, escape(chieu)))
        o.append('<text x="272" y="%.1f" font-size="%.1f" font-weight="700" fill="%s">%s</text>' % (yb, FONT, mau, gt))
        for k, d in enumerate(dong_nd):
            o.append('<text x="364" y="%.1f" font-size="%.1f" font-family="%s">%s</text>' % (yb + k * DONG, FONT, MONO, escape(d)))
        y += cao
    return o, y


def main():
    t, nt = hang(BC / "bat-goi-truoc.pcap", 1883)
    s, ns = hang(BC / "bat-goi-sau.pcap", 8883)
    s = [h for h in s if h[0] <= 19]  # kết nối TLS thứ nhất (lệnh mo); kết nối thứ hai giống hệt
    o1, y = bang(10, "Cổng 1883, không TLS — bat-goi-truoc.pcap (%d gói, chỉ in gói có dữ liệu)" % nt,
                 "Đọc thẳng được tên tài khoản, mật khẩu (thử, đã che), topic và toàn bộ JSON. Nền đỏ: chỗ lộ dữ liệu.",
                 t, "#C62828")
    o2, y = bang(y + 24, "Cổng 8883, TLS 1.3 — bat-goi-sau.pcap (%d gói, kết nối thứ nhất)" % ns,
                 "Chỉ còn bản ghi TLS: không thấy tên tài khoản, mật khẩu, topic hay JSON (nội dung nằm trong Application Data).",
                 s, "#2E7D46")
    H = int(y + 52)
    out = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
           "<title>Giải mã hai tệp pcap bắt gói trước / sau TLS</title>",
           '<rect x="0" y="0" width="%d" height="%d" fill="#FFFFFF"/>' % (W, H),
           '<g font-family="Segoe UI, Arial, Helvetica, sans-serif" fill="#1F2328">']
    out += o1 + o2
    out.append('<text x="12" y="%d" font-size="13.5" fill="#555555">%s</text>' % (
        H - 30, escape("In bằng bao-cao/word/ve-bat-goi.py từ hai tệp pcap gốc, cột theo Wireshark; bỏ các gói TCP không có dữ liệu.")))
    out.append('<text x="12" y="%d" font-size="13.5" fill="#555555">%s</text>' % (
        H - 11, escape("Lưu lượng là luồng dựng sẵn bằng script trên broker thử, không phải lưu lượng của ESP32.")))
    out.append("</g></svg>")
    RA.write_text("\n".join(out) + "\n", encoding="utf-8")
    print("xong", RA, W, H, len(t), len(s))


main()
