# AS608 tự viết cho Velxio

Cảm biến vân tay AS608 (cùng giao thức với R307, R503) nói chuyện qua **UART 57600 baud**.
Chip này giả lập đủ lệnh để thư viện **Adafruit Fingerprint Sensor Library** chạy y như với
cảm biến thật: kiểm mật khẩu, đọc tham số, chụp ảnh, tạo đặc trưng, ghép mẫu, lưu, tìm, xóa.

Đã chạy thử 2026-10-01 với `../../wokwi/bai-3-van-tay` trên Velxio: ngón 1 mở cửa, ngón 2 bị
từ chối, gõ `dk 2` đăng ký ngón 2 → ngón 2 mở được cửa. Giao thức còn được kiểm riêng bằng gcc
(gửi đúng các gói thư viện gửi, so mã trả lời và tổng kiểm).

## Dùng thế nào

`python ../../wokwi/sang-velxio.py bai-3-van-tay` → Velxio **File → Import** →
`bai-3-van-tay.velxio.zip` → **Install** thư viện → **Run**.

| Nút           | Ngón   | Lúc đầu                                                          |
| ------------- | ------ | ---------------------------------------------------------------- |
| NGON 1 (xanh) | ngón 1 | đã đăng ký ở **ID 1** (đổi bằng thuộc tính `ngon1_id`, 0 = chưa) |
| NGON 2 (đỏ)   | ngón 2 | chưa đăng ký (`ngon2_id = 0`)                                    |

Bấm nút = đặt ngón lên cảm biến **1,5 giây** rồi tự nhấc ra. Kho mẫu mất khi bấm Stop
(cảm biến thật thì lưu trong flash của nó).

## Gói tin (đọc `as608.chip.c`, hàm `nhan_byte` rồi `xu_ly_lenh`)

```
EF 01 | FF FF FF FF | PID | LEN_H LEN_L | dữ liệu ...      | SUM_H SUM_L
đầu   | địa chỉ     | 01 = lệnh, 07 = trả lời
LEN = số byte dữ liệu + 2 ;  SUM = PID + LEN_H + LEN_L + các byte dữ liệu (16 bit thấp)
```

Ví dụ lệnh chụp ảnh và câu trả lời "không có ngón":

```
ESP32 -> AS608:  EF 01 FF FF FF FF 01 00 03 01 00 05
AS608 -> ESP32:  EF 01 FF FF FF FF 07 00 03 02 00 0C
```

| Mã     | Lệnh                    | Hàm Adafruit                           | Trả về                                                                              |
| ------ | ----------------------- | -------------------------------------- | ----------------------------------------------------------------------------------- |
| 13     | VfyPwd                  | `verifyPassword()`                     | 00 đúng / 13 sai mật khẩu                                                           |
| 0F     | ReadSysPara             | `getParameters()`                      | 16 byte: sức chứa 300, baud 57600...                                                |
| 01     | GenImg                  | `getImage()`                           | 00 có ngón / 02 không có ngón                                                       |
| 02     | Img2Tz                  | `image2Tz(1 hoặc 2)`                   | 00 / 15 chưa có ảnh                                                                 |
| 05     | RegModel                | `createModel()`                        | 00 / 0A hai lần quét không khớp                                                     |
| 06     | Store                   | `storeModel(id)`                       | 00 / 0B sai vị trí                                                                  |
| 04, 1B | Search, HighSpeedSearch | `fingerSearch()`, `fingerFastSearch()` | 00 + ID + độ tin cậy / 09 không thấy (chỉ tìm trong StartPage..StartPage+PageNum-1) |
| 1D     | TempleteNum             | `getTemplateCount()`                   | 00 + số mẫu                                                                         |
| 0C, 0D | DeletChar, Empty        | `deleteModel(id)`, `emptyDatabase()`   | 00                                                                                  |

Đăng ký một ngón = `getImage → image2Tz(1) → (nhấc ngón) → getImage → image2Tz(2) →
createModel → storeModel(id)`: cảm biến cần 2 lần quét cùng một ngón để ghép thành 1 mẫu.

**Vùng tìm (bẫy thư viện).** Search chỉ tìm trong `[StartPage, StartPage + PageNum)` như AS608 thật.
`fingerSearch()` gửi `PageNum = capacity` — biến này **mặc định 64** và chỉ `getParameters()` mới đặt lại
theo sức chứa đọc từ cảm biến. Firmware không gọi `getParameters()` thì mẫu lưu ở ID ≥ 64 vẫn lưu được nhưng
không bao giờ khớp (chip in `[as608] tim ngon .. KHONG THAY - mau nam o ID .., ngoai vung tim`). Bản cũ của
chip này tìm hết kho nên không bắt được lỗi đó.

Thuộc tính `suc_chua` (mặc định 300) đổi sức chứa báo qua ReadSysPara và giới hạn Store/Search — dùng để
thử cảm biến clone ít ô hơn: `chay-velxio.py ... --chip-attr vt1.suc_chua=162`.

## Giới hạn

- "Mẫu vân tay" chỉ là số ngón (1 hoặc 2); không có ảnh thật, không tải mẫu lên/xuống
  (`UpChar`/`DownChar`), không đổi mật khẩu/địa chỉ.
- Nút đặt ngón đi vòng qua firmware như chip RC522 (Velxio không báo cho chip khi nút đổi mức
  chân) — xem `../rc522/README.md`.
