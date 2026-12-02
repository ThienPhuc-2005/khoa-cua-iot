# Phân công — nhóm 3 người

> Chia việc, chia phần trình bày, phần demo, câu hội đồng hay hỏi kèm gợi ý trả lời, bảng đóng góp. Họ tên và
> MSSV để `[ ... ]`. Chia theo khuôn chương 5 tr.7: mỗi người một Part, đúng cách chấm nhóm.

## 1. Ba vai

| Vai                              | Thành viên               | Phụ trách                                                                                                                                                                                  | Nắm chắc các file                                                                                                   |
| -------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| **TV1 — Part 1: Thiết bị**       | Trần Quốc Huy, `2001221653` (13DHTH03)       | Firmware ESP32 (Bài 1–6, firmware bản nộp: luồng cửa, tác vụ mạng, khóa tạm tăng dần, chế độ 2 lớp); phần cứng (sơ đồ khối, nối dây, nguồn, ngân sách dòng, BOM, hộp); Velxio và mạch thật | `wokwi/`, `firmware-ban-nop/`, `chip-tu-viet/`, `lap-mach/README.md`, `bao-cao/phan-cung.md`                        |
| **TV2 — Part 2: MQTT + bảo mật** | Nguyễn Minh Vũ, `2033230328` (14DHBM04)      | Broker Mosquitto (TLS, tài khoản, ACL); giao thức v2 (HMAC-SHA256 + nonce), luật phía server, máy ghi; kiểm thử bảo mật, bảng CIA, 6 kiểu tấn công, OWASP I1–I10                           | `broker/`, `mqtt/README.md`, `mqtt/vector-thu.json`, `dashboard/may-chu/ky-lenh.ts`, `bao-mat/README.md`            |
| **TV3 — Part 3: Web app**        | Nguyễn Văn Thiên Phúc, `2033230230` (14DHBM04) | Web: đăng nhập, SSE, điều khiển, thống kê và phân tích, quản lý thẻ / vân tay / người dùng; CSDL SQLite và câu SQL; launcher một cửa sổ                                                    | `dashboard/src/`, `dashboard/may-chu/may-ghi.ts`, `dashboard/may-chu/so-ghi.ts`, `launcher/`, `dashboard/README.md` |

Cả ba phải hiểu **kiến trúc tổng thể** (`kien-truc.md`) và **mô hình kẻ tấn công A/B** (`../bao-mat/README.md`
mục 2): hội đồng có thể hỏi bất kỳ ai.

Viết báo cáo (xem `dan-y-bao-cao.md`): TV1 viết Chương 1, mục phần cứng + firmware của Chương 2–3; TV2 viết mục
MQTT / TLS / HMAC của Chương 2, mục giao thức + broker của Chương 3, cả Chương 4; TV3 viết mục web / CSDL của
Chương 2–3 và Chương 5. Chương 6, video dự phòng (chưa quay): cả nhóm. Slide: `Slide-bao-ve.pptx` (22 slide, đã có ghi chú
người nói cho từng slide; sinh lại bằng `slide/`, xem `README.md`).

## 2. Thứ tự trình bày

Khớp `Slide-bao-ve.pptx` (bản 12/10/2026). Khoảng 13 phút nói + 7 phút demo; chỉnh theo thời gian hội đồng cho.
Thời lượng từng slide ghi ở dòng đầu ghi chú người nói ("[TV1 — 40 giây]"); phần "Nói:" vừa đúng thời lượng đó,
phần "Nếu bị hỏi / Thêm" chỉ để tra. Demo kết thúc ở cảnh 6; kết luận chỉ nói một lần ở slide 21 (TV3). CIA +
Authenticity và 6 kiểu tấn công không có slide riêng (đã gói vào slide 10, 12, 13): hội đồng hỏi thì trả lời theo câu 2
ở mục 4 và `../bao-mat/README.md` mục 3, 5.

| Thứ tự | Người   | Slide | Nội dung                                                                                                                                 | Thời lượng | Nguồn                                                                   |
| :----: | ------- | :---: | ---------------------------------------------------------------------------------------------------------------------------------------- | :--------: | ----------------------------------------------------------------------- |
|   1    | TV1     |  1–3  | Bìa; vấn đề, mục tiêu; kiến trúc 3 phần theo khuôn, đề tài thuộc P2 Smart Home (Door Locks)                                              |  1,5 phút  | `kien-truc.md`, `hinh/kien-truc.svg`                                    |
|   2    | TV1     |  4–8  | Phần cứng (sơ đồ khối, BOM), nguồn và ngân sách dòng, fail-secure; firmware 5 tác vụ / 2 luồng; máy trạng thái cửa; tiết kiệm năng lượng |   3 phút   | `phan-cung.md`, `hinh/so-do-*.svg`, `hinh/may-trang-thai.svg`           |
|   3    | TV2     | 9–11  | Broker riêng: TLS, tài khoản, ACL `%u`, cây topic; kẻ tấn công A/B/C và hai lớp; lệnh ký HMAC + nonce (3 lúc đổi nonce)                  |  2,5 phút  | `../broker/README.md`, `../mqtt/README.md`, `hinh/mo-hinh-tan-cong.svg` |
|   4    | TV2     | 12–14 | Bắt gói trước / sau TLS; OWASP I1–I10 (4 đã thử, 1 một phần, 3 thiết kế, 2 không áp dụng); kết quả thử tấn công thật trên firmware       |   2 phút   | `../bao-mat/README.md` mục 6, 10; `../bao-mat/bang-chung/`              |
|   5    | TV3     | 15–18 | Web app chuẩn Home Assistant (rail 4+1, 8 route, SSE, server ký lệnh); đăng nhập 2FA TOTP và lớp gác; thống kê SQL; quản lý thẻ / vân tay |   2 phút   | `kien-truc.md` mục 3.3, `anh/`                                          |
|   6    | TV3     |  19   | Kiểm thử (npm test theo `word/so-lieu-test.json`, 45/45, 56/56, 18/18, 22/22, hệ thống 44/44) và đo trễ n = 20                           |  45 giây   | `bang-test.md`, `do-tre.md`                                             |
|   7    | cả nhóm |  20   | **Demo** (để slide 20 trên màn chiếu rồi Alt+Tab sang cửa sổ app)                                                                        |   7 phút   | `kich-ban-demo.md`                                                      |
|   8    | TV3     | 21–22 | Hạn chế và hướng phát triển, kết luận; mời hội đồng hỏi                                                                                  |   1 phút   | `dan-y-bao-cao.md` Chương 6; `../bao-mat/README.md` mục 8               |

## 3. Ai lái phần nào trong demo

| Cảnh (`kich-ban-demo.md`)                     | Người lái (bấm, gõ)                                                                      | Người nói      |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------- |
| 1. Quẹt thẻ, vân tay, nút Exit                | TV1 (Velxio)                                                                             | TV1            |
| 2. Sai 5 lần → khóa tạm, cảnh báo             | TV1 (Velxio), TV3 (web)                                                                  | TV1            |
| 3. Mở cửa từ web, lệnh có ký                  | TV3 (web)                                                                                | TV3            |
| 4. Tấn công: phát lại, tự chế, không mật khẩu | TV2 (terminal / tab Bảo mật; cuối cảnh ngắt mạng Velxio)                                 | TV2            |
| 5. Rớt mạng → offline → gửi bù                | TV2 (ngắt mạng), TV1 (quẹt thẻ)                                                          | TV2            |
| 6. Thống kê và phân tích                      | TV3 (web)                                                                                | TV3            |
| Dự phòng (thiết bị giả, slide, ảnh)           | TV2 chuyển sang thiết bị giả; TV3 chiếu slide 14 → 17 → 19 và ảnh `anh/` (chưa có video) | người đang nói |

Chuyển máy: hết slide 19, TV3 bấm sang slide 20 (bảng 6 cảnh) rồi Alt+Tab sang cửa sổ app; hết cảnh 6, Alt+Tab về
PowerPoint, sang slide 21. Màn chiếu nhân bản 1024×768 thì không có Presenter View: in ghi chú người nói (File →
Print → Notes Pages) cho cả ba người.

## 4. Câu hội đồng hay hỏi và gợi ý trả lời

Trả lời ngắn, có số liệu, chỉ vào bằng chứng. Không biết thì nói thẳng "phần này nhóm chưa làm", rồi nêu hướng làm.
Số liệu cập nhật theo đợt kiểm thử ngày 12/10/2026 (`bang-test.md`, `do-tre.md`, `../bao-mat/README.md` mục 10).
Câu 1–15 có từ trước, câu 16–24 thêm sau đợt kiểm thử: đó là những chỗ kết quả thử có thể bị hỏi vặn.

**Câu 1 (TV2). Vì sao dùng MQTT mà không dùng HTTP như ví dụ ESP32 → máy chủ LAMP ở chương 3?**

> HTTP thì thiết bị phải hỏi vòng mới biết có lệnh, hoặc phải mở cổng cho server gọi vào (đúng kiểu tấn công
> "device open ports"). MQTT giữ một kết nối do thiết bị chủ động mở, lệnh tới ngay; có sẵn di chúc LWT để báo
> mất kết nối, có tin giữ lại để web mở lúc nào cũng thấy trạng thái cuối. Gói tin nhỏ, hợp ESP32.

**Câu 2 (TV2). CIA + Authenticity trong đồ án thể hiện thế nào?**

> C: TLS ở mọi chặng MQTT, ACL giới hạn ai đọc topic nào, HTTPS + HSTS khi chạy trên VPS. I: HMAC-SHA256 **hai chiều** — cả lệnh/phản hồi lẫn dữ liệu đi lên `nhatky`/`canhbao`/`trangthai` (v2.4, `nop-2.4`), sửa một ký tự là bị loại (`ky_sai` hoặc `tin_di_len_ky_sai`). A: cửa chạy được khi mất mạng (thẻ, vân tay kiểm tại chỗ, nút Exit không qua mạng, hàng đợi 30 tin gửi bù). Authenticity: mỗi bên một tài khoản broker, thiết bị kiểm broker bằng CA riêng, ký bằng `K_cua` riêng từng cửa, người dùng xác thực bằng thẻ + vân tay (2 lớp) và đăng nhập web kèm 2FA TOTP. Bảng đầy đủ: `bao-mat/README.md` mục 3.

**Câu 3 (TV2). Đã có TLS rồi sao còn cần HMAC?**

> TLS chỉ bảo vệ **đường truyền** giữa hai đầu với broker. Ai đã vào được broker (lộ một tài khoản, broker bị chiếm) thì vẫn đọc và gửi được tin. HMAC bảo vệ **từ server tới tận thiết bị và ngược lại**: không có khóa `K_cua` thì không chế, không sửa được lệnh, cũng không chèn được nhật ký/trạng thái giả (v2.4, PT15); nonce dùng một lần thì không phát lại được. Hai lớp độc lập, mất một lớp vẫn còn lớp kia. Tài khoản `ke-tan-cong` (chỉ bật khi demo) có quyền ghi `lenh` chính là để chứng minh điều này (TC18). Đã đánh thật vào firmware bản nộp trên Velxio: lệnh tự chế ra `sai_dinh_dang`, phát lại ra `nonce_cu`, sửa một ký tự chữ ký ra `ky_sai`, cửa không mở lần nào, server ghi 6 cảnh báo (slide 14, `anh/11-bao-mat-tan-cong.png`).

**Câu 4 (TV2). Tấn công phát lại là gì, nhóm chống thế nào? Sao không dùng dấu thời gian?**

> Phát lại là chép một lệnh thật rồi gửi lại sau để cửa mở lần nữa. Nhóm dùng nonce 64 bit do thiết bị sinh, gửi
> trong `trangthai`; lệnh phải mang đúng nonce hiện tại và thiết bị đổi nonce ở 3 lúc: mỗi lần nối MQTT, khi nonce
> đủ 60 s tuổi, và ngay sau mỗi lệnh hợp lệ. Lệnh cũ phát lại ra `nonce_cu`. Không dùng dấu thời gian vì lúc demo
> có thể không có NTP, còn bộ đếm lưu NVS thì Velxio xóa flash mỗi lần chạy.
>
> Nếu bị hỏi vặn "sao demo phải gửi lệnh tự chế trước rồi mới phát lại": phát lại **ngay** lệnh vừa xử lý thì cùng
> `id` với tin trước đó, thiết bị coi là bản gửi lại của QoS 1 và **bỏ im lặng** (bước 2 của "Thứ tự kiểm") — cửa
> vẫn không mở, chỉ là không có `phanhoi` để chiếu. Có một lệnh khác xen vào thì bản phát lại đi tiếp tới bước 7 và
> ra `nonce_cu` (đã thử 12/10, `kich-ban-demo.md` cảnh 4).

**Câu 5 (TV2). HMAC khác mã hóa và chữ ký số chỗ nào?**

> HMAC dùng một khóa bí mật chung giữa server và cửa để chứng minh tin không bị sửa và đến từ bên có khóa; nó
> **không giấu** nội dung (việc đó do TLS làm). Chữ ký số (như ECDSA) dùng cặp khóa công khai / bí mật, ai có khóa
> công khai cũng kiểm được và có tính chống chối bỏ, nhưng nặng hơn. Ở đây chỉ server và đúng cửa đó cần kiểm,
> nên HMAC đủ và nhanh trên ESP32.

**Câu 6 (TV2). CONNACK 5 / 135 là gì? Khác gì "authentication topics" trong khuôn?**

> Đó là mã broker trả cho gói CONNECT: 0 là chấp nhận, 5 là "not authorised" ở MQTT 3.1.1 (ESP32 dùng), 135 là mã
> tương ứng ở MQTT 5. Tức là PASS / FAIL của khuôn, nhưng làm ngay ở bước kết nối: chưa xác thực thì không
> publish, subscribe được gì, và mật khẩu không phải gửi lên một topic mà người khác có thể nghe. Bằng chứng TC01–TC06.

**Câu 7 (TV2). ACL `%u` là gì? Lộ mật khẩu một cửa thì sao?**

> Trong ACL của Mosquitto, `%u` được thay bằng tên tài khoản. Tài khoản `cua-chinh` chỉ được ghi
> `khoacua/<nhà>/cua-chinh/{ketnoi,trangthai,nhatky,canhbao,phanhoi}` và chỉ đọc `.../cua-chinh/lenh`. Lộ mật
> khẩu cửa này thì không đọc lệnh cửa khác, không giả nhật ký cửa khác, không ghi được `lenh` (TC07, TC09, TC10, TC14).

**Câu 8 (TV1). Mất mạng thì cửa còn mở được không? Mất điện thì sao?**

> Mất mạng: vẫn mở được. Thẻ so với danh sách trong NVS, vân tay so trong AS608, nút Exit đọc thẳng chân GPIO; mạng
> chạy ở tác vụ riêng nên vòng lặp cửa không bao giờ chờ mạng. Sự kiện xếp hàng (30 tin), có mạng lại thì gửi bù
> với giờ gốc (đã thử: HT17 với thiết bị giả, HT18b với firmware). Sự kiện xảy ra trong lúc firmware **chưa kịp
> biết** mình mất mạng từng bị mất (HT18), nay được gửi lại sau khi nối lại — xem câu 18. Mất điện: chốt G51 loại "cấp điện là mở" nên vẫn khóa
> (fail-secure); lắp cửa thật thì bắt buộc có lẫy mở cơ khí ở mặt trong để người bên trong ra được.

**Câu 9 (TV1). Kẻ gian lấy được ESP32 và đọc flash thì làm được gì?**

> Đọc được K_cua của đúng cửa đó, mật khẩu MQTT của cửa đó, mật khẩu WiFi. Ký được lệnh cho **riêng cửa đó ở đúng
> nhà đó**: K_cua = HMAC(K_goc, "cua|nhà|cửa"), nên không suy ngược ra K_goc và không ký được cho cửa khác. Chặn
> triệt để thì cần flash encryption + Secure Boot của ESP32, nhóm ghi ở rủi ro còn lại.

**Câu 10 (TV1). Thẻ RFID có bị sao chép không?**

> Có. RC522 chỉ đọc UID; UID của thẻ Mifare đọc được từ vài cm và ghi được lên thẻ "UID đổi được". Nhóm giảm rủi ro
> bằng chế độ 2 lớp (thẻ rồi vân tay trong 10 s) và khóa tạm tăng dần 30 s → 60 s → 5 phút khi sai. Làm chặt hơn
> thì dùng thẻ có xác thực mật mã như MIFARE DESFire EV2/EV3.

**Câu 11 (TV1). Khuôn gợi ý light sleep, sao nhóm không dùng?**

> Khóa cửa phải phản hồi ngay khi quẹt thẻ và phải giữ kết nối để nhận lệnh từ xa; thiết bị dùng điện lưới 12 V,
> không chạy pin. Nói thật: lập luận này **chưa đủ** để loại light sleep. Light sleep thủ công làm treo cả `loop()`,
> nhưng ESP-IDF còn có automatic light sleep (`esp_pm_configure`, tickless idle): chip tự ngủ khi rảnh, vẫn giữ WiFi
> theo DTIM, có thể thức theo hẹn giờ để hỏi RC522 mỗi 50 ms. Nhóm chưa thử chế độ này và chưa có số đo dòng nào;
> việc cần làm khi có mạch là đo dòng trung bình + độ trễ quét thẻ ở ba chế độ rồi chọn bằng số đo. Firmware bản nộp bật modem sleep (`WiFi.setSleep(true)`: sóng
> WiFi ngủ giữa các beacon mà vẫn giữ kết nối), hạ CPU xuống 80 MHz (`setCpuFrequencyMhz`), tắt đèn nền TFT sau 30 s
> không dùng. Số đo ở 80 MHz (thời gian bắt tay TLS, dòng tiêu thụ) phải đo trên ESP32 thật: Velxio không mô
> phỏng tần số CPU (bản Velxio chạy 240 MHz).

**Câu 12 (TV1). Sao cần LM2596, diode 1N5406, adapter 2 A?**

> Ngân sách dòng, lấy ESP32 ở dòng phát điển hình 240 mA: nhánh 3,3 V khoảng 0,47 A, nhánh 5 V khoảng 0,54 A,
> LM2596 lấy khoảng 0,28 A từ 12 V, cộng chốt 0,6 A là khoảng 0,88 A. Adapter 2 A dư khoảng 2,3 lần. Tính xấu nhất
> (ESP32 500 mA theo khuyến nghị nguồn của Espressif, RC522 100 mA theo mức tối đa của bộ phát trong datasheet
> MFRC522) thì tổng 12 V khoảng 1,05 A, vẫn dư khoảng 1,9 lần; AMS1117 trên board lúc đó dùng khoảng 80 %, là chỗ
> sát nhất. Dùng ổn áp tuyến tính từ 12 V thì tỏa gần 4 W; LM2596 hạ áp xung chỉ tỏa khoảng 0,7 W. Diode dập điện áp cảm ứng khi chốt nhả, nếu
> không thì tiếp điểm relay bị đánh lửa và ESP32 dễ khởi động lại.

**Câu 13 (TV3). Vì sao trình duyệt không nối thẳng broker? SSE là gì, sao không dùng WebSocket?**

> Nối thẳng thì mật khẩu broker phải nằm trong mã JavaScript, ai mở trang cũng lấy được, và broker phải mở thêm
> cổng WebSocket (OWASP I3). Server là cổng duy nhất: kiểm đăng nhập, ký lệnh, rồi đẩy sự kiện xuống trình duyệt
> bằng SSE (Server-Sent Events: một kết nối HTTP mà server gửi dần từng sự kiện). Dòng dữ liệu chỉ cần một chiều
> server → trình duyệt, lệnh đi chiều ngược bằng POST, nên SSE đơn giản hơn WebSocket.

**Câu 14 (TV3). Vì sao SQLite mà không MySQL? Truy vấn thống kê viết thế nào?**

> Hệ thống chạy trên một máy, không cần mạng; SQLite là một file, không phải cài và bảo vệ thêm một dịch vụ CSDL,
> dễ sao lưu, đủ cho vài cửa. Ví dụ lượt mở theo giờ (giờ Việt Nam):
>
> ```sql
> SELECT strftime('%H', COALESCE(t, nhan_luc / 1000), 'unixepoch', '+7 hours') AS gio,
>        COUNT(*) AS so_lan_mo
> FROM tin
> WHERE nha = 'nhom3-a7f2' AND kenh = 'nhatky' AND su_kien = 'mo' AND mo_phong = 0
> GROUP BY gio ORDER BY gio;
> ```
>
> Lọc `kenh = 'nhatky'` vì `canhbao` là bản sao, đếm cả hai sẽ bị nhân đôi; `mo_phong = 0` vì dữ liệu mẫu (cửa
> `cua-mau`) ghi cùng mã nhà nhưng mang cờ `mo_phong = 1`, không được tính là dữ liệu thật (`/api/lich-su` mặc định
> cũng bỏ các dòng này); `COALESCE` vì `t` là `null` khi thiết bị chưa có giờ NTP.

**Câu 15 (TV3). Đăng nhập web chống dò mật khẩu, CSRF, XSS, SQL injection thế nào? (OWASP I1)**

> Không có mật khẩu mặc định, mật khẩu tạo ở lần chạy đầu và lưu dạng băm scrypt; quản trị có thể bật **xác thực 2 bước TOTP (RFC 6238)** kèm mã QR sinh nội bộ và chống dùng lại mã trong cùng khung 30 s (PT16). Sai 5 lần thì khóa 5 phút (khóa theo từng IP khi đứng sau Nginx VPS để người ngoài không khóa được tài khoản chủ nhà). Cookie HttpOnly + SameSite=Strict (+ cờ Secure qua HTTPS), server kiểm Host, Origin (chỉ loopback hoặc đúng `origin_tu_xa` HTTPS) và header riêng `X-Khoa-Cua`, nên trang lạ không gửi lệnh thay người dùng được (CSRF). React tự thoát ký tự khi hiển thị (XSS). Mọi giá trị đến từ người dùng đều đi qua tham số `?` hoặc `:ten` (`db.prepare(…)`), không bao giờ ghép dữ liệu vào SQL (SQLi). Bằng chứng: `bao-mat/bang-chung/server-kiem-tra.txt` mục 3, HT21, HT22, HT26, PT16, PT17.

**Câu 16 (TV2). Bắt gói chứng minh được gì? Broker còn cổng 1883 không TLS không?**

> Bắt gói ngay trong network namespace của broker (tcpdump), trên broker thử cùng cấu hình broker thật, tài khoản
> dùng một lần. Cổng 1883 không TLS: 26 gói, đọc thẳng tên tài khoản, mật khẩu (trên slide đã che), tên topic, lệnh
> `{"lenh":"mo",…}` và UID thẻ trong nhật ký. Cổng 8883, cùng việc đó: 40 gói, chỉ còn 4 bản ghi bắt tay, 20 bản ghi
> dữ liệu đã mã hóa, 2 bản ghi đổi khóa; tìm các chữ đó trong toàn bộ tải: 0 dòng. Client thử là `mosquitto_pub`
> (OpenSSL) nên bắt tay ra **TLS 1.3** (đọc từ Server Hello trong pcap); ESP32 thì dùng TLS 1.2. **Giới hạn phải nói
> nếu bị hỏi**: đây là luồng dựng sẵn bằng script (lệnh mẫu chữ ký toàn số 0; tin nhật ký do `may-chu` thử ghi, ACL
> chặn nhưng nội dung vẫn đi qua đường truyền), ESP32 không tham gia; bắt gói khi firmware nối vào chưa làm. Chính
> kết quả này là lý do bản nộp **đã tắt hẳn** listener 1883 (trước đó là đường dự phòng trong mạng docker `khoacua`,
> từ máy WSL vẫn tới được — rủi ro 19, đã xử lý): broker chỉ còn 8883, nối 1883 từ WSL, từ container Velxio hay từ
> Windows đều bị từ chối (TC02, TC06, TC33). Broker thử của phép bắt gói tự thêm lại 1883 vào bản sao cấu hình. Phép thử cổng từ IP LAN chạy **ngay trên laptop** (không phải máy thứ hai,
> không nmap), nên chỉ tính là kiểm một phần. Bằng chứng: `bat-goi-truoc-sau.txt`, hai file pcap, `quet-cong.txt`.

**Câu 17 (TV3). Bấm Mở trên web thì bao lâu cửa mở? Số đó có đúng với mạch thật không?**

> Đo đúng đường nút Mở đi (trình duyệt → server ký → broker TLS → thiết bị kiểm 10 bước → `phanhoi` ký → server
> kiểm), mỗi thiết bị 20 lần, 20/20 lần đều xong: firmware trên Velxio trung vị 152,5 ms, p95 188,4 ms; thiết bị giả
> 99,2 ms, p95 112,1 ms. Phần trình duyệt ↔ server chỉ 5–8 ms. **Chưa đại diện mạch thật**: Velxio không mô phỏng tần
> số CPU (bản nộp đặt 80 MHz trên mạch thật) và WiFi ảo không có trễ sóng; khi có linh kiện sẽ đo lại (`do-tre.md`).

**Câu 18 (TV1 + TV2). Rớt mạng thì có mất sự kiện nào không?**

> Lần chạy đầu thì có, trong một khoảng mù — lỗi HT18, nay đã sửa. Firmware chỉ biết mình mất kết nối nhờ keepalive 30 s:
> PubSubClient gửi PINGREQ sau 30 s không có gói rồi chờ thêm tới 30 s mới coi là đứt, nên đo được khoảng 32–61 s
> sau khi ngắt (lần tập dượt thứ hai: web báo offline sau 45,3 s nhưng firmware tới 60,9 s mới biết). Trong khoảng đó `publish()` QoS 0 của PubSubClient vẫn trả `true` nên tin bị lấy khỏi
> hàng đợi và mất (lặp 3/3 lần, mỗi lần mất 2 tin). Sự kiện xảy ra **sau** khi firmware đã biết thì xếp hàng và gửi
> bù đúng giờ gốc, `stt` nối tiếp (HT18b). Không mất **âm thầm**: server thấy `stt` nhảy và báo "Thiếu tin nhật ký"
> (HT28). Cửa vẫn mở tại chỗ trong suốt thời gian đó — chỉ mất dòng nhật ký, không mất chức năng. Cách sửa đã làm:
> firmware giữ bản sao 16 tin `nhatky` / `canhbao` vừa gửi; thấy mất kết nối thì đánh dấu các tin của 75 s cuối, nối
> lại thì gửi lại chúng (kèm `gui_lai: true`, giờ gốc), server bỏ bản trùng. Chạy lại 3/3 lần không mất tin; quá 16 tin
> trong khoảng mù thì tin cũ nhất vẫn mất và server báo đúng chỗ thiếu (HT28 chạy lại). Hướng tốt hơn về sau: client có
> QoS 1 + outbox.

**Câu 19 (TV1). Chưa có mạch thật, kết quả trên Velxio tin được tới đâu?**

> Velxio chạy firmware biên dịch thật cho ESP32 trên QEMU, nối TLS thật tới broker thật (22/22 lần nối), với chip
> RC522 và AS608 nhóm tự viết. Giao thức, khóa tạm, 2 lớp, quản lý thẻ, tấn công, mất mạng đều thử được ở đây
> (`tukiem` 52/52, đầu-cuối 18/18). Những thứ Velxio **che**: Serial2 mặc định chân khác ở core 3.x, dòng qua relay,
> sụt áp khi chốt hút, tần số CPU, điện trở kéo lên của chân nút, và đồng hồ ESP32 ảo chạy chậm ≈ 5 % (gây ra HT27).
> Phần đó đo khi lắp theo `lap-mach/README.md` (9 bước lắp – đo – đạt); bảng đo mạch thật ở Phụ lục B để trống, điền
> khi có linh kiện.

**Câu 20 (TV3). Biểu đồ thống kê trên slide là dữ liệu thật hay giả?**

> Ảnh ở slide 17 là **dữ liệu mô phỏng** của cửa mẫu `cua-mau` (295 sự kiện do `npm run sinh-du-lieu-mau` sinh) để
> minh họa biểu đồ; app gắn nhãn MÔ PHỎNG ở mọi ô, các dòng mang cờ `mo_phong = 1`, câu SQL và `/api/lich-su` mặc định
> bỏ các dòng này. Dữ liệu thật hiện chỉ là các đợt kiểm thử (`anh/08-thong-ke-du-lieu-that.png`), nên tỉ lệ từ chối
> và số lần khóa tạm cao — đó không phải thói quen dùng cửa. Cảnh 6 của demo dùng dữ liệu thật của chính buổi đó.

**Câu 21 (TV2). Kẻ đã vào broker không sửa được lệnh, nhưng giữ lệnh lại thả sau, hoặc vứt luôn thì sao?**

> Vứt tin là từ chối dịch vụ, mật mã không chống được: ai ghi được `lenh` cũng vứt được (rủi ro 2). Giữ lệnh để thả
> sau thì bị giới hạn: lệnh chỉ hợp lệ với nonce hiện tại, nonce sống tối đa một nhịp 60 s cộng 30 s `loop()` có thể
> bị chặn, nên lệnh đã ký sống tối đa 90 s (`../mqtt/README.md` mục "Nonce"); và server ký mỗi nonce đúng một lệnh,
> nên không bao giờ có hai lệnh cùng sống — kẻ giữ tin không
> chọn được lệnh nào tới cửa. Phản hồi bị vứt: server báo "chưa chắc cửa đã làm hay chưa" và **không** tự ký lại
> (rủi ro 3).

**Câu 22 (TV1). Watchdog để làm gì? Thử thế nào?**

> Nếu ESP32 treo đúng lúc chốt đang hút, thanh ghi GPIO giữ mức cao: relay hút mãi, cửa mở và chốt nóng (rủi ro 18).
> Firmware bật Task Watchdog canh `loop()`, hạn 10 s, có panic: kẹt quá 10 s thì ESP32 tự khởi động lại, chân relay về
> mặc định, chốt nhả. Thử bằng lệnh Serial `treo` (hút relay rồi treo `loop()`): khởi động lại sau 10,5 s, sự kiện
> `khoi_dong` ghi lý do "Watchdog". Chạy thường 249 s và 211 s không lần nào reset oan; vòng `loop()` dài nhất đo được
> 840–850 ms. Phần còn lại: cửa có thể mở thêm tới khoảng 10 s trong tình huống này. Tất cả mới thử **trên Velxio**:
> trên mạch thật firmware dùng nhánh `esp_task_wdt_reconfigure` (theo cấu hình mặc định của core 3.x), nhánh đó chưa
> chạy lần nào, và chưa ai nhìn thấy relay thật nhả.

**Câu 23 (TV3). Hai người cùng mở app, hoặc chạy hai server, thì có ký lệnh chồng nhau không?**

> Nhiều trình duyệt mở cùng lúc thì không sao: chỉ server ký. Hai **server** thì có luật 10: chỉ một tiến trình giữ
> quyền ký (file khóa `bi-mat/may-ky.lock`); tiến trình thứ hai vẫn chạy nhưng từ chối ký và giao diện báo "đã có server
> khác đang ký". Lý do: hai tiến trình ký là hai sổ nonce, có thể ký hai lệnh khác nhau trên cùng một nonce. Server vừa
> khởi động cũng không ký trong 100 s đầu (luật 8). Giữa nhiều **máy** cùng giữ K_goc thì chưa ép được (rủi ro 15).

**Câu 24 (TV2). Tài khoản `ke-tan-cong` có quyền ghi `lenh` — đó chẳng phải là lỗ hổng sao?**

> Cố ý, chỉ để chứng minh lớp B đứng vững khi lớp A đã thủng (rủi ro 7). Cấu hình bản nộp **không có** tài khoản
> này: nó chỉ được tạo khi chạy `DEMO_TAN_CONG=1 bash chay-broker.sh` trước buổi demo, và `DEMO_TAN_CONG=0` gỡ nó ngay
> sau đó (`../bao-mat/README.md` mục 2). Cờ này làm tự động đủ năm bước gỡ — chỉ xóa dòng trong `acl.mau` và
> `tai-khoan.json` là **chưa** gỡ được vì bản băm mật khẩu còn trong `passwd`. Đã thử trên broker thật: mật khẩu cũ
> ra CONNACK 5, `cua-chinh` / `may-chu` vẫn vào bình thường; `kiem-tra-broker.sh` 36/36 ở cả hai chế độ
> (`../bao-mat/bang-chung/go-ke-tan-cong.txt`).

**Câu 25 (TV3 + TV2). Nói mở cửa khi vắng nhà, nhưng bản demo chạy `localhost` — ra ngoài thì mở kiểu gì?**

> Hệ thống hỗ trợ **hai chế độ triển khai trên cùng một mã nguồn** (`dashboard/may-chu/chay-doc-lap.ts` và `trien-khai-vps/`):
> 1. **Chế độ demo tại lớp (mặc định, `origin_tu_xa = ""`)**: chạy trọn trên một laptop (`127.0.0.1:5320` + Docker Mosquitto `8883`), không cần Internet, đảm bảo không rớt mạng lúc bảo vệ (đạt N07).
> 2. **Chế độ thực tế từ xa (VPS riêng)**: triển khai trọn bộ Mosquitto TLS-only (`8883`), server Node độc lập (`127.0.0.1:5320`) và SQLite 24/7 lên **Oracle Cloud VPS** phía sau Nginx + chứng chỉ Let's Encrypt HTTPS/HSTS tại **`https://khoa.thienphuc.tech`** (chứng minh chạy thật trong `bao-mat/bang-chung/trien-khai-vps.txt`, PT17). Chủ nhà đi xa chỉ cần mở trình duyệt điện thoại, đăng nhập mật khẩu + mã 2FA TOTP để xem trạng thái và mở cửa; ESP32 ở nhà nối ra broker VPS qua TLS `8883` bằng CA riêng nên vẫn hoàn toàn tự chủ, không dùng đám mây bên thứ ba (OWASP I6).

## 5. Bảng đóng góp

Điền sau khi xong, cả nhóm ký xác nhận.

| Thành viên            | MSSV         | Việc chính                            | Đóng góp (%) | Ký xác nhận |
| --------------------- | ------------ | ------------------------------------- | :----------: | ----------- |
| Trần Quốc Huy         | `2001221653` | Part 1: thiết bị, phần cứng, firmware |     33 %     |             |
| Nguyễn Minh Vũ        | `2033230328` | Part 2: MQTT, broker, bảo mật         |     33 %     |             |
| Nguyễn Văn Thiên Phúc | `2033230230` | Part 3: web app, CSDL, launcher       |     34 %     |             |
| **Tổng**              |              |                                       |  **100 %**   |             |
