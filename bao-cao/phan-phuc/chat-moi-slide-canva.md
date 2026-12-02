# Bàn giao: slide Canva kết quả mô phỏng (30/10/2026)

## Trạng thái

Bản 4 ảnh đã lưu trên Canva ngày 30/10/2026 theo lời người dùng "Lưu đi".

Người dùng nhắn thêm "nhớ thêm tên thành viên trong canva nha". Khối tên `PBQ9yJhtLm3WlHHD-LBv93ynwJSMSksrj` ở góc trên phải, 26 px, căn phải, màu #082043, đã lưu cùng ngày. Bản đã lưu còn ghi Nguyễn Minh Vu.

Người dùng xác nhận tên đúng là Nguyễn Minh Vũ. Bìa file nộp đã sửa 2 chỗ, sao lưu ở `IoT_GD1_Detai3-truoc-sua-ten-Vu.docx`. Trên Canva bản sửa nằm trong transaction `8007920755708199059`, chờ người dùng duyệt rồi gọi `edit-design` với `finalize: commit`, không có operations. Nếu transaction hết hạn thì mở lại và dùng `find_and_replace_text` trên khối tên.

Thiết kế id `DAHZfyju5N4`, tên "Kết quả mô phỏng", 1920 x 1080, 1 trang, page id `PBQ9yJhtLm3WlHHD`.

- Sửa tại https://www.canva.com/d/i5Fpj1meinKsdHs
- Xem tại https://www.canva.com/d/5Ajo5zTmEPIMZv8

Người dùng từng nói "1 ảnh thôi 4 ảnh sao người ta thấy" rồi đổi ý "à 4 ảnh cũng đc", nên bản đã lưu giữ 4 ảnh.

## Nội dung slide

Tiêu đề "Kết quả chạy mô phỏng". Lưới 2 hàng 2 cột, chú thích 26 px, căn giữa, màu #082043.

| Vị trí    | Tệp                         | mediaId     | Chú thích                          |
| --------- | --------------------------- | ----------- | ---------------------------------- |
| Trên trái | anh/03-mo-phong.png         | MAHZf8oJusE | Firmware chạy trên mô phỏng Velxio |
| Trên phải | anh/14-khoa-tam.png         | MAHZf5_wOFg | Tab Điều khiển lúc cửa khóa tạm    |
| Dưới trái | anh/07-thong-ke-bieu-do.png | MAHZf-go8Xg | Nhận xét trên tab Thống kê         |
| Dưới phải | anh/11-bao-mat-tan-cong.png | MAHZf9M_xGM | Chặn lệnh giả trên tab Bảo mật     |

Ảnh 07 thực ra là phần nhận xét của tab Thống kê, không phải biểu đồ, dù tên tệp ghi biểu đồ.

Ba ảnh đã tải lên nhưng không dùng: anh/04-mo-phong-demo.png `MAHZfw9vIqQ`, word/anh-in/ht18-ht28-gui-lai.png `MAHZf7ixukc`, word/hinh-png/bat-goi-giai-ma.png `MAHZfzAetj4`. Các tệp nằm trong `khoa-cua/bao-cao/`. Thư mục Canva `FAHZf25zdck` tên "Khóa cửa - ảnh kết quả mô phỏng" vẫn trống.

## Nếu cần sửa tiếp

Công cụ Canva là deferred, nạp bằng ToolSearch: `read-design`, `edit-design`, `move-item-to-folder` (tiền tố `mcp__be0ab4a9-a33e-4343-b8a1-c99aad542394__`). Mở giao dịch bằng `read-design` với `open_transaction: true`. Nháp không hiện trên link cho tới khi `commit`, nên phải gửi ảnh xem trước cho người dùng duyệt.

## Quy tắc người dùng đã nêu

- Văn trên slide và báo cáo không dùng dấu hai chấm, gạch chéo, ngoặc đơn, chuỗi phẩy, giọng robot.
- Không sửa phần của bạn cùng nhóm trong file chung. Chỉ báo lỗi.
- Không đụng file báo cáo khi đang làm slide. Khi người dùng nói xem ảnh thì chỉ gửi ảnh.

## Trạng thái báo cáo

File nộp `C:\Users\atlan\Downloads\IoT_GD1_Detai3.docx`, 23 trang, đã có bìa, mục lục, chương 3, chương 4 và đã xóa metadata. Nếu sửa tiếp thì chạy `word-cap-nhat.ps1` khi Word đóng, sau đó chạy `xoa-metadata.py`. Các ảnh không được thêm lại vào báo cáo. Lỗi còn tồn ở chương 1 và 2 nằm trong memory `bao-cao-gd1-file-nop`.
