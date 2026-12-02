# Cài đồ án khóa cửa trên máy thành viên

Trang này dành cho bạn trong nhóm vừa nhận thư mục `khoa-cua/` (file zip). Làm từ trên xuống một lần; xong thì
mỗi lần dùng chỉ cần bấm đúp icon **Khoa Cua**.

## Trong zip có gì, không có gì

Có: toàn bộ code (firmware ESP32, broker MQTT, web app, bài học Bài 1–6, chip mô phỏng RC522 / AS608), tài liệu,
báo cáo, slide, bằng chứng kiểm thử.

**Không có** (cố ý) — mỗi máy tự sinh ra lần đầu chạy:

| Thứ                                                   | Vì sao không gửi                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| `bi-mat/` (mật khẩu broker, khóa HMAC, chứng chỉ TLS) | bí mật — **mỗi máy một bộ riêng, không chép qua lại giữa các máy** |
| `dashboard/node_modules/`                             | tự tải bằng `npm install` (launcher tự làm)                        |
| `Khoa-Cua.exe`                                        | tự build bằng `tao-shortcut.bat`                                   |
| `dashboard/du-lieu/` (nhật ký SQLite, mật khẩu web)   | dữ liệu riêng của từng máy                                         |

Hệ quả: máy ai thì broker, mật khẩu và khóa của người đó. Firmware nạp từ máy A chỉ nói chuyện được với broker
của máy A. Khi có mạch thật, nhóm chọn **một máy làm máy demo** và nạp ESP32 bằng cấu hình của máy đó.

## Cần chuẩn bị

- Windows 10/11 64-bit, bật ảo hóa trong BIOS (thường đã bật sẵn).
- Ổ C còn trống **≥ 15 GB** (riêng Velxio ≈ 7,1 GB), RAM ≥ 8 GB.
- Mạng Internet cho lần cài đầu (Docker, Velxio, `npm install`, thư viện Arduino).
- Giải nén zip vào đường dẫn **không dấu, không khoảng trắng**, ví dụ `C:\dev\khoa-cua`.

## Bước 1 — WSL Ubuntu

PowerShell **Run as administrator**:

```powershell
wsl --install -d Ubuntu
```

Khởi động lại máy nếu được hỏi, mở Ubuntu, đặt tên người dùng + mật khẩu Linux. Kiểm tra:

```powershell
wsl -l -v
```

Phải có một dòng tên **đúng chữ `Ubuntu`** (launcher gọi `wsl -d Ubuntu`). Máy của nhóm trưởng chạy Ubuntu 24.04.

Trong Ubuntu, xem `/etc/wsl.conf` có `systemd=true` chưa (để Docker tự bật cùng WSL):

```bash
cat /etc/wsl.conf
```

Chưa có thì thêm rồi chạy `wsl --shutdown` ở PowerShell:

```bash
printf '[boot]\nsystemd=true\n' | sudo tee -a /etc/wsl.conf
```

## Bước 2 — Giữ WSL không tự tắt (bắt buộc)

Tạo file `%USERPROFILE%\.wslconfig` (ví dụ `C:\Users\<tên bạn>\.wslconfig`), nội dung:

```ini
[general]
instanceIdleTimeout=-1

[wsl2]
vmIdleTimeout=-1
```

rồi chạy `wsl --shutdown`. Thiếu file này thì WSL tự tắt sau khi app mở và kéo Velxio + broker chết theo mà không báo
gì (chi tiết: `launcher/README.md`, mục "Máy mới").

## Bước 3 — Docker trong Ubuntu

Theo trang chính thức <https://docs.docker.com/engine/install/ubuntu/> (mục "Install using the convenience
script"; tra ngày 20/10/2026). Trong cửa sổ Ubuntu:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
```

Đóng Ubuntu, `wsl --shutdown`, mở lại Ubuntu rồi thử:

```bash
docker run --rm hello-world
```

Không dùng Docker Desktop cũng được — các script chạy `docker` bên trong Ubuntu.

## Bước 4 — Velxio (mô phỏng ESP32), tải ≈ 7 GB

Trong Ubuntu (dán nguyên khối). Lệnh ghim **đúng bản Velxio nhóm đã thử** (mã `sha256` bên dưới), vì các bản vá
trong `wokwi/` viết cho bản đó; bản `master` mới hơn có thể khác:

```bash
docker run -d --name velxio --restart unless-stopped -p 127.0.0.1:3080:80 \
  -v velxio-arduino-libs:/root/.arduino15 -v velxio-arduino-user-libs:/root/Arduino \
  -v velxio-ccache:/var/cache/ccache -v velxio-build:/var/lib/velxio-build -v velxio-data:/app/data \
  ghcr.io/davidmonterocrespo24/velxio@sha256:716b273338c98304297fd8443058a1555354abab4e36510ddc7c780b3b378667
```

Nếu báo không tìm thấy bản đó (`manifest unknown`) thì thay dòng cuối bằng
`ghcr.io/davidmonterocrespo24/velxio:master` và báo nhóm trưởng (bản mới có thể cần sửa script).

Chú ý `-p 127.0.0.1:3080:80`: Velxio không có đăng nhập nên chỉ được mở cho chính máy mình.

## Bước 5 — Node.js, Python, trình duyệt (phía Windows)

- **Node.js ≥ 22.5** (bản LTS ở <https://nodejs.org>; server dùng `node:sqlite` có từ 22.5). Máy nhóm trưởng: 24.13.
- **Python 3** cho Windows (<https://www.python.org>, tick "Add to PATH"). Chỉ dùng thư viện chuẩn, không cài gói.
- Chrome hoặc Edge.

## Bước 6 — Tạo icon và chạy lần đầu

1. Bấm đúp `tao-shortcut.bat` trong thư mục `khoa-cua` → build `Khoa-Cua.exe` và tạo icon **Khoa Cua** ở Desktop
   - Start Menu.
2. Bấm đúp icon **Khoa Cua**. Lần đầu lâu hơn (vài phút): `npm install`, build web, broker tự **sinh chứng chỉ TLS
   - tài khoản + khóa HMAC riêng của máy bạn** vào `bi-mat/`.
3. App mở ra màn hình **"Tạo mật khẩu quản trị"** (≥ 10 ký tự) — mật khẩu web của riêng máy bạn.

Tắt hết: bấm đúp `tat-khoa-cua.bat`. Lỗi gì thì xem log ở `%TEMP%\khoa-cua\` (`wsl.log`, `npm-install.log`,
`build.log`, `preview.log`) và bảng lỗi trong `launcher/README.md`.

## Bước 7 — Chạy firmware trên Velxio (tab Mô phỏng)

Firmware cần file cấu hình sinh từ `bi-mat/` của chính máy bạn (có sau bước 6):

```powershell
cd firmware-ban-nop
python tao-cau-hinh.py
```

Tạo zip cho Velxio (ra thư mục tạm, không để trong thư mục dự án):

```powershell
cd ..\wokwi
python sang-velxio.py ..\firmware-ban-nop --ra "$env:TEMP\khoa-cua-demo"
```

Rồi trong app: tab **Mô phỏng** → File → Import project → chọn zip vừa tạo → Run. Thứ tự bấm chi tiết và cách gỡ
khi nút "chết" nằm ở `bao-cao/kich-ban-demo.md`, bước 6. Lần Import đầu Velxio hỏi cài thư viện
Arduino → bấm **Install** (cần mạng). Không có Velxio vẫn thử được app bằng tab **Thiết bị giả**.

Zip Velxio của bản nộp chứa mật khẩu + khóa của máy bạn: **đừng gửi file `*.velxio.zip` cho ai**.

## Kiểm tra cài đúng chưa (tùy chọn)

```powershell
cd dashboard
npm test
```

Phải ra toàn bộ test đạt (máy nhóm trưởng: 162/162).

## Học từ đâu

Không cần đọc hết code (≈ 60.000 dòng, phần lớn là công cụ mô phỏng, test, script sinh báo cáo). Phần cần hiểu:

1. `wokwi/` Bài 1 → Bài 6, theo thứ tự (mỗi bài thêm một thứ: relay → RFID → vân tay → tổng hợp → MQTT → màn TFT).
2. `firmware-ban-nop/README.md` rồi `sketch.ino` — Bài 6 cộng phần bảo mật.
3. `mqtt/README.md` (giao thức, nhất là "Giao thức v2": ký HMAC + nonce) và `broker/README.md` (TLS, tài khoản, ACL).
4. `bao-mat/README.md` — phần ăn điểm nhất.
5. Web app: biết mỗi tab làm gì; về code chỉ cần `dashboard/may-chu/ky-lenh.ts`, `cong-mqtt.ts`, `dang-nhap.ts`,
   `gac-api.ts`.

Bỏ qua được: `chip-tu-viet/`, `wokwi/*.py` (công cụ Velxio), `dashboard/tests/`, `kiem-thu/`, `bao-cao/word/`,
`bao-cao/slide/`, `launcher/`.

`HANDOFF.md` là ghi chép kỹ thuật chi tiết (các "bẫy" đã gặp) — đọc khi gặp lỗi lạ, không cần đọc để học.
