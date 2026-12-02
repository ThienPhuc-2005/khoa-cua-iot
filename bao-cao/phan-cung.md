# Phần cứng — khóa cửa vân tay + RFID

> Tài liệu nguồn cho **Chương 3, mục thiết kế phần cứng** và **Phụ lục B** (bảng đo mạch thật). Sơ đồ chân
> lấy từ `../HANDOFF.md`; cách lắp và đo từng bước: `../lap-mach/README.md` (Bài 0). Số liệu dòng điện lấy theo
> datasheet hoặc trang bán (cột "Số liệu từ" ở mục 4.4 ghi rõ từng số lấy ở đâu), phải đo lại khi lắp mạch thật.

## 1. Sơ đồ khối

![Sơ đồ khối phần cứng](hinh/so-do-khoi.svg)

- **Đầu vào:** RC522 (thẻ 13,56 MHz, SPI), AS608 (vân tay, UART2 57600 baud), nút Exit ở mặt trong cửa (GPIO32,
  bắt bằng ngắt).
- **Đầu ra:** relay đóng 12 V cho chốt G51, còi, màn TFT 1,8" (chung bus SPI với RC522).
- **Nguồn:** adapter 12 V 2 A → LM2596 hạ xuống 5,0 V → chân VIN của ESP32 và cuộn relay → ổn áp AMS1117 trên
  board ra 3,3 V cho ESP32, RC522, AS608, TFT, còi. Nhánh 12 V còn lại đi qua tiếp điểm relay tới chốt.
- **Mạng:** ESP32 nối WiFi 2,4 GHz rồi nối broker MQTT riêng qua TLS (xem `kien-truc.md`).

## 2. Danh sách linh kiện (BOM)

Giá chụp trên Shopee ngày **01/10/2026** (file `linh-kien-shopee.html` ở gốc repo). Món có khoảng giá thì giá
đổi theo loại chọn trên trang; chỗ chưa biết giá của đúng loại nhóm chọn ghi `[giá]`.

| #   | Linh kiện                                   | Loại nhóm chọn        | SL   | Đơn giá                                   | Shop                    | Ghi chú                                                          |
| --- | ------------------------------------------- | --------------------- | ---- | ----------------------------------------- | ----------------------- | ---------------------------------------------------------------- |
| 1   | Bo ESP32 DevKit V1 30 chân (CH340)          | —                     | 1    | 125.000 ₫ (gốc 130.000 ₫)                 | AI GoodShop Electronics | cần driver CH340                                                 |
| 2   | Module đọc thẻ RFID RC522 13,56 MHz         | —                     | 1    | 38.477 – 41.467 ₫                         | SAMIORE.vn              | thường kèm 1 thẻ trắng + 1 móc khóa, kiểm khi nhận hàng          |
| 3   | Cảm biến vân tay AS608                      | —                     | 1    | 260.000 ₫                                 | MiSuStore               | **hết hàng** lúc chụp giá; đang tìm shop khác: `[giá]`           |
| 4   | Chốt điện từ G51 12 V                       | 0,6 A                 | 1    | 110.000 – 150.000 ₫ (loại 0,35 A / 0,6 A) | Lập Trình Nhúng A-Z     | giá đúng loại 0,6 A: `[giá]`                                     |
| 5   | Màn TFT LCD SPI 1,8" (ST7735)               | 1,8 inch              | 1    | 58.012 ₫ (sau voucher)                    | SAMIORE.vn              | trang bán chung nhiều cỡ 0,96 / 1,3 / 1,44 / 1,8 inch            |
| 6   | Mạch relay opto cách ly                     | 1 kênh, 5 V, kích H/L | 1    | 46.550 ₫ (gốc 70.000 ₫)                   | Điện Tử 1688s.vn        | trang bán nhiều loại; giá đúng loại 1 kênh 5 V: `[giá]` nếu khác |
| 7   | Mạch hạ áp DC LM2596 3 A                    | loại thường, 1 cái    | 1    | 17.000 – 63.000 ₫ (gói 1/2/3 cái, có màn) | Linh Kiện Điện Tử NTS   |                                                                  |
| 8   | Adapter nguồn 12 V                          | 12 V 2 A              | 1    | 105.000 – 155.000 ₫ (theo loại)           | N2P Store               | đầu jack 5,5 mm                                                  |
| 9   | Diode 1N5406                                | —                     | 2    | `[giá]`                                   |                         | 1 cái dự phòng                                                   |
| 10  | Nút nhấn thường hở (nút Exit)               | —                     | 1    | `[giá]`                                   |                         |                                                                  |
| 11  | Còi module 3 chân (I/O, VCC, GND)           | —                     | 1    | `[giá]`                                   |                         | có transistor trên module                                        |
| 12  | Tụ hóa 470–1000 µF, ≥ 16 V                  | —                     | 1    | `[giá]`                                   |                         | đặt ngay ngõ ra LM2596                                           |
| 13  | Thẻ / móc khóa RFID 13,56 MHz thêm          | —                     | 2–3  | `[giá]`                                   |                         | để thử thêm/xóa thẻ, thẻ master                                  |
| 14  | Breadboard + dây cắm đực-cái, đực-đực       | —                     | 1 bộ | `[giá]`                                   |                         | cho Bài 0                                                        |
| 15  | Mạch đục lỗ, header cái, cầu đấu vít 2 chân | —                     | 1 bộ | `[giá]`                                   |                         | bản gọn để cho vào hộp                                           |
| 16  | Hộp điện nhựa ABS + ốc                      | —                     | 1    | `[giá]`                                   |                         | mục 6                                                            |
| 17  | Jack DC cái 5,5 mm                          | —                     | 1    | `[giá]`                                   |                         | gắn trên hộp                                                     |

**Cộng các món có giá (1–8): 760.039 – 899.029 ₫** (khoảng 0,76–0,90 triệu đồng), chưa gồm phí vận chuyển và
các món `[giá]`. Chia đều 3 người khoảng 253.000–300.000 ₫ mỗi người. Mức trên bị đẩy cao vì LM2596 63.000 ₫ là
gói nhiều cái hoặc loại có màn; chỉ cần 1 cái loại thường.

**Đã cân nhắc nhưng không chọn:** khóa điện từ tủ YUUKII DC 12 V 2 A (104.900 ₫, cùng file giá). Cuộn hút 2 A,
cộng các tải khác thì nhánh 12 V lên khoảng 2,3 A, vượt adapter 2 A, phải mua adapter 3 A. Chốt G51 0,6 A đủ cho
mô hình.

## 3. Sơ đồ chân

Chân dùng chung cho mọi bài (Bài 1–6 và firmware bản nộp). Khác biệt duy nhất: chân **LED** (đèn nền) của TFT —
Bài 6 nối thẳng 3V3, firmware bản nộp nối D21 để tắt đèn nền khi rảnh (`firmware-ban-nop/diagram.json`).

| Module          | Chân module          | Chân ESP32          | Ghi chú                                                                                                                                                                                               |
| --------------- | -------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RC522           | SDA (SS)             | D5                  | chọn chip của RC522                                                                                                                                                                                   |
|                 | SCK / MOSI / MISO    | D18 / D23 / D19     | SPI chung với TFT (MISO chỉ RC522 dùng)                                                                                                                                                               |
|                 | RST                  | D27                 |                                                                                                                                                                                                       |
|                 | 3.3V / GND           | 3V3 / GND           | **chỉ 3,3 V**; IRQ bỏ trống                                                                                                                                                                           |
| AS608           | TX (của cảm biến)    | RX2 = D16           | bắt chéo TX ↔ RX                                                                                                                                                                                      |
|                 | RX (của cảm biến)    | TX2 = D17           |                                                                                                                                                                                                       |
|                 | V+ / GND             | 3V3 / GND           | AS608 chuẩn 3,3 V; loại R307 cần ~5 V (đọc thông số loại đã mua, Bài 0 bước 0)                                                                                                                        |
| TFT 1,8" ST7735 | CS / A0 (DC) / RESET | D15 / D2 / D4       | chung SCK D18, SDA = MOSI D23                                                                                                                                                                         |
|                 | VCC / LED / GND      | 3V3 / **D21** / GND | **chỉ 3,3 V**. LED nối D21 (Bài 6: 3V3). Đèn nền ~40 mA, quá sức một chân GPIO (~20 mA): đo dòng chân LED trước; lớn hơn thì đi qua transistor (PNP phía nguồn thì đảo mức HIGH / LOW trong firmware) |
| Relay opto      | IN                   | D26                 | jumper **H** (mức cao = hút)                                                                                                                                                                          |
|                 | VCC / GND            | 5 V (LM2596) / GND  |                                                                                                                                                                                                       |
| Còi 3 chân      | I/O                  | D25                 | VCC 3V3, GND                                                                                                                                                                                          |
| Nút Exit        | một chân / chân kia  | D32 / GND           | `INPUT_PULLUP`, không cần điện trở; Bài 6 bắt bằng ngắt                                                                                                                                               |

![Sơ đồ nối dây](hinh/so-do-noi-day.svg)

Những điểm dễ sai (rút từ `HANDOFF.md` mục "Bẫy đã gặp" và `lap-mach/README.md`):

- **Core 3.x của ESP32: Serial2 mặc định chạy ở chân 4/25**, không phải 16/17. Firmware phải gọi
  `Serial2.begin(57600, SERIAL_8N1, 16, 17)` trước khi khởi động thư viện vân tay. Velxio che lỗi này.
- **D2 (DC) và D15 (CS) là chân ESP32 đọc lúc khởi động.** Gắn màn rồi mà kẹt `Connecting...` khi nạp code thì
  giữ nút BOOT, vẫn kẹt thì rút dây DC lúc nạp.
- Không dùng **D12**: chân này chọn điện áp flash lúc khởi động, bị kéo lên là ESP32 không chạy. D34–D39 chỉ
  vào, không ra.
- Còi trần loại 2 chân kéo khoảng 30 mA, không nên lấy thẳng từ một chân GPIO; dùng module 3 chân có transistor.
- Core 3.x bỏ qua `digitalWrite` gọi trước `pinMode`: luôn `pinMode` trước.

## 4. Nguồn

### 4.1. Sơ đồ nguồn

```
 Adapter 12 V 2 A
   +12 V ──┬───────────────────────► COM relay ── (NO) ──► chốt G51 (+)
           │                                                   │  1N5406: vạch (catốt) ở (+)
           │                                                   ▼
           │                                              chốt G51 (−) ──► GND chung
           └─► LM2596 IN+ ── OUT+ 5,0 V ─┬─► VIN của ESP32 ─► AMS1117 trên board ─► 3,3 V:
                                         │                     ESP32, RC522, AS608, TFT, còi
                                         └─► VCC relay (cuộn 5 V)
   GND ───────► LM2596 IN− ── OUT− ──────────► GND chung (mọi GND nối về một điểm)
                            + tụ 470–1000 µF giữa OUT+ và OUT−
```

![Cây nguồn và ngân sách dòng](hinh/so-do-nguon.svg)

### 4.2. Vì sao phải có diode 1N5406

Cuộn hút của chốt là một cuộn cảm. Khi relay nhả, dòng 0,6 A bị cắt đột ngột; điện áp cảm ứng
V = L · di/dt vọt lên hàng trăm vôn, ngược chiều. Không có gì dập thì điện áp đó phóng qua tiếp điểm relay (mòn
tiếp điểm) và gây nhiễu làm ESP32 khởi động lại. Diode mắc **ngược** song song với chốt (catốt về phía +) cho
dòng cảm ứng một vòng chạy qua chính cuộn cho tới khi tắt hẳn.

- 1N5406 chịu 3 A liên tục, 600 V ngược, xung 200 A: thừa cho 0,6 A. Nhóm dùng 1N5406 vì shop hết 1N4007
  (1 A, cũng đủ). Chân 1N5406 dày khoảng 1,3 mm, không cắm vừa breadboard: bắt thẳng vào cầu đấu hai đầu chốt
  hoặc hàn; trên PCB chân cách 15,24 mm, lỗ khoan 1,5 mm.
- Lắp ngược chiều thì khi relay hút, diode nối tắt 12 V xuống GND. Kiểm chiều **trước** khi cấp điện (Bài 0 bước 4).

### 4.3. Vì sao chọn LM2596 (hạ áp xung)

| Phương án                                   | Công suất tỏa nhiệt (dòng điển hình 5 V, 0,54 A) | Kết luận                         |
| ------------------------------------------- | ------------------------------------------------ | -------------------------------- |
| Cấp thẳng 12 V vào VIN, để AMS1117 gánh hết | (12 − 3,3) V × 0,47 A ≈ **4 W** trên con SOT-223 | cháy ổn áp trên board            |
| Ổn áp tuyến tính 7805 từ 12 V               | (12 − 5) V × 0,54 A ≈ **3,8 W**                  | cần tản nhiệt to, phí năng lượng |
| **LM2596 hạ áp xung**, hiệu suất ~80 %      | 2,7 W × (1/0,8 − 1) ≈ **0,7 W**                  | **chọn**: mát, chịu tới 3 A      |

Module LM2596 mới mua thường ra gần bằng điện áp vào: **chỉnh biến trở ra đúng 5,0 V bằng đồng hồ trước khi nối
ESP32** (luật số 1 của Bài 0).

### 4.4. Ngân sách dòng

Mỗi tải lấy dòng lớn khi nó đang làm việc (theo datasheet hoặc trang bán), rồi cộng như thể mọi tải cùng lớn một
lúc. Riêng ESP32: **240 mA là dòng phát điển hình** trong bảng của datasheet, chưa phải đỉnh của cả module (lúc hiệu
chỉnh RF và lúc khởi động có xung cao hơn). Vì vậy dưới bảng có thêm một dòng **xấu nhất**, tính ESP32 bằng 500 mA
theo khuyến nghị của Espressif: nguồn cho ESP32 phải cấp được ít nhất 500 mA (_ESP32 Hardware Design Guidelines_).
RC522 cũng vậy: 26 mA là số in trên trang bán module (13–26 mA), còn datasheet NXP MFRC522 (Rev. 3.9, bảng 153) ghi
dòng bộ phát IDD(TVDD) khi phát sóng liên tục là 60 mA điển hình, **100 mA tối đa**, và chú thích tổng dòng khi chạy
điển hình dưới 100 mA. Dòng xấu nhất tính RC522 bằng 100 mA. Cột cuối để trống, điền khi đo mạch thật bằng đồng hồ
nối tiếp.

| Tải                         | Đường nguồn | Dòng lớn | Lúc nào                         | Số liệu từ                                                                                          | Đo thật (mA) |
| --------------------------- | ----------- | -------: | ------------------------------- | --------------------------------------------------------------------------------------------------- | ------------ |
| ESP32 (WiFi đang phát)      | 3,3 V       |   240 mA | lúc phát gói WiFi (xung vài ms) | datasheet ESP32: phát 802.11b ≈ 240 mA (điển hình)                                                  | `___`        |
| AS608                       | 3,3 V       |   120 mA | lúc quét ngón                   | thông số module phổ biến                                                                            | `___`        |
| TFT 1,8" + đèn nền          | 3,3 V       |    40 mA | đèn nền bật                     | ước theo module                                                                                     | `___`        |
| Còi                         | 3,3 V       |    30 mA | đang kêu                        | ước theo module                                                                                     | `___`        |
| RC522                       | 3,3 V       |    26 mA | lúc phát sóng đọc thẻ           | thông số module (trang bán ghi 13–26 mA); datasheet MFRC522: bộ phát 60 mA điển hình, 100 mA tối đa | `___`        |
| LED nguồn, CH340 trên board | 3,3 / 5 V   |   ~10 mA | luôn                            | ước                                                                                                 | `___`        |
| Cuộn relay + LED            | 5 V         |    70 mA | relay hút (4 s mỗi lần mở)      | cuộn 5 V ~0,36 W                                                                                    | `___`        |
| Chốt G51                    | 12 V        |   600 mA | chốt mở (4 s mỗi lần)           | trang bán                                                                                           | `___`        |

Cộng dồn (ESP32 lấy dòng phát điển hình 240 mA):

1. Nhánh 3,3 V: 240 + 120 + 40 + 30 + 26 + ~10 ≈ **466 mA ≈ 0,47 A**. AMS1117 là ổn áp tuyến tính nên dòng vào
   ở 5 V cũng ≈ 0,47 A.
2. Nhánh 5 V: 0,47 A + 0,07 A (relay) ≈ **0,54 A**, tức 5 V × 0,54 A ≈ **2,7 W**.
3. LM2596 lấy từ 12 V: 2,7 W ÷ 0,8 (hiệu suất) ÷ 12 V ≈ **0,28 A**.
4. Nhánh 12 V tổng: 0,28 A + 0,60 A (chốt) ≈ **0,88 A ≈ 10,6 W**.

**Xấu nhất** (ESP32 tính 500 mA theo khuyến nghị nguồn của Espressif, RC522 tính 100 mA theo mức tối đa của bộ phát
trong datasheet): nhánh 3,3 V: 500 + 120 + 40 + 30 + 100 + ~10 ≈ **0,80 A**; nhánh 5 V ≈ **0,87 A** (≈ 4,35 W); LM2596
lấy từ 12 V ≈ **0,45 A**; nhánh 12 V tổng ≈ **1,05 A**. Nếu chỉ tính ESP32 500 mA mà giữ RC522 26 mA thì nhánh 12 V
≈ 1,02 A; kết luận chọn linh kiện không đổi.

| Linh kiện nguồn    | Khả năng                        | Điển hình       | Xấu nhất | Tỉ lệ dùng (điển hình / xấu nhất)     | Hệ số dự phòng / nhận xét                                                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------- | --------------- | -------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Adapter 12 V 2 A   | 2 A                             | 0,88 A          | 1,05 A   | 44 % / 53 %                           | **dư 2,3 lần** (xấu nhất: dư khoảng 1,9 lần). Chốt khởi động gấp 1,5 lần danh định (0,9 A) thì tổng ≈ 1,18 A (xấu nhất 1,35 A), vẫn dư 1,7 (1,5) lần                                                                                                                                         |
| LM2596             | 3 A (không tản nhiệt nên ≤ 2 A) | 0,54 A          | 0,87 A   | 18 % / 29 % (so với 2 A: 27 % / 44 %) | thoải mái                                                                                                                                                                                                                                                                                    |
| AMS1117 trên board | ~1 A                            | 0,47 A          | 0,80 A   | 47 % / 80 %                           | **điểm sát nhất**, vẫn dưới 1 A. Tỏa (5 − 3,3) × 0,47 ≈ 0,8 W, xấu nhất (5 − 3,3) × 0,80 ≈ 1,36 W: kéo dài thì quá nóng cho con SOT-223 trên board, nhưng xung WiFi chỉ vài ms nên trung bình thấp hơn nhiều, và RC522 trên module thường kéo dưới mức tối đa của datasheet; đo thật ở Bài 0 |
| Tiếp điểm relay    | 10 A / 30 VDC                   | 0,6 A           | 0,6 A    | 6 %                                   | thừa                                                                                                                                                                                                                                                                                         |
| Diode 1N5406       | 3 A liên tục, xung 200 A        | 0,6 A (lúc nhả) | 0,6 A    | 20 %                                  | dư nhiều                                                                                                                                                                                                                                                                                     |

**Vì sao adapter 2 A mà không 1 A:** với 1 A, mức điển hình 0,88 A đã dùng 88 %, mức xấu nhất 1,05 A đã vượt, còn lúc
chốt khởi động (≈ 1,18–1,35 A) thì vượt hẳn. Áp 12 V sụt xuống kéo theo 5 V và 3,3 V, ESP32 khởi động lại đúng lúc mở
cửa.

**Nếu AMS1117 nóng** khi đo thật: tách AS608 và TFT sang một ổn áp 3,3 V riêng (một AMS1117 khác, hoặc một mạch
hạ áp xung 3,3 V) lấy từ nhánh 5 V.

**Chống sụt áp khi chốt hút** (Bài 0 bước 4): tụ 470–1000 µF ngay ngõ ra LM2596; dây 12 V của chốt đi riêng, ngắn,
dày; đo VIN đúng lúc chốt hút, không được dưới khoảng 4,7 V (AMS1117 cần chênh khoảng 1,1 V để giữ 3,3 V).

### 4.5. Tiết kiệm năng lượng

Thiết bị dùng điện lưới, không chạy pin, nên mục tiêu là **mát và bền**, không phải kéo dài thời gian pin.
Theo datasheet ESP32: phát WiFi ~240 mA, thu ~95–100 mA, modem-sleep 20–68 mA tùy tần số CPU, light-sleep
~0,8 mA.

| Biện pháp                                                    | Trạng thái                                                                                                    | Vì sao                                                                                                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modem sleep (sóng WiFi ngủ giữa các beacon, vẫn giữ kết nối) | có trong mã firmware bản nộp (giai đoạn C): `WiFi.setSleep(true)`; số đo ở giai đoạn F                        | mặc định của WiFi trên arduino-esp32, firmware gọi tường minh; vẫn nhận lệnh MQTT, trễ nhận tin thêm tới khoảng một chu kỳ DTIM                                     |
| Hạ CPU xuống 80 MHz                                          | có trong mã firmware bản nộp (giai đoạn C): `TAN_SO_CPU_MHZ 80`, `setCpuFrequencyMhz(80)`; đo trên ESP32 thật | 80 MHz là mức thấp nhất WiFi còn chạy. Bắt tay TLS và thời gian kiểm chữ ký ở 80 MHz đo trên ESP32 thật: Velxio không mô phỏng tần số CPU (bản Velxio chạy 240 MHz) |
| Tắt / làm mờ đèn nền TFT khi không dùng                      | có trong mã firmware bản nộp (giai đoạn C): tắt sau 30 s không dùng (`TAT_DEN_NEN`)                           | đèn nền là tải liên tục lớn thứ hai sau ESP32 (chân LED nối D21, mục 3)                                                                                             |
| Light sleep, deep sleep                                      | **không dùng**                                                                                                | light sleep thủ công làm treo cả `loop()` (lỡ thẻ, rớt MQTT); automatic light sleep của ESP-IDF (giữ WiFi theo DTIM) **chưa thử**, chưa có số đo dòng — (không nhận được lệnh từ xa); khóa cửa phải phản hồi ngay                                                                                      |
| RC522 power-down giữa các lần dò thẻ                         | hướng phát triển                                                                                              | tiết kiệm vài chục mA                                                                                                                                               |
| Cảm biến vân tay chỉ bật khi có ngón chạm                    | hướng phát triển                                                                                              | cần module có chân cảm ứng chạm (TCH); kiểm trên loại đã mua                                                                                                        |

## 5. Mất điện: fail-secure hay fail-safe

|                      | **Fail-secure** (mất điện thì vẫn khóa)             | **Fail-safe** (mất điện thì mở)             |
| -------------------- | --------------------------------------------------- | ------------------------------------------- |
| Loại khóa            | chốt điện từ "cấp điện là mở" như G51, chốt tủ      | khóa từ (nam châm điện) giữ cửa khi có điện |
| Dòng điện            | chỉ khi mở: 0,6 A × 4 s mỗi lần                     | **liên tục** suốt ngày đêm                  |
| Khi kẻ gian cắt điện | cửa vẫn khóa                                        | cửa mở                                      |
| Khi cháy, mất điện   | người bên trong bị nhốt nếu không có cách mở cơ khí | người bên trong thoát được                  |
| Hợp với              | cửa kho, tủ, cửa phòng cần giữ tài sản              | lối thoát hiểm, cửa nơi công cộng           |

**Nhóm chọn fail-secure:** chốt G51 loại "cấp điện thì lưỡi rút vào" (mất điện vẫn khóa). Kèm theo các điều kiện:

1. **Bắt buộc có cách mở cơ khí ở mặt trong cửa** (tay nắm, lẫy gạt) không cần điện. Nút Exit là nút điện: mất
   điện thì vô dụng. Mô hình trên bàn không cần, nhưng lắp vào cửa thật thì phải có, và phải ghi vào báo cáo.
2. Phần mềm cũng "fail-secure": relay đặt jumper **H**. Khi ESP32 khởi động lại hoặc mất điện, chân về input thả
   nổi, relay nghỉ, chốt khóa. Nhưng khi ESP32 **treo** thì thanh ghi GPIO giữ mức cuối: treo đúng trong 4 s cửa đang
   mở thì D26 giữ mức cao, relay hút mãi, cửa mở và chốt nóng (ý 3). Vì vậy firmware bật **watchdog** (TWDT) cho
   `loop()`: treo quá 10 s thì panic, tự khởi động lại và relay nhả (`batWatchdog()` cuối `setup()`, firmware
   nop-2.2). Firmware gọi thẳng `esp_task_wdt_add(NULL)` cho tác vụ đang chạy `loop()` thay vì `enableLoopWDT()`,
   vì trên Velxio `loop()` chạy trong `main_task` và hàm của Arduino không làm gì ở đó; `trigger_panic` luôn bật
   (thiếu cờ này TWDT chỉ in cảnh báo). Hạn 10 s dài hơn lần chặn `loop()` dài nhất có thật: đăng ký vân tay không
   chặn `loop()`; bước vân tay chậm nhất (4 lệnh AS608, mỗi lệnh chờ tối đa 1 s) ~4 s. Trên Velxio: chạy thường
   249 s không lần nào reset oan (vòng dài nhất 840 ms); lệnh Serial `treo` lúc relay đang hút thì sau 10,5 s
   khởi động lại, lý do "Watchdog (treo)" (`../bao-mat/bang-chung/firmware-velxio.txt` mục 12,
   `../bao-mat/README.md` mục 8 rủi ro 18). Trên mạch thật: chạy `treo` lại để thấy relay nhả. Firmware lấy mức nút làm mốc trong `setup()` để cửa không tự mở khi có điện lại (`HANDOFF.md` bẫy 3).
3. Chốt chỉ được cấp điện ngắn: firmware mở 4 s rồi tự khóa. Nhiều chốt tủ chỉ chịu được vài giây cấp điện liên
   tục; ghi thời gian tối đa của loại đã mua vào bảng ở Bài 0 bước 0.
4. Khi hàng về, **kiểm đúng loại**: cấp 12 V thẳng vào chốt. Lưỡi rút vào là loại "cấp điện là mở" (đúng). Nếu
   ngược lại (cấp điện mới khóa), phải đổi sang tiếp điểm NC và chốt sẽ nóng vì bị cấp điện liên tục, nên đổi
   hàng.
5. Phép thử ở Bài 0 bước 9: rút 12 V khi cửa đang khóa → chốt vẫn khóa; nhấn EN → chốt không tự mở lúc khởi động.

Mất **mạng** (không mất điện) là chuyện khác: cửa vẫn chạy đầy đủ tại chỗ (thẻ, vân tay, nút Exit), xem
`../bao-mat/README.md` mục Availability.

## 6. Hộp và cách lắp

Chia làm **hai khối**, đặt ở hai mặt cửa:

- **Khối ngoài** (mặt ngoài cửa): RC522 nằm sau một tấm nhựa mỏng (đọc xuyên được khoảng 1–3 cm, không được đặt
  sau kim loại), AS608 khoét lỗ vừa mặt kính, còi, màn TFT (tùy). Khối này **không chứa bí mật và không chứa
  relay**: kẻ gian cạy ra chỉ thấy dây SPI, UART, không có cách nào làm chốt hút.
- **Khối trong** (mặt trong cửa): hộp điện nhựa ABS chứa ESP32, LM2596, relay, tụ, jack DC; nút Exit và lẫy mở cơ
  khí đặt cạnh tay nắm. Dây giữa hai khối đi qua lỗ khoan xuyên cửa, có gen bảo vệ. Kích thước hộp theo hộp mua
  được: `[kích thước]`.
- **Cổng USB của ESP32 nằm trong hộp**, không khoét lỗ ra ngoài (OWASP I10: bớt cổng ra bên ngoài). Muốn nạp code
  phải mở hộp từ phía trong cửa.
- Khối ngoài bắt bằng ốc đầu chống tháo (đầu sao, tam giác). Công tắc chống tháo (tamper) báo động khi khối
  ngoài bị cạy là hướng phát triển.
- Dây 12 V của chốt tách khỏi dây tín hiệu; chừa khe thoáng cho LM2596 và ổn áp trên board; nhãn "12 V" trên hộp.
- Ảnh hộp thật: `[ảnh]` (chưa làm).

## 7. Mạch đục lỗ và PCB (hướng phát triển)

- **Hiện tại:** lắp trên breadboard để làm Bài 0 (lắp từng phần, đo, đạt mới lắp tiếp).
- **Bước tiếp:** chuyển sang mạch đục lỗ để cho vào hộp: header cái cắm ESP32 (rút ra nạp được), cầu đấu vít cho
  12 V, chốt và nút Exit, dây 12 V dày đi riêng, nối GND hình sao (một điểm chung ở ngõ ra LM2596), tụ đặt sát
  LM2596.
- **Sau nữa:** PCB 2 lớp vẽ bằng KiCad (mã mở): mặt đồng GND, đường 12 V của chốt to (≥ 1 mm), relay + diode trên
  bo, đầu cắm có khóa cho RC522 / AS608 / TFT, lỗ bắt vít vừa hộp; xuất Gerber đặt xưởng làm mạch.
- Vì sao chưa làm: thời gian của đồ án; Velxio + breadboard đủ chứng minh chức năng.

## 8. Mô phỏng che những gì

Velxio không mô phỏng: chân Serial2 sai ở core 3.x, dòng qua tiếp điểm relay, sụt áp khi chốt hút, nhiễu dây nút
Exit dài, dây cắm lỏng. Vẽ màn trên Velxio chậm gấp nhiều lần mạch thật. Chi tiết: `../lap-mach/README.md`, mục
"Mô phỏng đã che những gì". Báo cáo phải nói rõ phần nào đã chạy trên Velxio, phần nào đã chạy trên mạch thật.

## 9. Bảng đo mạch thật (Phụ lục B, điền khi lắp)

| Bước Bài 0 | Đại lượng                                          | Giá trị đo        | Đạt? |
| ---------- | -------------------------------------------------- | ----------------- | ---- |
| 2          | Điện áp ra adapter (không tải)                     | `___` V           | ☐    |
| 2          | Ngõ ra LM2596 sau khi chỉnh (4,9–5,1 V)            | `___` V           | ☐    |
| 2          | VIN khi ESP32 chạy / chân 3V3                      | `___` V / `___` V | ☐    |
| 4          | VIN đúng lúc chốt hút (≥ ~4,7 V)                   | `___` V           | ☐    |
| 4          | ESP32 không khởi động lại khi chốt hút / nhả       | có / không        | ☐    |
| 5          | RC522 `Firmware Version`                           | `0x__`            | ☐    |
| 5          | Khoảng cách đọc thẻ                                | `___` cm          | ☐    |
| 6          | AS608 trả lời `verifyPassword()`, số mẫu           | `___`             | ☐    |
| 7          | Loại tab màn ST7735 (BLACKTAB / GREENTAB / REDTAB) | `___`             | ☐    |
| —          | Dòng 12 V lúc chờ / lúc chốt hút                   | `___` / `___` mA  | ☐    |
| —          | Dòng 5 V lúc chờ / lúc WiFi gửi                    | `___` / `___` mA  | ☐    |
| 9          | Rút 12 V khi đang khóa: chốt vẫn khóa              | có / không        | ☐    |
| 9          | Mở 10 lần liền: không reset, chốt không nóng       | có / không        | ☐    |

UID thẻ ghi ở Bài 0 bước 5 **không** chép vào báo cáo nộp (coi như dữ liệu định danh).
