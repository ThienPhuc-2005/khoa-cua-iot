# Đo trễ và thời gian phản ứng của hệ thống (giai đoạn F)

Đo ngày 12/10/2026 trên máy phát triển, cùng buổi với [`bang-test.md`](bang-test.md). Số liệu thô:
`../bao-mat/bang-chung/do-tre-he-thong.json` (từng lần đo) và `he-thong-kiem-thu.json` (HT15–HT18b).

## 1. Trễ "bấm Mở trên web → có phản hồi ký đúng" (n = 20 mỗi thiết bị)

**Đường đo** đúng như nút Mở trên giao diện: `POST /api/lenh {lenh: "mo", cho: true}` → server ký HMAC-SHA256 với
nonce hiện tại → broker TLS `127.0.0.1:8883` → thiết bị kiểm 10 bước, mở cửa, ký `phanhoi` → broker → server kiểm
chữ ký phanhoi, kết luận "xong" → trả HTTP. Script `kiem-thu/do-tre.mjs`:

- `client`: từ lúc gửi POST tới lúc nhận trả lời HTTP (thời gian người bấm chờ);
- `server`: `xongLuc − guiLuc` trong kết quả lệnh (từ lúc server gửi lệnh lên broker tới lúc kiểm xong phanhoi);
- giữa hai lần chờ cửa tự khóa lại (≈ 4 s) rồi nghỉ 0,5 s, như người bấm thật; lần nào không "xong" thì ghi lại
  và không tính (lần này: không có lần nào, 20/20 lần thử đều xong);
- p95 lấy theo hạng gần nhất (phần tử thứ ⌈0,95 × 20⌉ = 19 khi xếp tăng dần).

| Thiết bị                                    | Đo     |  n  |     Trung vị |          p95 |   Min |   Max | Trung bình |
| ------------------------------------------- | ------ | :-: | -----------: | -----------: | ----: | ----: | ---------: |
| `cua-chinh`: firmware `nop-2.2` trên Velxio | client | 20  | **152,5 ms** | **188,4 ms** | 124,0 | 195,8 |      153,0 |
|                                             | server | 20  |        144,5 |        183,0 | 120,0 | 191,0 |      147,7 |
| `cua-gia`: thiết bị giả TS trong server     | client | 20  |  **99,2 ms** | **112,1 ms** |  91,7 | 114,4 |      100,7 |
|                                             | server | 20  |         94,5 |        109,0 |  86,0 | 109,0 |       95,4 |

Mẫu (client, ms, theo thứ tự đo):

- `cua-chinh` (09:07–09:09 UTC): 130 · 195,8 · 124 · 156,9 · 153,1 · 162,6 · 134,9 · 149,1 · 188,4 · 148,6 · 151,9 ·
  156,8 · 159,1 · 154,4 · 146,8 · 157,9 · 151,4 · 175,4 · 127,1 · 135,1
- `cua-gia` (09:05–09:07 UTC): 99,1 · 107,1 · 97,1 · 98,9 · 111,2 · 99,3 · 102,9 · 98,9 · 91,7 · 114,4 · 99,9 · 112,1 ·
  94 · 100,4 · 96,6 · 95,6 · 92,4 · 110,5 · 99,6 · 92,8

Nhận xét:

- Phần trình duyệt ↔ server chỉ chiếm 5–8 ms (client − server). Phần lớn thời gian nằm ở thiết bị: thiết bị giả xử
  lệnh theo nhịp 50 ms (trung bình chờ 25 ms) cộng một vòng TLS; firmware trên Velxio thêm mạng ảo QEMU (slirp) và
  vòng `loop()` của ESP32 giả lập.
- Trễ của firmware **không đại diện cho mạch thật**: Velxio không mô phỏng tần số CPU (chạy như 240 MHz, bản nộp đặt
  80 MHz trên mạch thật) và WiFi ảo không có độ trễ sóng. Số trên ESP32 thật phải đo lại khi linh kiện về (HANDOFF,
  việc tiếp theo 1).
- So với lần đo trực tiếp trước đó (`../bao-mat/bang-chung/firmware-velxio-do-tre.json`, script tự ký nối thẳng broker,
  không qua server): trung vị 191,8 ms, p95 232,6 ms. Lần này qua server lại thấp hơn ≈ 40 ms. Hai lần khác thời
  điểm và tải máy, chưa đủ để kết luận đường nào nhanh hơn; điều chắc chắn là đi qua server (ký, kiểm, SSE, ghi
  SQLite) không làm trễ tăng đáng kể.

## 2. Thời gian phản ứng khi mất kết nối

| Tình huống (mã ca)                                         | Đại lượng                                                  | Đo được                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thiết bị giả chết đột ngột, kill (HT16)                    | ngắt → web thấy `offline` (di chúc)                        | **0,01 s** — socket đóng nên broker phát di chúc ngay                                                                                                                                                                                                    |
| Thiết bị giả `mat_mang` 60 s (HT17)                        | ngắt → `offline`; có mạng → `online`                       | 0,04 s; online lại sau 60,1 s (đúng 60 s đặt), gửi bù 3 tin                                                                                                                                                                                              |
| Velxio mất mạng (ngắt mạng docker) (HT18, HT18b, tập dượt) | ngắt → web thấy `offline`                                  | **45,5–46,2 s** (6 lần) và 30,1 s (1 lần): broker chờ 1,5 × keepalive 30 s kể từ gói **cuối cùng** nhận được, nên tính từ lúc ngắt thì nằm trong 15–45 s tùy gói cuối đi lúc nào (lần 30,1 s: gói cuối là trangthai nhịp 60 s, đi trước lúc ngắt ≈ 18 s) |
|                                                            | ngắt → firmware tự biết (bắt đầu nối lại, TFT MQTT → WIFI) | 35,6 s, ≈ 37 s, ≈ 41 s, 46,0 s (4 lần; hai số ≈ đọc từ dấu giờ Serial). Lần ngắt chỉ 35 s (HT18 lần 1): firmware **chưa** biết gì cho tới khi mạng có lại                                                                                                |
|                                                            | nối mạng lại → `online` (mất mạng 35–67 s)                 | **6,0–7,4 s** (5 lần), gồm bắt tay TLS 4,6–4,9 s; 9,2 s (1 lần: lần thử nối bắt đầu lúc mạng còn đứt, bắt tay kéo dài 16,2 s)                                                                                                                            |
|                                                            | nối mạng lại → `online` (mất mạng 171 s)                   | **37,2 s**: đã lùi tới bậc chờ 32 s (2 → 4 → 9 → 19 → 32 s, mỗi lần thử hỏng mất 18,3–18,6 s chờ TLS)                                                                                                                                                    |
| Firmware khởi động lại (`reset`, HT10)                     | lệnh reset → trangthai mới tới server                      | 13,4 s                                                                                                                                                                                                                                                   |
| Bắt tay TLS của firmware trên Velxio                       | Serial `bat tay TLS`                                       | 4 880 ms lúc boot; 4 639–4 753 ms khi nối lại; 16 210 ms khi lần thử bắt đầu lúc mạng còn đứt                                                                                                                                                            |

Hệ quả cho buổi demo (đã đưa vào `kich-ban-demo.md`, cảnh 5): web báo offline sau ≈ 46 s (có lần sớm hơn, 30 s);
chỉ quẹt thẻ khi TFT đã đổi "MQTT" → "WIFI" (firmware tự biết), quẹt sớm hơn thì sự kiện có thể mất (HT18); nối mạng
lại trong vòng khoảng 1 phút sau khi ngắt thì cửa online lại sau ≈ 6–7 s, để lâu (≥ 2–3 phút) thì có thể chờ thêm
30–60 s vì bậc chờ đã giãn.

## 3. Nhịp sống (heartbeat)

| Thiết bị    | Hai `trangthai` đổi nonce liên tiếp (giờ máy)           | Ghi chú                                                                                                    |
| ----------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `cua-gia`   | 60,0 s                                                  | đồng hồ máy                                                                                                |
| `cua-chinh` | 63,1 s (Serial: 63,0 s giữa hai dòng `[MEM] nhip 60 s`) | đồng hồ ESP32 ảo của Velxio chạy chậm ≈ 5 % so với giờ thật; firmware vẫn đúng 60 s theo `millis()` của nó |

Cùng nguyên nhân, giờ `t` (NTP) của firmware trên Velxio trễ dần so với giờ máy kể từ lúc boot (22 s → 100 s trong
buổi thử) — ảnh hưởng tới giao diện, xem `bang-test.md` lỗi 2 (HT27).
