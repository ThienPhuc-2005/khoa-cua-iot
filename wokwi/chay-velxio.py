"""Chạy một bài trên Velxio KHÔNG cần trình duyệt: biên dịch -> chạy ESP32 ảo -> in Serial ra màn hình.

Velxio (tự host, http://127.0.0.1:3080) có 2 cửa mà giao diện web dùng, script này gọi thẳng:
  1. Biên dịch:  POST /api/compile/start {files, board_fqbn}  -> job_id
                 GET  /api/compile/status/<job_id>             -> result.binary_content (ảnh flash, base64)
  2. Mô phỏng:   WebSocket /api/simulation/ws/<client_id>
                 gửi {"type":"start_esp32","data":{"board":"esp32","firmware_b64":...,"wifi_enabled":...}}
                 nhận {"type":"serial_output","data":{"data":"...","uart":0}} (+ system / error / gpio_change)
                 gửi {"type":"esp32_gpio_in","data":{"pin":32,"state":0}}      (nút nhấn: 0 = nhấn xuống GND)
                 gửi {"type":"esp32_serial_input","data":{"bytes":[...],"uart":0}}
     ĐÓNG WebSocket là Velxio dừng ESP32 (backend/app/api/routes/simulation.py) — script giữ socket tới hết.
     Nhận {"type":"gpio_pull","data":{"pin":32,"pull":1}} (firmware bật INPUT_PULLUP) thì gửi lại mức 1 cho
     chân đó, như giao diện web: QEMU không giả lập điện trở kéo, chân chưa ai đặt đọc ra 0.

Cách dùng (đứng ở đâu cũng được):
  python chay-velxio.py thu-tls --cho "KET THUC" --giay 300
  python chay-velxio.py bai-1-nut-relay --giay 20 --kich-ban kb.json --log ra.txt
  python chay-velxio.py ../firmware-ban-nop --chi-bien-dich
Bài = tên thư mục trong wokwi/ hoặc đường dẫn bất kỳ; sketch được chuyển qua sang-velxio.py y như zip
(thêm #define VELXIO, chép cau-hinh.h vào, chèn tác vụ chép nút nếu mạch có chip tự viết).

Kịch bản (--kich-ban file.json): danh sách bước chạy lần lượt, mỗi bước có thể có:
  "cho": "regex"   chờ Serial (UART0) khớp regex, tính từ chỗ khớp của bước trước; "han": giây (mặc định 60)
  "doi": giây      chờ thêm rồi mới làm
  "nut": 32        nhấn nút ở GPIO 32 (đưa 0 rồi 1 sau "giu_ms", mặc định 200 ms)
  "gpio": [pin, muc]  đặt mức chân
  "serial": "ds\\n"  gõ vào Serial (UART0; "uart": 2 để gửi UART khác)
  "ghi": "chu thich" in ra log
Ví dụ: [{"cho": "San sang"}, {"doi": 1, "nut": 32}, {"cho": "\\\\[MO\\\\]", "han": 5}, {"serial": "ds\\n"}]

CHIP TỰ VIẾT (RC522 qua SPI, AS608 qua UART — ../chip-tu-viet/): runner cắm chip y như giao diện Velxio làm
(đọc từ bundle frontend + backend/app/services/esp32_worker.py, bản 2026-10):
  1. biên dịch chip.c -> WASM: POST /api/compile-chip/ {source, chip_json} -> wasm_base64;
  2. start_esp32 gửi kèm mỗi chip một bản ghi `sensors[]`:
       {sensor_type: "custom-chip", pin: 4096+i, wasm_b64, attrs, pin_map: {chân chip: GPIO}, component_id, nets: []}
     pin_map suy từ dây trong diagram (chân chip nối thẳng vào esp32:<số>), như giao diện;
  3. `bus_map.uart` cho chip có chân RX/TX (AS608): {owner = id phần tử, rx_uart, tx_uart, rx_pin, tx_pin} —
     worker chỉ cho chip UART nghe/nói khi map có tên nó (uart_bus_table.py, F6). Chip SPI (RC522) tự khai
     chân chọn chip qua vx_spi_attach nên không cần mục `bus_map.spi`;
  4. `bus_map.spi = [{sinks: {all: false, cs: []}}]`: không ai vẽ màn ở đây, nên worker khỏi chuyển từng byte
     SPI của màn TFT về (trên giao diện màn ILI9341 là "sink"). --chuyen-spi để giữ như giao diện.
Nút "DAT THE"/"NGON" của chip đi vòng qua firmware (bẫy 4): kịch bản nhấn GPIO NÚT (vd 33), tác vụ chepNut do
sang-velxio.py chèn chép mức sang GPIO gương mà chip theo dõi. Runner tự đặt mức nghỉ 1 cho mọi chân nối nút
trong diagram ngay khi bật (chân 34-39 không có điện trở kéo, không đặt thì đọc 0 = nút đang nhấn mãi).
--khong-chip: chạy firmware trần như trước (chip "không cắm"). --chip-attr rfid1.uid2=11:22:33:44 đổi thuộc tính.

ĐIỀU KHIỂN TỪ CHƯƠNG TRÌNH KHÁC (--dieu-khien CỔNG, chỉ nghe 127.0.0.1): script kiểm thử phía server vừa lái
nút/Serial vừa đọc Serial trong lúc ESP32 chạy, không phải đoán thời gian:
  GET  /trang-thai           {"pha": "bien_dich"|"chay"|"xong", "giay", "so_lan_reboot", "den"}
  GET  /serial?tu=N          {"den": M, "chu": Serial UART0 từ ký tự N tới M (đã bỏ dòng nhiễu)}
  POST /buoc   {bước}        một bước (hoặc danh sách) cùng dạng kịch bản; bước "cho" đợi regex tính từ "tu"
                             (mặc định 0) và trả {"khop": true, "vi_tri", "chu"} hoặc {"khop": false}
  POST /dung                 dừng ESP32 rồi thoát (mã 0)
Chống trang web lạ (CSRF / DNS rebinding) gửi lệnh vào ESP32 ảo: trả 403 khi Host khác 127.0.0.1:CỔNG /
localhost:CỔNG, khi có header Origin (trình duyệt luôn gửi với POST), hoặc POST không có Content-Type
application/json. Script gọi cổng này phải gửi đúng như api.mjs / thu-dau-cuoi.ts (Node fetch không gửi Origin).

Mã thoát: 0 xong (hoặc thấy --cho) | 2 biên dịch lỗi | 3 hết giờ mà chưa thấy --cho | 4 lỗi kết nối Velxio.
"""
import argparse
import base64
import hashlib
import http.client
import http.server
import importlib.util
import json
import os
import queue
import re
import socket
import struct
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

DAY = Path(__file__).resolve().parent
THU_MUC_CHIP = DAY.parent / "chip-tu-viet"
GUID_WS = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
# Chân UART mặc định (IO_MUX) của ESP32. Worker hỏi ma trận GPIO trước (firmware có thể đưa UART ra chân
# bất kỳ); bảng này chỉ là câu trả lời dự phòng của "tab" khi ma trận không nói gì.
UART_TX_MAC_DINH = {1: 0, 10: 1, 17: 2}     # GPIO -> UART có chân TX ở đó
UART_RX_MAC_DINH = {3: 0, 9: 1, 16: 2}      # GPIO -> UART có chân RX ở đó
PIN_CHIP_DAU = 4096                          # giao diện đánh khóa bản ghi chip từ 4096 (E9() trong bundle)
# Dòng nhiễu Velxio in liên tục khi có WiFi (QEMU không giả lập xung clock PHY) — ẩn mặc định, --giu-het để xem
NHIEU_VELXIO = r"(?:\x1b\[[0-9;]*m)*W \(\d+\) periph_ctrl: phy module clock bits[^\x1b\n]*(?:\x1b\[[0-9;]*m)*"


def nap_sang_velxio():
    """sang-velxio.py có dấu '-' trong tên -> nạp bằng importlib."""
    spec = importlib.util.spec_from_file_location("sang_velxio", DAY / "sang-velxio.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ----------------------------------------------------------------------------
# WebSocket tối giản (RFC 6455, chỉ ws://) — chỉ dùng thư viện chuẩn, khỏi cài gói
# ----------------------------------------------------------------------------
class WebSocketNho:
    def __init__(self, url: str, han: float = 15):
        u = urllib.parse.urlsplit(url)
        if u.scheme != "ws":
            raise ValueError("chỉ hỗ trợ ws:// (Velxio tự host chạy http)")
        cong = u.port or 80
        self.s = socket.create_connection((u.hostname, cong), timeout=han)
        ngau_nhien = base64.b64encode(os.urandom(16)).decode()
        duong = u.path + (f"?{u.query}" if u.query else "")
        yeu_cau = (f"GET {duong} HTTP/1.1\r\nHost: {u.hostname}:{cong}\r\nUpgrade: websocket\r\n"
                   f"Connection: Upgrade\r\nSec-WebSocket-Key: {ngau_nhien}\r\nSec-WebSocket-Version: 13\r\n"
                   f"Origin: http://{u.hostname}:{cong}\r\n\r\n")
        self.s.sendall(yeu_cau.encode())
        dau = b""
        while b"\r\n\r\n" not in dau:
            manh = self.s.recv(4096)
            if not manh:
                raise ConnectionError("Velxio đóng kết nối giữa lúc bắt tay WebSocket")
            dau += manh
        dau, _, self.du = dau.partition(b"\r\n\r\n")
        dong = dau.decode("latin-1").split("\r\n")
        if " 101 " not in dong[0] + " ":
            raise ConnectionError(f"Velxio không nâng cấp WebSocket: {dong[0]}")
        mong = base64.b64encode(hashlib.sha1((ngau_nhien + GUID_WS).encode()).digest()).decode()
        tieu_de = {d.split(":", 1)[0].strip().lower(): d.split(":", 1)[1].strip() for d in dong[1:] if ":" in d}
        if tieu_de.get("sec-websocket-accept") != mong:
            raise ConnectionError("Sec-WebSocket-Accept sai")
        self.s.settimeout(None)
        self.khoa_gui = threading.Lock()
        self.dong = False

    def _doc(self, n: int) -> bytes:
        while len(self.du) < n:
            manh = self.s.recv(max(65536, n - len(self.du)))
            if not manh:
                raise ConnectionError("Velxio đóng WebSocket")
            self.du += manh
        ra, self.du = self.du[:n], self.du[n:]
        return ra

    @staticmethod
    def _xor(du_lieu: bytes, mat_na: bytes) -> bytes:
        n = len(du_lieu)
        if n == 0:
            return b""
        lap = (mat_na * (n // 4 + 1))[:n]
        return (int.from_bytes(du_lieu, "big") ^ int.from_bytes(lap, "big")).to_bytes(n, "big")

    def _gui_khung(self, ma: int, du_lieu: bytes) -> None:
        n = len(du_lieu)
        if n < 126:
            dau = struct.pack(">BB", 0x80 | ma, 0x80 | n)
        elif n < 1 << 16:
            dau = struct.pack(">BBH", 0x80 | ma, 0x80 | 126, n)
        else:
            dau = struct.pack(">BBQ", 0x80 | ma, 0x80 | 127, n)
        mat_na = os.urandom(4)            # client -> server bắt buộc che (mask)
        with self.khoa_gui:
            self.s.sendall(dau + mat_na + self._xor(du_lieu, mat_na))

    def gui(self, tin: dict) -> None:
        self._gui_khung(0x1, json.dumps(tin).encode())

    def nhan(self) -> str | None:
        """Một tin text; None khi server đóng."""
        manh = []
        while True:
            b0, b1 = self._doc(2)
            ma, n = b0 & 0x0F, b1 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._doc(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._doc(8))[0]
            mat_na = self._doc(4) if b1 & 0x80 else None
            du_lieu = self._doc(n)
            if mat_na:
                du_lieu = self._xor(du_lieu, mat_na)
            if ma == 0x8:                 # đóng
                self.dong = True
                return None
            if ma == 0x9:                 # ping -> pong
                self._gui_khung(0xA, du_lieu)
                continue
            if ma == 0xA:
                continue
            manh.append(du_lieu)
            if b0 & 0x80:
                return b"".join(manh).decode("utf-8", "replace")

    def dong_lai(self) -> None:
        try:
            self._gui_khung(0x8, struct.pack(">H", 1000))
        except OSError:
            pass
        try:
            self.s.close()
        except OSError:
            pass


# ----------------------------------------------------------------------------
# Biên dịch
# ----------------------------------------------------------------------------
def goi_json(url: str, du_lieu: dict | None = None, han: float = 30) -> dict:
    yc = urllib.request.Request(url, data=json.dumps(du_lieu).encode() if du_lieu is not None else None,
                                headers={"Content-Type": "application/json"} if du_lieu is not None else {})
    with urllib.request.urlopen(yc, timeout=han) as r:
        return json.loads(r.read().decode("utf-8"))


def bien_dich(velxio: str, sketch: str, bao, han_s: float = 900) -> dict:
    """Trả về result của Velxio (success, binary_content, has_wifi, stderr...)."""
    t0 = time.monotonic()
    job = goi_json(f"{velxio}/api/compile/start", {
        "files": [{"name": "sketch.ino", "content": sketch}],
        "board_fqbn": "esp32:esp32:esp32",
    })["job_id"]
    giai_doan_cu = None
    loi_lien = 0
    while True:
        time.sleep(1.0)
        try:
            st = goi_json(f"{velxio}/api/compile/status/{job}")
            loi_lien = 0
        except (urllib.error.URLError, ConnectionError, TimeoutError, ValueError, http.client.HTTPException) as e:
            # Velxio đang bận (nhiều người cùng biên dịch) có lúc cắt kết nối giữa chừng, hoặc trả thân cụt / không
            # phải JSON (ValueError gồm cả json.JSONDecodeError; IncompleteRead là HTTPException): hỏi lại, đừng bỏ job
            loi_lien += 1
            if loi_lien > 10:
                raise
            bao(f"hỏi trạng thái biên dịch lỗi ({e}), thử lại lần {loi_lien}")
            time.sleep(2.0)
            continue
        if st.get("stage") != giai_doan_cu:
            giai_doan_cu = st.get("stage")
            bao(f"biên dịch: {giai_doan_cu} ({time.monotonic() - t0:.0f} s)")
        if st["state"] in ("done", "error"):
            kq = st.get("result") or {"success": False, "stderr": st.get("error") or "", "stdout": st.get("stdout", "")}
            kq["_giay"] = time.monotonic() - t0
            return kq
        if time.monotonic() - t0 > han_s:
            raise TimeoutError(f"biên dịch quá {han_s:.0f} s")


# ----------------------------------------------------------------------------
# Chip tự viết: biên dịch + dựng bản ghi giống giao diện Velxio
# ----------------------------------------------------------------------------
def bien_dich_chip(velxio: str, ten: str) -> str:
    """chip-tu-viet/<ten>/<ten>.chip.c -> WASM (base64) qua /api/compile-chip/ của Velxio."""
    nguon = THU_MUC_CHIP / ten / f"{ten}.chip.c"
    mo_ta = THU_MUC_CHIP / ten / f"{ten}.chip.json"
    if not nguon.is_file() or not mo_ta.is_file():
        raise SystemExit(f"Thiếu {nguon} / {mo_ta} cho phần tử chip-{ten}")
    kq = goi_json(f"{velxio}/api/compile-chip/", {"source": nguon.read_text(encoding="utf-8"),
                                                    "chip_json": mo_ta.read_text(encoding="utf-8")}, han=300)
    if not kq.get("success") or not kq.get("wasm_base64"):
        loi = (kq.get("stderr") or kq.get("error") or "")[-1500:]
        raise SystemExit(f"Biên dịch chip {ten} lỗi:\n{loi}")
    return kq["wasm_base64"]


def chan_noi_board(so_do: dict, id_phan_tu: str, id_board: str) -> dict[str, int]:
    """{chân của phần tử: GPIO} cho mọi dây nối thẳng chân phần tử vào esp32:<số> (bỏ 3V3, GND...)."""
    ra: dict[str, int] = {}
    for day in so_do["connections"]:
        for x, y in ((day[0], day[1]), (day[1], day[0])):
            p, _, chan = x.partition(":")
            b, _, gpio = y.partition(":")
            if p == id_phan_tu and b == id_board and gpio.isdigit():
                ra[chan] = int(gpio)
    return ra


def dung_chip(velxio: str, so_do: dict, id_board: str, doi_attr: dict, bao) -> tuple[list, list]:
    """Bản ghi `sensors` (custom-chip) + mục `bus_map.uart` cho mọi chip tự viết trong sơ đồ."""
    sensors, uart = [], []
    wasm: dict[str, str] = {}
    chips = [p for p in so_do["parts"] if p["type"].startswith("chip-")]
    for i, p in enumerate(chips):
        ten = p["type"][len("chip-"):]
        if ten not in wasm:
            t0 = time.monotonic()
            wasm[ten] = bien_dich_chip(velxio, ten)
            bao(f"chip {ten}: biên dịch xong {time.monotonic() - t0:.1f} s, WASM {len(wasm[ten]) * 3 // 4 // 1024} KB")
        pin_map = chan_noi_board(so_do, p["id"], id_board)
        attrs = {**(p.get("attrs") or {}), **doi_attr.get(p["id"], {})}
        # Số -> float như giao diện; chuỗi giữ nguyên (backend đọc qua vx_attr_register_string)
        attrs = {k: (float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else str(v))
                 for k, v in attrs.items()}
        sensors.append({"sensor_type": "custom-chip", "pin": PIN_CHIP_DAU + i, "wasm_b64": wasm[ten],
                        "attrs": attrs, "pin_map": pin_map, "component_id": p["id"], "nets": []})
        if "RX" in pin_map or "TX" in pin_map:
            rx, tx = pin_map.get("RX"), pin_map.get("TX")
            # rx_uart: UART có TX nối vào chân RX của chip; tx_uart: UART có RX đọc chân TX của chip
            uart.append({"owner": p["id"], "rx_uart": UART_TX_MAC_DINH.get(rx), "tx_uart": UART_RX_MAC_DINH.get(tx),
                         "rx_pin": rx, "tx_pin": tx, "baud": None, "frame": "8N1"})
        bao(f"chip {p['id']} ({ten}): pin_map={pin_map} attrs={attrs}"
            + (f" uart={uart[-1]}" if uart and uart[-1]["owner"] == p["id"] else ""))
    return sensors, uart


def chan_nut(so_do: dict, id_board: str) -> list[int]:
    """GPIO nối với nút nhấn trong sơ đồ (mức nghỉ = 1)."""
    ra = set()
    for p in so_do["parts"]:
        if p["type"] == "wokwi-pushbutton":
            ra.update(chan_noi_board(so_do, p["id"], id_board).values())
    return sorted(ra)


def nut_co_nhan(so_do: dict, id_board: str) -> list[dict]:
    """[{nhan, gpio}] cho mỗi nút nhấn — nhan lấy từ nhãn trên nút (EXIT, DAT THE 2, NGON 1...).
    Script điều khiển (thu-dau-cuoi.ts) nhấn theo nhãn này, khỏi đoán GPIO của chip tự viết."""
    ra = []
    for p in so_do["parts"]:
        if p["type"] != "wokwi-pushbutton":
            continue
        chan = sorted(chan_noi_board(so_do, p["id"], id_board).values())
        if chan:
            ra.append({"nhan": (p.get("attrs") or {}).get("label") or p["id"], "gpio": chan[0]})
    return ra


# ----------------------------------------------------------------------------
# Chạy
# ----------------------------------------------------------------------------
class PhienChay:
    def __init__(self, velxio: str, log, in_gio: bool, bo_dong: str | None = None):
        self.velxio = velxio
        self.bo_dong = re.compile(bo_dong) if bo_dong else None
        self.so_dong_bo = 0
        self.log = log
        self.in_gio = in_gio
        self.t0 = time.monotonic()
        self.serial = ""                  # các dòng UART0 đã xong, đã bỏ nhiễu (để kịch bản / --cho tìm)
        self.dang_do = ""                 # dòng UART0 đang dở (dấu nhắc không có \n vẫn tìm được)
        self.dieu_kien = threading.Condition()
        self.dong_do = {0: "", 1: "", 2: ""}   # phần THÔ sau \n cuối cùng của mỗi UART
        self.dau_dong: dict[int, str] = {}     # đầu dòng bị dòng nhiễu chen ngang, chờ ghép với phần sau
        self.ket_thuc = threading.Event()
        self.dem_loai: dict[str, int] = {}
        self.giu_chan: dict[int, int] = {}     # chân kịch bản đang giữ (nút đang nhấn, "gpio")
        self.in_uart_khac = True               # in cả UART1/2 (tắt khi có chip: UART2 là gói nhị phân AS608)
        self.pha = "bien_dich"                 # bien_dich -> chay -> xong (cho --dieu-khien)
        self.so_lan_reboot = 0
        self.yeu_cau_dung = threading.Event()  # POST /dung
        self.mach: list[dict] = []             # [{nhan, gpio}] các nút, cho GET /mach

    def ghi(self, dong: str) -> None:
        if self.in_gio:
            dong = f"[{time.monotonic() - self.t0:8.3f}] {dong}"
        print(dong, flush=True)
        if self.log:
            self.log.write(dong + "\n")
            self.log.flush()

    def bao(self, chu: str) -> None:
        self.ghi(f"[chay-velxio] {chu}")

    def nhan_serial(self, chu: str, uart: int) -> None:
        # Giữ phần dở dang THÔ (chưa bỏ \r): "\r\n" có thể bị cắt đôi giữa 2 tin serial_output
        du = self.dong_do.get(uart, "") + chu
        *dong, du = du.split("\n")
        self.dong_do[uart] = du
        xong = []
        for d in dong:
            d = d.replace("\r", "")
            if self.bo_dong:
                d, n = self.bo_dong.subn("", d)
                if n:
                    self.so_dong_bo += n
                    # Log của tác vụ khác có thể chen GIỮA một dòng của sketch ("[KQ] ...heap_min=1" + nhiễu
                    # + "\n" + "62180 ..."): giữ phần đầu, ghép với dòng sau thay vì vứt cả dòng
                    if d.strip():
                        self.dau_dong[uart] = self.dau_dong.get(uart, "") + d
                    continue
            d = self.dau_dong.pop(uart, "") + d
            xong.append(d)
            if uart == 0 or self.in_uart_khac:
                self.ghi(d if uart == 0 else f"[UART{uart}] {d}")
        if uart == 0:
            with self.dieu_kien:
                self.serial += "".join(d + "\n" for d in xong)
                self.dang_do = self.dau_dong.get(0, "") + du.replace("\r", "")
                self.dieu_kien.notify_all()

    def tim(self, r: re.Pattern, tu: int = 0) -> re.Match | None:
        return r.search(self.serial + self.dang_do, tu)

    def cho_serial(self, mau: str, tu: int, han: float) -> re.Match | None:
        r = re.compile(mau)
        het = time.monotonic() + han
        with self.dieu_kien:
            while True:
                m = self.tim(r, tu)
                if m:
                    return m
                con = het - time.monotonic()
                if con <= 0 or self.ket_thuc.is_set():
                    return None
                self.dieu_kien.wait(min(con, 0.5))


def lam_buoc(phien: PhienChay, ws: WebSocketNho, b: dict, nhan: str) -> None:
    """Các phần "làm" của một bước (không gồm "cho"): doi, ghi, nut, gpio, serial."""
    if "doi" in b:
        time.sleep(float(b["doi"]))
    if "ghi" in b:
        phien.bao(f"{nhan}: {b['ghi']}")
    if "nut" in b:
        pin, giu = int(b["nut"]), float(b.get("giu_ms", 200)) / 1000
        phien.bao(f"{nhan}: nhấn nút GPIO{pin} {giu * 1000:.0f} ms")
        phien.giu_chan[pin] = 0
        ws.gui({"type": "esp32_gpio_in", "data": {"pin": pin, "state": 0}})
        time.sleep(giu)
        ws.gui({"type": "esp32_gpio_in", "data": {"pin": pin, "state": 1}})
        phien.giu_chan.pop(pin, None)
    if "gpio" in b:
        pin, muc = b["gpio"]
        phien.bao(f"{nhan}: GPIO{pin} = {muc}")
        phien.giu_chan[int(pin)] = int(muc)          # giữ mức này, điện trở kéo không đè lên
        ws.gui({"type": "esp32_gpio_in", "data": {"pin": int(pin), "state": int(muc)}})
    if "serial" in b:
        uart = int(b.get("uart", 0))
        phien.bao(f"{nhan}: gõ Serial{uart} {b['serial']!r}")
        ws.gui({"type": "esp32_serial_input", "data": {"bytes": list(b["serial"].encode()), "uart": uart}})


def chay_kich_ban(phien: PhienChay, ws: WebSocketNho, buoc_list: list) -> None:
    vi_tri = 0
    for i, b in enumerate(buoc_list, 1):
        if phien.ket_thuc.is_set():
            return
        if "cho" in b:
            m = phien.cho_serial(b["cho"], vi_tri, float(b.get("han", 60)))
            if not m:
                phien.bao(f"kịch bản bước {i}: hết {b.get('han', 60)} s chưa thấy /{b['cho']}/ -> dừng kịch bản")
                return
            vi_tri = m.end()
        lam_buoc(phien, ws, b, f"kịch bản bước {i}")
    phien.bao("kịch bản: xong mọi bước")


def mo_dieu_khien(phien: PhienChay, cong: int, lay_ws) -> http.server.ThreadingHTTPServer:
    """Máy chủ HTTP nhỏ (127.0.0.1:cong) để script khác lái nút / Serial và đọc Serial (xem đầu file).
    `lay_ws()` trả WebSocket khi ESP32 đã chạy, None khi còn đang biên dịch."""

    class XuLy(http.server.BaseHTTPRequestHandler):
        def log_message(self, *_a):           # đừng in mỗi yêu cầu ra stderr
            pass

        def _tra(self, ma: int, du_lieu: dict) -> None:
            than = json.dumps(du_lieu, ensure_ascii=False).encode("utf-8")
            self.send_response(ma)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(than)))
            self.end_headers()
            self.wfile.write(than)

        def do_GET(self):
            self._boc(self._get)

        def do_POST(self):
            self._boc(self._post)

        def _ly_do_chan(self) -> str | None:
            """Chặn yêu cầu do TRANG WEB gửi tới (CSRF, DNS rebinding). Cổng chỉ nghe 127.0.0.1 nhưng trình duyệt của
            máy vẫn tới được: fetch('http://127.0.0.1:<cổng>/buoc', {method: 'POST', mode: 'no-cors', body: ...}) là
            "simple request", không có preflight. Script kiểm thử (Node fetch, api.mjs / thu-dau-cuoi.ts) không gửi
            Origin, Host đúng 127.0.0.1:<cổng>, POST kèm Content-Type: application/json."""
            host = (self.headers.get("Host") or "").strip().lower()
            if host not in (f"127.0.0.1:{cong}", f"localhost:{cong}"):
                return f"Host la ({host or 'trong'}): chi nhan 127.0.0.1:{cong} hoac localhost:{cong}"
            if self.headers.get("Origin") is not None:
                return "yeu cau tu trang web (co header Origin) bi chan"
            if self.command == "POST":
                loai = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                if loai != "application/json":
                    return "POST phai co Content-Type: application/json"
            return None

        def _boc(self, ham) -> None:
            ly_do = self._ly_do_chan()
            if ly_do:
                return self._tra_an_toan(403, {"loi": ly_do})
            # Bước sai dạng ({"nut": "x"}, {"gpio": 5}, ?tu=abc) hay WebSocket tới Velxio đã chết: trả lỗi rõ ràng
            # thay vì để BaseHTTPRequestHandler in traceback rồi cắt kết nối (bên gọi chỉ thấy "socket hang up").
            try:
                ham()
            except (ValueError, KeyError, TypeError, IndexError) as e:
                self._tra_an_toan(400, {"loi": f"buoc sai dang: {type(e).__name__}: {e}"})
            except OSError as e:
                self._tra_an_toan(503, {"loi": f"WebSocket toi Velxio loi: {e}"})

        def _tra_an_toan(self, ma: int, du_lieu: dict) -> None:
            try:
                self._tra(ma, du_lieu)
            except OSError:                   # bên gọi đã đóng kết nối: không còn ai để trả lời
                pass

        def _get(self):
            u = urllib.parse.urlsplit(self.path)
            if u.path == "/trang-thai":
                with phien.dieu_kien:
                    den = len(phien.serial + phien.dang_do)
                return self._tra(200, {"pha": phien.pha, "giay": round(time.monotonic() - phien.t0, 3),
                                       "so_lan_reboot": phien.so_lan_reboot, "den": den})
            if u.path == "/serial":
                tu = int(urllib.parse.parse_qs(u.query).get("tu", ["0"])[0])
                with phien.dieu_kien:
                    tat_ca = phien.serial + phien.dang_do
                return self._tra(200, {"den": len(tat_ca), "chu": tat_ca[tu:]})
            if u.path == "/mach":
                return self._tra(200, {"nut": phien.mach})
            return self._tra(404, {"loi": "khong co"})

        def _post(self):
            u = urllib.parse.urlsplit(self.path)
            n = int(self.headers.get("Content-Length") or 0)
            try:
                than = json.loads(self.rfile.read(n).decode("utf-8") or "null")
            except ValueError as e:
                return self._tra(400, {"loi": f"JSON hong: {e}"})
            if u.path == "/dung":
                phien.yeu_cau_dung.set()
                return self._tra(200, {"ok": True})
            if u.path != "/buoc":
                return self._tra(404, {"loi": "khong co"})
            ws = lay_ws()
            if ws is None or phien.ket_thuc.is_set():
                return self._tra(409, {"loi": f"ESP32 chua chay (pha {phien.pha})"})
            ket_qua = []
            for b in than if isinstance(than, list) else [than]:
                if not isinstance(b, dict):
                    return self._tra(400, {"loi": "moi buoc phai la object"})
                kq: dict = {}
                if "cho" in b:
                    try:
                        m = phien.cho_serial(b["cho"], int(b.get("tu", 0)), float(b.get("han", 60)))
                    except re.error as e:
                        return self._tra(400, {"loi": f"regex sai: {e}"})
                    kq = {"khop": bool(m)}
                    if m:
                        kq.update(vi_tri=m.end(), chu=m.group(0))
                    else:
                        ket_qua.append(kq)
                        break                 # không thấy thì không làm tiếp các bước sau
                lam_buoc(phien, ws, b, "điều khiển")
                ket_qua.append(kq)
            return self._tra(200, {"ok": True, "ket_qua": ket_qua})

    # ThreadingHTTPServer bật allow_reuse_address: trên Windows SO_REUSEADDR cho tiến trình THỨ HAI bind trùng cổng
    # đang nghe -> hai runner cùng --dieu-khien 8799 đều "mở được", script kiểm thử lái nhầm ESP32 / đọc nhầm
    # Serial mà không ai báo. Tắt đi: runner thứ hai bị từ chối (WinError 10048) và dừng với lỗi rõ ràng.
    class MayDieuKhien(http.server.ThreadingHTTPServer):
        allow_reuse_address = False
        daemon_threads = True

        def server_bind(self):
            if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):   # Windows: kể cả tiến trình CÓ SO_REUSEADDR cũng không chiếm chung
                self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            super().server_bind()

    may = MayDieuKhien(("127.0.0.1", cong), XuLy)
    threading.Thread(target=may.serve_forever, daemon=True).start()
    return may


def main() -> int:
    for luong in (sys.stdout, sys.stderr):
        luong.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bai", help="tên bài trong wokwi/ hoặc đường dẫn thư mục (có diagram.json + sketch.ino)")
    ap.add_argument("--giay", type=float, default=60, help="chạy tối đa bao nhiêu giây (mặc định 60)")
    ap.add_argument("--cho", help="regex: thấy trên Serial thì dừng (sau --sau-cho giây)")
    ap.add_argument("--sau-cho", type=float, default=1.0, help="chạy thêm sau khi thấy --cho (mặc định 1 s)")
    ap.add_argument("--kich-ban", help="file JSON các bước (xem đầu file)")
    ap.add_argument("--log", help="ghi thêm ra file")
    ap.add_argument("--khong-gio", action="store_true", help="không in giây đã chạy đầu mỗi dòng")
    ap.add_argument("--giu-het", action="store_true", help="không ẩn dòng nhiễu \"W (..) periph_ctrl: phy module clock bits\" của Velxio")
    ap.add_argument("-D", dest="dinh_nghia", action="append", default=[], metavar="TEN[=GIA]",
                    help="thêm #define vào đầu sketch (lặp lại được), vd -D SO_LAN=5")
    ap.add_argument("--chi-bien-dich", action="store_true", help="biên dịch xong thì thôi")
    ap.add_argument("--anh-flash", metavar="TEP.bin",
                    help="bỏ bước biên dịch, chạy ảnh flash gộp có sẵn (bootloader 0x1000 + bảng phân vùng + app, DIO)")
    ap.add_argument("--luu-sketch", help="ghi sketch đã chuyển (sau sang-velxio) ra file để xem — có thể chứa bí mật")
    ap.add_argument("--velxio", default="http://127.0.0.1:3080", help="địa chỉ Velxio (mặc định http://127.0.0.1:3080)")
    ap.add_argument("--khong-chip", action="store_true", help="không cắm chip tự viết (chạy firmware trần)")
    ap.add_argument("--chip-attr", action="append", default=[], metavar="ID.TEN=GIA",
                    help="đổi thuộc tính chip, vd rfid1.uid2=11:22:33:44 hay vt1.ngon2_id=5 (lặp lại được)")
    ap.add_argument("--chuyen-spi", action="store_true",
                    help="để worker chuyển mọi byte SPI về như giao diện (mặc định tắt: không ai vẽ màn ở đây)")
    ap.add_argument("--in-uart-khac", action="store_true",
                    help="in cả UART1/UART2 (mặc định ẩn khi có chip: UART2 là gói nhị phân của AS608)")
    ap.add_argument("--dieu-khien", type=int, metavar="CONG",
                    help="mở cổng HTTP 127.0.0.1:CONG để script khác lái nút/Serial và đọc Serial (xem đầu file)")
    a = ap.parse_args()
    try:                                  # regex sai thì báo ngay, khỏi tốn một lần biên dịch + bật ESP32
        mau_cho = re.compile(a.cho) if a.cho else None
    except re.error as e:
        raise SystemExit(f"--cho sai: {e}")
    doi_attr: dict[str, dict] = {}
    for d in a.chip_attr:
        m = re.fullmatch(r"([^.=\s]+)\.([^.=\s]+)=(.*)", d)
        if not m:
            raise SystemExit(f"--chip-attr {d}: phải dạng ID.TEN=GIA")
        gia = m.group(3)
        doi_attr.setdefault(m.group(1).lower(), {})[m.group(2)] = (
            float(gia) if re.fullmatch(r"-?\d+(\.\d+)?", gia) else gia)

    log = open(a.log, "w", encoding="utf-8") if a.log else None
    phien = PhienChay(a.velxio.rstrip("/"), log, not a.khong_gio, None if a.giu_het else NHIEU_VELXIO)
    ws_cell: list = [None]
    may_dk = None
    if a.dieu_khien:
        try:
            may_dk = mo_dieu_khien(phien, a.dieu_khien, lambda: ws_cell[0])
        except OSError as e:
            raise SystemExit(f"--dieu-khien {a.dieu_khien}: không mở được cổng ({e})")
        phien.bao(f"điều khiển: http://127.0.0.1:{a.dieu_khien}/ (GET /trang-thai, /serial?tu=N; POST /buoc, /dung)")
    sv = nap_sang_velxio()
    ban = sv.tao_ban_velxio(a.bai)
    for d in reversed(a.dinh_nghia):
        ten, _, gia = d.partition("=")
        if not re.fullmatch(r"[A-Za-z_]\w*", ten):
            raise SystemExit(f"-D {d}: tên macro không hợp lệ")
        ban["sketch"] = f"#define {ten} {gia or 1}  // [chay-velxio] -D\n" + ban["sketch"]
    co_chip = bool(ban["chips"]) and not a.khong_chip
    if ban["chips"] and a.khong_chip:
        phien.bao(f"--khong-chip: mạch có chip tự viết {ban['chips']} nhưng không cắm, chỉ chạy firmware")
    phien.in_uart_khac = a.in_uart_khac or not co_chip
    if a.luu_sketch:
        Path(a.luu_sketch).write_text(ban["sketch"], encoding="utf-8")
    phien.bao(f"bài {ban['thu_muc']} ({len(ban['sketch'])} ký tự sketch)")
    if "[Velxio] noi dung cau-hinh.h" in ban["sketch"]:
        # Velxio bật VELXIO_PERSISTENT_BUILD_DIR: bản sketch đã chèn cau-hinh.h (mật khẩu MQTT + K_cua), file .o,
        # ELF và kết quả biên dịch cất (ảnh flash) nằm lại trong 2 volume velxio-build + velxio-ccache — tạo lại
        # container KHÔNG xóa chúng. Không vào git, nhưng ai vào được Docker trong WSL đều đọc được.
        phien.bao("nhắc: Velxio giữ bản biên dịch có bí mật (cau-hinh.h) trong volume velxio-build/velxio-ccache; "
                  "sau buổi demo xóa (lần biên dịch sau sẽ lâu): docker exec velxio sh -c "
                  "'rm -rf /var/lib/velxio-build/esp32/v_* /var/lib/velxio-build/artifacts/* /var/cache/ccache/*'")
    buoc = []
    if a.kich_ban:                        # đọc + kiểm kịch bản TRƯỚC khi biên dịch, sai thì báo sớm
        try:
            buoc = json.loads(Path(a.kich_ban).read_text(encoding="utf-8"))
            if not isinstance(buoc, list) or not all(isinstance(b, dict) for b in buoc):
                raise ValueError("phải là danh sách các object {...}")
            for b in buoc:
                if "cho" in b:
                    re.compile(b["cho"])
        except (OSError, ValueError, re.error) as e:
            raise SystemExit(f"Kịch bản {a.kich_ban} sai: {e}")

    try:
        if a.anh_flash:                   # ảnh dựng sẵn ngoài Velxio (vd firmware-ban-nop/bien-dich-mach-that.sh)
            du = Path(a.anh_flash).read_bytes()
            kq = {"success": True, "binary_content": base64.b64encode(du).decode(), "has_wifi": True, "_giay": 0}
            phien.bao(f"KHÔNG biên dịch: chạy ảnh flash có sẵn {a.anh_flash} ({len(du) // 1024} KB)")
        else:
            kq = bien_dich(phien.velxio, ban["sketch"], phien.bao)
    except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
        phien.bao(f"không gọi được Velxio ở {phien.velxio}: {e} (đã bật WSL + container velxio chưa?)")
        return 4
    if not kq.get("success"):
        phien.bao(f"BIÊN DỊCH LỖI sau {kq['_giay']:.0f} s ({kq.get('error_kind')}):")
        # Bỏ dòng lệnh g++ dài hàng chục KB, giữ dòng có lỗi/cảnh báo + vài dòng cuối
        dong = [d for d in (kq.get("stderr") or kq.get("error") or "").splitlines() if len(d) < 400]
        loc = [d for d in dong if re.search(r"error|warning|note:|sketch\.ino:", d, re.I)] or dong[-20:]
        for d in loc[-40:]:
            phien.ghi("    " + d)
        return 2
    fw = kq["binary_content"]
    phien.bao(f"biên dịch xong {kq['_giay']:.0f} s, ảnh flash {len(fw) * 3 // 4 // 1024} KB, has_wifi={kq.get('has_wifi')}")
    if a.chi_bien_dich:
        return 0

    sensors, bus_map = [], {}
    if co_chip:
        try:
            sensors, uart_map = dung_chip(phien.velxio, ban["so_do"], sv.ID_BOARD, doi_attr, phien.bao)
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            phien.bao(f"không biên dịch được chip qua {phien.velxio}: {e}")
            return 4
        bus_map["uart"] = uart_map
    if not a.chuyen_spi:
        bus_map["spi"] = [{"sinks": {"all": False, "cs": []}}]
    nut = chan_nut(ban["so_do"], sv.ID_BOARD)
    phien.mach = nut_co_nhan(ban["so_do"], sv.ID_BOARD)

    ma_khach = f"chay-velxio-{uuid.uuid4().hex[:12]}::esp32"
    url_ws = phien.velxio.replace("http://", "ws://", 1) + f"/api/simulation/ws/{urllib.parse.quote(ma_khach)}"
    try:
        ws = WebSocketNho(url_ws)
    except (OSError, ConnectionError) as e:
        phien.bao(f"không mở được WebSocket {url_ws}: {e}")
        return 4
    hang: queue.Queue = queue.Queue()

    def doc_ws():
        try:
            while True:
                tin = ws.nhan()
                hang.put(tin)
                if tin is None:
                    return
        except (OSError, ConnectionError) as e:
            if not phien.ket_thuc.is_set():
                hang.put(f'{{"type":"_loi","data":{{"message":{json.dumps(str(e))}}}}}')
            hang.put(None)

    threading.Thread(target=doc_ws, daemon=True).start()
    phien.t0 = time.monotonic()           # giờ đầu dòng tính từ lúc bấm "Run"
    ws.gui({"type": "start_esp32", "data": {"board": "esp32", "firmware_b64": fw, "sensors": sensors,
                                            "bus_map": bus_map, "wifi_enabled": bool(kq.get("has_wifi"))}})

    def dat_muc_nghi_nut() -> None:
        # Nút nhả = 1. Chân có INPUT_PULLUP còn được gpio_pull đặt lại, nhưng 34-39 không có điện trở kéo:
        # không đặt thì đọc 0 (nút như đang bị giữ) và chip không bao giờ thấy sườn xuống.
        for pin in nut:
            if pin not in phien.giu_chan:
                ws.gui({"type": "esp32_gpio_in", "data": {"pin": pin, "state": 1}})

    dat_muc_nghi_nut()
    ws_cell[0] = ws
    phien.pha = "chay"
    phien.bao(f"đã gửi start_esp32 (client {ma_khach}, wifi={bool(kq.get('has_wifi'))}, "
              f"{len(sensors)} chip, nút {nut}), chạy tối đa {a.giay:.0f} s")

    if buoc:
        threading.Thread(target=chay_kich_ban, args=(phien, ws, buoc), daemon=True).start()

    het_gio = time.monotonic() + a.giay
    thay_cho, ma_thoat = None, 0
    try:
        while True:
            bay_gio = time.monotonic()
            if bay_gio >= het_gio or (thay_cho is not None and bay_gio >= thay_cho + a.sau_cho):
                break
            if phien.yeu_cau_dung.is_set():
                phien.bao("điều khiển: nhận POST /dung")
                break
            try:
                tho = hang.get(timeout=0.2)
            except queue.Empty:
                continue
            if tho is None:
                phien.bao("Velxio đóng WebSocket")
                break
            tin = json.loads(tho)
            loai, du_lieu = tin.get("type", ""), tin.get("data") or {}
            phien.dem_loai[loai] = phien.dem_loai.get(loai, 0) + 1
            if loai == "serial_output":
                phien.nhan_serial(du_lieu.get("data", ""), int(du_lieu.get("uart", 0) or 0))
                if mau_cho and thay_cho is None and phien.tim(mau_cho):
                    thay_cho = time.monotonic()
                    phien.bao(f"thấy /{a.cho}/ -> dừng sau {a.sau_cho:g} s")
            elif loai == "gpio_pull":
                # Firmware bật kéo lên/xuống trong (pinMode INPUT_PULLUP). QEMU không giả lập điện trở kéo:
                # chân chưa ai đụng đọc ra 0. Giao diện Velxio đáp lại bằng cách đặt mức chân theo điện trở
                # kéo -> làm y như thế, không thì nút nhấn lần đầu bị nuốt (chân đã LOW sẵn).
                pin, keo = int(du_lieu.get("pin", -1)), int(du_lieu.get("pull", 0))
                if pin >= 0 and keo in (1, 2) and pin not in phien.giu_chan:
                    ws.gui({"type": "esp32_gpio_in", "data": {"pin": pin, "state": 1 if keo == 1 else 0}})
            elif loai in ("chip_log", "chip_warning", "chip_error"):
                chu = du_lieu.get("text") or du_lieu.get("error") or json.dumps(du_lieu, ensure_ascii=False)
                for dong in str(chu).rstrip("\n").splitlines():
                    phien.ghi(f"[chip] {dong}")
            elif loai in ("system", "error", "_loi", "wifi_status", "crash", "esp32_status"):
                if loai == "system" and du_lieu.get("event") == "reboot":
                    phien.so_lan_reboot += 1
                    dat_muc_nghi_nut()
                phien.bao(f"{loai}: {json.dumps(du_lieu, ensure_ascii=False)[:300]}")
    except KeyboardInterrupt:
        phien.bao("Ctrl+C")
    finally:
        phien.ket_thuc.set()
        phien.pha = "xong"
        for uart, du in phien.dong_do.items():
            du = du.replace("\r", "")
            if du and (uart == 0 or phien.in_uart_khac):
                phien.ghi(du if uart == 0 else f"[UART{uart}] {du}")
        try:
            ws.gui({"type": "stop_esp32", "data": {}})
        except OSError:
            pass
        ws.dong_lai()
        if may_dk:
            may_dk.shutdown()
    if mau_cho and thay_cho is None:
        phien.bao(f"hết {a.giay:.0f} s mà chưa thấy /{a.cho}/")
        ma_thoat = 3
    loai_khac = {k: v for k, v in phien.dem_loai.items() if k != "serial_output"}
    phien.bao(f"dừng sau {time.monotonic() - phien.t0:.1f} s; tin khác nhận được: {loai_khac}"
              + (f"; ẩn {phien.so_dong_bo} dòng nhiễu" if phien.so_dong_bo else ""))
    if log:
        log.close()
    return ma_thoat


if __name__ == "__main__":
    sys.exit(main())
