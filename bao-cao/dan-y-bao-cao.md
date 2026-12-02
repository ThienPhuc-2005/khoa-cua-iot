# Dàn ý báo cáo đồ án

> Bố cục báo cáo đồ án môn học theo kiểu chuẩn của đại học Việt Nam, đi đúng quy trình ở slide chương 5 tr.4:
> **lập nhóm → xác định bài toán → phân tích, thiết kế → xây dựng → thuyết trình, báo cáo**. Mỗi mục ghi rõ lấy nội
> dung từ file nào. Chưa có mẫu báo cáo của trường: khi có mẫu thì đổi bìa, lề, cỡ chữ theo mẫu. Bản Word làm ở
> giai đoạn G.

## Quy ước trình bày (dùng tạm khi chưa có mẫu trường)

- Khổ A4; lề trái 3 cm, phải 2 cm, trên 2 cm, dưới 2 cm; Times New Roman 13; giãn dòng 1,3; đánh số trang ở giữa
  chân trang.
- Hình đánh số theo chương: "Hình 3.2. Sơ đồ khối phần cứng"; bảng: "Bảng 4.1. …"; chú thích hình đặt dưới hình,
  chú thích bảng đặt trên bảng. Mỗi hình, bảng lấy từ đâu thì ghi nguồn.
- Hình `kien-truc.svg` và `so-do-noi-day.svg` đặt ở trang in ngang.
- **Không** đưa vào báo cáo: mật khẩu, khóa, nội dung thư mục `bi-mat/`, UID thẻ thật; ảnh chụp có mật khẩu phải
  che. Không chép địa chỉ hay tài khoản máy chủ demo trên slide của thầy.

## Phần đầu

| Mục                  | Nội dung                                                                                                                                                                                                                                                                                                                                                    | Lấy từ         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Bìa                  | TRƯỜNG ĐẠI HỌC CÔNG THƯƠNG TP. HỒ CHÍ MINH — KHOA CÔNG NGHỆ THÔNG TIN; BÁO CÁO ĐỒ ÁN MÔN HỌC INTERNET OF THINGS (IT4735); đề tài: **Hệ thống khóa cửa thông minh dùng vân tay và thẻ RFID trên ESP32, giám sát và điều khiển từ xa qua MQTT có bảo mật**; GVHD: `[ ... ]`; nhóm 3: `[ Họ tên – MSSV ]` × 3; lớp `[ ... ]`; TP. HCM, tháng `[ .. ]` năm 2026 | `phan-cong.md` |
| Lời cảm ơn           | ngắn, nửa trang                                                                                                                                                                                                                                                                                                                                             | nhóm tự viết   |
| Nhận xét của GVHD    | trang để trống                                                                                                                                                                                                                                                                                                                                              |                |
| Mục lục              | tự sinh                                                                                                                                                                                                                                                                                                                                                     |                |
| Danh mục hình        | tự sinh; danh sách dự kiến ở cuối file này                                                                                                                                                                                                                                                                                                                  |                |
| Danh mục bảng        | tự sinh                                                                                                                                                                                                                                                                                                                                                     |                |
| Danh mục từ viết tắt | ACL, CA, CIA, CSDL, FreeRTOS, GPIO, HMAC, IoT, LWT, MQTT, NVS, OTA, OWASP, QoS, RFID, SAN, SPI, SSE, TLS, UART, UID                                                                                                                                                                                                                                         | các README     |

## Chương 1. Đặt vấn đề (3–4 trang) — bước "lập nhóm, xác định bài toán"

| Mục                       | Nội dung                                                                                                                                                               | Lấy từ                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1.1. Bối cảnh             | khóa cơ và chìa dễ mất, dễ sao; nhà thông minh; đề tài thuộc **P2 Smart Home — Door Locks** (ch.5 tr.8–9); thiết bị IoT hay bảo mật kém (ch.4 tr.4)                    | `kien-truc.md` mục 1; slide ch.4 tr.4, ch.5 tr.9      |
| 1.2. Bài toán và mục tiêu | chức năng: mở bằng thẻ, vân tay, nút Exit, từ xa; nhật ký; cảnh báo; quản lý thẻ; thống kê. Phi chức năng: bảo mật theo chương 4, chạy khi mất mạng, khóa khi mất điện | `kien-truc.md` mục 3; `../bao-mat/README.md` mục 0    |
| 1.3. Phạm vi và giới hạn  | mô hình một nhà, vài cửa; chạy trên Velxio (và mạch thật nếu kịp); không dùng cloud, không có app di động                                                              | `kien-truc.md` mục 8; `../bao-mat/README.md` (I6, I7) |
| 1.4. Phương pháp          | học qua dự án (ch.5 tr.3); 7 bài tăng dần (Bài 0 lắp mạch, Bài 1–6) rồi bản nộp; các giai đoạn A–H                                                                     | `../HANDOFF.md`; `../wokwi/README.md`                 |
| 1.5. Tổ chức nhóm         | 3 người, mỗi người một Part                                                                                                                                            | `phan-cong.md` mục 1                                  |
| 1.6. Bố cục báo cáo       | tóm tắt 6 chương                                                                                                                                                       |                                                       |

## Chương 2. Cơ sở lý thuyết và công nghệ (8–10 trang)

| Mục                                 | Nội dung                                                                             | Lấy từ                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| 2.1. IoT và kiến trúc hệ thống IoT  | các tầng thiết bị, mạng, dịch vụ, ứng dụng                                           | slide ch.1, ch.2                                                                        |
| 2.2. ESP32 và FreeRTOS              | tác vụ, hàng đợi, ngắt; các chế độ năng lượng (modem sleep, light sleep, deep sleep) | slide ch.3 tr.8, tr.67; `kien-truc.md` mục 3.1; `phan-cung.md` mục 4.5; datasheet ESP32 |
| 2.3. RFID 13,56 MHz và RC522        | thẻ Mifare, UID, giao tiếp SPI; vì sao UID chép được                                 | `../lap-mach/README.md` bước 5; `../bao-mat/README.md` mục 8; datasheet MFRC522         |
| 2.4. Cảm biến vân tay AS608         | UART 57600, mẫu lưu trong cảm biến, ESP32 chỉ nhận ID                                | `../lap-mach/README.md` bước 6; `../wokwi/bai-3-van-tay/README.md`                      |
| 2.5. MQTT                           | publish / subscribe, topic, QoS, retained, di chúc LWT, keepalive, phiên sạch        | `../mqtt/README.md` (các mục đầu)                                                       |
| 2.6. TLS                            | CA, chứng chỉ, SAN, ECDHE, forward secrecy, TLS 1.2 và 1.3                           | `../broker/README.md` mục "Chứng chỉ", "Vì sao chọn như vậy"                            |
| 2.7. HMAC, nonce, tấn công phát lại | HMAC-SHA256, nonce dùng một lần, so sánh thời gian hằng định                         | `../mqtt/README.md` mục "Giao thức v2"                                                  |
| 2.8. Phần mềm phía máy chủ và web   | Node.js, SQLite, React, SSE, Zod                                                     | `../dashboard/README.md`                                                                |
| 2.9. Công cụ mô phỏng               | Wokwi, Velxio tự host, chip RC522 / AS608 tự viết                                    | `../wokwi/README.md`; `../chip-tu-viet/`                                                |

## Chương 3. Phân tích và thiết kế hệ thống (15–20 trang) — bước "phân tích, thiết kế"

| Mục                               | Nội dung                                                                                                                                                        | Lấy từ                                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 3.1. Yêu cầu                      | bảng yêu cầu chức năng, phi chức năng; tác nhân: người dùng, quản trị, kẻ tấn công                                                                              | `kien-truc.md` mục 3; `../bao-mat/README.md` mục 2                                                                    |
| 3.2. Kiến trúc tổng quan          | Hình kiến trúc 3 phần; bốn dịch vụ của Part 2; các luồng chính; **bảng đối chiếu khuôn ch.5 tr.7 ↔ nhóm làm ↔ lý do**                                           | `kien-truc.md` mục 2–5; `hinh/kien-truc.svg`                                                                          |
| 3.3.1. Phần cứng                  | sơ đồ khối, sơ đồ nối dây, sơ đồ chân, cây nguồn, diode, LM2596, ngân sách dòng, fail-secure, hộp                                                               | `phan-cung.md` mục 1, 3–7; `hinh/so-do-khoi.svg`, `hinh/so-do-noi-day.svg`, `hinh/so-do-nguon.svg`                    |
| 3.3.2. Firmware                   | hai luồng + hai hàng đợi; máy trạng thái cửa (thường / quản trị / khóa tạm); khóa tạm tăng dần 30 s → 60 s → 5 phút; chế độ 2 lớp; nhịp 60 s; kiểm lệnh 10 bước | `kien-truc.md` mục 3.1; `../mqtt/README.md` ("Thứ tự kiểm ở thiết bị", "Nonce"); `../firmware-ban-nop/` (giai đoạn C) |
| 3.3.3. Giao thức MQTT             | cây topic, định dạng tin, QoS; giao thức v2: chuỗi chuẩn đem ký, 3 lúc đổi nonce, `phanhoi` có ký, bảng mã `lydo`                                               | `../mqtt/README.md`; `kien-truc.md` mục 6                                                                             |
| 3.3.4. Máy chủ                    | broker (tài khoản, ACL `%u`, chứng chỉ, mạng docker); máy ghi; bộ ký và **luật phía server** (luật 1–10); các API                                               | `../broker/README.md`; `../mqtt/README.md` mục "Luật phía server"; `../dashboard/README.md`                           |
| 3.3.5. Cơ sở dữ liệu              | bảng `tin`, `nha_ghi`; bảng thêm ở giai đoạn B: `ket_noi`, `phanhoi`, `lenh_gui`, `the_nguoi`, `bao_mat`; câu SQL thống kê                                      | `../dashboard/may-chu/so-ghi.ts`; `phan-cong.md` câu 14                                                               |
| 3.3.6. Web app                    | các tab, luồng đăng nhập, SSE, gửi lệnh                                                                                                                         | `kien-truc.md` mục 3.3; `../dashboard/src/` (giai đoạn D)                                                             |
| 3.4. Lựa chọn thiết bị phần cứng  | BOM có giá và lý do chọn từng món (kể cả món đã cân nhắc rồi bỏ)                                                                                                | `phan-cung.md` mục 2                                                                                                  |
| 3.5. Lựa chọn phần mềm, công nghệ | bảng công nghệ đã chọn và lý do                                                                                                                                 | `kien-truc.md` mục 7                                                                                                  |

## Chương 4. An toàn và bảo mật (8–12 trang)

Chương ăn điểm nhất (thầy dạy bộ môn Mạng và An toàn thông tin). Mỗi bảng đều có cột bằng chứng.

| Mục                                                                             | Lấy từ (`../bao-mat/README.md`) |
| ------------------------------------------------------------------------------- | ------------------------------- |
| 4.1. Bốn vấn đề bảo mật IoT (ch.4 tr.4); tài sản; mô hình kẻ tấn công A / B / C | mục 0 (bảng ch.4 tr.4), 1, 2    |
| 4.2. CIA + Authenticity                                                         | mục 3                           |
| 4.3. Capture / Disrupt / Manipulate                                             | mục 4                           |
| 4.4. Hạ tầng IoT thông dụng (ch.4 tr.7) ↔ hệ thống nhóm; sáu kiểu tấn công      | mục 5                           |
| 4.5. OWASP IoT Top 10 (2014), I1–I10                                            | mục 6                           |
| 4.6. Phép thử kịch bản B                                                        | mục 7                           |
| 4.7. Rủi ro còn lại                                                             | mục 8                           |

## Chương 5. Xây dựng và kiểm thử (10–12 trang) — bước "xây dựng hệ thống"

| Mục                          | Nội dung                                                                                                                                                                                                                                                                               | Lấy từ                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 5.1. Môi trường              | Windows + WSL2 + Docker; Velxio (ESP-IDF 5.5, arduino-esp32 3.3.10); Node, Python; Mosquitto 2.0.22                                                                                                                                                                                    | `../HANDOFF.md`; `../broker/README.md`; `../wokwi/thu-tls/README.md`                          |
| 5.2. Triển khai              | Bài 0–6 → firmware bản nộp; broker; server; web; launcher một cửa sổ                                                                                                                                                                                                                   | README của từng thư mục                                                                       |
| 5.3. Kiểm thử broker         | 36/36 ca trong WSL + 9/9 ca từ Windows (12/10, sau vòng sửa 1)                                                                                                                                                                                                                         | `../bao-mat/bang-chung/broker-kiem-tra.txt`                                                   |
| 5.4. TLS trên ESP32 (Velxio) | 22/22 lần nối; bắt tay ~3,7 s (sketch thử), ~4,9–5,8 s (firmware bản nộp trên Velxio); số ở 80 MHz đo trên ESP32 thật: Velxio không mô phỏng tần số CPU; TLS chiếm ~28,6 KB heap; khứ hồi n = 60: trung vị 25,4 ms, p95 39,2 ms (sketch thử); thử âm 15/15; chạy được khi không có NTP | `../bao-mat/bang-chung/thu-tls-velxio.txt`                                                    |
| 5.5. Kiểm thử giao thức      | số test lấy ở lần chạy `npm test` cuối của giai đoạn F (mốc: 51/51 tại commit 0b46678, giai đoạn A; 150/150 sau vòng sửa 1; 161/161 lúc 23:46 ngày 12/10/2026 sau vòng sửa 2 — báo cáo lấy tự động từ `word/so-lieu-test.json`); 32 test giao thức v2; vector TS / Python khớp từng byte; ảnh chụp                           | `../dashboard/tests/`; `../mqtt/vector-thu.json`; `../bao-mat/bang-chung/server-kiem-tra.txt` |
| 5.6. Kiểm thử hệ thống       | bảng test (Phụ lục A); thử tấn công + ảnh; bắt gói trước / sau TLS; đo trễ lệnh n = 20 với firmware bản nộp (trung vị, p95); thử mất mạng và gửi bù; quét cổng ESP32 — **giai đoạn F**                                                                                                 | `../bao-mat/bang-chung/` (giai đoạn F)                                                        |
| 5.7. Giao diện               | ảnh từng tab ở 1024×768 và 1920×1080; ảnh Velxio + Serial                                                                                                                                                                                                                              | giai đoạn F                                                                                   |
| 5.8. Tự đánh giá theo khuôn  | bảng P1 / P2 / P3: mục nào của khuôn ch.5 tr.7 đã làm, bằng chứng ở đâu                                                                                                                                                                                                                | `kien-truc.md` mục 5, 8                                                                       |

## Chương 6. Kết luận và hướng phát triển (2–3 trang)

| Mục                   | Nội dung                                                                                                                                                                                                                                                                                                              | Lấy từ                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 6.1. Kết quả đạt được | đối chiếu từng mục tiêu ở 1.2                                                                                                                                                                                                                                                                                         | Chương 5                                                                     |
| 6.2. Hạn chế          | rủi ro còn lại (tóm tắt); những gì Velxio che (Serial2, dòng qua relay, sụt áp); máy ghi chỉ ghi khi laptop bật                                                                                                                                                                                                       | `../bao-mat/README.md` mục 8; `phan-cung.md` mục 8; `../dashboard/README.md` |
| 6.3. Hướng phát triển | mạch đục lỗ → PCB KiCad + hộp; thẻ DESFire có xác thực AES; flash encryption + Secure Boot; OTA có ký; Velxio chỉ nghe `127.0.0.1`; ký `nhatky` / `trangthai`; chứng chỉ client (mTLS); máy ghi trên Pi / VPS; client esp-mqtt có QoS 1 và outbox; đăng nhập web hai yếu tố (TOTP); thời hạn lưu dữ liệu; app di động | `phan-cung.md` mục 7; `../bao-mat/README.md` mục 8; `../mqtt/README.md`      |

## Tài liệu tham khảo

Kiểu IEEE; kiểm lại năm, phiên bản khi viết bản chính thức.

1. Bài giảng _Internet of Things_ (IT4735), Khoa Công nghệ Thông tin, Trường Đại học Công Thương TP. HCM — chương 1–5.
2. OWASP, _Internet of Things Top 10_, 2014.
3. OASIS, _MQTT Version 3.1.1_, 2014; _MQTT Version 5.0_, 2019.
4. H. Krawczyk, M. Bellare, R. Canetti, "HMAC: Keyed-Hashing for Message Authentication", RFC 2104, 1997.
5. T. Dierks, E. Rescorla, "The TLS Protocol Version 1.2", RFC 5246, 2008; E. Rescorla, "The TLS Protocol Version 1.3",
   RFC 8446, 2018.
6. Espressif Systems, _ESP32 Series Datasheet_; _ESP-IDF Programming Guide_ (Random Number Generation, Flash Encryption,
   Secure Boot V2).
7. NXP Semiconductors, _MFRC522 — Standard performance MIFARE and NTAG frontend_, datasheet.
8. Texas Instruments, _LM2596 SIMPLE SWITCHER Power Converter_, datasheet.
9. Eclipse Foundation, _Eclipse Mosquitto documentation_ (mosquitto.conf, ACL).
10. SQLite documentation; Node.js documentation (`node:sqlite`, `crypto`).
11. Tài liệu thư viện: PubSubClient, MFRC522, Adafruit Fingerprint Sensor Library, Adafruit ST7735; Velxio, Wokwi.

## Phụ lục

| Phụ lục                  | Nội dung                                                                                                                                                                                           | Lấy từ                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| A. Bảng test             | cột: Mã · Mục đích · Các bước · Kết quả mong đợi · Kết quả thật · Đạt · Bằng chứng. Ca broker giữ mã TC01–TC36, W01–W08 như file bằng chứng; ca hệ thống mới đánh mã **HT01, HT02…** để khỏi trùng | `../bao-mat/bang-chung/broker-kiem-tra.txt`; giai đoạn F |
| B. Bảng đo mạch thật     | **để trống**, điền khi lắp                                                                                                                                                                         | `phan-cung.md` mục 9; `../lap-mach/README.md`            |
| C. Mã nguồn              | cây thư mục `khoa-cua/`; link repo `[ ... ]`; trích đoạn: kiểm lệnh 10 bước, ký / kiểm HMAC, sổ nonce. Không đưa `bi-mat/`, `cau-hinh.h`                                                           | các thư mục trong `khoa-cua/`                            |
| D. Hướng dẫn chạy        | `Khoa-Cua.exe`, broker, Velxio, thiết bị giả                                                                                                                                                       | `../HANDOFF.md`; README từng thư mục                     |
| E. Hợp đồng MQTT rút gọn | cây topic, định dạng tin, bảng mã `lydo`                                                                                                                                                           | `../mqtt/README.md`                                      |
| F. Phân công, đóng góp   | bảng vai, bảng đóng góp có chữ ký                                                                                                                                                                  | `phan-cong.md` mục 1, 5                                  |

## Danh mục hình dự kiến

| Hình | Tên                                                                | Có chưa                                                           |
| ---- | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| 3.1  | Kiến trúc 3 phần                                                   | có: `hinh/kien-truc.svg`                                          |
| 3.2  | Sơ đồ khối phần cứng                                               | có: `hinh/so-do-khoi.svg`                                         |
| 3.3  | Sơ đồ nối dây                                                      | có: `hinh/so-do-noi-day.svg`                                      |
| 3.4  | Cây nguồn và ngân sách dòng                                        | có: `hinh/so-do-nguon.svg`                                        |
| 3.5  | Máy trạng thái cửa (thường / quản trị / khóa tạm)                  | có: `hinh/may-trang-thai.svg`                                     |
| 3.6  | Luồng mở cửa từ web có ký (sơ đồ tuần tự)                          | có: `hinh/luong-mo-tu-xa.svg`                                     |
| 4.1  | Mô hình kẻ tấn công A / B / C                                      | có: `hinh/mo-hinh-tan-cong.svg`                                   |
| 5.x  | Ảnh Velxio + Serial, giao diện từng tab, Wireshark trước / sau TLS | có: `anh/*.png`; bắt gói ở `../bao-mat/bang-chung/bat-goi-*.pcap` |

Bản Word thật (`Bao-cao-do-an-khoa-cua.docx`, sinh bằng `word/`) theo bố cục 8 chương của yêu cầu giai đoạn G
(đặt vấn đề → yêu cầu + kiến trúc → phần cứng → firmware → MQTT + bảo mật → web → kiểm thử → kết luận), nên số
hình / bảng trong bản Word khác số dự kiến ở bảng trên; phần cơ sở lý thuyết của dàn ý này được gộp vào đầu các chương.
