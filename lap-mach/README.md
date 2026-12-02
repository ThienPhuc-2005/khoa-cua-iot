# Bài 0 — Lắp mạch thật

Bài 1–6 chạy trên mô phỏng. Bài này đưa nó ra mạch thật **từng bước một**: lắp một phần → đo → chạy
sketch kiểm tra → **đạt** mới lắp phần tiếp. Gặp lỗi thì chỉ cần nghi phần vừa lắp.

> **Firmware bản nộp** nằm ở `../firmware-ban-nop/` (TLS + lệnh ký + khóa tạm tăng dần + 2 lớp…). Dùng
> Bài 1–6 để lắp-đo từng khối như dưới đây; khi mọi khối đã đạt thì nạp firmware bản nộp (xem
> `../firmware-ban-nop/README.md` mục "Nạp mạch thật"). Khác chân duy nhất: đèn nền màn ở **GPIO21**.

> In trang này ra, đánh dấu ☐ → ☑ khi đạt. Ghi số đo vào chỗ `___` — sau này viết báo cáo dùng luôn.

**Ba luật không được phá** (phá là cháy linh kiện):

1. **Chỉnh LM2596 ra đúng 5,0 V bằng đồng hồ TRƯỚC khi nối vào ESP32.** Module mới mua thường ra
   gần bằng điện áp vào (12 V) → cắm thẳng là cháy ESP32.
2. **RC522 và màn ST7735 cấp 3,3 V** (chân `3V3` của ESP32), không bao giờ 5 V.
3. **Mọi thao tác đấu/tháo dây: rút nguồn 12 V và cáp USB trước.**

---

## Bước 0 — Chuẩn bị (trước khi linh kiện về)

**Dụng cụ:** đồng hồ vạn năng (bắt buộc), breadboard, dây cắm đực-cái + đực-đực, tua vít nhỏ (chỉnh
LM2596, siết cầu đấu relay), mỏ hàn (nếu module giao chưa hàn chân header).

**Máy tính:**

- ☐ Arduino IDE 2 + gói **esp32 by Espressif** bản **3.x** (giống Velxio — bẫy chân Serial2 ở bản 3.x).
- ☐ Board chọn **ESP32 Dev Module** (hoặc **DOIT ESP32 DEVKIT V1**).
- ☐ Driver **CH340** (board nhóm mua dùng chip này). Cắm USB → Device Manager hiện `USB-SERIAL CH340 (COMx)`.
- ☐ Thư viện (Library Manager): `MFRC522`, `Adafruit Fingerprint Sensor Library`, `PubSubClient`,
  `ArduinoJson`, `Adafruit GFX Library`, `Adafruit ST7735 and ST7789 Library`.

**Đọc trước thông số đúng loại đã mua** (trang shop / chữ in trên module) — ghi lại:

| Linh kiện        | Cần biết                                                                           | Ghi   |
| ---------------- | ---------------------------------------------------------------------------------- | ----- |
| Cảm biến vân tay | Mẫu (AS608 / R307 / R503…) và **điện áp cấp** — AS608 chuẩn 3,3 V; R307 cần ~5 V   | `___` |
| Chốt khóa G51    | 12 V, dòng ~0,6 A; **thời gian cấp điện tối đa** (nhiều chốt tủ chỉ chịu vài giây) | `___` |
| Module relay     | Có jumper **H/L**? Cuộn 5 V?                                                       | `___` |
| Màn 1.8"         | Chip ST7735 (thường "R" hoặc "S"); chân VCC nhận 3,3 V hay 5 V                     | `___` |

---

## Sơ đồ đấu tổng (đích cuối cùng)

```
                 +12V ──────────────┬──────────────► relay COM
 Adapter 12V 2A                     │
                 GND ──┬────────────┼────────── GND chung (MỌI GND nối về đây)
                       │            │
                 LM2596 IN+/IN-  ◄──┘
                 LM2596 OUT+ (5,0 V) ──► ESP32 VIN  +  relay VCC
                 LM2596 OUT- ─────────► GND chung

 relay NO ──► chốt (+)        1N5406: vạch (catot) ở chốt (+), đầu kia ở chốt (−)
 chốt (−) ──► GND chung
```

| Linh kiện  | Chân module → ESP32                                                                  |
| ---------- | ------------------------------------------------------------------------------------ |
| RC522      | SDA→D5 · SCK→D18 · MOSI→D23 · MISO→D19 · RST→D27 · 3.3V→3V3 · GND · (IRQ bỏ trống)   |
| Vân tay    | TX cảm biến→**RX2 (D16)** · RX cảm biến→**TX2 (D17)** · nguồn theo bảng bước 0 · GND |
| Relay      | IN→D26 · VCC→5 V (LM2596) · GND                                                      |
| Còi        | (+)→D25 · (−)→GND (còi có mạch 3 chân: I/O→D25, VCC→3V3, GND)                        |
| Nút Exit   | một chân→D32 · chân kia→GND (không cần điện trở — dùng kéo lên bên trong)            |
| Màn ST7735 | CS→D15 · RST→D4 · A0/DC→D2 · SDA/MOSI→D23 · SCK→D18 · VCC→3V3 · LED→3V3¹ · GND       |

¹ **Firmware bản nộp** (`../firmware-ban-nop/`) tắt/bật đèn nền để tiết kiệm điện bằng **GPIO21** thay vì
nối `LED→3V3`. **Đo trước rồi mới nối** (đèn nền là LED trắng, sụt ~2,9–3,2 V — đừng thêm điện trở nối tiếp
kiểu "~100 Ω": từ 3,3 V chỉ còn vài phần mười vôn cho điện trở, dòng còn 1–4 mA, màn tối hẳn):

- ☐ Đồng hồ thang mA nối tiếp giữa `3V3` và chân `LED` của màn (màn đã cấp VCC/GND). Dòng `I_LED` = `___` mA.
- **`I_LED` ≤ ~12 mA** (module có sẵn điện trở hoặc transistor trên mạch — loại hay gặp): nối **thẳng**
  `LED → D21`, không thêm gì. Chân GPIO ESP32 cấp ~20 mA thoải mái.
- **`I_LED` > ~12 mA**: qua khóa **P-MOSFET phía nguồn** (AO3401 / SI2301): S→3V3, D→`LED`, G→D21 qua 100 Ω,
  điện trở 10 kΩ nối G–S. Khóa này **sáng khi D21 = LOW** → trong `sketch.ino` đổi `DEN_NEN_SANG = LOW`.
  (Không dùng NPN phía GND: đa số module nối sẵn cực âm đèn nền về GND trên mạch.)

Bài 1–6 và ai muốn đèn luôn sáng thì cứ nối `LED→3V3` (firmware bản nộp vẫn chạy, chỉ là không tắt được đèn).

Màu dây của cảm biến vân tay mỗi shop một kiểu — **dò theo chữ in trên module**, không theo màu.

---

## Bước 1 — ESP32 sống (chỉ USB)

Cắm ESP32 trần vào máy (chưa nối gì khác). Mở **File → Examples → 01.Basics → Blink**, nạp.

- ☐ Nạp được. Kẹt ở `Connecting....___` thì **giữ nút BOOT** trên board đến khi chạy % nạp.
- ☐ LED xanh trên board (GPIO2) nháy.
- ☐ Serial Monitor 115200: nhấn nút EN thấy chữ `rst:0x1 (POWERON_RESET)...`.

Lỗi thường gặp: không thấy cổng COM → thiếu driver CH340 hoặc **cáp USB chỉ sạc** (không có dây
dữ liệu) — đổi cáp.

## Bước 2 — Nguồn 12 V → 5 V

Chưa nối ESP32. Adapter 12 V → `IN+ / IN-` của LM2596.

- ☐ Đo `IN`: `___` V (≈ 12 V).
- ☐ Vặn biến trở LM2596 (vặn nhiều vòng, đo liên tục) đến khi `OUT` = **5,0 V** (4,9–5,1). Ghi: `___` V.
- ☐ Rút USB. Nối `OUT+` → `VIN`, `OUT-` → `GND` của ESP32. Cắm 12 V → LED nguồn ESP32 sáng, Blink vẫn nháy.
- ☐ Đo lại `VIN` khi ESP32 chạy: `___` V. Đo chân `3V3`: `___` V (≈ 3,3).

Từ đây về sau: **lúc nạp code qua USB thì rút dây 5 V vào VIN** (giữ GND chung) — tránh hai nguồn
5 V đánh nhau (tùy board có hay không có diode chặn, đừng đánh cược).

## Bước 3 — Relay + nút Exit (sketch **Bài 1**)

Đấu relay (IN, VCC 5 V, GND) và nút Exit. **Chưa nối chốt.** Jumper relay đặt **H**.

- ☐ Mới cấp điện: relay **không** hút (không có tiếng "tách"). Nếu hút ngay → jumper đang L, hoặc
  module này kích mức thấp: đổi `RELAY_HUT = LOW` trong code.
- ☐ Nhấn Exit: nghe "tách", đèn trên module relay sáng 4 s rồi tắt. Serial: `[MO]   Chot da mo, tu khoa sau 4 giay`.
- ☐ Đo thông mạch (đồng hồ ở thang kêu bíp): `COM–NC` kêu lúc nghỉ, `COM–NO` kêu lúc hút.

Vì sao chọn **H**: ESP32 khởi động lại / treo thì chân thả nổi → relay nghỉ → chốt **khóa**. Kích mức
thấp (L) thì lúc khởi động có khoảnh khắc chân ở LOW → cửa có thể tự mở.

Relay không hút dù IN = 3,3 V: một số module 5 V cần mức cao hơn 3,3 V ở chế độ H — thử jumper L +
`RELAY_HUT = LOW` (chấp nhận nhược điểm ở trên), hoặc dùng module relay ghi "3V/5V trigger".

## Bước 4 — Chốt khóa 12 V + diode

Rút nguồn. Đấu: `+12V → COM`, `NO → chốt (+)`, `chốt (−) → GND chung`. **Diode 1N5406 song song
chốt**: vạch trắng (catot) về phía `chốt (+)`. Chân 1N5406 dày, không cắm vừa breadboard: bắt
thẳng vào cầu đấu hai đầu chốt hoặc hàn.

- ☐ Kiểm tra lại chiều diode **trước khi** cắm điện (lắp ngược = chập 12 V khi relay hút).
- ☐ Nhấn Exit: chốt rút vào 4 s rồi bật ra.
- ☐ **ESP32 không khởi động lại** khi chốt hút/nhả (Serial không in lại dòng `rst:`).
- ☐ Đo `VIN` đúng lúc chốt hút: `___` V (không nên dưới ~4,7 V).

ESP32 tự reset khi chốt hút = nguồn sụt: thêm **tụ 470–1000 µF** ngay `OUT+/OUT-` của LM2596 (chân
dài = +), dây 12 V cho chốt đi riêng, dày, ngắn; adapter phải đủ 2 A.

## Bước 5 — Còi + RC522 (sketch **Bài 2**)

Đấu còi và RC522 (**3,3 V**). Nếu được, nạp trước ví dụ **File → Examples → MFRC522 → DumpInfo**
(sửa `SS_PIN 5`, `RST_PIN 27`):

- ☐ Serial in `Firmware Version: 0x92` (hoặc `0x91`; hàng nhái hay ra `0x12`/`0x88` — vẫn thường đọc
  được). Ra `0x00` hoặc `0xFF` = **chưa giao tiếp được** → soát lại SDA/SCK/MOSI/MISO, nguồn 3,3 V.
- ☐ Đặt thẻ / móc khóa từ lên: in ra UID. (Bỏ qua DumpInfo cũng được: Bài 2 in `Quet the UID = A1:B2:C3:D4`.)
  Ghi UID từng thẻ:

| Thẻ                       | UID           |
| ------------------------- | ------------- |
| Thẻ trắng (sẽ làm MASTER) | `__:__:__:__` |
| Móc khóa xanh             | `__:__:__:__` |

Rồi nạp **Bài 2**, sửa mảng `THE_HOP_LE` theo UID vừa ghi (chuỗi in hoa, dạng `"DE:AD:BE:EF"`):

- ☐ Thẻ đúng: còi "bíp" ngắn, chốt mở. Thẻ lạ: còi dài, không mở. Nút Exit vẫn mở.
- ☐ Đọc được khi thẻ cách đầu đọc ~1–3 cm.

## Bước 6 — Vân tay (sketch **Bài 3**)

Đấu cảm biến: **TX cảm biến → D16, RX cảm biến → D17** (bắt chéo), nguồn đúng loại đã ghi ở bước 0.

- ☐ Serial in `Cam bien van tay OK: suc chua ..., dang luu ... mau` (`verifyPassword()` thành công).
  Không thấy → đảo thử TX/RX; kiểm tra nguồn; tốc độ 57600 (mặc định AS608).
- ☐ Gõ `dk 1` → làm theo hướng dẫn đặt ngón 2 lần → `[DK] Xong`. Đăng ký thêm 1–2 ngón: `dk 2`…
- ☐ Đặt ngón đã đăng ký: mở cửa. Ngón khác: báo sai.
- ☐ Gõ `ds`: đúng số mẫu đã đăng ký.

Bẫy core 3.x: sketch phải có `Serial2.begin(57600, SERIAL_8N1, 16, 17)` **trước** `van_tay.begin()` —
không thì Serial2 chạy ở chân 4/25 và cảm biến "không trả lời" (Velxio che lỗi này; Bài 3–6 đã sửa).

## Bước 7 — Màn ST7735 (ví dụ của thư viện)

Đấu màn (**3,3 V**). Mở **File → Examples → Adafruit ST7735 and ST7789 Library → graphicstest**, sửa
`TFT_CS 15`, `TFT_RST 4`, `TFT_DC 2`; dùng dòng khởi tạo `tft.initR(INITR_BLACKTAB)`.

- ☐ Màn chạy hết bộ hình mẫu, chữ không bị gương/ngược.
- ☐ Màu đúng (đỏ ra đỏ, không ra xanh). Sai màu hoặc mép có viền nhiễu 1–2 hàng điểm → đổi
  `INITR_BLACKTAB` thành `INITR_GREENTAB` (hoặc `INITR_REDTAB`). Loại đúng là: `___` — ghi lại, sửa luôn
  trong `batManHinh()` của Bài 6.
- ☐ Sau khi gắn màn, **RC522 vẫn đọc thẻ** (chạy lại Bài 2) — hai cái chung SPI.

Gắn màn xong mà **không nạp code được nữa** (kẹt `Connecting...`): GPIO2 (DC) và GPIO15 (CS) là chân
ESP32 đọc lúc khởi động. Giữ BOOT khi nạp; vẫn kẹt thì rút dây DC lúc nạp rồi cắm lại.

## Bước 8 — Gộp: Bài 4 → Bài 5 → Bài 6

1. **Bài 4** (chưa mạng): sửa `THE_MASTER` = UID thẻ trắng ở bước 5. Ở đây UID là mảng byte, không phải
   chuỗi: `A1:B2:C3:D4` viết thành `{0xA1, 0xB2, 0xC3, 0xD4}`. Bài 6 có hằng `THE_MASTER` giống vậy.
   - ☐ Quẹt MASTER rồi quẹt móc khóa → `Da THEM the`. Móc khóa mở được cửa.
   - ☐ Sai 5 lần → khóa tạm 30 s; Exit **vẫn mở** khi khóa tạm.
   - ☐ Rút điện, cắm lại → thẻ đã thêm vẫn còn (NVS).
2. **Bài 5** (MQTT): sửa `#define WIFI_SSID` / `WIFI_PASS` = WiFi **2,4 GHz** (ESP32 không bắt 5 GHz).
   Đổi `nhom3-a7f2` trong `GOC_TOPIC` nếu nhóm đã đổi (khớp `mqtt/cau_hinh.py` và dashboard).
   - ☐ Serial: `[WIFI] Da noi` → `[MQTT] Da noi`.
   - ☐ Dashboard (`npm run dev` trong `khoa-cua/dashboard`): cửa **Online**, quẹt thẻ thấy nhật ký.
   - ☐ Bấm **Mở cửa** trên dashboard → chốt mở.
   - ☐ Rút điện ESP32 → dashboard báo **Offline** trong ~15–30 s (broker chờ hết keepalive).
3. **Bài 6** (đủ cả màn): sửa tab màn (bước 7) + WiFi như Bài 5.
   - ☐ Màn hiện `DA KHOA`, chấm **MQTT** xanh, giờ đúng.
   - ☐ Quẹt thẻ / đặt ngón / Exit / lệnh từ xa đều hiện lên màn.

## Bước 9 — Thử những ca xấu (đưa vào báo cáo)

| Làm                                | Phải thấy                                       | Đạt |
| ---------------------------------- | ----------------------------------------------- | --- |
| Rút dây mạng / tắt WiFi            | Thẻ, vân tay, Exit **vẫn chạy**; màn `MAT MANG` | ☐   |
| Bật lại WiFi                       | Tự nối lại, nhật ký lúc mất mạng được gửi bù    | ☐   |
| Rút 12 V khi cửa đang khóa         | Chốt **vẫn khóa** (relay nghỉ)                  | ☐   |
| Nhấn EN (reset) ESP32              | Chốt không tự mở lúc khởi động                  | ☐   |
| Bấm Exit thật nhanh nhiều lần      | Lần nào cũng mở                                 | ☐   |
| Chốt hút liên tục (mở 10 lần liền) | ESP32 không reset; chốt không nóng bất thường   | ☐   |

---

## Bảng lỗi nhanh

| Hiện tượng                               | Nghi đầu tiên                                                  |
| ---------------------------------------- | -------------------------------------------------------------- |
| Không có cổng COM                        | Driver CH340 / cáp USB chỉ sạc                                 |
| `Connecting.....` mãi                    | Giữ BOOT; đã gắn màn thì rút dây DC (GPIO2) lúc nạp            |
| ESP32 reset mỗi khi relay/chốt hoạt động | Nguồn sụt: tụ 1000 µF, adapter đủ 2 A, dây chốt đi riêng       |
| Relay hút ngay khi cấp điện              | Jumper đang L, hoặc đổi `RELAY_HUT`                            |
| RC522 `Firmware Version: 0x00/0xFF`      | Sai dây SPI, hoặc RC522 đang lấy 5 V (có thể đã hỏng)          |
| RC522 đọc được rồi, gắn màn vào thì hết  | CS màn (D15) không ở mức cao lúc RC522 chạy; soát dây MISO     |
| Vân tay "không thấy cảm biến"            | TX/RX chưa bắt chéo; sai nguồn; thiếu `Serial2.begin(…16, 17)` |
| Màn trắng xóa                            | Sai chân CS/DC/RST, hoặc chưa cấp LED/VCC                      |
| Màn sai màu / lệch mép                   | Đổi `INITR_BLACKTAB` ↔ `GREENTAB` ↔ `REDTAB`                   |
| Không nối được WiFi                      | WiFi 5 GHz; sai mật khẩu; tên WiFi có dấu tiếng Việt           |
| Dashboard không thấy cửa                 | `GOC_TOPIC` khác mã nhà trong dashboard / `cau_hinh.py`        |

## Mô phỏng đã che những gì (đừng ngạc nhiên)

- Chân Serial2 sai ở core 3.x — Velxio vẫn chạy, mạch thật thì không.
- Đèn/chốt qua tiếp điểm relay — Velxio không mô phỏng được dòng qua tiếp điểm.
- Sụt áp khi chốt hút, nhiễu dây nút Exit dài, dây cắm lỏng — mô phỏng không có.
- Vẽ màn trên Velxio chậm gấp nghìn lần; mạch thật nhanh — nhưng nút Exit bắt bằng ngắt vẫn cần.
