> # BẢN ĐÁNH DẤU — để Phúc tự viết lại, KHÔNG nộp bản này
>
> File gốc `Ket-qua-dat-duoc.md` để nguyên. Mỗi đoạn bên dưới có một dòng nhãn đặt ngay phía trên:
>
> - **[VIẾT LẠI]**: văn xuôi giọng máy. Đọc đoạn gốc một lượt cho hiểu, **gập lại**, rồi viết theo "ý chính" bằng câu của mình.
>   Đừng mở bản gốc bên cạnh mà sửa từng chữ, làm vậy câu vẫn giữ nguyên cấu trúc cũ.
> - **[SỬA NHẸ]**: giữ được phần lớn, chỉ thay từ hoặc bỏ câu như ghi chú.
> - **[GIỮ]**: bảng số liệu, kết quả chạy thật của nhóm. Giữ nguyên, chỉ sửa dòng nguồn.
>
> Ý chính viết dạng gạch đầu dòng, cố ý không thành câu. Viết ngắn hơn bản gốc cũng được: nói được ý là đủ.
>
> **Ba quy tắc áp dụng cho cả file**
>
> 1. **Dòng nguồn dưới bảng:** bỏ đường dẫn tệp (`bao-mat/bang-chung/...`), thầy không có repo.
>    Thay bằng kiểu "Nguồn: kết quả kiểm thử của nhóm ngày 12/10/2026".
> 2. **Con số:** chỉ giữ những số Phúc giải thích được khi bị hỏi "số này đo thế nào". Không chắc thì bỏ.
> 3. **Bỏ câu dẫn và câu tổng kết theo khuôn:** "Trước khi vào chi tiết…", "Tóm lại…", "Bên cạnh đó…",
>    "Mục này chỉ ghi…".
>
> **Bảng thay từ nội bộ repo bằng thuật ngữ chuẩn**
>
> | Trong bản gốc | Thay bằng |
> | --- | --- |
> | khuôn của môn | yêu cầu của môn (slide chương 5) |
> | máy ghi | tiến trình ghi dữ liệu (logger) của server |
> | di chúc (LWT) | Last Will and Testament (LWT) |
> | chạy ngâm | chạy liên tục 32 phút (soak test) |
> | test âm | kiểm thử âm (thử các trường hợp phải bị từ chối) |
> | mô hình B | giả định kẻ tấn công đã có tài khoản trên broker |
> | vector thử | bộ dữ liệu kiểm thử dùng chung (test vector) |
> | đường demo chính thức | chạy Velxio trong trình duyệt như lúc demo |
> | thiết bị giả | thiết bị mô phỏng bằng phần mềm (viết bằng TypeScript); lần đầu nhắc thì giải thích |
>
> **Phúc phải tự trả lời được các câu này trước khi nộp** (không trả lời được thì bỏ ý đó khỏi bài):
>
> - Nonce là gì, vì sao chặn được phát lại lệnh cũ?
> - HMAC khác mã hóa ở chỗ nào? Vì sao đã có TLS rồi còn ký lệnh?
> - LWT hoạt động thế nào, vì sao web thấy offline sau 0,01 s khi thiết bị chết, nhưng sau ~46 s khi mất mạng?
> - HT18: QoS 0 là gì, vì sao `publish()` báo thành công mà tin vẫn mất?
> - p95 là gì? Vì sao số trễ đo trên Velxio chưa đại diện cho mạch thật?
> - ACL chặn được gì mà mật khẩu không chặn được?
> ✎ [BỎ] Ba dòng ghi chú này không đưa vào Word.
>
> Phần "Kết quả đạt được" — Nguyễn Văn Thiên Phúc viết. Chữ "x" trong số mục, số hình, số bảng là chỗ để nhóm
> thay bằng số chương khi ghép vào file chung (ví dụ chương 4 thì "Bảng x.1" thành "Bảng 4.1"). Mọi con số lấy từ
> tệp trong thư mục `khoa-cua/`, nguồn ghi dưới từng bảng. Các dòng bắt đầu bằng ">" chỉ là ghi chú, không đưa vào Word.

> ✎ [SỬA NHẸ] Thay "x" bằng số chương thật khi ghép (cả số mục, số hình, số bảng).
>
# x. KẾT QUẢ ĐẠT ĐƯỢC

> ✎ [VIẾT LẠI] Mở chương. Ý chính:
> - chương này: sản phẩm làm ra + kết quả kiểm thử
> - mạch thật chưa có, lý do: linh kiện chưa về đủ (kể tên linh kiện đã chọn)
> - phần thiết bị chạy trên Velxio: ESP32 giả lập bằng QEMU, RC522 và AS608 là chip mô phỏng nhóm tự viết
> - có thêm thiết bị giả viết bằng TypeScript: làm cửa thứ hai và làm phương án dự phòng khi demo
> - broker, server, web: chạy thật trên laptop
> - thời gian thử: 12–13/10/2026
> Bỏ: câu "Trước khi vào chi tiết, nhóm xin nói rõ…" và đường dẫn thư mục bằng chứng.
>
Chương này trình bày những gì nhóm đã làm ra và kết quả các phép thử đã chạy. Trước khi vào chi tiết, nhóm xin nói rõ phạm vi của các kết quả. Đến lúc viết báo cáo, mạch thật chưa được lắp: linh kiện đã chọn xong (ESP32 DevKit V1, đầu đọc RC522, cảm biến vân tay AS608, relay, chốt điện từ 12 V, màn TFT) nhưng chưa về đủ nên chưa có nguyên mẫu. Vì vậy mọi phép thử phần thiết bị đều chạy trên mô phỏng Velxio, trong đó ESP32 chạy bằng QEMU, còn RC522 và AS608 là hai chip mô phỏng do nhóm tự viết. Song song với đó nhóm có một "thiết bị giả" viết bằng TypeScript chạy trong server, dùng làm cửa thứ hai và làm đường dự phòng khi demo. Broker MQTT, server và giao diện web thì chạy thật trên laptop của nhóm. Các phép thử chủ yếu chạy ngày 12 và 13/10/2026, kết quả được lưu thành tệp bằng chứng trong thư mục `khoa-cua/bao-mat/bang-chung/`.

## x.1. Sản phẩm đã làm được

> ✎ [VIẾT LẠI] Một câu thôi: môn yêu cầu 3 phần (thiết bị, MQTT có xác thực, web), nhóm làm đủ cả ba.
>
Môn học yêu cầu sản phẩm gồm ba phần: P1 là thiết bị, P2 là dịch vụ MQTT có xác thực, P3 là ứng dụng web. Nhóm làm đủ cả ba phần, mỗi phần dưới đây ghi lại nó làm được gì và đã kiểm chứng tới đâu.

### x.1.1. Phần 1 – Thiết bị ESP32

> ✎ [VIẾT LẠI] Chức năng tại cửa. Nên tách 2–3 câu ngắn. Ý chính:
> - firmware bản nộp nop-2.3, làm dần qua 6 bài (từ relay + nút nhấn tới MQTT + TFT)
> - 4 cách mở: thẻ RFID, vân tay, nút Exit bên trong, lệnh từ xa qua web
> - thẻ master: thêm thẻ mới ngay tại cửa
> - sai 5 lần → khóa tạm 30 s → 60 s → 5 phút; lưu trong NVS nên reset không xóa được
> - đang khóa tạm vẫn bấm Exit mở được (để không nhốt người bên trong)
> - chế độ hai lớp: thẻ rồi vân tay trong 10 s
> Tự hỏi: vì sao phải lưu mức khóa vào NVS?
>
Firmware bản nộp (phiên bản `nop-2.3`, thư mục `firmware-ban-nop/`) được phát triển dần qua sáu bài, từ bài điều khiển relay bằng nút nhấn tới bài có MQTT và màn hình TFT. Ở bản cuối, người dùng có thể mở cửa bằng thẻ RFID, bằng vân tay, bằng nút Exit phía trong, hoặc mở từ xa qua web. Thẻ master dùng để thêm thẻ mới ngay tại cửa. Khi có 5 lần sai liên tiếp, cửa bị khóa tạm và thời gian khóa tăng dần 30 s, 60 s rồi 5 phút; mức khóa được lưu vào bộ nhớ NVS nên rút điện hay reset cũng không xóa được. Trong lúc khóa tạm, nút Exit vẫn mở được để không nhốt người ở trong nhà. Ngoài ra còn có chế độ hai lớp: phải quẹt thẻ rồi đặt vân tay trong vòng 10 s thì cửa mới mở.

> ✎ [VIẾT LẠI] Đoạn dài và giống máy nhất. Phần 2 (Mô hình và công nghệ) đã giải thích TLS, HMAC nên ở đây chỉ nói "đã làm được gì".
> Ý chính:
> - nối broker qua TLS, chỉ tin CA của nhóm
> - lệnh từ xa có chữ ký HMAC-SHA256 + nonce do thiết bị phát; phản hồi cũng có chữ ký
> - quản trị từ xa bằng lệnh có ký: thêm/xóa thẻ, đăng ký/xóa vân tay, bật/tắt hai lớp, hủy khóa tạm
> - gửi nhật ký, cảnh báo, trạng thái mỗi 60 s; có LWT để broker báo offline
> - mất mạng: cửa vẫn chạy tại chỗ, sự kiện xếp hàng, có mạng thì gửi bù
> - 5 tác vụ FreeRTOS, watchdog 10 s
> Bỏ "kiểm 10 bước" nếu Phúc không kể được 10 bước đó là gì.
>
Về phía mạng, thiết bị nối tới broker qua TLS, chỉ tin chứng chỉ CA của nhóm. Lệnh từ xa phải có chữ ký HMAC-SHA256 kèm nonce do chính thiết bị phát ra, thiết bị kiểm 10 bước rồi mới làm và trả lại phản hồi cũng có chữ ký. Qua lệnh có ký, quản trị viên thêm hoặc xóa thẻ, đăng ký hoặc xóa vân tay, bật tắt chế độ hai lớp và hủy khóa tạm từ xa. Thiết bị gửi nhật ký, cảnh báo, trạng thái định kỳ 60 s và đặt di chúc (LWT) để broker báo offline khi nó chết đột ngột. Khi mất mạng, cửa vẫn hoạt động tại chỗ, sự kiện được xếp hàng và gửi bù khi có mạng lại. Chương trình chia thành 5 tác vụ FreeRTOS (thu thập, điều khiển, mạng, hàng đợi, nhịp), có watchdog cho vòng `loop()` 10 s và lệnh Serial `tukiem` để tự kiểm bộ ký.

> ✎ [SỬA NHẸ] Bớt số.
> Giữ: tự kiểm 52/52 ca; heap còn trống khoảng 120 KB.
> Cân nhắc bỏ: stack 11,4/16 KB, vòng lặp 1661 ms, kích thước ảnh 1.034.048 byte, phiên bản ESP-IDF và arduino-esp32 (nếu không giải thích được).
> Ý bắt buộc giữ: nhánh mã cho mạch thật biên dịch được, chạy tới hết setup() trên QEMU, chưa nạp lên ESP32 thật.
>
Trên Velxio, lệnh `tukiem` chạy đủ 52/52 ca vector. Đo bộ nhớ ở bản `nop-2.3`: heap còn trống 119,8 KB, thấp nhất 108 KB; tác vụ mạng còn dư 11,4 KB trên 16 KB stack; vòng lặp dài nhất 1661 ms. Riêng nhánh mã cho mạch thật (có màn ST7735, CPU 80 MHz) đã biên dịch được bằng ESP-IDF 5.5.4 và arduino-esp32 3.3.10 với 0 lỗi, ảnh firmware 1.034.048 byte, và chạy được trên QEMU tới hết hàm `setup()`. Phần này chưa được nạp lên ESP32 thật.

> ✎ [SỬA NHẸ] Ý đúng và gọn. Chỉ cần viết lại bằng câu của mình: có những bản vẽ nào, cái gì chưa làm.
>
Phần cứng hiện mới dừng ở mức thiết kế: sơ đồ khối, sơ đồ nối dây, sơ đồ nguyên lý, bản PCB hai lớp sơ bộ, cây nguồn và ngân sách dòng, bản vẽ hộp. Chưa có mạch hàn, chưa gia công PCB, chưa làm hộp.

> ✎ [SỬA NHẸ] Chú thích hình: rút còn một dòng, ví dụ "Firmware chạy trên Velxio, màn TFT hiện DANG MO".
>
![Hình x.1. Firmware bản nộp chạy trên Velxio, nhúng trong tab Mô phỏng của app: mạch ESP32 với RC522, AS608, relay và TFT (màn hiện "DANG MO"), Serial in lệnh mở có ký và phản hồi](../anh/03-mo-phong.png)

> ✎ [BỎ] Ghi chú nội bộ, không đưa vào Word.
>
> Nếu kịp lắp mạch thật trước buổi bảo vệ, chèn ảnh mạch thật ngay sau Hình x.1 và sửa đoạn trên. Hiện chưa có ảnh nào.

### x.1.2. Phần 2 – Dịch vụ MQTT có xác thực

> ✎ [VIẾT LẠI] Đoạn này trùng phần 2. Rút còn 1–2 câu và dẫn về phần 2. Ý chính:
> - tự dựng broker Mosquitto (không dùng broker công cộng)
> - chỉ mở cổng 8883 có TLS, cổng 1883 đã tắt
> - không cho kết nối ẩn danh; mỗi cửa và server một tài khoản riêng
> - ACL: mỗi cửa chỉ đọc/ghi topic của chính nó
> Có thể bỏ: phiên bản 2.0.22, khóa ECDSA P-256, danh sách 5 topic.
>
Nhóm không dùng broker công cộng mà tự dựng broker Mosquitto 2.0.22 chạy trong Docker trên WSL. Broker chỉ mở một cổng 8883 có TLS, nghe ở địa chỉ 127.0.0.1; cổng 1883 không mã hóa đã tắt hẳn ở bản nộp. Chứng chỉ do CA riêng của nhóm ký (khóa ECDSA P-256). Kết nối ẩn danh bị cấm, mỗi thành phần (từng cửa, server) có một tài khoản riêng với mật khẩu ngẫu nhiên. Quyền được chia bằng ACL theo tên tài khoản: một cửa chỉ được ghi các topic `ketnoi`, `trangthai`, `nhatky`, `canhbao`, `phanhoi` của chính nó và chỉ đọc được `lenh` của chính nó; tài khoản server thì ngược lại.

> ✎ [VIẾT LẠI] Ý chính:
> - đủ 4 dịch vụ theo yêu cầu của môn: xác thực, thu thập dữ liệu, điều khiển, giữ kết nối
> - mỗi dịch vụ ứng với cái gì (tài khoản + TLS; logger lưu SQLite; lệnh ký; LWT + trạng thái 60 s)
> Thay "khuôn của môn", "máy ghi" theo bảng thay từ. Câu về container (không root, chỉ đọc): giữ một câu ngắn hoặc bỏ.
>
Trên broker này nhóm có đủ bốn dịch vụ mà khuôn của môn yêu cầu: xác thực (tài khoản trong TLS), thu thập dữ liệu (server có "máy ghi" lưu mọi tin vào SQLite kể cả khi không ai mở trình duyệt), điều khiển (lệnh có ký HMAC và nonce) và giữ kết nối (di chúc LWT cùng bản tin trạng thái 60 s). Container của broker chạy bằng người dùng không phải root, bỏ mọi capability, hệ thống tệp chỉ đọc.

> ✎ [SỬA NHẸ] Thay "test âm" bằng "kiểm thử âm (thử các trường hợp phải bị từ chối)". Giữ số 36 + 9 = 45/45, ngày 12/10.
>
Lớp bảo vệ của broker được kiểm bằng hai bộ test âm: 36 ca chạy trong WSL và 9 ca chạy từ phía Windows. Lần chạy cuối ngày 12/10/2026 ở cấu hình bản nộp đạt 45/45 ca (Bảng x.1).

> ✎ [GIỮ] Bảng x.1. Dòng nguồn bên dưới: bỏ đường dẫn tệp.
>
**Bảng x.1. Kết quả kiểm thử broker theo nhóm ca**

| Nhóm ca | Kiểm cái gì | Kết quả |
| --- | --- | --- |
| TC01–TC06 xác thực | Ẩn danh, sai mật khẩu, tài khoản không tồn tại bị từ chối; đúng mật khẩu thì vào được; cổng 1883 từ chối cả khi đúng mật khẩu | 6/6 |
| TC07–TC13 ACL ghi | Cửa tự ghi lệnh, giả trạng thái của server, cửa này ghi sang cửa kia hoặc sang nhà khác | 7/7 |
| TC14–TC21 ACL đọc | Cửa đọc lệnh của cửa khác, đăng ký `khoacua/#`, đọc `$SYS`, đặt di chúc giả cho cửa khác | 8/8 |
| TC22–TC29 TLS | CA khác, tên ngoài SAN, TLS 1.2 và 1.3 được nhận, TLS 1.1 và bộ mã không có forward secrecy bị từ chối, broker giả mạo | 8/8 |
| TC30–TC36 cổng, container | Chỉ 8883 mở ra 127.0.0.1; container Velxio vào được 8883 mà không vào được 1883; container không root, rootfs chỉ đọc; log ghi lại lần bị chặn | 7/7 |
| W01–W09 phía Windows | Thư viện paho và mqtt.js nối được qua 127.0.0.1:8883; sai mật khẩu, CA khác, tên ngoài SAN bị từ chối; 1883 và IP của WSL đóng | 9/9 |
| Tổng | | 45/45 |
_Nguồn: `bao-mat/bang-chung/broker-kiem-tra.txt` (chạy 12/10/2026; ở chế độ demo có thêm tài khoản thử tấn công cũng đạt 36/36)._

### x.1.3. Phần 3 – Ứng dụng web

> ✎ [VIẾT LẠI] Ý chính:
> - server Node.js + giao diện React
> - trình duyệt không nối thẳng broker, không giữ khóa; server ký lệnh rồi mới gửi; dữ liệu đẩy xuống bằng SSE
> - nhật ký lưu SQLite
> - đăng nhập: mật khẩu băm scrypt, 2 vai trò (quản trị, chỉ xem), sai 5 lần khóa 5 phút
> - bật cả hệ thống bằng một file Khoa-Cua.exe; giao diện có 8 tab (bảng x.2)
> Bỏ cụm "Điểm nhóm đặt ra từ đầu là…".
>
Ứng dụng web gồm một server Node.js và giao diện React. Điểm nhóm đặt ra từ đầu là trình duyệt không nối thẳng tới broker và không giữ khóa nào: mọi lệnh đi qua server, server ký lệnh rồi mới gửi lên broker, dữ liệu mới được đẩy xuống trình duyệt bằng SSE. Nhật ký được lưu trong SQLite. Đăng nhập dùng mật khẩu băm scrypt, có hai vai trò là quản trị và chỉ xem; sai 5 lần thì tài khoản bị khóa 5 phút. Cả hệ thống (broker, mô phỏng, server, cửa sổ app) được bật bằng một biểu tượng `Khoa-Cua.exe`. Giao diện có 8 tab như Bảng x.2.

> ✎ [GIỮ] Bảng x.2. Ô "Thiết bị giả" và "Mô phỏng" nên thêm vài chữ giải thích. Bỏ dòng nguồn trỏ `dashboard/src/`.
>
**Bảng x.2. Các tab của ứng dụng web**

| Tab | Chức năng |
| --- | --- |
| Điều khiển | Thẻ trạng thái từng cửa (online, nonce, nhịp sống, đếm ngược khóa tạm), nút Mở cần bấm hai lần, hủy khóa tạm, nhật ký ra vào cập nhật tức thì |
| Mô phỏng | Nhúng Velxio đang chạy firmware bản nộp; bố cục chia đôi dùng khi demo |
| Thiết bị giả | Bật tắt cửa giả, các nút thao tác tại cửa (thẻ đúng, thẻ lạ, ngón đúng, ngón lạ, Exit, reset, mất mạng) |
| Thống kê & Phân tích | Số liệu tính bằng câu SQL thật trên SQLite, biểu đồ theo giờ và theo ngày, nhận xét tự động (giờ cao điểm, tỉ lệ từ chối, mở ngoài giờ, bất thường theo khung giờ), xuất CSV; dữ liệu mô phỏng được gắn nhãn và tách khỏi dữ liệu thật |
| Người dùng & Thẻ | Gán tên cho thẻ và vân tay, thêm hoặc xóa thẻ, đăng ký vân tay, bật chế độ hai lớp bằng lệnh có ký |
| Bảo mật | Trạng thái các lớp bảo vệ, cảnh báo bảo mật của server, phản hồi từ chối của thiết bị |
| Tài liệu | Đọc tài liệu của đồ án ngay trong app |
| Cài đặt | Danh sách cửa, thu hồi hoặc khôi phục một cửa, đổi mật khẩu quản trị, tài khoản chỉ xem, thông báo trình duyệt |
_Nguồn: `bao-cao/anh/README.md`, `dashboard/src/`._

> ✎ [GIỮ] Hình x.2.
>
![Hình x.2. Tab Điều khiển: hai cửa `cua-chinh` (firmware trên Velxio) và `cua-gia` (thiết bị giả) đều online, bên dưới là nhật ký ra vào](../word/anh-in/02-dieu-khien.png)

> ✎ [SỬA NHẸ] Chú thích hình x.3 quá dài. Rút thành "Tab Thống kê, dữ liệu mẫu có nhãn MÔ PHỎNG".
>
![Hình x.3. Tab Thống kê & Phân tích. Số liệu trong ảnh là dữ liệu mẫu do script sinh ra và được app gắn nhãn MÔ PHỎNG, không phải dữ liệu sử dụng thật](../word/anh-in/thong-ke-ghep.png)

## x.2. Kết quả kiểm thử chức năng

### x.2.1. Kiểm thử đầu-cuối cả hệ thống

> ✎ [VIẾT LẠI] Ý chính:
> - ngày 12/10 chạy bộ ca HT01–HT28 theo đúng đường người dùng: script gọi server giống trình duyệt → server ký → broker → thiết bị
> - script không tự ký, không nối broker, nên kết quả đúng như bấm trên web
> - ca tại cửa chạy trên cả 2 thiết bị
> - kết quả cuối 44/44; lần đầu 43/44 vì lộ ra lỗi (xem x.2.2)
>
Ngày 12/10/2026 nhóm chạy bộ ca kiểm thử HT01–HT28 theo đúng đường người dùng đi: script đóng vai trình duyệt gọi server, server ký lệnh, lệnh qua broker TLS tới thiết bị. Script không nối broker, không giữ khóa và không tự ký, nên kết quả phản ánh đúng những gì xảy ra khi bấm nút trên web. Các ca tại cửa (HT01–HT14) chạy trên cả hai thiết bị: firmware trên Velxio và thiết bị giả. Kết quả cuối là 44/44 ca đạt (Bảng x.3). Lần chạy đầu chỉ đạt 43/44 vì lộ ra hai lỗi thật, được trình bày ở mục x.2.2.

> ✎ [GIỮ] Bảng x.3. Sửa dòng nguồn.
>
**Bảng x.3. Tóm tắt kiểm thử chức năng đầu-cuối**

| Nhóm ca | Nội dung | Số ca | Đạt |
| --- | --- | --- | --- |
| HT01–HT14 tại cửa (× 2 thiết bị) | Thẻ lạ, thẻ master, thẻ đúng, vân tay đúng và lạ, nút Exit, khóa tạm 30 s rồi 60 s, khóa giữ qua reset, hủy khóa từ web, hai lớp, mở từ web có phản hồi ký, thêm và xóa thẻ từ xa | 28 | 28 |
| HT15–HT18b kết nối | Nhịp sống 60 s (× 2), di chúc khi thiết bị chết đột ngột, mất mạng rồi gửi bù (thiết bị giả, firmware rớt mạng ngắn, firmware rớt mạng dài) | 6 | 6 |
| HT19–HT28 web | Thống kê bằng SQL, xuất CSV, khóa đăng nhập, tài khoản chỉ xem, tab Tài liệu, nhúng Velxio, nút Mở hai lần bấm, lớp gác API, đếm ngược khóa tạm, phát hiện mất tin | 10 | 10 |
| Tổng | | 44 | 44 |
_Nguồn: `bao-cao/bang-test.md`; `bao-mat/bang-chung/he-thong-kiem-thu.json`, `he-thong-kiem-thu.txt`._

> ✎ [SỬA NHẸ] Viết lại câu dẫn bảng bằng lời mình, một câu.
>
Bảng x.4 chọn ra một số ca có số đo cụ thể để thấy hệ thống chạy đúng thông số thiết kế đến mức nào.

> ✎ [GIỮ] Bảng x.4. Sửa dòng nguồn.
>
**Bảng x.4. Một số kết quả đo trong kiểm thử chức năng**

| Mã | Phép thử | Kết quả trên Velxio / thiết bị giả |
| --- | --- | --- |
| HT03 | Thẻ đúng mở cửa, cửa tự khóa lại sau 4 s | Tự khóa sau 4,2 s / 4,0 s |
| HT07 | Sai 5 lần thì khóa tạm 30 s | Hết khóa sau 31,6 s / 30,0 s |
| HT10 | Reset giữa lúc đang khóa 60 s | Khởi động xong vẫn khóa đủ 60 s, mức 2; nối lại broker sau 13,4 s |
| HT12 | Hai lớp: quẹt thẻ mà không đặt vân tay | Từ chối sau 10,7 s / 10,0 s |
| HT13 | Mở từ web, kiểm chữ ký phản hồi | Xong sau 206 ms / 63 ms, chữ ký phản hồi hợp lệ |
| HT15 | Nhịp sống 60 s | 63,1 s / 60,0 s (đồng hồ ESP32 ảo của Velxio chậm khoảng 5 %) |
| HT16 | Thiết bị chết đột ngột | Web thấy offline sau 0,01 s nhờ di chúc |
| HT21 | Đăng nhập sai 5 lần | Lần 5 trả 429, mật khẩu đúng cũng bị chặn 300 s |
| HT22 | Tài khoản chỉ xem gửi lệnh | Mọi yêu cầu POST bị trả 403 |
_Nguồn: `bao-cao/bang-test.md` mục 1–3._

> ✎ [VIẾT LẠI] Ý chính:
> - 31,6 s và 63,1 s lệch vì đồng hồ của ESP32 ảo trên Velxio chạy chậm hơn giờ thật
> - không phải lỗi firmware: theo đồng hồ của nó thì vẫn đếm đúng
> - trên thiết bị giả (dùng giờ máy) thì số khớp thiết kế
>
Hai con số lệch trên Velxio (31,6 s thay vì 30 s, 63,1 s thay vì 60 s) đến từ đồng hồ của ESP32 ảo chạy chậm hơn giờ thật, không phải lỗi của firmware: theo đồng hồ của chính nó, firmware vẫn đếm đúng 60 s. Trên thiết bị giả dùng giờ máy, các số đều khớp thiết kế.

### x.2.2. Lỗi tìm ra trong lúc kiểm thử

> ✎ [VIẾT LẠI] Lỗi HT18, đoạn quan trọng nhất của chương. Viết theo đúng thứ tự trên slide 3, mỗi ý 1 câu:
> - hiện tượng: ngắt mạng Velxio ~50 s, bấm Exit + đặt vân tay ngay sau khi ngắt → cửa mở nhưng sự kiện không tới server, 3/3 lần
> - nguyên nhân: publish() QoS 0 của PubSubClient báo thành công khi dữ liệu mới vào bộ đệm TCP; firmware phải chờ keepalive (35–61 s) mới biết mạng chết
> - cách sửa: giữ bản sao 16 tin gần nhất; khi biết mất kết nối thì gửi lại các tin của 75 s cuối; server bỏ bản trùng
> - kết quả: bản nop-2.3 chạy lại 3/3 lần không mất, không trùng
> - HT28: bấm 20 lần (nhiều hơn 16) → server nhận 16, báo đúng 4 tin bị thiếu, không mất âm thầm
> Phải hiểu QoS 0 và keepalive trước khi viết, vì đây là câu dễ bị hỏi nhất.
>
Lỗi thứ nhất (HT18) là mất tin khi rớt mạng ngắn. Nhóm ngắt mạng của Velxio khoảng 50 s rồi bấm Exit và đặt vân tay ngay sau khi ngắt. Cửa vẫn mở tại chỗ nhưng cả hai sự kiện không bao giờ tới server, lặp lại 3/3 lần. Nguyên nhân là hàm `publish()` với QoS 0 của thư viện PubSubClient báo thành công ngay khi dữ liệu vào bộ đệm TCP, trong khi firmware phải chờ keepalive (đo được 35–61 s) mới biết đường truyền đã chết, nên mọi tin gửi trong khoảng đó bị mất. Nhóm sửa bằng cách cho firmware giữ bản sao 16 tin gần nhất; khi phát hiện mất kết nối thì đánh dấu các tin gửi trong 75 s cuối và gửi lại sau khi nối lại, còn server bỏ bản trùng. Chạy lại với bản `nop-2.3`: 3/3 lần không mất tin, mỗi sự kiện chỉ xuất hiện một lần trong cơ sở dữ liệu. Ca HT28 cố tình bấm 20 lần trong khoảng mù (nhiều hơn 16 ô của vòng đệm): server nhận 16 bản gửi lại và báo đúng 4 tin cũ nhất bị thiếu, nên dù vượt giới hạn thì tin cũng không mất một cách âm thầm.

> ✎ [VIẾT LẠI] Ý chính:
> - lỗi giao diện: đếm ngược khóa tạm tính theo giờ thiết bị → vừa khóa đã hiện "còn 0 s" (do đồng hồ Velxio chậm)
> - sửa: tính theo lúc server nhận tin
> - chạy lại khi đồng hồ lệch 30,2 s vẫn đếm đúng
>
Lỗi thứ hai (HT27) nằm ở giao diện. Vì đồng hồ ESP32 ảo chậm dần, bản đầu của giao diện tính đếm ngược khóa tạm theo giờ của thiết bị nên vừa khóa đã hiện "còn 0 s". Sau khi sửa để giao diện tính theo lúc server nhận tin, chạy lại khi đồng hồ Velxio đã chậm 30,2 s thì ô cửa đếm đúng 29, 16, 4 giây.

> ✎ [GIỮ] Hình x.4.
>
![Hình x.4. Nhật ký trên web sau khi sửa HT18: các sự kiện trong lúc mất mạng tới sau khi nối lại với nhãn "gửi lại"; chỉ 4 tin vượt vòng đệm bị báo thiếu (HT28)](../word/anh-in/ht18-ht28-gui-lai.png)

### x.2.3. Kiểm thử tự động và kiểm thử firmware

> ✎ [VIẾT LẠI] Ý chính:
> - npm test: 162/162 test tự động, 16 tệp (ngày 13/10)
> - bộ dữ liệu kiểm thử dùng chung cho 3 bản cài đặt độc lập (Python, TypeScript, C++ trong firmware) → 3 bản khớp nhau từng byte
> Có thể bỏ: số test của từng tệp, số lượng từng loại trong bộ vector.
>
Lệnh `npm test` chạy toàn bộ test tự động của server, thiết bị giả, thống kê và giao diện. Lần đếm gần nhất ngày 13/10/2026 đạt 162/162 test trong 16 tệp; nhiều nhất là bộ ký lệnh `ky-lenh.test.ts` (32 test), tiếp theo là kho dữ liệu giao diện (19 test), gửi lệnh và luật của cửa (16 test mỗi tệp). Bộ vector thử `mqtt/vector-thu.json` gồm 10 lệnh, 3 phản hồi, 29 ca sai và 10 tin thô được dùng chung cho ba bản cài đặt viết độc lập bằng Python, TypeScript và C++ trong firmware, và ba bản khớp nhau từng byte.

> ✎ [SỬA NHẸ] Bảng x.5: đổi "Chạy ngâm" và "đường demo chính thức" theo bảng thay từ. Giữ câu ghi chú bản nop-2.2 / nop-2.0 (nói thật là chưa chạy lại), bỏ đường dẫn tệp.
>
**Bảng x.5. Kiểm thử firmware bản nộp trên Velxio**

| Cách thử | Nội dung | Kết quả |
| --- | --- | --- |
| Tự kiểm `tukiem` | 52 ca vector chạy bằng chính bộ kiểm của firmware | 52/52 |
| Đầu-cuối | Lệnh ký đúng, ký sai, phát lại, lệnh kiểu cũ không ký; khóa tạm qua reset; hủy khóa từ xa; thêm thẻ; hai lớp; đăng ký vân tay từ xa; nhịp 60 s | 18/18 |
| Chạy ngâm 32 phút | Exit mỗi 25 s, lệnh ký mỗi 40 s, cố ý cắt phiên mỗi 6 phút | 0 lần panic; 75/75 sự kiện Exit tới server; 44/47 lệnh xong (3 lệnh gửi đúng lúc phiên bị cắt) |
| Watchdog | Chạy thường 249 s và 211 s; lệnh thử `treo` | Không khởi động lại oan; khi treo thì khởi động lại sau 10,5 s |
| TLS (sketch thử) | 6 lần chạy | 22/22 lần nối TLS 1.2; bắt tay trung vị 3,7 s; thử âm 15/15 bị từ chối |
| Velxio trong trình duyệt | 3 lần Run × 10 phút trên đường demo chính thức | 0 lần mô phỏng sập, đủ 5 nút ra sự kiện |
_Nguồn: `bao-mat/bang-chung/firmware-velxio.txt`, `thu-tls-velxio.txt`, `velxio-trinh-duyet.txt`. Ca đầu-cuối và chạy ngâm đo ở bản `nop-2.2` và `nop-2.0`, chưa chạy lại ở `nop-2.3`._

## x.3. Kết quả đo độ trễ

> ✎ [VIẾT LẠI] Ý chính:
> - đo gì: từ lúc bấm Mở trên web tới lúc có phản hồi đã kiểm chữ ký, đi đủ đường (server ký → broker → thiết bị → phản hồi ký → server kiểm)
> - cách đo: 20 lần mỗi thiết bị, chờ cửa tự khóa rồi nghỉ 0,5 s giữa hai lần
> - cột client = người bấm phải chờ bao lâu; cột server = từ lúc server gửi lệnh tới lúc kiểm xong phản hồi
> - 20/20 lần thành công
>
Nhóm đo thời gian từ lúc bấm Mở trên web tới lúc có phản hồi được kiểm chữ ký đúng, đi đủ đường: server ký lệnh, broker TLS, thiết bị kiểm 10 bước, mở cửa, ký phản hồi, server kiểm chữ ký rồi trả kết quả. Mỗi thiết bị đo 20 lần, giữa hai lần chờ cửa tự khóa lại rồi nghỉ 0,5 s như người bấm thật. Cột "client" là thời gian người bấm phải chờ; cột "server" tính từ lúc server gửi lệnh lên broker tới lúc kiểm xong phản hồi. Cả 20/20 lần ở mỗi thiết bị đều thành công.

> ✎ [GIỮ] Bảng x.6. Ở dòng nguồn, nếu giữ câu "p95 lấy phần tử thứ 19" thì nên chuyển lên đoạn văn và giải thích p95 là gì.
>
**Bảng x.6. Trễ "bấm Mở → có phản hồi ký đúng" (n = 20 mỗi thiết bị, đơn vị ms)**

| Thiết bị | Đo | Trung vị | p95 | Min | Max | Trung bình |
| --- | --- | --- | --- | --- | --- | --- |
| Firmware trên Velxio | client | 152,5 | 188,4 | 124,0 | 195,8 | 153,0 |
| | server | 144,5 | 183,0 | 120,0 | 191,0 | 147,7 |
| Thiết bị giả | client | 99,2 | 112,1 | 91,7 | 114,4 | 100,7 |
| | server | 94,5 | 109,0 | 86,0 | 109,0 | 95,4 |
_Nguồn: `bao-cao/do-tre.md`; `bao-mat/bang-chung/do-tre-he-thong.json` (đo 12/10/2026; p95 lấy phần tử thứ 19 khi xếp tăng dần)._

> ✎ [VIẾT LẠI] Ý chính:
> - web → server chỉ tốn 5–8 ms, phần lớn thời gian nằm ở thiết bị
> - cả 2 thiết bị đều dưới 200 ms, yêu cầu là dưới 1 s
> - nhưng số firmware chưa đại diện mạch thật: Velxio không mô phỏng tần số CPU (mạch thật đặt 80 MHz), Wi-Fi ảo không có trễ sóng → có mạch phải đo lại
>
Phần trình duyệt tới server chỉ chiếm 5–8 ms (hiệu giữa hai cột), phần lớn thời gian nằm ở thiết bị. Cả hai thiết bị đều dưới 200 ms, thấp hơn nhiều so với yêu cầu đặt ra là dưới 1 s. Tuy vậy số của firmware không đại diện cho mạch thật, vì Velxio không mô phỏng tần số CPU (bản nộp đặt 80 MHz trên mạch thật) và Wi-Fi ảo không có trễ sóng. Số trên ESP32 thật phải đo lại khi có mạch.

Bên cạnh đó nhóm đo thời gian hệ thống phản ứng khi mất kết nối (Bảng x.7).

> ✎ [GIỮ] Bảng x.7. Sửa dòng nguồn.
>
**Bảng x.7. Thời gian phản ứng khi mất kết nối**

| Tình huống | Đại lượng | Đo được |
| --- | --- | --- |
| Thiết bị giả bị tắt đột ngột | Ngắt → web thấy offline | 0,01 s |
| Thiết bị giả mất mạng 60 s | Có mạng lại → online, gửi bù | Online sau 60,1 s, gửi bù 3 tin đúng giờ gốc |
| Firmware trên Velxio mất mạng | Ngắt → web thấy offline | 45,5–46,2 s (6 lần), 30,1 s (1 lần) |
| | Ngắt → firmware tự biết | 35,6–46,0 s (4 lần) |
| | Nối lại (mất mạng 35–67 s) → online | 6,0–7,4 s (5 lần), gồm bắt tay TLS 4,6–4,9 s |
| | Nối lại (mất mạng 171 s) → online | 37,2 s do thời gian chờ thử lại đã giãn tới 32 s |
| Firmware khởi động lại | Lệnh reset → trạng thái mới tới server | 13,4 s |
_Nguồn: `bao-cao/do-tre.md` mục 2._

> ✎ [VIẾT LẠI] Ý chính:
> - web cần ~46 s mới báo offline vì broker chờ 1,5 lần keepalive (30 s) kể từ gói cuối
> - muốn nhanh hơn thì hạ keepalive, đổi lại tốn băng thông và pin hơn
>
Web cần khoảng 46 s mới báo offline vì broker chờ 1,5 lần keepalive (30 s) kể từ gói cuối cùng nhận được. Thời gian này phù hợp với cấu hình keepalive đã chọn; muốn phát hiện nhanh hơn thì phải hạ keepalive và chấp nhận tốn băng thông, pin hơn.

## x.4. Kết quả kiểm thử bảo mật

> ✎ [VIẾT LẠI] Rút còn 1–2 câu, dẫn về phần 2:
> - hai lớp độc lập: lớp broker (TLS, tài khoản, ACL) và lớp chữ ký lệnh (HMAC + nonce)
> Bỏ câu "Mục này chỉ ghi những phép thử đã thực sự chạy…".
>
Phần bảo mật được thiết kế thành hai lớp độc lập. Lớp thứ nhất là broker: TLS, tài khoản và ACL, chặn người ngoài vào hệ thống. Lớp thứ hai là chữ ký HMAC-SHA256 kèm nonce trên lệnh, để dù kẻ tấn công đã vào được broker thì vẫn không mở được cửa. Mục này chỉ ghi những phép thử đã thực sự chạy và có tệp bằng chứng.

### x.4.1. TLS và bắt gói trước / sau khi mã hóa

> ✎ [VIẾT LẠI] Ý chính:
> - bắt gói ở cổng 1883 (không TLS, broker thử, tài khoản dùng một lần): đọc được tên đăng nhập, mật khẩu (gói CONNECT), topic, lệnh mở, UID thẻ (gói PUBLISH)
> - cổng 8883 cùng luồng dữ liệu: chỉ thấy bản ghi TLS, không đọc được gì
> - lần thử này dùng dữ liệu do script tạo, không có ESP32
> Phải biết gói CONNECT và PUBLISH chứa gì.
>
Để thấy TLS thay đổi điều gì, nhóm bắt gói ngay trong mạng của broker ở hai trường hợp. Với cổng 1883 không TLS (chạy trên broker thử, tài khoản dùng một lần rồi xóa), trong gói CONNECT đọc thẳng được tên đăng nhập và mật khẩu, trong gói PUBLISH đọc được tên topic, toàn bộ lệnh `{"lenh":"mo",...}` và cả UID thẻ trong nhật ký. Với cổng 8883 có TLS và cùng luồng dữ liệu đó, chỉ còn các bản ghi TLS (4 Handshake, 20 Application Data, 2 ChangeCipherSpec), không đọc được dòng nào. Phép thử này dùng luồng dựng sẵn bằng script, ESP32 không tham gia.

> ✎ [VIẾT LẠI] Ý chính:
> - bắt thêm lưu lượng thật của firmware nop-2.3: 154 gói, toàn TLS 1.2, không đọc được gì
> - broker giả chiếm đúng địa chỉ: firmware từ chối cả khi CA lạ (3/3) lẫn khi đúng CA nhưng sai tên (3/3) → mật khẩu không bị lộ
> Tên bộ mã ECDHE-ECDSA-AES128-GCM-SHA256: chỉ giữ nếu giải thích được.
>
Vì vậy nhóm bắt thêm lưu lượng thật của firmware `nop-2.3` trên broker thật, trong lúc quẹt thẻ, đặt vân tay, nhận lệnh mở có ký và nối lại sau khi mất mạng. Tệp bắt được có 154 gói, tất cả là TLS 1.2 với bộ mã ECDHE-ECDSA-AES128-GCM-SHA256, không thấy topic, JSON, nonce hay mật khẩu nào. Ngoài ra, khi dựng broker giả chiếm đúng địa chỉ của broker thật, firmware từ chối bắt tay ở cả 3/3 lần dùng CA lạ và 3/3 lần dùng đúng CA nhưng sai tên, broker giả không nhận được gói CONNECT nên mật khẩu không bị lộ.

> ✎ [GIỮ] Hình x.5.
>
![Hình x.5. Giải mã từng gói khi bắt trên cổng 1883 (đọc được mật khẩu, topic, lệnh) và trên cổng 8883 có TLS (chỉ còn bản ghi mã hóa); mật khẩu thử đã được che](../word/hinh-png/bat-goi-giai-ma.png)

### x.4.2. Xác thực và ACL

> ✎ [VIẾT LẠI] Ý chính:
> - 45/45 ca cho thấy broker chặn ẩn danh, sai mật khẩu, CA lạ, TLS cũ; mỗi tài khoản chỉ dùng được topic của mình
> - TC21: không đặt được LWT giả cho cửa khác
> - TC29: broker giả có CA khác bị từ chối, mật khẩu không bị gửi đi
>
Kết quả 45/45 ca ở Bảng x.1 cho thấy broker từ chối kết nối ẩn danh, sai mật khẩu, CA lạ và TLS phiên bản cũ; mỗi tài khoản chỉ đọc, ghi được đúng nhánh topic của mình. Có hai ca nhóm thấy cần nêu: ca TC21 cho thấy broker kiểm ACL cả lúc phát di chúc, nên một thiết bị không thể đặt di chúc "offline" giả cho cửa khác; ca TC29 dựng một broker giả có chứng chỉ do CA khác ký, client tin CA của nhóm bị từ chối với lỗi `certificate verify failed` và không gửi mật khẩu đi.

### x.4.3. Chữ ký HMAC và nonce: thử tấn công khi kẻ đã vào được broker

> ✎ [VIẾT LẠI] Ý chính:
> - giả định kẻ tấn công đã có tài khoản trên broker, đọc và ghi được topic lệnh (thay cho cụm "mô hình B")
> - thử 3 lệnh giả lên firmware trên Velxio: không ký → sai_dinh_dang; phát lại lệnh thật → nonce_cu; sửa 1 ký tự chữ ký → ky_sai
> - cả 3 lần cửa vẫn khóa, server ghi 6 cảnh báo
> - tài khoản thử chỉ bật khi demo, bản nộp không có
> Câu cuối liệt kê luật phía server: bỏ, hoặc rút thành "các luật phía server có test tự động".
>
Đây là kịch bản nhóm gọi là mô hình B: giả sử kẻ tấn công đã có một tài khoản trên broker được đọc và ghi topic `lenh`. Nhóm dùng tài khoản thử `ke-tan-cong` (chỉ bật khi demo, bản nộp không có) gửi ba loại lệnh giả tới firmware trên Velxio. Lệnh tự chế kiểu cũ không có chữ ký bị trả `sai_dinh_dang`; phát lại một lệnh `mo` thật vừa bắt được bị trả `nonce_cu`; sửa một ký tự trong chữ ký bị trả `ky_sai`. Cả ba lần cửa vẫn khóa, server ghi 6 cảnh báo. Ngoài ba ca này, các luật phía server như không tự ký lại lệnh, nhớ toàn bộ nonce đã dùng, không ký lệnh nào trong 100 s đầu sau khi khởi động lại, chỉ một tiến trình được ký, đều có test tự động trong `ky-lenh.test.ts`.

> ✎ [GIỮ] Hình x.6.
>
![Hình x.6. Tab Bảo mật sau khi firmware chặn ba lệnh giả của mô hình B: phía trên là cảnh báo của server, phía dưới là các phản hồi từ chối có chữ ký đúng](../word/anh-in/11-bao-mat-tan-cong.png)

### x.4.4. Các kiểu tấn công đã thử

> ✎ [SỬA NHẸ] Viết lại câu dẫn bảng bằng lời mình. Giữ ý giải thích 3 mức: Đã thử, Một phần, Thiết kế.
>
Bảng x.8 đối chiếu sáu kiểu tấn công trong slide chương 4 với những gì nhóm đã thử. Cột "Mức" ghi "Đã thử" khi có phép thử chạy thật, "Một phần" khi mới thử được một phần, "Thiết kế" khi mới chặn bằng thiết kế mà chưa có phép thử.

> ✎ [GIỮ] Bảng x.8. Sửa dòng nguồn.
>
**Bảng x.8. Sáu kiểu tấn công và kết quả thử**

| Kiểu tấn công | Đã thử thế nào | Kết quả | Mức |
| --- | --- | --- | --- |
| Fake Control Server | Broker giả có CA khác hoặc sai tên SAN, thử với client Python, sketch thử TLS và firmware bản nộp | Bị từ chối bắt tay, không gửi mật khẩu (15/15 với sketch thử; 3/3 + 3/3 với firmware) | Đã thử |
| Tấn công cổng mở trên thiết bị | Firmware không có WebServer, OTA hay mDNS; chưa quét cổng ESP32 thật | Chỉ chủ động nối ra broker | Thiết kế |
| Tấn công cổng mở trên máy chủ | Liệt kê cổng đang nghe; nmap 65.535 cổng từ máy ảo WSL2 tới laptop; thử lớp gác web | Cổng đồ án chỉ nghe loopback; nmap thấy broker chỉ mở 8883; Host lạ, Origin lạ đều bị 403. Chưa quét từ máy thứ hai cùng Wi-Fi | Một phần |
| Trộm thông tin đăng nhập | Sai mật khẩu broker; dùng tài khoản lộ để ghi `lenh`; đăng nhập web sai 5 lần | Bị từ chối; lệnh giả bị `ky_sai` / `nonce_cu`; web khóa 300 s | Đã thử |
| Đưa cấu hình, firmware độc | 29 ca tin sai dạng và 10 tin thô qua bộ kiểm của firmware; không có OTA | `tukiem` 52/52; nạp qua USB khi đã mở hộp thì không chặn | Đã thử ở mức giao thức |
| Nghe lén mạng nội bộ | Bắt gói trước / sau TLS; bắt lưu lượng thật của firmware | Không đọc được nội dung khi có TLS; chưa bắt trên sóng Wi-Fi của ESP32 thật | Đã thử |
_Nguồn: `bao-mat/README.md` mục 5 và 10; các tệp trong `bao-mat/bang-chung/`._

### x.4.5. Đối chiếu OWASP IoT Top 10

> ✎ [GIỮ] Bảng x.9. Sửa dòng nguồn.
>
**Bảng x.9. Kết quả theo OWASP IoT Top 10 (bản 2014)**

| Mục | Nhóm đã làm | Trạng thái |
| --- | --- | --- |
| I1 Giao diện web không an toàn | Không có mật khẩu mặc định, băm scrypt, khóa sau 5 lần sai; chặn CSRF và DNS rebinding; SQL tham số hóa | Đã thử (HT21, HT23, HT26) |
| I2 Xác thực, phân quyền yếu | Mật khẩu broker ngẫu nhiên, ACL theo tài khoản; vai trò quản trị và chỉ xem; hai lớp tại cửa (thẻ + vân tay) | Đã thử (TC01–TC21, HT12, HT22); web chưa có hai yếu tố |
| I3 Dịch vụ mạng không an toàn | Broker chỉ một cổng TLS trên loopback, không UPnP, ESP32 không mở cổng | Một phần: chưa quét từ máy khác |
| I4 Thiếu mã hóa / kiểm toàn vẹn | TLS 1.2 trở lên ở mọi chặng MQTT; lệnh và phản hồi có ký HMAC | Một phần: dữ liệu đi lên (nhật ký, trạng thái) chưa ký |
| I5 Quyền riêng tư | Chỉ thu UID, ID vân tay, giờ; mẫu vân tay không rời cảm biến; dữ liệu không lên cloud | Thiết kế; ACL đọc đã thử (TC19) |
| I6 Giao diện cloud | Không dùng cloud | Không áp dụng |
| I7 Giao diện di động | Không có app di động | Không áp dụng |
| I8 Cấu hình bảo mật | Log broker, bảng nhật ký bảo mật ở server, cảnh báo trên web, đổi mật khẩu và làm lại chứng chỉ bằng script | Đã thử (TC36, tab Bảo mật) |
| I9 Phần mềm / firmware | Không có OTA nên không có máy chủ cập nhật để tấn công; chưa có Secure Boot, firmware chưa ký | Thiết kế, còn rủi ro |
| I10 Bảo mật vật lý | ESP32 và relay ở khối phía trong cửa, khối ngoài không giữ bí mật | Thiết kế, chưa làm hộp thật |
_Nguồn: `bao-mat/README.md` mục 6._

## x.5. Đối chiếu mục tiêu ban đầu với kết quả

> ✎ [GIỮ] Bảng x.10. Sửa dòng nguồn.
>
**Bảng x.10. Đối chiếu mục tiêu và kết quả**

| Mục tiêu ban đầu | Kết quả | Mức độ |
| --- | --- | --- |
| Mở cửa bằng thẻ, vân tay; nút Exit luôn mở được | HT01–HT08 đạt trên firmware (Velxio) và thiết bị giả | Đạt (trên mô phỏng) |
| Mở cửa từ xa bằng lệnh được xác thực, có phản hồi | Lệnh HMAC-SHA256 + nonce, phản hồi có ký; HT13, HT25; trễ trung vị 152,5 ms | Đạt (trên mô phỏng) |
| Nhật ký, cảnh báo, phát hiện bất thường | Máy ghi SQLite, kênh cảnh báo, nhật ký bảo mật, gửi lại tin khi rớt mạng (HT18), phát hiện thiếu tin (HT28) | Một phần: dữ liệu đi lên chưa có chữ ký |
| Quản lý thẻ, vân tay tại cửa và từ xa | Thẻ master (HT02); lệnh ký thêm, xóa thẻ, đăng ký, xóa vân tay (HT14, đầu-cuối 18/18) | Đạt (trên mô phỏng) |
| Thống kê và phân tích | SQL thật, nhận xét tự động, CSV, tách dữ liệu mô phỏng (HT19, HT20) | Đạt |
| Bảo mật theo chương 4 | Hai lớp độc lập; 45/45 ca broker; tấn công mô hình B bị chặn; OWASP I1–I10 | Đạt; I3, I4 một phần |
| Hoạt động khi mất mạng | Cửa chạy tại chỗ, gửi bù và gửi lại khi có mạng (HT17, HT18, HT18b) | Đạt (trên mô phỏng) |
| Khóa khi mất điện (fail-secure) | Chọn chốt và relay theo hướng mất điện thì khóa | Chưa: mới có thiết kế, chưa thử trên mạch |
| Chạy trên một máy, không cần Internet | Broker, server, CSDL, mô phỏng đều trên laptop, bật bằng một biểu tượng | Đạt |
| Phần cứng theo khuôn (mạch, PCB, hộp) | Sơ đồ khối, nối dây, nguyên lý, PCB sơ bộ, ngân sách dòng, bản vẽ hộp | Chưa: chưa lắp mạch, chưa có PCB và hộp thật |
| Tiết kiệm năng lượng | Modem sleep, CPU 80 MHz trên mạch thật, tắt đèn nền TFT sau 30 s | Một phần: có trong mã, chưa có số đo dòng |
_Nguồn: tổng hợp từ các mục x.1–x.4; `bao-cao/kien-truc.md` mục 5 và 8._

### x.5.1. Hạn chế

> ✎ [VIẾT LẠI] Hạn chế phần cứng. Ý chính:
> - chưa có nguyên mẫu, mọi kết quả thiết bị đều từ mô phỏng
> - Velxio không thể hiện được: dòng qua relay, sụt áp khi chốt hút, tần số CPU thật, trễ Wi-Fi
> - dòng điện mới lấy từ datasheet, chưa đo
> - firmware mạch thật mới chạy tới setup() trên QEMU, phần mạng chưa chạy
>
Hạn chế lớn nhất là chưa có nguyên mẫu phần cứng. Mọi kết quả của phần thiết bị đến từ mô phỏng, mà Velxio không thể hiện được một số thứ của mạch thật: dòng qua relay, sụt áp khi chốt hút, tần số CPU thật, độ trễ sóng Wi-Fi. Số liệu dòng điện trong phần thiết kế mới lấy từ datasheet, chưa đo. Nhánh firmware cho mạch thật mới biên dịch và chạy tới hết `setup()` trên QEMU, phần mạng của nó chưa chạy.

> ✎ [VIẾT LẠI] Hạn chế bảo mật. Ý chính:
> - tin đi lên (nhật ký, cảnh báo, trạng thái) chưa có chữ ký, chỉ có TLS
> - kẻ đã vào broker có thể chèn nhật ký giả, giả online/offline → sai thống kê (vì vậy I4 chỉ đạt một phần)
> - thu hồi cửa trên web mới chặn ở server, tài khoản broker phải gỡ riêng
> - bắt gói và nmap mới làm trên laptop / WSL2, chưa làm trên Wi-Fi thật hay từ máy khác
>
Về bảo mật, các tin đi lên từ thiết bị (nhật ký, cảnh báo, trạng thái) chưa có chữ ký, chỉ được TLS bảo vệ từng chặng. Nếu kẻ tấn công đã vào được broker, chúng có thể chèn nhật ký giả hoặc giả trạng thái online, offline, làm sai số liệu thống kê; đây cũng là lý do mục I4 chỉ đạt một phần. Việc thu hồi một cửa trên web mới chặn ở server, tài khoản broker của cửa đó phải gỡ riêng. Bắt gói lưu lượng firmware mới làm trong mạng ảo trên laptop và quét nmap mới làm từ máy ảo WSL2, chưa làm trên sóng Wi-Fi thật hay từ một máy khác.

> ✎ [VIẾT LẠI] Ý chính:
> - Velxio thỉnh thoảng panic sau reset mềm, heap hỏng từ trước; chưa rõ do mô phỏng hay firmware ghi tràn → cần chạy thử trên ESP32 thật
> - logger chỉ ghi khi laptop bật; dữ liệu thống kê thật hiện chỉ là dữ liệu kiểm thử
> Nói thật chỗ chưa rõ là điểm cộng, giữ ý này.
>
Một vấn đề nhóm chưa tìm ra nguyên nhân: Velxio thỉnh thoảng bị panic sau lệnh `reset` mềm, lúc đó heap đã hỏng từ trước. Có thể là lỗi của mô phỏng, nhưng cũng chưa loại trừ được khả năng firmware ghi tràn bộ nhớ; cần chạy ngâm có reset trên ESP32 thật để kết luận. Ngoài ra máy ghi chỉ ghi khi laptop bật, và dữ liệu thống kê thật hiện chỉ là dữ liệu của các đợt kiểm thử.

> ✎ [VIẾT LẠI] Kết chương bằng câu của mình, bỏ chữ "Tóm lại". Ý chính:
> - 3 phần chạy được cùng nhau, kết luận nào cũng có bằng chứng, bảo mật được thử kỹ nhất
> - việc quan trọng nhất còn lại: lắp mạch thật, nạp firmware, đo lại các đại lượng mô phỏng không thể hiện được
>
Tóm lại, cả ba phần P1, P2, P3 đều đã chạy được với nhau và có bằng chứng cho từng kết luận, trong đó phần bảo mật được thử kỹ nhất. Việc quan trọng nhất còn lại là lắp mạch thật, nạp firmware và đo lại các đại lượng mà mô phỏng không thể hiện được.
