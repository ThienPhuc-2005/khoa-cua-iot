# Đồ án khóa cửa — học trước trên Wokwi

Mỗi thư mục là một bài, có sẵn 2–3 file để dán vào Wokwi:

| Bài | Thư mục            | Học được gì                                                                                             |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------- |
| 1   | `bai-1-nut-relay/` | Nút nhấn, chống dội, relay, mở 4 giây rồi tự khóa bằng `millis()`                                       |
| 2   | `bai-2-rfid/`      | Thêm RC522 (SPI), so UID với danh sách, còi báo đúng/sai, nút Exit                                      |
| 3   | `bai-3-van-tay/`   | Vân tay AS608 (UART), quét không chặn, đăng ký/xóa qua Serial — **chỉ Velxio**                          |
| 4   | `bai-4-tong-hop/`  | Thẻ + vân tay, thẻ master thêm/xóa thẻ, lưu NVS, sai 5 lần khóa 30 s — **chỉ Velxio**                   |
| 5   | `bai-5-mqtt/`      | Bài 4 + WiFi/MQTT: nhật ký, cảnh báo, trạng thái, mở từ xa (`../mqtt/`) — **chỉ Velxio**                |
| 6   | `bai-6-tft/`       | Bài 5 + màn TFT (ST7735; Velxio dùng ILI9341), vẽ bằng "giấy nháp", nút Exit bằng ngắt — **chỉ Velxio** |

## Cách chạy một bài trên Wokwi

1. Mở https://wokwi.com/projects/new/esp32
2. Tab **sketch.ino**: xóa hết, dán nội dung `sketch.ino` của bài.
3. Tab **diagram.json**: xóa hết, dán nội dung `diagram.json` của bài → mạch hiện ra bên phải.
4. Nếu bài có `libraries.txt` (Bài 2): bấm mũi tên ▾ cạnh tab → **New file...** → đặt tên
   `libraries.txt` → dán nội dung vào. (Hoặc tab **Library Manager** → `+` → tìm `MFRC522`.)
5. Bấm nút ▶ xanh. Bản miễn phí phải chờ biên dịch 30 giây – vài phút, bình thường.
6. Xem chữ in ra ở khung **Serial Monitor** bên dưới mạch.

Muốn lưu lại thì bấm **SAVE** (cần đăng nhập, miễn phí).

## Cách chạy trên Velxio (máy mình, biên dịch vài giây)

Velxio chạy sẵn trong Docker của WSL: mở **http://localhost:3080** (sau khi bật lại Windows,
gõ `wsl` một lần trong Terminal cho nó khởi động). Container chỉ publish **`127.0.0.1:3080`** (rủi ro 21 trong
`../bao-mat/README.md`): Velxio không có đăng nhập, nên không được nghe trên IP của WSL hay mạng docker.
Container cũ tạo bằng `-p 3080:80` (nghe mọi địa chỉ) thì chạy `tao-lai-velxio.sh` (Khoa-Cua.exe tự chạy mỗi lần
bật): tạo lại container với `-p 127.0.0.1:3080:80`, giữ image + 5 volume + mạng `khoacua`, rồi chạy lại
`an-quang-cao-velxio.sh` và `cho-nhung-velxio.sh` (phần sửa trong container mất khi tạo lại). Hỏng giữa chừng
thì script trả container cũ về như trước. `bash tao-lai-velxio.sh --kiem` chỉ in cổng đang publish.

1. Tạo file zip cho Velxio (Velxio đặt tên board/chân khác Wokwi, và cần chip RC522 tự viết):
   ```bash
   python sang-velxio.py
   ```
   → ra `bai-1-nut-relay.velxio.zip`, `bai-2-rfid.velxio.zip`.
2. Velxio → **File → Import** → chọn file `.velxio.zip`. Bài 2 hỏi cài thư viện MFRC522 → **Install**.
3. Bấm ▶ **Run**. Lần đầu ~90 giây, các lần sau ~6 giây.
4. Bài 2: bấm nút **DAT THE 1** (thẻ hợp lệ) hoặc **DAT THE 2** (thẻ lạ) để quẹt thẻ.
   Chip RC522 tự viết nằm ở `../chip-tu-viet/rc522/` — đọc README ở đó.

Đèn MỞ/KHÓA nối qua tiếp điểm relay sáng đúng trên Velxio từ 02/10: script đặt cuộn relay 3,3 V và hạ
ID phần tử về chữ thường (chi tiết trong chú thích `sang-velxio.py`). Zip cũ tạo trước ngày đó thì chạy lại script.

**Nút của chip tự viết và SPICE (sửa 13/10/2026, zip cũ hơn thì tạo lại):**

- Nút `DAT THE` / `NGON` đi vòng qua firmware: nút vào một GPIO, tác vụ `chepNut` (chỉ có trong bản Velxio) chép
  mức sang GPIO "gương" mà chip theo dõi. Board ESP32 của Velxio (DevKit V1 30 chân) **không có GPIO 0**, nên gương
  không bao giờ dùng chân 0 (zip cũ của Bài 6 / bản nộp nối `NGON1` vào `esp32:0`: console báo `Pin 0 not found`,
  nút chết). Script cũng tự báo lỗi nếu diagram có dây vào chân board không có.
- Nút ưu tiên chân có `INPUT_PULLUP` (33, 13, 21, 22). Bài 6 và bản nộp hết chân đó (màn TFT + đèn nền), nên nút
  thứ 3–4 xuống 34 / 35 / 36: tác vụ chép nút bật bit kéo lên `FUN_PU` trong IO_MUX của chân đó — chip thật không có
  điện trở kéo ở 34–39 nên bit này vô hại, nhưng Velxio đọc đúng bit này để phát `gpio_pull`, và giao diện web đặt
  mức nghỉ 1 như mọi nút `INPUT_PULLUP` (không có thì chân nằm ở 0 = nút như đang bị giữ, nhấn không ra sườn).
  Bản nộp hiện ra: `DAT THE 1`=33→14, `DAT THE 2`=34→12, `NGON 1`=35→22, `NGON 2`=36→13. Bài 1–5 không đổi.
- **Không có "ngón ma" lúc khởi động** (sửa lần hai 13/10): zip của vòng sửa trước thỉnh thoảng (1/5 lần Run) cho chip
  AS608 thấy `NGON 1` được bấm ngay sau Run mà không ai bấm. Nguyên nhân: QEMU của Velxio cho chân 35 đọc 1 sẵn, nên vòng
  chép đầu tiên đưa gương 22 lên 1 trước khi có `gpio_pull`; chân nút lỡ đọc 0 một lần trước khi mức nghỉ ổn định
  là gương có sườn xuống. Giờ gương được đặt mức nhả (1) ngay khi xuất ra, và chỉ bắt đầu chép khi chân nút đã đọc 1
  liên tục 2 s (`CHO_NGHI_NUT`). Không ai bấm trong 2 s đầu vì firmware còn đang `setup()`.
- Velxio bỏ qua cú bấm giữ dưới khoảng 20 ms (tác vụ chép đọc nút mỗi 10 ms; nút `EXIT` của firmware cũng có lọc
  rung). Bấm bằng chuột, nhấn rõ khoảng 0,1 s.
- **SPICE trên trình duyệt từng sập** sau vài chục giây ("solve failed: Maximum call stack size exceeded", nhãn
  "SPICE 0 nets", mọi nút chết tới khi tải lại trang): mỗi sườn của chân có dây (RC522 SS ở GPIO 5, hỏi thẻ liên tục)
  là một lệnh `op` gửi ngspice, ngspice giữ lại hết, và lần dựng lại mạch đầu tiên sau ~1500 lệnh (bấm nút sau
  ~75 s không bấm gì) tràn ngăn xếp WASM. Tác vụ chép nút giờ lật bit kéo lên của chân 37 (không nối gì) mỗi 10 s
  để giao diện dựng lại mạch đều đặn. Bằng chứng: `../bao-mat/bang-chung/velxio-trinh-duyet.txt`.

`sang-velxio.py` nhận cả **đường dẫn bất kỳ**, ví dụ `python sang-velxio.py ../firmware-ban-nop`. Zip được
đặt cạnh thư mục bài; thêm `--ra <thư mục>` nếu muốn để chỗ khác. Không ghi tên bài thì script chỉ chuyển
các thư mục `bai-*`.

Nếu sketch có `#include "x.h"` mà `x.h` nằm ngay trong thư mục bài (ví dụ `cau-hinh.h`), script **chép
nội dung file đó vào sketch.ino** trong zip, vì Velxio chỉ biên dịch sketch chính. Vì vậy zip của bài có
`cau-hinh.h` chứa luôn mật khẩu: `*.velxio.zip` đã gitignore, nhưng đừng gửi zip đó cho ai.

File `.h` có `#pragma once` mà được include ở nhiều chỗ (vd cả `sketch.ino` lẫn một `.h` khác cùng
include `cau-hinh.h`) chỉ được chép một lần, như trình biên dịch làm. Các lần sau thay bằng một dòng
chú thích `// [Velxio] ... da chen o tren`. File không có `#pragma once` thì chép mỗi lần include.

## Nhúng Velxio vào app khóa cửa: `cho-nhung-velxio.sh`

Velxio gốc gửi `X-Frame-Options: SAMEORIGIN`, nên app ở `http://localhost:5320` không nhúng được Velxio
(`:3080`) vào tab Mô phỏng: iframe trắng, báo "localhost từ chối kết nối". Script sửa nginx **trong container
`velxio`**:

- gỡ `X-Frame-Options` ở mọi cấp;
- thêm `Content-Security-Policy: frame-ancestors 'self' http://localhost:5320 http://127.0.0.1:5320` (chỉ app
  khóa cửa được nhúng, trang lạ vẫn bị chặn);
- thêm `Cache-Control: no-cache` cho riêng HTML, để trình duyệt không giữ trang cũ còn mang header cũ.

Lần đầu, script sao lưu conf gốc vào `/etc/nginx/default.conf.goc-khoacua`. Lần nào chạy cũng dựng lại từ bản
gốc, nên chạy nhiều lần vẫn ra đúng một file. Nếu conf không đổi thì script không nạp lại nginx. Nếu có đổi
thì chạy `nginx -t` trước; lỗi thì trả lại conf cũ.

**Khoa-Cua.exe tự gọi script này mỗi lần bật**, nên bình thường không phải chạy tay. Muốn chạy tay (Git Bash):

```bash
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\wokwi' -- bash cho-nhung-velxio.sh          # cho phép nhúng
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\wokwi' -- bash cho-nhung-velxio.sh --kiem   # chỉ xem header
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\wokwi' -- bash cho-nhung-velxio.sh --bo     # hoàn tác
```

Kiểm bằng tay: `curl -I http://127.0.0.1:3080/editor/` phải thấy dòng `Content-Security-Policy: frame-ancestors
...` và không thấy `X-Frame-Options`. Muốn thử app ở cổng khác (vd 5332) thì chạy với
`NHUNG_THEM="http://localhost:5332"`. Lần bật Khoa-Cua.exe sau, conf tự về chỉ cho cổng 5320.

Phần sửa nằm trong container: stop / start vẫn giữ. Tạo lại container (cập nhật Velxio) thì mất phần sửa, và
Khoa-Cua.exe sẽ tự sửa lại ở lần bật sau. `an-quang-cao-velxio.sh` là việc riêng: nó sửa file HTML, không đụng
nginx. Chạy hai script theo thứ tự nào cũng được.

## Chạy trên Velxio không cần trình duyệt: `chay-velxio.py`

Script tự biên dịch qua API của Velxio, chạy ESP32 ảo qua WebSocket rồi in Serial ra terminal. Nó còn
bấm nút và gõ Serial theo kịch bản. Chỉ dùng thư viện chuẩn của Python, không phải cài thêm gì.

```bash
python chay-velxio.py bai-1-nut-relay --giay 20
python chay-velxio.py thu-tls --cho "KET THUC" --giay 300 --log ra.txt
python chay-velxio.py bai-4-tong-hop --kich-ban kb.json --cho "\[MO\]"
```

Kịch bản là file JSON, các bước chạy lần lượt. Ví dụ file `kb.json`:

```json
[
  { "cho": "Bai 4", "han": 40 },
  { "serial": "the\n" },
  { "nut": 32, "giu_ms": 200 },
  { "cho": "\\[MO\\]", "han": 5 }
]
```

| Tùy chọn          | Ý nghĩa                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `--cho REGEX`     | thấy chuỗi này trên Serial thì dừng; mã thoát 3 nếu hết `--giay` mà chưa thấy. Regex sai thì báo ngay, trước khi biên dịch |
| `-D TEN=GIA`      | thêm `#define` vào đầu sketch                                                                                              |
| `--chi-bien-dich` | chỉ biên dịch, không chạy                                                                                                  |
| `--giu-het`       | hiện cả dòng nhiễu `periph_ctrl: phy module clock bits` (mặc định ẩn)                                                      |

Mô tả đầy đủ nằm ở đầu file script.

**Cổng điều khiển** `--dieu-khien CỔNG` (script kiểm thử lái nút / Serial và đọc Serial qua HTTP, ví dụ
`../firmware-ban-nop/thu-dau-cuoi.ts`, `../kiem-thu/api.mjs`): chỉ nghe `127.0.0.1`, và từ 12/10/2026 trả **403**
cho yêu cầu kiểu trang web — Host khác `127.0.0.1:CỔNG` / `localhost:CỔNG` (DNS rebinding), có header `Origin`,
hoặc POST không phải `Content-Type: application/json`. Không có lớp này thì trang web lạ mở trong trình duyệt của
máy đang chạy thử gửi được `fetch(..., {mode: "no-cors"})` để gõ Serial / nhấn nút Exit trên ESP32 ảo
(`../bao-mat/bang-chung/cong-dieu-khien-velxio.txt`). Script tự viết gọi cổng này thì gửi như Node `fetch`: không
`Origin`, POST kèm `Content-Type: application/json`.

**Chưa hỗ trợ chip tự viết (RC522, AS608).** Bài có chip vẫn chạy được firmware, nhưng như thể chưa cắm
chip. Muốn hỗ trợ thì runner phải tự dựng hai thứ mà giao diện Velxio vẫn gửi kèm lệnh `start_esp32`:

- `sensors: [{sensor_type: "custom-chip", wasm_b64, pin_map, attrs, ...}]`;
- `bus_map.spi` cho RC522 và `bus_map.uart` cho AS608.

## Wokwi khác mạch thật ở đâu

| Trên Wokwi                           | Mạch thật                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------- |
| Đèn xanh nối qua relay = chốt khóa   | Chốt khóa G51 12V, **diode 1N5406** mắc ngược song song chốt               |
| Relay lấy điện từ chân VIN của ESP32 | Relay lấy 5V từ LM2596, chung GND với ESP32                                |
| Relay kích mức HIGH                  | Đặt jumper trên module relay ở **H** (nếu đặt L thì đổi `RELAY_HUT = LOW`) |
| Không cần nguồn ngoài                | Adapter 12V → LM2596 chỉnh **đúng 5V** trước khi cắm ESP32                 |

Sơ đồ chân dùng chung cho cả đồ án (đã khớp với code):

```
RC522 : SDA=D5  SCK=D18  MOSI=D23  MISO=D19  RST=D27  3.3V=3V3
Relay : IN=D26   Còi: D25   Nút Exit: D32 (nối xuống GND)
Vân tay (sau này): RX2=D16, TX2=D17
```
