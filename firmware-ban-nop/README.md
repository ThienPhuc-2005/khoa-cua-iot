# Firmware bản nộp — khóa cửa vân tay + RFID (v2 có bảo mật)

Đây là **Part 1 (Thiết bị)** của đồ án IT4735. Nó đi từ `wokwi/bai-6-tft` (giữ **mọi** tính năng:
thẻ + thẻ master, vân tay, nút Exit bắt bằng ngắt, màn TFT, MQTT trong tác vụ riêng, hàng đợi gửi bù)
và thêm **giao thức v2 có bảo mật** cùng các tính năng bản nộp. Hợp đồng giao thức: `../mqtt/README.md`
mục "Giao thức v2". Firmware này chạy được trên **Velxio** (mô phỏng) và **mạch thật**.

Khác với Bài 1–6 (broker công cộng, lệnh JSON trần), bản nộp:

- nối **broker riêng qua TLS 1.2** (`../broker/`), tài khoản riêng của cửa, **phiên sạch**, di chúc
  `offline`, nối lại giãn dần 2 s → 60 s;
- **mọi lệnh từ xa phải ký** HMAC-SHA256 bằng `K_cua` + **nonce 64 bit dùng một lần**; kiểm đúng
  **10 bước** trong `loop()` (nơi duy nhất giữ nonce), so chữ ký **thời gian hằng định**; `phanhoi`
  cũng ký; **đổi nonce ở 3 lúc** (mỗi lần nối, khi nonce đủ 60 s tuổi, ngay sau mỗi lệnh hợp lệ);
- `trangthai` v2: thêm `nonce`, `uptime`, `heap`, `con_lai`, `muc_khoa`, `hai_lop`, nhịp 60 s;
- **khóa tạm tăng dần** 30 s → 60 s → 5 phút (lưu NVS, chỉ ghi khi đổi); khởi động lại giữa lúc khóa
  thì khóa lại đủ thời gian và phát lại sự kiện;
- **chế độ 2 lớp** (thẻ rồi vân tay trong 10 s), bật/tắt bằng lệnh; mất cảm biến vân tay thì **đóng an
  toàn** (không tự tắt 2 lớp — xem "Máy trạng thái");
- **theo dõi cảm biến vân tay lúc chạy**: 3 lần liền không trả lời → coi như mất (canhbao), thôi hỏi mỗi
  100 ms (khỏi làm `loop()` chậm 1 s mỗi vòng), 30 s thử lại một lần, cắm lại thì tự nhận;
- **thêm/xóa thẻ, đăng ký/xóa vân tay từ xa** (đăng ký vân tay KHÔNG chặn `loop()`);
- **tiết kiệm năng lượng**: modem sleep, CPU 80 MHz trên mạch thật (**chưa đo** — xem "Hạn chế"; bản
  Velxio chạy 240 MHz), tắt đèn nền màn sau 30 s;
- `trangthai` **không bao giờ mang nonce cũ** tới server (kể cả sau khi mất mạng rồi nối lại); client id
  cố định (ngẫu nhiên, lưu NVS) nên rớt mạng / mất điện bật lại không bị di chúc của phiên cũ báo "offline"
  đè lên "online";
- lệnh Serial **`tukiem`** chạy 52 ca vector thử nhúng;
- **watchdog cho `loop()`** (TWDT, hạn 10 s, có panic): `loop()` kẹt quá 10 s thì ESP32 tự khởi động lại, chân
  relay về mặc định nên chốt nhả, không mở mãi (`../bao-mat/README.md` rủi ro 18). Xem mục "Watchdog".

## Cấu hình (bí mật — sinh tự động, gitignore)

`#define WIFI_SSID` nằm **ngay trong `sketch.ino`** (Velxio chỉ đổi sang mạng ảo khi thấy dạng này ở
sketch chính). Mọi bí mật còn lại (IP broker, mật khẩu MQTT, `K_cua`, thẻ master, CA) nằm trong
`cau-hinh.h` do script sinh từ `../bi-mat/`:

```bash
python tao-cau-hinh.py                      # cua-chinh, broker 10.89.0.10 (Velxio)
python tao-cau-hinh.py --may 192.168.1.50   # mạch thật: IP máy chạy broker trên LAN (phải có trong SAN)
python tao-cau-hinh.py --master 04:A1:B2:C3 # UID thẻ master của nhóm
python tao-cau-hinh.py --tai-khoan cua-sau  # nạp cho cửa thứ hai
```

`cau-hinh.h` **không bao giờ chứa `K_goc`** — chỉ `K_cua` của riêng cửa này (`K_cua = HMAC(K_goc,
"cua|<nha>|<cua>")`, tính bằng đúng công thức `ky-lenh.ts` / `tao-vector-thu.py`, có tự kiểm với khóa
thử). Lộ flash một cửa không ký được lệnh cho cửa khác, không suy ra `K_goc`. File mẫu không bí mật:
`cau-hinh.mau.h`. Script in "dấu K_cua" (8 hex đầu SHA-256) để đối chiếu với dòng firmware in lúc khởi
động và với server — không in khóa.

## Chạy trên Velxio (không cần trình duyệt)

```bash
cd ../wokwi
python chay-velxio.py ../firmware-ban-nop --giay 1000 --dieu-khien 8799 --log fw.log
# cửa sổ khác — kiểm chứng đầu-cuối (ký lệnh bằng ky-lenh.ts, lái nút/Serial qua cổng 8799):
cd ../dashboard && npx tsx ../firmware-ban-nop/thu-dau-cuoi.ts --dieu-khien http://127.0.0.1:8799 --do-tre 20
```

Các ca mô hình B của `thu-dau-cuoi.ts` dùng tài khoản `ke-tan-cong`, mà cấu hình bản nộp không có: bật trước bằng
`DEMO_TAN_CONG=1 bash broker/chay-broker.sh` (trong WSL), thử xong gỡ bằng `DEMO_TAN_CONG=0`
(`../bao-mat/README.md` mục 2).

`chay-velxio.py` tự biên dịch chip tự viết (RC522 SPI, AS608 UART), cắm vào ESP32 ảo và lái nút/Serial
qua cổng điều khiển HTTP. Bản Velxio chạy CPU 240 MHz (`#ifdef VELXIO` trong `sketch.ino`); muốn chạy
80 MHz như mạch thật: thêm `-D TAN_SO_CPU_MHZ=80` (Velxio khởi động chậm hẳn, xem "Hạn chế"). Thử cảm biến
clone ít ô: `--chip-attr vt1.suc_chua=162`. Muốn xem trên giao diện Velxio: `python ../wokwi/sang-velxio.py
../firmware-ban-nop --ra <thư mục tạm ngoài kho>` → **File → Import** `firmware-ban-nop.velxio.zip` (zip này chứa
mật khẩu + `K_cua` trong `cau-hinh.h` đã chép vào sketch — **đừng gửi cho ai**, xóa sau khi dùng; đã gitignore).

**Bí mật còn nằm trong Velxio sau khi biên dịch.** Velxio giữ thư mục build bền (`VELXIO_PERSISTENT_BUILD_DIR`):
bản sketch đã chèn `cau-hinh.h`, file `.o`, ELF và kết quả biên dịch cất sẵn (ảnh flash) nằm lại trong hai
volume docker `velxio-build` + `velxio-ccache`. Tạo lại container **không** xóa chúng (là volume). Không vào
git, nhưng ai vào được Docker trong WSL đều đọc được. Sau buổi demo (lần biên dịch sau sẽ lâu vài phút):

```bash
docker exec velxio sh -c 'rm -rf /var/lib/velxio-build/esp32/v_* /var/lib/velxio-build/artifacts/* /var/cache/ccache/*'
```

`chay-velxio.py` in một dòng nhắc việc này mỗi lần biên dịch bài có `cau-hinh.h`.

Bằng chứng (52/52 tự kiểm, 18/18 ca đầu-cuối, đo trễ n=20, TLS, heap/stack; các lỗi phản biện vòng 1 đã
sửa kèm phép thử trước/sau — trangthai nonce cũ sau nối lại, di chúc "offline" đè "online", 2 lớp khi mất
cảm biến; vòng 2 — vân tay ID ≥ 64 không khớp (thiếu `getParameters`), đăng ký từ xa hỏng không báo, tin
lồng sâu, 80 MHz; panic của Velxio; chạy ngâm 32 phút; watchdog `loop()` — chạy thường không reset oan, thử
treo, mục 12):
[`../bao-mat/bang-chung/firmware-velxio.txt`](../bao-mat/bang-chung/firmware-velxio.txt).

## Năm tác vụ (slide chương 3) ánh xạ sang code

| Tác vụ        | Làm gì                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Ở đâu trong `sketch.ino`                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **collect**   | Đọc thẻ RFID, vân tay, nút Exit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `docTheMoi` / `quetVanTay` / ngắt `khiNutExitDoi` + `nutVuaNhan` — gọi trong `loop()`                                                                                                             |
| **control**   | Mở/khóa chốt, xử lý lệnh từ xa, khóa tạm, 2 lớp, quản trị thẻ/vân tay                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `moCua`/`khoaCua`, `xuLyLenhTuXa`→`lamLenh`, `vaoKhoaTam`, `xuLyThe`/`xuLyVanTay` — `loop()`                                                                                                      |
| **network**   | WiFi + TLS + MQTT (pub/sub), nối lại giãn dần                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `tacVuMang` (tác vụ FreeRTOS riêng, stack 16 KB) + `noiMqtt`                                                                                                                                      |
| **buffer**    | Hàng đợi 30 tin: `loop()` xếp vào, tác vụ mạng rút ra gửi; đầy thì bỏ tin cũ. Xem trước rồi mới lấy ra, nên tin không mất khi `publish()` báo lỗi. Trong khoảng mù trước khi firmware phát hiện mất kết nối (tới ≈ 2 × keepalive, đo 32–61 s) `publish()` QoS 0 vẫn trả `true` — bản `nop-2.2` mất các tin đó (HT18). **`nop-2.3`**: mỗi `nhatky`/`canhbao` đã gửi được nhớ vào **vòng đệm gửi lại** 16 ô; lúc biết mất kết nối, tin gửi trong 75 s cuối được đánh dấu và gửi lại (kèm `"gui_lai": true`) ngay sau khi nối lại, trước hàng đợi; server bỏ bản trùng (HT18 chạy lại 3/3 không mất). Quá 16 tin trong khoảng mù thì tin cũ nhất mất thật, server báo thiếu `stt` (HT28). `trangthai` (ảnh chụp) chỉ giữ **1 bản**, không xếp lúc mất mạng, bản mang nonce cũ bị bỏ không gửi | `hangGui` + `xepHang`/`boTrangThaiTrongHang` (loop) + vòng `xQueuePeek`/`publish` (tác vụ mạng); vòng đệm gửi lại `vongDem` + `nhoTinDaGui` / `danhDauGuiLai` / `guiLaiVongDem` (chỉ tác vụ mạng) |
| **heartbeat** | Nhịp 60 s: đổi nonce + gửi `trangthai` (sống tầng ứng dụng); cộng MQTT keepalive 30 s + di chúc `ketnoi` (sống tầng mạng)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `kiemNhipNonce` (loop) + `setKeepAlive` + LWT trong `noiMqtt`                                                                                                                                     |

Hai tác vụ FreeRTOS: `loop()` (lõi Arduino) và `tacVuMang`. Chỉ `loop()` đụng nonce, thẻ, vân tay, màn,
chốt → không tranh chấp. Chỉ `tacVuMang` đụng WiFi/TLS/MQTT. Hai bên nối nhau bằng `hangGui` (tin đi ra)
và `hangLenh` (tin `lenh` thô + sự kiện "vừa nối" đi vào), đều giữ thứ tự.

## Bảng chân

```
RC522 (RFID, SPI):  SDA/SS=5  SCK=18  MOSI=23  MISO=19  RST=27   3V3
Vân tay AS608:      Serial2 RX=16 (<- TX cảm biến)  TX=17 (-> RX cảm biến)  57600 baud
Relay IN=26 (mức cao = hút)   Còi=25   Nút Exit=32 (xuống GND, INPUT_PULLUP, ngắt)
Màn TFT ST7735:     CS=15  DC=2  RST=4  LED(đèn nền)=21   chung SPI (SCK 18, MOSI 23) với RC522
```

**Chân mới so với Bài 6**: `LED`/đèn nền của màn chuyển từ 3V3 (luôn sáng) sang **GPIO 21** để firmware
tắt/bật tiết kiệm điện (`PIN_TFT_DEN`). Mạch thật — **đo dòng chân `LED` khi nối 3V3 trước** (bước đo ở
`../lap-mach/README.md`, chú thích ¹), **không thêm điện trở nối tiếp**: đèn nền là LED trắng sụt ~2,9–3,2 V,
qua ~100 Ω từ 3,3 V chỉ còn 1–4 mA → màn tối hẳn.

- dòng ≤ ~12 mA (module có sẵn điện trở/transistor, loại hay gặp): nối **thẳng** `LED → GPIO21`;
- dòng lớn hơn: khóa **P-MOSFET phía nguồn** (AO3401: S→3V3, D→`LED`, G→GPIO21 qua 100 Ω, 10 kΩ G–S) và
  đặt `DEN_NEN_SANG = LOW` trong `sketch.ino` (khóa này sáng khi chân ở mức thấp).

Muốn giữ đèn luôn sáng như cũ: nối `LED` về 3V3 (firmware vẫn chạy, chỉ là không tắt được đèn). Trên
Velxio chân 21 chỉ ghi log (ILI9341 của Velxio không có chân đèn nền). Sơ đồ nguồn + 9 bước lắp-đo:
`../lap-mach/README.md`.

## Máy trạng thái

```
Chế độ cửa (cheDo):
  THUONG ──quẹt thẻ master──> QUAN_TRI (10 s: quẹt thẻ nữa = thêm/xóa) ──hết giờ/thêm xong──> THUONG
  THUONG ──sai 5 lần──> KHOA_TAM (30s→60s→300s, muc_khoa tăng dần, lưu NVS) ──hết giờ / huy_khoa_tam──> THUONG
  (nút Exit LUÔN mở được, kể cả KHOA_TAM)

Chế độ 2 lớp (haiLop = bật):
  quẹt thẻ hợp lệ ──> choLop2 (10 s) ──đặt vân tay hợp lệ──> MỞ
                                     ──quá 10 s──> tính 1 lần sai
  MẤT cảm biến vân tay (lúc boot, hoặc 3 lần liền không trả lời lúc chạy) ──> ĐÓNG AN TOÀN:
     2 lớp VẪN bật (NVS không đổi), thẻ đúng KHÔNG mở (không tính sai), canhbao "Mat cam bien van tay";
     vào bằng nút Exit / lệnh `mo` ký từ xa / quản trị tắt 2 lớp từ xa (`che_do_2_lop` false — bật thì
     cần cảm biến: khong_co_cam_bien). 30 s hỏi lại cảm biến một lần, có lại thì canhbao "Co lai..." và
     2 lớp chạy tiếp như cũ.

Cảm biến vân tay (coVanTay):
  CÓ ──3 lần liền getImage không có gói trả lời──> MẤT ──30 s: verifyPassword OK──> CÓ
  (đang đăng ký mà mất cảm biến → hủy đăng ký)

Đăng ký vân tay (buocDk, không chặn loop()):
  DK_NGHI ──lệnh/serial dk──> DK_NGON_1 ──đặt ngón──> DK_NHAC ──nhấc ──> DK_NGON_2 ──đặt lại──> lưu → DK_NGHI
  (quá 30 s ở bất kỳ bước nào, ảnh hỏng, 2 lần không khớp, lỗi lưu, mất cảm biến → hủy; đăng ký TỪ XA
   thì hủy kèm nhatky + canhbao `tu_choi`, cach `tu_xa`, ma = ID, lydo "Dang ky van tay ID x that bai: ..."
   — lệnh đã trả `cho_dat_ngon` từ trước, người bấm chờ kết quả trong nhật ký)
  ID phải < sức chứa cảm biến (đọc bằng getParameters lúc boot / cắm lại): vượt → từ chối ngay
  (lệnh: `loi_cam_bien`; Serial: in lý do), không bắt đặt ngón rồi mới hỏng

Nonce: đổi khi (1) vừa nối MQTT — ngay khi có CONNACK, trước mọi lệnh; (2) nonce đủ 60 s tuổi;
       (3) ngay sau mỗi lệnh hợp lệ. Lệnh tới kiểm 10 bước, nonce cũ → nonce_cu.
       Mỗi lần đổi nonce kèm đúng một trangthai mới. trangthai mang nonce cũ không bao giờ được gửi:
       mất mạng thì không xếp; nối lại thì bỏ mọi bản đã xếp trước khi loop() đổi nonce "vừa nối"
       (đếm soLanNoi / soLanNoiDaXet); bản nào xếp xong mà nonce đổi rồi (theHeNonce) cũng bỏ.
```

**Vì sao 2 lớp "đóng an toàn" (lựa chọn của bản sửa — nhóm xác nhận lại rồi ghi vào báo cáo).** AS608 gắn phía ngoài cửa. Nếu mất
cảm biến mà firmware tự tắt 2 lớp (bản trước làm vậy, còn ghi luôn vào NVS), kẻ có thẻ lấy cắp chỉ cần giật
dây cảm biến rồi gây một lần khởi động lại (ngắt điện, sụt áp) là cửa hạ xuống "chỉ cần thẻ" — mãi mãi, kể
cả khi cảm biến được cắm lại. Chống đúng loại kẻ đó là lý do có 2 lớp. Đổi lại, lúc mất cảm biến người nhà
cầm thẻ cũng không vào bằng thẻ được — có nút Exit, lệnh mở từ xa, và quản trị (thấy canhbao) tắt được 2 lớp
từ xa nếu muốn chấp nhận rủi ro.

## Watchdog

Rủi ro: ESP32 treo đúng lúc chốt đang hút thì thanh ghi GPIO giữ mức cao, relay hút mãi, cửa mở và chốt nóng
(`../bao-mat/README.md` rủi ro 18). Firmware bật **Task Watchdog (TWDT)** cho `loop()`:

- `batWatchdog()` chạy **cuối `setup()`** (việc chậm lúc bật không tính), canh **tác vụ đang chạy `loop()`**:
  mạch thật là `loopTask`, Velxio là `main_task`. Velxio tự gọi `setup()`/`loop()` từ `app_main`, nên
  `loopTaskHandle` rỗng và `enableLoopWDT()` của Arduino không làm gì ở đó; firmware gọi thẳng
  `esp_task_wdt_add(NULL)` cho chạy được ở cả hai.
- **Hạn 10 s** (`HAN_WATCHDOG_MS`). Việc dài nhất có thật trong `loop()` là một bước vân tay khi cảm biến trả lời
  chậm: bước lưu mẫu gọi 4 lệnh AS608, mỗi lệnh chờ tối đa 1 s, tổng ~4 s. Đăng ký vân tay không chặn `loop()`.
  Trên Velxio, vòng dài nhất đo được là 840 ms (vòng có `tukiem`).
- `trigger_panic = true` **luôn**, không phụ thuộc cấu hình của bản dựng: không có cờ này TWDT chỉ in cảnh báo,
  không reset. Mạch thật (Arduino IDE, core 3.x): theo cấu hình mặc định của core, TWDT đã khởi tạo sẵn (5 s) →
  `esp_task_wdt_reconfigure`, giữ nguyên việc canh tác vụ idle mà bản dựng đã cấu hình — **nhánh này chưa chạy trên
  mạch thật**. Velxio có TWDT trong bản dựng nhưng tắt khởi tạo (sdkconfig của
  Velxio cho QEMU) → `esp_task_wdt_init`. Chọn lúc biên dịch theo `CONFIG_ESP_TASK_WDT_INIT`.
- Đầu mỗi vòng `loop()` gọi `choAnWatchdog()`: cho ăn và đo khoảng cách giữa hai lần. `bonho` và nhịp 60 s in
  `vong_max`, khoảng cách lớn nhất từ lúc bật, đúng cái watchdog canh.
- **Thử**: lệnh Serial `treo` hút relay rồi treo `loop()`. Watchdog khởi động lại sau ~10 s; `setup()` in
  `Ly do khoi dong: Watchdog (treo)`, sự kiện `khoi_dong` (vào `canhbao`) mang lý do đó. Trên Velxio: khởi động
  lại sau 10,5 s; chạy thường 249 s không lần nào reset oan; `tukiem` 52/52 và đầu-cuối 18/18 vẫn đạt
  (bằng chứng mục 12).
- Chỉ canh `loop()`. Tác vụ mạng treo thì cửa vẫn chạy offline (thẻ, vân tay, Exit), và mất kết nối lộ ra qua
  di chúc `ketnoi`, nên không cần reset vì nó. Thêm việc mới vào `loop()` thì giữ mỗi vòng dưới 10 s, hoặc gọi
  `esp_task_wdt_reset()` giữa chừng.

## Nạp mạch thật

Chỉ một cách: **Arduino IDE** (cần `python tao-cau-hinh.py` trước để có `cau-hinh.h`). Cài core **esp32 by
Espressif Systems bản 3.x** (Boards Manager; Velxio dùng arduino-esp32 3.3.10 / ESP-IDF 5.5). **Đừng dùng core 2.x**:
watchdog (`batWatchdog()`) dùng các tên cấu hình của ESP-IDF 5 (`CONFIG_ESP_TASK_WDT_EN`, `CONFIG_ESP_TASK_WDT_INIT`,
`esp_task_wdt_config_t`); core 2.x (ESP-IDF 4.4) vẫn biên dịch được nhưng nhánh `#if` bị bỏ qua, firmware chỉ in
`[WDT] Ban dung khong co TWDT` và `loop()` chạy **không có watchdog** — mất biện pháp cho rủi ro 18 mà không báo lỗi.
Core 3.x còn đổi chân mặc định của Serial2 (bẫy 1 trong `../HANDOFF.md`). Mở `sketch.ino`, đặt
board **ESP32 Dev Module** / **DOIT ESP32 DEVKIT V1**, cài thư viện trong `libraries.txt` (Library Manager),
chọn đúng cổng COM (CH340), **Upload**. `cau-hinh.h` nằm cùng thư mục sẽ được biên dịch kèm. Sửa
`#define WIFI_SSID` / `WIFI_PASS` sang WiFi **2,4 GHz** của nhà (ESP32 không bắt 5 GHz). Broker chạy trên máy
trong LAN: `tao-cau-hinh.py --may <IP LAN của máy>` và thêm IP đó vào SAN chứng chỉ (xem
`../broker/README.md`, `THEM_SAN`).

**Đừng nạp ảnh flash do Velxio biên dịch** (`binary_content` của `chay-velxio.py --chi-bien-dich`) vào mạch
thật: bản Velxio có `#define VELXIO` (sang-velxio.py chèn) nên dùng driver **ILI9341** thay cho ST7735 —
màn thật sẽ trắng/đen —, được dựng bằng `main.cpp` riêng của Velxio, gắn WiFi ảo, và có thêm tác vụ
`chepNut` chép chân nút của chip giả lập.

Mỗi cửa một `cau-hinh.h` (cửa thứ hai: `tao-cau-hinh.py --tai-khoan cua-sau`) — đừng nạp cùng một cửa cho
hai mạch: cả hai cùng nhận lệnh và cùng đổi nonce. Client id MQTT là `khoacua-<cua>-<16 hex ngẫu nhiên>`, sinh
lần đầu nối rồi giữ trong NVS (namespace `khoacua-id`): cố định qua mọi lần nối lại / khởi động lại (để broker
đóng phiên cũ ngay, di chúc "offline" không đè lên "online"), nhưng không đoán được từ MAC.

Checklist lắp-đo từng bước, bảng lỗi nhanh, thử các ca xấu (mất mạng, rút điện, reset): `../lap-mach/README.md`.

## Hạn chế (ghi vào báo cáo)

- **Số đo trên Velxio là của QEMU trên laptop**, không phải ESP32 thật: bắt tay TLS ~5–6 s và trễ
  khứ hồi ~0,2 s ở đây sẽ khác trên ESP32 thật + LAN thật. Heap thì sát (cùng firmware, cùng mbedTLS).
  **Stack `loop()` thì không**: Velxio gọi `loop()` từ `main_task` 8 KB ở lõi 0 (chung lõi với WiFi),
  `SET_LOOP_TASK_STACK_SIZE(12 KB)` bị bỏ qua; mạch thật là `loopTask` 12 KB ở lõi 1. Trên Velxio
  `stack_loop_con` còn ~6,2–6,4 KB sau mọi thao tác thường (thẻ, vân tay, lệnh ký, `tukiem`, `bonho`). Trường
  hợp xấu nhất là tin `lenh` lồng sâu do kẻ ghi được `lenh` gửi (bộ đọc JSON đệ quy): bản cũ nhận tới 32 tầng
  và một tin 31 tầng hạ `stack_loop_con` xuống ~4,2 KB (ăn thêm ~2,6 KB, phản biện vòng 2 đo); bản này chặn ở
  **8 tầng** — gửi tin 8, 9 và 32 tầng không làm số này đổi (6248 → 6248, bằng chứng mục 11). Mạch thật còn
  dư thêm ~4 KB. Đo lại khi linh kiện về.
- **Giới hạn riêng của firmware khi nhận `lenh`** (hợp đồng: mỗi tin một phanhoi, trừ bước 2):
  payload > 512 byte (`MAX_TIN_LENH`) → phanhoi id `""` `sai_dinh_dang`; payload > 984 byte với topic
  `…/cua-chinh/lenh` (bộ đệm PubSubClient 1024 byte phải chứa cả gói: 1 byte kiểu + 2 byte độ dài + 2 + 33 byte
  topic + 2 byte mã gói QoS 1) → PubSubClient 2.8 vứt trước khi tới firmware, không PUBACK, **không có
  phanhoi** (như tin bị vứt); lồng > 8 tầng (tính cả object gốc) → id `""` (bộ kiểm TS `docTinLenh` vẫn đọc
  được nên trả id của tin); hàng lệnh đầy (6 tin chờ) → bỏ tin, không phanhoi. Chỉ tin rác chạm các giới hạn này (lệnh server ký ~150 byte, 1
  tầng); hậu quả ngang việc kẻ ghi được `lenh` vứt bớt tin — điều hợp đồng đã nhận là không chặn được.
- **Velxio có lúc panic sau lệnh `reset`** (ESP.restart), ở cả firmware gốc lẫn firmware đã sửa: phiên
  sửa lỗi có 11 lần `reset`, 3 lần sau đó panic (cộng 2 lần ở phiên phản biện); một lần rơi vào vòng khởi
  động lại, panic ~1,3 s sau khi boot — trước cả dòng in đầu tiên của `setup()`. Điểm lỗi nằm trong mã ESP-IDF
  (bộ cấp phát `tlsf`, NVS, driver WiFi `ppTask`) lúc WiFi khởi động lại, và heap đã hỏng từ trước; một con trỏ
  bị đè chứa chữ ASCII `lxio`. **Nhưng chưa loại trừ được firmware**: lần P1 có hàm firmware trên stack (`inBoNho`
  ← `kiemNhipNonce` ← `loop`, gọi `heap_caps_get_largest_free_block`), lần P6 chưa giải được backtrace; heap hỏng
  mà chưa rõ ai ghi đè thì có thể là lỗi ghi tràn trong firmware (`../bao-mat/README.md` rủi ro 23). Bộ kiểm toàn vẹn heap chạy dày (10–20 ms một
  lần, phiên phản biện) không bắt được hỏng nào trước đó. Chưa từng panic khi không `reset` (ngâm 32 phút
  sạch). Giả thuyết: giả lập không đặt lại hết trạng thái khi reset mềm (lõi thứ hai / DMA WiFi), **chưa chứng
  minh** — chạy lại đúng bài ngâm, có `reset`, trên ESP32 thật khi linh kiện về, bật
  `CONFIG_HEAP_POISONING_COMPREHENSIVE` nếu dựng được. Gặp trên Velxio: dừng rồi chạy lại `chay-velxio.py` (Run mới = QEMU mới). Chi tiết + backtrace:
  [`../bao-mat/bang-chung/firmware-velxio.txt`](../bao-mat/bang-chung/firmware-velxio.txt) mục 9.
- Lệnh Serial **`bonho`** chạy `heap_caps_check_integrity_all` trước khi đi qua heap (in địa chỉ khối hỏng
  thay vì panic); nhịp 60 s chỉ in bộ đếm heap/stack (không đi qua heap).
- **Sự kiện cảm biến** ("Mat cam bien van tay", "Co lai cam bien van tay") đi bằng `su_kien: "khoi_dong"`,
  `cach: "he_thong"` vì hợp đồng (`../mqtt/README.md`, `hop-dong.ts`) chưa có loại sự kiện riêng — đề xuất
  thêm `su_kien: "cam_bien"` ở bản sau. Không có cảm biến vân tay thì 30 s một lần `loop()` chờ ~1 s
  (`verifyPassword` hết giờ) để tự nhận cảm biến khi được cắm.
- **Vòng đệm gửi lại 16 tin / 75 s (`nop-2.3`)**: nằm trong RAM (~4 KB) — ESP32 khởi động lại (mất điện, watchdog)
  trong lúc còn tin chờ gửi lại thì các tin đó mất; quá 16 tin trong khoảng mù thì tin cũ nhất mất (HT28 cố tình làm
  tràn: 20 tin → mất 4). Hai lần mất mạng sát nhau làm một tin được gửi lại nhiều lần (server bỏ bản trùng). Cách
  triệt để hơn: client esp-mqtt có QoS 1 + outbox, hoặc server xác nhận `stt` đã nhận.
- **Hàng đợi gửi bù 30 tin**: `trangthai` chỉ chiếm tối đa 1 ô, nhưng mất mạng lâu mà có người quẹt thẻ
  liên tục (mỗi lần ≥ 1 s) thì vẫn đẩy được nhật ký cũ ra khỏi hàng (bỏ tin cũ nhất). Bản sau: ưu tiên giữ
  `canhbao`, hoặc ghi nhật ký offline vào flash.
- **CPU 80 MHz CHƯA được kiểm.** Velxio không mô phỏng tần số CPU: QEMU chạy lệnh cùng tốc độ ở 80 hay
  240 MHz (phản biện vòng 2 đo cùng bản build: bắt tay TLS 80 MHz 5562 / 5825 / 6205 ms, 240 MHz 5900 /
  6222 / 6049 / 5254 ms — như nhau; con số "5,1 s ở 80 so với 6,0 s ở 240" của bản trước chỉ là dao động). Vì vậy Velxio không chứng
  minh được 80 MHz đủ cho TLS + màn. Ngược lại ở 80 MHz chính Velxio khởi động chậm hẳn (lần bật đầu, từ
  `entry` tới dòng in đầu của `setup()`: 11,6 s so với ~2,6 s ở 240 MHz; phản biện vòng 2 còn gặp một lần
  sau `reset` mất 55 s) → **bản Velxio chạy 240 MHz** (`#ifdef VELXIO` trong `sketch.ino`); logic firmware
  không phụ thuộc tần số. Chi tiết: bằng chứng mục 11.4. Mạch thật: đo bắt tay TLS + thời gian vẽ màn ở 80 MHz trên ESP32 thật rồi
  mới chốt; chậm quá hay màn chớp thì đổi `TAN_SO_CPU_MHZ` thành 240.
- **Font GFX không có dấu tiếng Việt** → chữ trên màn không dấu.
- **Đăng ký vân tay** vẫn cần người đặt ngón 2 lần; nếu không ai đặt trong 30 s thì hủy. Không chặn
  `loop()` (khác Bài 3–6). Đăng ký từ xa mà hỏng → nhatky + canhbao `tu_choi` (cach `tu_xa`, ma = ID) —
  có trong bảng `su_kien` của hợp đồng (`../mqtt/README.md`); thiết bị giả TS (`luat-cua.ts`) cũng báo như vậy
  khi quá 30 s chưa đặt ngón.
- **Sức chứa cảm biến vân tay**: firmware đọc bằng `getParameters()` mỗi lần thấy cảm biến (boot, cắm lại).
  Bắt buộc: thư viện Adafruit để `capacity = 64` cho tới lúc đó, và `fingerSearch()` chỉ tìm trong ô
  0..capacity-1 — thiếu bước này thì vân tay đăng ký ở ID ≥ 64 lưu được nhưng **không bao giờ khớp** (mỗi lần
  quét tính 1 lần sai → khóa tạm). Đọc hỏng 2 lần → coi là 300 (AS608). Bản clone ít ô (vd 162): ID vượt sức
  chứa bị từ chối ngay (`loi_cam_bien` cho lệnh, `vt_khong_co` khi xóa).
- **Không mã hóa nội dung** `nhatky`/`trangthai` (chỉ ký lệnh). UID thẻ trong nhật ký bảo mật nhờ TLS +
  ACL (lớp A broker). Rủi ro còn lại: `../mqtt/README.md` mục "Mô hình kẻ tấn công".
- **Thẻ UID 4 byte** (thẻ 7 byte chưa hỗ trợ). Tối đa 20 thẻ, vân tay ID 1–299 và nhỏ hơn sức chứa cảm
  biến (AS608: 300 → 1–299).
- Bẫy Velxio/ESP32 (Serial2 chân 16/17, nút lúc khởi động, màn vẽ chậm, RNG cần RF…): xem
  `../HANDOFF.md` mục "Bẫy đã gặp" và chú thích trong `sketch.ino`.

## File trong thư mục

| File                            | Nội dung                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| `sketch.ino`                    | firmware bản nộp (chạy Velxio + mạch thật)                                            |
| `cau-hinh.mau.h`                | mẫu cấu hình (commit, không bí mật)                                                   |
| `cau-hinh.h`                    | cấu hình thật do `tao-cau-hinh.py` sinh — **gitignore**                               |
| `tao-cau-hinh.py`               | sinh `cau-hinh.h` từ `../bi-mat/` (CA, mật khẩu cửa, `K_cua` tính từ `K_goc`)         |
| `vector-nhung.h`                | 52 ca vector thử nhúng cho `tukiem` — sinh từ `../mqtt/vector-thu.json`               |
| `tao-vector-nhung.py`           | sinh `vector-nhung.h` (`--kiem` để kiểm khớp); chạy lại khi `vector-thu.json` đổi     |
| `thu-dau-cuoi.ts`               | kiểm chứng đầu-cuối phía server (tsx, ký bằng `ky-lenh.ts`, lái Velxio qua cổng 8799) |
| `diagram.json`, `libraries.txt` | sơ đồ + thư viện cho Velxio / Wokwi                                                   |
