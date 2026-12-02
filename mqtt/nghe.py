"""Nghe mọi tin MQTT của khóa cửa và in ra cho dễ đọc. Gửi lệnh từ xa.

Cài:   pip install paho-mqtt
Nghe:  python nghe.py                       (mặc định khoacua/nhom3-a7f2/#)
       python nghe.py khoacua/+/+/canhbao   (chỉ cảnh báo, mọi nhà mọi cửa)
Lệnh:  python nghe.py --lenh mo             (gửi 1 lệnh rồi chờ phản hồi tối đa 10 giây)
       python nghe.py --lenh huy_khoa_tam
       python nghe.py --lenh trang_thai
       python nghe.py --lenh mo --cua cua-sau   (cửa khác, vd thiết bị giả thứ 2)

Thiết kế topic + định dạng: README.md cùng thư mục.
"""
import argparse
import json
import secrets
import sys
import time
from datetime import datetime

import paho.mqtt.client as mqtt

import cau_hinh as ch

sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)


def gio(t):
    return datetime.fromtimestamp(t).strftime("%H:%M:%S") if t else "--:--:--"


stt_cuoi: dict[str, tuple[int, int]] = {}   # cửa -> (boot, stt) của tin nhật ký gần nhất


def kiem_thieu_tin(cua: str, tin: dict):
    """(boot, stt) phải liên tục trong một lần khởi động — nhảy cóc là mất tin (QoS 0, hàng đợi đầy)."""
    boot, stt = tin.get("boot"), tin.get("stt")
    if not isinstance(boot, int) or not isinstance(stt, int):
        return                                   # tin sai dạng: in_tin đã báo, không đoán bừa
    cu = stt_cuoi.get(cua)
    if cu and cu[0] == boot and stt > cu[1] + 1:
        thieu = f"{cu[1] + 1}" if stt == cu[1] + 2 else f"{cu[1] + 1}..{stt - 1}"
        print(f"?? THIEU TIN nhat ky: boot {boot} stt {thieu}")
    stt_cuoi[cua] = (boot, stt)


def in_tin(topic: str, du_lieu: bytes, giu_lai: bool):
    phan = topic.split("/")
    kenh = phan[-1]
    cua = f"[{phan[2]}] " if len(phan) == 4 and phan[2] != ch.CUA else ""   # chỉ ghi tên khi không phải cửa chính
    nhan = "(giu lai) " if giu_lai else ""
    try:
        tin = json.loads(du_lieu) if du_lieu else None
    except json.JSONDecodeError:
        tin = du_lieu.decode(errors="replace")
    if kenh in ("nhatky", "canhbao") and isinstance(tin, dict):
        dau = "!!" if kenh == "canhbao" else "  "
        if kenh == "nhatky" and len(phan) == 4:
            kiem_thieu_tin(phan[2], tin)
        # Công cụ này để soi cả tin SAI -> thiếu trường / sai kiểu thì vẫn in, đánh dấu "??", không được chết
        thieu = [k for k in ("boot", "stt", "su_kien", "sai") if k not in tin]
        t = tin.get("t")
        gio_in = gio(t) if isinstance(t, (int, float)) and not isinstance(t, bool) else "--:--:--"
        canh = f"  ?? THIEU {', '.join(thieu)}" if thieu else ""
        print(f"{dau} {cua}{gio_in} #{tin.get('boot')}.{str(tin.get('stt')):<3} {str(tin.get('su_kien')):<13}"
              f" {str(tin.get('cach', '')):<8} {str(tin.get('ma', '')):<12} {tin.get('lydo', '')}"
              f" (sai {tin.get('sai')}){canh}")
    else:
        noi_dung = json.dumps(tin, ensure_ascii=False) if isinstance(tin, dict) else repr(tin)
        print(f"   {cua}[{kenh}] {nhan}{noi_dung}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("topic", nargs="?", default=f"khoacua/{ch.NHA}/#")
    ap.add_argument("--cua", default=ch.CUA, help="cửa nhận lệnh (mặc định cua-chinh)")
    ap.add_argument("--lenh", help="mo | trang_thai | huy_khoa_tam")
    ap.add_argument("--cho", type=float, default=10, help="giây chờ phản hồi khi gửi lệnh")
    a = ap.parse_args()
    goc = ch.goc(cua=a.cua)

    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"nghe-{secrets.token_hex(4)}")
    id_lenh = secrets.token_hex(3)
    xong = {"ok": False}

    def khi_noi(c, _u, _f, rc, _p):
        if a.lenh:
            c.subscribe(f"{goc}/phanhoi", qos=1)
            c.publish(f"{goc}/lenh", json.dumps({"id": id_lenh, "lenh": a.lenh}), qos=1)  # KHÔNG retain
            print(f"-> lenh {a.lenh} (id {id_lenh})")
        else:
            c.subscribe(a.topic, qos=1)
            print(f"Dang nghe {a.topic} tren {ch.MAY} (Ctrl+C de dung)")

    def khi_co_tin(c, _u, m):
        if a.lenh:
            try:
                tin = json.loads(m.payload)
            except json.JSONDecodeError:
                return
            if tin.get("id") == id_lenh:
                print(f"<- phanhoi {tin}")
                xong["ok"] = True
        else:
            try:
                in_tin(m.topic, m.payload, m.retain)
            except Exception as loi:                 # lưới an toàn: một tin lạ không được làm chết công cụ
                print(f"?? Khong in duoc tin {m.topic}: {loi!r} — noi dung {m.payload[:200]!r}")

    c.on_connect = khi_noi
    c.on_message = khi_co_tin
    c.connect(ch.may_ipv4(), ch.CONG, keepalive=30)
    if a.lenh:
        c.loop_start()
        het = time.time() + a.cho
        while not xong["ok"] and time.time() < het:
            time.sleep(0.1)
        c.loop_stop()
        if not xong["ok"]:
            sys.exit("Cua khong tra loi (ESP32 chua noi MQTT?)")
    else:
        try:
            c.loop_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
