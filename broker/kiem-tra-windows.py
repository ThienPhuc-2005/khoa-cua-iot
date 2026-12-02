"""Kiểm broker khóa cửa TỪ PHÍA WINDOWS — nơi server Node, nghe.py... thật sự chạy.

Broker chạy trong Docker của WSL, publish 8883 ra 127.0.0.1 của WSL; WSL chuyển cổng đó sang 127.0.0.1
của Windows (chỉ IPv4 — vì vậy luôn dùng 127.0.0.1, không dùng "localhost").

Chạy:   python khoa-cua/broker/kiem-tra-windows.py
        (trước đó: chay-broker.sh đang chạy; cần paho-mqtt 2.x; node + dashboard/node_modules thì có thêm ca W06)
Ghi bằng chứng: python khoa-cua/broker/kiem-tra-windows.py >> khoa-cua/bao-mat/bang-chung/broker-kiem-tra.txt

Mỗi ca in PASS / FAIL / SKIP + bằng chứng. Không in mật khẩu. Mã thoát 0 nếu không có FAIL.
"""
import datetime
import json
import os
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

import paho.mqtt
import paho.mqtt.client as mqtt

KHOA_CUA = Path(__file__).resolve().parent.parent
BI_MAT = KHOA_CUA / "bi-mat"
CA = BI_MAT / "ca.crt"
DASHBOARD = KHOA_CUA / "dashboard"
MAY = "127.0.0.1"
CONG_TLS = 8883

with open(BI_MAT / "tai-khoan.json", encoding="utf-8") as f:
    _TK = json.load(f)
NHA = _TK["nha"]
G = f"khoacua/{NHA}"


def mat_khau(ten: str) -> str:
    return _TK["tai_khoan"][ten]["mat_khau"]


dem = {"PASS": 0, "FAIL": 0, "SKIP": 0}
truot: list[str] = []


def ghi(ma: str, kq: str, mo_ta: str, *bang_chung: str) -> None:
    dem[kq] += 1
    if kq == "FAIL":
        truot.append(ma)
    print(f"{ma:<6} {kq:<4} {mo_ta}")
    for dong in bang_chung:
        print(f"              | {dong}")
    sys.stdout.flush()


def noi(ten: str, mk: str, ca: Path = CA, cho: float = 15.0):
    """Nối paho (MQTT v5) qua TLS tới 127.0.0.1:8883. Trả (client, kq) với kq = {rc, loi, tls}."""
    kq = {"rc": None, "loi": None, "tls": ""}
    xong = threading.Event()
    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"kt-win-{ten}-{os.getpid()}",
                    protocol=mqtt.MQTTv5)
    c.username_pw_set(ten, mk)
    c.tls_set(ca_certs=str(ca))          # kiểm chứng chỉ server + tên/IP trong SAN (check_hostname)

    def khi_noi(_c, _u, _flags, rc, _props):
        kq["rc"] = rc
        xong.set()

    c.on_connect = khi_noi
    try:
        c.connect(MAY, CONG_TLS, keepalive=30)
    except Exception as e:               # lỗi bắt tay TLS / không nối được: ném ra ngay ở connect()
        kq["loi"] = e
        return c, kq
    s = c.socket()
    if isinstance(s, ssl.SSLSocket):
        kq["tls"] = f"{s.version()} {s.cipher()[0]}"
    c.loop_start()
    xong.wait(cho)
    return c, kq


def dong(c) -> None:
    try:
        c.disconnect()
        c.loop_stop()
    except Exception:
        pass


def thu_tcp(may: str, cong: int) -> str:
    try:
        with socket.create_connection((may, cong), timeout=3):
            return "MO"
    except ConnectionRefusedError:
        return "dong (bi tu choi)"
    except (TimeoutError, socket.timeout):
        return "dong (het gio)"
    except OSError as e:
        return f"dong ({type(e).__name__})"


def tao_ca_tam(thu_muc: Path) -> Path | None:
    """CA tự ký dùng một lần (không phải CA của nhóm). Không có thư viện cryptography thì trả None."""
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.x509.oid import NameOID
    except ImportError:
        return None
    khoa_rieng = ec.generate_private_key(ec.SECP256R1())
    ten = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "CA tam - khong phai CA nhom")])
    bay_gio = datetime.datetime.now(datetime.timezone.utc)
    cc = (x509.CertificateBuilder().subject_name(ten).issuer_name(ten)
          .public_key(khoa_rieng.public_key()).serial_number(x509.random_serial_number())
          .not_valid_before(bay_gio - datetime.timedelta(minutes=5))
          .not_valid_after(bay_gio + datetime.timedelta(days=1))
          .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
          .sign(khoa_rieng, hashes.SHA256()))
    p = thu_muc / "ca-tam.crt"
    p.write_bytes(cc.public_bytes(serialization.Encoding.PEM))
    return p


def main() -> int:
    print()
    print(f"Kiem tra tu Windows - {datetime.datetime.now().astimezone():%Y-%m-%d %H:%M:%S %z}")
    print(f"Python {sys.version.split()[0]}, paho-mqtt {getattr(paho.mqtt, '__version__', '?')}"
          f", broker {MAY}:{CONG_TLS}, nha={NHA}")

    print("\n== W. Tu Windows toi 127.0.0.1:8883")

    # W01: tài khoản may-chu (cổng server) qua TLS với ca.crt của nhóm
    c, kq = noi("may-chu", mat_khau("may-chu"))
    rc = kq["rc"]
    ok = kq["loi"] is None and rc is not None and not rc.is_failure
    ghi("W01", "PASS" if ok else "FAIL", "paho + ca.crt + tai khoan may-chu -> noi duoc",
        f"CONNACK: {rc if rc is not None else kq['loi']!r}; {kq['tls']}")

    # W02: đi trọn đường từ Windows: cua-gia ghi nhatky, may-chu nhận
    nhan: list[str] = []
    da_nhan = threading.Event()
    ma = f"kt-win-{int(time.time())}"
    if ok:
        def khi_tin(_c, _u, tin):
            nhan.append(f"{tin.topic} {tin.payload.decode(errors='replace')}")
            if ma in nhan[-1]:
                da_nhan.set()
        c.on_message = khi_tin
        c.subscribe(f"{G}/cua-gia/nhatky", qos=1)
        time.sleep(1.0)
        c2, kq2 = noi("cua-gia", mat_khau("cua-gia"))
        if kq2["loi"] is None and kq2["rc"] is not None and not kq2["rc"].is_failure:
            c2.publish(f"{G}/cua-gia/nhatky", f"kiem-tra-broker {ma}", qos=1).wait_for_publish(10)
        dong(c2)
        da_nhan.wait(10)
    ghi("W02", "PASS" if da_nhan.is_set() else "FAIL",
        "Tu Windows: cua-gia ghi nhatky qua TLS, may-chu nhan duoc",
        f"may-chu nhan {sum(ma in t for t in nhan)} tin '{G}/cua-gia/nhatky kiem-tra-broker {ma}'")
    dong(c)

    # W03: sai mật khẩu
    c, kq = noi("may-chu", "sai-mat-khau-" + os.urandom(6).hex())
    rc = kq["rc"]
    ok = rc is not None and getattr(rc, "value", None) == 135
    ghi("W03", "PASS" if ok else "FAIL", "Sai mat khau tu Windows -> bi tu choi",
        f"CONNACK: {getattr(rc, 'value', rc)} {rc if rc is not None else kq['loi']!r}")
    dong(c)

    # W04: client tin một CA khác
    with tempfile.TemporaryDirectory() as tam:
        ca_tam = tao_ca_tam(Path(tam))
        if ca_tam is not None:
            c, kq = noi("may-chu", mat_khau("may-chu"), ca=ca_tam)
            loi = kq["loi"]
            ok = isinstance(loi, ssl.SSLCertVerificationError)
            ghi("W04", "PASS" if ok else "FAIL", "Client tin mot CA tam khac (tu tao) -> khong bat tay duoc",
                f"{type(loi).__name__ if loi else 'khong loi'}: {getattr(loi, 'verify_message', loi)}"
                f"; CONNACK: {kq['rc']}")
            dong(c)
        else:
            # Không có cryptography: dùng kho CA của Windows — cũng là "CA khác", không chứa CA nhóm.
            try:
                ctx = ssl.create_default_context()
                with socket.create_connection((MAY, CONG_TLS), timeout=5) as s:
                    with ctx.wrap_socket(s, server_hostname=MAY):
                        pass
                ghi("W04", "FAIL", "Client dung kho CA cua Windows -> le ra phai bi tu choi", "bat tay thanh cong (!)")
            except ssl.SSLCertVerificationError as e:
                ghi("W04", "PASS", "Client dung kho CA cua Windows (khong co CA nhom) -> khong bat tay duoc",
                    f"SSLCertVerificationError: {e.verify_message}")

    # W05: tên máy không có trong SAN (nối đúng 127.0.0.1 nhưng đòi tên khác)
    try:
        ctx = ssl.create_default_context(cafile=str(CA))
        with socket.create_connection((MAY, CONG_TLS), timeout=5) as s:
            with ctx.wrap_socket(s, server_hostname="khoacua-sai.example"):
                pass
        ghi("W05", "FAIL", "Ten may khong co trong SAN -> le ra phai bi tu choi", "bat tay thanh cong (!)")
    except ssl.SSLCertVerificationError as e:
        ghi("W05", "PASS", "Ten may khong co trong SAN (khoacua-sai.example) -> tu choi",
            f"SSLCertVerificationError: {e.verify_message}")

    # W06: client Node mqtt.js (thư viện server dashboard dùng)
    node = shutil.which("node")
    if node and (DASHBOARD / "node_modules" / "mqtt").is_dir():
        js = r"""
const req = require('module').createRequire(process.env.KC_DASHBOARD + '/package.json');
const mqtt = req('mqtt');
const fs = require('fs');
const c = mqtt.connect('mqtts://127.0.0.1:8883', {
  ca: fs.readFileSync(process.env.KC_CA), username: 'may-chu', password: process.env.KC_MK,
  protocolVersion: 5, connectTimeout: 30000, reconnectPeriod: 0, clientId: 'kt-node-' + process.pid,
  rejectUnauthorized: true,
});
c.on('connect', () => {
  const s = c.stream;
  console.log('OK ' + (s.getProtocol ? s.getProtocol() : '') + ' ' + (s.getCipher ? s.getCipher().name : ''));
  c.end(true); process.exit(0);
});
c.on('error', (e) => { console.log('LOI ' + e.message); process.exit(1); });
setTimeout(() => { console.log('LOI het gio'); process.exit(2); }, 35000);
"""
        moi_truong = dict(os.environ, KC_DASHBOARD=str(DASHBOARD), KC_CA=str(CA), KC_MK=mat_khau("may-chu"))
        r = subprocess.run([node, "-"], input=js, text=True, capture_output=True, env=moi_truong,
                           cwd=str(DASHBOARD), timeout=60)
        ra = (r.stdout + r.stderr).strip().splitlines()
        ghi("W06", "PASS" if r.returncode == 0 and ra and ra[0].startswith("OK") else "FAIL",
            "Node mqtt.js (thu vien cua server dashboard) + ca.crt + may-chu -> noi duoc",
            ra[0] if ra else f"ma thoat {r.returncode}")
    else:
        ghi("W06", "SKIP", "Khong co node hoac dashboard/node_modules/mqtt")

    print("\n== W. Cong khong duoc lo ra ngoai")
    t = thu_tcp(MAY, 1883)
    ghi("W07", "PASS" if t.startswith("dong") else "FAIL", "127.0.0.1:1883 tu Windows -> khong noi duoc",
        f"127.0.0.1:1883 {t}")

    ip_wsl = ""
    try:
        ra = subprocess.run(["wsl", "-d", "Ubuntu", "--", "hostname", "-I"], capture_output=True,
                            text=True, timeout=30).stdout.split()
        ip_wsl = ra[0] if ra else ""
    except Exception:
        pass
    if ip_wsl:
        t1, t2 = thu_tcp(ip_wsl, 8883), thu_tcp(ip_wsl, 1883)
        ghi("W08", "PASS" if t1.startswith("dong") and t2.startswith("dong") else "FAIL",
            f"IP mang WSL ({ip_wsl}) cong 8883 va 1883 tu Windows -> deu dong (chi mo tren loopback)",
            f"{ip_wsl}:8883 {t1} | {ip_wsl}:1883 {t2}")
    else:
        ghi("W08", "SKIP", "Khong lay duoc IP cua WSL")

    # W09: Velxio (trình mô phỏng, cổng 3080, không xác thực) chỉ publish ra 127.0.0.1 của WSL (rủi ro 21):
    # Windows vào được qua loopback (wslrelay) nhưng KHÔNG qua IP mạng WSL.
    v_lo = thu_tcp(MAY, 3080)
    if not v_lo.startswith("MO"):
        ghi("W09", "SKIP", "Velxio khong chay (127.0.0.1:3080 dong) - bo qua", f"127.0.0.1:3080 {v_lo}")
    elif ip_wsl:
        v_wsl = thu_tcp(ip_wsl, 3080)
        ghi("W09", "PASS" if v_wsl.startswith("dong") else "FAIL",
            f"Velxio 3080: 127.0.0.1 mo (doi chung), IP mang WSL ({ip_wsl}) dong -> chi nghe loopback",
            f"127.0.0.1:3080 {v_lo} | {ip_wsl}:3080 {v_wsl}")
    else:
        ghi("W09", "SKIP", "Khong lay duoc IP cua WSL")

    print(f"\n== Tong ket (Windows): {dem['PASS']} PASS, {dem['FAIL']} FAIL, {dem['SKIP']} SKIP")
    if truot:
        print("Ca truot: " + " ".join(truot))
    return 1 if truot else 0


if __name__ == "__main__":
    # Ghi nối vào tệp bằng chứng (UTF-8) cùng với phần WSL -> không để Windows đổi sang cp1252.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
