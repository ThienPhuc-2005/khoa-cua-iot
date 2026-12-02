# Bài 2 — Quẹt thẻ RFID mở cửa

Giữ nguyên Bài 1, thêm **RC522** (giao tiếp SPI) và **còi**. Nút xanh giờ là **nút Exit**
(người ở trong nhà bấm để ra).

## Nhớ thêm thư viện

Bài này cần file `libraries.txt` (nội dung: `MFRC522`). Xem cách thêm ở `../README.md` bước 4.
Thiếu nó sẽ báo lỗi `MFRC522.h: No such file or directory`.

## Thử

1. Chạy → Serial in `Bai 2 — quet the de mo cua`.
2. **Bấm vào đầu đọc RC522** trên mạch → hiện bảng chọn thẻ. Chọn thẻ **xanh dương (Blue)**
   rồi bấm vào thẻ để quẹt → còi "bíp", đèn xanh 4 giây, Serial in `UID = A1:B2:C3:D4`.
3. Chọn thẻ **xanh lá / vàng / đỏ** → còi "bùuu" trầm, Serial in `[TU CHOI]` kèm UID của thẻ.
4. Bấm nút Exit → mở cửa như Bài 1.

Phím tắt khi đang chọn đầu đọc: `b` `g` `y` `r` chọn thẻ, `t` để quẹt.

## Đọc code — 3 ý chính

- **UID** là mã số in sẵn trong chip của thẻ (4 byte). Code đổi thành chuỗi `"A1:B2:C3:D4"`
  rồi so với mảng `THE_HOP_LE[]`.
- **`PICC_HaltA()`**: bảo thẻ "ngủ" sau khi đọc, cộng thêm 1 giây nghỉ → giữ thẻ trên đầu đọc
  không bị tính thành 50 lần quẹt.
- **`tone(chân, tần số, ms)`** tự tắt còi khi hết giờ, không chặn chương trình — đúng tinh thần
  "không `delay()`" của Bài 1.

## Tự làm

1. Quẹt thẻ **xanh lá**, chép UID in ra Serial vào mảng `THE_HOP_LE[]` → thẻ đó mở được cửa.
2. Đếm số lần quẹt sai liên tiếp. Sai 5 lần → khóa 30 giây, quẹt gì cũng từ chối
   (đây là phần đầu Bài 4).
3. In thêm **tên người** khi mở: đổi mảng thành 2 cột UID + tên.

## Hạn chế nên ghi vào báo cáo

Chỉ so UID thì thẻ Mifare Classic có thể bị **sao chép UID** sang thẻ khác. Cách chặt hơn:
ghi một mã bí mật vào một sector của thẻ (có khóa riêng) và đọc ra để so.
