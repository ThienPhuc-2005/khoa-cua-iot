"""Giải một tệp pcap bắt ở cổng 8883 (TLS) thành bảng theo cột Wireshark, bằng Python thuần (không cần tshark).

  python -I giai-pcap.py <tệp.pcap> [--bi-mat <tai-khoan.json>] [--json <ra.json>]

In ra: các luồng TCP, từng gói có dữ liệu (No., Time, Source, Destination, Length, Info) với loại bản ghi TLS
(Client Hello, Server Hello + bộ mã đã chọn, Certificate + SAN, Change Cipher Spec, Application Data...), rồi phần
"có đọc được gì không": tìm chuỗi rõ của MQTT/JSON (topic khoacua/, "nhatky", "lenh", "su_kien"...) trong mọi gói.
--bi-mat: kiểm mật khẩu MQTT của mọi tài khoản trong tai-khoan.json CÓ nằm trong pcap không — chỉ in có/không,
không bao giờ in mật khẩu.
"""
import json
import struct
import sys
from pathlib import Path

LOAI_TLS = {20: "Change Cipher Spec", 21: "Alert", 22: "Handshake", 23: "Application Data"}
LOAI_BAT_TAY = {1: "Client Hello", 2: "Server Hello", 4: "New Session Ticket", 11: "Certificate",
                12: "Server Key Exchange", 13: "Certificate Request", 14: "Server Hello Done",
                15: "Certificate Verify", 16: "Client Key Exchange", 20: "Finished"}
BO_MA = {0xC02B: "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256", 0xC02C: "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
         0x1301: "TLS_AES_128_GCM_SHA256", 0x1302: "TLS_AES_256_GCM_SHA384", 0x1303: "TLS_CHACHA20_POLY1305_SHA256",
         0xC02F: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256", 0xC030: "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384"}
PHIEN_BAN = {0x0301: "TLS 1.0", 0x0302: "TLS 1.1", 0x0303: "TLS 1.2", 0x0304: "TLS 1.3"}
CHUOI_RO = [b"khoacua/", b"nhatky", b"trangthai", b"phanhoi", b"\"lenh\"", b"su_kien", b"nonce", b"cua-chinh",
            b"MQTT", b"MQIsdp"]


def doc_pcap(p):
    b = Path(p).read_bytes()
    e = "<" if struct.unpack("<I", b[:4])[0] in (0xA1B2C3D4, 0xA1B23C4D) else ">"
    lt = struct.unpack(e + "I", b[20:24])[0]
    i, goi = 24, []
    while i + 16 <= len(b):
        ts, tu, incl, _ = struct.unpack(e + "IIII", b[i:i + 16])
        i += 16
        goi.append((ts + tu / 1e6, b[i:i + incl]))
        i += incl
    return lt, goi, b


def tcp(lt, d):
    l3 = {1: d[14:], 113: d[16:], 276: d[20:]}[lt]
    if l3[0] >> 4 != 4 or l3[9] != 6:
        return None
    ihl = (l3[0] & 15) * 4
    tong = struct.unpack(">H", l3[2:4])[0]
    src = ".".join(map(str, l3[12:16]))
    dst = ".".join(map(str, l3[16:20]))
    t = l3[ihl:tong]
    sp, dp, seq = struct.unpack(">HHI", t[:8])
    co = t[13]
    return src, sp, dst, dp, seq, co, t[(t[12] >> 4) * 4:]


def san_ip(cert):
    """Các IP trong SubjectAltName (thẻ [7] dài 4) — tìm thô trong DER, đủ cho chứng chỉ của nhóm."""
    ra, i = [], 0
    while True:
        i = cert.find(b"\x87\x04", i)
        if i < 0:
            return ra
        ra.append(".".join(map(str, cert[i + 2:i + 6])))
        i += 6


def cn(cert):
    i = cert.find(b"\x06\x03\x55\x04\x03")       # OID commonName
    out = []
    while i >= 0:
        n = cert[i + 6]
        out.append(cert[i + 7:i + 7 + n].decode("utf-8", "replace"))
        i = cert.find(b"\x06\x03\x55\x04\x03", i + 5)
    return out


def giai_tls(du, luong):
    """Tách các bản ghi TLS trong một đoạn TCP (ghép phần dư theo luồng). Trả danh sách mô tả."""
    buf = luong.get("du", b"") + du
    mo_ta = []
    while len(buf) >= 5:
        loai, pb, dai = buf[0], struct.unpack(">H", buf[1:3])[0], struct.unpack(">H", buf[3:5])[0]
        if loai not in LOAI_TLS or pb >> 8 != 3:
            mo_ta.append("(không phải bản ghi TLS)")
            buf = b""
            break
        if len(buf) < 5 + dai:
            break
        than = buf[5:5 + dai]
        buf = buf[5 + dai:]
        if loai == 22 and not luong.get("ma_hoa"):
            j = 0
            while j + 4 <= len(than):
                ht = than[j]
                hd = int.from_bytes(than[j + 1:j + 4], "big")
                h = than[j + 4:j + 4 + hd]
                ten = LOAI_BAT_TAY.get(ht, f"Handshake {ht}")
                if ht == 1 and len(h) > 40:
                    v = struct.unpack(">H", h[:2])[0]
                    sid = h[34]
                    k = 35 + sid
                    nbm = struct.unpack(">H", h[k:k + 2])[0] // 2
                    ten += f" ({PHIEN_BAN.get(v, hex(v))}, đề nghị {nbm} bộ mã)"
                elif ht == 2 and len(h) > 40:
                    v = struct.unpack(">H", h[:2])[0]
                    sid = h[34]
                    bm = struct.unpack(">H", h[35 + sid:37 + sid])[0]
                    if b"\x00\x2b\x00\x02\x03\x04" in h:
                        v = 0x0304
                    ten += f" ({PHIEN_BAN.get(v, hex(v))}, {BO_MA.get(bm, hex(bm))})"
                    luong["phien_ban"] = PHIEN_BAN.get(v, hex(v))
                    luong["bo_ma"] = BO_MA.get(bm, hex(bm))
                elif ht == 11 and hd > 10:
                    dau = int.from_bytes(h[3:6], "big")
                    c = h[6:6 + dau]
                    ten += f" (CN {', '.join(cn(c)[-1:])}; SAN IP {', '.join(san_ip(c)) or '-'}; {hd} byte, đọc được vì TLS 1.2 gửi chứng chỉ dạng rõ)"
                mo_ta.append(ten)
                j += 4 + hd
        elif loai == 22:
            mo_ta.append("Encrypted Handshake Message")
        elif loai == 20:
            luong["ma_hoa"] = True
            mo_ta.append("Change Cipher Spec")
        elif loai == 23:
            mo_ta.append(f"Application Data ({dai} byte mã hóa)")
        else:
            mo_ta.append(LOAI_TLS[loai])
    luong["du"] = buf
    return mo_ta


def main():
    sys.stdout.reconfigure(encoding="utf-8")   # cửa sổ Windows mặc định cp1252
    a = sys.argv[1:]
    p = a[0]
    bi_mat = a[a.index("--bi-mat") + 1] if "--bi-mat" in a else None
    ra_json = a[a.index("--json") + 1] if "--json" in a else None
    lt, goi, tho = doc_pcap(p)
    t0 = goi[0][0] if goi else 0
    luong = {}
    hang = []
    for so, (ts, d) in enumerate(goi, 1):
        x = tcp(lt, d)
        if not x:
            continue
        src, sp, dst, dp, seq, co, du = x
        khoa = (src, sp, dst, dp) if dp == 8883 else (dst, dp, src, sp)
        l = luong.setdefault(khoa, {"goi": 0, "byte": 0, "len": {}, "xuong": {}})
        l["goi"] += 1
        l["byte"] += len(du)
        huong = "len" if dp == 8883 else "xuong"
        co_tcp = "".join(k for k, b in (("SYN", 2), ("FIN", 1), ("RST", 4)) if co & b)
        if not du:
            if co_tcp:
                hang.append((so, ts - t0, f"{src}:{sp}", f"{dst}:{dp}", len(d), f"TCP [{co_tcp}{', ACK' if co & 16 else ''}]"))
            continue
        moTa = giai_tls(du, l[huong])
        hang.append((so, ts - t0, f"{src}:{sp}", f"{dst}:{dp}", len(d), "TLS: " + ", ".join(moTa)))
    print(f"Tệp: {Path(p).name} — {len(goi)} gói, {len(tho)} byte, linktype {lt}")
    print(f"Thời gian bắt: {len(goi) and goi[-1][0] - t0:.1f} s, từ {goi and __import__('datetime').datetime.fromtimestamp(t0).isoformat(timespec='seconds')}")
    print("\nLUỒNG TCP (client -> broker:8883)")
    for (c, cp, s, sp), l in luong.items():
        pb = l["xuong"].get("phien_ban") or l["len"].get("phien_ban") or "(bắt tay trước lúc bắt)"
        bm = l["xuong"].get("bo_ma") or "-"
        print(f"  {c}:{cp} -> {s}:{sp}  {l['goi']} gói, {l['byte']} byte dữ liệu TCP; {pb} {bm}")
    print("\nNo.   Time     Source               Destination          Len  Info")
    for so, t, a1, a2, n, info in hang:
        print(f"{so:<5} {t:8.3f} {a1:<20} {a2:<20} {n:<4} {info}")
    print("\nCÓ ĐỌC ĐƯỢC NỘI DUNG KHÔNG (tìm chuỗi rõ trong toàn bộ byte của pcap):")
    tim = {c.decode(): (c in tho) for c in CHUOI_RO}
    for c, co in tim.items():
        print(f"  {c!r:16} {'CÓ (lộ!)' if co else 'không thấy'}")
    mk = {}
    if bi_mat:
        tk = json.loads(Path(bi_mat).read_text(encoding="utf-8"))["tai_khoan"]
        for ten, v in tk.items():
            mk[ten] = v["mat_khau"].encode() in tho
        print("  mật khẩu MQTT của từng tài khoản (chỉ in có/không): " +
              ", ".join(f"{t}: {'CÓ (lộ!)' if c else 'không thấy'}" for t, c in mk.items()))
    if ra_json:
        Path(ra_json).write_text(json.dumps({
            "tep": Path(p).name, "so_goi": len(goi),
            "luong": [{"client": f"{c}:{cp}", "broker": f"{s}:{sp}", "goi": l["goi"], "byte": l["byte"],
                       "phien_ban": l["xuong"].get("phien_ban"), "bo_ma": l["xuong"].get("bo_ma")}
                      for (c, cp, s, sp), l in luong.items()],
            "hang": [{"so": so, "t": round(t, 3), "nguon": a1, "dich": a2, "dai": n, "info": info}
                     for so, t, a1, a2, n, info in hang],
            "chuoi_ro": tim, "mat_khau_lo": mk,
        }, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
