# Bài 1 — Nút nhấn mở cửa 4 giây

**Mạch:** nút xanh (D32) → ESP32 → relay (D26) → đèn xanh "MỞ" / đèn đỏ "KHÓA".

Relay có 3 chân ra: `COM` luôn nối với một trong hai —
`NC` (thường đóng) khi relay nghỉ → đèn đỏ sáng; `NO` (thường mở) khi relay hút → đèn xanh sáng.
Chốt khóa thật sẽ nối vào `NO`: chỉ có điện khi relay hút.

## Thử

1. Chạy → đèn đỏ sáng, Serial in `[KHOA] Chot da khoa`.
2. Bấm nút → đèn xanh sáng 4 giây rồi tự về đỏ.
3. Bấm nút lần nữa khi đèn còn xanh → đếm lại 4 giây từ đầu.

## Đọc code — 3 ý chính

- **Không có `delay()` nào.** `loop()` chạy liên tục, mỗi vòng chỉ hỏi "nút vừa nhấn chưa?",
  "hết 4 giây chưa?". Nhờ vậy sau này thêm RFID, vân tay, WiFi vẫn không bị đứng.
- **Chống dội nút:** tiếp điểm cơ khí nảy vài ms khi nhấn. Wokwi cũng giả lập hiện tượng này.
  Hàm `nutVuaNhan()` chỉ tin giá trị đã đứng yên 30 ms, và chỉ báo **một lần** lúc vừa nhấn.
- **Lấy trạng thái nút lúc khởi động làm mốc** (`giaTriOnDinh = digitalRead(...)` trong `setup()`).
  Nếu không, lúc vừa có điện chân nút có thể đọc ra LOW thoáng qua → code tưởng có người nhấn →
  **cửa tự mở mỗi lần mất điện rồi có điện lại**. Lỗi này Velxio bắt được, Wokwi thì không.
- **`pinMode(OUTPUT)` trước rồi mới `digitalWrite`**: ESP32 core 3.x bỏ qua `digitalWrite`
  gọi trước `pinMode` (Serial sẽ báo `IO 26 is not set as GPIO`).

## Tự làm (để chắc là hiểu)

1. Đổi thời gian mở thành 2 giây.
2. Xóa đoạn chống dội, chỉ dùng `if (digitalRead(PIN_NUT) == LOW) moCua();` → bấm thử,
   xem Serial in gì khi giữ nút. Giải thích vì sao.
3. Sửa để nhấn nút khi cửa **đang mở** thì khóa ngay (không chờ hết 4 giây).
