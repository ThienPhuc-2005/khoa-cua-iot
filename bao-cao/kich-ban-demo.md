# Kịch bản demo (5–7 phút) — bản cuối

> **Bản cuối, cập nhật 13/10/2026 theo vòng sửa 3, khớp `Slide-bao-ve.pptx`** (slide 20 là bảng 6 cảnh này, cùng mốc giờ). **Đã tập dượt
> bằng máy**: `node kiem-thu/tap-kich-ban.mjs` làm đúng thao tác của từng cảnh trên firmware bản nộp
> chạy trong Velxio và bấm giờ phần máy (không tính lời nói). Lần 1: `../bao-mat/bang-chung/tap-kich-ban.json`; lần 2
> (tối 12/10): `../bao-mat/bang-chung/tap-duot-12-10-lan-2.txt`; lần 3 (12/10, 21:49–22:21, lần đầu đi đúng đường
> Velxio trên trình duyệt: Import, Run, bấm nút trên canvas): `../bao-mat/bang-chung/tap-duot-12-10-lan-3.txt`. Các ca riêng lẻ:
> [`bang-test.md`](bang-test.md), số đo: [`do-tre.md`](do-tre.md). **Chưa tập với người thật, chưa có video dự
> phòng** (kế hoạch ở mục 3, phần "Video dự phòng và tập với người thật"). Lần 3 tìm ra bốn việc mà hai lần lái
> bằng `wokwi/chay-velxio.py` không thấy. **Ba việc đầu đã sửa ngày 13/10** (vòng sửa 3, bằng chứng
> `../bao-mat/bang-chung/velxio-trinh-duyet.txt`): `NGON 1` / `NGON 2` không ăn trên Velxio trong trình duyệt (lỗi của
> zip, zip tạo từ 13/10 đã chạy), mô phỏng mạch SPICE của Velxio sập (zip mới tự dọn, 18 lần Run ngày 13/10 không lần nào sập) và bố cục
> 1024×768 (nhật ký cửa chính giờ nằm ngay dưới ô cửa). Muốn có các bản sửa này thì **tạo zip mới ở T−10 bước 6.2**:
> zip cũ vẫn còn cả hai lỗi. Việc thứ tư còn nguyên: **cảnh 5 có thể online lại sau 13,8 s** thay vì ≈ 6 s. Người lái
> từng cảnh: `phan-cong.md` mục 3 (TV1 thiết bị, TV2 tấn công và mạng, TV3 web).

Bố cục màn hình: bên trái là Velxio (ESP32 + RC522 + AS608 + relay + TFT), bên phải là web app. Cả hai nằm trong
một cửa sổ app (tab Mô phỏng, bố cục Demo chia đôi).

## Khớp với slide bảo vệ

Buổi bảo vệ chạy liền một mạch: slide 1–19 (khoảng 11–12 phút nói) → **demo** (7 phút) → slide 21–22 (kết luận, hỏi
đáp). Thứ tự người nói và thời lượng từng slide: `phan-cong.md` mục 2.

| Lúc                       | Trên màn chiếu                       | Ai làm                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trước khi lên             | PowerPoint mở sẵn slide 1            | Cửa sổ app đã chạy đủ mục 0 (T−10), để ở tab Mô phỏng, bố cục Demo chia đôi; terminal TV2 mở sẵn                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Slide 19 (TV3 nói ≈ 45 s) | slide 19                             | Chỉ khi màn chiếu **không** nhân bản (có Presenter View): TV1 Run lại Velxio trong cửa sổ app theo thứ tự thẻ **Code** → **Stop** → **Run** → thẻ **Circuit** (cửa sổ hẹp: Stop / Run chỉ có ở thẻ Code; ô code để nguyên ở đầu tệp, xem T−10 bước 6.4). Từ lúc bấm Run tới lúc Serial in `[MQTT] Da noi TLS` mất 12,7–17,8 s (đo 13/10), web thấy online ngay sau đó. Kiểm nhãn "SPICE 28 nets", rồi `DAT THE 1` → `DAT THE 2` (3 s) để giờ trên nhật ký khớp đồng hồ (đồng hồ Velxio chậm dần). Màn chiếu nhân bản thì làm việc này ở đầu cảnh 0 |
| Hết slide 19              | Slide 20 (bảng 6 cảnh, mốc giờ)      | TV3 nói "sau đây là demo"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Bắt đầu demo              | Alt+Tab sang cửa sổ app              | TV1 nói cảnh 0, 1; giữ nhịp theo cột "Thời điểm" ở mục 1 (cùng mốc với slide 20)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Cuối cảnh 2 (≈ 1:50)      | cửa sổ app                           | TV2 chạy `tan-cong-b.mjs --sau 25` (mục 4) ngay trước cảnh 3, **không chạy sớm hơn**: script chỉ chờ 120 s cho lệnh Mở                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Hết cảnh 6 (≈ 6:40)       | Alt+Tab về PowerPoint, sang slide 21 | TV3 nói hạn chế, kết luận, rồi slide 22 mời hỏi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Demo hỏng không cứu được  | Slide 14 → 17 → 19 (kết quả đã chạy) | **Chưa có video quay sẵn** (kế hoạch quay ở mục 3). Người đang nói chuyển sang slide 14 (tấn công), 17 (thống kê), 19 (đo trễ) và ảnh trong `bao-cao/anh/` (vd `11-bao-mat-tan-cong.png`, `04-mo-phong-demo.png`)                                                                                                                                                                                                                                                                                                                                  |

Cảnh nào khớp slide nào (để trả lời câu hỏi sau demo): cảnh 1–2 ↔ slide 7 (máy trạng thái cửa); cảnh 3 ↔ slide 11
(lệnh ký HMAC + nonce); cảnh 4 ↔ slide 10, 14 (hai lớp, kết quả tấn công); cảnh 5 ↔ slide 6 (hàng đợi gửi bù) và
slide 19 (lỗi HT18, đã sửa); cảnh 6 ↔ slide 17 (SQL thật). Số trên slide 20 lấy từ hai buổi tập dượt bằng máy ở mục 1:
web thấy sự kiện sau 0,07–0,19 s, phản hồi ký sau 156–178 ms, web báo offline sau 30–47 s (47,1 s là lần HT18 chạy lại
12/10 lúc 22:55, `bang-test.md`), màn TFT đổi WIFI sau 45–61 s, online lại 6–14 s sau khi nối mạng (lần 1, 2: 5,8–6,3 s;
lần 3: 13,8 s, `../bao-mat/bang-chung/tap-duot-12-10-lan-3.txt` mục D).

Nút giả trên Velxio (nhớ đúng, kịch bản cũ đã nhầm): **`DAT THE 1` = thẻ master** A1:B2:C3:D4 (vào chế độ quản trị,
không mở cửa) · **`DAT THE 2` = thẻ đúng** DE:AD:BE:EF (sau khi thêm ở T−10) · **`NGON 1` = vân tay đúng** (ID 1,
chip AS608 giả đăng ký sẵn) · **`NGON 2` = ngón lạ** · `EXIT` = nút trong nhà.

Trên mạch của zip mới, bốn nút của chip nối vào: `DAT THE 1` = GPIO 33, `DAT THE 2` = 34, `NGON 1` = 35, `NGON 2` = 36
(`EXIT` = 32 như cũ). **Cách bấm:** bấm bằng chuột, nhấn rõ khoảng 0,1 s. Velxio bỏ qua cú bấm giữ dưới khoảng 20 ms ở
mọi nút (kể cả `EXIT`), nên chạm nhẹ trên touchpad (tap-to-click) có thể không ăn. Đo 13/10: giữ từ 50 ms trở lên thì ăn.

## 0. Trước giờ demo 10 phút (T−10)

1. Cắm sạc laptop. Đã tắt chế độ ngủ, tắt màn hình tự tắt, tạm dừng Windows Update, đóng mọi ứng dụng chat / mail.
   **Thông báo trình duyệt** (cảnh 2: khóa tạm, thẻ master; cảnh 4: lệnh bị từ chối, cảnh báo bảo mật) — chọn một
   trong hai, cả nhóm thống nhất từ hôm trước:
   - **Muốn khán giả thấy banner thông báo của Chrome: KHÔNG bật chế độ Không làm phiền** (Windows 11 giấu cả banner
     của Chrome khi bật; hoặc bật nhưng thêm Chrome vào danh sách ưu tiên). Cấp quyền từ hôm trước, ngay trong cửa sổ
     app (launcher mở Chrome `--app` bằng hồ sơ Chrome mặc định, nên quyền được giữ): tab **Cài đặt** → khung **"Thông
     báo trình duyệt"** → **"Xin quyền thông báo"** → Cho phép → tích **"Hiện thông báo"** → **"Gửi thử"** phải thấy
     banner góc màn hình. Vì không bật Không làm phiền nên phải đóng hết ứng dụng chat / mail, kẻo tin nhắn riêng hiện
     lên màn chiếu. Các buổi tập bằng máy chưa kiểm banner này: thử ở buổi tập với người thật.
   - **Bật Không làm phiền** (ít rủi ro hơn): ở cảnh 2, 4 **chỉ dựa vào khung cảnh báo đỏ trong app**, không hứa với
     hội đồng là có thông báo trình duyệt.
2. **Tắt VPN Surfshark** (bật VPN có thể làm WSL mất mạng).
3. Gõ `wsl` một lần cho WSL và Docker chạy; broker tự lên (`--restart unless-stopped`). Kiểm:
   `MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- bash chay-broker.sh --trang-thai`
   → `khoacua-broker` đang chạy, `velxio` nối mạng `khoacua` ở `10.89.0.20`.
4. Bấm đúp `Khoa-Cua.exe`: bật Velxio, server, mở cửa sổ app. Đăng nhập web bằng mật khẩu quản trị **đã đổi ở mục
   "Hôm trước"** (bước bắt buộc). Đừng gõ tay chuỗi ngẫu nhiên 24 ký tự trong `bi-mat/mat-khau-web-thu.txt`: sai 5 lần
   là khóa đăng nhập 5 phút, và trong 5 phút đó gõ đúng mật khẩu cũng bị chặn (HT21).
5. **Server bật xong phải chờ ít nhất 2 phút mới bấm lệnh đầu tiên.** Luật 8 của giao thức: 100 s đầu sau khi
   server khởi động không ký lệnh nào; giao diện hiện dải vàng "Server vừa khởi động — còn N s mới ký lệnh". Ở bố cục
   Demo chia đôi dải này nằm giữa hàng "Cửa:" và ô cửa, đẩy ô cửa và nhật ký xuống; hết 100 s thì dải tự mất.
6. Velxio: nạp firmware bản nộp vào iframe ở tab Mô phỏng.
   1. **Tắt mọi `chay-velxio.py` đang chạy** (của buổi tập bằng máy): nó và iframe cùng đăng nhập broker bằng tài
      khoản `cua-chinh`, cùng client id, sẽ đá nhau liên tục.
   2. **Bắt buộc tạo zip MỚI** (từ 13/10) **ra thư mục tạm, ngoài kho mã**. Zip ngày 12/10 trở về trước còn lỗi `NGON`
      và lỗi SPICE, dù vẫn nạp và chạy được. Lệnh (PowerShell; Git Bash thì thay `%TEMP%\khoa-cua-demo` bằng
      `"$TEMP/khoa-cua-demo"`):
      `cd khoa-cua/wokwi && python sang-velxio.py ../firmware-ban-nop --ra %TEMP%\khoa-cua-demo`
      → ra `firmware-ban-nop.velxio.zip` trong thư mục đó. **Zip này chứa mật khẩu MQTT và K_cua** (`cau-hinh.h`
      được chép vào sketch): không gửi cho ai, **xóa cả thư mục tạm ngay sau buổi demo**. Không tạo zip trong
      `khoa-cua/` (vẫn bị `.gitignore`, nhưng dễ bị bỏ quên — zip cũ ngày 12/10 đã phải dọn ở vòng sửa 2).
      Cách nhận zip mới sau khi Import: dòng 2 của sketch là `#include "soc/gpio_periph.h"`; console trình duyệt không
      có `Pin 0 not found`; trên mạch, 4 nút nối vào GPIO 33 / 34 / 35 / 36 (`DAT THE 1` / `DAT THE 2` / `NGON 1` /
      `NGON 2`). Chỉ liếc đầu sketch, đừng cuộn xuống: từ khoảng dòng 57 là phần `cau-hinh.h` có mật khẩu. (Dấu thứ ba,
      dòng `// [Velxio] guong giu muc nha (1) ...` ở đầu `setup()`, nằm gần cuối sketch: chỉ cuộn tới khi màn chiếu
      chưa nối, vì phải đi qua phần `cau-hinh.h`.)
   3. Trong iframe (thao tác thật ở lần tập 3):
      - Mỗi lần Velxio tải mới đều hiện hộp **"Start a new project"**: bấm **Cancel**. Lỡ bấm một mẫu là mất cả
        workspace, phải Import lại.
      - Menu **File → Import project**, chọn zip đó.
      - Hộp **"Required libraries"** đòi cài 7 thư viện: bấm **Skip** (thư viện đã có sẵn trong máy chủ biên dịch).
        Hộp "Start a new project" hiện lại thì Cancel lần nữa.
   4. Căn khung nhìn mạch trước (canvas chỉ kéo được khi chưa Run): dùng nút **−** / **+** của canvas, thu còn khoảng
      **81 %**, kéo khung code sang một bên; khi kéo canvas thì **nắm vào chỗ trống**, kéo trúng linh kiện là dời nó đi
      (lần 3 đã kéo lệch đèn LED). Phải thấy đủ: màn TFT, nút `EXIT` (bên trái ESP32) và 4 nút `DAT THE 1/2`,
      `NGON 1/2`. Việc này mất khoảng 1,5 phút: làm từ hôm trước, ghi lại mức zoom.
      - **Thứ tự thao tác trong iframe ở cửa sổ hẹp (1024×768).** Velxio chuyển sang hai thẻ **`</> Code`** và
        **`Circuit`**; nút **Run / Stop chỉ có ở thẻ Code** (thẻ Circuit không có). Mỗi lần chạy (lần đầu, Run lại sát
        giờ, sau khi gỡ SPICE) đều đi: thẻ **Code** → **Stop** (nếu đang chạy) → **Run** → thẻ **Circuit** để nhìn mạch
        và bấm nút. App hiện dòng nhắc vàng "Velxio hẹp: ▶ Run ở thẻ Code, bấm nút ở thẻ Circuit". Ở thẻ Code, **để ô
        code nguyên ở đầu tệp, đừng cuộn**: nội dung `cau-hinh.h` (mật khẩu MQTT, K_cua) bắt đầu từ khoảng dòng 57 của
        sketch, màn chiếu nhân bản thì khán giả thấy.
      - Đợi Serial in `[MQTT] Da noi TLSv1.2`; web thấy `cua-chinh` online ngay sau đó. Đo 13/10 với zip mới
        (`../bao-mat/bang-chung/velxio-trinh-duyet.txt` mục 4, 6, 8 và vòng kiểm độc lập): từ lúc bấm Run tới dòng đó
        **12,7–17,8 s**; bắt tay TLS 5,2 s (lần chạy trong iframe của app). Lần Run đầu tiên sau khi tạo zip mới phải
        biên dịch lại, chậm thêm khoảng 8 s: làm lần Run đầu ở T−10, đừng để tới lúc demo. Số cũ (12/10, zip cũ): bắt tay
        TLS 4,9–6,5 s, web thấy online 14–18 s sau Run (`../bao-mat/bang-chung/tap-duot-12-10-lan-3.txt` mục A4). Số ở
        80 MHz của mạch thật phải đo trên ESP32 thật: Velxio không mô phỏng tần số CPU.
   5. Kiểm **mô phỏng mạch** của Velxio trước khi đi tiếp. Với bản nộp, nhãn bình thường trên canvas là **"SPICE 28
      nets"**. Lần tập 3 SPICE sập 2/3 lần Run. Nguyên nhân: Velxio lâu không dựng lại mạch thì ngspice tràn ngăn xếp.
      Zip mới tự bắt Velxio dựng lại mạch mỗi 10 s; đo 13/10: 3 lần Run × 10 phút (có quãng nghỉ 150 s không bấm gì), rồi
      thêm 15 lần Run ở hai vòng kiểm sau (có lần nghỉ 155–166 s rồi mới bấm), 0 lần sập; tối đa khoảng 220 lệnh `op`
      giữa hai lần dựng lại mạch, ngưỡng sập đo được khoảng 1500–2300.
      - **Dấu hiệu SPICE đã sập:** nhãn **"SPICE 0 nets"**, mọi nút trên canvas chết (bấm mà nhật ký im), console trình
        duyệt có `[circuit-sim] solve failed: Maximum call stack size exceeded` rồi `memory access out of bounds`.
      - **Sự kiện ma:** ngay sau Run mà nhật ký có dòng "Từ chối · Vân tay (ngón lạ)" hoặc "Mở cửa · Vân tay 1" không ai
        bấm. Lần tập 3 thấy nó cùng buổi với SPICE sập, nhưng nguyên nhân là zip cũ (chân nút vân tay chưa có mức nghỉ
        lúc khởi động); zip mới không còn. Thấy nó thì kiểm nhãn SPICE và tạo zip lại theo bước 6.2.
      - **Cách gỡ (khoảng 1 phút):** **Stop → Run trong cùng trang KHÔNG đủ** (ngspice đã hỏng, nhãn vẫn 0 nets). Làm
        đủ: thẻ Code → **Stop** → bấm **"Tải lại Velxio"** của app (OK ở hộp xác nhận) → **Cancel** ở hộp "Start a new
        project" → **File → Import project** lại zip → **Skip** → thẻ **Code** → **Run** → thẻ **Circuit** → chờ online
        → thêm lại thẻ (`DAT THE 1` rồi `DAT THE 2` trong 10 s). Tải lại là mất mạch, nên **để sẵn zip suốt buổi** (xóa
        sau buổi demo). **Sập giữa demo thì không gỡ trước hội đồng: chuyển sang `cua-gia`** (mục 2, dòng đầu bảng).
   6. Web thấy cửa `cua-chinh` **online**, có nonce.
7. **Velxio xóa flash mỗi lần Run**, nên danh sách thẻ (NVS) về **0 thẻ**. Thêm lại thẻ đúng, một trong hai cách (đã
   thử, HT02 / HT14): (a) bấm `DAT THE 1` (master, TFT hiện "QUAN TRI 10 s") rồi trong 10 s bấm `DAT THE 2` → nhật ký
   "Thêm thẻ bằng thẻ master"; hoặc (b) tab Người dùng & Thẻ / lệnh `them_the` DE:AD:BE:EF từ web → `da_them_the`.
   **Vân tay không cần đăng ký**: chip AS608 giả có sẵn ngón 1 ở ID 1 ngay sau Run (HT04).
   7b. **Bấm thử đủ 5 nút** theo thứ tự: `DAT THE 2` (mở) → `NGON 2` (từ chối, sai 1) → `NGON 1` (mở, sai về 0) →
   `EXIT` (mở). Mỗi nút phải ra một dòng nhật ký trên web trong chưa tới 1 s. Bấm bằng chuột, nhấn rõ khoảng 0,1 s
   (chạm nhẹ touchpad có thể không ăn). `NGON 1` / `NGON 2` im lặng là đang dùng zip cũ: tạo zip lại (bước 6.2) rồi
   Import lại. Nút nào cũng im là SPICE đã sập (bước 6.5).
8. Đặt tên ở tab Người dùng & Thẻ: thẻ DE:AD:BE:EF và vân tay ID 1 (vd "Chủ nhà"). **Làm lại bước này mỗi lần chuẩn
   bị**: lần tập thứ hai thấy tên đặt từ lần trước đã không còn (chỉ còn tên mẫu). Không đặt thì nhật ký chỉ hiện mã;
   đặt rồi thì hiện "Thẻ DE:AD:BE:EF (Chủ nhà)" (đã thử 12/10, hai lần).
9. Thiết bị giả `cua-gia`: **chỉ bật khi cần dự phòng** (bật ở tab Thiết bị giả, online sau chưa tới 1 s, HT16). Bố
   cục Demo chia đôi giờ chỉ hiện ô của cửa đang chọn ở hàng **"Cửa:"** (`cua-chinh` / `cua-gia` / `Mọi cửa`, mặc định
   `cua-chinh`), nên `cua-gia` bật sẵn không còn đẩy nhật ký xuống (lỗi gặp ở lần tập 3,
   `../bao-mat/bang-chung/tap-duot-12-10-lan-3.txt` mục A3). Chỉ khi chọn `Mọi cửa` thì nhật ký mới trộn sự kiện của
   nó, và `Mọi cửa` chỉ hiện ô `cua-gia` khi nó online.
10. Tab Thống kê & Phân tích đã có dữ liệu (nhật ký những ngày trước và của buổi kiểm thử 12/10).
11. Terminal của TV2 mở sẵn (trong WSL cho các lệnh docker, PowerShell / Git Bash cho script Node), chữ ≥ 16 pt,
    các lệnh ở mục 4 dán sẵn.
12. Máy chiếu: đặt 1024×768 (hoặc nhân bản màn hình), kiểm từng tab không vỡ bố cục. Ở tab Mô phỏng, bố cục Demo
    chia đôi: cột phải có hàng **"Cửa:"** `[cua-chinh] [cua-gia] [Mọi cửa]`, mặc định đã chọn `cua-chinh`; bên dưới
    là ô Cửa chính và ngay dưới nó là nhật ký `cua-chinh` (tự cuộn bên trong khung, không phải cuộn trang), nên cảnh 1
    thấy ngay dòng mới mà không phải lọc hay cuộn. Rời bố cục Demo rồi quay lại thì hàng Cửa về lại `cua-chinh`.
    iframe Velxio để ở thẻ **Circuit**. Nhãn nút trên canvas nhỏ khi chiếu: người lái đọc tên nút thành tiếng khi bấm.
13. Mở sẵn thư mục `bao-cao/anh/` (ảnh giao diện chụp từ app thật: `11-bao-mat-tan-cong.png` cho cảnh 4,
    `04-mo-phong-demo.png` cho cảnh 1–3, `06-thong-ke.png` cho cảnh 6). **Chưa có video dự phòng** (checklist mục 3);
    ảnh trong `bao-mat/bang-chung/anh-kiem-thu/` là ảnh kiểm thử (HT18, HT27 trước / sau khi sửa), không dùng để thay demo.
14. Mở `bao-cao/Slide-bao-ve.pptx` ở slide 1 (chế độ trình chiếu). Thử Alt+Tab qua lại giữa PowerPoint và cửa sổ
    app một lần; sau mỗi lần chuyển, cửa sổ app vẫn phải ở tab Mô phỏng, bố cục Demo chia đôi (iframe Velxio không
    tải lại).

Không chạy `bash broker/kiem-tra-broker.sh` **và cả `python broker/kiem-tra-windows.py`** sát giờ demo: cả hai gửi tin
thử vào topic thật của các cửa. Chạy từ hôm trước **và chỉ khi server dashboard đang tắt**: server đang chạy sẽ ghi các
tin thử thành cảnh báo `lenh_la` trong bảng `bao_mat`, nhận tin `ketnoi` của `cua-sau` (gặp thật lúc 20:16 ngày 12/10),
và ca W02 của `kiem-tra-windows.py` ghi chuỗi "kiem-tra-broker kt-win-…" vào `cua-gia/nhatky` thành một dòng "Tin sai
hợp đồng" (gặp thật lúc 21:49:40 ngày 12/10, `../bao-mat/bang-chung/tap-duot-12-10-lan-3.txt` mục F); các dòng đó nằm lại trong tab Bảo mật suốt buổi demo.

**Đồng hồ ESP32 ảo của Velxio chạy chậm** ≈ 5 % kể từ lúc Run (đo 12/10: chậm ≈ 3,3 s mỗi phút; lệch 14,5 s sau 4,4
phút, 20 s sau 7 phút, 30,2 s sau 9 phút). Lỗi giao diện HT27 do đồng hồ này gây ra (ô cửa hiện "còn 0 s" ngay khi vừa
khóa, dải "thiết bị treo?" giả) **đã sửa ngày 12/10 tối và chạy lại đạt**: tin `trangthai` sống giờ tính tuổi theo lúc
server nhận (`bang-test.md`, HT27). Còn lại một hệ quả: giờ của từng sự kiện trong nhật ký là giờ `t` của thiết bị, nên
càng để Velxio chạy lâu thì giờ trên nhật ký càng chậm so với đồng hồ treo tường (theo lịch cũ — Run ở T−10, rồi slide
1–19 mất ≈ 12 phút — tới cảnh 0 đã chậm hơn 1 phút). Muốn giờ khớp thì **Run lại Velxio sát lúc demo** (dòng "Slide 19"
ở bảng "Khớp với slide", hoặc đầu cảnh 0): thẻ Code → Stop → Run → thẻ Circuit, chờ online (12,7–17,8 s), rồi thêm lại
thẻ bằng `DAT THE 1` → `DAT THE 2`. Không phải Import lại: Stop → Run giữ nguyên zip đã nạp. Với zip mới, SPICE đã
chạy 3 lần × 10 phút không sập (T−10 bước 6.5), nên Run lại sát giờ chủ yếu để giờ khớp; chưa thử chạy liền hàng giờ,
nên Run lại vẫn là cách an toàn. Sau khi Run lại, kiểm nhãn "SPICE 28 nets" trước cảnh 0. Mạch thật (NTP chuẩn) và
thiết bị giả không bị.

## 1. Kịch bản

Cột "Máy chạy" là thời gian phần máy đo trong các buổi tập dượt 12/10, ghi thành khoảng (lần 1 / lần 2 bằng máy, tổng
≈ 99 s và ≈ 118 s; lần 3 trên trình duyệt chỉ đo cảnh 4–6); phần còn lại là lời nói. Mỗi lần chạy một khác, đừng coi một con số là cố định.

| Thời điểm   | Cảnh                         | Ai lái   | Làm                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Khán giả phải thấy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Máy chạy (đo 12/10)                                                                                                                                                                                                              |
| ----------- | ---------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00 – 0:20 | **0. Giới thiệu màn hình**   | TV1      | Chỉ Velxio (linh kiện, chân) và web (ô cửa, nhật ký). Nếu chưa Run lại ở slide 19 thì Run lại ngay bây giờ: thẻ Code → Stop → Run → thẻ Circuit (ô code để ở đầu tệp), nói trong lúc chờ online (12,7–17,8 s), kiểm nhãn "SPICE 28 nets", thêm lại thẻ `DAT THE 1` → `DAT THE 2`. Cảnh này khi đó dài thêm khoảng 20 s                                                                                                                                                                                                                                                                             | Cửa `online`, trạng thái **khóa**, 1 thẻ đã lưu                                                                                                                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                |
| 0:20 – 1:10 | **1. Mở tại chỗ**            | TV1      | Bấm `DAT THE 2` (thẻ đúng) → `NGON 1` (vân tay đúng) → `EXIT`; mỗi lần chờ cửa tự khóa lại. Bấm chuột, nhấn rõ ≈ 0,1 s                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Mỗi lần: relay hút, đèn qua relay sáng ≈ 4 s rồi tắt, TFT báo mở, còi bíp. Web hiện ngay dòng nhật ký "Mở cửa · Thẻ / Vân tay / Nút Exit" (SSE; nhật ký `cua-chinh` nằm ngay dưới ô cửa ở bố cục Demo), có tên người nếu đã đặt ở T−10                                                                                                                                                                                                                                                                         | 14,6–17,7 s cho cả 3 lần; web thấy sự kiện **0,07–0,19 s** sau khi bấm; cửa mở 4,2–4,4 s                                                                                                                                         |
| 1:10 – 2:00 | **2. Sai 5 lần → khóa tạm**  | TV1, TV3 | Bấm `NGON 2` (ngón lạ) 5 lần, cách nhau ≈ 2 s. Trong lúc khóa: bấm `DAT THE 2` (thẻ đúng → bị từ chối), bấm `EXIT` (vẫn mở). TV3 bấm **Hủy khóa tạm** (một lần bấm) **trong 30 s khóa**: lỡ hạn thì khóa tự hết mà bậc khóa vẫn giữ 1                                                                                                                                                                                                                                                                                                                                                              | Lần thứ 5: khóa tạm 30 s bậc 1, TFT "KHOA TAM 30s M1" đếm ngược, còi dài. Web: khung cảnh báo đỏ trong app, cộng banner thông báo của Chrome nếu nhóm chọn không bật Không làm phiền (T−10 bước 1); đếm ngược trên web và trên TFT khớp nhau (HT27 đã sửa). Thẻ đúng: "Từ chối · Đang khóa tạm". Hủy từ web kịp lúc → hết khóa, bậc khóa về 0 (lỡ hạn 30 s thì bậc giữ 1, lần khóa sau 60 s — nói đúng như vậy). Nói: không ai hủy và không có lần mở đúng xen giữa thì lần sau 60 s, rồi 5 phút (bậc lưu NVS) | 17,5–19,1 s; vào khóa ngay ở lần thứ 5; hủy khóa xong sau 175–194 ms                                                                                                                                                             |
| 2:00 – 2:40 | **3. Mở từ web, lệnh có ký** | TV3, TV2 | **Trước khi bấm**: TV2 đã chạy `node kiem-thu/tan-cong-b.mjs --sau 25` (đang nghe, mục 4). TV3 bấm **Mở**, **dừng nửa giây**, bấm "Bấm lần nữa để mở" trong 3 s (hai cú sát nhau bị coi là nhấp đúp, bỏ qua)                                                                                                                                                                                                                                                                                                                                                                                       | Cửa mở; web báo "✓ Mở cửa: Đã mở cửa" (phản hồi `da_mo` có chữ ký, server kiểm đúng). Ô cửa đổi sang **nonce mới** ngay sau lệnh. Terminal TV2 in "BẮT ĐƯỢC lệnh mở thật": `id`, `nonce`, `ky` — đây là thứ kẻ nghe trộm broker thấy; **không** có khóa. (Tab Bảo mật không hiện nonce/ky của lệnh)                                                                                                                                                                                                            | 0,2 s: `xong/da_mo` sau **156–178 ms** (trung vị 20 lần: 152,5 ms)                                                                                                                                                               |
| 2:40 – 3:40 | **4. Tấn công**              | TV2      | **TV2 bấm tab Bảo mật.** Script của TV2 tự làm, 25 s sau khi bắt được lệnh (`--sau 25`; với `--sau 3` cũ thì cả ba lệnh đã đi xong 3–7 s sau cú bấm Mở, giữa cảnh 3): (c1) lệnh **tự chế** kiểu v1, (b) **phát lại** nguyên vẹn lệnh `mo` vừa bắt, (c2) lệnh bắt được + nonce hiện tại + **sửa một ký tự** chữ ký. Thứ tự (c1) trước (b) là bắt buộc: phát lại ngay sau lệnh thật thì thiết bị bỏ im lặng (trùng id). Xong thì (a) nối broker **không mật khẩu** qua 8883 + TLS, xem log broker, rồi **ngắt mạng Velxio** (mục 4)                                                                  | (c1) `sai_dinh_dang`, (b) `nonce_cu`, (c2) `ky_sai`, **cửa không mở**. Tab Bảo mật: "Phản hồi từ chối của thiết bị" có **3 dòng mới nhất trên cùng** (danh sách hiện cả lịch sử của các lần tập trước), "Cảnh báo bảo mật" có lệnh lạ trên broker, lệnh lặp lại / phát lại bị chặn, phản hồi cho lệnh không do server gửi. (a) "Connection Refused: not authorised." (mã thoát 5), log broker có dòng "… disconnected, not authorised."                                                                        | 8–9 s (3 lệnh cách nhau 2 s; lệnh docker (a) 0,5–0,8 s; grep log 0,1 s; ngắt mạng 0,2 s)                                                                                                                                         |
| 3:40 – 5:40 | **5. Rớt mạng → gửi bù**     | TV2, TV1 | Đầu cảnh: quay lại tab Mô phỏng → bấm "Demo chia đôi" (bấm tab Mô phỏng chỉ về bố cục Đầy đủ; hoặc Alt+← trong cửa sổ app). Chờ web báo offline. **TV1 quẹt thẻ khi dòng đầu TFT đã đổi từ "MQTT" sang "WIFI"** (firmware tự biết mất broker; tin xếp hàng rồi gửi bù). Quẹt sớm hơn cũng không mất: firmware bản nộp gửi lại các tin của khoảng mù sau khi nối lại, web hiện kèm nhãn "gửi lại" (HT18 đã sửa) — zip phải sinh từ firmware hiện tại (T−10 bước 6.2). Quẹt `DAT THE 2`. TV2 nối lại mạng **ngay sau khi TV1 quẹt**, đừng để quá 1,5 phút kể từ lúc ngắt, vừa nói vừa chờ cửa online | Web: cửa **offline** sau 30–47 s kể từ lúc ngắt (keepalive 30 s × 1,5 kể từ gói cuối). TFT đổi WIFI sau **45–61 s**, có thể **chậm hơn web tới ≈ 15 s** (firmware chỉ biết đứt sau ≈ 2 × keepalive). Cửa vẫn mở bằng thẻ. Nối lại: cửa online sau **6–14 s** (lâu khi lần bắt tay đang dở lúc mất mạng phải chờ hỏng ≈ 18 s rồi thử lại), sự kiện lúc mất mạng hiện ra với **giờ gốc** của thiết bị. Mất mạng tổng ≈ 50–70 s                                                                                   | 58–80 s: lần 1 / 2: offline sau 45,3–45,9 s, TFT đổi WIFI sau 46,0 / 60,9 s, mất mạng tổng 52 / 66 s, online lại 5,8–6,3 s sau khi nối; lần 3 (≈ 77 s): offline 33,8 s, TFT 49,6 s, quẹt ở 62,5 s, online lại 13,8 s sau khi nối |
| 5:40 – 6:40 | **6. Thống kê và phân tích** | TV3      | Tab Thống kê & Phân tích; mở một câu SQL hoặc xuất CSV                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Lượt mở theo giờ / ngày, theo cách mở, tỉ lệ từ chối, thẻ lạ thử nhiều lần, thời gian online, nhận xét phân tích; CSV mở được bằng Excel (có BOM)                                                                                                                                                                                                                                                                                                                                                              | tức thì; hôm 12/10: 4 nhận xét cho `cua-chinh` (5 cho cả nhà, HT19), CSV 890 dòng                                                                                                                                                |

Tổng khoảng 7 phút, khớp mục 2 của `phan-cong.md` và slide 20. Ghi chú về số liệu cảnh 2: `tap-kich-ban.json` (lần 1) ghi
`muc_khoa=1` ngay sau Hủy khóa tạm vì script đọc ảnh chụp `trangthai` **cũ**, trước khi cửa kịp gửi bản mới; lần tập 2
đọc `trangthai` kế tiếp thì ra `muc_khoa 0, sai 0`, đúng với "bậc khóa về 0" (script `kiem-thu/tap-kich-ban.mjs` đã
sửa để chờ `trangthai` kế tiếp, chưa chạy lại). Demo dừng ở cảnh 6: bảng OWASP và kết quả tấn công đã
có ở slide 13–14 (TV2), phần hạn chế và kết luận do TV3 nói ở slide 21. Cảnh 5 là cảnh khó đoán thời gian nhất, đã đo: web báo
offline sau 30–47 s; TFT đổi WIFI sau 45–61 s; TV2 nối lại ngay sau khi TV1 quẹt thì online lại sau **6–14 s**; nối lại
khi TFT còn "MQTT" (firmware chưa biết đứt, như HT18 chạy lại 12/10 lúc 22:55–22:59) thì online lại sau 15,3–20,9 s; **để mất
mạng lâu (≥ 2–3 phút) thì firmware đã lùi tới bậc chờ 30–60 s**, đo được 37,2 s sau khi nối với lần mất mạng 171 s.
Online lại lâu khi firmware đã bắt đầu bắt tay lúc mạng còn đứt: lần 2 bắt tay kéo dài 9,8–10 s; lần 3 lần bắt tay đó
hỏng sau 18,1 s (`mbedtls -0x0001`), chờ 2,1 s rồi bắt tay lại 5,5 s, nên online 13,8 s sau khi nối. Con số ≈ 6 s chỉ
đúng khi firmware bắt tay sau lúc mạng đã có lại. Nếu cảnh 4 kéo dài, TV2 nối lại mạng sớm, đừng để quá 1,5
phút.

Câu nói gợi ý cho từng cảnh:

- **Cảnh 1:** "Thẻ và vân tay kiểm ngay trên ESP32, không qua mạng. Web thấy sự kiện chưa tới 0,2 giây sau vì server
  đẩy xuống bằng SSE."
- **Cảnh 2:** "Khóa tạm chỉ chặn thẻ và vân tay; nút Exit bên trong vẫn mở, để người trong nhà không bị nhốt. Hủy từ
  web trong lúc còn khóa là quản trị đã xem xét, nên bậc khóa về 0. Không ai hủy, không có lần mở đúng xen giữa thì lần khóa sau là 60 s,
  rồi 5 phút; bậc khóa lưu NVS nên rút điện cũng không xóa được."
- **Cảnh 3:** "Trình duyệt không giữ khóa. Server ký lệnh bằng HMAC-SHA256 với nonce do cửa phát; cửa kiểm 10 bước rồi
  mới mở, mở xong đổi nonce ngay. Kẻ nghe trộm thấy cả lệnh, cả chữ ký — nhưng không có khóa."
- **Cảnh 4:** "Tài khoản này giả một kẻ đã vào được broker: nó đọc được trạng thái, ghi được lệnh. Broker không chặn
  nó, nhưng lệnh tự chế thiếu chữ ký, lệnh phát lại mang nonce đã dùng, lệnh sửa chữ ký thì sai chữ ký — cửa từ chối
  cả ba, server còn báo động từng lần." Lúc chiếu log broker: "Broker ghi log theo giờ UTC; lệnh này đã đổi sang giờ
  Việt Nam, nên giờ đầu dòng khớp đồng hồ." (Lệnh grep ở mục 4 tự cộng 7 giờ; dán nhầm lệnh cũ không đổi giờ thì nói:
  "15 giờ trong log là 22 giờ ở đây".)
- **Cảnh 0:** nếu hội đồng hỏi vì sao giờ trên nhật ký chậm hơn đồng hồ: "Đó là giờ của thiết bị; đồng hồ ESP32 ảo
  của Velxio chạy chậm khoảng 5 %. Mạch thật lấy giờ NTP thì không bị. Lỗi đếm ngược do đồng hồ này gây ra (HT27) nhóm
  đã sửa: giao diện tính tuổi trạng thái theo lúc server nhận."
- **Cảnh 5:** "Broker không nghe thấy cửa trong 1,5 lần keepalive, tức tối đa khoảng 45 s, thì tự đăng di chúc offline
  thay cho cửa. Cửa vẫn chạy tại chỗ, sự kiện xếp hàng 30 tin. Có mạng lại, cửa nối lại theo bậc chờ tăng dần để
  không dội vào broker, bắt tay TLS, đổi nonce, rồi gửi bù với giờ xảy ra." Nếu hội đồng hỏi "có mất tin không": "Từng
  có một khoảng mù: sự kiện xảy ra lúc cửa **chưa kịp biết** mất mạng (tới ≈ 60 s, khoảng 2 lần keepalive, vì
  PubSubClient chỉ gửi được QoS 0) thì mất — lỗi HT18. Nay firmware giữ bản sao 16 tin vừa gửi, nối lại thì gửi lại,
  server bỏ bản trùng; chạy lại 3/3 lần không mất tin. Quá 16 tin trong khoảng mù thì tin cũ nhất vẫn mất và server báo
  đúng chỗ thiếu nhờ số thứ tự `stt`."
- **Cảnh 6:** "Số liệu lấy bằng câu SQL thật trên SQLite."

## 2. Phương án dự phòng

| Sự cố                                                                                           | Dấu hiệu                                                                                                                     | Làm ngay                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SPICE của Velxio sập (lần tập 3: 2/3 lần Run với zip cũ; zip mới 13/10: 0 lần trong 18 lần Run) | nhãn "SPICE 0 nets"; mọi nút trên canvas không ăn; console có `[circuit-sim] solve failed: Maximum call stack size exceeded` | Còn trước cảnh 0: Stop → Run trong cùng trang **không đủ**. Thẻ Code → Stop → bấm "Tải lại Velxio" của app → Cancel ở hộp "Start a new project" → File → Import project lại zip → Skip → thẻ Code → Run → thẻ Circuit → chờ online → thêm lại thẻ (`DAT THE 1` rồi `DAT THE 2` trong 10 s), ≈ 1 phút (T−10 bước 6.5). **Sập giữa demo: chuyển ngay sang thiết bị giả `cua-gia`**, không gỡ trước hội đồng: tab Thiết bị giả → nút **Bật** (không bấm "Bật kèm tự động"; online sau chưa tới 1 s) → làm tiếp cảnh đang dở bằng các nút ở đó; ở bố cục Demo bấm `cua-gia` trên hàng "Cửa:"; cảnh 4 đổi lệnh tấn công thành `--cua cua-gia`. Nói rõ "đây là thiết bị giả cùng giao thức" |
| Một cú bấm trên canvas không ra sự kiện                                                         | bấm mà nhật ký im, lần khác vẫn ăn                                                                                           | Velxio bỏ qua cú bấm giữ dưới ≈ 20 ms: bấm lại bằng chuột, nhấn rõ ≈ 0,1 s, không chạm nhẹ touchpad. `NGON 1` / `NGON 2` im ngay từ lần thử ở T−10 bước 7b là đang dùng zip cũ: tạo zip lại trước giờ (T−10 bước 6.2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Velxio chậm hoặc treo                                                                           | biên dịch lâu, Serial đứng, nút giả không phản ứng                                                                           | Chuyển sang **thiết bị giả `cua-gia`** (cùng giao thức v2, chạy trong server): làm lại cảnh 1–5 ở tab Thiết bị giả (đã thử đủ HT01–HT17 trên `cua-gia`); ở bố cục Demo bấm `cua-gia` trên hàng "Cửa:" để thấy ô và nhật ký của nó. Nói rõ "đây là thiết bị giả cùng giao thức"                                                                                                                                                                                                                                                                                                                                                                                                        |
| Velxio không nối được broker                                                                    | web thấy `cua-chinh` offline mãi                                                                                             | chạy lại `chay-broker.sh` (nối lại mạng `khoacua`); vẫn không được thì dùng thiết bị giả                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Server không chịu ký lệnh                                                                       | "Server vừa khởi động" / "đã có server khác đang ký"                                                                         | chờ hết 100 s; hoặc tắt server thừa. Chỉ khi chắc không còn server nào mới xóa `bi-mat/may-ky.lock`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Phần mềm phía Windows không nối được broker                                                     | lỗi kết nối tới 8883                                                                                                         | dùng `127.0.0.1`, không dùng `localhost`; WSL phải đang chạy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| WSL mất mạng                                                                                    | broker, Velxio không trả lời                                                                                                 | tắt VPN; `wsl --shutdown` rồi gõ `wsl` lại (mất khoảng 1 phút); không kịp thì chiếu slide 14 → 17 → 19 và ảnh `bao-cao/anh/` (chưa có video)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Máy chiếu làm vỡ giao diện                                                                      | chữ tràn, nút bị che                                                                                                         | thu nhỏ trang (Ctrl −) hoặc dùng màn laptop                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Bấm Mở mà không có gì xảy ra                                                                    | nút vẫn vàng "Bấm lần nữa để mở" rồi về xanh                                                                                 | hai cú bấm quá sát nhau bị coi là nhấp đúp: bấm, dừng nửa giây, bấm lại trong 3 s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Hỏng nhiều thứ cùng lúc                                                                         |                                                                                                                              | **Chưa có video quay sẵn.** Chiếu slide 14 → 17 → 19 và ảnh trong `bao-cao/anh/` (`11-bao-mat-tan-cong.png`, `04-mo-phong-demo.png`, `06-thong-ke.png`); quay xong video (mục 3) thì mở video thay dòng này                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Dự phòng bằng thiết bị giả, rút từ lần tập 3 (chạy được đủ: ngón đúng web thấy sau 0,06 s, khóa 30 s, thẻ đúng bị từ
chối, Exit mở, mất mạng 60 s, tấn công `--cua cua-gia` ra đủ ba mã — `../bao-mat/bang-chung/tap-duot-12-10-lan-3.txt` mục E):

- Bấm một nút ở tab Thiết bị giả thì dòng "✓ … đã gửi" đẩy khối "Thao tác tại cửa" xuống khoảng 20 px vài giây: **nhìn
  nút trước mỗi lần bấm**, đừng bấm theo nhịp ở cùng một chỗ (lần 3 bấm "Ngón lạ" 5 lần thì 4 lần trượt).
- Dự phòng cảnh 2: **TV3 mở sẵn tab Điều khiển** (trên máy khác hoặc một cửa sổ khác của app) để bấm Hủy khóa tạm
  trong 30 s; TV1 bấm ở tab Thiết bị giả. Lỡ hạn thì nói đúng: khóa tự hết, bậc giữ 1, lần sau 60 s.
- Nhớ bật `cua-gia` trước (T−10 bước 9), bấm `cua-gia` trên hàng "Cửa:" của bố cục Demo (mặc định là `cua-chinh`) và
  đổi lệnh tấn công thành `--cua cua-gia`.

## 3. Checklist trước buổi demo

Hôm trước:

- ☐ **Đổi mật khẩu quản trị** ở tab Cài đặt sang mật khẩu cả nhóm nhớ được (≥ 10 ký tự). Bắt buộc: T−10 bước 4 không
  gõ tay mật khẩu ngẫu nhiên.
- ☐ Chạy đủ kịch bản **2 lần liền với người thật**, bấm giờ, so với cột "Máy chạy" ở mục 1. Lần tập bằng máy:
  `node kiem-thu/tap-kich-ban.mjs` cần server + firmware chạy bằng lệnh dưới (thiếu `--giay` thì runner dừng sau
  60 s, giữa cảnh 5; 1500 s đủ cho cả buổi tập) + thẻ DE:AD:BE:EF đã thêm:

  ```bash
  cd khoa-cua/wokwi && python chay-velxio.py ../firmware-ban-nop --giay 1500 --dieu-khien 8799
  ```

  Runner tự đặt mức nghỉ cho chân nút nên **che** lỗi chỉ lộ trên trình duyệt (buổi tập 3): tập bằng máy đạt chưa đủ,
  vẫn phải bấm thử trên Velxio trong cửa sổ app (T−10 bước 7b). **Tắt `chay-velxio.py` trước khi Run trong iframe**
  (cùng tài khoản MQTT `cua-chinh`). Script này hiện còn gọi kẻ tấn công với
  `--sau 3` (kịch bản đã đổi sang `--sau 25`) và ghi đè `../bao-mat/bang-chung/tap-kich-ban.json`: chép tệp đó ra chỗ
  khác trước khi chạy, tới khi script có tham số chọn tệp ra.

- ☐ Tập cả buổi theo slide: slide 1–19 nói ≈ 12 phút (thời lượng từng slide ở dòng đầu ghi chú người nói), demo 7
  phút, slide 21–22 ≈ 1 phút.
- ☐ In ghi chú người nói cho cả ba người (PowerPoint: File → Print → Notes Pages). Màn chiếu nhân bản thì không có
  Presenter View.
- ☐ Chiếu thử `Slide-bao-ve.pptx` ở 1024×768: slide 16:9 bị viền đen trên dưới, chữ nhỏ nhất 12 pt vẫn phải đọc
  được từ cuối phòng.
- ☐ Khi server dashboard đang tắt: `kiem-tra-broker.sh` đạt 36/36, `kiem-tra-windows.py` 9/9; `npm test` (162/162 ngày
  13/10), `npm run build` sạch.
- ☐ Quay video dự phòng (phần "Video dự phòng và tập với người thật" ngay dưới). **Hiện chưa có.**
- ☐ **Bật tài khoản `ke-tan-cong` cho cảnh 4** (bản nộp mặc định không có tài khoản này, `../bao-mat/README.md` mục 2):
  `MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\broker' -- env DEMO_TAN_CONG=1 bash chay-broker.sh`.
  **Ngay sau buổi demo** chạy lại đúng lệnh đó với `DEMO_TAN_CONG=0`: script tự làm đủ 5 bước gỡ (mật khẩu cũ hết dùng
  được). Chạy `chay-broker.sh` không có cờ thì giữ lựa chọn lần trước.
- ☐ Sau buổi demo tắt Velxio: editor và API biên dịch của nó không cần đăng nhập (cổng 3080 giờ chỉ nghe loopback,
  `../bao-mat/README.md` rủi ro 21).
- ☐ Kiểm từng tab ở cửa sổ 1024×768.
- ☐ Chốt chuyện **thông báo trình duyệt** (T−10 bước 1): muốn khán giả thấy banner thì cấp quyền ngay trong cửa sổ app
  (tab Cài đặt → "Thông báo trình duyệt" → "Xin quyền thông báo" → Cho phép, tích "Hiện thông báo", "Gửi thử" phải
  thấy banner) và hôm demo không bật Không làm phiền; không thì bật Không làm phiền, chỉ dựa vào khung đỏ trong app.
- ☐ In sẵn: sơ đồ kiến trúc, bảng OWASP, bảng phân công (phòng khi hội đồng muốn xem giấy).

Video dự phòng và tập với người thật (cả hai **chưa làm**; làm ở buổi tập đầu tiên với người thật):

- ☐ Quay **một video 5–7 phút** đúng 6 cảnh ở mục 1, bằng OBS Studio (quay cả màn hình 1920×1080, 30 khung/s, MP4),
  có **đồng hồ của Windows hiện trên thanh tác vụ** trong khung hình để hội đồng thấy video quay liền một mạch. Quay
  đường chính (Velxio trong cửa sổ app); cảnh nào Velxio hỏng thì quay lại cảnh đó, không cắt ghép giữa cảnh.
- ☐ Chép video vào **máy demo** (`bao-cao/video-du-phong/`, không đưa vào git vì nặng) **và một USB**; mở thử bằng trình
  phát có sẵn của Windows trên máy demo. Có video rồi thì sửa dòng "Demo hỏng không cứu được" ở bảng đầu tệp, T−10
  bước 13 và dòng cuối bảng mục 2 cho trỏ vào video.
- ☐ Cả nhóm **tập ít nhất 2 lần** theo tệp này (T−10 → cảnh 6, có nói), bấm giờ bằng đồng hồ, ghi vào bảng dưới; cảnh
  nào lệch cột "Máy chạy" quá 30 s thì ghi lý do.

| Lần | Ngày, giờ | Ai lái (TV1 / TV2 / TV3) | Đường chạy (Velxio iframe / thiết bị giả) | Tổng thời gian demo | Cảnh lỗi, ghi chú |
| --- | --------- | ------------------------ | ----------------------------------------- | ------------------- | ----------------- |
| 1   |           |                          |                                           |                     |                   |
| 2   |           |                          |                                           |                     |                   |

Mang theo:

- ☐ Sạc laptop, chuột, đầu chuyển HDMI / VGA.
- ☐ **Hotspot riêng** (điện thoại) phòng khi cần mạng. Hệ thống tự nó **không cần Internet**: broker chạy trên laptop,
  nonce không cần NTP. Hotspot chỉ thật sự cần nếu demo mạch thật: ESP32 cần WiFi 2,4 GHz tới laptop, và phải thêm IP
  của laptop vào SAN chứng chỉ, mở cổng 8883 ra mạng (đổi cài đặt hệ thống, người dùng tự làm, xem `../broker/README.md`).

Trên laptop, ngay trước giờ:

- ☐ **Tắt VPN Surfshark.**
- ☐ **Tắt Windows Update** (tạm dừng cập nhật), chế độ ngủ "Không bao giờ" khi cắm sạc, màn hình không tự tắt.
- ☐ Đóng ứng dụng chat / mail. Không làm phiền: **không bật** nếu muốn khán giả thấy banner thông báo của Chrome,
  **bật** nếu nhóm chọn chỉ dựa vào khung đỏ trong app (T−10 bước 1).
- ☐ Máy chiếu **1024×768**; chữ terminal ≥ 16 pt.
- ☐ Làm đủ mục 0 (T−10).

## 4. Lệnh dán sẵn cho TV2 (đã thử 12/10/2026; lệnh xem log đổi giờ thử 13/10)

Lệnh docker chạy trong WSL; PATH gọn để lệnh `docker` không chậm (xem `../broker/README.md`, mục "Sự cố thường gặp").
Cả Windows lẫn WSL không cài công cụ mosquitto, nên dùng chính image của broker. Đo 12/10: mỗi lệnh docker dưới đây
xong trong 0,1–0,8 s (image đã có sẵn; lệnh (a) 0,5 s ở lần tập 1, 0,82 s ở lần tập 2).

```bash
# Trạng thái broker, cổng, IP
bash /mnt/c/dev/iot-hoc/khoa-cua/broker/chay-broker.sh --trang-thai

# Cảnh 4a: nối broker KHÔNG mật khẩu qua 8883 + TLS (giống TC01 của broker) -> phải bị từ chối "not authorised".
# CA (chứng chỉ công khai) đưa vào container qua stdin, giống cách tao-tai-khoan.sh đưa dữ liệu vào image.
# Đã thử 12/10/2026 (2 lần): in "Connection Refused: not authorised.", mã thoát 5 (CONNACK 5); log broker có dòng
# "Client auto-… disconnected, not authorised." (lệnh grep ngay dưới bắt được).
PATH=/usr/sbin:/usr/bin:/sbin:/bin docker run --rm -i --network khoacua --entrypoint sh eclipse-mosquitto:2.0.22 \
  -c 'cat > /tmp/ca.crt && mosquitto_pub -h 10.89.0.10 -p 8883 --cafile /tmp/ca.crt -t khoacua/nhom3-a7f2/cua-chinh/lenh -m thu-an-danh' \
  < /mnt/c/dev/iot-hoc/khoa-cua/bi-mat/ca.crt

# Xem các dòng broker vừa chặn. Log broker ghi giờ UTC (mosquitto.conf: log_timestamp_format %Y-%m-%dT%H:%M:%S);
# vòng while đổi giờ đầu dòng sang giờ Việt Nam (+7) bằng date của WSL. Đã thử 13/10 trên log thật:
# "2026-10-12T16:24:15: Client nmap disconnected, not authorised." in ra "23:24:15 Client nmap disconnected, not authorised."
PATH=/usr/sbin:/usr/bin:/sbin:/bin docker logs --since 2m khoacua-broker 2>&1 | grep -E "not authorised|Denied" \
  | while IFS= read -r d; do echo "$(TZ=Asia/Ho_Chi_Minh date -d "${d%%: *}Z" +%T) ${d#*: }"; done

# Cuối cảnh 4 / cảnh 5: ngắt rồi nối lại mạng của Velxio tới broker (đã thử 6 lần, mã thoát 0)
PATH=/usr/sbin:/usr/bin:/sbin:/bin docker network disconnect khoacua velxio
PATH=/usr/sbin:/usr/bin:/sbin:/bin docker network connect --ip 10.89.0.20 khoacua velxio
```

Cảnh 3–4 (b), (c): app cố ý **không** có nút "thử tấn công" (tab Bảo mật giải thích vì sao). Dùng script kẻ tấn công,
chạy ở thư mục gốc repo (PowerShell / Git Bash), **trước** khi TV3 bấm Mở:

```bash
node khoa-cua/kiem-thu/tan-cong-b.mjs --cua cua-chinh --cho 120 --sau 25
```

Script dùng tài khoản `ke-tan-cong` (không có K_cua, không đăng nhập web), chờ tối đa 120 s để bắt lệnh `mo` thật kế
tiếp, rồi 25 s sau gửi (c1) → (b) → (c2), mỗi lệnh cách 2 s, để cuộc tấn công rơi đúng mốc 2:40 của cảnh 4. Lần tập 2
chạy với `--sau 3` đo được: lệnh đi ở +3,1 / +5,1 / +7,1 s sau khi bắt được lệnh Mở, ba phản hồi từ chối về sau
1,4 / 3,5 / 5,5 s tính từ lệnh tấn công đầu tiên — tức cả cuộc tấn công xong trong lúc TV3 còn đang nói cảnh 3. Nó không đọc được `phanhoi` (ACL chặn), nên kết quả xem
trên web. Đã thử 12/10: phản hồi `sai_dinh_dang`, `nonce_cu`, `ky_sai` (`ok:false`), cửa vẫn khóa; server ghi 6 cảnh
báo (`lenh_la` ×2, `phanhoi_id_la` ×2, `lenh_lap_lai`, `phat_lai_bi_chan`).

Dự phòng cảnh 5 bằng thiết bị giả TS `cua-gia` (giao thức v2, chạy trong server): nút rớt mạng ở tab Thiết bị giả
(`POST /api/thiet-bi-gia` với `{"hanh_dong":"mat_mang","giay":60}`, khai báo ở
`../dashboard/may-chu/thiet-bi-gia/giam-sat.ts`). Thiết bị giả đóng socket mà không gửi DISCONNECT (`ngatDotNgot()`
trong `thiet-bi-gia/chay.ts`), nên broker phát di chúc `offline` thật. **Đã thử (HT17):** web báo offline **ngay**
(0,04 s — socket đóng, không phải chờ keepalive như Velxio), thao tác trong lúc rớt mạng xếp hàng (4 tin), hết 60 s
thì online lại (60,1 s) và gửi bù 3 sự kiện với giờ gốc, `stt` liền mạch. Thiết bị giả không có khoảng mù như firmware
(nó biết ngay mình mất mạng). Không dùng `../mqtt/thiet-bi-gia.py`: đó là bản Bài 5, giao thức v1 không bảo mật, chỉ
chạy trên broker công cộng; server bản nộp không thấy nó, và đem một thiết bị v1 ra trước hội đồng là tự làm yếu phần
bảo mật.
