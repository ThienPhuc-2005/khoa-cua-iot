# Bài 5 — Bài 4 + MQTT: khóa cửa thành thiết bị IoT

Mạch y hệt Bài 4. Firmware thêm WiFi + MQTT:

- Mỗi lần **mở / từ chối / quản trị** → 1 tin JSON lên topic `nhatky`.
- Sự kiện đáng lo (**khóa tạm, khởi động lại, thêm/xóa thẻ, thẻ master**) → thêm 1 bản lên `canhbao`.
- `trangthai` (cửa mở/khóa, chế độ, số lần sai...) gửi lại mỗi khi có gì đổi, **giữ lại** trên broker.
- `ketnoi` = `online` / `offline` — `offline` là **di chúc (LWT)**: ESP32 rớt mạng đột ngột thì broker tự đăng.
- Nhận **lệnh từ xa** ở `lenh` (`mo`, `trang_thai`, `huy_khoa_tam`) → trả lời ở `phanhoi`.

Thiết kế topic + định dạng tin (hợp đồng với dashboard): **[`../../mqtt/README.md`](../../mqtt/README.md)**.

**Chỉ chạy trên Velxio** (có AS608): `python ../sang-velxio.py bai-5-mqtt` → Import
`bai-5-mqtt.velxio.zip`. Thư viện mới: `PubSubClient`, `ArduinoJson` (Velxio hỏi cài khi Import).

## Thử (đã chạy thật trên Velxio + broker HiveMQ công cộng, 2026-10-01)

Mở một cửa sổ nghe trước:

```bash
python ../../mqtt/nghe.py
```

| Làm                                  | `nghe.py` in ra                                                        |
| ------------------------------------ | ---------------------------------------------------------------------- |
| ▶ Run                                | `[ketnoi] online` · `!! #1.1 khoi_dong he_thong Bat dien` · trạng thái |
| **EXIT**                             | `#1.2 mo nut Nut Exit ben trong` + trạng thái `cua: mo` rồi `khoa`     |
| **DAT THE 2**                        | `#1.3 tu_choi the DE:AD:BE:EF ... (sai 1)`                             |
| **DAT THE 1** rồi **DAT THE 2**      | `!! quan_tri` · `!! them_the DE:AD:BE:EF`                              |
| **DAT THE 2** / **NGON 1**           | `mo the DE:AD:BE:EF` / `mo van_tay 1`                                  |
| **NGON 2** năm lần                   | `tu_choi ... (sai 1..5)` · `!! khoa_tam ... khoa 30 giay`              |
| `python nghe.py --lenh huy_khoa_tam` | `<- phanhoi {ok: True, 'Da huy khoa tam'}` · `het_khoa_tam tu_xa`      |
| `python nghe.py --lenh mo`           | `mo tu_xa <id>` · cửa mở 4 s                                           |
| ⏹ Stop                               | `[ketnoi] offline` (di chúc, broker tự đăng)                           |

**Xem trên dashboard** (`../../dashboard`, `npm run dev` → http://localhost:5320): đã chạy cùng lúc
2026-10-01 — ESP32 mô phỏng hiện Online (IP `192.168.4.15` của Velxio, fw `bai5-1.0`), đủ nhật ký
từ thẻ/vân tay/Exit, đếm ngược khóa tạm; nút **Hủy khóa tạm** và **Mở cửa** trên web làm ESP32 in
`[LENH] ...` → `[MO] Mo tu xa (MQTT)`; bấm ⏹ Stop thì dashboard báo Offline sau ~1 s.

Đã thử thêm: trỏ broker vào IP không tồn tại → tác vụ mạng kẹt 3–5 s mỗi lần thử nối, nhưng
nút Exit vẫn mở trong ~0,2 s cả 6 lần bấm.

Tin `khoi_dong` có `"t": null` vì lúc bật chưa có giờ NTP — tin được xếp hàng và gửi khi nối được.
Các tin sau có `t` (giây Unix UTC).

## Đọc code — 5 ý chính

- **Cửa không bao giờ chờ mạng.** WiFi + MQTT nằm trong tác vụ FreeRTOS `tacVuMang`. `loop()` chỉ
  gọi `xepHang()` (bỏ tin vào hàng đợi, không chờ) rồi đi tiếp. `mqtt.connect()` có thể chặn vài
  giây khi broker không trả lời — nếu nằm trong `loop()`, người bên trong bấm Exit lúc đó không ra được.
- **Hai hàng đợi FreeRTOS là cửa duy nhất giữa 2 tác vụ.** `hangGui`: loop → mạng (30 tin, cũng là
  bộ đệm khi mất mạng, đầy thì bỏ tin cũ nhất). `hangLenh`: mạng → loop. Lệnh `mo` từ xa do
  `loop()` làm, nên chỉ một tác vụ đụng chân relay và biến trạng thái — khỏi cần khóa (mutex).
- **Xem trước rồi mới lấy ra**: tác vụ mạng `xQueuePeek` → `publish` thành công → mới
  `xQueueReceive`. Rớt mạng giữa chừng thì tin vẫn nằm trong hàng, nối lại gửi tiếp.
- **Ghi nhật ký ở đúng chỗ đã có luật**: `moThanhCong()` / `ghiNhanSai()` của Bài 4 nhận thêm `cach`
  và `ma` rồi gọi `ghiNhatKy()`. Thẻ và vân tay không phải tự lo gửi gì.
- **Trạng thái là "ảnh chụp"**: `guiTrangThaiNeuDoi()` cuối `loop()` so với lần gửi trước, đổi thì
  gửi lại cả ảnh — không phải rải lệnh gửi khắp code.

## Bẫy đã gặp

- **Velxio chỉ đổi WiFi sang mạng ảo của nó khi thấy `#define ...SSID... "..."`, biến tên đúng
  `ssid`, hoặc chuỗi viết thẳng trong `WiFi.begin("...")`.** Viết `const char* WIFI_TEN = "..."` thì
  ESP32 quét mãi không thấy mạng (Serial chỉ ra `W (...) periph_ctrl: phy module clock bits...`).
- Lệnh gửi kiểu **retained** lên `lenh` sẽ mở cửa mỗi lần ESP32 nối lại → lúc nối, ESP32 đăng chuỗi
  rỗng (retained) lên `lenh` để xóa; và bỏ qua lệnh trùng `id` với lệnh trước.
- (Tìm ra khi rà code, bản `bai5-1.1`) **Client ID chỉ lấy MAC** thì mọi ESP32 trên Velxio trùng ID —
  2 người cùng chạy mô phỏng sẽ đá nhau khỏi broker liên tục → ID thêm `esp_random()`.
- (Rà code, `bai5-1.1`) **Lệnh mở cửa không có hạn**: `loop()` bận (`dk` vân tay) thì lệnh nằm chờ,
  dashboard đã báo "không trả lời", người dùng bấm lại → lát sau cửa mở 2 lần không ai coi. Giờ lệnh
  quá 8 s bị bỏ (`Lenh qua han`).
- (Rà code, `bai5-1.1`) **Vứt tin cũ khi hàng đầy tranh chấp với tác vụ mạng**: tác vụ mạng đang gửi tin
  A thì `loop()` vứt A, tác vụ mạng lấy nhầm B ra → B mất. Giờ mỗi tin có số `so`, vứt/lấy giữ mutex
  `khoaHang` (vài micro giây, không giữ khi gửi mạng), chỉ lấy ra nếu đầu hàng vẫn đúng tin vừa gửi.
- (Phòng trước, chưa gặp) `PubSubClient` mặc định bộ đệm 256 byte cho cả topic lẫn nội dung — tin
  dài hơn thì `publish()` chỉ trả `false`, không in lỗi. Tin `trangthai` đã ~240 byte → đặt
  `mqtt.setBufferSize(512)`.

## Hạn chế nên ghi vào báo cáo

- Broker công cộng, không mật khẩu: **ai biết tên topic là mở được cửa**. Bản thật: broker riêng +
  tài khoản + TLS + ACL, lệnh `mo` có chữ ký HMAC (xem mục cuối `mqtt/README.md`).
- ESP32 gửi QoS 0 (giới hạn của PubSubClient); hàng đợi 30 tin chỉ nằm trong RAM — mất điện là mất
  các tin chưa gửi. Dashboard phát hiện thiếu tin nhờ `stt` nhảy cóc.
- Đăng ký vân tay (`dk <id>`) vẫn chặn `loop()` tối đa 30 s như Bài 4.

## Tự làm

1. Thêm lệnh từ xa `them_the` với `ma` = UID → thêm thẻ không cần thẻ master.
2. Thêm sự kiện `cua_mo_lau` vào `canhbao` khi có cảm biến cửa (công tắc từ) báo cửa mở quá 30 giây.
3. Đổi `GOC_TOPIC` thành chuỗi riêng của nhóm, sửa `GOC` trong `nghe.py` cho khớp.
