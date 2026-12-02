# Ảnh giao diện cho báo cáo và slide

Chụp lại ngày 02/12/2026 từ app thật chuẩn **Home Assistant Lovelace Sections** (nền sáng mặc định): server độc lập
`chay-doc-lap.ts` cổng 5320 (bản build hiện tại, chạy trên bản sao tạm dữ liệu để giữ nguyên tài khoản thật của máy),
broker `khoacua-broker` (TLS 8883), cửa `cua-chinh` là firmware bản nộp **`nop-2.4`** chạy trên Velxio và `cua-gia` là
thiết bị giả TS **`gia-ts-2.4`** (cả hai ký HMAC-SHA256 dữ liệu đi lên). Trình duyệt dùng để chụp là Chromium headless
của Playwright (không mở cửa sổ). Phiên đăng nhập lấy qua API rồi cắm cookie, nên không ảnh nào có mật khẩu.

Riêng 3 ảnh Velxio trong iframe (`03-mo-phong.png`, `04-mo-phong-demo.png`, `04-mo-phong-demo-1024.png`) giữ nguyên từ
đợt chụp 12–13/10/2026 để giữ ảnh mạch TFT `"DANG MO"` trên canvas Velxio.

Ảnh 1920×1080 dùng cho báo cáo và slide 16:9. Ảnh có đuôi `-1024` chụp ở 1024×768 để kiểm hiển thị trên máy chiếu 4:3.

| Ảnh                            | Nội dung                                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-dang-nhap.png`             | Màn đăng nhập chuẩn Home Assistant: chọn vai trò Quản trị / Chỉ xem, ô mật khẩu trống (hỗ trợ bước 2 TOTP 2FA khi quản trị đã bật).                                                          |
| `02-dieu-khien.png`            | Trang Cửa (sau khi hết 100 s chờ khởi động luật 8): thẻ `cua-chinh` (`nop-2.4` trên Velxio) và `cua-gia` (`gia-ts-2.4`) đều trực tuyến, nút Mở cửa sẵn sàng, Truy cập nhanh và Hoạt động gần đây. |
| `02-dieu-khien-dang-mo.png`    | Trang Cửa ngay sau lệnh mở có ký `POST /api/lenh` tới `cua-chinh`: thẻ `Cửa chính` đổi xanh "Đang mở · Mở cửa: Đã mở cửa", dòng "Mở từ xa (lệnh ký)" hiện trên cùng Hoạt động gần đây.       |
| `02-dieu-khien-1024.png`       | Trang Cửa ở cỡ 1024×768.                                                                                                                                                                      |
| `03-mo-phong.png`              | Bố cục Mô phỏng đầy đủ (Velxio chạy firmware bản nộp: code, mạch ESP32 + RC522 + AS608 + relay + TFT "DANG MO", Serial).                                                                      |
| `04-mo-phong-demo.png`         | Bố cục Demo chia đôi với mạch Velxio TFT "DANG MO" bên trái (nguồn ảnh `bia-mach` cho bìa slide và Hình 6.3 của báo cáo).                                                                     |
| `04-mo-phong-demo-1024.png`    | Bố cục Demo ở 1024×768 (13/10): Velxio 2 thẻ Code / Circuit (SPICE 28 nets) kèm ô cửa và nhật ký `cua-chinh`.                                                                                 |
| `05-thiet-bi-gia.png`          | Phân khu Thiết bị giả (chuyển 1 bấm trong mục Mô phỏng): PID tiến trình con, trạng thái `gia-ts-2.4`, nút thao tác tại cửa và nhật ký tiến trình.                                            |
| `06-thong-ke.png`              | Thống kê & Bất thường (sub-view trong Bảo mật) của cửa mẫu `cua-mau` (**dữ liệu mô phỏng** 295 lượt, gắn nhãn `Mô phỏng · 295 lượt` và `MÔ PHỎNG` trên biểu đồ): 5 ô KPI, lượt mở theo giờ, phương thức mở, diễn biến theo ngày. |
| `07-thong-ke-bieu-do.png`      | Phần dưới trang Thống kê `cua-mau`: nhận xét phân tích theo luật cố định, tỷ lệ trực tuyến, thẻ dùng nhiều nhất, thẻ lạ bị từ chối.                                                           |
| `08-thong-ke-du-lieu-that.png` | Thống kê "Tất cả cửa" chỉ tính **dữ liệu thật** (bỏ 295 sự kiện mô phỏng, có nút `Xem dữ liệu mẫu (295)`).                                                                                    |
| `09-nguoi-dung.png`            | Trang Thẻ & Người dùng: Danh bạ định danh (trái, tên lưu ở server) và Ghi xuống thiết bị (phải: thêm / xóa thẻ, đăng ký / xóa vân tay, bật / tắt 2 lớp bằng lệnh có ký).                      |
| `10-bao-mat.png`               | Trang Bảo mật: 6 thẻ lớp bảo vệ đều Đạt (gồm **Ký hai chiều HMAC-SHA256**), khung Sự kiện bị chặn & Cảnh báo (thấy cảnh báo `tin_di_len_thieu_ky` v2.4 chặn gói giữ lại cũ không chữ ký).    |
| `10-bao-mat-1024.png`          | Trang Bảo mật ở cỡ 1024×768.                                                                                                                                                                  |
| `11-bao-mat-tan-cong.png`      | Trang Bảo mật ở thẻ `Từ chối`: các phản hồi từ chối có **Chữ ký đúng** (`Chữ ký sai`, `Nonce đã đổi`, `Tin lệnh sai định dạng`) khi firmware và thiết bị giả chặn tấn công mô hình B.        |
| `12-tai-lieu.png`              | Đường trang `#tai-lieu` hiển thị README của đồ án ngay trong ứng dụng.                                                                                                                        |
| `13-cai-dat.png`               | Trang Cài đặt → Kết nối & Cửa: broker riêng TLS 8883, mã nhà, ô cấu hình `Origin từ xa HTTPS` cho VPS và danh sách cửa.                                                                       |
| `13-cai-dat-2fa.png`           | Trang Cài đặt → Mật khẩu & Quyền: khối **Xác thực 2 bước (2FA — TOTP)** (tạo mã QR nội bộ), đổi mật khẩu quản trị, tài khoản chỉ xem và thông báo trình duyệt.                               |
| `14-khoa-tam.png`              | Trang Cửa khi vừa khóa tạm sau 5 lần quẹt thẻ lạ: thẻ `Cửa giả` đổi đỏ `Khóa tạm · 30s` kèm nút `Hủy khóa`, 5 dòng `Từ chối` + `Khóa tạm` trong hoạt động gần đây và toast cảnh báo góc phải. |

## Kiểm lộ bí mật

Trước mỗi lần chụp, script gom toàn bộ chữ hiển thị và giá trị các ô nhập trên trang rồi đối chiếu với mật khẩu web,
mật khẩu MQTT của tất cả tài khoản, `K_goc`, `PRIVATE KEY`, `MQTT_MAT_KHAU`, `K_CUA[32]`. Có chuỗi trùng thì dừng và
không ghi ảnh. Mọi ảnh đều vượt qua kiểm tra với 0 phát hiện.
