# Bài 4 — Tổng hợp: thẻ + vân tay + 3 lớp an ninh

Gộp Bài 2 (RFID) và Bài 3 (vân tay) vào một mạch, thêm:

1. **Thẻ MASTER** — quẹt vào là 10 giây quản trị; quẹt thẻ nào thì **thêm** thẻ đó (nếu chưa có)
   hoặc **xóa** (nếu đã có). Thẻ master không mở cửa.
2. **Danh sách thẻ lưu trong NVS** (thư viện `Preferences`) — mất điện không mất.
3. **Sai 5 lần liên tiếp** (thẻ lẫn vân tay cộng chung) → **khóa tạm 30 giây**: từ chối mọi thẻ
   và vân tay, kể cả hợp lệ. **Nút Exit vẫn mở** — người bên trong luôn ra được (cháy, kẹt).

Đây gần như toàn bộ "mức 1" của đồ án. **Chỉ chạy trên Velxio** (có AS608):
`python ../sang-velxio.py bai-4-tong-hop` → Import `bai-4-tong-hop.velxio.zip`.

## Thử (đã chạy thật trên Velxio 2026-10-01, đúng hết)

| Làm                                      | Serial in ra                                               |
| ---------------------------------------- | ---------------------------------------------------------- |
| Bấm **DAT THE 2**                        | `[TU CHOI] The khong co trong danh sach (sai 1/5)`         |
| **DAT THE 1** (master) rồi **DAT THE 2** | `[QUAN TRI] Da THEM the DE:AD:BE:EF (con 1 the)`           |
| **DAT THE 2**                            | `[MO] The hop le`                                          |
| **NGON 1**                               | `Van tay ID 1 (do tin cay 150)` → `[MO]`                   |
| **NGON 2** năm lần                       | `sai 1/5` … `sai 5/5` → `[KHOA TAM] ... trong 30 giay`     |
| **NGON 1** lúc đang khóa tạm             | `[KHOA TAM] Dang khoa tam, thu lai sau`                    |
| **EXIT** lúc đang khóa tạm               | `[MO] Nut Exit ben trong`                                  |
| Đợi 30 giây                              | `[KHOA TAM] Het khoa tam`                                  |
| Gõ `reset`                               | khởi động lại → `Doc NVS: 1 the da luu`, thẻ 2 vẫn mở được |

Nút ▶/Reset của Velxio nạp lại firmware **từ đầu** (xóa cả flash) → NVS về 0. Muốn thấy NVS
giữ dữ liệu thì dùng lệnh `reset` (gọi `ESP.restart()`, giống mất điện rồi có điện lại).

Lệnh Serial: `dk <id>` `xoa <id>` `ds` (vân tay) · `the` `xoathe` (thẻ) · `reset`.

## Đọc code — 4 ý chính

- **Một biến `cheDo`** (`THUONG` / `QUAN_TRI` / `KHOA_TAM`) + thời điểm vào chế độ. `loop()` kiểm
  hết hạn ở đầu mỗi vòng. Không `delay()`, nên trong lúc khóa tạm nút Exit vẫn chạy.
- **Đếm sai dùng chung** qua 2 hàm `moThanhCong()` (xóa đếm) và `ghiNhanSai()` (tăng đếm, đủ 5 thì
  khóa). Thẻ và vân tay đều gọi 2 hàm này → luật an ninh nằm ở MỘT chỗ.
- **UID so bằng 4 byte** (`memcmp`), không đổi ra chuỗi như Bài 2 — nhanh hơn, lưu NVS gọn
  (`putBytes` cả mảng 20 × 4 byte).
- **NVS**: mở `begin("khoacua", false)` (đọc-ghi), kiểm `isKey("the")` trước khi đọc — lần chạy
  đầu chưa có gì, mở "chỉ đọc" hay đọc khóa chưa có đều làm core in lỗi `NOT_FOUND`.

## Hạn chế nên ghi vào báo cáo

- UID thẻ master viết cứng trong code. Bản thật: lần đầu khởi động, thẻ quẹt đầu tiên thành master
  (lưu NVS).
- Khóa tạm chỉ 30 giây và mất khi khởi động lại → kẻ xấu rút điện là reset được. Bản thật: lưu số
  lần sai vào NVS, khóa lâu dần (30 s, 1 phút, 5 phút…).
- Velxio in cảnh báo `vt1 is on pin 17, a plain GPIO...` — bỏ qua được: cảm biến vẫn chạy (Velxio gắn
  nó vào UART2), và trên ESP32 thật UART2 dùng chân nào cũng được qua ma trận GPIO.

## Tự làm

1. Đổi thời gian khóa tạm thành tăng dần: lần 1 khóa 30 giây, lần 2 khóa 60 giây...
2. Cho thẻ master đăng ký luôn vân tay: quẹt master rồi đặt ngón mới 2 lần (dùng lại `dangKyVanTay`).
3. In ra Serial số giây còn lại của khóa tạm mỗi 5 giây.
