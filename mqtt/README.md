# Thiết kế MQTT — khóa cửa (mức 2 IoT)

Đây là **hợp đồng** giữa các bên dưới đây. Đổi gì ở đây thì sửa mọi bên.

| Bên                | v1 (bài học, không bảo mật)                 | v2 (bản nộp, có bảo mật)                                                                                 |
| ------------------ | ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Firmware ESP32     | `../wokwi/bai-5-mqtt`, `../wokwi/bai-6-tft` | `../firmware-ban-nop/sketch.ino` (`fw` = `nop-2.2`)                                                      |
| Server + dashboard | —                                           | `../dashboard/may-chu/` (ký lệnh, máy ghi), giao diện `../dashboard/src/`; bản Zod `src/lib/hop-dong.ts` |
| Thiết bị giả       | `thiet-bi-gia.py`                           | `../dashboard/may-chu/thiet-bi-gia/` (TS, `luat-cua.ts`; `fw` = `gia-ts-2.0`)                            |

Có hai phiên bản:

- **v1 = Bài 5, Bài 6, `thiet-bi-gia.py` — KHÔNG bảo mật.** Lệnh là JSON trần, ai publish được vào
  `lenh` là mở được cửa. Giữ nguyên làm bài học.
- **v2 = bản nộp — có bảo mật** (mục [Giao thức v2](#giao-thức-v2-có-bảo-mật)): mọi lệnh ký
  HMAC-SHA256 + nonce dùng một lần, `phanhoi` có chữ ký, `trangthai` thêm trường + nhịp 60 s.

Các mục trước "Giao thức v2" mô tả v1 và vẫn đúng cho v2, trừ chỗ v2 nói khác.

## Broker

| Dùng cho                     | Địa chỉ                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| v1 — ESP32 (TCP)             | `broker.hivemq.com` cổng `1883`                                                           |
| v1 — Web/dashboard           | `wss://broker.hivemq.com:8884/mqtt` (WebSocket)                                           |
| v2 — server, thiết bị giả TS | `mqtts://127.0.0.1:8883` (broker riêng `../broker/`, TLS, có tài khoản; dùng `127.0.0.1`) |
| v2 — ESP32 trên Velxio       | `10.89.0.10:8883` TLS (mạng docker `khoacua`); mạch thật: IP LAN của máy chạy broker      |
| Xem tay (GUI)                | MQTTX (mã mở) hoặc `mosquitto_sub`                                                        |

Broker **công cộng**: không mật khẩu, **ai biết tên topic cũng đọc và gửi được**. Đủ cho mô phỏng
và học v1. Bản nộp: broker riêng Mosquitto có tài khoản + TLS + ACL (`../broker/`) cộng lệnh ký
(Giao thức v2) — xem mục cuối "Bảo mật bản nộp". Trình duyệt v2 không nối broker: mọi thứ đi qua server.

## Cây topic

```
khoacua/<nha>/<cua>/
├── ketnoi      ESP32 → mọi người   giữ lại (retained)   "online" | "offline"
├── trangthai   ESP32 → mọi người   giữ lại              JSON ảnh chụp trạng thái
├── nhatky      ESP32 → mọi người                         JSON mỗi sự kiện ra vào / quản trị
├── canhbao     ESP32 → mọi người                         JSON, bản sao các sự kiện đáng báo động
├── lenh        dashboard → ESP32                         JSON lệnh từ xa
└── phanhoi     ESP32 → dashboard                         JSON trả lời lệnh
```

Mặc định `<nha>` = `nhom3-a7f2`, `<cua>` = `cua-chinh` → ví dụ `khoacua/nhom3-a7f2/cua-chinh/nhatky`.
**Đổi `nhom3-a7f2` thành chuỗi riêng của nhóm** (broker công cộng, tránh trùng với người khác).

Vì sao chia như vậy:

- **Mỗi topic một loại tin, một chiều đi.** Dashboard chỉ cần subscribe `khoacua/nhom3-a7f2/+/#`
  là thấy mọi cửa. Bot báo điện thoại chỉ cần `khoacua/+/+/canhbao`.
- **`ketnoi` tách khỏi `trangthai`** vì `ketnoi` = "offline" là **di chúc** (LWT): broker tự đăng
  khi ESP32 mất kết nối đột ngột (mất điện, rớt WiFi). Di chúc phải là chuỗi cố định, nên tách riêng.
- **`trangthai` và `ketnoi` được giữ lại (retained)**: dashboard mở lúc nào cũng thấy ngay trạng thái
  cuối, không phải chờ ESP32 gửi lần sau.
- **`nhatky` KHÔNG giữ lại**: đó là dòng chảy sự kiện, giữ lại chỉ được 1 tin cuối — vô nghĩa.
  Muốn xem lịch sử thì phải có bên lưu: **máy ghi** trong `../dashboard/may-chu/` nghe topic này và
  cất vào SQLite (xem README dashboard).
- **`canhbao` là bản sao** của một số sự kiện trong `nhatky` (cùng `boot`/`stt`). `nhatky` luôn đủ
  và liên tục; `canhbao` chỉ để ai cần báo động thì nghe ít tin hơn.
- Tên topic **không dấu, chữ thường** — một số client/broker xử lý UTF-8 trong topic không đều.

## Định dạng tin

Mọi tin là JSON một dòng (trừ `ketnoi`), tên trường không dấu, kiểu `snake_case`.

### Trường chung của sự kiện (`nhatky`, `canhbao`)

| Trường    | Kiểu         | Ý nghĩa                                                                        |
| --------- | ------------ | ------------------------------------------------------------------------------ |
| `boot`    | số           | Lần khởi động thứ mấy (đếm trong NVS). Đổi `boot` = ESP32 vừa khởi động lại    |
| `stt`     | số           | Số thứ tự sự kiện trong lần khởi động này, bắt đầu từ 1, tăng liên tục         |
| `t`       | số \| `null` | Giờ xảy ra, giây Unix **UTC** (NTP). `null` khi chưa lấy được giờ              |
| `su_kien` | chuỗi        | Loại sự kiện — bảng dưới                                                       |
| `cach`    | chuỗi?       | `the` · `van_tay` · `nut` · `tu_xa` · `serial` · `he_thong`                    |
| `ma`      | chuỗi?       | UID thẻ `DE:AD:BE:EF` · ID vân tay `"3"` · `id` của lệnh từ xa                 |
| `lydo`    | chuỗi?       | Câu mô tả cho người đọc (không dấu)                                            |
| `sai`     | số           | Số lần sai liên tiếp **sau** sự kiện này                                       |
| `gui_lai` | `true`?      | Chỉ có ở **bản gửi lại** (firmware `nop-2.3`, mục dưới). Không có = tin thường |

`(boot, stt)` là khóa duy nhất của một sự kiện **trong một đời bộ đếm** (Velxio xóa flash mỗi lần Run nên `boot` lặp
lại; so trùng phải kèm nội dung). Dashboard thấy `stt` nhảy cóc (12 → 14) là biết **mất tin** — hiện cảnh báo
"Thiếu tin nhật ký".

### Gửi lại sau khi nối lại (firmware `nop-2.3`, sửa HT18)

ESP32 gửi QoS 0 (PubSubClient không có QoS 1 khi gửi), và chỉ biết kết nối đã chết nhờ keepalive — tới ≈ 2 × 30 s.
Trong khoảng mù đó `publish()` vẫn báo được, nên tin rời hàng đợi mà không tới đâu. Luật:

- **Thiết bị** giữ bản sao 16 tin `nhatky` / `canhbao` vừa publish. Lúc biết mất kết nối, đánh dấu mọi tin publish
  trong **75 s** cuối (2 × keepalive + 15 s chờ gói). Nối lại xong (sau CONNACK, sau `online` và SUBSCRIBE) thì gửi lại
  các tin đã đánh dấu, cũ → mới, **trước** mọi tin trong hàng đợi, nội dung y nguyên (cả `t`, `stt`) cộng thêm
  `"gui_lai": true`. Một tin có thể được gửi lại nhiều lần (kết nối mới cũng chết lặng).
- **Server** (`cong-mqtt.ts`) bỏ bản gửi lại trùng một sự kiện đã nhận: cùng cửa + kênh + `boot` + `stt` + nội dung
  trừ `gui_lai`, tin gốc tới chưa quá **24 giờ** (`t` có giờ NTP nên hai đời bộ đếm không thể trùng) hoặc **15 phút**
  nếu `t` = `null`. Không thấy trong bộ nhớ (server vừa khởi động lại) thì hỏi SQLite. Bản bị bỏ không tới máy ghi,
  SSE hay thông báo. Tin **thường** (không cờ) không bao giờ bị bỏ ở đây.
- **Giao diện** gắn nhãn "gửi lại"; bản gửi lại tới sau một tin mới hơn thì lấp đúng ô trong dòng "Thiếu tin".
- Vẫn mất (server báo thiếu `stt`): quá 16 tin trong khoảng mù, ESP32 khởi động lại trước khi kịp gửi lại (vòng
  đệm nằm trong RAM), hàng gửi bù 30 tin đầy khi mất mạng lâu. Thiết bị giả TS không cần cơ chế này: nó đóng socket
  nên biết mất mạng ngay. Kiểm: HT18 (3/3 không mất), HT28 (20 tin trong khoảng mù → mất đúng 4 tin cũ nhất).

`t` lấy **lúc xảy ra**, không phải lúc gửi: mất mạng 5 phút thì các sự kiện được xếp hàng rồi gửi
bù, giờ vẫn đúng. Dashboard dùng `t` để sắp xếp, chỉ dùng giờ nhận khi `t` là `null`.

### Các `su_kien`

| `su_kien`      | `cach`                        | Khi nào                                                                                                                                                                                                                                                                                                             | Vào `canhbao`? |
| -------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------: |
| `khoi_dong`    | `he_thong`                    | Vừa bật/khởi động lại, `lydo` = nguyên nhân (v2: `Bat dien`, `Khoi dong lai bang phan mem`, `Watchdog (treo)`…). Firmware bản nộp còn dùng cho "Mat cam bien van tay" / "Co lai cam bien van tay" (chưa có loại sự kiện riêng)                                                                                      |       ✔        |
| `mo`           | `the` `van_tay` `nut` `tu_xa` | Cửa được mở (`tu_xa`: `ma` = `id` của lệnh)                                                                                                                                                                                                                                                                         |                |
| `tu_choi`      | `the` `van_tay`               | Thẻ lạ / vân tay lạ / đang khóa tạm / 2 lớp thiếu một lớp                                                                                                                                                                                                                                                           |                |
| `tu_choi`      | `tu_xa` (v2)                  | **Đăng ký vân tay từ xa thất bại** (quá 30 s, ảnh hỏng, 2 lần quét không khớp, lỗi lưu, mất cảm biến): `ma` = ID, `lydo` = `Dang ky van tay ID <id> that bai: <vì sao>`. Lệnh `dk_van_tay` đã trả `cho_dat_ngon` từ trước, người bấm chờ kết quả ở đây. Không cộng `sai`. Đăng ký qua Serial hỏng thì chỉ in Serial |       ✔        |
| `khoa_tam`     | `the` `van_tay` `he_thong`    | Sai đủ 5 lần → khóa tạm (v1 30 s; v2 tăng dần 30 s → 60 s → 5 phút). `he_thong` (v2): khởi động lại giữa lúc khóa, khóa lại đủ thời gian của bậc                                                                                                                                                                    |       ✔        |
| `het_khoa_tam` | `he_thong` `tu_xa`            | Hết giờ khóa, hoặc bị hủy từ xa                                                                                                                                                                                                                                                                                     |                |
| `quan_tri`     | `the`                         | Quẹt thẻ master                                                                                                                                                                                                                                                                                                     |       ✔        |
| `them_the`     | `the` `tu_xa`                 | Thêm thẻ bằng thẻ master / lệnh ký `them_the` (`ma` = UID)                                                                                                                                                                                                                                                          |       ✔        |
| `xoa_the`      | `the` `tu_xa` `serial`        | Xóa một thẻ (`ma` = UID) / xóa hết (`serial`)                                                                                                                                                                                                                                                                       |       ✔        |
| `dk_van_tay`   | `serial` `tu_xa`              | Đăng ký vân tay xong (`ma` = ID)                                                                                                                                                                                                                                                                                    |       ✔        |
| `xoa_van_tay`  | `serial` `tu_xa`              | Xóa vân tay (`ma` = ID)                                                                                                                                                                                                                                                                                             |       ✔        |

Cửa **tự khóa lại** sau 4 s không ghi vào nhật ký (quá nhiều tin vô ích) — xem `trangthai.cua`.

Ví dụ:

```json
{"boot":3,"stt":7,"t":1790846400,"su_kien":"mo","cach":"the","ma":"DE:AD:BE:EF","lydo":"The hop le","sai":0}
{"boot":3,"stt":12,"t":1790846460,"su_kien":"khoa_tam","cach":"van_tay","ma":"0","lydo":"Sai 5 lan lien tiep, khoa 30 giay","sai":5}
```

### `trangthai` (giữ lại)

Gửi khi vừa nối MQTT, khi một trường thay đổi, và khi có lệnh `trang_thai`.

```json
{
  "t": 1790846460,
  "boot": 3,
  "cua": "khoa",
  "che_do": "khoa_tam",
  "sai": 5,
  "so_the": 1,
  "van_tay": true,
  "so_van_tay": 2,
  "ip": "10.0.2.15",
  "rssi": -45,
  "fw": "bai5-1.0"
}
```

| Trường       | Giá trị                                   |
| ------------ | ----------------------------------------- |
| `cua`        | `mo` · `khoa`                             |
| `che_do`     | `thuong` · `quan_tri` · `khoa_tam`        |
| `van_tay`    | cảm biến vân tay có trả lời lúc khởi động |
| `so_van_tay` | số mẫu trong cảm biến (0 nếu không có)    |
| `fw`         | phiên bản firmware                        |

### `lenh` → `phanhoi` (v1 — không ký)

```json
→ lenh     {"id":"a1b2c3","lenh":"mo"}
← phanhoi  {"id":"a1b2c3","ok":true,"lydo":"Da mo cua","t":1790846500}
```

| `lenh`         | Làm gì                                                |
| -------------- | ----------------------------------------------------- |
| `mo`           | Mở cửa 4 s (kể cả đang khóa tạm), ghi nhật ký `tu_xa` |
| `trang_thai`   | Gửi lại `trangthai`                                   |
| `huy_khoa_tam` | Thoát khóa tạm, xóa đếm sai                           |

- `id` do bên gửi tự sinh (chuỗi ≤ 23 ký tự), dùng để ghép `phanhoi` với `lenh`. Dashboard chờ
  `phanhoi` cùng `id` tối đa ~10 s, quá thì báo "cửa không trả lời". (Mạch thật trả lời
  dưới 1 s; trên Velxio đo được 1–9 s vì QEMU chậm.)
- ESP32 bỏ qua lệnh trùng `id` với lệnh ngay trước (broker gửi lại khi QoS 1).
- **Lệnh có hạn 8 s** tính từ lúc tới ESP32: `loop()` đang bận (vd `dk` vân tay chặn tới 30 s) mà quá
  hạn mới tới lượt thì bỏ, trả `{"ok":false,"lydo":"Lenh qua han, khong lam"}`. Hạn 8 s < 10 s dashboard
  chờ → không bao giờ có cảnh dashboard báo "không trả lời" rồi cửa lại tự mở sau đó.
- **Không bao giờ gửi `lenh` với cờ retained** — nếu không, cửa tự mở mỗi lần ESP32 nối lại.
  Phòng hờ, ESP32 v1 xóa tin giữ lại ở `lenh` ngay khi nối (đăng chuỗi rỗng + retained). v2 bỏ
  bước này — xem "Tương thích với v1".

## QoS

| Hướng             | QoS | Vì sao                                                                                          |
| ----------------- | :-: | ----------------------------------------------------------------------------------------------- |
| ESP32 gửi đi      |  0  | PubSubClient chỉ gửi được QoS 0. Bù lại: hàng đợi + gửi lại sau khi nối lại (`gui_lai`) + `stt` |
| ESP32 nghe `lenh` |  1  | Lệnh mở cửa không được rơi; trùng thì lọc bằng `id`                                             |

## Firmware không bao giờ chờ mạng

WiFi + MQTT chạy trong **tác vụ FreeRTOS riêng**. Vòng `loop()` (thẻ, vân tay, nút Exit) chỉ bỏ
tin vào **hàng đợi** (không chờ) rồi đi tiếp. Lý do: `mqtt.connect()` chặn vài giây khi broker
không trả lời — nếu nằm trong `loop()`, người bên trong bấm Exit lúc đó sẽ không ra được.
Hàng đợi 30 tin cũng là bộ đệm khi mất mạng: đầy thì bỏ tin **cũ nhất**.

## Công cụ trong thư mục này (Python, `pip install paho-mqtt`)

| File                | Làm gì                                                                             |
| ------------------- | ---------------------------------------------------------------------------------- |
| `cau_hinh.py`       | broker, `NHA`, `CUA` dùng chung — đổi `NHA` ở đây và trong `sketch.ino` cùng lúc   |
| `nghe.py`           | in mọi tin cho dễ đọc, báo `?? THIEU TIN` khi `stt` nhảy cóc; `--lenh mo` gửi lệnh |
| `thiet-bi-gia.py`   | **đóng vai ESP32 Bài 5**: cùng topic, cùng định dạng, cùng luật cửa (v1, không ký) |
| `tao-vector-thu.py` | sinh / kiểm `vector-thu.json` — vector thử chữ ký giao thức v2 (Python `hmac`)     |

Thiết bị giả dùng để làm dashboard khi chưa có mạch (và khỏi bật Velxio):

```bash
python thiet-bi-gia.py                   # gõ: quet, quet la, quet master, ngon, ngon 99, exit, ? ...
python thiet-bi-gia.py --tu-dong         # tự sinh sự kiện 4–12 s một lần, thỉnh thoảng có kẻ thử vân tay 6 lần
python thiet-bi-gia.py --tu-dong --cua cua-sau   # cửa thứ hai, chạy song song
```

Nó còn tạo được những ca khó làm trên mô phỏng, để dashboard phải xử lý đúng:

| Lệnh gõ       | Dashboard phải thấy                                                                    |
| ------------- | -------------------------------------------------------------------------------------- |
| `mat_mang 20` | `ketnoi: offline` (di chúc) → 20 s sau `online`, các sự kiện bị trễ gửi bù với `t` gốc |
| `bo_tin`      | `stt` nhảy cóc → báo "nhật ký thiếu tin"                                               |
| `reset`       | offline → online, `boot` tăng, `stt` về 1, `khoi_dong` trong `canhbao`                 |
| `thoat`       | `ketnoi: offline` (như rút điện)                                                       |

Thẻ / vân tay / số lần khởi động lưu ở `.thiet-bi-gia.<cửa>.json` (vai trò NVS + kho AS608).
Khác firmware: `t` luôn có giờ (máy tính có sẵn giờ), `fw` = `gia-1.0`, `dk <id>` xong ngay
không cần đặt ngón 2 lần.

## Xem tin bằng tay

```bash
mosquitto_sub -h broker.hivemq.com -t 'khoacua/nhom3-a7f2/#' -v
mosquitto_pub -h broker.hivemq.com -t 'khoacua/nhom3-a7f2/cua-chinh/lenh' -q 1 -m '{"id":"thu1","lenh":"mo"}'
```

Hoặc MQTTX (https://mqttx.app, mã mở): New Connection → host `broker.hivemq.com`, port 1883 →
subscribe `khoacua/nhom3-a7f2/#`.

Lệnh `mosquitto_pub` ở trên là lệnh **v1**. Gửi y như vậy tới thiết bị v2 thì bị từ chối
(`sai_dinh_dang` — thiếu `nonce`, `ky`). Đó chính là phép thử "kẻ tự chế lệnh" của phần bảo mật.

## Giao thức v2 (có bảo mật)

v2 giữ nguyên cây topic và QoS của v1, và bảo vệ hai chiều bằng HMAC-SHA256 + nonce: `lenh` phải ký,
`phanhoi` có chữ ký, và từ bản `nop-2.4` / `gia-ts-2.4` mọi tin đi lên (`trangthai`, `nhatky`, `canhbao`) đều ký
HMAC-SHA256 bằng `K_cua` (đóng rủi ro #1 / OWASP I4; `gui_lai` không nằm trong chữ ký để bản gửi lại giữ nguyên chữ ký gốc).
Các bản "chạy được" của mục này:

| Gì                                      | Ở đâu                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema Zod                              | `../dashboard/src/lib/hop-dong.ts`: `LenhV2Schema`, `TrangThaiV2Schema`, `PhanHoiV2Schema`, `SuKienSchema`, `MA_LYDO`                                                                                                                                                  |
| Ký / kiểm (Node `crypto`, phía server)  | `../dashboard/may-chu/ky-lenh.ts`: `docKGoc`, `khoaCua`, `chuoiLenh`, `kyLenh`, `taoLenh`, `docTinLenh`, `kiemLenh`, `kiemLenhTho`, `toiNhipDoiNonce`, `kyPhanHoi`, `kiemPhanHoi`, `chuoiSuKien`, `kySuKien`, `kiemSuKien`, `chuoiTrangThai`, `kyTrangThai`, `kiemTrangThai`, `nhoNonceDaKy`, `giuQuyenKy`, `ketLuanPhanHoi`, `NHAN_KET_LUAN` |
| Vector thử dùng chung TS / Python / C++ | `vector-thu.json` (sinh bằng `tao-vector-thu.py`; nhúng vào firmware bằng `../firmware-ban-nop/tao-vector-nhung.py` — 56 ca)                                                                                                                                          |
| Test                                    | `../dashboard/tests/ky-lenh.test.ts`, `../dashboard/tests/may-chu.test.ts`                                                                                                                                                                                             |

### Mô hình kẻ tấn công

| Kịch bản | Kẻ tấn công                                                                                        | Không chặn thì làm được                                                                          | Lớp chặn                                                                                                                                                                                                                                  |
| :------: | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  **A**   | Người ngoài **không có mật khẩu** broker, biết tên topic, ở cùng mạng hoặc Internet                | Đọc nhật ký; gửi `lenh` mở cửa                                                                   | **Broker** (`../broker/`): `allow_anonymous false` → CONNACK "không được phép"; ACL theo topic; TLS 8883 → nghe lén không đọc được gói                                                                                                    |
|  **B**   | **Broker bị lộ**, hoặc dùng broker công cộng, hoặc lộ một tài khoản, hoặc nghe được kênh không TLS | Đọc mọi tin; ghi lại tin `lenh` thật rồi phát lại; giữ lệnh lại rồi thả sau; sửa tin; tự chế tin | **HMAC-SHA256 + nonce** (mục này): không có khóa thì không chế hay sửa được tin; mỗi nonce dùng được một lần và sống tối đa 90 s (một nhịp 60 s + lúc `loop()` bị chặn), nên tin ghi lại phát lại vô ích, tin bị giữ chết sau tối đa 90 s |

Hai lớp độc lập: mất một lớp thì lớp kia vẫn giữ cửa. Từ bản `v2.4`, lớp B (HMAC-SHA256 bằng `K_cua`) phủ cả
hai chiều: `lenh`, `phanhoi`, `trangthai`, `nhatky`, `canhbao`. Chỉ duy nhất `ketnoi` (di chúc LWT tĩnh `"offline"`
do broker tự phát khi đứt TCP) dựa vào lớp A (TLS + ACL); server vẫn kiểm chứng được nguồn thật nhờ nhịp `trangthai` có ký.

### Dữ liệu đi lên có ký (`nhatky`, `canhbao`, `trangthai` — v2.4)

- **Sự kiện (`nhatky`, `canhbao`):** trường `"ky"` = `hex(HMAC-SHA256(K_cua, chuoi))`, với chuỗi chuẩn:
  `v1|sk|<nha>|<cua>|<boot>|<stt>|<t_hoac_rong>|<su_kien>|<cach_hoac_rong>|<ma_hoac_rong>|<sai>|<lydo_hoac_rong>`
  (`lydo` đặt cuối cùng; không gồm `gui_lai` để bản gửi lại từ vòng đệm HT18 giữ nguyên chữ ký gốc).
- **Trạng thái (`trangthai`):** trường `"ky"` = `hex(HMAC-SHA256(K_cua, chuoi))`, với chuỗi chuẩn:
  `v1|tt|<nha>|<cua>|<boot>|<t_hoac_rong>|<cua_tt>|<che_do>|<sai>|<so_the>|<van_tay 1/0>|<so_van_tay>|<nonce>|<muc_khoa>|<hai_lop 1/0>|<con_lai>`
  (ràng cả `nonce` và trạng thái cửa vào chữ ký → kẻ B không giả được trạng thái và không bơm được nonce giả).
- **Phía server (`cong-mqtt.ts` + `may-chu.ts`):** ở chế độ broker riêng có `K_goc`, mọi `trangthai`/`nhatky`/`canhbao`
  thiếu hoặc sai `ky` bị bỏ **trước** khi vào ảnh trạng thái, SQLite và SSE, đồng thời ghi vết `tin_di_len_thieu_ky` /
  `tin_di_len_ky_sai` vào bảng `bao_mat`.

Không chặn được (ghi vào báo cáo, mục "rủi ro còn lại"):

- **Đọc trộm ở kịch bản B.** HMAC chỉ bảo đảm toàn vẹn và nguồn gốc, không mã hóa. UID thẻ trong
  nhật ký lộ nếu kênh không có TLS. Chặn bằng TLS (lớp A).
- **Vứt tin, hoặc giữ tin lại tối đa 90 s.** Không cần giữ cả broker: ai đọc và ghi được `lenh` đều làm
  được — kẻ lộ được tài khoản `may-chu`, hay tài khoản thử `ke-tan-cong` trong lúc bật demo. Chỉ
  cần thiết bị lỡ một lệnh (rớt WiFi trước khi di chúc kịp phát, broker vứt tin QoS 1 vì phiên sạch),
  kẻ đó chép lệnh lại rồi phát lại sau; kẻ giữ broker thì giữ được cả lệnh đang đi. Hạn 8 s tính từ lúc
  lệnh **tới** thiết bị nên không giúp gì. v2 chặn bằng ba luật (đều bắt buộc):
  1. thiết bị nối MQTT bằng **phiên sạch** (`cleanSession=true`), **đổi nonce mỗi lần nối** (ngay khi có
     CONNACK, trước khi xét bất kỳ tin nào tới) và **khi nonce đủ 60 s tuổi** (đồng hồ đếm từ lần đổi
     nonce cuối, **không** từ lần gửi `trangthai` cuối), nên lệnh lỡ lúc mất mạng (kể cả tin `retained`
     cài vào `lenh`) chết ngay khi thiết bị nối lại, và lệnh bị giữ sống tối đa một nhịp cộng lúc `loop()`
     bị chặn (90 s, mục "Nonce") rồi ra `nonce_cu`;
  2. server **ký mỗi nonce tối đa một lệnh** và nhớ **cả tập** nonce đã ký, không quên theo thời gian,
     không ký gì trong 100 s đầu sau khi khởi động lại, và **chỉ một tiến trình ký** (một sổ nonce cho mỗi
     cửa), nên không bao giờ có hai lệnh cùng sống để kẻ giữ tin chọn — kể cả khi firmware lỡ không đổi
     nonce theo nhịp (luật 2, 8, 9, 10 phía server);
  3. phanhoi từ chối do tin rác mang trùng id **không đóng được** lệnh đang chờ, và phanhoi tới sau khi
     server đã hết giờ chờ thành cảnh báo "lệnh bị trễ" (mục "Luật phía server").

  Còn lại, không chặn được bằng mật mã: trong cửa sổ 90 s đó kẻ giữ tin vẫn làm một lệnh thật tới muộn
  (server báo "cửa không trả lời" ở giây 10, cửa mở ở giây 50 — server phát hiện và báo được), và vẫn
  vứt được mọi tin (từ chối dịch vụ). Tài khoản `ke-tan-cong` chỉ để demo kịch bản B: cấu hình bản nộp không
  có nó; bật bằng `DEMO_TAN_CONG=1 bash chay-broker.sh` và gỡ ngay sau buổi demo bằng `DEMO_TAN_CONG=0`
  (`../bao-mat/README.md` mục 2; cờ này tự làm đủ các bước gỡ, kể cả xóa bản băm trong `bi-mat/passwd`).

- **Server không biết chắc lệnh đã làm hay chưa khi phanhoi bị vứt.** Kẻ giữ broker chuyển lệnh `mo` X
  tới (cửa mở), vứt phanhoi `da_mo`, gửi một tin rác id khác để xóa `idCuoi`, rồi phát lại X. Thiết bị
  trả `nonce_cu` có chữ ký thật, giống hệt phanhoi của một lệnh chưa từng được làm (nonce đổi vì nhịp
  60 s hay vì nối lại). Vì vậy `nonce_cu` **không bao giờ làm server tự ký lại** lệnh: nếu tự thử lại thì
  cửa mở lần hai mà server chỉ ghi một lần "xong" (với `dk_van_tay` là mở thêm một phiên đăng ký ở cùng
  ID). Server đóng lệnh và báo "chưa chắc cửa đã làm hay chưa" (`NHAN_KET_LUAN.chet`); người dùng xem
  cửa rồi tự quyết có bấm lại không. Bấm lại khi cửa đã mở thì lệnh chạy hai lần. Đó là quyết định của
  người dùng, và ở kịch bản B nhật ký để đối chiếu cũng giả được (ý `nhatky` bên dưới).

- **`trangthai` không ký.** Kẻ giữ broker có thể đăng `trangthai` giả: báo cửa đóng khi đang mở, hoặc đưa
  một nonce do nó chọn để server ký lệnh kế tiếp với nonce đó ("server thành oracle ký theo nonce kẻ
  tấn công chọn"). Nonce sai chỉ làm lệnh hỏng: thiết bị trả `nonce_cu` có chữ ký kèm `nonce_moi` thật,
  server sửa lại được. Oracle vô hại khi và chỉ khi có đủ hai điều:
  1. nonce thật của thiết bị **không đoán được và không lặp lại**: v2 không còn bộ đếm NVS, nên điều này
     dựa hoàn toàn vào bộ sinh số ngẫu nhiên (mục "Nonce", ý "Nguồn ngẫu nhiên");
  2. server **không bao giờ ký hai lệnh trên cùng một nonce, kể cả khi nonce đó được đưa lại**. Kẻ tấn
     công không cần đoán: nó chỉ cần đăng lại một nonce thật nó đã thấy. Chuỗi N1 → N_gia → N1 (luật 2
     phía server) vượt được một server chỉ nhớ "nonce ký gần nhất", nên server phải nhớ cả tập
     (`nhoNonceDaKy`), không quên theo thời gian, và giữ được điều này qua lần khởi động lại (luật 8).

  Phần hiển thị trạng thái thì v2 **không** bảo đảm ở kịch bản B. Cách chặt hơn, chưa làm: thêm
  `ky_nonce = HMAC(K_cua, "v1|tt|<nha>|<cua>|<nonce>")` vào `trangthai`, server chỉ ký lệnh với nonce kiểm
  được chữ ký này (vẫn phải nhớ cả tập, vì `trangthai` thật cũ đem phát lại vẫn đúng chữ ký).

- **`nhatky` / `canhbao` / `ketnoi` không ký.** Ở kịch bản B (broker bị lộ), hay khi lộ mật khẩu MQTT
  của một cửa (ACL cho tài khoản cửa ghi `nhatky` của chính nó), kẻ tấn công chèn được sự kiện giả
  ("mở bằng thẻ X", `khoa_tam`…), đặt đúng `boot` / `stt` để lấp chỗ trống, hay đăng `offline` /
  `online` giả. Máy ghi lưu các tin này vào SQLite như tin thật. `stt` chỉ phát hiện **mất** tin, không
  phát hiện tin **giả**. Nhật ký kiểm toán vì thế chỉ có lớp A (broker: mật khẩu + ACL + TLS) bảo vệ.
  Cách chặt hơn, chưa làm: ký từng sự kiện bằng
  `ky = HMAC(K_cua, "v1|nk|<nha>|<cua>|<boot>|<stt>|<t>|<su_kien>|<cach>|<ma>|<lydo>|<sai>")` (trường
  thiếu để rỗng; chuỗi tự do như `lydo` phải qua một mẫu không chứa `|`), máy ghi kiểm chữ ký trước khi
  cất.
- **Lấy được flash của một thiết bị** → có K_cua của cửa đó → ký được lệnh cho riêng cửa đó ở đúng nhà
  đó. Không ký được cho cửa khác, kể cả cửa **cùng tên ở nhà khác** dùng chung K_goc (K_cua ràng theo cả
  `nha` lẫn `cua`), và không suy ngược ra K_goc. Chặn bằng flash encryption + secure boot của ESP32
  (ngoài phạm vi đồ án).
- **Lộ K_goc** (máy server) là mất hết. K_goc chỉ nằm ở `khoa-cua/bi-mat/` (gitignore), không vào trình
  duyệt, không in ra log.

### Khóa

- **K_goc**: 32 byte ngẫu nhiên, lưu dạng 64 ký tự hex ở `khoa-cua/bi-mat/khoa-hmac.txt` (gitignore; do
  `../broker/tao-tai-khoan.sh` sinh, không bao giờ ghi đè). File có xuống dòng ở cuối (65 byte), nên
  server đọc bằng `docKGoc()`: bỏ khoảng trắng / xuống dòng / BOM ở hai đầu, kiểm đủ 64 hex, báo lỗi
  không kèm nội dung. Đừng đưa thẳng `readFileSync` vào `khoaTuHex()` (hàm này chặt, sẽ ném lỗi).
  Trình duyệt không bao giờ thấy K_goc, vì server là bên ký lệnh.
- **K_cua = HMAC-SHA256(K_goc, `"cua|" + <nha> + "|" + <cua>`)**, 32 byte. Ràng theo **cả nhà**: máy ghi
  phục vụ nhiều mã nhà bằng một K_goc, và nhà nào cũng có `cua-chinh`; chỉ ràng theo `cua` thì flash của
  `cua-chinh` nhà này ký được lệnh cho `cua-chinh` nhà kia. `<nha>`, `<cua>` theo mẫu `[A-Za-z0-9-]{1,40}`
  nên không chứa `|`. Server tự tính khi cần. **Thiết bị chỉ được nạp K_cua của chính nó** (trong cấu
  hình firmware, gitignore), không bao giờ nạp K_goc.
- Chữ ký luôn là hex chữ thường, 64 ký tự. **So chữ ký bằng hàm thời gian hằng định**:
  `crypto.timingSafeEqual` (Node), `hmac.compare_digest` (Python), gộp XOR từng byte bằng OR (ESP32).
  Không dùng `===` hay `strcmp`: hai hàm này dừng ở byte khác đầu tiên, đo thời gian là đoán dần được
  chữ ký.

### `lenh` v2

```json
{"id":"a1b2c3","lenh":"mo","nonce":"0123456789abcdef","ky":"6ac184746758ac3289739be8e860fc3d5614298fd1f555c6895da6b0951d3e17"}
{"id":"them01","lenh":"them_the","nonce":"1111222233334444","uid":"DE:AD:BE:EF","ky":"…"}
```

| Trường  | Mẫu              | Ghi chú                                                                                                             |
| ------- | ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `id`    | `[a-z0-9]{1,23}` | Server sinh ngẫu nhiên (16 hex = 64 bit), không bao giờ dùng lại. `phanhoi` ghép với lệnh theo `id`                 |
| `lenh`  | bảng dưới        |                                                                                                                     |
| `nonce` | `[0-9a-f]{16}`   | Đúng nonce trong `trangthai` mới nhất, hoặc `nonce_moi` của phanhoi đã kiểm chữ ký cho chính lệnh đang chờ (luật 3) |
| `ky`    | `[0-9a-f]{64}`   | `hex(HMAC-SHA256(K_cua, chuỗi chuẩn))`                                                                              |
| tham số | theo lệnh        | bảng dưới                                                                                                           |

**Không được có trường nào khác** (thừa trường → `sai_dinh_dang`): mọi thứ trong tin đều phải nằm
trong chữ ký. Không có `t`: v2 không dựa vào đồng hồ.

**Chuỗi chuẩn** đem ký (UTF-8, không xuống dòng, phân cách bằng `|`):

```
v1|<nha>|<cua>|<id>|<lenh>|<nonce>|<thamso>
```

- `v1` là phiên bản **định dạng chữ ký**, không phải số phiên bản giao thức. Đổi cách ghép chuỗi thì
  tăng lên `v2`.
- `<nha>`, `<cua>` là hai đoạn của topic (mẫu `[A-Za-z0-9-]{1,40}`). Chúng không nằm trong tin nhưng
  nằm trong chữ ký, nên tin của cửa này đem sang cửa khác hay nhà khác đều sai chữ ký.
- Không giá trị nào chứa được `|`: mọi mẫu ở trên đã loại ký tự này, nên không ai chèn thêm trường
  vào chuỗi đem ký được.
- `<thamso>` là tham số ở **dạng chuẩn**, theo bảng dưới. Lệnh không có tham số thì để rỗng, chuỗi
  kết thúc bằng `|`. Nếu sau này một lệnh có nhiều tham số: nối theo thứ tự cố định trong
  `THAM_SO_LENH` (hop-dong.ts), cách nhau bằng `|`.

| `lenh`         | Tham số (JSON)          | `<thamso>` chuẩn                                           | Làm gì                                                                                       | `lydo` khi xong     |
| -------------- | ----------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------- |
| `mo`           | —                       | rỗng                                                       | Mở 4 s (kể cả đang khóa tạm), nhật ký `mo` / `tu_xa`, `ma` = `id`                            | `da_mo`             |
| `trang_thai`   | —                       | rỗng                                                       | Gửi lại `trangthai`                                                                          | `da_gui_trang_thai` |
| `huy_khoa_tam` | —                       | rỗng                                                       | Thoát khóa tạm, xóa đếm sai                                                                  | `da_huy_khoa_tam`   |
| `them_the`     | `uid`: chuỗi            | `DE:AD:BE:EF`: UID 4 byte, hex **viết hoa**, cách bằng `:` | Thêm thẻ; nhật ký `them_the` / `tu_xa`, `ma` = UID                                           | `da_them_the`       |
| `xoa_the`      | `uid`: chuỗi            | như trên                                                   | Xóa thẻ; nhật ký `xoa_the` / `tu_xa`                                                         | `da_xoa_the`        |
| `dk_van_tay`   | `vt`: số nguyên 1–299   | thập phân, không số 0 đầu: `7`                             | Vào chế độ đăng ký, đặt ngón 2 lần trong 30 s. Kết quả là sự kiện `dk_van_tay` trong nhật ký | `cho_dat_ngon`      |
| `xoa_van_tay`  | `vt`: số nguyên 1–299   | `299`                                                      | Xóa mẫu vân tay; nhật ký `xoa_van_tay` / `tu_xa`                                             | `da_xoa_van_tay`    |
| `che_do_2_lop` | `bat`: `true` / `false` | `1` / `0`                                                  | Bật / tắt chế độ 2 lớp (quẹt thẻ rồi đặt vân tay trong 10 s)                                 | `da_doi_che_do`     |

Ghi chú về tham số:

- `uid` trong tin phải **đúng sẵn** dạng chuẩn. Thiết bị không tự sửa chữ thường thành chữ hoa, mà
  trả `sai_tham_so`. `taoLenh()` phía server thì có chuẩn hóa trước khi ký. Thẻ 7 byte chưa hỗ trợ:
  firmware chỉ lưu UID 4 byte.
- `vt` phải là số JSON (`7`, không phải `"7"` hay `7.5`). `dk_van_tay` trả lời ngay `cho_dat_ngon`, vì
  đăng ký mất tới 30 s, lâu hơn thời gian dashboard chờ phanhoi (10 s).
- Tên người, tên thẻ, tên vân tay lưu ở server, **không** phải lệnh gửi xuống thiết bị.

Ví dụ chuỗi chuẩn (lấy từ `vector-thu.json`):

```
v1|nhom3-a7f2|cua-chinh|a1b2c3|mo|0123456789abcdef|
v1|nhom3-a7f2|cua-chinh|them01|them_the|1111222233334444|DE:AD:BE:EF
v1|nhom3-a7f2|cua-chinh|dk7|dk_van_tay|9999aaaabbbbcccc|7
v1|nhom3-a7f2|cua-chinh|hl0|che_do_2_lop|8192a3b4c5d6e7f8|0
```

### Nonce — chống phát lại mà không cần đồng hồ

- Thiết bị sinh nonce 64 bit ngẫu nhiên (`esp_random()` hai lần / `crypto.randomBytes(8)`), viết thành
  16 hex chữ thường. **Đổi nonce ở ba lúc** (cả ba đều bắt buộc trong v2):
  1. **Mỗi lần nối MQTT**, kể cả lần đầu sau boot: sinh nonce mới **ngay khi có CONNACK, trước khi xét
     bất kỳ tin nào tới** (nên cũng trước khi subscribe `lenh`), rồi gửi `trangthai` mang nonce đó.
     Lệnh ký trước hoặc trong lúc thiết bị mất mạng, kể cả tin `retained` ai đó cài vào `lenh`, tới sau
     đó đều ra `nonce_cu`. Không sinh nonce lúc boot: chưa nối thì chưa cần.

     **Bắt buộc phiên sạch** (`cleanSession=true`): PubSubClient để mặc định (đừng truyền
     `cleanSession=false` vào `connect()`); esp-mqtt để `session.disable_clean_session = false` như mặc
     định. Với phiên giữ lại, broker giao các tin `lenh` QoS 1 xếp hàng trong lúc thiết bị mất mạng
     **ngay sau CONNACK**, không cần subscribe lại (firmware khi đó có thể bỏ luôn bước subscribe), nên
     mốc "trước khi subscribe" vô nghĩa; nếu sự kiện "vừa nối" lại xếp sau những tin đó thì lệnh ký từ
     vài phút trước được xét bằng nonce cũ và ra `hop_le` (hạn 8 s tính từ lúc **tới**). Bảng QoS ghi
     "lệnh mở cửa không được rơi" là nói lúc đang nối; lệnh lỡ lúc mất mạng thì **phải** chết, người
     dùng bấm lại.

  2. **Khi nonce hiện tại đủ 60 s tuổi** (`NHIP_TRANG_THAI_GIAY`): đổi nonce rồi gửi `trangthai`.
     **Đồng hồ nhịp đếm từ lần đổi nonce cuối** (`lucDoiNonce`, đặt lại ở cả ba lúc đổi), **không** đếm từ
     lần gửi `trangthai` cuối. `trangthai` gửi vì đổi trạng thái (cửa mở rồi 4 s sau tự khóa, quẹt thẻ
     sai, khóa tạm…) giữ nguyên nonce và **không dời nhịp**. Cách viết dễ mắc khi mở rộng
     `guiTrangThai()` của Bài 5/6 — đặt `lanGuiTrangThai = millis()` trong `guiTrangThai()` rồi chạy nhịp
     khi quá 60 s kể từ đó — là **sai**: cửa được dùng dưới 60 s một lần thì nonce không bao giờ đổi, lệnh
     bị giữ sống mãi. Viết thế này (`doiNonce()` đặt `lucDoiNonce = millis()`; bản TS là
     `toiNhipDoiNonce()` trong `ky-lenh.ts`):

     ```cpp
     if (millis() - lucDoiNonce >= NHIP_TRANG_THAI_GIAY * 1000UL) { doiNonce(); guiTrangThai(); }
     ```

     Nhờ vậy một nonce sống tối đa **một nhịp cộng thời gian `loop()` bị chặn**, và lệnh đã ký mà bị giữ
     lại chết theo nó. Nhịp chạy trong `loop()`, mà đăng ký vân tay chặn `loop()` tới 30 s
     (`CHAN_LOOP_TOI_DA_GIAY`): nhịp tới hạn đúng lúc đó phải chờ, nên tuổi tối đa là 60 + 30 = **90 s**
     (`TUOI_NONCE_TOI_DA_GIAY`). Firmware **không được** chặn `loop()` lâu hơn 30 s. Nên xét nhịp (đổi
     nonce nếu đã tới hạn) **trước** khi lấy tin `lenh` kế tiếp ra khỏi hàng đợi, để lệnh xếp hàng trong
     lúc `loop()` bị chặn không được xét bằng nonce đã quá nhịp. Firmware bản nộp chặt hơn hợp đồng: đăng
     ký vân tay không chặn `loop()`, và watchdog 10 s khởi động lại ESP32 nếu một vòng `loop()` kẹt quá 10 s
     (khởi động lại thì nối lại, nonce đổi theo lúc đổi 1); vòng dài nhất đo trên Velxio 840 ms.

     **Kịch bản kiểm firmware** (giai đoạn C, chạy bằng `../wokwi/chay-velxio.py`, nghe `trangthai` bằng
     tài khoản `may-chu`): nối xong để yên 70 s, giữa chừng mở cửa bằng nút Exit ở khoảng giây 20 và giây
     45 (mỗi lần 2 `trangthai` vì cửa mở / tự khóa). `trangthai` gửi từ giây 60 trở đi phải mang nonce
     **khác** nonce lúc nối. Test `ky-lenh.test.ts` mô phỏng đúng kịch bản này ở thiết bị tí hon (cả bản
     đúng lẫn bản đếm sai). Server cũng tự phát hiện lỗi này (luật 9 phía server). Firmware bản nộp đã
     chạy kịch bản tương đương trên Velxio: Exit 5 lần trong 4 phút, `trangthai` gửi dày vì cửa mở / tự
     khóa, nonce vẫn đổi đúng mỗi 60 s giờ ESP32 (`../bao-mat/bang-chung/firmware-velxio.txt` mục 12.1).

  3. **Ngay sau mỗi lệnh hợp lệ** (chữ ký đúng + nonce đúng), trước khi làm lệnh, rồi gửi lại
     `trangthai`. Nonce đổi kể cả khi sau đó lệnh không làm được (quá hạn, sai trạng thái). Lý do: nếu
     lệnh hợp lệ bị quá hạn mà nonce giữ nguyên, kẻ đã ghi được tin chỉ cần phát lại nó (lần này tới kịp
     hạn) là cửa mở.
- Cả ba việc đổi nonce chạy trong **cùng luồng xét lệnh** (`loop()`). Tác vụ mạng chỉ xếp sự kiện "vừa
  nối" vào cùng hàng đợi với tin `lenh`, và xếp **ngay khi `mqtt.connect()` trả về thành công** (tức đã
  có CONNACK), **trước lần `mqtt.loop()` đầu tiên** của kết nối đó: PubSubClient chỉ đọc tin tới trong
  `loop()`, nên mọi tin `lenh` của kết nối mới đều đứng sau "vừa nối" trong hàng đợi. (esp-mqtt: xếp trong
  handler `MQTT_EVENT_CONNECTED`, sự kiện này tới trước mọi `MQTT_EVENT_DATA` của kết nối đó — chưa thử
  trên firmware.) Nhờ hàng đợi giữ thứ tự, không tin `lenh` nào được xét bằng nonce cũ sau khi đã nối lại.
- **Nguồn ngẫu nhiên.** Theo tài liệu ESP-IDF (mục Random Number Generation), RNG phần cứng chỉ cho số
  ngẫu nhiên thật khi RF (WiFi/Bluetooth) đang bật, hoặc khi bootloader bật nguồn entropy nội; ngoài ra
  chỉ nên coi là giả ngẫu nhiên. Luật 1 bảo đảm nonce nào cũng sinh khi WiFi đã chạy. Lệnh Serial
  `tukiem` của firmware in nonce lúc nối: chạy Velxio hai lần (Run → Stop → Run, flash bị xóa) phải ra
  hai nonce khác nhau — ghi vào bằng chứng.
- Nonce nằm trong `trangthai` (giữ lại trên broker), nên server nối lúc nào cũng biết nonce hiện tại.
- **Hàng đợi gửi chỉ giữ MỘT `trangthai`**: xếp `trangthai` mới thì bỏ mọi `trangthai` cũ còn chưa gửi.
  `trangthai` là ảnh chụp, chỉ bản mới nhất có nghĩa và chỉ nó mang nonce hiện tại. Không bỏ thì rớt mạng
  lâu rồi nối lại, các bản cũ mang nonce đã chết được gửi bù **trước** bản mới: server đặt nonce hiện tại
  bằng một nonce đã chết (lệnh ký lúc đó ra `nonce_cu`), hoặc báo động nhầm `qua_tuoi` (luật 9) vì gặp lại
  nonce đã thấy từ ≥ 100 s. Bỏ bớt còn chừa chỗ cho `nhatky` trong hàng 30 tin. Firmware bản nộp thêm hai
  chốt: chưa nối MQTT thì **không xếp** `trangthai` (nối lại thì "vừa nối" đổi nonce rồi gửi đúng một ảnh
  mới, đủ mọi thay đổi lúc mất mạng); và tác vụ mạng **bỏ, không gửi** bản nào mang nonce cũ — xếp trước
  lần đổi nonce gần nhất (`theHeNonce`), hoặc nối lại mà `loop()` chưa xét "vừa nối" (`soLanNoi` ≠
  `soLanNoiDaXet`). Bản cài đặt: `xepHang()` / `boTrangThaiTrongHang()` trong `sketch.ino`, `guiTrangThai()`
  trong `luat-cua.ts` (thiết bị giả TS, test "rớt mạng lâu rồi nối lại: hàng chỉ còn MỘT trangthai…").
- Thiết bị chỉ nhận lệnh có `nonce` bằng nonce hiện tại. Kết quả: mỗi nonce mở được tối đa một lệnh,
  và một lệnh đã ký chỉ dùng được trong tối đa 90 s. Tin ghi lại đem phát lại → `nonce_cu`.
- Không cần NTP, không cần bộ đếm trong NVS. Đây là lý do bỏ cách dùng dấu thời gian `t`: lúc demo
  có thể không có NTP, còn Velxio xóa flash mỗi lần Run nên bộ đếm NVS cũng hỏng.
- Một cửa chỉ có một lệnh "đang bay" tại một thời điểm. Lệnh thứ hai phải chờ nonce mới (lấy từ
  `nonce_moi` của phanhoi đã kiểm chữ ký cho lệnh trước, tới khi lệnh đó còn đang chờ; hoặc từ
  `trangthai` gửi sau đó), kể cả khi lệnh trước hết giờ chờ (mục "Luật phía server"). Dashboard hiện tại
  cũng đã khóa nút khi đang chờ phanhoi.

### Thứ tự kiểm ở thiết bị

Mỗi tin tới `lenh` đi đúng thứ tự dưới đây. `kiemLenhTho()` trong `ky-lenh.ts` làm bước 1–7 trên
payload thô (= `docTinLenh()` rồi `kiemLenh()`; thiết bị giả TS dùng), firmware làm y hệt. Mỗi tin nhận
**đúng một** `phanhoi`, trừ bước 2.

|  #  | Kiểm                                                                                                | Sai thì                                                                             | Nonce   |
| :-: | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------- |
|  1  | Đọc được JSON (xem dưới bảng), là object, `id` đúng mẫu                                             | phanhoi `id: ""`, `sai_dinh_dang` (không có id dùng được để trả lời)                | giữ     |
|  2  | `id` trùng tin vừa xét trước đó (`idCuoi`)                                                          | **bỏ im lặng**: bản gửi lại của QoS 1. Xét trước nonce, vì sau lần đầu nonce đã đổi | giữ     |
|  3  | `lenh` là chuỗi, có trong bảng                                                                      | `khong_ho_tro` (không phải chuỗi: `sai_dinh_dang`)                                  | giữ     |
|  4  | Không có trường lạ (chỉ `id`, `lenh`, `nonce`, `ky` và tham số của lệnh); có `nonce`, `ky` đúng mẫu | `sai_dinh_dang`                                                                     | giữ     |
|  5  | Tham số có đủ, đúng kiểu, đúng dạng chuẩn                                                           | `sai_tham_so`                                                                       | giữ     |
|  6  | Chữ ký, so bằng hàm thời gian hằng định                                                             | `ky_sai`                                                                            | giữ     |
|  7  | `nonce` bằng nonce hiện tại                                                                         | `nonce_cu`                                                                          | giữ     |
|  8  | **Hợp lệ** → đổi nonce ngay, xếp `trangthai` mới                                                    |                                                                                     | **đổi** |
|  9  | Tới chưa quá 8 s (đo bằng `millis()` lúc tới, như v1)                                               | `qua_han`, không làm                                                                | đã đổi  |
| 10  | Làm lệnh                                                                                            | mã "làm xong", hoặc mã "không làm được"                                             | đã đổi  |

- Bước 1 đọc **chuỗi payload thô**. "Không đọc được" = UTF-8 hỏng, có BOM ở đầu, JSON hỏng (kể cả
  `NaN` / `Infinity`), hoặc **khóa trùng** ở bất kỳ tầng nào (`{"id":"zz","id":"a1b2c3",…}`). Số viết có
  phần thập phân hay số mũ (`7.0`, `7e0`, `70e-1`) đọc được nhưng là **số thực**, nên `vt` như thế ra
  `sai_tham_so` dù chữ ký đúng. Thiết bị giả TS phải đọc bằng `docTinLenh()` / `kiemLenhTho()`, không
  dùng thẳng `JSON.parse`: `JSON.parse` coi `7.0` là `7` và lấy khóa sau khi trùng, nên sẽ lệch firmware
  và bộ kiểm Python. Python đọc bằng `json.loads` kèm `object_pairs_hook` (bắt khóa trùng) và
  `parse_constant` (chặn `NaN`). Firmware: ArduinoJson lưu `7.0` dạng số thực (kiểm `is<int>()` trước
  khi đọc `vt`); ArduinoJson có thể không báo khóa trùng, khi đó firmware tự quét chuỗi thô như
  `coKhoaTrung()` trong `ky-lenh.ts`. Hai ý về ArduinoJson chưa thử trên firmware — mục `tin_tho` của
  vector sẽ bắt nếu lệch.
- Bước 4 chỉ **loại trường lạ**, không đếm số trường. Tin thiếu tham số (`them_the` không có `uid`) qua
  bước 4 và ra `sai_tham_so` ở bước 5. Firmware **đừng** kiểm bước 4 bằng `doc.size()` (ArduinoJson):
  thiếu `uid` thì size 4 ≠ 5 sẽ ra `sai_dinh_dang`, lệch TS / Python. Duyệt từng khóa của object, khóa
  nào không có trong danh sách được phép thì `sai_dinh_dang`. Vector có 2 ca bắt chỗ này (`them_the`
  thiếu `uid`, `dk_van_tay` thiếu `vt`).
- `idCuoi` ghi id của mọi tin qua được bước 1, kể cả tin bị từ chối ở bước sau.
- `id` của phanhoi: `""` khi hỏng ở bước 1 (không bao giờ dội nguyên một id sai mẫu như `"A1B2C3"`,
  vì `PhanHoiV2Schema` sẽ loại phanhoi đó và mất dấu vết tấn công); id của tin ở bước 3–10. Vector thử
  ghi sẵn id phải trả lời cho từng ca sai (`id_tra_loi`, mục "Vector thử").
- Bước 3–5 đứng trước chữ ký vì thiếu chúng thì không dựng được chuỗi chuẩn. Báo `khong_ho_tro` trước
  khi kiểm chữ ký không lộ gì: bảng lệnh vốn công khai.
- Lệnh xử lý trong `loop()` (một luồng), nên bước 7–8 không có tranh chấp.

### Giới hạn riêng của firmware

Firmware bản nộp (`../firmware-ban-nop/sketch.ino`) có bộ nhớ cố định, nên có vài giới hạn mà bộ kiểm TS /
Python không có. Chỉ tin rác chạm tới chúng: lệnh server ký dài ~150 byte, 1 tầng, tối đa 3 trường ngoài
`id` / `lenh`. Hậu quả ngang việc kẻ ghi được `lenh` vứt bớt tin, điều mục "Mô hình kẻ tấn công" đã nhận là
không chặn được.

| Giới hạn                                                         | Firmware làm gì                                                                                                                     | Khác TS / Python?                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| payload > 512 byte (`MAX_TIN_LENH`)                              | không đọc, phanhoi id `""` `sai_dinh_dang`                                                                                          | có: TS đọc được nên trả id của tin (vẫn từ chối)      |
| payload > 984 byte (topic `…/cua-chinh/lenh`, QoS 1)             | PubSubClient 2.8 vứt cả gói (bộ đệm 1024 byte phải chứa 1 + 2 + 2 + 33 byte topic + 2 byte mã gói), **không PUBACK, không phanhoi** | có: như tin bị vứt; topic dài hơn thì ngưỡng thấp hơn |
| lồng > 8 tầng, tính cả object gốc (`TANG_JSON_TOI_DA`)           | không đọc được, phanhoi id `""` `sai_dinh_dang`                                                                                     | có: TS đọc mọi độ sâu, trả id của tin                 |
| > 128 khóa trong các object đang mở cùng lúc                     | không đọc được, id `""`                                                                                                             | không chạm tới được: 512 byte chứa tối đa ~85 khóa    |
| tầng ngoài > 12 trường ngoài `id` / `lenh`; tên trường > 15 byte | coi là trường lạ → `sai_dinh_dang` ở bước 4                                                                                         | không: TS cũng ra `sai_dinh_dang` (trường lạ)         |
| chuỗi > 71 byte; số nguyên > 9 chữ số                            | chuỗi chắc chắn sai mẫu (`id` ≤ 23, `ky` 64…); số coi là ngoài khoảng → `sai_tham_so`                                               | không: cùng mã                                        |
| hàng lệnh đầy (6 tin chờ `loop()`, gồm cả "vừa nối")             | bỏ tin, không phanhoi                                                                                                               | có                                                    |
| `idCuoi` chỉ nhớ 1 id                                            | bước 2 chỉ lọc bản gửi lại ngay sau tin gốc                                                                                         | không: hợp đồng chỉ đòi vậy                           |
| tin gửi đi ≥ 340 byte (`TinGui.json`); hàng gửi 30 tin           | bỏ tin quá dài; hàng đầy thì bỏ tin cũ nhất (`stt` cho dashboard biết thiếu)                                                        | thiết bị giả TS: 30 tin, không giới hạn độ dài        |

Mỗi tin vẫn nhận tối đa một phanhoi; chỉ "không phanhoi" là khác bảng "Thứ tự kiểm" (server hết giờ chờ,
báo "cửa không trả lời"). Bằng chứng tin 8 / 9 / 32 tầng: `../bao-mat/bang-chung/firmware-velxio.txt` mục 11.3.

### `trangthai` v2

Thêm vào ảnh chụp v1. Các trường này optional trong `TrangThaiSchema`, nên dashboard vẫn đọc được
thiết bị v1. `TrangThaiV2Schema` thì đòi đủ.

| Trường     | Kiểu      | Ý nghĩa                                                                                                |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------ |
| `nonce`    | 16 hex    | Nonce lệnh kế tiếp phải mang. Có trường này = thiết bị nói v2 (`laThietBiV2()`)                        |
| `uptime`   | số (giây) | Thời gian từ lúc khởi động — để tính thời gian online, phát hiện khởi động lại                         |
| `heap`     | số (byte) | RAM còn trống — phát hiện rò bộ nhớ khi chạy lâu                                                       |
| `rssi`     | số (dBm)  | (đã có ở v1) cường độ WiFi                                                                             |
| `con_lai`  | số (giây) | Thời gian khóa tạm còn lại, `0` = không khóa. Dashboard đếm ngược khỏi phải dò nhật ký                 |
| `muc_khoa` | số        | Bậc khóa tạm tăng dần: `0` = chưa bị khóa; mỗi lần bị khóa lên một bậc (30 s → 60 s → 5 phút), lưu NVS |
| `hai_lop`  | bool      | Chế độ 2 lớp đang bật                                                                                  |
| `fw`       | chuỗi     | (đã có) phiên bản firmware                                                                             |

Gửi khi: vừa nối MQTT; một trường "trạng thái" đổi (cửa, chế độ, sai, số thẻ…; `uptime`, `heap`,
`rssi` đổi liên tục nên không tính); sau mỗi lệnh hợp lệ (nonce đổi); khi có lệnh `trang_thai`; và
**khi nonce đủ 60 s tuổi** (`NHIP_TRANG_THAI_GIAY`, đếm từ lần đổi nonce cuối) — nhịp này luôn mang
nonce **mới**. Các lần gửi vì lý do khác giữ nguyên nonce và không dời nhịp (mục "Nonce", lúc đổi thứ 2).
Sau lệnh hợp lệ nonce cũng đổi và có `trangthai`, nên hai `trangthai` liền nhau không bao giờ cách quá
một nhịp cộng lúc `loop()` bị chặn.

```json
{
  "t": 1790846460,
  "boot": 3,
  "cua": "khoa",
  "che_do": "khoa_tam",
  "sai": 5,
  "so_the": 1,
  "van_tay": true,
  "so_van_tay": 2,
  "ip": "10.0.2.15",
  "rssi": -45,
  "fw": "nop-2.2",
  "nonce": "0123456789abcdef",
  "uptime": 3600,
  "heap": 182344,
  "con_lai": 17,
  "muc_khoa": 1,
  "hai_lop": false
}
```

### Nhịp 60 s = dịch vụ keep_alive

Hai tầng, mỗi tầng bắt một kiểu hỏng:

1. **MQTT keepalive + di chúc `ketnoi`**: mất điện, rớt WiFi → broker tự đăng `offline` (sau tối đa
   1,5 × keepalive; firmware bản nộp đặt keepalive 30 s → tối đa ~45 s).
2. **`trangthai` mỗi 60 s**: thấy thiết bị còn sống ở tầng ứng dụng. Nhịp nên được xếp hàng từ
   `loop()`, không phải từ tác vụ mạng. Khi đó `ketnoi` vẫn `online` mà quá 2 nhịp (120 s) không có
   `trangthai` mới nghĩa là `loop()` bị treo, dù tác vụ mạng vẫn chạy. (Firmware bản nộp có watchdog
   10 s cho `loop()`, nên treo thật thì thiết bị tự khởi động lại; server thấy `offline` / `online` và
   sự kiện `khoi_dong` lý do `Watchdog (treo)`.)

**Client id của thiết bị phải CỐ ĐỊNH** qua mọi lần nối lại và khởi động lại. Firmware bản nộp dùng
`khoacua-<cua>-<16 hex ngẫu nhiên>`, sinh lần nối đầu tiên (WiFi đã bật nên `esp_random` ngẫu nhiên thật) rồi
giữ trong NVS (namespace `khoacua-id`). Lý do: rớt mạng / mất điện mà phiên cũ còn treo ở broker (nửa mở,
chờ hết keepalive), thì cùng client id → broker đóng phiên cũ, đăng di chúc `offline` **ngay**, rồi thiết bị
đăng `online` — giữ lại đúng `online`. Client id ngẫu nhiên mỗi lần nối thì ~45 s sau di chúc `offline`
(retained) của phiên cũ đè lên `online`, server tưởng cửa offline và từ chối mọi lệnh (`cua_offline`). Phần
ngẫu nhiên thay cho MAC: MAC lộ qua sóng WiFi, client id đoán được thì tài khoản MQTT hợp lệ nào cũng nối
bằng id đó để đá cửa ra liên tục (`../broker/README.md`, "Giới hạn đã biết"). Velxio xóa flash mỗi lần Run
nên mỗi lần Run có client id mới; `reset` (ESP.restart) thì giữ.

Nhịp này còn là lúc **đổi nonce** (mục "Nonce", lúc đổi thứ 2): cùng một đồng hồ — tuổi của nonce hiện
tại, đếm từ lần đổi cuối — vừa báo "còn sống" vừa giới hạn tuổi của mọi lệnh đã ký.

### `phanhoi` v2

```json
{
  "id": "a1b2c3",
  "ok": true,
  "lydo": "da_mo",
  "t": 1790846500,
  "nonce_moi": "9f8e7d6c5b4a3921",
  "ky": "ce928ed4b779c2338df0b690d9d3de9acdebe39ad8c6cc937fd8189933cce6e9"
}
```

- `lydo` giờ là **mã** (bảng dưới) chứ không phải câu. Dashboard đổi mã ra tiếng Việt bằng
  `nhanLyDo()`; gặp câu v1 thì giữ nguyên.
- `ok` = `true` khi và chỉ khi `lydo` thuộc nhóm "làm xong".
- `nonce_moi` = nonce hiện tại của thiết bị **sau khi** xử lý tin: đã đổi nếu lệnh hợp lệ, giữ nguyên
  nếu bị từ chối.
- `ky = hex(HMAC-SHA256(K_cua, "v1|ph|<nha>|<cua>|<id>|<ok 1/0>|<lydo>|<nonce_moi>"))`. `t` không nằm
  trong chữ ký, chỉ để hiển thị.
- Server **phải** `kiemPhanHoi()` trước khi tin `ok` hay dùng `nonce_moi`. Nhờ vậy phanhoi giả (kịch
  bản B) không báo được "đã mở" khi cửa chưa mở. Phanhoi sai dạng hay sai chữ ký thì bỏ, ghi vào nhật ký
  bảo mật.
- Chữ ký đúng **không** có nghĩa là phanhoi mới: phanhoi không có gì chống phát lại. Kẻ ghi được `lenh`
  gửi một tin rác, chép lại phanhoi `ky_sai` có chữ ký thật (mang `nonce_moi` lúc đó), vài phút sau phát
  lại: phanhoi vẫn qua `kiemPhanHoi()` nhưng mang một nonce đã cũ. Nếu server lấy nonce đó thì lệnh kế
  tiếp chỉ hỏng (`nonce_cu`, giống `trangthai` giả), nhưng server còn báo động nhầm "thiết bị không đổi
  nonce theo nhịp" (luật 9) và không ký được tới `trangthai` kế tiếp. Vì vậy server **chỉ lấy `nonce_moi`
  từ phanhoi mang id của lệnh đang chờ** (luật 3). Phanhoi của id lạ, của lệnh đã đóng, hay tới sau khi
  hết giờ chờ (luật 5 — có thể đã bị giữ tới 120 s) không đổi nonce của server.
- Chữ ký đúng chỉ chứng minh **thiết bị đã nói câu đó**, chưa chứng minh câu đó nói về **đúng tin server
  đã gửi**: phanhoi từ chối chỉ gắn với `id`, mà ai ghi được `lenh` cũng gửi được một tin rác mang id
  đó. Vì vậy server không "nhận phanhoi đầu tiên" mà kết luận theo `ketLuanPhanHoi()` (mục "Luật phía
  server" bên dưới).
- Không chống phát lại phanhoi bằng nonce: server không bao giờ dùng lại `id`, nên phanhoi cũ đem phát
  lại không khớp lệnh nào đang chờ — không đóng được lệnh nào, và (ý trên) không đưa được nonce cho
  server. Test "luật 3: phanhoi thật cũ đem phát lại…" tái hiện cả hai.

### Bảng mã `lydo`

| Nhóm                                               | Mã                                                                                                                              | Nghĩa                                                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Từ chối** — `ok: false`, nonce giữ nguyên        | `sai_dinh_dang`                                                                                                                 | Không phải object; `id` / `nonce` / `ky` thiếu hoặc sai mẫu; có trường thừa (thiếu tham số là `sai_tham_so`)                                                |
|                                                    | `khong_ho_tro`                                                                                                                  | `lenh` không có trong bảng                                                                                                                                  |
|                                                    | `sai_tham_so`                                                                                                                   | Tham số thiếu, sai kiểu, sai dạng chuẩn                                                                                                                     |
|                                                    | `ky_sai`                                                                                                                        | Chữ ký không khớp: tin giả, tin bị sửa, sai khóa, sai cửa                                                                                                   |
|                                                    | `nonce_cu`                                                                                                                      | Chữ ký đúng nhưng nonce cũ: tin thật bị phát lại, hoặc có lệnh khác chen trước, hoặc nonce đã đổi theo nhịp. **Không** cho biết tin đó đã được làm hay chưa |
| **Không làm được** — `ok: false`, nonce đã bị tiêu | `qua_han`                                                                                                                       | Tới quá 8 s mới tới lượt                                                                                                                                    |
|                                                    | `khong_khoa_tam`                                                                                                                | `huy_khoa_tam` khi không đang khóa tạm                                                                                                                      |
|                                                    | `the_master`                                                                                                                    | `them_the` / `xoa_the` với UID thẻ master                                                                                                                   |
|                                                    | `the_da_co`                                                                                                                     | `them_the` với thẻ đã có                                                                                                                                    |
|                                                    | `the_khong_co`                                                                                                                  | `xoa_the` với thẻ không có                                                                                                                                  |
|                                                    | `the_day`                                                                                                                       | Danh sách thẻ đã đủ 20                                                                                                                                      |
|                                                    | `vt_khong_co`                                                                                                                   | `xoa_van_tay` với ID không có mẫu                                                                                                                           |
|                                                    | `khong_co_cam_bien`                                                                                                             | Lệnh vân tay khi cảm biến không trả lời lúc khởi động                                                                                                       |
|                                                    | `loi_cam_bien`                                                                                                                  | Cảm biến báo lỗi khi đang làm                                                                                                                               |
|                                                    | `dang_ban`                                                                                                                      | Đang làm việc khác (đang đăng ký vân tay, đang ở chế độ quản trị)                                                                                           |
| **Làm xong** — `ok: true`                          | `da_mo`, `da_gui_trang_thai`, `da_huy_khoa_tam`, `da_them_the`, `da_xoa_the`, `cho_dat_ngon`, `da_xoa_van_tay`, `da_doi_che_do` | Xem cột cuối bảng lệnh                                                                                                                                      |

Thêm mã mới thì thêm cả ở `MA_LYDO` + `NHAN_LYDO` (hop-dong.ts) và trong firmware. Mã lạ dashboard
vẫn hiện nguyên văn.

### Luật phía server khi gửi lệnh và nhận `phanhoi`

`/api/lenh` (giai đoạn B) phải làm đúng các luật sau. Phần thuần (không I/O) đã có trong `ky-lenh.ts`
(`nhoNonceDaKy`, `ketLuanPhanHoi`, `NHAN_KET_LUAN`; thêm `giuQuyenKy` cho luật 10), kèm test trong
`tests/ky-lenh.test.ts`: một server tí hon `mayChu()` làm đúng luật 1–5, 8, 9, chạy với thiết bị tí hon
(có đồng hồ nhịp, cả bản firmware đúng lẫn bản đếm nhịp sai) qua các kịch bản tin rác, nonce xoay vòng,
vứt phanhoi rồi phát lại, chuỗi N1 → N_gia → N1, firmware không đổi nonce, server khởi động lại giữa
chuỗi, phanhoi thật cũ đem phát lại, và hai tiến trình cùng ký.

**Sổ nonce của mỗi cửa** — `nhoNonceDaKy(lucKhoiDong)` gom luật 2, 8, 9. **Đúng một sổ cho mỗi cửa,
nằm trong đúng một tiến trình ký** (luật 10). `lucKhoiDong` là lúc **tạo** sổ: để mặc định
(`performance.now()` lúc gọi), đừng truyền `0` với ý "tiến trình mới chạy". Sửa `vite.config.ts` (hay
bấm `r` trong terminal) thì Vite khởi động lại server **ngay trong tiến trình cũ**: sổ mất mà
`performance.now()` không quay về 0, nên truyền `0` là mất luật 8 đúng lúc cần nó.

- `thay(nonce, bayGio)`: gọi mỗi khi `trangthai` mang nonce, và với `nonce_moi` của phanhoi đã qua
  `kiemPhanHoi()` **và mang id lệnh đang chờ** (luật 3; phanhoi khác không được đưa vào đây). Trả
  `"moi"` / `"con_song"` / `"qua_tuoi"`; `"qua_tuoi"` thì báo động (luật 9).
- `choKy(nonce, bayGio)`: hỏi ngay trước khi ký. Chỉ ký khi ra `"duoc"`. Các kết quả khác là
  `vua_khoi_dong` (luật 8), `da_ky` (luật 2), `chua_thay` (server chỉ ký nonce đã thấy qua `trangthai`
  / `nonce_moi`), `qua_tuoi` (luật 9). Khi đó chờ `trangthai` kế tiếp (tối đa một nhịp) và báo lý do.
- `ghi(nonce, bayGio)`: gọi ngay sau khi ký. Ký khi `choKy` chưa ra `"duoc"` là lỗi lập trình nên `ghi`
  ném lỗi.

1. **Một lệnh đang chờ cho mỗi cửa**, chờ `phanhoi` tối đa `CHO_PHAN_HOI_MS` (10 s).
2. **Mỗi nonce ký tối đa một lệnh — nhớ CẢ TẬP nonce đã ký, không quên theo thời gian.** Đã ký lệnh X với
   nonce N thì không ký lệnh nào khác với N nữa, kể cả khi X hết giờ chờ: chờ nonce mới từ `trangthai`
   (tối đa một nhịp) hoặc từ `nonce_moi`. Nonce nằm trong tập **không bao giờ** là "nonce mới", dù tới từ
   `trangthai` hay từ `nonce_moi`. Không bao giờ có hai lệnh cùng sống trên một nonce, nên kẻ giữ tin
   không chọn được lệnh nào tới (vd giữ lệnh `xoa_the` thẻ bị mất, thả lệnh `mo` cũ).

   Tập nhớ `NHO_NONCE_TOI_DA` (256) nonce đã ký gần nhất của mỗi cửa, giới hạn theo **số lượng**, không
   theo thời gian. Bản trước quên sau 120 s, tức là dựa vào việc firmware đổi nonce đúng nhịp: firmware
   đếm nhịp sai (mục "Nonce") giữ N1 quá 120 s thì server quên N1, gặp lại N1 trong `trangthai` là ký
   lệnh thứ hai trên N1 — cùng kết cục với chuỗi dưới đây, mà kẻ tấn công không cần làm gì ngoài chờ. Mỗi
   nonce đã ký cần một lần người dùng bấm, nên kẻ tấn công không đẩy được nonce ra khỏi tập.

   Chỉ nhớ một biến "nonce ký gần nhất" là sai. `trangthai` không ký, nên kẻ giữ broker làm được chuỗi
   N1 → N_gia → N1: thiết bị đang ở N1, server ký X(`mo`, N1), kẻ đó giữ X cho tới khi hết giờ chờ; đăng
   `trangthai` giả mang N_gia → server ký Y bằng N_gia, kẻ đó vứt Y; đăng lại `trangthai` mang N1 (nonce
   thật, nó đã thấy trên broker) → N1 khác "gần nhất" nên server ký Z(`xoa_the`, N1). Lúc đó có hai lệnh
   cùng sống trên N1: kẻ đó thả X, vứt Z. Mọi bước gọn trong một nhịp.

   Cả luật này chỉ đúng khi **chỉ có một sổ** cho mỗi cửa — tức một tiến trình ký (luật 10).

3. **Ghép phanhoi với lệnh đang chờ theo `id`, sau khi đã qua `kiemPhanHoi()`.** Chỉ phanhoi khớp lệnh
   đang chờ mới được dùng: lấy `nonce_moi` (gọi `thay()`) và kết luận. Phanhoi của id lạ, của lệnh đã
   đóng, hay tới sau khi hết giờ chờ (luật 5) **không** đưa `nonce_moi` vào sổ: phanhoi không chống phát
   lại, nên phanhoi thật cũ đem phát lại mang nonce cũ (mục `phanhoi` v2). Phanhoi mang id lệnh đang chờ
   thì chắc chắn sinh ra sau khi server gửi lệnh đó (id ngẫu nhiên 64 bit), nên `nonce_moi` cũ nhất là
   10 s.
4. **Kết luận bằng `ketLuanPhanHoi()`** theo bảng dưới, không theo "phanhoi đầu tiên". **Không bao giờ
   tự ký lại** một lệnh (kể cả khi kết luận là `chet`): mỗi lệnh gửi đi đều do người dùng bấm.
5. **phanhoi tới muộn.** Server nhớ `id` các lệnh đã hết giờ chờ trong `NHO_LENH_HET_GIO_MS` (120 s,
   hơn tuổi tối đa 100 s của một nonce tính ở server). phanhoi hợp lệ của một lệnh như thế, nhất là
   `xong`, thành **cảnh báo bảo mật** "lệnh bị trễ N giây — nghi có kẻ giữ tin", hiện rõ trên giao diện
   (mỗi id cảnh báo một lần). `nonce_moi` của nó **không** được lấy (luật 3): phanhoi đó có thể đã bị giữ
   tới 120 s; nonce mới tới bằng `trangthai` thiết bị gửi sau lệnh hợp lệ.
6. **Không bao giờ** gửi `lenh` với cờ retained.
7. `bayGio` của luật 2, 5, 8, 9 lấy từ đồng hồ đơn điệu (`performance.now()` của chính tiến trình server),
   không dùng `Date.now()`: chỉnh giờ hệ thống sẽ làm sai tuổi nonce và làm server quên sớm.
8. **Khởi động lại: 100 s đầu không ký lệnh nào, cho bất kỳ cửa nào** (`TUOI_NONCE_SERVER_GIAY`). Sổ
   nonce chỉ nằm trong RAM, nên mất mỗi khi tiến trình chạy lại: `tsx watch` / Vite tự chạy lại khi sửa
   file, crash, Ctrl+C rồi chạy lại lúc demo. Kịch bản: kẻ giữ broker đang giữ X(`mo`, N1), server khởi
   động lại, `trangthai` retained vẫn mang N1; nếu server mới ký ngay Z(`xoa_the`, N1) thì có hai lệnh
   cùng sống trên N1. Sau 100 s, mọi nonce mà tiến trình cũ có thể đã ký đều đã chết ở thiết bị (firmware
   đúng đổi nonce trước 90 s); firmware sai không đổi nonce thì nonce đó cũng đã quá tuổi theo luật 9.
   `nhoNonceDaKy(lucKhoiDong)` trả `vua_khoi_dong`; giao diện báo "Server vừa khởi động — chờ N giây".
   Luật này tính theo **từng tiến trình**: tiến trình thứ hai mới bật không biết tiến trình thứ nhất (vẫn
   đang chạy) đã ký gì — nên cần luật 10. `lucKhoiDong` là lúc tạo sổ (mục "Sổ nonce" ở trên), không phải
   `0`. Cách bền hơn, chưa làm: lưu (cửa, nonce) đã ký vào SQLite của máy ghi (`may-chu/so-ghi.ts`) rồi
   nạp lại khi khởi động, thay cho 100 s chờ — cũng chỉ dùng chung được trên một máy.
9. **Tuổi nonce phía server.** Server ghi lúc thấy mỗi nonce lần đầu (`thay()`), và không ký với nonce đã
   thấy từ ≥ `TUOI_NONCE_SERVER_GIAY` (100 s = tuổi tối đa 90 s ở thiết bị + `DU_TRE_MANG_GIAY` 10 s).
   Server thấy nonce **sau** khi thiết bị sinh ra nó, nên tuổi đo ở server không lớn hơn tuổi thật trừ
   phần trễ mạng: firmware đúng không bị báo nhầm trừ khi `trangthai` trễ hơn 10 s. Nếu `trangthai` /
   `nonce_moi` vẫn mang một nonce đã quá tuổi đó (`thay()` trả `"qua_tuoi"`), server ghi nhật ký bảo
   mật và báo trên giao diện: "thiết bị không đổi nonce theo nhịp (lỗi firmware), hoặc `trangthai` cũ
   bị phát lại". Phanhoi cũ đem phát lại **không** gây báo động này vì luật 3 không cho `nonce_moi` của
   nó vào sổ; server bỏ luật 3 thì phải thêm "hoặc phanhoi cũ bị phát lại" vào câu báo. Luật này không
   cứu được lệnh đã ký trên nonce đó (firmware sai thì lệnh đó vẫn sống), nhưng làm lỗi firmware lộ ra
   ngay thay vì lặng lẽ mất luật 1, và không cho ký thêm.
10. **Chỉ một tiến trình ký cho mỗi cửa.** Luật 2 và 8 chỉ đúng khi mỗi cửa có **đúng một** sổ nonce,
    nằm trong **đúng một** tiến trình giữ K_goc. Hai tiến trình là hai sổ: cả hai thấy N1, mỗi bên ký một
    lệnh trên N1, thiết bị nhận cả hai — đúng kịch bản luật 2 định chặn (test "luật 10: hai tiến trình
    ký…"). Hai tiến trình xuất hiện khi: chạy hai server Vite (cổng 5320 đặt `strictPort` nên server thứ
    hai cùng cổng sẽ thoát, nhưng `--port` khác thì không), hay nhóm chép `bi-mat/khoa-hmac.txt` sang
    nhiều laptop để ai cũng điều khiển được cửa.
    - **Không chép `khoa-hmac.txt` sang máy khác để cùng ký.** Thành viên khác điều khiển cửa qua
      dashboard của máy giữ khóa. Luật này không làm bằng mã được.
    - Trên một máy: lúc bật, **trước khi tạo sổ nonce**, server gọi `giuQuyenKy()` (`ky-lenh.ts`) với
      file `khoa-cua/bi-mat/may-ky.lock`: tạo file độc quyền (`openSync(…, "wx")`) ghi pid. File đã có
      mà ghi pid **khác**, còn sống → `may_khac_dang_ky`: **không ký**, giao diện báo "đã có server khác
      đang ký (pid …)". pid đã chết hay nội dung hỏng (crash, tắt máy) → lấy lại. Ghi pid của **chính nó**
      → lấy lại luôn (Vite khởi động lại server ngay trong tiến trình cũ).
    - Ngay trước **mỗi** lần ký, hỏi `conGiu()` (file còn ghi pid này không); `false` → không ký, báo "mất
      quyền ký". Nhờ vậy hai tiến trình cùng lấy lại một file hỏng trong cùng lúc thì chỉ bên ghi sau còn
      ký được, và bên kia thôi trước khi kịp ký (luật 8 chờ 100 s). Tắt server (`httpServer` `close`) gọi
      `tha()`: chỉ xóa file nếu nó vẫn ghi pid này.
    - Windows dùng lại pid: file của một tiến trình đã chết mà pid nay thuộc chương trình khác thì bị coi
      là còn sống. Chắc chắn không còn server nào chạy thì xóa `bi-mat/may-ky.lock` bằng tay.

| Kết luận    | `lydo`                                                   | Server làm                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xong`      | nhóm "làm xong"                                          | đóng lệnh, báo thành công                                                                                                                                                                                                                                                                          |
| `khong_lam` | nhóm "không làm được"                                    | đóng lệnh, báo lý do (nonce đã bị tiêu)                                                                                                                                                                                                                                                            |
| `chet`      | `nonce_cu`                                               | đóng lệnh, ghi nhật ký bảo mật, **không tự thử lại**. Chữ ký đúng nên chính tin X đã tới và không bao giờ dùng được nữa, nhưng `nonce_cu` **không** cho biết X đã được làm hay chưa (xem dưới bảng). Báo `NHAN_KET_LUAN.chet`: "chưa chắc cửa đã làm hay chưa — xem cửa / nhật ký rồi mới bấm lại" |
| `nghi_gia`  | `sai_dinh_dang`, `khong_ho_tro`, `sai_tham_so`, `ky_sai` | **không** đóng lệnh (nonce chưa bị tiêu, X có thể còn đang tới); ghi nhật ký bảo mật. Hết giờ mà không có kết luận khác thì báo kèm số phanhoi này (xem dưới bảng)                                                                                                                                 |

Vì sao `nghi_gia` không đóng lệnh: lệnh do server ký luôn đúng dạng, đúng tham số, đúng chữ ký, và
firmware v2 có đủ 8 lệnh, nên bốn mã đó không thể do chính X gây ra. Chúng đến từ một tin **khác** mang
trùng id, hoặc cửa nạp sai K_cua / firmware thiếu lệnh. Nếu server nhận phanhoi đầu tiên, kẻ ghi được
`lenh` làm thế này: giữ X; gửi tin rác mang id X để lấy phanhoi `ky_sai` có chữ ký thật → server đóng X
là "bị từ chối"; gửi thêm một tin rác id khác để xóa `idCuoi`; rồi thả X → cửa mở, còn phanhoi `da_mo`
thật bị bỏ qua vì lệnh đã đóng. Còn `nonce_cu` đòi chữ ký đúng, tức đúng tin của server.

Vì sao `chet` đóng lệnh mà **không tự thử lại**: thiết bị trả `nonce_cu` trong hai trường hợp khác hẳn
nhau, và chữ ký phanhoi không phân biệt được:

- X **chưa từng** được làm: nonce đổi vì nhịp 60 s hay vì thiết bị nối lại trước khi X tới;
- X **đã** được làm (chính X tiêu nonce) rồi bị phát lại: kẻ giữ broker chuyển X tới (cửa mở), vứt
  phanhoi `da_mo`, gửi một tin rác id khác để xóa `idCuoi`, rồi phát lại X.

Nếu server tự ký X2 bằng `nonce_moi` khi gặp `nonce_cu`, ở trường hợp sau X2 tới nơi là cửa mở lần hai.
Cả chuỗi nằm gọn trong 10 s chờ nên luật 5 không bắt được, và server chỉ thấy một lần `xong`. Với lệnh
không lũy đẳng còn tệ hơn: `dk_van_tay` bị mở thêm một phiên đăng ký ở cùng ID. Test "kẻ giữ broker vứt
phanhoi da_mo rồi phát lại X" tái hiện kịch bản này. Trường hợp đầu hiếm (lệnh phải bay đúng lúc nonce
đổi), nên bắt người dùng bấm lại không tốn bao nhiêu.

### Tương thích với v1

- **Dashboard đọc được cả hai.** Trường v2 optional trong schema đọc; `laThietBiV2(tt)` = có `nonce`.
  Thiết bị v1 không có nonce, nên server không gửi được lệnh ký cho nó.
- **Thiết bị v1 nhận tin v2** thì bỏ qua trường lạ và làm theo `lenh`, tức là vẫn mở cửa: v1 không
  kiểm gì. Vì vậy không đưa thiết bị v1 (Bài 5, Bài 6, `thiet-bi-gia.py`) lên broker riêng của bản nộp.
  Chúng chỉ chạy trên broker công cộng để học.
- **Thiết bị v2 nhận tin v1** `{id, lenh}` → `sai_dinh_dang` (thiếu `nonce`, `ky`).
- **Bỏ bước publish chuỗi rỗng retained vào `lenh` khi nối.** v1 làm bước này để xóa lệnh lỡ bị giữ
  lại. Ở v2 nó vừa thừa vừa hỏng: thiết bị đổi nonce mỗi lần nối, ngay khi có CONNACK (**trước** khi xét
  tin nào tới), nên lệnh cũ còn treo trên broker (kể cả tin `retained` ai đó cài vào) tới nơi là ra
  `nonce_cu`; còn ACL không cho thiết bị ghi vào `lenh`, nên broker lặng lẽ chặn tin (MQTT 3.1.1 không
  báo lỗi publish).
  Server vẫn **không bao giờ** gửi `lenh` với cờ retained.
- Dashboard trình duyệt không nối broker và không giữ khóa: gửi lệnh qua server (`/api/lenh`, ký bằng
  `taoLenh()`), nhận tin qua SSE. Không còn đường nào gửi lệnh v1 từ giao diện.

### Vector thử

`vector-thu.json` chứa:

- khóa **thử** công khai (byte `00..1f`, không bao giờ dùng cho cửa thật) và K_cua của 2 cửa (tính theo
  `nha` của file);
- 10 lệnh (đủ 8 loại, có 1 cặp cùng `id` + `nonce` nhưng khác cửa), mỗi lệnh kèm chuỗi chuẩn và chữ ký;
- 3 phanhoi;
- 29 ca sai, mỗi ca kèm mã phải ra (`ket_qua`) và id phanhoi phải mang (`id_tra_loi`: `""` khi hỏng ở
  bước 1, `null` khi `trung_id` tức không trả lời, còn lại là id của tin). Firmware tự kiểm phải so cả
  hai: dội nguyên id sai mẫu (vd `"A1B2C3"`) là sai dù mã đúng. Chia ba nhóm:
  - 10 ca cơ bản: chữ ký hỏng, giữ chữ ký nhưng đổi tên lệnh, ký bằng khóa cửa khác, phát lại sau khi
    nonce đổi, bản QoS 1 gửi lại, uid chữ thường, vt = 0, id chữ hoa, thừa trường, lệnh lạ;
  - 6 ca **cố định thứ tự kiểm** (firmware làm sai thứ tự sẽ ra mã khác): chữ ký hỏng **và** nonce cũ →
    `ky_sai` (kiểm chữ ký trước nonce, không thì tin giả bị ghi nhầm là "tin thật bị phát lại"); id trùng
    `idCuoi` nhưng thiếu `ky`, hoặc lệnh lạ → vẫn `trung_id` (xét trùng id trước bộ trường, trước tên
    lệnh); ký bằng K_cua `cua-chinh` của **nhà khác** cùng K_goc → `ky_sai`; `them_the` thiếu `uid`,
    `dk_van_tay` thiếu `vt` → `sai_tham_so` (bước 4 chỉ loại trường lạ, đếm `doc.size()` sẽ ra
    `sai_dinh_dang`);
  - 13 ca **tầng đọc JSON**, chỗ ArduinoJson dễ lệch với `JSON.parse` / `json.loads`: `null`, `[]`, thiếu
    `ky`, `ky` / `nonce` viết hoa, `id` rỗng / dài 24 ký tự, `lenh` là số, `mo` kèm `bat` →
    `sai_dinh_dang`; `vt` là chuỗi `"7"`, `vt` = 7.5, `bat` = 1, uid 7 byte → `sai_tham_so`.
- 10 **tin thô** (`tin_tho`): chuỗi payload đúng từng byte, cho những ca mà đọc xong thành object là đã
  mất dấu vết. Thiết bị phải đọc chuỗi bằng bộ đọc của mình (bước 1 của "Thứ tự kiểm") rồi mới kiểm:
  - 2 ca `hop_le`: đúng nguyên chuỗi server gửi; có dấu cách, xuống dòng CRLF, tab và escape `\u006f`
    trong giá trị (bộ đọc phải nhận);
  - `vt` viết `7.0`, `7e0`, `70e-1`, chữ ký vẫn đúng → `sai_tham_so` (số thực);
  - khóa trùng `id`, khóa trùng `lenh`, khóa trùng trong object lồng nhau, `NaN`, JSON hỏng (dấu phẩy
    cuối) → `sai_dinh_dang` với id `""`.

`JSON.parse` không phân biệt được `7.0` với `7`, và lấy khóa sau khi trùng; `json.loads` thì trả `7.0`
là `float` (nhưng mặc định cũng lấy khóa sau, và nhận `NaN`), ArduinoJson cũng lưu `7.0` dạng số thực.
Vì vậy bộ kiểm Python đọc bằng `doc_tin_lenh()` (`object_pairs_hook` + `parse_constant`), còn TS đọc
bằng `docTinLenh()` (`JSON.parse` với `context.source` của Node ≥ 21, cộng quét khóa trùng). Test TS
kiểm thêm rằng nếu thiết bị giả đọc bằng `JSON.parse` trần thì 6 trên 10 ca ra kết quả khác vector.
Đây chỉ là chuyện tin đổi được hình thức mà vẫn đúng chữ ký (giá trị đã ký vẫn là `7`), không mở cửa
trái phép được, nhưng hai cài đặt phải trả cùng một kết quả cho cùng một tin.

File được sinh bằng `tao-vector-thu.py` (Python `hmac`) và kiểm lại bằng `../dashboard/tests/ky-lenh.test.ts`
(Node `crypto`). Hai cài đặt viết độc lập và phải khớp từng byte. K_cua, chữ ký lệnh `mo` và chữ ký
phanhoi đầu tiên còn được đối chiếu thêm bằng `openssl dgst -sha256 -mac HMAC` (OpenSSL 3.0.13 trong
WSL). Firmware bản nộp dùng file này cho lệnh Serial tự kiểm.

```bash
python tao-vector-thu.py --kiem     # kiểm file hiện có bằng bộ kiểm Python
python tao-vector-thu.py            # sinh lại (chỉ khi đổi ca thử) — nhớ chạy lại npm test
cd ../dashboard && npm test         # kiểm bằng bộ ký TS
```

### Đã làm tới đâu

| Phần                                                                                                             | Trạng thái                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hợp đồng Zod, bộ ký / kiểm TS, vector thử, test                                                                  | **xong** (`hop-dong.ts`, `may-chu/ky-lenh.ts`, `tests/ky-lenh.test.ts`)                                                                                                                                                                                                                                                                          |
| Luật kết luận phanhoi, sổ nonce (luật 2, 8, 9), khóa một tiến trình ký (luật 10), đọc K_goc từ file, đọc tin thô | **xong** (`ketLuanPhanHoi`, `NHAN_KET_LUAN`, `nhoNonceDaKy`, `giuQuyenKy`, `docKGoc`, `docTinLenh`, `toiNhipDoiNonce` trong `ky-lenh.ts`, có test)                                                                                                                                                                                               |
| Server ký lệnh (`/api/lenh`), luật phía server                                                                   | **xong** (`may-chu/gui-lenh.ts`: `giuQuyenKy` lúc bật + `conGiu()` trước mỗi lần ký, sổ nonce mỗi cửa, 100 s chờ sau khi khởi động, chỉ lấy `nonce_moi` từ phanhoi của lệnh đang chờ, báo động `qua_tuoi`, cảnh báo lệnh bị trễ; test `tests/gui-lenh.test.ts`, `tests/may-chu.test.ts`; bằng chứng `../bao-mat/bang-chung/server-kiem-tra.txt`) |
| Thiết bị giả bản TS (dùng `kiemLenhTho`, `toiNhipDoiNonce`, `taoPhanHoi`)                                        | **xong** (`may-chu/thiet-bi-gia/luat-cua.ts` hàm thuần + `chay.ts` I/O, chạy từ tab Thiết bị giả; test `tests/luat-cua.test.ts`, `tests/thiet-bi-gia.test.ts`)                                                                                                                                                                                   |
| Firmware bản nộp (`../firmware-ban-nop/`)                                                                        | **xong trên Velxio** (`sketch.ino`, `fw` = `nop-2.2`): phiên sạch, 3 lúc đổi nonce, bước 4 không đếm `doc.size()`, `tukiem` 52/52 (gồm 10 `tin_tho`), đầu-cuối 18/18 (`thu-dau-cuoi.ts`), nhịp nonce không bị `trangthai` dời, watchdog 10 s; bằng chứng `../bao-mat/bang-chung/firmware-velxio.txt`. Chưa nạp mạch thật (linh kiện chưa về)     |
| Dashboard trình duyệt                                                                                            | **xong**: không nối broker, không giữ khóa; nhận dữ liệu qua SSE `/api/su-kien`, gửi lệnh qua `/api/lenh` (server ký)                                                                                                                                                                                                                            |
| `thiet-bi-gia.py`, Bài 5, Bài 6                                                                                  | giữ nguyên v1 (bài học, không bảo mật)                                                                                                                                                                                                                                                                                                           |

## Bảo mật bản nộp — trạng thái

Thay cho mục cũ "Khi làm bản thật — chưa làm":

1. **Broker riêng** có tài khoản, **TLS** (cổng 8883) và **ACL** — thư mục `../broker/`, **xong**
   (`kiem-tra-broker.sh` 36/36 ca, bằng chứng `../bao-mat/bang-chung/broker-kiem-tra.txt`). Mosquitto chạy bằng `docker run`, `allow_anonymous false`. ACL:
   thiết bị chỉ được ghi `ketnoi/trangthai/nhatky/canhbao/phanhoi` của chính nó và đọc `lenh` của chính
   nó; server thì ngược lại. Lớp này chặn kịch bản A.
2. **Ký mọi lệnh**: phần giao thức **đã xong** (mục "Giao thức v2" ở trên). Dùng HMAC + nonce do thiết
   bị phát, thay cho ý cũ "thêm `t` + chữ ký": không phụ thuộc NTP, không cần bộ đếm NVS. Lớp này chặn
   kịch bản B. Server, thiết bị giả TS và firmware bản nộp đều đã chạy theo giao thức này (bảng "Đã làm
   tới đâu").
3. **Lưu nhật ký lâu dài**: đã có máy ghi SQLite (`../dashboard/may-chu/`). Bản thật đặt nó trên máy
   luôn bật cạnh broker.
4. QoS 1 khi gửi từ ESP32: đổi sang client `esp-mqtt` có sẵn trong ESP-IDF (có outbox) — chưa làm.
   Hiện bù bằng hàng đợi trong ESP32 + `stt`.
