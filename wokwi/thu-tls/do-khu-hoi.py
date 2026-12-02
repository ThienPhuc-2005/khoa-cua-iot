"""Phía server của phép thử TLS: nghe tin thử của ESP32 (Velxio) qua broker riêng, gửi lệnh đo khứ hồi.

Nối 127.0.0.1:8883 (TLS, kiểm chứng chỉ bằng khoa-cua/bi-mat/ca.crt) bằng tài khoản may-chu — đúng vai
server thật: đọc khoacua/<nha>/#, ghi khoacua/<nha>/+/lenh.
  1. In mọi tin nhatky "thu-tls" mà sketch gửi ở các lần thử (kênh, thời gian bắt tay, heap).
  2. Khi sketch vào pha giữ kết nối (tin nhatky lan=0), gửi N lệnh "ping" (QoS 1) lần lượt, đo từ lúc
     gửi tới lúc nhận phanhoi cùng id = khứ hồi server -> broker -> ESP32 -> broker -> server.
  3. Gửi "ket_thuc" để sketch in tổng kết, rồi in trung vị / p95.

Cách dùng: python do-khu-hoi.py [--so-lan 20] [--cua cua-chinh] [--giay 600] [--ra ket-qua.json]
Chạy TRƯỚC hoặc cùng lúc với: python ../chay-velxio.py thu-tls --cho "KET THUC" --giay 600
Không in mật khẩu.
"""
import argparse
import json
import math
import os
import statistics
import sys
import threading
import time
from pathlib import Path

import paho.mqtt.client as mqtt

BI_MAT = Path(__file__).resolve().parent.parent.parent / "bi-mat"


def phan_vi(day: list[float], p: float) -> float:
    """Phân vị kiểu "nearest rank": giá trị thứ ceil(p% * n) sau khi xếp tăng (n = 20 -> p95 là giá trị thứ 19)."""
    s = sorted(day)
    return s[max(0, min(len(s) - 1, math.ceil(p / 100 * len(s)) - 1))]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--so-lan", type=int, default=20, help="số lệnh ping (mặc định 20)")
    ap.add_argument("--cua", default="cua-chinh", help="cửa cần đo (mặc định cua-chinh)")
    ap.add_argument("--giay", type=float, default=600, help="chờ tối đa (mặc định 600 s)")
    ap.add_argument("--cach", type=float, default=0.5, help="nghỉ giữa 2 lệnh, giây (mặc định 0.5)")
    ap.add_argument("--ra", help="ghi kết quả JSON ra file")
    a = ap.parse_args()

    tk = json.loads((BI_MAT / "tai-khoan.json").read_text(encoding="utf-8"))
    nha = tk["nha"]
    goc = f"khoacua/{nha}/{a.cua}"
    t0 = time.monotonic()

    def ghi(chu: str) -> None:
        print(f"[{time.monotonic() - t0:8.3f}] [server] {chu}", flush=True)

    san_sang = threading.Event()
    da_noi = threading.Event()
    cho_phan_hoi: dict[str, float] = {}           # id -> lúc gửi
    khu_hoi: dict[str, float] = {}                # id -> ms
    tin_thu: list[dict] = []
    phan_hoi_cuoi = threading.Event()
    khoa = threading.Lock()
    moi_phan_hoi = threading.Condition(khoa)

    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"do-khu-hoi-{os.getpid()}",
                    protocol=mqtt.MQTTv311)
    c.username_pw_set("may-chu", tk["tai_khoan"]["may-chu"]["mat_khau"])
    c.tls_set(ca_certs=str(BI_MAT / "ca.crt"))     # kiểm chứng chỉ + IP 127.0.0.1 trong SAN

    def khi_noi(_c, _u, _f, rc, _p):
        so = c.socket()
        ghi(f"nối broker 127.0.0.1:8883: {rc} ({so.version() if hasattr(so, 'version') else '?'})")
        if not rc.is_failure:
            c.subscribe([(f"{goc}/nhatky", 1), (f"{goc}/phanhoi", 1)])
            da_noi.set()

    def khi_tin(_c, _u, tin):
        bay_gio = time.perf_counter()
        try:
            d = json.loads(tin.payload.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            ghi(f"{tin.topic}: (không phải JSON) {tin.payload[:80]!r}")
            return
        if tin.topic.endswith("/nhatky") and d.get("loai") == "thu-tls":
            tin_thu.append(d)
            ghi(f"nhatky thu-tls: kenh={d.get('kenh')} lan={d.get('lan')} tcp={d.get('tcp_ms')} ms "
                f"tls={d.get('tls_ms')} ms mqtt={d.get('mqtt_ms')} ms heap={d.get('heap')} stack_con={d.get('stack_con')}")
            if d.get("lan") == 0:
                san_sang.set()
        elif tin.topic.endswith("/phanhoi"):
            with khoa:
                gui_luc = cho_phan_hoi.pop(d.get("id", ""), None)
                if gui_luc is not None:
                    khu_hoi[d["id"]] = (bay_gio - gui_luc) * 1000
                    moi_phan_hoi.notify_all()
            if d.get("lenh") == "ket_thuc":
                phan_hoi_cuoi.set()

    c.on_connect, c.on_message = khi_noi, khi_tin
    c.connect("127.0.0.1", 8883, keepalive=30)
    c.loop_start()
    if not da_noi.wait(15):
        ghi("KHÔNG nối được broker (đã chạy broker/chay-broker.sh chưa?)")
        return 4
    ghi(f"nghe {goc}/nhatky + /phanhoi; chờ ESP32 vào pha giữ kết nối (tối đa {a.giay:.0f} s)")
    if not san_sang.wait(a.giay):
        ghi("hết giờ mà ESP32 chưa vào pha giữ kết nối")
        c.loop_stop()
        return 3

    time.sleep(1.0)                               # cho sketch in xong "SAN SANG NHAN LENH"
    for k in range(1, a.so_lan + 1):
        ma = f"p{k:02d}{os.urandom(2).hex()}"
        with khoa:
            cho_phan_hoi[ma] = time.perf_counter()
        c.publish(f"{goc}/lenh", json.dumps({"id": ma, "lenh": "ping"}, separators=(",", ":")), qos=1)
        with khoa:
            moi_phan_hoi.wait_for(lambda: ma in khu_hoi, timeout=10)
            ms = khu_hoi.get(ma)
            cho_phan_hoi.pop(ma, None)
        ghi(f"ping {k}/{a.so_lan} id={ma}: " + (f"{ms:.1f} ms" if ms is not None else "KHÔNG trả lời trong 10 s"))
        time.sleep(a.cach)

    c.publish(f"{goc}/lenh", json.dumps({"id": "ketthuc", "lenh": "ket_thuc"}, separators=(",", ":")), qos=1)
    phan_hoi_cuoi.wait(15)
    c.loop_stop()
    c.disconnect()

    day = list(khu_hoi.values())
    kq = {"cua": a.cua, "gui": a.so_lan, "nhan": len(day), "tin_thu": tin_thu}
    if day:
        kq.update(min_ms=round(min(day), 1), trung_vi_ms=round(statistics.median(day), 1),
                  p95_ms=round(phan_vi(day, 95), 1), max_ms=round(max(day), 1),
                  tb_ms=round(statistics.fmean(day), 1))
        ghi(f"KHỨ HỒI n={len(day)}/{a.so_lan}: min {kq['min_ms']} | trung vị {kq['trung_vi_ms']} | "
            f"p95 {kq['p95_ms']} | max {kq['max_ms']} | TB {kq['tb_ms']} ms")
    else:
        ghi("không đo được khứ hồi nào")
    if a.ra:
        Path(a.ra).write_text(json.dumps(kq, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if day else 3


if __name__ == "__main__":
    sys.exit(main())
