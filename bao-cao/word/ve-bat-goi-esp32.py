"""Vẽ hình "giải mã lưu lượng thật của firmware" (bao-cao/hinh/bat-goi-esp32.svg) từ bao-mat/bang-chung/bat-goi-esp32.pcap.

pcap do kiem-thu/bat-goi-esp32.mjs bắt trong network namespace của broker thật lúc firmware nop-2.3 (Velxio) quẹt thẻ,
đặt vân tay, nhận lệnh mở từ web, rồi mất mạng và nối lại (bắt tay TLS mới). Giải bằng hàm của kiem-thu/giai-pcap.py,
in theo cột Wireshark. Không có mật khẩu nào để che: mọi thứ của MQTT nằm trong bản ghi TLS.
Chạy (trong bao-cao/word/): python -I ve-bat-goi-esp32.py   rồi   node svg-png.mjs bat-goi-esp32.svg
"""
import importlib.util
from pathlib import Path
from xml.sax.saxutils import escape

GOC = Path(__file__).resolve().parent
KHOA_CUA = GOC.parent.parent
PCAP = KHOA_CUA / "bao-mat" / "bang-chung" / "bat-goi-esp32.pcap"
RA = GOC.parent / "hinh" / "bat-goi-esp32.svg"
dac = importlib.util.spec_from_file_location("giai_pcap", KHOA_CUA / "kiem-thu" / "giai-pcap.py")
gp = importlib.util.module_from_spec(dac)
dac.loader.exec_module(gp)


def hang():
    lt, goi, _ = gp.doc_pcap(PCAP)
    t0 = goi[0][0]
    luong, ds = {}, []
    for so, (ts, d) in enumerate(goi, 1):
        x = gp.tcp(lt, d)
        if not x:
            continue
        src, sp, dst, dp, _, co, du = x
        cong_kh = sp if dp == 8883 else dp
        l = luong.setdefault(cong_kh, {"len": {}, "xuong": {}, "dau": ts - t0, "cuoi": ts - t0, "tls12": False})
        l["cuoi"] = ts - t0
        huong = "len" if dp == 8883 else "xuong"
        if du:
            mo_ta = gp.giai_tls(du, l[huong])
            if any("Server Hello (TLS 1.2" in m for m in mo_ta):
                l["tls12"] = True
            info = ", ".join(m for m in mo_ta if m) or "(phần tiếp của bản ghi TLS)"
        elif co & 7:
            info = "TCP [" + ", ".join(k for k, b in (("SYN", 2), ("FIN", 1), ("RST", 4)) if co & b) + (", ACK" if co & 2 and co & 16 else "") + "]"
        else:
            continue
        ds.append([so, ts - t0, cong_kh, dp == 8883, info])
    # luồng có mặt từ đầu tới cuối lần bắt = server (nối suốt); còn lại = ESP32 (bị broker đóng / bắt tay lại)
    tong = goi[-1][0] - t0
    server = {c for c, l in luong.items() if l["dau"] < 5 and l["cuoi"] > tong - 5 and not l["tls12"]}
    ra = []
    for so, t, c, len_, info in ds:
        ai = "server" if c in server else "ESP32"
        ra.append((so, t, f"{ai} → broker" if len_ else f"broker → {ai}", "TLSv1.2" if ai == "ESP32" else "TLS", info))
    return ra, len(goi), tong


def chon(ds):
    """Giữ đủ để đọc được câu chuyện: pha A (13 gói đầu), lúc broker đóng kết nối cũ, cả bắt tay mới, 8 gói sau đó."""
    out, da = [], set()
    for h in ds:
        so, t, chieu, _, info = h
        lay = False
        if t < 8 and len([x for x in out if x[1] < 8]) < 13:
            lay = True
        elif 50 < t < 75 and ("Alert" in info or "TCP" in info or "Hello" in info):
            lay = True
        elif 75 <= t < 79 and ("Key Exchange" in info or "Cipher" in info or "Handshake" in info or "Ticket" in info):
            lay = True
        elif 78 <= t < 79 and "Application Data" in info and len([x for x in out if 78 <= x[1] < 79]) < 12:
            lay = True
        if lay and so not in da:
            out.append(h)
            da.add(so)
    return out


W = 800
FONT = 15.5
MONO = "Consolas, 'Courier New', monospace"
CHAR = FONT * 0.55
COT = [(12, "Số", 40), (52, "Giờ (s)", 70), (122, "Chiều", 160), (282, "Giao thức", 82), (364, "Nội dung (Info)", W - 376)]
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


def main():
    ds, n, tong = hang()
    ds = chon(ds)
    o = []
    y = 10
    o.append('<text x="12" y="%.1f" font-size="17" font-weight="700" fill="#2E7D46">%s</text>' % (y + 18, escape(
        "Lưu lượng THẬT của firmware nop-2.3 với broker — bat-goi-esp32.pcap (%d gói, %.0f s)" % (n, tong))))
    o.append('<text x="12" y="%.1f" font-size="14" fill="#555555">%s</text>' % (y + 38, escape(
        "Namespace của broker thật: quẹt thẻ, vân tay, lệnh mở ký thật; ngắt mạng → kết nối cũ bị đóng → bắt tay lại.")))
    y += 50
    o.append('<rect x="8" y="%.1f" width="%d" height="%.1f" fill="#E8EEF6" stroke="#9AA8B8"/>' % (y, W - 16, DONG + 6))
    for x, ten, _ in COT:
        o.append('<text x="%d" y="%.1f" font-size="%.1f" font-weight="700">%s</text>' % (x, y + DONG - 1, FONT - 1, escape(ten)))
    y += DONG + 6
    truoc = None
    for i, (so, t, chieu, gt, nd) in enumerate(ds):
        if truoc is not None and so - truoc > 6:
            o.append('<text x="364" y="%.1f" font-size="%.1f" fill="#777777">%s</text>' % (y + DONG - 4, FONT - 1, "⋯"))
            y += DONG
        truoc = so
        dong_nd = ngat(nd, COT[4][2])
        cao = DONG * len(dong_nd) + 6
        nen = "#FFFFFF" if i % 2 == 0 else "#F5F7FA"
        if "Hello" in nd or "Certificate" in nd:
            nen = "#EEF6EE"
        o.append('<rect x="8" y="%.1f" width="%d" height="%.1f" fill="%s" stroke="#D5DCE4" stroke-width="0.6"/>' % (y, W - 16, cao, nen))
        yb = y + DONG - 2
        o.append('<text x="12" y="%.1f" font-size="%.1f" font-family="%s">%d</text>' % (yb, FONT, MONO, so))
        o.append('<text x="52" y="%.1f" font-size="%.1f" font-family="%s">%.3f</text>' % (yb, FONT, MONO, t))
        o.append('<text x="122" y="%.1f" font-size="%.1f">%s</text>' % (yb, FONT, escape(chieu)))
        o.append('<text x="282" y="%.1f" font-size="%.1f" font-weight="700" fill="#2E7D46">%s</text>' % (yb, FONT, gt))
        for k, d in enumerate(dong_nd):
            o.append('<text x="364" y="%.1f" font-size="%.1f" font-family="%s">%s</text>' % (yb + k * DONG, FONT, MONO, escape(d)))
        y += cao
    H = int(y + 72)
    out = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img">' % (W, H, W, H),
           "<title>Giải mã lưu lượng thật của firmware với broker</title>",
           '<rect x="0" y="0" width="%d" height="%d" fill="#FFFFFF"/>' % (W, H),
           '<g font-family="Segoe UI, Arial, Helvetica, sans-serif" fill="#1F2328">']
    out += o
    for k, dong in enumerate([
        "In bằng bao-cao/word/ve-bat-goi-esp32.py (giải bằng kiem-thu/giai-pcap.py), cột theo Wireshark; ⋯ = bỏ bớt gói.",
        "Tìm trong toàn bộ pcap: topic khoacua/, nhatky, \"lenh\", nonce, cua-chinh, mật khẩu MQTT — không thấy chuỗi nào.",
        "Chứng chỉ server đọc được vì TLS 1.2 gửi chứng chỉ dạng rõ (đó là thông tin công khai, không phải bí mật).",
    ]):
        out.append('<text x="12" y="%d" font-size="13.5" fill="#555555">%s</text>' % (H - 52 + 19 * k, escape(dong)))
    out.append("</g></svg>")
    RA.write_text("\n".join(out) + "\n", encoding="utf-8")
    print("xong", RA, W, H, len(ds))


main()
