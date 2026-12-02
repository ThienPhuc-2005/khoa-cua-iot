# Triển khai điều khiển từ xa 24/7 trên VPS (tự chủ 100%, không bên thứ 3)

Thư mục này chứa cấu hình triển khai hệ thống **Khóa Cửa IoT** lên VPS Ubuntu 24.04 (tối ưu cho máy
1 GB RAM + 2 GB swap như Oracle Cloud Free Tier AMD — dùng Mosquitto bản gốc + server Node độc lập chạy `dist/`
tĩnh + Velxio ESP32 trần không Docker).

## Kiến trúc trên VPS (`khoa.thienphuc.tech`)

```
 Điện thoại 4G / Laptop ngoài nhà
        │  HTTPS + WSS (TLS 1.3, Let's Encrypt)
        ▼
  Nginx (:443) ──► /           : Node server độc lập (127.0.0.1:5320, KHOA_CUA_VELXIO_URL=/editor/)
               └─► /editor/, /api/compile*, /api/simulation/ws/
                   (auth_request /api/auth-velxio, chỉ quản trị)
                   ──► uvicorn Velxio ESP32 (127.0.0.1:8001, user velxio, không Docker)
                           │  QEMU SLiRP -> mqtts://192.168.4.2:8883 (TLS 1.2 + CA riêng)
                           ▼
                Mosquitto bản gốc (:8883 TLS-only, cấm ẩn danh, ACL %u; 1883 tắt hẳn)
                           ▲  mqtts://khoa.thienphuc.tech:8883 (ESP32 mạch thật ngoài Internet)
```

- **Luật 10 (một tiến trình ký duy nhất):** VPS tự sinh bộ bí mật riêng ở `/etc/khoacua/bi-mat/`
  (`ca.crt`, `server.crt`, `khoa-hmac.txt`, `tai-khoan.json`). Không chép `khoa-hmac.txt` từ laptop
  lên VPS để tránh hai server ký song song.
- **Tách quyền tối thiểu cho Velxio:** `khoacua-velxio.service` chạy dưới user `velxio` riêng biệt
  (không đọc được `/etc/khoacua/bi-mat/` hay `/var/lib/khoacua/`), chỉ nghe `127.0.0.1:8001`, mọi route
  `/editor/`, `/api/compile*`, `/api/simulation/ws/` đều qua Nginx `auth_request /_auth_velxio` (yêu cầu
  phiên `quan_tri` trên `khoa.thienphuc.tech`). Asset tĩnh của dashboard đặt tại `/khoa-assets/` để không
  đụng `/assets/` của Velxio.
- **Velxio ESP32 không Docker (~2,5 GB):** chỉ mang `libqemu-xtensa.so` + ROM ESP32 + FastAPI + giao diện
  tĩnh (`/opt/velxio/`) cùng `esp-idf-v5`, `arduino-esp32-3`, `xtensa-esp-elf` và `wasi-sdk` (bỏ toàn bộ
  `riscv32`, `avr`, `rp2040`, `gdb` và Docker). Biên dịch ấm mất ~49–54 s; chạy đủ cả firmware C++ và
  2 custom chip WASM (`rc522`, `as608`).
- **Tường lửa tối thiểu:** chỉ mở `22` (SSH), `80/443` (Nginx + Certbot), `8883` (MQTT TLS cho ESP32);
  cổng `5320` và `8001` chỉ nghe `127.0.0.1`, không mở `1883`.
- **Bảo vệ tầng web:** cookie phiên tự gắn cờ `Secure` + `HttpOnly` + `SameSite=Strict`; lớp gác
  `gac-api.ts` chỉ cho phép đúng `https://khoa.thienphuc.tech`; `ipCua()` đọc `X-Real-IP` từ Nginx
  loopback để khóa sai 5 lần theo từng IP ngoài; hỗ trợ xác thực 2 bước **2FA (TOTP — RFC 6238)**.

## Các tệp

| Tệp | Tác dụng |
| --- | --- |
| `cai-dat-vps.sh` | Cài Mosquitto + Node 22 + sinh CA/tài khoản/ACL + bật systemd + cấu hình Nginx |
| `nginx-khoa.conf` | Reverse proxy cho `khoa.thienphuc.tech` (dashboard + `/editor/` & Velxio WS sau `auth_request`) |
| `khoacua-web.service` | Service `systemd` chạy `may-chu/chay-doc-lap.ts` dưới user `khoacua` |
| `khoacua-velxio.service` | Service `systemd` chạy Velxio ESP32 (`run-velxio.sh`) dưới user `velxio` với `MemoryMax=1800M` |
| `run-velxio.sh` | Thiết lập env `IDF_PATH`, `WASI_SDK`, `QEMU_ESP32_LIB`, `VELXIO_NINJA_JOBS=2` và chạy `uvicorn` |

## Cách dùng Velxio trên web từ xa (`https://khoa.thienphuc.tech`)

1. Đăng nhập bằng tài khoản **quản trị** (tài khoản chỉ xem không mở được Velxio).
2. Vào tab **Mô phỏng** (giống hệt bản `Khoa-Cua.exe`, đủ 3 chế độ `Velxio chia đôi | Velxio đầy đủ | Thiết bị giả`).
3. Trong khung Velxio chọn **File → Import project** và nạp file `khoa-cua/bi-mat/ban-nop-vps.zip` (đã cấu
   hình sẵn `CA` + `K_cua` của VPS và trỏ `192.168.4.2:8883`), bấm **Run** (chỉ 1 người chạy `cua-chinh` cùng lúc).

## Nạp ESP32 thật nối lên VPS

1. Mở cổng TCP `8883` trong **Oracle Cloud Security List** (Ingress Rule: Source `0.0.0.0/0`, TCP Dest Port `8883`).
2. Chép `/etc/khoacua/bi-mat/ca.crt`, `tai-khoan.json`, `khoa-hmac.txt` (chỉ khi tạo `cau-hinh.h`, xong xóa bản tạm) hoặc chạy `tao-cau-hinh.py --may khoa.thienphuc.tech` ngay trên VPS để sinh `cau-hinh.h` cho `cua-chinh`, rồi nạp bằng Arduino IDE (core ESP32 3.x).
