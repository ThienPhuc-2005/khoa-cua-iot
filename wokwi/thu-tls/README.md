# Thử TLS trên Velxio (giai đoạn A3)

Sketch thử, **không phải bài học, không phải firmware nộp**. Nó trả lời một câu: ESP32 chạy trong Velxio
(QEMU) có nối được broker riêng `10.89.0.10:8883` qua TLS không (WiFiClientSecure + `setCACert` +
PubSubClient + tài khoản/mật khẩu), và tốn bao lâu, bao nhiêu heap, bao nhiêu stack.

**Kết quả 11/10/2026: được.** TLS 1.2, bộ mã ECDHE-ECDSA-AES128-GCM-SHA256, bắt tay ~3,7 s, TLS chiếm
~28,6 KB heap trong lúc nối, stack mạng dùng tối đa ~4,2 KB / 16 KB. Firmware bản nộp dùng **TLS 8883**
trên Velxio. Số liệu đầy đủ: [`../../bao-mat/bang-chung/thu-tls-velxio.txt`](../../bao-mat/bang-chung/thu-tls-velxio.txt).

## Chạy

Cần: WSL đang chạy, container `velxio` và broker (`khoa-cua/broker/chay-broker.sh`) đã bật.

```bash
cd khoa-cua/wokwi/thu-tls
python tao-cau-hinh.py                 # sinh cau-hinh.h từ khoa-cua/bi-mat/ (BÍ MẬT, đã .gitignore)
python do-khu-hoi.py &                 # phía server: nghe tin thử, gửi 20 lệnh đo khứ hồi
python ../chay-velxio.py thu-tls --cho "KET THUC" --giay 300
```

- `chay-velxio.py` biên dịch rồi chạy ESP32 ảo ngay trong terminal, không cần mở trình duyệt.
- Muốn xem trên giao diện Velxio thì chạy `python ../sang-velxio.py thu-tls`, rồi **File → Import**.
  Zip này chứa mật khẩu `cua-chinh` vì nội dung `cau-hinh.h` được chép vào sketch: đừng gửi zip cho ai.
- Thêm `-D BO_NTP` để thử như lúc demo không có Internet: không lấy giờ NTP, TLS vẫn phải chạy.

## Sketch làm gì

Mọi việc chạy trong **một tác vụ FreeRTOS, stack 16 KB**, giống kiến trúc Bài 5/6.

1. Nối WiFi. Lấy giờ NTP nếu có Internet.
2. **Thử âm**:
   - CA lạ (giả broker giả mạo) → ESP32 phải từ chối;
   - đúng CA nhưng sai tên → ESP32 phải từ chối;
   - sai mật khẩu → broker phải từ chối (CONNACK 5).
3. **TLS 8883**, thử 3 lần. Mỗi lần đo thời gian TCP, bắt tay TLS, MQTT CONNECT, heap và stack. Sau đó gửi
   một tin thử lên `.../cua-chinh/nhatky` và đăng ký `.../cua-chinh/lenh`.
4. **1883 + mật khẩu**, thử 3 lần để so sánh.
5. **Giữ kết nối TLS**. Mỗi lệnh tới đều được trả lời ở `.../phanhoi`, nhờ đó `do-khu-hoi.py` đo được
   khứ hồi. Lệnh `ket_thuc` → in tổng kết.

Mỗi kết quả in ra một dòng `[KQ] khoa=gia-tri` để script đọc lại.

## Vì sao TLS ở đây không cần đồng hồ

- mbedTLS của Velxio (arduino-esp32 3.3.10, ESP-IDF 5.5) tắt `CONFIG_MBEDTLS_HAVE_TIME_DATE`, nên **không
  kiểm hạn chứng chỉ**.
- Nó **vẫn kiểm** chữ ký CA và tên trong SAN. Phần 2 ở trên chứng minh điều đó.
- `WiFiClientSecure` kiểm tên bằng chính chuỗi IP (`10.89.0.10`), nên IP đó phải nằm trong SAN của
  chứng chỉ server. `broker/tao-chung-chi.sh` đã ghi sẵn IP này.
- ESP32 thật nối qua LAN thì phải thêm IP vào SAN (`THEM_SAN`), rồi sinh lại `cau-hinh.h` bằng
  `python tao-cau-hinh.py --may <IP>`.

## File

| File                                          | Nội dung                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| `sketch.ino`, `diagram.json`, `libraries.txt` | bài Wokwi-kiểu: chỉ có ESP32, cần PubSubClient                         |
| `cau-hinh.mau.h`                              | mẫu, không chứa bí mật                                                 |
| `cau-hinh.h`                                  | do `tao-cau-hinh.py` sinh ra, **gitignore**                            |
| `tao-cau-hinh.py`                             | đọc `bi-mat/ca.crt` và `bi-mat/tai-khoan.json` (tài khoản `cua-chinh`) |
| `do-khu-hoi.py`                               | phía server, tài khoản `may-chu`, nối qua `127.0.0.1:8883`             |

## Giới hạn

- Số đo là của **QEMU trên laptop**, không phải ESP32 thật: CPU giả lập không chạy đúng nhịp 240 MHz của
  chip, nên thời gian bắt tay trên mạch thật sẽ khác. Heap/stack thì sát thật hơn (cùng firmware, cùng
  mbedTLS). Sẽ đo lại khi linh kiện về.
- Tin thử gửi vào topic thật của `cua-chinh` (`nhatky` / `phanhoi`, có trường `"loai":"thu-tls"`). Server
  bản nộp phải bỏ qua các tin này: lọc theo định dạng (Zod) là đủ.
