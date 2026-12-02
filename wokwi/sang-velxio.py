"""Chuyển một bài Wokwi (diagram.json + sketch.ino + libraries.txt) thành file zip mở được trên Velxio.

Velxio đọc được zip kiểu Wokwi, nhưng khác Wokwi ở mấy chỗ, script này sửa hết:
  1. Board ESP32 DevKit V1:  Wokwi "board-esp32-devkit-v1", chân "D32" "GND.1" "RX2"
                             Velxio "board-velxio-esp32",   chân "32"  "GND"   "16"
  2. Relay: Velxio không có module relay (IN/VCC/GND), chỉ có relay trần (COIL+/COIL-).
  3. Linh kiện Velxio không có -> dùng chip tự viết ở ../chip-tu-viet/<tên>/:
       board-mfrc522 (RC522 của Wokwi) -> chip-rc522
       chip-as608 (bài 3 khai báo sẵn)  -> chip-as608
  4. Chip tự viết cần nút để "đặt thẻ"/"đặt ngón" -> thêm nút + đoạn chép mức nút (xem dưới).
     Đoạn đó còn định kỳ bắt giao diện Velxio dựng lại mạch SPICE, không thì SPICE sập (CHAN_DON_SPICE),
     và giữ gương ở mức nhả lúc khởi động, không thì có "ngón ma" (CHO_NGHI_NUT).
  5. ID phần tử -> chữ thường (Velxio làm đèn nối qua relay không sáng nếu ID có chữ hoa, xem doi_id).
  6. File .h cục bộ (`#include "cau-hinh.h"` mà cau-hinh.h nằm trong thư mục bài) -> chép thẳng nội dung
     vào sketch.ino trong zip. Lý do: Velxio chỉ biên dịch/chuẩn hóa sketch chính — `#define WIFI_SSID`
     nằm trong file .h thì Velxio không đổi sang mạng ảo, và zip Velxio cũng không mang theo file .h.
     File có `#pragma once` được include ở nhiều chỗ thì chỉ chép một lần (như trình biên dịch).

Cách dùng:  python sang-velxio.py                       (mọi bài bai-* trong thư mục này)
            python sang-velxio.py bai-3-van-tay         (một bài trong thư mục này)
            python sang-velxio.py ../firmware-ban-nop   (thư mục bất kỳ, tương đối hoặc tuyệt đối)
            python sang-velxio.py thu-tls --ra D:/tam   (đặt zip vào thư mục khác)
Kết quả:    <tên thư mục>.velxio.zip đặt cạnh thư mục bài (Velxio -> File -> Import).
            Zip của bài có cau-hinh.h chứa luôn mật khẩu/khóa trong đó: *.velxio.zip đã bị .gitignore,
            đừng gửi file zip này cho ai.

Script khác dùng lại được:  tao_ban_velxio(thu_muc) trả về sơ đồ + sketch đã chuyển, không ghi file
(wokwi/chay-velxio.py dùng nó để biên dịch và chạy không cần trình duyệt).
"""
import json
import re
import sys
import zipfile
from pathlib import Path

GOC = Path(__file__).resolve().parent
THU_MUC_CHIP = GOC.parent / "chip-tu-viet"
ID_BOARD = "esp32"

DOI_CHAN = {"GND.1": "GND", "GND.2": "GND2", "RX2": "16", "TX2": "17"}

# Velxio không có "module relay" (IN/VCC/GND), chỉ có relay trần (cuộn dây COIL+/COIL-).
# Trong mô phỏng cho chân GPIO nuôi thẳng cuộn dây; mạch thật thì module đã có transistor lo việc này.
CHAN_RELAY = {"IN": "COIL+", "GND": "COIL-", "VCC": None}

# Chip tự viết nào cần nút gì: tên chân của chip -> nhãn nút trên mạch
NUT_CUA_CHIP = {
    "rc522": [("THE1", "DAT THE 1"), ("THE2", "DAT THE 2")],
    "as608": [("NGON1", "NGON 1"), ("NGON2", "NGON 2")],
}

# Velxio (bản 2026-09) không báo cho chip tự viết khi một NÚT NHẤN đổi mức chân;
# chip chỉ thấy chân do FIRMWARE điều khiển. Nên bản Velxio đi vòng:
#   nút -> GPIO trong NUT_GPIO (firmware bật INPUT_PULLUP)
#   một tác vụ FreeRTOS chép mức sang GPIO cùng vị trí trong GUONG_GPIO (firmware xuất ra)
#   chân của chip nối vào GUONG_GPIO -> chip thấy được.
# Chỉ chèn vào sketch trong file zip Velxio; sketch.ino gốc (cho mạch thật/Wokwi) giữ nguyên.
# Chân lấy theo thứ tự ưu tiên, BỎ QUA chân mạch đã dùng (Bài 6: màn TFT chiếm 2, 4, 15; bản nộp thêm đèn
# nền 21). Chỉ dùng chân CÓ trên board Velxio "esp32" (DevKit V1 30 chân): 34 35 32 33 25 26 27 14 12 13 15 2
# 4 16 17 5 18 19 21 22 23 + VP(36) VN(39). KHÔNG có GPIO 0: dây vào esp32:0 làm giao diện báo "Pin 0 not
# found on component esp32", chân chip nối vào đó không bao giờ thấy sườn (NGON 1 chết, 12/10/2026).
#   gương phải xuất được -> không dùng 34-39 (chỉ vào);
#   nút ưu tiên chân có INPUT_PULLUP (NUT_GPIO). QEMU không giả lập điện trở kéo: giao diện Velxio đặt mức
#   nghỉ 1 cho chân khi nhận sự kiện gpio_pull (firmware bật kéo lên). Chân 34-39 không có điện trở kéo nên
#   không có gpio_pull -> trên trình duyệt chân nằm ở 0 = nút như đang bị giữ, nhấn không ra sườn (NGON 1/2
#   ở 34/35 không chạy, 12/10/2026; chay-velxio.py tự đặt mức nghỉ nên che lỗi này).
# Board chỉ có 5 chân vừa xuất được vừa có kéo lên mà mạch chưa dùng ở bản nộp (12 13 14 22 33) và 6 ở Bài 6,
# trong khi 2 chip cần 4 nút + 4 gương = 8 chân. Nên khi hết NUT_GPIO, nút mới xuống NUT_GPIO_CHI_VAO, và
# tác vụ chép nút tự bật bit kéo lên FUN_PU trong thanh ghi IO_MUX của chân đó (xem doan_chep_nut): trên chip
# thật bit này vô tác dụng (34-39 không có điện trở kéo), nhưng Velxio đọc đúng bit này để phát gpio_pull
# (esp32_worker.py _refresh_pin_pulls) -> giao diện đặt mức nghỉ 1 như mọi nút INPUT_PULLUP.
# Bài 2-5 không đụng các chân này -> vẫn ra đúng cặp cũ 33->14, 13->12, 21->4, 22->2.
CHAN_BOARD = {"EN", "VN", "VP", "34", "35", "32", "33", "25", "26", "27", "14", "12", "13", "GND", "VIN", "3V3",
              "GND2", "15", "2", "4", "RX2", "16", "TX2", "17", "5", "18", "19", "21", "RX0", "TX0", "22", "23",
              "36", "39"}   # 36/39: giao diện tự đổi sang VP/VN
GUONG_GPIO = ["14", "12", "4", "2", "21", "22", "13", "33"]
NUT_GPIO = ["33", "13", "21", "22"]
NUT_GPIO_CHI_VAO = ["34", "35", "36", "39"]
CHAN_CHI_VAO = {"34", "35", "36", "37", "38", "39"}

# SPICE của Velxio trên trình duyệt sập sau vài chục giây (12/10/2026: "solve failed: Maximum call stack size
# exceeded" rồi "memory access out of bounds", nhãn "SPICE 0 nets", mọi nút chết tới khi tải lại trang).
# Đã khoanh được (bằng chứng: bao-mat/bang-chung/velxio-trinh-duyet.txt): mỗi sườn của một chân firmware có dây
# nối là một lệnh `alter` + `op` gửi ngspice (WASM, ngspice-interactive-worker). RC522 được hỏi liên tục nên chân
# SS (GPIO 5) cho 8-20 lệnh `op`/s; ngspice giữ lại mọi kết quả `op` và chỉ dọn khi giao diện dựng lại mạch
# (loadNetlist -> ngSpice_Reset). Dựng lại xảy ra khi bấm / nhả nút; dồn quá ~1500 lệnh `op` (~75 s không bấm
# gì) thì lần dựng lại đó tràn ngăn xếp WASM -> ngspice hỏng hẳn. Không sửa được Velxio từ đây, nên tác vụ
# chép nút (đằng nào cũng chỉ có trong bản Velxio) chủ động bắt giao diện dựng lại mạch đều đặn: lật bit kéo
# lên FUN_PU trong IO_MUX của một chân không nối gì -> backend phát gpio_pull -> giao diện gọi dựng lại mạch.
# Chân 37: không có trên board ESP32 nào của Velxio, nên không đụng dây nào. Trên chip thật bit này vô hại.
CHAN_DON_SPICE = "37"
CHU_KY_DON_SPICE = 1000   # số vòng 10 ms của tác vụ chép nút = 10 s (~200 lệnh op giữa hai lần dọn)

# "Ngón ma" lúc khởi động (13/10/2026, 1/5 lần Run trên trình duyệt: chip in "[as608] dat ngon 1 len cam bien" mà không
# ai bấm). Theo dõi WebSocket lúc Run: pinMode(OUTPUT) cho gương ra 0; vòng chép đầu tiên đọc chân nút 35 = 1 dù chưa
# có gpio_pull (QEMU của Velxio cho chân 35 đọc 1 sẵn, 33/34/36 đọc 0) -> gương 22 lên 1; gpio_pull của các chân nút
# tới sau đó ~100 ms. Chỉ cần chân nút lỡ đọc 0 một lần trước khi mức nghỉ ổn định là gương 22 có sườn xuống = chip
# tưởng đặt ngón 1. Nên gương được giữ ở mức nhả (1) từ lúc xuất ra, và chỉ bắt đầu chép khi chân nút đã đọc 1 LIÊN
# TỤC CHO_NGHI_NUT vòng 10 ms; đọc 0 trước đó thì đếm lại. Không ai bấm nút trong 2 s đầu (firmware còn đang
# setup(), "San sang" in ra 5–7 s sau Run), nên không mất cú bấm thật nào.
CHO_NGHI_NUT = 200        # số vòng 10 ms = 2 s

# `#include "x.h"` (dấu nháy kép, không phải <...>) — chỉ chép khi x.h có trong thư mục bài
INCLUDE_CUC_BO = re.compile(r'^[ \t]*#[ \t]*include[ \t]*"([^"\n]+)"[^\n]*$', re.MULTILINE)
PRAGMA_ONCE = re.compile(r"^[ \t]*#[ \t]*pragma[ \t]+once[^\n]*\n?", re.MULTILINE)


def doi_dau_noi(dau: str, id_cu: str, id_relay: set) -> str | None:
    part, _, chan = dau.partition(":")
    if part in id_relay:
        moi = CHAN_RELAY.get(chan, chan)
        return None if moi is None else f"{part}:{moi}"
    if part != id_cu:
        return dau
    chan = DOI_CHAN.get(chan, re.sub(r"^D(\d+)$", r"\1", chan))
    return f"{ID_BOARD}:{chan}"


def tim_thu_muc_bai(bai: str | Path) -> Path:
    """Tên bài trong wokwi/ (vd "bai-3-van-tay") hoặc đường dẫn bất kỳ (tương đối với chỗ đang đứng
    hoặc tuyệt đối). Ưu tiên đường dẫn có thật, rồi mới tới thư mục cùng tên trong wokwi/."""
    p = Path(bai)
    for ung_vien in ([p] if p.is_absolute() else [p, GOC / p]):
        if (ung_vien / "diagram.json").is_file() and (ung_vien / "sketch.ino").is_file():
            return ung_vien.resolve()
    raise SystemExit(f"Không thấy bài '{bai}': cần một thư mục có diagram.json và sketch.ino "
                     f"(tìm ở {p.resolve()} và {(GOC / p).resolve()})")


def chen_file_h(ma: str, thu_muc: Path, dang_mo: tuple[str, ...] = (),
                da_chen: set[Path] | None = None) -> str:
    """Thay mỗi dòng `#include "x.h"` bằng nội dung x.h nếu x.h nằm trong thư mục bài (chép lồng nhau).
    `#include "..."` trỏ tới file không có trong thư mục (vd thư viện viết kiểu "DHT.h") giữ nguyên.

    File có `#pragma once` chỉ được chép ở lần include đầu tiên; các lần sau (từ sketch hay từ một .h
    khác) thay bằng một dòng chú thích, đúng như trình biên dịch làm. Lý do: trong zip mọi thứ nằm
    chung một sketch.ino, `#pragma once` phải bỏ (trong file chính nó vô tác dụng), nên chép hai lần là
    định nghĩa trùng (vd `redefinition of 'const char CA_CERT []'`). `da_chen` là tập đường dẫn đã chép,
    dùng chung cho mọi tầng đệ quy."""
    if da_chen is None:
        da_chen = set()

    def thay(m: re.Match) -> str:
        ten = m.group(1)
        file_h = (thu_muc / ten).resolve()
        if not file_h.is_file():
            mau = file_h.with_name(file_h.stem + ".mau" + file_h.suffix)    # cau-hinh.h -> cau-hinh.mau.h
            if mau.is_file():
                raise SystemExit(f"Thiếu {file_h}: tạo nó từ {mau.name} (xem README trong {thu_muc.name})")
            return m.group(0)
        tho = file_h.read_text(encoding="utf-8")
        if file_h in da_chen and PRAGMA_ONCE.search(tho):
            return f"// [Velxio] {ten} da chen o tren (#pragma once) -> khong chep lan nua"
        if ten in dang_mo:
            raise SystemExit(f"File .h include vòng tròn: {' -> '.join(dang_mo + (ten,))}")
        da_chen.add(file_h)
        noi_dung = PRAGMA_ONCE.sub("", tho)   # "#pragma once in main file"
        noi_dung = chen_file_h(noi_dung, file_h.parent, dang_mo + (ten,), da_chen).rstrip("\n")
        return (f"// ===== [Velxio] noi dung {ten} chen vao day (Velxio chi bien dich sketch chinh) =====\n"
                f"{noi_dung}\n"
                f"// ===== [Velxio] het {ten} =====")
    return INCLUDE_CUC_BO.sub(thay, ma)


def tao_ban_velxio(bai: str | Path) -> dict:
    """Chuyển một bài sang dạng Velxio, KHÔNG ghi file. Trả về:
    {thu_muc, so_do (dict diagram.json), sketch (str), libraries (str|None), chips [tên chip tự viết]}."""
    thu_muc = tim_thu_muc_bai(bai)
    so_do = json.loads((thu_muc / "diagram.json").read_text(encoding="utf-8"))

    board = next(p for p in so_do["parts"] if p["type"] == "board-esp32-devkit-v1")
    id_cu = board["id"]
    board["type"] = "board-velxio-esp32"
    board["id"] = ID_BOARD

    id_relay = set()
    for p in so_do["parts"]:
        if p["type"] == "wokwi-relay-module":
            p["type"] = "wokwi-relay"
            # Mô phỏng cho GPIO 3,3 V nuôi thẳng cuộn dây. Velxio mặc định cuộn 5 V, tiếp điểm chỉ đóng
            # khi cuộn > 3,75 V (SW Vt=3 Vh=0.75) -> GPIO không bao giờ đóng được NO. Ô chọn trên giao
            # diện Velxio chỉ có 5/12/24 nên phải ghi ở đây (ví dụ ESP32 của chính Velxio cũng đặt 3.3).
            p.setdefault("attrs", {})["coil_voltage"] = 3.3
            id_relay.add(p["id"])
        elif p["type"] == "board-mfrc522":                 # RC522 có sẵn của Wokwi
            p["type"] = "chip-rc522"
            uid = p.get("attrs", {}).get("uid")
            p["attrs"] = {"uid1": uid} if uid else {}

    day_moi = []
    for a, b, mau, duong in so_do["connections"]:
        if a.startswith("$serialMonitor") or b.startswith("$serialMonitor"):
            continue  # Velxio tự nối Serial, không cần dây ảo này
        a, b = doi_dau_noi(a, id_cu, id_relay), doi_dau_noi(b, id_cu, id_relay)
        if a and b:
            day_moi.append([a, b, mau, duong])
    so_do["connections"] = day_moi

    chips = [p for p in so_do["parts"] if p["type"].startswith("chip-")]
    cap_guong = gan_nut_cho_chip(so_do, chips)
    khong_co = sorted({dau.split(":", 1)[1] for day in so_do["connections"] for dau in day[:2]
                       if dau.startswith(f"{ID_BOARD}:")} - CHAN_BOARD)
    if khong_co:
        raise SystemExit(f"Board ESP32 của Velxio không có chân {khong_co} (dây vào đó không nối được gì)")
    doi_id(so_do)

    sketch = chen_file_h((thu_muc / "sketch.ino").read_text(encoding="utf-8"), thu_muc)
    # Sketch dùng `#ifdef VELXIO` cho chỗ Velxio khác mạch thật (vd Bài 6: Velxio chỉ có màn ILI9341)
    sketch = "#define VELXIO 1  // [Velxio] chi co trong ban Velxio\n" + sketch
    if cap_guong:
        # GPIO_PIN_MUX_REG + FUN_PU cho nút ở chân 34-39 và cho việc dọn SPICE (doan_chep_nut); #include phải ở
        # cấp file, không chèn được vào trong setup()
        dong = sketch.index("\n") + 1
        sketch = (sketch[:dong] + '#include "soc/gpio_periph.h"  // [Velxio] GPIO_PIN_MUX_REG, FUN_PU (tac vu chep nut)\n'
                  + sketch[dong:])
        sketch = re.sub(r"(void\s+setup\s*\(\s*\)\s*\{\n)", lambda m: m.group(1) + doan_chep_nut(cap_guong),
                        sketch, count=1)

    thu_vien = thu_muc / "libraries.txt"
    return {
        "thu_muc": thu_muc,
        "so_do": so_do,
        "sketch": sketch,
        "libraries": thu_vien.read_text(encoding="utf-8") if thu_vien.exists() else None,
        "chips": sorted({p["type"][len("chip-"):] for p in chips}),
    }


def chuyen(bai: str | Path, ra: Path | None = None) -> Path:
    """Tạo <tên thư mục>.velxio.zip (mặc định đặt cạnh thư mục bài). Trả về đường dẫn zip."""
    ban = tao_ban_velxio(bai)
    thu_muc = ban["thu_muc"]
    dich = (Path(ra) if ra else thu_muc.parent) / f"{thu_muc.name}.velxio.zip"
    with zipfile.ZipFile(dich, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("diagram.json", json.dumps(ban["so_do"], ensure_ascii=False, indent=2))
        z.writestr("sketch.ino", ban["sketch"])
        if ban["libraries"] is not None:
            z.write(thu_muc / "libraries.txt", "libraries.txt")
        for ten in ban["chips"]:
            for duoi in ("chip.c", "chip.json"):
                nguon = THU_MUC_CHIP / ten / f"{ten}.{duoi}"
                if not nguon.exists():
                    raise SystemExit(f"Thiếu {nguon} cho phần tử chip-{ten}")
                z.write(nguon, f"{ten}.{duoi}")
    return dich


def doi_id(so_do: dict) -> None:
    """ID phần tử -> chữ thường, '-' -> '_'. Velxio (bản 2026-09) cất dòng điện SPICE dưới khóa chữ
    thường (CircuitSimulationService.publishFromLastResult) nhưng LED tra `v_<id>_sense` giữ nguyên chữ
    hoa (parts/BasicParts.ts) -> đèn `ledXanh` không đọc được dòng, rơi về kiểu số "anode HIGH và
    cathode LOW". Đèn nối thẳng GPIO vẫn sáng nhờ thế, đèn sau tiếp điểm relay (~1,8 V) thì tắt mãi."""
    moi = {p["id"]: p["id"].lower().replace("-", "_") for p in so_do["parts"]}
    if len(set(moi.values())) != len(moi):
        raise SystemExit(f"Hai phần tử trùng ID sau khi hạ chữ thường: {sorted(moi)}")
    for p in so_do["parts"]:
        p["id"] = moi[p["id"]]
    for day in so_do["connections"]:
        for i in (0, 1):
            part, _, chan = day[i].partition(":")
            day[i] = f"{moi.get(part, part)}:{chan}"


def gan_nut_cho_chip(so_do: dict, chips: list) -> list[tuple[str, str]]:
    """Thêm nút cho mỗi chân cần nút của mỗi chip. Trả về các cặp (GPIO nút, GPIO gương)."""
    can = [(chip, chan, nhan) for chip in chips for chan, nhan in NUT_CUA_CHIP.get(chip["type"][len("chip-"):], [])]
    da_dung = {dau.split(":", 1)[1] for day in so_do["connections"] for dau in day[:2]
               if dau.startswith(f"{ID_BOARD}:")}
    guong = [g for g in GUONG_GPIO if g not in da_dung][:len(can)]
    nut_trong = [n for n in NUT_GPIO + NUT_GPIO_CHI_VAO if n not in da_dung and n not in guong][:len(can)]
    if len(guong) < len(can) or len(nut_trong) < len(can):
        raise SystemExit(f"Hết GPIO trống cho nút của chip tự viết (mạch đã dùng {sorted(da_dung)})")
    cap = []
    for i, (chip, chan, nhan) in enumerate(can):
        gpio_nut, gpio_guong = nut_trong[i], guong[i]
        nut = f"nut{chip['id']}{chan}"
        so_do["parts"].append({
            "type": "wokwi-pushbutton", "id": nut,
            "top": chip["top"] + 150, "left": chip["left"] + (i % 2) * 110,
            "attrs": {"color": ["blue", "red"][i % 2], "label": nhan},
        })
        so_do["connections"] += [
            [f"{chip['id']}:{chan}", f"{ID_BOARD}:{gpio_guong}", "blue", []],
            [f"{nut}:1.r", f"{ID_BOARD}:{gpio_nut}", "blue", []],
            [f"{nut}:2.r", f"{ID_BOARD}:GND", "black", []],
        ]
        cap.append((gpio_nut, gpio_guong))
    return cap


def doan_chep_nut(cap: list[tuple[str, str]]) -> str:
    """Code chèn vào đầu setup(): bật kéo lên cho nút, xuất ra chân gương ở mức nhả, tác vụ chép mức (chỉ chép
    khi nút đã ở mức nghỉ đủ CHO_NGHI_NUT vòng) + dọn SPICE."""
    mo_ta = ", ".join(f"{n}->{g}" for n, g in cap)
    # 34-39 không có điện trở kéo lên (pinMode INPUT_PULLUP làm ESP-IDF in lỗi và không đặt gì) -> INPUT rồi
    # tự bật bit FUN_PU trong IO_MUX: vô tác dụng trên chip thật, nhưng là thứ Velxio đọc để phát gpio_pull
    # (giải thích ở NUT_GPIO_CHI_VAO). Bài không có nút ở 34-39 ra đúng đoạn mã như trước.
    keo_len = " ".join(f"pinMode({n}, INPUT); REG_SET_BIT(GPIO_PIN_MUX_REG[{n}], FUN_PU);" if n in CHAN_CHI_VAO
                       else f"pinMode({n}, INPUT_PULLUP);" for n, _ in cap)
    # Gương xuất ra rồi đặt ngay mức nhả (1); chỉ chép khi nút đã ở mức nghỉ đủ CHO_NGHI_NUT vòng (giải thích ở
    # CHO_NGHI_NUT) -> gương không bao giờ có sườn xuống lúc khởi động.
    xuat = " ".join(f"pinMode({g}, OUTPUT); digitalWrite({g}, HIGH);" for _, g in cap)
    chep = " ".join(f"{{ int m = digitalRead({n}); if (nghi[{k}] < {CHO_NGHI_NUT}) nghi[{k}] = m ? nghi[{k}] + 1 : 0; "
                    f"digitalWrite({g}, nghi[{k}] >= {CHO_NGHI_NUT} ? m : HIGH); }}"
                    for k, (n, g) in enumerate(cap))
    chu_thich_chi_vao = ""
    if any(n in CHAN_CHI_VAO for n, _ in cap):
        chu_thich_chi_vao = ("  // [Velxio] nut o chan 34-39: bat bit keo len trong IO_MUX de Velxio phat gpio_pull "
                             "(muc nghi 1); chip that khong co dien tro keo o cac chan nay\n")
    # Dọn SPICE (giải thích ở CHAN_DON_SPICE): mỗi CHU_KY_DON_SPICE vòng 10 ms bật bit kéo lên của chân 37 (không
    # có trên board nào) rồi tắt sau 300 ms -> Velxio phát 2 gpio_pull -> giao diện dựng lại mạch SPICE.
    don = (f"if (i % {CHU_KY_DON_SPICE} == 0) REG_SET_BIT(GPIO_PIN_MUX_REG[{CHAN_DON_SPICE}], FUN_PU); "
           f"if (i % {CHU_KY_DON_SPICE} == 30) REG_CLR_BIT(GPIO_PIN_MUX_REG[{CHAN_DON_SPICE}], FUN_PU);")
    return (
        f"  // [Velxio] chep muc nut ({mo_ta}) de chip tu viet doc duoc — chi co trong ban Velxio\n"
        f"{chu_thich_chi_vao}"
        f"  // [Velxio] guong giu muc nha (1) toi khi nut da o muc nghi {CHO_NGHI_NUT // 100} s lien tuc: khong co "
        f"'ngon ma' luc khoi dong (xem sang-velxio.py)\n"
        f"  // [Velxio] moi {CHU_KY_DON_SPICE // 100} s lat bit keo len chan {CHAN_DON_SPICE} (khong noi gi) -> "
        f"Velxio dung lai mach SPICE, khong de ngspice tich 'op' toi muc sap (xem sang-velxio.py)\n"
        f"  {keo_len}\n"
        f"  {xuat}\n"
        f"  xTaskCreate([](void *) {{ uint16_t nghi[{len(cap)}] = {{}}; for (uint32_t i = 0;; i++) {{ {chep} {don} "
        f"vTaskDelay(10); }} }}, \"chepNut\", 2048, NULL, 1, NULL);\n"
    )


def main(doi_so: list[str]) -> None:
    for luong in (sys.stdout, sys.stderr):   # Git Bash/ống dẫn trên Windows mặc định cp1252 -> lỗi chữ có dấu
        luong.reconfigure(encoding="utf-8", errors="replace")
    ra = None
    if "--ra" in doi_so:
        i = doi_so.index("--ra")
        if i + 1 >= len(doi_so):
            raise SystemExit("--ra cần một thư mục")
        ra = Path(doi_so[i + 1])
        ra.mkdir(parents=True, exist_ok=True)
        doi_so = doi_so[:i] + doi_so[i + 2:]
    # Không ghi tên bài -> mọi bài bai-* (thư mục thử nghiệm như thu-tls/ phải gọi đích danh)
    bai = doi_so or sorted(p.name for p in GOC.iterdir() if p.name.startswith("bai-") and (p / "diagram.json").exists())
    for b in bai:
        dich = chuyen(b, ra)
        print("->", dich.name if dich.parent == GOC else dich)


if __name__ == "__main__":
    main(sys.argv[1:])
