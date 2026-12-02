# Broker MQTT riêng — Mosquitto + TLS + tài khoản + ACL

Đây là phần **P2 "Dịch vụ MQTT có xác thực"** của đồ án. Nó thay broker công cộng `broker.hivemq.com`
(ai cũng đọc/ghi được, không mã hóa) bằng broker của nhóm, chạy ngay trên laptop và không cần Internet:

- **Eclipse Mosquitto 2.0.22** (mã mở) chạy trong Docker của WSL;
- **TLS 1.2+** dùng chứng chỉ ECDSA P-256 do CA riêng của nhóm ký;
- **mỗi thành phần một tài khoản**, mật khẩu ngẫu nhiên, và **ACL theo tài khoản**: mỗi cửa chỉ đụng
  được nhánh topic của chính nó.

Bộ test âm `kiem-tra-broker.sh` (36 ca) và `kiem-tra-windows.py` (9 ca) kiểm từng lớp bảo vệ trên và
in bằng chứng. Kết quả lần chạy gần nhất nằm trong `../bao-mat/bang-chung/broker-kiem-tra.txt`
(12/10/2026, cấu hình bản nộp: 36/36 PASS trong WSL + 9/9 PASS từ Windows; chế độ demo cũng 36/36).

Cấu hình bản nộp (vòng sửa 1, 12/10/2026): broker **chỉ có một cổng, 8883 (TLS)** — listener 1883 không TLS đã
tắt; tài khoản thử `ke-tan-cong` **không có**, chỉ bật cho buổi demo bằng `DEMO_TAN_CONG=1` (mục "Tài khoản và
ACL").

## Kiến trúc

```
 Windows                                   WSL 2 (Ubuntu) - Docker
 ───────                                   ────────────────────────────────────────────────────────────
 server Node (tài khoản may-chu) ─┐        mạng docker "khoacua" 10.89.0.0/24 (subnet cố định)
 nghe.py, kiem-tra-windows.py ────┤        ┌───────────────────────────────┐
                                  │ mqtts  │ khoacua-broker   10.89.0.10   │
            127.0.0.1:8883 ───────┴──────► │   :8883  MQTT + TLS 1.2+      │ ◄── mqtts ── velxio 10.89.0.20
     (WSL chuyển 127.0.0.1:8883            │   (cổng duy nhất; 1883 đã tắt)│                  ESP32 ảo (QEMU)
      của WSL sang Windows, chỉ IPv4)      │                               │                  đi ra từ container
                                           └───────────────────────────────┘
 trình duyệt ◄── SSE ── server Node        volume khoacua-broker-cauhinh : conf, acl, passwd, chứng chỉ + khóa server
 (trình duyệt KHÔNG nối broker)            volume khoacua-broker-dulieu  : tin giữ lại, phiên (persistence)
```

| Địa chỉ                                   | Giao thức              | Ai tới được                    | Dùng cho                                                                             |
| ----------------------------------------- | ---------------------- | ------------------------------ | ------------------------------------------------------------------------------------ |
| `127.0.0.1:8883` (Windows và WSL)         | MQTT qua TLS 1.2 / 1.3 | chỉ chính máy này (loopback)   | server Node, `nghe.py`, kiểm thử                                                     |
| `10.89.0.10:8883` / `khoacua-broker:8883` | MQTT qua TLS 1.2 / 1.3 | container trong mạng `khoacua` | ESP32 ảo trong Velxio (mặc định)                                                     |
| `10.89.0.10:1883`                         | **đã tắt** (bản nộp)   | không ai                       | từng là dự phòng nếu TLS trên QEMU không chạy; TLS chạy 22/22 lần nên gỡ (rủi ro 19) |
| WebSocket                                 | **không mở**           | —                              | trình duyệt nhận dữ liệu qua SSE của server                                          |

Client phía Windows phải dùng **`127.0.0.1`**, không dùng `localhost`: `localhost` trên Windows thường ra
IPv6 `::1` trước, mà WSL chỉ chuyển cổng IPv4.

## Cách chạy

Mọi script chạy **trong WSL** (cần `docker`, `openssl` 3, `python3` — Ubuntu 24.04 có sẵn).

```bash
# Từ Git Bash trên Windows
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash chay-broker.sh
# Từ cmd / PowerShell
wsl -d Ubuntu --cd C:\dev\iot-hoc\khoa-cua\broker -- bash chay-broker.sh
# Đang ở trong WSL
bash /mnt/c/dev/iot-hoc/khoa-cua/broker/chay-broker.sh
```

`chay-broker.sh` chạy lại bao nhiêu lần cũng được:

1. Chưa có chứng chỉ thì gọi `tao-chung-chi.sh`. Chưa có tài khoản thì gọi `tao-tai-khoan.sh`.
2. Tạo mạng docker `khoacua` (10.89.0.0/24, IP động chỉ cấp từ `.128` trở lên để không đụng IP cố định).
3. Sinh `acl` từ `acl.mau` theo mã nhà. Chép conf + acl + passwd + chứng chỉ vào volume, `chown` cho
   uid 1883 (user `mosquitto`), đặt quyền 600/640. Không gắn thẳng từ `/mnt/c`, vì ổ Windows qua 9p
   không giữ quyền file: mọi file hiện 777, `chmod` vô tác dụng.
4. Tính dấu vân tay (SHA-256) của mọi file + tham số chạy:
   - không đổi → giữ nguyên container đang chạy;
   - có đổi → tạo lại container (dừng êm để Mosquitto kịp lưu dữ liệu);
   - không để lại volume vô danh: container gắn tmpfs vào `/mosquitto/log` (image khai báo `VOLUME` ở
     đó, log đã ra stdout), mọi lệnh xóa container đều kèm `-v`. Hai volume có tên thì luôn giữ.
5. Có container `velxio` thì nối nó vào mạng `khoacua` ở IP `10.89.0.20`.

Container chạy với `--restart unless-stopped`. WSL bật systemd nên Docker tự chạy khi WSL khởi động,
và broker tự lên theo.

| Lệnh                               | Việc                                                        |
| ---------------------------------- | ----------------------------------------------------------- |
| `bash chay-broker.sh`              | bật / cập nhật                                              |
| `bash chay-broker.sh --trang-thai` | xem trạng thái, cổng, IP                                    |
| `bash chay-broker.sh --tat`        | dừng + xóa container (volume, chứng chỉ, tài khoản vẫn giữ) |
| `bash chay-broker.sh --lam-moi`    | tạo lại container dù cấu hình không đổi                     |
| `docker logs -f khoacua-broker`    | xem nhật ký broker trực tiếp                                |

Đổi mã nhà (mặc định `nhom3-a7f2`): `NHA=ma-khac bash tao-tai-khoan.sh` rồi `bash chay-broker.sh`.

## Tài khoản và ACL

`tao-tai-khoan.sh` sinh mật khẩu ngẫu nhiên 32 ký tự (`A-Z a-z 0-9 - _`, khoảng 192 bit) cho từng tài
khoản và lưu vào `../bi-mat/tai-khoan.json` (bị `.gitignore`). Bản băm cho Mosquitto
(PBKDF2-SHA512, `$7$`) được sinh bằng `mosquitto_passwd -U` chạy trong image. Mật khẩu đi vào qua stdin,
không nằm trên dòng lệnh. Lý do dùng image: cả Windows lẫn WSL đều không cài sẵn công cụ mosquitto.

| Tài khoản     | Vai trò                           | Được GHI                                                            | Được ĐỌC                                            |
| ------------- | --------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| `cua-chinh`   | thiết bị (ESP32 thật / Velxio)    | `khoacua/<nha>/cua-chinh/{ketnoi,trangthai,nhatky,canhbao,phanhoi}` | `khoacua/<nha>/cua-chinh/lenh`                      |
| `cua-sau`     | thiết bị (cửa thứ hai, test ACL)  | như trên, nhánh `cua-sau`                                           | `khoacua/<nha>/cua-sau/lenh`                        |
| `cua-gia`     | thiết bị giả trong server         | như trên, nhánh `cua-gia`                                           | `khoacua/<nha>/cua-gia/lenh`                        |
| `may-chu`     | cổng server: máy ghi + ký lệnh    | `khoacua/<nha>/+/lenh`                                              | `khoacua/<nha>/#`                                   |
| `ke-tan-cong` | thử "mô hình B", **chỉ khi demo** | `khoacua/<nha>/+/lenh`                                              | `khoacua/<nha>/+/trangthai`, `khoacua/<nha>/+/lenh` |

Cách viết trong `acl.mau`:

- **Mặc định là cấm**: cái gì không liệt kê thì không được. Ẩn danh bị chặn ngay lúc CONNECT
  (`allow_anonymous false`).
- Thiết bị dùng **`pattern ... %u`**: tên tài khoản chính là tên cửa. Thêm cửa mới không phải sửa ACL,
  chỉ cần thêm tài khoản: `bash tao-tai-khoan.sh cua-ben` → `bash chay-broker.sh`.
- `pattern` áp cho mọi tài khoản. Vì vậy `may-chu` và `ke-tan-cong` có thêm dòng **`topic deny`** cho
  nhánh mang tên chính chúng: không ai giả được một "cửa" tên `may-chu` (TC11, TC13).
  Dòng `deny` của Mosquitto thắng mọi dòng cho phép.
- Không ai đọc/ghi được ngoài `khoacua/<nha>/`, kể cả `$SYS` (TC10, TC20).
- Di chúc (LWT) cũng bị ACL kiểm lúc broker phát. Thiết bị không thể đặt di chúc "offline" giả cho
  cửa khác (TC21).
- **`ke-tan-cong` cố ý được đọc trạng thái và đọc/ghi lệnh — nhưng chỉ khi bật chế độ demo.** Đây là kẻ tấn
  công đã vào được broker (lộ tài khoản, broker bị chiếm). Broker không chặn được kẻ này (TC17, TC18 chế độ
  demo). Tài khoản này dùng để chứng minh rằng lớp **HMAC + nonce** trên thiết bị vẫn chặn được lệnh giả và lệnh
  phát lại. Cấu hình bản nộp không có nó (quyền tối thiểu):

  ```bash
  DEMO_TAN_CONG=1 bash chay-broker.sh   # trước buổi demo / trước thu-dau-cuoi.ts: tạo tài khoản + bật 2 dòng ACL
  DEMO_TAN_CONG=0 bash chay-broker.sh   # ngay sau buổi demo: gỡ (tai-khoan.json, passwd, 2 dòng ACL), CONNACK 5
  ```

  Hai dòng quyền của nó trong `acl.mau` mang tiền tố `#DEMO_TAN_CONG#` (chế độ demo bỏ tiền tố, bản nộp xóa
  dòng); `user ke-tan-cong` + `topic deny` luôn giữ. Lựa chọn nhớ ở `bi-mat/demo-tan-cong.txt`, nên launcher
  (gọi `chay-broker.sh` không cờ) không lật ngầm.

Ai dùng tài khoản nào:

- firmware cửa chính dùng `cua-chinh` (chép vào `cau-hinh.h`, file bị `.gitignore`);
- server dashboard dùng `may-chu`;
- thiết bị giả dùng `cua-gia`;
- script kẻ tấn công (`../kiem-thu/tan-cong-b.mjs`, `../firmware-ban-nop/thu-dau-cuoi.ts`) dùng `ke-tan-cong` khi bật chế độ demo
  (app cố ý không có nút "thử tấn công").

Cấu trúc `tai-khoan.json` (giá trị thật chỉ có trong file):

```json
{
  "nha": "nhom3-a7f2",
  "broker": { "tls_tu_windows_va_wsl": "mqtts://127.0.0.1:8883", "...": "..." },
  "tai_khoan": {
    "cua-chinh": {
      "mat_khau": "<32 ký tự>",
      "vai_tro": "thiet-bi",
      "mo_ta": "..."
    },
    "may-chu": {
      "mat_khau": "<32 ký tự>",
      "vai_tro": "may-chu",
      "mo_ta": "..."
    }
  }
}
```

Chạy lại `tao-tai-khoan.sh` thì **giữ mật khẩu cũ**, chỉ thêm tài khoản còn thiếu. Nếu danh sách
tài khoản không đổi (so bằng dấu vân tay trong `bi-mat/passwd.dau`), script cũng không băm lại `passwd`,
nên `chay-broker.sh` không phải tạo lại container. Muốn đổi hết thì
chạy `--doi-mat-khau`, rồi nạp lại firmware và server. Script cũng tạo **K_goc** HMAC 32 byte
(`../bi-mat/khoa-hmac.txt`, 64 ký tự hex) nếu chưa có, và **không bao giờ ghi đè** file này.

## Chứng chỉ

`tao-chung-chi.sh` (OpenSSL 3, chạy trong WSL) tạo:

| File (trong `../bi-mat/`)   | Là gì                               | Đi đâu                                                      |
| --------------------------- | ----------------------------------- | ----------------------------------------------------------- |
| `ca.crt`                    | chứng chỉ CA của nhóm (ECDSA P-256) | **mọi client** dùng để kiểm broker (ESP32, server, nghe.py) |
| `ca.khoa`                   | khóa riêng của CA                   | chỉ dùng để ký lại chứng chỉ server. **Không vào volume**   |
| `server.crt`, `server.khoa` | chứng chỉ + khóa riêng của broker   | chép vào volume (khóa: 600, chủ uid 1883)                   |

Chứng chỉ server có SAN = `IP:10.89.0.10, IP:127.0.0.1, DNS:localhost, DNS:khoacua-broker`, với
`keyUsage = digitalSignature` và `extendedKeyUsage = serverAuth`. ESP32 (`ssl_client` của
arduino-esp32) kiểm tên bằng đúng chuỗi IP mà sketch dùng, nên SAN phải có `IP:10.89.0.10`.

<!-- het-han:dau (tao-chung-chi.sh tự ghi phần này) -->

| Chứng chỉ                    | Hết hạn        | Ghi chú                                                                                                                         |
| ---------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| CA (`bi-mat/ca.crt`)         | **08/10/2036** | ECDSA P-256, 10 năm. SHA-256: `50:F8:13:64:78:F7:1C:A2:11:0E:96:71:2C:50:04:BB:0E:62:43:6C:46:3B:2E:52:69:9A:A8:27:42:84:75:D6` |
| Server (`bi-mat/server.crt`) | **10/10/2031** | ECDSA P-256, 5 năm, tạo 11/10/2026. SAN: `IP Address:10.89.0.10, IP Address:127.0.0.1, DNS:localhost, DNS:khoacua-broker`       |

<!-- het-han:cuoi -->

- `bash tao-chung-chi.sh`: có rồi thì giữ. Chỉ tạo lại chứng chỉ server nếu SAN đổi hoặc không khớp CA.
- `bash tao-chung-chi.sh --lam-lai`: tạo lại chứng chỉ server, **CA giữ nguyên** nên client không phải đổi gì.
- `bash tao-chung-chi.sh --lam-lai-ca`: tạo lại cả CA. Mọi client phải chép lại `ca.crt`, firmware phải nạp lại.
- Cho ESP32 thật nối qua LAN: `THEM_SAN="IP:192.168.1.50" bash tao-chung-chi.sh`, rồi chạy lại `chay-broker.sh`.
  Cổng 8883 mặc định chỉ mở trên loopback. Mở ra LAN cần `netsh portproxy` hoặc WSL `mirrored`.
  Đó là thay đổi cài đặt hệ thống, người dùng tự quyết.
- Mbed TLS trong Velxio tắt `MBEDTLS_HAVE_TIME_DATE`, nên ESP32 ảo không kiểm hạn chứng chỉ. Các client
  khác (Python, Node, OpenSSL) có kiểm.

## Kiểm tra

```bash
# 1) Trong mạng docker + từ WSL + từ container Velxio (36 ca, ~40 s)
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash kiem-tra-broker.sh
# 2) Từ Windows: paho + Node mqtt.js, giống server thật (8 ca, ~10 s)
python khoa-cua/broker/kiem-tra-windows.py
```

Ghi bằng chứng (file không chứa mật khẩu):

```bash
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash kiem-tra-broker.sh > khoa-cua/bao-mat/bang-chung/broker-kiem-tra.txt
python khoa-cua/broker/kiem-tra-windows.py >> khoa-cua/bao-mat/bang-chung/broker-kiem-tra.txt
```

| Nhóm ca             | Kiểm cái gì                                                                                                                                                                                            | Bằng chứng                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| TC01–TC06 xác thực  | ẩn danh qua TLS, sai mật khẩu, tài khoản không tồn tại → **CONNACK 135**; đúng mật khẩu → 0; 1883 (ẩn danh và đúng mật khẩu) → **từ chối kết nối**                                                     | mã CONNACK v5 + log `(0, 135)`; `Connection refused`                           |
| TC07–TC13 ACL ghi   | cửa tự ghi lệnh, server giả trạng thái, cửa này ghi cửa kia, ghi sang nhà khác, giả "cửa" tên server; bản nộp: `ke-tan-cong` không đăng nhập được, không còn trong `passwd` / ACL của broker đang chạy | **PUBACK RC 135** + log `Denied PUBLISH`; CONNACK 135; đọc `/mosquitto/config` |
| TC14–TC21 ACL đọc   | cửa đọc lệnh cửa khác, `khoacua/#` không lộ tin, đường hợp lệ hai chiều, chỉ `may-chu` đọc `trangthai` / ghi `lenh` (demo: quyền mô hình B), `$SYS`, di chúc giả                                       | có / không nhận tin, kèm đối chứng                                             |
| TC22–TC29 TLS       | CA khác, tên ngoài SAN, TLS 1.2 / 1.3 được, TLS 1.1 và bộ mã không forward secrecy bị từ chối, **broker giả mạo**                                                                                      | lỗi OpenSSL, `openssl s_client`                                                |
| TC30–TC31 cổng      | chỉ publish `8883 → 127.0.0.1`, trong container chỉ nghe 8883; 1883 và IP eth0 của WSL đều đóng                                                                                                        | `docker port`, `/proc/net/tcp`, thử TCP                                        |
| TC32–TC33 Velxio    | từ container `velxio` tới `10.89.0.10:8883` (TLS + kiểm SAN IP) → CONNACK 0; `:1883` → từ chối kết nối                                                                                                 | gói CONNECT tự dựng bằng Python                                                |
| TC34–TC36 container | uid 1883, không capability, rootfs + config chỉ-đọc, quyền file, log khởi động sạch, log có ghi lần bị chặn                                                                                            | `/proc/1/status`, `stat`, `docker logs`                                        |
| W01–W09 Windows     | paho và Node mqtt.js nối được qua `127.0.0.1:8883`; sai mật khẩu, CA khác, tên ngoài SAN bị từ chối; `127.0.0.1:1883` và IP WSL đóng; Velxio 3080 chỉ mở trên loopback                                 | thông báo lỗi `ssl` / `ReasonCode`, thử TCP                                    |

Lưu ý khi chạy kiểm thử:

- Vài ca gửi tin thử (`kiem-tra-broker ...`, không giữ lại) vào topic thật của `cua-chinh`, `cua-sau`,
  `cua-gia`. Nếu thiết bị hoặc máy ghi đang chạy, chúng sẽ thấy vài tin rác không hợp lệ và phải bỏ qua.
- Các ca dùng client id ngẫu nhiên, nên không đá thiết bị thật ra.

## Vì sao chọn như vậy

- **Mosquitto, không EMQX / HiveMQ CE.**
  - Image chỉ 24 MB, cấu hình bằng một file text, đủ TLS + mật khẩu + ACL.
  - Là broker tham chiếu của Eclipse, chạy tốt với PubSubClient trên ESP32.
  - EMQX mạnh hơn (dashboard, cụm), nhưng nặng hàng trăm MB và thừa cho một nhà ba cửa.
- **Ghim `eclipse-mosquitto:2.0.22`**, không dùng `latest`, để lần nào dựng lại cũng ra đúng bản đã kiểm.
  Digest lúc kiểm: `sha256:199ea8ef2e35ec2b1b37e59cfd1dbae538ed4dfa4a2251a121a52215a6248a21`.
- **ECDSA P-256, TLS 1.2 trở lên.**
  - Khóa và chứng chỉ nhỏ: P-256 an toàn ngang RSA-3072, chứng chỉ server ~770 byte (PEM) so với ~1,2 KB
    của RSA-2048 — nhẹ hơn khi nhúng CA vào firmware và khi gửi qua mạng lúc bắt tay.
  - Mbed TLS của arduino-esp32 có sẵn `ECDHE-ECDSA-AES128-GCM-SHA256`; đây đúng là bộ mã broker chọn
    khi bắt tay TLS 1.2 (TC25).
  - Mbed TLS trong Velxio chỉ có TLS 1.2, nên mức tối thiểu là 1.2.
  - Bộ mã TLS 1.2 giới hạn ở ECDHE + AES-GCM / ChaCha20: có forward secrecy, lộ khóa server sau này
    cũng không giải mã được gói đã bắt.
- **CA riêng, không dùng chứng chỉ tự ký trần.** Client chỉ tin `ca.crt`. Đổi chứng chỉ server không phải
  nạp lại firmware. Broker giả mạo dùng CA khác bị từ chối ngay (TC29).
- **Tài khoản riêng + ACL theo `%u` (đặc quyền tối thiểu).** Lộ mật khẩu một cửa thì kẻ gian chỉ đụng được
  nhánh của cửa đó: không mở được cửa khác, không giả được nhật ký cửa khác.
- **Không có 1883 (MQTT không TLS).** Bản đầu giữ một listener 1883 trong mạng docker làm đường dự phòng cho
  Velxio nếu TLS trên QEMU hỏng. TLS trên Velxio chạy 22/22 lần và bắt gói cho thấy 1883 lộ tên + mật khẩu + lệnh,
  nên bản nộp tắt hẳn (rủi ro 19, đã xử lý). `broker-thu.sh` thêm lại 1883 vào **bản sao** cấu hình của broker
  thử, chỉ để `bat-goi.sh` có đối chứng.
- **Không WebSocket** (OWASP IoT I3 — dịch vụ mạng không an toàn). Ít cổng hơn, và trình duyệt không bao giờ
  cầm mật khẩu broker: chỉ server Node nối broker, trình duyệt nhận dữ liệu qua SSE.
- **Mạng docker có subnet cố định.** IP broker không đổi, nên SAN và firmware ghi thẳng `10.89.0.10` được.
  `docker0` (172.18.0.1) thì có thể đổi, còn `host.docker.internal` không phân giải được trong Velxio.
- **Container được khóa chặt:**
  - chạy thẳng bằng uid 1883, không qua root;
  - `--cap-drop ALL`, `no-new-privileges`, rootfs chỉ-đọc, config gắn chỉ-đọc;
  - giới hạn 256 MB RAM / 64 tiến trình, `max_packet_size 32768` (chống làm nghẽn);
  - log xoay vòng 10 MB × 3.
- **`log_type all`**: mọi lần bị từ chối đều có dòng log làm bằng chứng. Đổi lại log nhiều, nên có xoay vòng.

## Giới hạn đã biết (ghi vào báo cáo)

1. **`ke-tan-cong` ghi được lệnh khi bật chế độ demo**: cố ý, để thử lớp HMAC + nonce. Cấu hình bản nộp không
   có nó; sau buổi demo phải chạy `DEMO_TAN_CONG=0 bash chay-broker.sh` (kịch bản demo có dòng này). Cờ đó làm
   tự động đúng quy trình gỡ 5 bước cũ ở `../bao-mat/README.md` mục 2: bỏ khỏi `tai-khoan.json`, băm lại
   `passwd`, xóa hai dòng quyền trong ACL nhưng **giữ** `user` + `topic deny`, tạo lại container; mật khẩu cũ ra
   CONNACK 5. Chỉ xóa dòng của nó trong `acl.mau` và `tai-khoan.json` là **chưa đủ** (bản băm còn trong `passwd`,
   mất `topic deny` thì nó giả được "cửa" tên `ke-tan-cong`). Đã thử trên broker thật và trên bản sao
   (`thu-go-ke-tan-cong.sh`): `../bao-mat/bang-chung/go-ke-tan-cong.txt`. `kiem-tra-broker.sh` chạy được ở cả hai
   chế độ (tự nhận theo `tai-khoan.json`).

2. **Client id không gắn với tài khoản** (chưa bật `use_username_as_clientid`). Một tài khoản hợp lệ có thể
   nối bằng đúng client id của thiết bị khác để đá nó ra. Đây là tấn công từ chối dịch vụ, không đọc/ghi
   thêm được gì ngoài ACL. Bật tùy chọn này thì hết lỗ, nhưng mỗi tài khoản chỉ còn một kết nối, và chạy
   kiểm thử sẽ đá thiết bị thật.
3. **Chưa dùng chứng chỉ client (mTLS).** Thiết bị xác thực bằng mật khẩu bên trong TLS. Nâng cấp sau:
   `require_certificate true` + `use_identity_as_username true`, mỗi ESP32 một chứng chỉ.
4. **`mosquitto_passwd` 2.0 băm PBKDF2-SHA512 chỉ 101 vòng.** Bù lại, mật khẩu ngẫu nhiên 192 bit nên dò
   theo từ điển vô ích.
5. **Khóa CA nằm trên ổ Windows** (`bi-mat/`): NTFS qua 9p không có quyền 600 kiểu Linux. Bản thật thì cất
   CA offline (USB), máy chủ chỉ giữ khóa server.
6. ~~1883 tới được từ chính WSL~~ — đã tắt listener 1883 (12/10/2026): từ WSL, từ container trong mạng
   `khoacua` (kể cả Velxio), từ Windows và LAN đều bị từ chối (TC02, TC06, TC31, TC33, W07, W08,
   `../bao-mat/bang-chung/quet-cong.txt`).
7. Firmware / thiết bị giả Bài 5 đăng tin `lenh` rỗng giữ lại khi nối. ACL sẽ lặng lẽ bỏ tin này, vì thiết
   bị không có quyền ghi `lenh`. Bản nộp bỏ hành vi đó (đã có nonce).
8. Không có thu hồi chứng chỉ (CRL/OCSP). Lộ khóa server thì `--lam-lai`; lộ khóa CA thì `--lam-lai-ca`.

## Sự cố thường gặp

| Hiện tượng                                                | Cách xử lý                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Docker daemon chua chay`                                 | gõ `wsl` một lần, hoặc `sudo service docker start` trong WSL                                                                                                                                                                                                                                       |
| Windows không nối được `127.0.0.1:8883`                   | `bash chay-broker.sh --trang-thai`; dùng `127.0.0.1` thay vì `localhost`; WSL phải đang chạy                                                                                                                                                                                                       |
| Velxio không tới broker sau khi tạo lại container velxio  | chạy lại `chay-broker.sh` (nối lại mạng `khoacua`)                                                                                                                                                                                                                                                 |
| `Mang khoacua da co nhung subnet la ...`                  | `docker network rm khoacua` (sau khi `--tat` và tách velxio) rồi chạy lại                                                                                                                                                                                                                          |
| Client báo `certificate verify failed`                    | client đang dùng `ca.crt` cũ (sau `--lam-lai-ca`) → chép lại `bi-mat/ca.crt`                                                                                                                                                                                                                       |
| Client báo hostname / IP mismatch                         | địa chỉ nối không có trong SAN → nối bằng `127.0.0.1` / `10.89.0.10` / `khoacua-broker`, hoặc `THEM_SAN`                                                                                                                                                                                           |
| CONNACK 135                                               | sai tài khoản / mật khẩu, hoặc chưa chạy lại `chay-broker.sh` sau `tao-tai-khoan.sh`                                                                                                                                                                                                               |
| Gửi được nhưng không ai nhận, PUBACK 135                  | ACL chặn: xem `docker logs khoacua-broker \| grep Denied`                                                                                                                                                                                                                                          |
| Lệnh `docker` gõ tay trong WSL chậm 1–4 s                 | WSL nối ~50 thư mục Windows (`/mnt/c/...`) vào PATH, docker CLI dò hết lúc khởi động. Các script ở đây đã tự đặt PATH gọn (mỗi lệnh còn ~20 ms). Gõ tay: `PATH=/usr/sbin:/usr/bin:/sbin:/bin docker ps`                                                                                            |
| `docker volume ls` có nhiều volume tên 64 hex, không dùng | bản script trước 12/10 không xóa volume vô danh (image khai báo `VOLUME /mosquitto/data` và `/mosquitto/log`); các volume đó rỗng. Xem trước: `docker volume ls -qf dangling=true`, rồi `docker volume prune -f` (Docker 29 chỉ xóa volume vô danh không container nào dùng, kể cả của dự án khác) |

## File trong thư mục

| File                    | Việc                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `mosquitto.conf`        | cấu hình broker: 1 listener TLS 8883, xác thực, persistence, log                   |
| `acl.mau`               | ACL mẫu, `{{NHA}}` được thay bằng mã nhà; dòng `#DEMO_TAN_CONG#` chỉ bật khi demo  |
| `chay-broker.sh`        | dựng mạng + volume + container, nối Velxio (chạy lại được)                         |
| `tao-chung-chi.sh`      | CA + chứng chỉ server ECDSA P-256, ghi ngày hết hạn vào README này                 |
| `tao-tai-khoan.sh`      | tài khoản + `passwd` băm + K_goc HMAC                                              |
| `kiem-tra-broker.sh`    | 36 ca test âm trong mạng docker / WSL / Velxio                                     |
| `kiem-tra-windows.py`   | 9 ca từ phía Windows (paho, Node mqtt.js, cổng broker + Velxio)                    |
| `thu-go-ke-tan-cong.sh` | thử bật / gỡ `ke-tan-cong` bằng cờ `DEMO_TAN_CONG` trên bản sao + broker thử riêng |
