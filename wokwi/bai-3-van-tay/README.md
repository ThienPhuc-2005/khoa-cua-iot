# Bài 3 — Vân tay mở cửa

Giữ khung Bài 2 (nút Exit, relay, còi), thay RC522 bằng cảm biến vân tay **AS608** nối
**Serial2**: TX cảm biến → GPIO16 (RX2), RX cảm biến → GPIO17 (TX2). Dây TX/RX **đấu chéo**.

**Chỉ chạy trên Velxio** (Wokwi không có AS608): `python ../sang-velxio.py bai-3-van-tay` rồi
Import file `bai-3-van-tay.velxio.zip`. Cảm biến giả lập ở `../../chip-tu-viet/as608/`.

## Thử

1. Chạy → Serial in `Cam bien van tay OK: suc chua 300, dang luu 1 mau`.
2. Bấm **NGON 1** → `Van tay ID 1 (do tin cay 150)`, `[MO] Van tay hop le`, 4 giây sau tự khóa.
3. Bấm **NGON 2** → `[TU CHOI] Van tay khong co trong kho`.
4. Gõ `dk 2` vào ô gửi của Serial Monitor, Enter. Trong **10 giây**: bấm NGON 2, đợi nó tự nhấc
   (khoảng 2 giây), bấm NGON 2 lần nữa → `[DK] Xong! Da luu vao ID 2`.
5. Bấm NGON 2 → giờ mở được cửa.
6. Gõ `ds` (đếm mẫu), `xoa 2` (xóa ID 2).

## Đọc code — 4 ý chính

- **Phải chỉ rõ chân Serial2**: `Serial2.begin(57600, SERIAL_8N1, 16, 17)` trước `van_tay.begin()`.
  ESP32 core 3.x đổi chân mặc định của Serial2 thành RX=4, TX=25 (core 2.x là 16/17) — gọi
  `van_tay.begin()` trần thì mạch thật đấu 16/17 sẽ im lặng, còn chân 25 (còi) bị chiếm làm TX.
  Velxio che mất lỗi này (nó gắn cảm biến vào UART2 bất kể chân), Bài 4 mới lộ ra.
- **Thư viện lo gói tin**, code chỉ gọi hàm theo thứ tự: `getImage()` (chụp) →
  `image2Tz(1)` (ảnh → đặc trưng) → `fingerSearch()` (tìm trong kho) → đọc `fingerID`,
  `confidence`. Mỗi hàm gửi một gói `EF 01 ...` và chờ gói trả lời.
- **Quét không chặn chương trình**: chỉ hỏi cảm biến mỗi 100 ms (`CHU_KY_QUET`), và sau khi xử lý
  một ngón thì chờ ngón được nhấc ra (`choNhacNgon`) — không thì một lần đặt tay sẽ mở cửa liên tục.
- **Đăng ký thì có chặn** (`while` + `delay` trong `choCamBien`): chấp nhận được vì đây là chế độ
  quản trị, và code khóa cửa trước khi vào chế độ này.

## Tự làm

1. Chỉ cho mở cửa khi `confidence >= 100`; thấp hơn thì coi như từ chối.
2. Đăng ký mà quét 2 lần 2 ngón khác nhau (NGON 2 rồi NGON 1) → xem thông báo gì, vì sao.
3. Đổi lệnh `dk` để chỉ chạy khi vừa quét đúng một vân tay "quản trị" (ID 1) trong 10 giây trước.

## Mạch thật

AS608 cấp **3.3V** (đọc kỹ trên module; R307 cần 5V). Nếu Serial báo
`KHONG thay cam bien van tay`: 9/10 lần là đấu TX–TX thay vì TX–RX.
