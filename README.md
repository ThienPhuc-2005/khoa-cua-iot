# Hệ thống khóa cửa thông minh tích hợp vân tay, RFID và bảo mật MQTT

## Tổng quan kiến trúc

- **Thiết bị (ESP32):** đầu đọc thẻ RFID `RC522` (SPI), cảm biến vân tay quang học `AS608` (UART2), màn hình TFT `ST7735` 1.8" (bản mô phỏng Velxio dùng `ILI9341`), chốt khóa điều khiển qua `Relay`, còi báo, nút `Exit` ngắt phần cứng.
- **Giao thức & bảo mật (v2.4):**
  - MQTT riêng qua **TLS 1.2** (`Mosquitto`, cổng `8883`, CA riêng, phân quyền ACL theo `%u`, tắt truy cập ẩn danh).
  - Mọi lệnh điều khiển từ xa và bản tin từ thiết bị đi lên đều ký **HMAC-SHA256** bằng khóa riêng từng cửa `K_cua = HMAC-SHA256(K_goc, "cua|<nha>|<cua>")` kèm **nonce 64-bit dùng một lần** (so sánh thời gian hằng định, chống phát lại).
  - Khóa tạm tăng dần (`30s → 60s → 5 phút`, lưu NVS), xác thực 2 lớp (thẻ + vân tay, đóng an toàn khi mất cảm biến), watchdog phần cứng TWDT `10s` bảo vệ kẹt relay, hàng đợi + vòng đệm gửi bù khi rớt mạng.
- **Web Dashboard & Server (`dashboard/`):** giao diện React/TypeScript + cổng dịch vụ Node/TypeScript (SSE thời gian thực, ghi nhận SQLite, thống kê phát hiện bất thường theo điểm z-score, đăng nhập có khóa chống dò và TOTP 2FA, quản lý thẻ/vân tay/thiết bị, nhúng trình mô phỏng Velxio).

## Cấu trúc thư mục

| Thư mục / Tệp | Nội dung |
|---|---|
| `firmware-ban-nop/` | Firmware ESP32 bản nộp (`sketch.ino`, `tao-cau-hinh.py`, 52 vector tự kiểm `vector-nhung.h`) |
| `dashboard/` | Web quản lý, cổng MQTT + ký lệnh v2.4, bộ ghi SQLite và 178 bài kiểm thử tự động |
| `broker/` | Cấu hình Mosquitto TLS 1.2, ACL và script tạo CA / chứng chỉ / tài khoản cục bộ |
| `mqtt/` | Đặc tả giao thức MQTT v2.4 và bộ 52 vector thử chuẩn (`vector-thu.json`) |
| `chip-tu-viet/` | Chip giả lập `rc522` và `as608` (C + JSON) dùng cho mô phỏng Velxio |
| `wokwi/` | Các bài mô phỏng từng bước (Bài 1 → Bài 6) và script đóng gói sang Velxio |
| `lap-mach/` | Sơ đồ nối chân phần cứng thật, sơ đồ nguồn và danh sách kiểm tra lắp mạch |
| `bao-mat/` | Phân tích mối đe dọa (STRIDE / OWASP IoT) và bằng chứng kiểm thử bảo mật |
| `kiem-thu/` | Kịch bản kiểm thử hệ thống đầu–cuối (`thu-he-thong.mjs`) |
| `trien-khai-vps/` | Cấu hình Nginx, systemd và script triển khai lên VPS HTTPS + MQTTS |
| `bao-cao/` | Báo cáo đồ án (`Bao-cao-do-an-khoa-cua.docx` / `.pdf`), slide bảo vệ (`Slide-bao-ve.pptx`), phân công nhóm |
| `CAI-DAT-MAY-THANH-VIEN.md` | Hướng dẫn cài đặt chạy cục bộ trên máy thành viên |

## Chạy nhanh kiểm thử & giao diện cục bộ

```bash
cd dashboard
npm install
npm test        # chạy toàn bộ 178 test (ký lệnh, chống phát lại, đăng nhập, TOTP, thống kê, API)
npm run build   # biên dịch bản sản phẩm
```

Chạy đầy đủ cả broker TLS riêng + web cục bộ: xem [CAI-DAT-MAY-THANH-VIEN.md](CAI-DAT-MAY-THANH-VIEN.md).
Nạp firmware cho mạch ESP32 thật: xem [firmware-ban-nop/README.md](firmware-ban-nop/README.md) (mục *Nạp mạch thật*).

## Bảo mật khóa trong kho mã nguồn

Kho mã nguồn này **không chứa bất kỳ khóa riêng, mật khẩu hay tệp cấu hình bí mật nào** (`bi-mat/`, `**/cau-hinh.h`, `*.khoa`, `khoa-hmac.txt`, `tai-khoan.json`, `dashboard/du-lieu/` đều được `.gitignore` loại trừ). Khi chạy cục bộ, `broker/chay-broker.sh` tự sinh bộ CA và khóa mới riêng cho máy đó.