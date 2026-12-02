"""Bắt gói TCP cổng 8883 trong network namespace của broker, ghi pcap (Ethernet) — thay tcpdump khi máy không có.

Chạy TRONG một container dùng chung mạng với broker (kiem-thu/bat-goi-esp32.mjs gọi):
  docker run --rm --network container:khoacua-broker --cap-add NET_RAW -v <thư mục>:/ra \
      --entrypoint python3 ghcr.io/davidmonterocrespo24/velxio:master /ra/bat-goi.py /ra/esp32.pcap 240
Dừng khi hết số giây, hoặc sớm hơn khi có file /ra/dung. Chỉ dùng thư viện chuẩn (socket AF_PACKET).
Ghi NGUYÊN gói (không che gì): nội dung MQTT đi trong TLS nên pcap không có mật khẩu dạng rõ — bat-goi-esp32.mjs
kiểm lại điều đó sau khi bắt (không in mật khẩu).
"""
import os
import socket
import struct
import sys
import time

ra, giay = sys.argv[1], float(sys.argv[2])
CONG = int(os.environ.get("CONG", "8883"))
dung = os.path.join(os.path.dirname(ra), "dung")
if os.path.exists(dung):
    os.remove(dung)

s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(3))   # ETH_P_ALL: cả gói vào lẫn ra
s.bind(("eth0", 0))
s.settimeout(0.3)
f = open(ra, "wb")
f.write(struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 65535, 1))   # pcap cổ điển, linktype 1 = Ethernet
het = time.time() + giay
n = 0
print(f"bat goi tcp/{CONG} tren eth0 toi da {giay:.0f} s -> {ra}", flush=True)
while time.time() < het and not os.path.exists(dung):
    try:
        d, _ = s.recvfrom(65535)
    except socket.timeout:
        continue
    if len(d) < 34 or d[12:14] != b"\x08\x00" or d[23] != 6:           # IPv4 + TCP
        continue
    ihl = (d[14] & 15) * 4
    sp, dp = struct.unpack(">HH", d[14 + ihl:18 + ihl])
    if CONG not in (sp, dp):
        continue
    t = time.time()
    f.write(struct.pack("<IIII", int(t), int((t % 1) * 1e6), len(d), len(d)))
    f.write(d)
    n += 1
    if n % 50 == 0:
        f.flush()
f.close()
print(f"xong: {n} goi", flush=True)
