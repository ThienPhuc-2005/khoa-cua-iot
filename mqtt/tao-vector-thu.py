"""Sinh vector thử cho giao thức v2 (lệnh ký HMAC-SHA256 + nonce) -> vector-thu.json.

Đây là cài đặt THỨ NHẤT, viết thẳng từ README.md mục "Giao thức v2" bằng thư viện chuẩn Python
(hmac, hashlib). Cài đặt thứ hai là dashboard/may-chu/ky-lenh.ts (node:crypto); test
dashboard/tests/ky-lenh.test.ts đọc file JSON này và đòi khớp từng byte. Firmware (lệnh Serial
`tukiem`) dùng cùng file làm cài đặt thứ ba.

Khóa trong file là khóa THỬ công khai (byte 00..1f) — không bao giờ dùng cho cửa thật.

Mục `tin_tho` là chuỗi payload đúng từng byte (7.0 / 7e0, khóa trùng, NaN, JSON hỏng): thiết bị phải đọc
chuỗi bằng bộ đọc của mình (Python: doc_tin_lenh, TS: docTinLenh, firmware: ArduinoJson + kiểm thêm) rồi
mới kiểm, vì đọc xong thành object là JSON.parse đã xóa mất dấu vết.

Chạy:   python tao-vector-thu.py          sinh lại vector-thu.json (và tự kiểm)
        python tao-vector-thu.py --kiem   chỉ kiểm file hiện có, không ghi
"""
import argparse
import hashlib
import hmac
import json
import re
import sys
from pathlib import Path

FILE = Path(__file__).with_name("vector-thu.json")

K_GOC_HEX = bytes(range(32)).hex()      # 000102...1f — khóa thử công khai
NHA = "nhom3-a7f2"
CUA_CHINH, CUA_SAU = "cua-chinh", "cua-sau"
T_MAU = 1790846500                       # giờ trong phanhoi (không nằm trong chữ ký)

# Bảng lệnh v2: tên -> các tham số theo đúng thứ tự ghép vào chuỗi chuẩn
THAM_SO = {
    "mo": [], "trang_thai": [], "huy_khoa_tam": [],
    "them_the": ["uid"], "xoa_the": ["uid"],
    "dk_van_tay": ["vt"], "xoa_van_tay": ["vt"],
    "che_do_2_lop": ["bat"],
}
LYDO_XONG = {"da_mo", "da_gui_trang_thai", "da_huy_khoa_tam", "da_them_the", "da_xoa_the",
             "cho_dat_ngon", "da_xoa_van_tay", "da_doi_che_do"}

MAU_ID = re.compile(r"[a-z0-9]{1,23}")
MAU_NONCE = re.compile(r"[0-9a-f]{16}")
MAU_KY = re.compile(r"[0-9a-f]{64}")
MAU_UID = re.compile(r"[0-9A-F]{2}(:[0-9A-F]{2}){3}")
MAU_TEN = re.compile(r"[A-Za-z0-9-]{1,40}")


def hmac_sha256(khoa: bytes, chuoi: str) -> bytes:
    return hmac.new(khoa, chuoi.encode("utf-8"), hashlib.sha256).digest()


def khoa_cua(k_goc_hex: str, nha: str, cua: str) -> bytes:
    """K_cua = HMAC-SHA256(K_goc, "cua|" + nha + "|" + cua) — ràng theo cả nhà: hai nhà dùng chung K_goc
    và cùng có "cua-chinh" vẫn có hai khóa khác nhau."""
    assert MAU_TEN.fullmatch(nha) and MAU_TEN.fullmatch(cua)
    return hmac_sha256(bytes.fromhex(k_goc_hex), f"cua|{nha}|{cua}")


def tham_so_chuan(lenh: str, tin: dict) -> str | None:
    """uid giữ nguyên (đã viết hoa), vt thập phân, bat '1'/'0'. Sai -> None."""
    ra = []
    for ten in THAM_SO[lenh]:
        gt = tin.get(ten)
        if ten == "uid":
            if not isinstance(gt, str) or not MAU_UID.fullmatch(gt):
                return None
            ra.append(gt)
        elif ten == "vt":
            # bool là con của int trong Python -> phải loại riêng
            if isinstance(gt, bool) or not isinstance(gt, int) or not 1 <= gt <= 299:
                return None
            ra.append(str(gt))
        else:
            if not isinstance(gt, bool):
                return None
            ra.append("1" if gt else "0")
    return "|".join(ra)


def chuoi_lenh(nha: str, cua: str, tin: dict) -> str:
    ts = tham_so_chuan(tin["lenh"], tin)
    assert ts is not None and MAU_TEN.fullmatch(nha) and MAU_TEN.fullmatch(cua)
    return f"v1|{nha}|{cua}|{tin['id']}|{tin['lenh']}|{tin['nonce']}|{ts}"


def ky_lenh(k_cua: bytes, nha: str, cua: str, tin: dict) -> str:
    return hmac_sha256(k_cua, chuoi_lenh(nha, cua, tin)).hex()


def chuoi_phan_hoi(nha: str, cua: str, id_: str, lydo: str, nonce_moi: str) -> str:
    ok = "1" if lydo in LYDO_XONG else "0"
    return f"v1|ph|{nha}|{cua}|{id_}|{ok}|{lydo}|{nonce_moi}"


def chuoi_su_kien(nha: str, cua: str, sk: dict) -> str:
    """Chuỗi chuẩn sự kiện nhatky/canhbao (v2.4, không gồm gui_lai, lydo đặt cuối)."""
    t = "" if sk.get("t") is None else str(sk["t"])
    return "|".join([
        "v1", "sk", nha, cua, str(sk["boot"]), str(sk["stt"]), t,
        sk["su_kien"], sk.get("cach") or "", sk.get("ma") or "",
        str(sk["sai"]), sk.get("lydo") or "",
    ])


def chuoi_trang_thai(nha: str, cua: str, tt: dict) -> str:
    """Chuỗi chuẩn trangthai (v2.4 — ràng cả nonce và trạng thái cửa vào HMAC)."""
    t = "" if tt.get("t") is None else str(tt["t"])
    vt = "1" if tt["van_tay"] else "0"
    hl = "1" if tt.get("hai_lop") else "0"
    return "|".join([
        "v1", "tt", nha, cua, str(tt["boot"]), t, tt["cua"], tt["che_do"],
        str(tt["sai"]), str(tt["so_the"]), vt, str(tt["so_van_tay"]),
        tt["nonce"], str(tt.get("muc_khoa", 0)), hl, str(tt.get("con_lai", 0)),
    ])


class _KhongDocDuoc(ValueError):
    pass


def _khong_trung(cap: list) -> dict:
    """object_pairs_hook: khóa trùng (ở mọi tầng) = không đọc được. Mặc định json.loads lấy khóa sau."""
    ra = {}
    for k, v in cap:
        if k in ra:
            raise _KhongDocDuoc(f"khoa trung: {k}")
        ra[k] = v
    return ra


def _cam_hang(ten: str):
    """parse_constant: json.loads mặc định nhận NaN / Infinity (JSON.parse và chuẩn JSON thì không)."""
    raise _KhongDocDuoc(ten)


def doc_tin_lenh(tho: str):
    """Đọc payload thô như thiết bị phải đọc. Trả (True, tin), hoặc (False, None) khi không đọc được:
    JSON hỏng (kể cả BOM ở đầu, NaN / Infinity) hoặc khóa trùng. Không đọc được thì phanhoi
    sai_dinh_dang với id "" (bước 1). Số viết 7.0 / 7e0 thì json.loads trả float, nên vt ra sai_tham_so."""
    try:
        return True, json.loads(tho, object_pairs_hook=_khong_trung, parse_constant=_cam_hang)
    except ValueError:  # JSONDecodeError và _KhongDocDuoc đều là con của ValueError
        return False, None


def kiem_lenh(tin, k_cua: bytes, nha: str, cua: str, nonce: str,
              id_cuoi: str | None) -> tuple[str, str | None]:
    """Thứ tự kiểm của thiết bị (README). Trả (kết quả, id phanhoi phải mang):
    kết quả là 'hop_le', 'trung_id' hoặc mã lydo từ chối; id là "" khi hỏng ở bước 1 (không có id dùng
    được để trả lời), None khi trung_id (bỏ im lặng, không trả lời), còn lại là id của tin."""
    if not isinstance(tin, dict):
        return "sai_dinh_dang", ""
    id_ = tin.get("id")
    if not isinstance(id_, str) or not MAU_ID.fullmatch(id_):
        return "sai_dinh_dang", ""
    if id_cuoi is not None and id_ == id_cuoi:
        return "trung_id", None
    lenh = tin.get("lenh")
    if not isinstance(lenh, str):
        return "sai_dinh_dang", id_
    if lenh not in THAM_SO:
        return "khong_ho_tro", id_
    if set(tin) - {"id", "lenh", "nonce", "ky", *THAM_SO[lenh]}:
        return "sai_dinh_dang", id_
    if not isinstance(tin.get("nonce"), str) or not MAU_NONCE.fullmatch(tin["nonce"]):
        return "sai_dinh_dang", id_
    if not isinstance(tin.get("ky"), str) or not MAU_KY.fullmatch(tin["ky"]):
        return "sai_dinh_dang", id_
    if tham_so_chuan(lenh, tin) is None:
        return "sai_tham_so", id_
    if not hmac.compare_digest(ky_lenh(k_cua, nha, cua, tin), tin["ky"]):
        return "ky_sai", id_
    if tin["nonce"] != nonce:
        return "nonce_cu", id_
    return "hop_le", id_


# ---------------------------------------------------------------------- các ca thử
CA_LENH = [  # (tên, cửa, tin chưa ký)
    ("mo", CUA_CHINH, {"id": "a1b2c3", "lenh": "mo", "nonce": "0123456789abcdef"}),
    ("trang_thai", CUA_CHINH, {"id": "tt01", "lenh": "trang_thai", "nonce": "fedcba9876543210"}),
    ("huy_khoa_tam", CUA_CHINH, {"id": "huy01", "lenh": "huy_khoa_tam", "nonce": "00000000000000ff"}),
    ("them_the", CUA_CHINH, {"id": "them01", "lenh": "them_the", "nonce": "1111222233334444", "uid": "DE:AD:BE:EF"}),
    ("xoa_the", CUA_CHINH, {"id": "xoa01", "lenh": "xoa_the", "nonce": "5555666677778888", "uid": "11:22:33:44"}),
    ("dk_van_tay", CUA_CHINH, {"id": "dk7", "lenh": "dk_van_tay", "nonce": "9999aaaabbbbcccc", "vt": 7}),
    ("xoa_van_tay", CUA_CHINH, {"id": "xvt299", "lenh": "xoa_van_tay", "nonce": "ddddeeeeffff0000", "vt": 299}),
    ("che_do_2_lop bat", CUA_CHINH, {"id": "hl1", "lenh": "che_do_2_lop", "nonce": "0a1b2c3d4e5f6071", "bat": True}),
    ("che_do_2_lop tat", CUA_CHINH, {"id": "hl0", "lenh": "che_do_2_lop", "nonce": "8192a3b4c5d6e7f8", "bat": False}),
    ("mo cua-sau (cung id + nonce voi ca mo: khac cua -> khac ky)", CUA_SAU,
     {"id": "a1b2c3", "lenh": "mo", "nonce": "0123456789abcdef"}),
]

CA_PHAN_HOI = [  # (tên, cửa, id, lydo, nonce_moi)
    ("mo xong, nonce doi", CUA_CHINH, "a1b2c3", "da_mo", "9f8e7d6c5b4a3921"),
    ("tu choi nonce cu, nonce giu nguyen", CUA_CHINH, "x9y8", "nonce_cu", "0123456789abcdef"),
    ("tin khong co id dung -> id rong", CUA_CHINH, "", "sai_dinh_dang", "0123456789abcdef"),
]


def da_ky(k: bytes, cua: str, tin: dict) -> dict:
    return {**tin, "ky": ky_lenh(k, NHA, cua, tin)}


def sinh() -> dict:
    k = {c: khoa_cua(K_GOC_HEX, NHA, c) for c in (CUA_CHINH, CUA_SAU)}
    lenh = [{"ten": ten, "cua": cua, "tin": da_ky(k[cua], cua, tin),
             "chuoi_chuan": chuoi_lenh(NHA, cua, tin), "ky": ky_lenh(k[cua], NHA, cua, tin)}
            for ten, cua, tin in CA_LENH]

    phan_hoi = []
    for ten, cua, id_, lydo, nonce_moi in CA_PHAN_HOI:
        chuoi = chuoi_phan_hoi(NHA, cua, id_, lydo, nonce_moi)
        ky = hmac_sha256(k[cua], chuoi).hex()
        phan_hoi.append({"ten": ten, "cua": cua, "chuoi_chuan": chuoi, "ky": ky,
                         "tin": {"id": id_, "ok": lydo in LYDO_XONG, "lydo": lydo, "t": T_MAU,
                                 "nonce_moi": nonce_moi, "ky": ky}})

    mo = lenh[0]["tin"]                                   # lệnh mở hợp lệ, nonce 0123456789abcdef
    them, xoa, dk7, hl1 = lenh[3]["tin"], lenh[4]["tin"], lenh[5]["tin"], lenh[7]["tin"]
    ky_hong = mo["ky"][:-1] + ("0" if mo["ky"][-1] != "0" else "1")
    nonce_sau = "9f8e7d6c5b4a3921"                        # nonce của thiết bị sau khi đã nhận lệnh mo
    khong_ky = {x: mo[x] for x in ("id", "lenh", "nonce")}
    # Kẻ lấy được flash cửa "cua-chinh" của NHÀ KHÁC dùng chung K_goc: ký chuỗi chuẩn mang nhà này
    k_nha_khac = khoa_cua(K_GOC_HEX, "nha-khac", CUA_CHINH)
    tin_nha_khac = {"id": "lac02", "lenh": "mo", "nonce": mo["nonce"]}
    sai = [  # (tên, nonce hiện tại của thiết bị, id_cuoi, tin, kết quả phải ra)
        ("ky_sai: doi ky tu cuoi cua chu ky", mo["nonce"], None, {**mo, "ky": ky_hong}, "ky_sai"),
        ("ky_sai: giu chu ky, doi lenh mo -> trang_thai", mo["nonce"], None,
         {**mo, "lenh": "trang_thai"}, "ky_sai"),
        ("ky_sai: ky bang K_cua cua cua-sau, gui cho cua-chinh", mo["nonce"], None,
         da_ky(k[CUA_SAU], CUA_SAU, {"id": "lac01", "lenh": "mo", "nonce": mo["nonce"]}), "ky_sai"),
        ("nonce_cu: phat lai lenh mo that sau khi nonce da doi", nonce_sau, None, mo, "nonce_cu"),
        ("trung_id: ban QoS 1 gui lai, bo im lang (xet truoc nonce)", nonce_sau, "a1b2c3", mo, "trung_id"),
        ("sai_tham_so: uid chu thuong", them["nonce"], None, {**them, "uid": "de:ad:be:ef"}, "sai_tham_so"),
        ("sai_tham_so: vt = 0", dk7["nonce"], None, {**dk7, "vt": 0}, "sai_tham_so"),
        ("sai_dinh_dang: id chu hoa", mo["nonce"], None, {**mo, "id": "A1B2C3"}, "sai_dinh_dang"),
        ("sai_dinh_dang: thua truong (khong nam trong chu ky)", mo["nonce"], None, {**mo, "t": 1}, "sai_dinh_dang"),
        ("khong_ho_tro: lenh la", mo["nonce"], None, {**mo, "lenh": "mo_het"}, "khong_ho_tro"),
        # ---- thứ tự kiểm: firmware làm sai thứ tự thì các ca dưới ra mã khác
        ("ky_sai: chu ky hong VA nonce cu -> ky_sai (kiem chu ky TRUOC nonce)", nonce_sau, None,
         {**mo, "ky": ky_hong}, "ky_sai"),
        ("ky_sai: K_cua cua-chinh cua NHA KHAC (cung K_goc, cung ten cua) ky lenh cho nha nay", mo["nonce"], None,
         {**tin_nha_khac, "ky": ky_lenh(k_nha_khac, NHA, CUA_CHINH, tin_nha_khac)}, "ky_sai"),
        ("trung_id: id = id_cuoi, thieu ky -> van im lang (xet trung id TRUOC bo truong)", nonce_sau, "a1b2c3",
         khong_ky, "trung_id"),
        ("trung_id: id = id_cuoi, lenh la -> van im lang (xet trung id TRUOC ten lenh)", nonce_sau, "a1b2c3",
         {**mo, "lenh": "mo_het"}, "trung_id"),
        # Thiếu tham số là bước 5 (sai_tham_so), KHÔNG phải bước 4: bước 4 chỉ loại trường lạ. Firmware kiểm
        # bước 4 bằng cách đếm doc.size() sẽ ra sai_dinh_dang ở hai ca này — sai.
        ("sai_tham_so: them_the THIEU uid (buoc 4 chi loai truong la; dung dem doc.size())", them["nonce"], None,
         {x: them[x] for x in ("id", "lenh", "nonce", "ky")}, "sai_tham_so"),
        ("sai_tham_so: dk_van_tay THIEU vt", dk7["nonce"], None,
         {x: dk7[x] for x in ("id", "lenh", "nonce", "ky")}, "sai_tham_so"),
        # ---- tầng đọc JSON: chỗ ArduinoJson dễ lệch với JSON.parse / json.loads
        ("sai_dinh_dang: null (khong phai object)", mo["nonce"], None, None, "sai_dinh_dang"),
        ("sai_dinh_dang: mang [] (khong phai object)", mo["nonce"], None, [], "sai_dinh_dang"),
        ("sai_dinh_dang: thieu ky", mo["nonce"], None, khong_ky, "sai_dinh_dang"),
        ("sai_dinh_dang: ky viet hoa", mo["nonce"], None, {**mo, "ky": mo["ky"].upper()}, "sai_dinh_dang"),
        ("sai_dinh_dang: nonce viet hoa", mo["nonce"], None, {**mo, "nonce": mo["nonce"].upper()}, "sai_dinh_dang"),
        ("sai_dinh_dang: id rong", mo["nonce"], None, {**mo, "id": ""}, "sai_dinh_dang"),
        ("sai_dinh_dang: id 24 ky tu", mo["nonce"], None, {**mo, "id": "a" * 24}, "sai_dinh_dang"),
        ("sai_dinh_dang: lenh la so", mo["nonce"], None, {**mo, "lenh": 1}, "sai_dinh_dang"),
        ("sai_dinh_dang: mo kem tham so bat (truong thua)", mo["nonce"], None, {**mo, "bat": True}, "sai_dinh_dang"),
        ("sai_tham_so: vt la chuoi \"7\"", dk7["nonce"], None, {**dk7, "vt": "7"}, "sai_tham_so"),
        ("sai_tham_so: vt = 7.5", dk7["nonce"], None, {**dk7, "vt": 7.5}, "sai_tham_so"),
        ("sai_tham_so: bat = 1 (so, khong phai true/false)", hl1["nonce"], None, {**hl1, "bat": 1}, "sai_tham_so"),
        ("sai_tham_so: uid 7 byte", xoa["nonce"], None, {**xoa, "uid": "04:11:22:33:44:55:66"}, "sai_tham_so"),
    ]
    # id_tra_loi = id phanhoi phải mang, viết theo bảng "Thứ tự kiểm" (không gọi kiem_lenh, để tự kiểm
    # vẫn là phép so độc lập): "" khi hỏng ở bước 1 (không phải object, id thiếu / sai mẫu), None khi
    # trung_id (không trả lời), còn lại là id của tin — KHÔNG dội nguyên id sai mẫu (vd "A1B2C3").
    def id_tra_loi(tin, kq: str) -> str | None:
        if kq == "trung_id":
            return None
        if not isinstance(tin, dict) or not isinstance(tin.get("id"), str) or not MAU_ID.fullmatch(tin["id"]):
            return ""
        return tin["id"]

    lenh_sai = [{"ten": ten, "cua": CUA_CHINH, "nonce_hien_tai": n, "id_cuoi": ic, "tin": tin, "ket_qua": kq,
                 "id_tra_loi": id_tra_loi(tin, kq)}
                for ten, n, ic, tin, kq in sai]

    # ---- tin thô: chuỗi payload đúng từng byte, cho các ca mà đọc xong thành object là đã mất dấu vết
    # (JSON.parse coi 7.0 là 7 và lấy khóa sau khi trùng). Thiết bị phải đọc chuỗi này rồi mới kiểm.
    def gon(tin: dict) -> str:  # JSON gọn như server gửi
        return json.dumps(tin, separators=(",", ":"), ensure_ascii=False)
    mo_tho, dk7_tho = gon(mo), gon(dk7)
    assert '"vt":7,' in dk7_tho
    tho = [  # (tên, nonce hiện tại, id_cuoi, chuỗi thô, kết quả phải ra)
        ("hop_le: dung nguyen chuoi server gui", mo["nonce"], None, mo_tho, "hop_le"),
        ("hop_le: co dau cach, xuong dong CRLF, escape \\u006f trong gia tri", mo["nonce"], None,
         '{ "id" : "a1b2c3",\r\n  "lenh" : "m\\u006f",\n  "nonce" : "%s",\t"ky" : "%s" }\n' % (mo["nonce"], mo["ky"]),
         "hop_le"),
        ("sai_tham_so: vt viet 7.0 (so thuc, chu ky van dung)", dk7["nonce"], None,
         dk7_tho.replace('"vt":7,', '"vt":7.0,'), "sai_tham_so"),
        ("sai_tham_so: vt viet 7e0", dk7["nonce"], None, dk7_tho.replace('"vt":7,', '"vt":7e0,'), "sai_tham_so"),
        ("sai_tham_so: vt viet 70e-1", dk7["nonce"], None, dk7_tho.replace('"vt":7,', '"vt":70e-1,'), "sai_tham_so"),
        ("sai_dinh_dang: khoa trung id (JSON.parse / json.loads mac dinh lay khoa sau)", mo["nonce"], None,
         '{"id":"zz",' + mo_tho[1:], "sai_dinh_dang"),
        ("sai_dinh_dang: khoa trung lenh", mo["nonce"], None,
         mo_tho.replace('"lenh":"mo"', '"lenh":"xoa_the","lenh":"mo"'), "sai_dinh_dang"),
        ("sai_dinh_dang: khoa trung trong object long nhau", mo["nonce"], None,
         mo_tho[:-1] + ',"x":{"a":1,"a":2}}', "sai_dinh_dang"),
        ("sai_dinh_dang: NaN (json.loads mac dinh nhan, JSON.parse khong)", dk7["nonce"], None,
         dk7_tho.replace('"vt":7,', '"vt":NaN,'), "sai_dinh_dang"),
        ("sai_dinh_dang: JSON hong (dau phay cuoi)", mo["nonce"], None, mo_tho[:-1] + ',}', "sai_dinh_dang"),
    ]

    def id_tra_loi_tho(s: str, kq: str) -> str | None:  # không đọc được -> "" (bước 1)
        ok, tin = doc_tin_lenh(s)
        return id_tra_loi(tin, kq) if ok else ""

    tin_tho = [{"ten": ten, "cua": CUA_CHINH, "nonce_hien_tai": n, "id_cuoi": ic, "tho": s, "ket_qua": kq,
                "id_tra_loi": id_tra_loi_tho(s, kq)}
               for ten, n, ic, s, kq in tho]

    # ---- dữ liệu đi lên có ký (v2.4 — đóng rủi ro #1 / OWASP I4)
    su_kien = []
    for ten, cua, sk_goc in [
        ("nhatky mo bang the (co gio NTP)", CUA_CHINH, {
            "boot": 3, "stt": 7, "t": T_MAU, "su_kien": "mo", "cach": "the",
            "ma": "DE:AD:BE:EF", "lydo": "The hop le", "sai": 0,
        }),
        ("nhatky khoi_dong khong gio NTP (t = null)", CUA_SAU, {
            "boot": 1, "stt": 1, "t": None, "su_kien": "khoi_dong", "cach": "he_thong",
            "lydo": "Bat dien", "sai": 0,
        }),
    ]:
        c = chuoi_su_kien(NHA, cua, sk_goc)
        ky = hmac_sha256(k[cua], c).hex()
        su_kien.append({"ten": ten, "cua": cua, "chuoi_chuan": c, "ky": ky, "tin": {**sk_goc, "ky": ky}})

    trang_thai = []
    for ten, cua, tt_goc in [
        ("trangthai thuong (co gio NTP)", CUA_CHINH, {
            "t": T_MAU, "boot": 3, "cua": "khoa", "che_do": "thuong", "sai": 0,
            "so_the": 2, "van_tay": True, "so_van_tay": 1, "fw": "nop-2.4",
            "nonce": "0123456789abcdef", "uptime": 120, "heap": 115000,
            "con_lai": 0, "muc_khoa": 0, "hai_lop": False,
        }),
        ("trangthai khoa_tam + 2 lop (t = null)", CUA_SAU, {
            "t": None, "boot": 2, "cua": "khoa", "che_do": "khoa_tam", "sai": 5,
            "so_the": 1, "van_tay": False, "so_van_tay": 0, "fw": "nop-2.4",
            "nonce": "fedcba9876543210", "uptime": 45, "heap": 110000,
            "con_lai": 28, "muc_khoa": 1, "hai_lop": True,
        }),
    ]:
        c = chuoi_trang_thai(NHA, cua, tt_goc)
        ky = hmac_sha256(k[cua], c).hex()
        trang_thai.append({"ten": ten, "cua": cua, "chuoi_chuan": c, "ky": ky, "tin": {**tt_goc, "ky": ky}})

    return {
        "mo_ta": "Vector thử giao thức v2 khóa cửa (HMAC-SHA256 + nonce, ký cả tin đi lên v2.4). KHÓA THỬ CÔNG KHAI — không dùng "
                 "cho cửa thật. Định nghĩa: mqtt/README.md, mục \"Giao thức v2\".",
        "sinh_boi": "mqtt/tao-vector-thu.py (Python hmac); kiểm lại: dashboard/tests/ky-lenh.test.ts (node:crypto)",
        "k_goc_hex": K_GOC_HEX,
        "nha": NHA,
        "khoa_cua": [{"cua": c, "k_cua_hex": k[c].hex()} for c in (CUA_CHINH, CUA_SAU)],
        "lenh": lenh,
        "phan_hoi": phan_hoi,
        "su_kien": su_kien,
        "trang_thai": trang_thai,
        "lenh_sai": lenh_sai,
        "tin_tho": tin_tho,
    }


def kiem(du: dict) -> list[str]:
    """Tự kiểm bằng hàm kiem_lenh: ca đúng phải hop_le, ca sai phải ra đúng mã."""
    loi = []
    k = {x["cua"]: bytes.fromhex(x["k_cua_hex"]) for x in du["khoa_cua"]}
    for x in du["khoa_cua"]:
        if khoa_cua(du["k_goc_hex"], du["nha"], x["cua"]) != k[x["cua"]]:
            loi.append(f"K_cua lech: {x['cua']}")
    for ca in du["lenh"]:
        tin, cua = ca["tin"], ca["cua"]
        if chuoi_lenh(du["nha"], cua, tin) != ca["chuoi_chuan"] or tin["ky"] != ca["ky"]:
            loi.append(f"lenh lech: {ca['ten']}")
        kq = kiem_lenh(tin, k[cua], du["nha"], cua, tin["nonce"], None)
        if kq != ("hop_le", tin["id"]):
            loi.append(f"lenh '{ca['ten']}' ra {kq}, phai ('hop_le', {tin['id']!r})")
    for ca in du["phan_hoi"]:
        t = ca["tin"]
        chuoi = chuoi_phan_hoi(du["nha"], ca["cua"], t["id"], t["lydo"], t["nonce_moi"])
        if chuoi != ca["chuoi_chuan"] or not hmac.compare_digest(hmac_sha256(k[ca["cua"]], chuoi).hex(), t["ky"]):
            loi.append(f"phan hoi lech: {ca['ten']}")
    for ca in du.get("su_kien", []):
        t = ca["tin"]
        chuoi = chuoi_su_kien(du["nha"], ca["cua"], t)
        if chuoi != ca["chuoi_chuan"] or not hmac.compare_digest(hmac_sha256(k[ca["cua"]], chuoi).hex(), t["ky"]):
            loi.append(f"su kien lech: {ca['ten']}")
    for ca in du.get("trang_thai", []):
        t = ca["tin"]
        chuoi = chuoi_trang_thai(du["nha"], ca["cua"], t)
        if chuoi != ca["chuoi_chuan"] or not hmac.compare_digest(hmac_sha256(k[ca["cua"]], chuoi).hex(), t["ky"]):
            loi.append(f"trang thai lech: {ca['ten']}")
    for ca in du["lenh_sai"]:
        kq, id_ = kiem_lenh(ca["tin"], k[ca["cua"]], du["nha"], ca["cua"], ca["nonce_hien_tai"], ca["id_cuoi"])
        if kq != ca["ket_qua"]:
            loi.append(f"ca sai '{ca['ten']}' ra {kq}, phai {ca['ket_qua']}")
        if "id_tra_loi" not in ca:
            loi.append(f"ca sai '{ca['ten']}' thieu id_tra_loi")
        elif id_ != ca["id_tra_loi"]:
            loi.append(f"ca sai '{ca['ten']}' tra loi id {id_!r}, phai {ca['id_tra_loi']!r}")
    for ca in du.get("tin_tho", []):
        ok, tin = doc_tin_lenh(ca["tho"])
        kq, id_ = (kiem_lenh(tin, k[ca["cua"]], du["nha"], ca["cua"], ca["nonce_hien_tai"], ca["id_cuoi"])
                   if ok else ("sai_dinh_dang", ""))
        if kq != ca["ket_qua"] or id_ != ca["id_tra_loi"]:
            loi.append(f"tin tho '{ca['ten']}' ra {(kq, id_)}, phai {(ca['ket_qua'], ca['id_tra_loi'])}")
    if "tin_tho" not in du:
        loi.append("thieu muc tin_tho")
    return loi


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Sinh / kiem vector thu giao thuc v2")
    ap.add_argument("--kiem", action="store_true", help="chi kiem vector-thu.json hien co")
    a = ap.parse_args()
    if a.kiem:
        du = json.loads(FILE.read_text(encoding="utf-8"))
        if du != sinh():
            print("CANH BAO: file khac ban sinh lai tu dau (sua tay hoac doi ca thu?)")
    else:
        du = sinh()
        FILE.write_text(json.dumps(du, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        print(f"Da ghi {FILE.name}: {len(du['lenh'])} lenh, {len(du['phan_hoi'])} phan hoi, "
              f"{len(du['lenh_sai'])} ca sai, {len(du['tin_tho'])} tin tho")
    loi = kiem(du)
    for x in loi:
        print("LOI:", x)
    print("Tu kiem: DAT" if not loi else f"Tu kiem: {len(loi)} loi")
    sys.exit(1 if loi else 0)


if __name__ == "__main__":
    main()
