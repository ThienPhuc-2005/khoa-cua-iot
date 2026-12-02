# Kiến trúc hệ thống — khóa cửa vân tay + RFID

> Tài liệu nguồn cho **Chương 3** của báo cáo (kiến trúc tổng quan, đối chiếu khuôn). Trạng thái ghi theo
> ngày 12/10/2026. Hình `hinh/kien-truc.svg` nên in ngang trang A4.

## 1. Đề tài thuộc nhóm nào

- Slide chương 5 (tr.8–9) có dự án **P2. Smart Home** — "Ứng dụng IoT trong nhà thông minh". Hình "Home
  Automation" ở tr.9 có hạng mục **Door Locks**. Đề tài của nhóm (khóa cửa mở bằng thẻ RFID hoặc vân tay,
  giám sát và điều khiển từ xa) thuộc đúng nhóm này.
- Hệ thống dựng theo khuôn **"Design Example: Smart Hydroponic Farming"** (ch.5 tr.7, gần giống ch.3 tr.65 — bản
  ch.3 thiếu ý Data Analysis của Part 3): ba phần **Part 1 thiết bị ESP32**, **Part 2 dịch vụ MQTT trên
  server**, **Part 3 web server app**.
- Quy trình theo ch.5 tr.4: lập nhóm (3 người) → xác định bài toán → phân tích, thiết kế (kiến trúc tổng
  quan, chi tiết thành phần, chọn phần cứng, chọn phần mềm và công nghệ) → xây dựng → thuyết trình, báo cáo.
  File này là bước **thiết kế kiến trúc tổng quan**.

## 2. Sơ đồ

![Kiến trúc 3 phần của hệ thống khóa cửa](hinh/kien-truc.svg)

Cách đọc giống slide: mũi tên đỏ là gửi đi (publish), xanh là nhận về (subscribe), xám là HTTP giữa server
và trình duyệt. Số (1)…(4) theo đúng bốn dịch vụ của khuôn: (1) xác thực, (2) thu thập, (3) điều khiển,
(4) keep_alive.

## 3. Ba phần

### 3.1. Phần 1 — Thiết bị (ESP32)

**Phần cứng:** ESP32 DevKit V1 30 chân (CH340), đầu đọc RC522, cảm biến vân tay AS608, nút Exit, relay opto
1 kênh, chốt G51 12 V, còi, màn TFT 1,8" ST7735, mạch hạ áp LM2596, adapter 12 V 2 A. Sơ đồ chân, nguồn, BOM,
ngân sách dòng, hộp: [`phan-cung.md`](phan-cung.md).

**Firmware** chia hai luồng, đối chiếu với "Kiến trúc Firmware trên thiết bị ESP32" (ch.3 tr.67):

| Khuôn (ch.3 tr.67)                                    | Nhóm làm                                                                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| TASK 1 `MQTT_EVENT_HANDLER`: nối, xác thực, nhận lệnh | **Tác vụ mạng** (FreeRTOS): nối WiFi + MQTT qua TLS, tự nối lại; lệnh tới thì xếp vào hàng đợi lệnh       |
| TASK 2 đọc cảm biến → bộ đệm                          | **`loop()`**: đọc RC522, AS608; nút Exit bắt bằng ngắt (Bài 6)                                            |
| TASK 3 điều khiển cơ cấu chấp hành ← hàng đợi lệnh    | **`loop()`**: kiểm lệnh 10 bước (mqtt/README.md, "Thứ tự kiểm ở thiết bị") rồi điều khiển relay, còi, TFT |
| TASK 4 publish dữ liệu cảm biến                       | tác vụ mạng gửi **hàng đợi 30 tin** (`nhatky`, `canhbao`, `trangthai`, `phanhoi`)                         |
| TASK 5 publish KeepAlive                              | **nhịp 60 s** xếp hàng từ `loop()` + **di chúc LWT** đặt lúc CONNECT                                      |

Vì sao tách: `mqtt.connect()` chặn vài giây khi broker không trả lời. Nếu nó nằm cùng luồng với cửa thì
người bên trong bấm Exit lúc đó không ra được. `loop()` không bao giờ chờ mạng, chỉ bỏ tin vào hàng đợi rồi
đi tiếp. Kiến trúc này đã chạy ở Bài 5 và Bài 6 (`wokwi/bai-5-mqtt`, `wokwi/bai-6-tft`: `xTaskCreate(tacVuMang…)`,
`hangGui` 30 tin, `hangLenh` 5 tin).

**Dữ liệu giữ trong thiết bị:** NVS (danh sách thẻ, số lần khởi động, bậc khóa tạm), mẫu vân tay nằm trong
AS608 (ESP32 chỉ nhận về số ID), khóa `K_cua` của riêng cửa đó (trong cấu hình firmware, gitignore). Thiết bị
**không mở cổng nghe nào** và không có OTA: nó chỉ chủ động nối ra broker.

### 3.2. Phần 2 — Dịch vụ MQTT trên máy chủ

"Máy chủ" là laptop của nhóm. Trên đó chạy:

- **Broker Eclipse Mosquitto 2.0.22** trong Docker (WSL2): TLS 1.2/1.3 ở cổng 8883 (chỉ mở trên `127.0.0.1` và
  trong mạng docker `khoacua`), mỗi thành phần một tài khoản, ACL theo `%u`, cấm ẩn danh, không mở WebSocket.
  Chi tiết: [`../broker/README.md`](../broker/README.md).
- **Server Node** (plugin trong Vite, tài khoản MQTT `may-chu`): máy ghi SQLite, bộ ký lệnh, cổng HTTP cho
  trình duyệt.

Bốn dịch vụ của khuôn:

| Dịch vụ (khuôn) | Ai làm                                                | Cách làm                                                                                                                                                                                         | Bằng chứng / trạng thái                                                                                                                                                                     |
| --------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication  | broker                                                | Gói CONNECT mang tên + mật khẩu, đi bên trong TLS. Broker trả **CONNACK 0 = PASS**, **5 "not authorised" = FAIL** (MQTT 3.1.1; MQTT 5 là mã 135). ACL quyết định tài khoản nào đọc/ghi topic nào | **Xong.** TC01–TC21 trong `../bao-mat/bang-chung/broker-kiem-tra.txt` (36/36); ESP32 trên Velxio sai mật khẩu → CONNACK 5 (`thu-tls-velxio.txt`)                                            |
| Collect         | máy ghi (`dashboard/may-chu/may-ghi.ts`, `so-ghi.ts`) | Nghe `nhatky`/`canhbao`, lưu nguyên văn kèm cột tách sẵn (`boot`, `stt`, `t`, `su_kien`, `cach`, `ma`) vào SQLite; ghi cả khi không mở trình duyệt                                               | Có từ mức 2. Giai đoạn B thêm bảng `ket_noi`, `phanhoi`, `lenh_gui`                                                                                                                         |
| Control         | server (`dashboard/may-chu/ky-lenh.ts`)               | Server ký **mọi** lệnh bằng HMAC-SHA256 với nonce do thiết bị phát; kiểm chữ ký `phanhoi`; sổ nonce mỗi cửa; chỉ một tiến trình ký                                                               | Bộ ký + 32 test giao thức **xong** (`tests/ky-lenh.test.ts`; `npm test` 51/51 tại commit 0b46678). `/api/lenh` đã chạy với thiết bị giả (`../bao-mat/bang-chung/server-kiem-tra.txt` mục 5) |
| keep_alive      | broker + server                                       | MQTT keepalive + di chúc `ketnoi = "offline"` (giữ lại). `trangthai` mỗi 60 s mang `uptime`, `heap`, `rssi`, `nonce`. Còn `online` mà quá 120 s không có `trangthai` nghĩa là `loop()` bị treo   | Giao thức xong (mqtt/README.md, "Nhịp 60 s = dịch vụ keep_alive"); hiển thị ở giai đoạn B/D                                                                                                 |

### 3.3. Phần 3 — Web app

- Trình duyệt **chỉ nói chuyện với server** trên cùng máy: đăng nhập → nhận dòng sự kiện qua **SSE**
  (`/api/su-kien`) → gửi lệnh qua `/api/lenh` (server ký) → đọc lịch sử `/api/lich-su` (JSON, CSV) và thống kê
  `/api/thong-ke`. Trình duyệt không cầm mật khẩu broker, không cầm khóa HMAC.
- Các tab (kế hoạch giai đoạn D): Điều khiển, Mô phỏng (Velxio nhúng), Thiết bị giả, Thống kê & Phân tích,
  Người dùng / Thẻ, Bảo mật, Tài liệu, Cài đặt.
- Bốn ý của khuôn Part 3:
  1. hiển thị dữ liệu (views, graphs) → tab Điều khiển (thẻ từng cửa, nhật ký trực tiếp) và biểu đồ;
  2. quản lý dữ liệu (database query) → câu SQL thật trên SQLite, xuất CSV;
  3. GUI điều khiển → nút Mở / Hủy khóa tạm / thêm, xóa thẻ, lệnh được ký ở server;
  4. phân tích dữ liệu → giờ cao điểm, tỉ lệ từ chối, thẻ lạ thử nhiều lần, thời gian online từng cửa.
- **Mức 2 (trước giai đoạn B):** dashboard React nối thẳng broker công cộng qua WebSocket, thẻ cửa, nhật ký, lệnh
  v1, nạp lịch sử từ máy ghi (`dashboard/README.md`). Bản nộp bỏ đường WebSocket và chuyển hết qua server; bản
  server ngày 12/10/2026 đã không còn mqtt.js trong bundle trình duyệt (`../bao-mat/bang-chung/server-kiem-tra.txt`
  mục 1).

## 4. Các luồng chính

### 4.1. Quẹt thẻ (dịch vụ thu thập)

1. RC522 đọc UID → `loop()` so với danh sách trong NVS → mở relay 4 s, còi kêu, TFT báo.
2. `loop()` tạo sự kiện `{"boot","stt","t","su_kien":"mo","cach":"the","ma":"<UID>","sai"}` rồi bỏ vào hàng đợi gửi.
3. Tác vụ mạng publish `khoacua/nhom3-a7f2/cua-chinh/nhatky` (QoS 0, qua TLS). Mất mạng thì tin nằm lại hàng
   đợi (tối đa 30 tin, đầy thì bỏ tin cũ nhất), nối lại thì gửi bù. `t` là giờ **xảy ra**, nên tin gửi bù vẫn
   xếp đúng chỗ.
4. Broker kiểm ACL (`cua-chinh` chỉ được ghi nhánh của chính nó) rồi chuyển cho `may-chu`.
5. Máy ghi cất vào SQLite; server đẩy sự kiện lên trình duyệt qua SSE.

### 4.2. Mở cửa từ web (dịch vụ điều khiển)

1. Người dùng đã đăng nhập bấm **Mở** → trình duyệt gọi `POST /api/lenh`.
2. Server kiểm phiên đăng nhập và nguồn gọi; kiểm mình vẫn giữ quyền ký (luật 10); hỏi sổ nonce xem nonce mới
   nhất của cửa có ký được không (chưa ký lần nào, chưa quá 100 s tuổi, không nằm trong 100 s đầu sau khi
   server khởi động).
3. Server dựng `{"id","lenh":"mo","nonce","ky"}` với
   `ky = HMAC-SHA256(K_cua, "v1|nhom3-a7f2|cua-chinh|<id>|mo|<nonce>|")`, publish `.../lenh` QoS 1, **không** retained.
4. ESP32 kiểm 10 bước. Hợp lệ thì **đổi nonce ngay**, mở cửa, gửi `phanhoi`
   `{"id","ok":true,"lydo":"da_mo","nonce_moi","ky"}` và một `trangthai` mới.
5. Server `kiemPhanHoi()` → `ketLuanPhanHoi()` → báo kết quả qua SSE. Gặp `nonce_cu` thì đóng lệnh và báo "chưa
   chắc cửa đã làm hay chưa", **không bao giờ tự ký lại**.

### 4.3. Thiết bị rớt mạng (dịch vụ keep_alive)

1. ESP32 mất WiFi hay mất điện → broker không nhận được gói nào trong 1,5 × keepalive (firmware bản nộp đặt
   `mqtt.setKeepAlive(30)` → tối đa khoảng 45 s; Bài 5/6 dùng mặc định 15 s của PubSubClient → khoảng 23 s) →
   broker tự đăng di chúc `ketnoi = "offline"` (giữ lại).
2. Server thấy `offline` → web làm mờ thẻ cửa, ghi "trạng thái cuối cùng".
3. Trong lúc đó cửa **vẫn chạy**: thẻ và vân tay kiểm tại chỗ, nút Exit không cần mạng. Sự kiện xếp hàng.
4. Có mạng lại: thiết bị nối lại bằng phiên sạch, **đổi nonce trước khi xét bất kỳ tin nào tới**, đăng
   `online` + `trangthai`, rồi gửi bù các sự kiện.

## 5. Đối chiếu khuôn của thầy ↔ nhóm làm ↔ lý do

| #   | Khuôn (ch.5 tr.7; ch.3 tr.65–67)                                                        | Nhóm làm                                                                                                                                                                                                                                                                                                                          | Lý do                                                                                                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | (1a) thiết bị publish `(id, passwd)` lên **authentication topics**, (1d) nhận PASS/FAIL | Xác thực ngay ở gói **CONNECT** của MQTT: mỗi thiết bị một tài khoản, mật khẩu ngẫu nhiên 32 ký tự, đi bên trong TLS. **CONNACK 0 = PASS, CONNACK 5 = FAIL** (MQTT 5: 135)                                                                                                                                                        | Mật khẩu gửi lên một topic thì client nào subscribe topic đó cũng đọc được. Thiết bị chưa xác thực vẫn publish/subscribe được, tức chưa có xác thực thật. Dùng cơ chế chuẩn của MQTT, không tự chế giao thức (OWASP I4). Bằng chứng TC01–TC06 |
| 2   | Server có **Authentication service** riêng (1b, 1c)                                     | Broker làm xác thực (`passwd` băm PBKDF2-SHA512 + ACL). Server cũng chỉ là một client có tài khoản `may-chu`                                                                                                                                                                                                                      | Server không cần biết mật khẩu thiết bị. Ít một dịch vụ tự viết, ít một chỗ để sai                                                                                                                                                            |
| 3   | (2a) publish `(id, sensors data, KEY)` lên **collect topics**                           | `nhatky`, `canhbao`, `trangthai`. Danh tính là **tài khoản broker**; **ACL `%u`** chỉ cho mỗi cửa ghi nhánh của chính nó; **TLS** thay cho KEY trong payload                                                                                                                                                                      | KEY nằm trong payload thì ai đọc được một tin là chép được KEY. ACL do broker ép buộc, thiết bị không tự khai được. Bằng chứng TC07–TC21                                                                                                      |
| 4   | (3a, 3b) server publish lệnh lên **control topic**                                      | `lenh` có **HMAC-SHA256 + nonce** do thiết bị phát; `phanhoi` có chữ ký của thiết bị; chỉ server ký                                                                                                                                                                                                                               | Chặn lệnh giả, lệnh bị sửa, lệnh phát lại, kể cả khi broker bị lộ hay lộ một tài khoản (kịch bản B, xem `../bao-mat/README.md`)                                                                                                               |
| 5   | (4a, 4b) thiết bị publish **keep_alive topic**                                          | `ketnoi` = **di chúc LWT** (giữ lại) + MQTT keepalive; `trangthai` mỗi **60 s**                                                                                                                                                                                                                                                   | Thiết bị đã chết thì không tự gửi "tôi chết" được: di chúc do broker phát thay. Nhịp 60 s bắt được kiểu hỏng "mạng còn, `loop()` treo". Cùng nhịp đó đổi nonce, giới hạn tuổi mọi lệnh đã ký                                                  |
| 6   | Broker MQTT công cộng trên Internet                                                     | **Mosquitto riêng** trong Docker, chạy trên laptop                                                                                                                                                                                                                                                                                | Demo không cần Internet; tự cấu hình được TLS và ACL; broker công cộng thì ai biết tên topic cũng đọc và ghi được                                                                                                                             |
| 7   | **Database MySQL**                                                                      | **SQLite** (`node:sqlite` có sẵn trong Node ≥ 22.13; 22.5–22.12 cần cờ `--experimental-sqlite`)                                                                                                                                                                                                                                   | Hệ thống chạy trên **một máy, không cần mạng**. SQLite là một file, không phải cài và đặt mật khẩu cho một dịch vụ CSDL (bớt một cổng mạng, OWASP I3), dễ sao lưu, đủ cho vài cửa. Lên nhiều nhà thì chuyển MySQL/PostgreSQL                  |
| 8   | **Clients (Dashboard)** nối vào server                                                  | Web React nhận dữ liệu qua **SSE**, gửi lệnh qua `/api/lenh`, có **đăng nhập**                                                                                                                                                                                                                                                    | Trình duyệt không cầm mật khẩu broker hay khóa HMAC; không phải mở WebSocket trên broker                                                                                                                                                      |
| 9   | Firmware: collect task, control task (TASK 1–5)                                         | `loop()` = TASK 2 + 3; tác vụ mạng = TASK 1 + 4 + 5; hai hàng đợi FreeRTOS; ngắt cho nút Exit                                                                                                                                                                                                                                     | Nút Exit và đầu đọc không bao giờ phải chờ mạng                                                                                                                                                                                               |
| 10  | "Using light sleep or power save mode"                                                  | **Modem sleep** (`WiFi.setSleep(true)`) + hạ CPU xuống 80 MHz (`setCpuFrequencyMhz(80)`) + tắt đèn nền TFT sau 30 s không dùng (chân LED của màn nối D21). Cả ba đã có trong mã firmware bản nộp (giai đoạn C). Số đo ở 80 MHz (bắt tay TLS, dòng) đo trên ESP32 thật: Velxio không mô phỏng tần số CPU (bản Velxio chạy 240 MHz) | Khóa cửa phải phản hồi ngay khi quẹt thẻ và phải giữ kết nối để nhận lệnh; thiết bị dùng điện lưới 12 V. Light sleep thủ công làm treo `loop()`; automatic light sleep của ESP-IDF **chưa thử**, chưa có số đo dòng                                                                                     |
| 11  | "Design hardware (pcb, box)"                                                            | Sơ đồ khối, sơ đồ nối dây, cây nguồn, BOM có giá, ngân sách dòng, phương án hộp. Mạch đục lỗ cho bản demo; **PCB để ở hướng phát triển**                                                                                                                                                                                          | Thời gian của đồ án; mạch đục lỗ đủ để lắp và đo                                                                                                                                                                                              |
| 12  | Part 3: data representation, data management, control GUI, data analysis                | Tab Điều khiển, Thống kê & Phân tích (biểu đồ), `/api/lich-su` (SQL thật, CSV), quản lý thẻ và vân tay, cảnh báo bảo mật                                                                                                                                                                                                          | Đủ bốn ý của khuôn, thêm đăng nhập (OWASP I1) và quản lý người dùng                                                                                                                                                                           |

## 6. Cây topic

Gốc: `khoacua/<nha>/<cua>/`, mặc định `<nha> = nhom3-a7f2`. Chi tiết định dạng: `../mqtt/README.md`.

| Topic       | Hướng              | Giữ lại           | QoS            | Có ký?                  | Thuộc dịch vụ                       |
| ----------- | ------------------ | ----------------- | -------------- | ----------------------- | ----------------------------------- |
| `ketnoi`    | thiết bị → mọi bên | có                | 0 (di chúc: 1) | không                   | keep_alive                          |
| `trangthai` | thiết bị → mọi bên | có                | 0              | không (rủi ro còn lại)  | thu thập, keep_alive, phát nonce    |
| `nhatky`    | thiết bị → mọi bên | không             | 0              | không (rủi ro còn lại)  | thu thập                            |
| `canhbao`   | thiết bị → mọi bên | không             | 0              | không                   | thu thập (bản sao sự kiện báo động) |
| `lenh`      | server → thiết bị  | **không bao giờ** | 1              | **HMAC-SHA256 + nonce** | điều khiển                          |
| `phanhoi`   | thiết bị → server  | không             | 0              | **HMAC-SHA256**         | điều khiển                          |

PubSubClient trên ESP32 chỉ gửi được QoS 0, nên bù bằng hàng đợi trong thiết bị và số thứ tự `stt` (thấy `stt`
nhảy cóc là biết mất tin).

## 7. Công nghệ đã chọn

| Lớp                 | Chọn                                                   | Thay vì                                      | Vì sao                                                                                                                           |
| ------------------- | ------------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Vi điều khiển       | ESP32 DevKit V1 (FreeRTOS)                             | Arduino Uno (ch.3 tr.4), Raspberry Pi        | Có WiFi, 2 nhân, có FreeRTOS để tách luồng, có bộ tăng tốc SHA/AES cho TLS; giá 125.000 ₫                                        |
| Mô phỏng            | Velxio tự host (Docker trong WSL), Wokwi cho bài đầu   | chỉ Wokwi                                    | Chạy offline, tự viết được chip RC522 / AS608, ESP32 ảo nối TLS được (`thu-tls-velxio.txt`)                                      |
| Giao thức           | MQTT 3.1.1 (PubSubClient)                              | HTTP POST (ch.3 tr.61)                       | Lệnh tới ngay, không phải hỏi vòng; có LWT, retained; thiết bị không phải mở cổng                                                |
| Broker              | Mosquitto 2.0.22                                       | EMQX, HiveMQ CE                              | Image 24 MB, một file cấu hình, đủ TLS + mật khẩu + ACL                                                                          |
| Mã hóa đường truyền | TLS 1.2/1.3, ECDSA P-256, CA riêng                     | không mã hóa, chứng chỉ tự ký trần           | Chống nghe lén và broker giả; P-256 nhỏ, hợp ESP32                                                                               |
| Toàn vẹn lệnh       | HMAC-SHA256 + nonce thiết bị phát                      | dấu thời gian `t`                            | Không cần NTP, không cần bộ đếm NVS (Velxio xóa flash mỗi lần chạy)                                                              |
| CSDL                | SQLite (`node:sqlite`)                                 | MySQL                                        | Một máy, offline, một file                                                                                                       |
| Server              | Node.js, plugin Vite                                   | Flask (ch.3 tr.40), PHP (ch.3 tr.61)         | Cùng ngôn ngữ với web, dùng chung schema Zod cho hợp đồng tin                                                                    |
| Web                 | React + TypeScript + Tailwind + Zod, SSE               | trang HTML tĩnh, WebSocket tới broker        | Kiểm mọi tin theo schema; SSE đủ cho dòng một chiều server → trình duyệt                                                         |
| Nền tảng máy chủ    | tự xây phần mềm trên máy chủ (ch.3 tr.62, giải pháp 1) | IoT cloud services (ch.3 tr.62, giải pháp 2) | Chạy offline trên một laptop; tự kiểm soát TLS, ACL, khóa HMAC, dữ liệu nhật ký; không có giao diện cloud phải bảo vệ (OWASP I6) |

## 8. Trạng thái (12/10/2026)

| Thành phần                                           | Trạng thái                                                                                       | Ở đâu                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Broker TLS + tài khoản + ACL                         | **Xong** (giai đoạn A; vòng sửa 1 tắt 1883): 36/36 + 9/9 ca đạt                                  | `broker/`, `bao-mat/bang-chung/broker-kiem-tra.txt`                      |
| Giao thức v2, bộ ký TS, vector thử                   | **Xong** (giai đoạn A): `npm test` 51/51 tại commit 0b46678                                      | `mqtt/README.md`, `dashboard/may-chu/ky-lenh.ts`, `mqtt/vector-thu.json` |
| ESP32 trên Velxio nối TLS                            | **Xong** (giai đoạn A): 22/22 lần nối                                                            | `wokwi/thu-tls/`, `bao-mat/bang-chung/thu-tls-velxio.txt`                |
| Máy ghi SQLite                                       | Có (mức 2), mở rộng ở giai đoạn B                                                                | `dashboard/may-chu/`                                                     |
| Server: đăng nhập, SSE, `/api/lenh`, thiết bị giả TS | **Xong** (giai đoạn B): `npm test` 161/161 ngày 12/10/2026                                       | `dashboard/`, `bao-mat/bang-chung/server-kiem-tra.txt`                   |
| Firmware bản nộp (v2, khóa tạm tăng dần, 2 lớp)      | **Xong trên Velxio** (giai đoạn C): `tukiem` 52/52, đầu-cuối 18/18, watchdog; chưa nạp mạch thật | `firmware-ban-nop/`                                                      |
| Giao diện tab, thống kê, phân tích                   | **Xong** (giai đoạn D): một cửa sổ, 8 tab                                                        | `dashboard/src/`                                                         |
| Launcher một cửa sổ                                  | **Xong** (giai đoạn E): bấm `Khoa-Cua.exe`                                                       | `launcher/`                                                              |
| Bằng chứng: bảng test, thử tấn công, đo trễ          | Giai đoạn F                                                                                      | `bao-mat/bang-chung/`                                                    |

## 9. Nguồn

- Slide IT4735: ch.3 tr.62 (dịch vụ IoT trên máy chủ), tr.63–68 (thiết kế hệ thống thủy canh, kiến trúc
  firmware); ch.5 tr.4 (cách thức thực hiện), tr.7 (khuôn 3 phần), tr.9 (P2 Smart Home).
- Trong repo: `HANDOFF.md`, `mqtt/README.md` (hợp đồng tin, giao thức v2, luật phía server),
  `broker/README.md`, `dashboard/README.md`, `wokwi/thu-tls/README.md`.
