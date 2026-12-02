# Phiếu dự đoán — retained và di chúc (LWT)

Bài thử phương pháp **Đoán → Nhìn → Giải thích**
(`docs/nghien-cuu-cach-hoc/HIEU-DUNG-KHONG-MO-MANG.md`).

Luật chơi:

- Ghi dự đoán **trước** khi chạy. Không tra README hay hỏi lại. Đoán sai là bình thường, đó mới là chỗ học.
- Mỗi câu ghi ba thứ: **đoán gì** · **vì sao** (một câu) · **chắc bao nhiêu** (1 = đoán bừa, 2 = khá chắc, 3 = chắc chắn).
- Sau khi nhìn kết quả thật: viết một câu giải thích chỗ lệch (nếu có).

Dụng cụ: `phong-tn.sh` dựng một broker Mosquitto trần, riêng cho bài này, không đụng broker thật.
Topic giống đồ án: `khoacua/tn/cua-chinh/ketnoi`, `.../trangthai`, `.../nhatky`.
"Subscriber mới" = một máy vừa mở ra, giống dashboard vừa bật.
Kết quả hiện theo cột: `giờ | giữ lại (1 = có) | topic | nội dung`.

---

## TN1 — Subscriber đến muộn thấy gì?

Lần lượt gửi:

1. `ketnoi` = `online`, **có** cờ giữ lại
2. `nhatky` = `{"su_kien":"mo"}`, **không** giữ lại

Sau đó mới có một subscriber mới nối vào.

- **Đoán:** nó in ra những dòng nào? Cột "giữ lại" của từng dòng là 0 hay 1?
- Đoán (29/10/2026): **A — thấy cả hai tin**
- Vì sao: "vì cửa nó gửi cả 2 tin mà"
- Chắc: 2
- Kết quả thật (chạy 29/10/2026, `bash phong-tn.sh tn1`): **B — chỉ thấy `ketnoi`**, cột giữ lại = 1.
  Dòng in ra: `2026-10-29T10:00:45+0000 | 1 | khoacua/tn/cua-chinh/ketnoi | online`.
  Nghe đủ 5 giây, không có dòng `nhatky` nào.
- Giải thích chỗ lệch:

## TN2 — Giữ lại mấy tin?

Gửi `trangthai` = `cua=khoa` (giữ lại), rồi gửi tiếp `trangthai` = `cua=mo` (giữ lại).
Một subscriber mới nối vào.

- **Đoán:** nó thấy mấy dòng `trangthai`? Nội dung là gì?
- Vì sao:
- Chắc:
- Kết quả thật:
- Giải thích chỗ lệch:

## TN3 — Ba cách "chết" của cửa

Cửa giả nối vào broker với keepalive **10 giây**. Lúc nối, nó gửi sẵn di chúc: `ketnoi` = `offline` (giữ lại).
Sau đó nó báo `ketnoi` = `online`. Có một subscriber đang nghe suốt.

| Cách                                                                                       | Có hiện `offline` không? | Nếu có: bao nhiêu giây sau? | Vì sao | Chắc |
| ------------------------------------------------------------------------------------------ | ------------------------ | --------------------------- | ------ | ---- |
| **a. Tắt gọn**: cửa chào broker rồi ngắt (gửi gói DISCONNECT)                              |                          |                             |        |      |
| **b. Bị giết**: tiến trình chết đột ngột, nhưng hệ điều hành vẫn đóng kết nối mạng giúp nó |                          |                             |        |      |
| **c. Mất điện**: cửa đứng hình, không gửi thêm bất cứ thứ gì, kể cả việc đóng kết nối      |                          |                             |        |      |

Kết quả thật / giải thích:

## TN4 — Dashboard mở sau đó thấy gì?

Một subscriber mới nối vào ngay sau từng trường hợp. Nó thấy `ketnoi` bằng gì?

| Sau                            | `ketnoi` = ? | Vì sao | Chắc |
| ------------------------------ | ------------ | ------ | ---- |
| TN3a (tắt gọn)                 |              |        |      |
| TN3c (mất điện, đã đợi đủ lâu) |              |        |      |

Kết quả thật / giải thích:

---

## Tổng kết (điền sau cùng)

- Câu nào **sai mà chắc 3**? Đó là hiểu sai thật — cần ôn riêng.
- Câu nào **đúng mà chỉ chắc 1**? Đó là đoán trúng — chưa tính là hiểu.
- Với đồ án thật: dashboard cần làm gì để không bị lừa ở TN4?
