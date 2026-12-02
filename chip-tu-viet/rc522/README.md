# RC522 tự viết cho Velxio

Velxio không có sẵn đầu đọc RFID RC522. Chip này giả lập nó bằng C (biên dịch ra WebAssembly),
đủ để thư viện **MFRC522** (miguelbalboa) chạy y như với module thật: `PCD_Init()`,
`PICC_IsNewCardPresent()`, `PICC_ReadCardSerial()`, `PICC_HaltA()`.

Đã chạy thử 2026-10-01 với `../../wokwi/bai-2-rfid`: thẻ 1 mở cửa, thẻ 2 bị từ chối.

## Dùng thế nào

Không cần đụng vào chip. Chạy `python ../../wokwi/sang-velxio.py bai-2-rfid` → được
`bai-2-rfid.velxio.zip` đã gắn sẵn chip này → Velxio: **File → Import** → **Run**.

Trên mạch có thêm 2 nút:

| Nút              | Thẻ   | UID mặc định  | Trong Bài 2                        |
| ---------------- | ----- | ------------- | ---------------------------------- |
| DAT THE 1 (xanh) | thẻ 1 | `A1:B2:C3:D4` | hợp lệ → mở cửa                    |
| DAT THE 2 (đỏ)   | thẻ 2 | `DE:AD:BE:EF` | không có trong danh sách → từ chối |

Bấm nút = đặt thẻ lên đầu đọc **1,5 giây** rồi tự rút ra. Đổi UID: chuột phải chip → thuộc tính
`uid1` / `uid2`.

## Bên trong chip làm gì (đọc `rc522.chip.c` theo thứ tự này)

1. **SPI** (`trao_doi_byte`): byte đầu sau khi SDA xuống thấp là địa chỉ
   (`0x80 | thanh_ghi << 1` là đọc, `thanh_ghi << 1` là ghi). Các byte sau là dữ liệu.
2. **Thanh ghi** (`doc_reg` / `ghi_reg`): bộ đệm FIFO 64 byte, cờ ngắt `ComIrqReg`/`DivIrqReg`
   (bit 7 = bật hay xóa), `VersionReg = 0x92`.
3. **Lệnh** (`chay_lenh`): `SoftReset`, `CalcCRC` (tính CRC_A rồi bật cờ `CRCIRq`),
   `Transceive` (chờ bit `StartSend` rồi gửi FIFO cho thẻ).
4. **Thẻ** (`the_tra_loi`), đúng chuỗi ISO 14443-3 mà thư viện gửi:

   | Đầu đọc gửi                  | Thẻ trả                            |
   | ---------------------------- | ---------------------------------- |
   | `26` (REQA, 7 bit)           | `04 00` (ATQA)                     |
   | `93 20` (chống va chạm)      | 4 byte UID + BCC (XOR 4 byte)      |
   | `93 70` UID BCC CRC (SELECT) | `08` (SAK) + CRC                   |
   | `50 00` CRC (HALT)           | im lặng — thẻ "ngủ" tới khi rút ra |

   Không có thẻ → bật cờ `TimerIRq` = thư viện hiểu là "hết giờ, không có thẻ".

## Giới hạn

- Chỉ đọc UID. Chưa giả lập xác thực Mifare (`PCD_Authenticate`) và đọc/ghi block.
- Chỉ UID 4 byte, một thẻ trên đầu đọc mỗi lúc (không có va chạm).
- **Velxio không báo cho chip khi nút nhấn đổi mức chân** — chip chỉ thấy chân do firmware
  điều khiển. Nên bản Velxio có chèn thêm 1 tác vụ nhỏ vào `setup()`: chép mức nút (GPIO 33, 13)
  sang GPIO 14, 12 cho chip đọc. File `sketch.ino` gốc không bị đổi. Đáng báo lỗi này lên
  GitHub của Velxio (`pad_model.py`: `inject()` không gọi `on_level`).

## Gỡ lỗi

Đặt `#define CHAN_DOAN 1` → mỗi 2 giây chip in ra log: số byte SPI, số lần chọn chip, số khung
đã gửi cho thẻ, 16 byte đầu tiên nhận được. Xem bằng tab Console của trình duyệt, hoặc:

```bash
wsl -d Ubuntu -- docker logs -f velxio
```
