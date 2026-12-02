"""Ban Bai 5 - giao thuc v1, khong bao mat; ban nop dung thiet bi gia TS trong app.

ĐÓNG BĂNG (giai đoạn B): file này giữ nguyên làm bài học Bài 5 — lệnh JSON trần, không ký, không nonce,
chỉ chạy trên broker công cộng. KHÔNG đưa lên broker riêng của bản nộp (tài khoản thiết bị ở đó dành cho
thiết bị v2). Bản nộp dùng thiết bị giả TS trong app: dashboard/may-chu/thiet-bi-gia/ (giao thức v2 đủ:
nonce, chữ ký, trangthai v2, khóa tạm tăng dần, 2 lớp), bật / tắt qua POST /api/thiet-bi-gia.

Thiết bị giả — đóng vai ESP32 khóa cửa (firmware Bài 5) trên MQTT, không cần Velxio hay mạch.

Đăng đúng topic + định dạng tin như firmware (hợp đồng: README.md cùng thư mục), nhận lệnh từ xa,
chạy cùng luật: thẻ master -> 10 s quản trị, sai 5 lần -> khóa tạm 30 s, cửa mở 4 s rồi tự khóa.
Dùng để làm dashboard trước khi có mạch, và để thử những ca khó tạo trên mô phỏng
(rớt mạng giữa chừng, mất tin, nhiều cửa).

Cài:    pip install paho-mqtt
Chạy:   python thiet-bi-gia.py                  gõ lệnh: quet, ngon, exit... (gõ ? để xem)
        python thiet-bi-gia.py --tu-dong        tự sinh sự kiện ngẫu nhiên vài giây một lần
        python thiet-bi-gia.py --cua cua-sau    thêm một cửa nữa (chạy song song với cửa chính)
Xem:    python nghe.py                          (cửa sổ khác)

Danh sách thẻ, vân tay, số lần khởi động lưu ở .thiet-bi-gia.<cửa>.json (vai trò NVS + kho AS608).
"""
import argparse
import json
import queue
import random
import secrets
import sys
import threading
import time
from collections import deque
from pathlib import Path

import paho.mqtt.client as mqtt

import cau_hinh as ch

# Luật cửa — giống hằng số trong sketch.ino Bài 5
THOI_GIAN_MO = 4
THOI_GIAN_QUAN_TRI = 10
THOI_GIAN_KHOA_TAM = 30
SAI_TOI_DA = 5
SO_THE_TOI_DA = 20
HANG_DOI_TOI_DA = 30          # hàng đợi gửi của firmware: đầy thì vứt tin cũ nhất
THE_MASTER = "A1:B2:C3:D4"
THE_LA = "12:34:56:78"
NGON_LA = 99                  # ID không có trong kho -> cảm biến báo không tìm thấy
HAN_LENH = 8                  # giây: lệnh tới quá lâu mà vòng chính chưa làm thì bỏ (như firmware)
PHIEN_BAN = "gia-1.1"

TRO_GIUP = """Lenh:
  quet [uid|master|la]   quet the (bo trong = the hop le dau tien)
  ngon [id]              dat ngon (bo trong = ngon dau tien trong kho; id khong co = ngon la)
  exit                   bam nut Exit ben trong
  dk <id> | xoa <id> | ds    van tay (nhu lenh Serial cua firmware)
  the | xoathe           liet ke / xoa het the
  reset                  khoi dong lai: broker thay offline -> online, boot + 1
  mat_mang [giay]        rot mang dot ngot (mac dinh 20 s): su kien van xep hang, co mang gui bu
  ban [giay]             vong chinh bi chan (nhu dang dk van tay, mac dinh 12 s): lenh tu xa toi
                         luc do qua han -> tra loi "Lenh qua han", cua KHONG mo
  bo_tin                 vut tin nhat ky ke tiep -> dashboard phai thay stt nhay coc
  tu_dong                bat/tat tu sinh su kien
  thoat                  tat dien (broker tu dang offline)"""

sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)


class KhoaCuaGia:
    def __init__(self, goc: str, file_luu: Path, tu_dong: bool):
        self.goc = goc
        self.file_luu = file_luu
        luu = json.loads(file_luu.read_text(encoding="utf-8")) if file_luu.exists() else {}
        self.boot = luu.get("boot", 0)
        self.the: list[str] = luu.get("the", ["DE:AD:BE:EF", "11:22:33:44"])
        self.van_tay: set[int] = set(luu.get("van_tay", [1, 2]))

        self.tu_dong = tu_dong
        self.luc_tu_dong = time.time() + 3
        self.viec_hen: list[tuple[float, str]] = []      # (lúc, lệnh) — cho chuỗi tấn công tự động
        self.hang: deque[tuple[str, str]] = deque(maxlen=HANG_DOI_TOI_DA)
        self.lenh_tu_xa: queue.Queue = queue.Queue()     # luồng mạng -> vòng chính, như hangLenh
        self.lenh_go: queue.Queue = queue.Queue()        # bàn phím -> vòng chính
        self.dang_noi = False
        self.het_mat_mang = 0.0
        self.bo_tin_ke = False
        self.ip = f"192.168.1.{random.randint(20, 200)}"

        self.c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"khoacua-gia-{secrets.token_hex(4)}")
        self.c.will_set(self.topic("ketnoi"), "offline", qos=1, retain=True)   # di chúc (LWT)
        self.c.reconnect_delay_set(1, 5)
        self.c.on_connect = self.khi_noi
        self.c.on_disconnect = self.khi_rot
        self.c.on_message = self.khi_co_lenh
        self.bat_may("Bat dien")

    # ------------------------------------------------------------------ trạng thái máy
    def bat_may(self, ly_do: str):
        """Như setup(): boot + 1, mọi thứ trong RAM về đầu, xếp tin khoi_dong."""
        self.boot += 1
        self.luu()
        self.stt = 0
        self.che_do, self.luc_vao_che_do, self.sai = "thuong", 0.0, 0
        self.cua_mo, self.luc_mo = False, 0.0
        self.anh_cu = None
        self.id_cuoi = ""
        self.hang.clear()
        print(f"Khoi dong lan {self.boot}: {len(self.the)} the, {len(self.van_tay)} van tay. Goc topic {self.goc}/")
        self.ghi("khoi_dong", "he_thong", None, ly_do, canh_bao=True)

    def luu(self):
        self.file_luu.write_text(json.dumps({"boot": self.boot, "the": self.the, "van_tay": sorted(self.van_tay)},
                                            indent=2), encoding="utf-8")

    # ------------------------------------------------------------------ MQTT
    def topic(self, kenh: str) -> str:
        return f"{self.goc}/{kenh}"

    def khi_noi(self, c, _u, _f, rc, _p):
        if rc.is_failure:
            print(f"[MQTT] Loi noi: {rc}")
            return
        c.publish(self.topic("ketnoi"), "online", qos=1, retain=True)
        c.publish(self.topic("lenh"), "", qos=1, retain=True)    # xóa lệnh lỡ bị gửi kiểu giữ lại
        c.subscribe(self.topic("lenh"), qos=1)
        self.dang_noi = True
        self.anh_cu = None                                       # vừa nối -> gửi lại trạng thái
        print(f"[MQTT] Da noi {ch.MAY}. Nghe lenh o {self.topic('lenh')}")

    def khi_rot(self, _c, _u, _f, rc, _p):
        self.dang_noi = False
        print(f"[MQTT] Mat ket noi ({rc})")

    def khi_co_lenh(self, _c, _u, m):
        try:
            tin = json.loads(m.payload)
        except json.JSONDecodeError:
            return                                               # tin rỗng (xóa retained) -> bỏ qua
        if isinstance(tin, dict):
            self.lenh_tu_xa.put((str(tin.get("id", ""))[:23], str(tin.get("lenh", ""))[:15], time.time()))

    def xep_hang(self, kenh: str, tin: dict):
        self.hang.append((kenh, json.dumps(tin, separators=(",", ":"))))

    def gui_hang_doi(self):
        while self.dang_noi and self.hang:
            kenh, noi_dung = self.hang[0]
            kq = self.c.publish(self.topic(kenh), noi_dung, qos=0, retain=kenh == "trangthai")
            if kq.rc != mqtt.MQTT_ERR_SUCCESS:
                break                                            # giữ tin, lần sau gửi lại
            self.hang.popleft()
            print(f"[MQTT] -> {kenh} {noi_dung}")

    def ngat_dot_ngot(self):
        """Đóng socket không gửi DISCONNECT — như mất điện/rớt WiFi -> broker đăng di chúc 'offline'."""
        self.c.loop_stop()
        sock = self.c.socket()
        if sock:
            sock.close()
        self.dang_noi = False

    def noi_lai(self):
        """Không tự gọi reconnect() ở đây: nó chặn tới khi nối xong (vài giây nếu mạng chậm) — đúng cái
        firmware tránh. Bật lại luồng mạng của paho, nó thấy socket đã đóng thì tự nối lại."""
        self.c.loop_start()

    # ------------------------------------------------------------------ tin
    def gio(self):
        return int(time.time())

    def ghi(self, su_kien: str, cach: str | None, ma: str | None, ly_do: str | None, canh_bao: bool = False):
        self.stt += 1
        tin = {"boot": self.boot, "stt": self.stt, "t": self.gio(), "su_kien": su_kien}
        if cach:
            tin["cach"] = cach
        if ma:
            tin["ma"] = ma
        if ly_do:
            tin["lydo"] = ly_do
        tin["sai"] = self.sai
        if self.bo_tin_ke:
            self.bo_tin_ke = False
            print(f"[BO TIN] Vut stt {self.stt} ({su_kien}) — dashboard phai bao thieu tin")
            return
        self.xep_hang("nhatky", tin)
        if canh_bao:
            self.xep_hang("canhbao", tin)

    def gui_trang_thai_neu_doi(self):
        anh = (self.cua_mo, self.che_do, self.sai, len(self.the), len(self.van_tay))
        if anh == self.anh_cu:
            return
        self.anh_cu = anh
        self.gui_trang_thai()

    def gui_trang_thai(self):
        tin = {"t": self.gio(), "boot": self.boot, "cua": "mo" if self.cua_mo else "khoa",
               "che_do": self.che_do, "sai": self.sai, "so_the": len(self.the),
               "van_tay": True, "so_van_tay": len(self.van_tay), "fw": PHIEN_BAN}
        if self.dang_noi:
            tin["ip"] = self.ip
            tin["rssi"] = random.randint(-72, -45)
        self.xep_hang("trangthai", tin)

    def phan_hoi(self, id_lenh: str, ok: bool, ly_do: str):
        self.xep_hang("phanhoi", {"id": id_lenh, "ok": ok, "lydo": ly_do, "t": self.gio()})

    # ------------------------------------------------------------------ luật cửa (như Bài 4/5)
    def mo_cua(self, ly_do: str):
        self.cua_mo, self.luc_mo = True, time.time()
        print(f"[MO]   {ly_do}")

    def mo_thanh_cong(self, cach: str, ma: str | None, ly_do: str):
        self.sai = 0
        self.mo_cua(ly_do)
        self.ghi("mo", cach, ma, ly_do)

    def ghi_nhan_sai(self, cach: str, ma: str, ly_do: str):
        self.sai += 1
        print(f"[TU CHOI] {ly_do} (sai {self.sai}/{SAI_TOI_DA})")
        self.ghi("tu_choi", cach, ma, ly_do)
        if self.sai >= SAI_TOI_DA:
            self.che_do, self.luc_vao_che_do = "khoa_tam", time.time()
            print(f"[KHOA TAM] {THOI_GIAN_KHOA_TAM} giay")
            self.ghi("khoa_tam", cach, ma, f"Sai {SAI_TOI_DA} lan lien tiep, khoa {THOI_GIAN_KHOA_TAM} giay",
                     canh_bao=True)

    def quet_the(self, uid: str):
        print(f"Quet the {uid}")
        if self.che_do == "khoa_tam":
            print("[KHOA TAM] Dang khoa tam, thu lai sau")
            self.ghi("tu_choi", "the", uid, "Dang khoa tam")
        elif uid == THE_MASTER:
            self.che_do, self.luc_vao_che_do = "quan_tri", time.time()
            print(f"[QUAN TRI] Quet the can them/xoa trong {THOI_GIAN_QUAN_TRI} giay")
            self.ghi("quan_tri", "the", uid, "Vao che do quan tri", canh_bao=True)
        elif self.che_do == "quan_tri":
            if uid in self.the:
                self.the.remove(uid)
                self.ghi("xoa_the", "the", uid, "Xoa the bang the master", canh_bao=True)
            elif len(self.the) < SO_THE_TOI_DA:
                self.the.append(uid)
                self.ghi("them_the", "the", uid, "Them the bang the master", canh_bao=True)
            else:
                print("[QUAN TRI] Danh sach day!")
                return
            self.luu()
            print(f"[QUAN TRI] Con {len(self.the)} the")
            self.che_do = "thuong"
        elif uid in self.the:
            self.mo_thanh_cong("the", uid, "The hop le")
        else:
            self.ghi_nhan_sai("the", uid, "The khong co trong danh sach")

    def dat_ngon(self, id_ngon: int):
        ma = str(id_ngon) if id_ngon in self.van_tay else "0"   # AS608 không tìm thấy -> firmware ghi 0
        if self.che_do == "khoa_tam":
            print("[KHOA TAM] Dang khoa tam, thu lai sau")
            self.ghi("tu_choi", "van_tay", ma, "Dang khoa tam")
        elif id_ngon in self.van_tay:
            print(f"Van tay ID {id_ngon}")
            self.mo_thanh_cong("van_tay", ma, "Van tay hop le")
        else:
            self.ghi_nhan_sai("van_tay", ma, "Van tay khong co trong kho")

    def bam_exit(self):
        self.mo_cua("Nut Exit ben trong")
        self.ghi("mo", "nut", None, "Nut Exit ben trong")

    def xu_ly_lenh_tu_xa(self):
        while not self.lenh_tu_xa.empty():
            id_lenh, lenh, luc_toi = self.lenh_tu_xa.get()
            if id_lenh and id_lenh == self.id_cuoi:
                continue                                         # broker gửi lại (QoS 1)
            self.id_cuoi = id_lenh
            tuoi = time.time() - luc_toi
            if tuoi > HAN_LENH:                                  # dashboard đã báo "không trả lời" rồi
                print(f"[LENH] '{lenh}' (id {id_lenh}) qua han {tuoi:.1f} s -> BO")
                self.phan_hoi(id_lenh, False, "Lenh qua han, khong lam")
                continue
            print(f"[LENH] '{lenh}' (id {id_lenh})")
            if lenh == "mo":
                self.mo_cua("Mo tu xa (MQTT)")                   # không xóa đếm sai, như firmware
                self.ghi("mo", "tu_xa", id_lenh, "Mo tu xa")
                self.phan_hoi(id_lenh, True, "Da mo cua")
            elif lenh == "trang_thai":
                self.gui_trang_thai()
                self.phan_hoi(id_lenh, True, "Da gui trang thai")
            elif lenh == "huy_khoa_tam":
                if self.che_do != "khoa_tam":
                    self.phan_hoi(id_lenh, False, "Khong dang khoa tam")
                    continue
                self.che_do, self.sai = "thuong", 0
                self.ghi("het_khoa_tam", "tu_xa", id_lenh, "Huy khoa tam tu xa")
                self.phan_hoi(id_lenh, True, "Da huy khoa tam")
            else:
                self.phan_hoi(id_lenh, False, "Lenh khong biet")

    # ------------------------------------------------------------------ lệnh gõ tay
    def xu_ly_lenh_go(self, dong: str) -> bool:
        """Trả False khi người dùng muốn thoát."""
        lenh, _, doi = dong.strip().partition(" ")
        doi = doi.strip()
        if lenh == "quet":
            uid = {"": self.the[0] if self.the else THE_LA, "master": THE_MASTER, "la": THE_LA}.get(doi, doi.upper())
            self.quet_the(uid)
        elif lenh == "ngon":
            self.dat_ngon(int(doi) if doi.isdigit() else min(self.van_tay, default=NGON_LA))
        elif lenh == "exit":
            self.bam_exit()
        elif lenh == "dk" and doi.isdigit() and 1 <= int(doi) < 300:
            self.van_tay.add(int(doi))
            self.luu()
            print(f"[DK] Xong! Da luu vao ID {doi}")
            self.ghi("dk_van_tay", "serial", doi, "Dang ky van tay", canh_bao=True)
        elif lenh == "xoa" and doi.isdigit():
            if int(doi) not in self.van_tay:
                print("[XOA] Loi")
                return True
            self.van_tay.discard(int(doi))
            self.luu()
            print("[XOA] Da xoa")
            self.ghi("xoa_van_tay", "serial", doi, "Xoa van tay", canh_bao=True)
        elif lenh == "ds":
            print(f"[DS] Dang luu {len(self.van_tay)} van tay: {sorted(self.van_tay)}")
        elif lenh == "the":
            print(f"[THE] {len(self.the)} the: {', '.join(self.the)}")
        elif lenh == "xoathe":
            self.the.clear()
            self.luu()
            print("[THE] Da xoa het the")
            self.ghi("xoa_the", "serial", None, "Xoa het the", canh_bao=True)
        elif lenh == "reset":
            print("[RESET] Khoi dong lai...")
            self.ngat_dot_ngot()
            self.bat_may("Khoi dong lai bang phan mem")
            self.noi_lai()
        elif lenh == "mat_mang":
            giay = int(doi) if doi.isdigit() else 20
            print(f"[MANG] Rot mang {giay} giay — su kien van xep hang (toi da {HANG_DOI_TOI_DA} tin)")
            self.ngat_dot_ngot()
            self.het_mat_mang = time.time() + giay
        elif lenh == "ban":
            giay = int(doi) if doi.isdigit() else 12
            print(f"[BAN] Vong chinh bi chan {giay} giay (nhu firmware dang cho dat ngon khi dk)")
            time.sleep(giay)                                     # cố ý chặn, như while/delay trong dangKyVanTay
            print("[BAN] Het ban")
        elif lenh == "bo_tin":
            self.bo_tin_ke = True
            print("[BO TIN] Tin nhat ky ke tiep se bi vut")
        elif lenh == "tu_dong":
            self.tu_dong = not self.tu_dong
            print(f"[TU DONG] {'bat' if self.tu_dong else 'tat'}")
        elif lenh == "thoat":
            return False
        elif lenh in ("?", "help"):
            print(TRO_GIUP)
        elif lenh:
            print("Lenh khong hop le. Go ? de xem.")
        return True

    def sinh_su_kien(self):
        """Tự động: chọn ngẫu nhiên một việc như người thật ở cửa, thỉnh thoảng có kẻ thử vân tay liên tục."""
        viec = random.choices(["quet", "ngon", "exit", "quet la", f"ngon {NGON_LA}", "tan_cong"],
                              weights=[35, 25, 15, 12, 8, 5])[0]
        if viec == "tan_cong":
            print("[TU DONG] Ke la thu van tay 6 lan lien tiep")
            bay_gio = time.time()
            self.viec_hen += [(bay_gio + i * 1.5, f"ngon {NGON_LA}") for i in range(6)]
        else:
            self.xu_ly_lenh_go(viec)
        self.luc_tu_dong = time.time() + random.uniform(4, 12)

    # ------------------------------------------------------------------ vòng chính (như loop())
    def chay(self):
        print(TRO_GIUP)
        self.c.connect_async(ch.may_ipv4(), ch.CONG, keepalive=30)
        self.c.loop_start()
        threading.Thread(target=self.doc_ban_phim, daemon=True).start()
        try:
            while True:
                bay_gio = time.time()
                if self.che_do == "quan_tri" and bay_gio - self.luc_vao_che_do >= THOI_GIAN_QUAN_TRI:
                    self.che_do = "thuong"
                    print("[QUAN TRI] Het gio")
                if self.che_do == "khoa_tam" and bay_gio - self.luc_vao_che_do >= THOI_GIAN_KHOA_TAM:
                    self.che_do, self.sai = "thuong", 0
                    print("[KHOA TAM] Het khoa tam")
                    self.ghi("het_khoa_tam", "he_thong", None, "Het thoi gian khoa tam")
                while not self.lenh_go.empty():
                    if not self.xu_ly_lenh_go(self.lenh_go.get()):
                        raise KeyboardInterrupt
                while self.viec_hen and self.viec_hen[0][0] <= bay_gio:
                    self.xu_ly_lenh_go(self.viec_hen.pop(0)[1])
                if self.tu_dong and not self.viec_hen and bay_gio >= self.luc_tu_dong:
                    self.sinh_su_kien()
                self.xu_ly_lenh_tu_xa()
                if self.cua_mo and bay_gio - self.luc_mo >= THOI_GIAN_MO:
                    self.cua_mo = False
                    print("[KHOA] Chot da khoa")
                if self.het_mat_mang and bay_gio >= self.het_mat_mang:
                    self.het_mat_mang = 0
                    print(f"[MANG] Co mang lai, gui bu {len(self.hang)} tin")
                    self.noi_lai()
                self.gui_trang_thai_neu_doi()
                self.gui_hang_doi()
                time.sleep(0.05)
        except KeyboardInterrupt:
            print("Tat dien — broker se tu dang 'offline' (di chuc)")
            self.ngat_dot_ngot()

    def doc_ban_phim(self):
        for dong in sys.stdin:
            self.lenh_go.put(dong)


def main():
    ap = argparse.ArgumentParser(description="Thiet bi gia: dong vai ESP32 khoa cua tren MQTT")
    ap.add_argument("--nha", default=ch.NHA)
    ap.add_argument("--cua", default=ch.CUA)
    ap.add_argument("--tu-dong", action="store_true", help="tu sinh su kien ngau nhien")
    a = ap.parse_args()
    file_luu = Path(__file__).with_name(f".thiet-bi-gia.{a.cua}.json")
    KhoaCuaGia(ch.goc(a.nha, a.cua), file_luu, a.tu_dong).chay()


if __name__ == "__main__":
    main()
