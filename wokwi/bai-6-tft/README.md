# Bài 6 — Bài 5 + màn TFT

Người đứng ở cửa nhìn màn là biết chuyện gì đang xảy ra. Mọi thứ khác giữ nguyên Bài 5 (MQTT,
dashboard, lệnh từ xa).

![Màn trên Velxio: từ chối thẻ lạ · đang mở · khóa tạm đếm ngược · mở từ xa](man-hinh-velxio.png)

| Vùng màn (128×160) | Hiện gì                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Đầu màn            | `KHOA CUA` + chấm mạng: **MQTT** xanh · **WIFI** vàng (chưa nối broker) · **MAT MANG** đỏ |
| Ô lớn              | `DA KHOA` xám · `DANG MO` xanh · `KHOA TAM 28 s` đỏ · `QUAN TRI 8 s` xanh dương           |
| Giữa               | Sự kiện gần nhất: giờ, loại – cách, thẻ/ID vân tay (`Ngon la` nếu lạ), lý do              |
| Dòng số liệu       | `Sai 2/5` (vàng khi > 0) · `The 1 VT 1`                                                   |
| Chân màn           | Giờ Việt Nam từ NTP (`cho gio NTP...` khi chưa có)                                        |

**Chỉ chạy trên Velxio** (có AS608): `python ../sang-velxio.py bai-6-tft` → Import
`bai-6-tft.velxio.zip`. Thư viện mới: `Adafruit GFX Library`, `Adafruit ILI9341`,
`Adafruit ST7735 and ST7789 Library` (Velxio hỏi cài khi Import; có thể bấm Skip nếu đã cài).

## Velxio khác mạch thật

|                  | Velxio                                                           | Mạch thật                |
| ---------------- | ---------------------------------------------------------------- | ------------------------ |
| Màn              | ILI9341 240×320 (Velxio không có ST7735)                         | **ST7735 1.8" 128×160**  |
| Code chọn màn    | `#ifdef VELXIO` (`sang-velxio.py` tự thêm `#define VELXIO`)      | không có define → ST7735 |
| Vùng vẽ          | chỉ khung 128×160 góc trên trái (có vạch xám bao quanh)          | cả màn                   |
| Nút chip (Bài 6) | THE1=33 THE2=13 NGON1=22 **NGON2=34** (chân 2, 4 nhường cho màn) | —                        |

Đấu màn ST7735 1.8" (tên chân in trên module hay khác nhau):

| Chân module      | ESP32             |
| ---------------- | ----------------- |
| VCC              | 3V3               |
| GND              | GND               |
| CS               | D15               |
| RESET / RST      | D4                |
| A0 / DC / RS     | D2                |
| SDA / MOSI / DIN | D23 (chung RC522) |
| SCK / CLK        | D18 (chung RC522) |
| LED / BL         | 3V3               |

Màu sai hoặc mép màn lệch 1–2 hàng điểm: đổi `INITR_BLACKTAB` thành `INITR_GREENTAB` (hay
`INITR_REDTAB`) trong `batManHinh()` — module 1.8" có vài loại "tab".

## Thử (đã chạy trên Velxio 2026-10-02)

| Làm                                    | Màn                                               | Serial                        |
| -------------------------------------- | ------------------------------------------------- | ----------------------------- |
| ▶ Run                                  | `DA KHOA`, `KHOI DONG - He thong`, chấm MQTT xanh | `[MQTT] Da noi`               |
| **DAT THE 2**                          | `TU CHOI - The` đỏ, `DE:AD:BE:EF`, `Sai 1/5`      | `[TU CHOI] ...`               |
| **DAT THE 1** rồi **DAT THE 2**        | `QUAN TRI 10 s` đếm ngược → `THEM THE`            | `[QUAN TRI] Da THEM the`      |
| **DAT THE 2**                          | ô xanh `DANG MO` 4 s                              | `[MO] The hop le`             |
| **NGON 2** năm lần (cách nhau ≥ 3 s)   | `KHOA TAM 28 s` … đếm ngược, `Ngon la`            | `[KHOA TAM] ...`              |
| `python ../../mqtt/nghe.py --lenh mo`  | `MO CUA - Tu xa`, mã lệnh                         | `[MO] Mo tu xa (MQTT)`        |
| **EXIT** bấm nhanh 3 lần lúc đếm ngược | `DANG MO` cả 3 lần                                | 3 × `[MO] Nut Exit ben trong` |

Trên Velxio đặt **cùng một ngón** liên tiếp thì cách nhau ≥ 3 giây: chip AS608 giữ ngón 1,5 s, firmware
phải thấy "ngón nhấc ra" giữa 2 lần; Velxio vẽ màn chậm nên khe 0,7 s có thể lọt (mạch thật không bị).

## Đọc code — 4 ý chính

- **Vẽ vào giấy nháp rồi đẩy một lần.** Adafruit GFX vẽ chữ từng điểm, mỗi điểm một giao dịch SPI. Đo
  trên Velxio: vẽ thẳng lên màn, vùng sự kiện mất **3175 ms**, chấm mạng 688 ms → `loop()` kẹt, lỡ thẻ và
  lỡ cả nút Exit. Giờ mỗi vùng vẽ vào `GFXcanvas16 nhap` (mảng điểm trong RAM, 13 KB) rồi
  `drawRGBBitmap` một lần: dưới 200 ms trên Velxio, vài ms trên mạch thật, và **hết nháy**. Đẩy chậm
  hơn 200 ms thì Serial in `[MAN] ... (loop bi chan)` để biết.
- **Chỉ vẽ phần vừa đổi.** `capNhatManHinh()` cuối `loop()` so "ảnh chụp" `AnhMan` với lần trước
  (giống `guiTrangThaiNeuDoi()` của Bài 5): đếm ngược chỉ vẽ lại ô trạng thái mỗi giây, đồng hồ mỗi phút.
- **Sự kiện lên màn từ đúng một chỗ**: `ghiNhatKy()` (đã là nơi mọi sự kiện đi qua để lên MQTT) gọi
  thêm `manHinhSuKien()`. Không phải sửa thẻ / vân tay / lệnh từ xa.
- **Nút Exit bắt bằng ngắt.** Từ khi có màn, `loop()` có lúc bận vẽ; đọc nút mỗi vòng thì lần bấm ngắn
  lọt mất — nút an toàn thì không được lọt. Ngắt `khiNutExitDoi()` ghi lúc nhấn/nhả ngay khi xảy ra;
  chỉ tính lần nhấn giữ ≥ 30 ms (xung nhiễu lúc relay đóng cắt ngắn hơn thế bị bỏ, không thì nhiễu tự mở
  cửa). Đang giữ đủ lâu thì mở ngay, không đợi nhả tay. Đo trên Velxio: 3/3 lần bấm 150 ms lúc màn đang
  đếm ngược đều mở (trước khi sửa: lọt 2/3).

## Bẫy đã gặp

- `struct` dùng làm tham số hàm phải khai báo **trước mọi hàm**: Arduino tự sinh khai báo hàm lên đầu
  file → `'AnhMan' does not name a type`.
- Hàm ngắt viết `ARDUINO_ISR_ATTR`, không phải `IRAM_ATTR`: khai báo tự sinh của Arduino làm hai cái
  `IRAM_ATTR` lệch "section" → cảnh báo `ignoring attribute 'section'`.
- Màn chung SPI với RC522: đặt **CS màn = HIGH trước** `rfid.PCD_Init()`, không thì màn chưa khởi động
  "nghe lỏm" lệnh gửi RC522.
- Chân 34–39 chỉ vào, không có điện trở kéo lên: `INPUT_PULLUP` trên đó làm ESP-IDF in
  `GPIO number error (input-only pad has no internal PU)` (`sang-velxio.py` đã dùng `INPUT` cho các chân này).

## Hạn chế nên ghi vào báo cáo

- Font mặc định của GFX không có dấu tiếng Việt → chữ không dấu. Muốn có dấu: font GFX tự tạo
  (`fontconvert`) hoặc thư viện U8g2 cho Adafruit GFX.
- Đăng ký vân tay (`dk <id>`) vẫn chặn `loop()` tối đa 30 s (từ Bài 3); màn không đổi trong lúc đó.
- GPIO2 và GPIO15 là chân "strapping" (ESP32 đọc lúc khởi động). Màn ST7735 thường không kéo chúng sai
  mức nên vẫn chạy, nhưng nếu mạch thật khởi động thất thường / không nạp được thì rút dây DC (2) thử.

## Tự làm

1. Thêm biểu tượng ổ khóa đóng/mở (vẽ bằng `fillRoundRect` + `drawCircle`) cạnh chữ trong ô lớn.
2. Khi khóa tạm, vẽ thanh tiến độ ngang giảm dần theo số giây còn lại.
3. Màn tự tối (đặt chân LED vào một GPIO, dùng PWM) sau 30 giây không có sự kiện, sáng lại khi quẹt thẻ.
