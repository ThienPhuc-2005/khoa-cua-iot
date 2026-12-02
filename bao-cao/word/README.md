# Sinh báo cáo Word

`../Bao-cao-do-an-khoa-cua.docx` và `../Bao-cao-do-an-khoa-cua.pdf` được sinh bằng mã trong thư mục này. Muốn đổi nội
dung thì sửa `noi-dung/*.txt` rồi chạy lại, đừng sửa tay bản docx. Chỉ còn **chữ ký** là làm tay trên bản in.

**Họ tên, MSSV, lớp, % đóng góp: điền một lần vào `../thong-tin-nhom.json`** rồi sinh lại báo cáo và slide
(`../slide/tao-slide.cjs` đọc cùng tệp). Ô nào còn trống thì bản sinh ra hiện `[ ... ]` và `node build.js` in
`CẢNH BÁO: CÒN TRỐNG …`; ba số `dong_gop` phải cộng lại 100.

| File                        | Việc                                                                                                                                                                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `noi-dung/*.txt`            | Mở đầu, 7 chương, Kết luận + tài liệu tham khảo, phụ lục, cú pháp gọn (mô tả ở đầu `build.js`): `#` tiêu đề, `TABLE:`, `IMG:`, `NGUON:`                                                                                       |
| `build.js`                  | dựng docx bằng thư viện `docx`: bìa, lời cảm ơn, mục lục, danh mục hình / bảng, đánh số hình / bảng theo chương; thay các chỗ `{=…}` bằng số liệu tự động (dưới); kiểm mọi mã `[BCn]` có thật                                 |
| `dem-test.mjs`              | chạy thật từng tệp `../../dashboard/tests/*.test.ts`, ghi `so-lieu-test.json` (tổng và theo tệp). Báo cáo và slide lấy số test từ đây — **chạy lại sau mỗi lần thêm / bớt test**                                              |
| `svg-png.mjs`               | đổi `../hinh/*.svg` sang `hinh-png/*.png` (gitignore) bằng Chromium headless của Playwright; `node svg-png.mjs a.svg` chỉ đổi một hình                                                                                        |
| `anh-in.py`                 | cắt đúng vùng cần xem của ảnh giao diện (`../anh/`, ảnh kiểm thử) và đảo độ sáng giữ màu để in → `anh-in/*.png` (gitignore), dùng qua tiền tố `@in/`                                                                          |
| `ve-bat-goi.py`             | đọc hai tệp pcap trong `../../bao-mat/bang-chung/`, in bảng giải mã theo cột của Wireshark → `../hinh/bat-goi-giai-ma.svg` (che mật khẩu thử)                                                                                 |
| `ve-nguyen-ly.py`           | sơ đồ nguyên lý (ký hiệu điện, nhãn lưới, J2 / J3 hai cáp sang khối ngoài) → `../hinh/nguyen-ly.svg`. Bản vẽ sơ bộ, chưa nhập KiCad, chưa chạy ERC                                                                            |
| `ve-pcb.py`                 | layout sơ bộ PCB 2 lớp 80 × 60 mm cho khối trong (lớp trên, lớp dưới phủ GND) → `../hinh/pcb-khoi-trong.svg`. Chưa chạy DRC, chưa gia công; thứ tự chân J2 / J3 trùng sơ đồ nguyên lý                                         |
| `ve-hop.py`                 | bản vẽ hai khối có kích thước + hình chiếu trục đo 3D → `../hinh/ban-ve-hop.svg` (kích thước dự kiến, chưa đo trên module thật)                                                                                               |
| `ve-erd.py`, `ve-luu-do.py` | ERD của CSDL, lưu đồ firmware → `../hinh/`                                                                                                                                                                                    |
| `word-cap-nhat.ps1`         | mở docx bằng Word **ẩn**, cập nhật mục lục + danh mục, lưu docx, xuất PDF (dừng nếu Word đang mở); sau khi Word đóng tệp thì đặt "người sửa cuối" trong `docProps/core.xml` thành tên nhóm (không đổi cài đặt Office của máy) |
| `kiem-lo.py`                | so chữ của docx / PDF với mật khẩu, khóa trong `../../bi-mat/`; chỉ in đúng / sai, không in giá trị                                                                                                                           |

**Số liệu tự động** (không gõ tay trong `noi-dung/`): `{=so-test}`, `{=so-test-dat}`, `{=ngay-test}`, `{=test:<tệp>}` từ
`so-lieu-test.json`; `{=so-tep-bang-chung}`, `{=so-anh-kiem-thu}`, `{=so-ma-bang-chung}` đếm thật trong
`../../bao-mat/bang-chung/` lúc dựng; `{=tv1-ho-ten}`, `{=tv1-mssv}`, `{=tv1-dong-gop}`… và `{=lop}` từ
`../thong-tin-nhom.json`. **Mã bằng chứng**: thân bài dẫn tệp bằng chứng bằng `[BC1]`, `[BC2]`… thay cho tên tệp; danh
sách mã nằm ở mảng `BANG_CHUNG` đầu `build.js`, bảng tra sinh ở dòng `BANG_MA_BANG_CHUNG` của phụ lục. Thêm tệp bằng
chứng mới mà chưa có mã thì build vẫn chạy, tự đánh mã tiếp và in cảnh báo — thêm dòng vào `BANG_CHUNG` cho cố định.

```bash
cd khoa-cua/bao-cao/word
npm install                      # docx 9.10.0 + playwright-core 1.63.0 (trình duyệt Playwright đã cài sẵn)
node dem-test.mjs                # số test theo tệp -> so-lieu-test.json (khoảng 1 phút)
python -I ve-bat-goi.py          # pcap -> ../hinh/bat-goi-giai-ma.svg
python -I ve-nguyen-ly.py && python -I ve-pcb.py && python -I ve-hop.py
node svg-png.mjs                 # hình SVG -> hinh-png/
python -I anh-in.py              # ảnh giao diện bản in -> anh-in/
node build.js                    # -> tho.docx (gitignore): mục lục còn trống; đọc kỹ các dòng CẢNH BÁO
powershell -NoProfile -ExecutionPolicy Bypass -File word-cap-nhat.ps1 -Vao "$(pwd -W)\tho.docx" \
  -Ra "$(pwd -W)\..\Bao-cao-do-an-khoa-cua.docx" -Pdf "$(pwd -W)\..\Bao-cao-do-an-khoa-cua.pdf"
pdftotext -enc UTF-8 ../Bao-cao-do-an-khoa-cua.pdf ra.txt && python kiem-lo.py ../Bao-cao-do-an-khoa-cua.docx ra.txt
```

Quy ước trình bày theo **mẫu báo cáo của khoa** (`Mau bao cao_Do an_Khoa luan_2025.docx`, mục "Qui định thể thức trình
bày"), chỉnh cho đồ án môn học: bìa chính (viền, logo, không có GVHD) + bìa phụ (thêm GVHD), dòng loại đồ án ghi "BÁO
CÁO ĐỒ ÁN MÔN HỌC", dòng "Ngành:" thay bằng "Môn học:". Thứ tự: Lời cảm ơn → Nhận xét GVHD → Mục lục → Danh mục ký hiệu
và chữ viết tắt → Danh mục hình → Danh mục bảng (số La Mã) → Mở đầu (số 1, 2, 3…) → Chương 1–7 → Kết luận → Tài liệu
tham khảo → Phụ lục. Mở đầu và Kết luận không phải chương nên không được có hình / bảng (build báo lỗi). A4, lề trái
3,5 cm, phải / trên / dưới 2,5 cm, Times New Roman; thân bài 13, giãn dòng 1,3, trước / sau 6 pt, thụt đầu dòng; tên
chương 18 in hoa giữa đậm ("CHƯƠNG 1: …"); mục 1.1 cỡ 14 in hoa đậm; mục 1.1.1 cỡ 13 đậm; gạch đầu dòng "-" rồi "+";
chú thích "Hình 1.1: …" dưới hình, "Bảng 1.1: …" trên bảng, canh giữa; chữ trong bảng 12 (bảng cờ `nho` 11); không có
dòng tiêu đề đầu trang, số trang giữa chân trang. Đoạn mã giữ phông Consolas (mẫu yêu cầu Times New Roman cho mọi nội
dung, nhưng mã phông tỉ lệ khó đọc). Hình trang ngang (`IMGL:` — kiến trúc, luồng mở, nối dây, nguyên lý, PCB,
máy trạng thái, mô hình tấn công) **đặt ở cuối chương**: chỗ đó vốn sang trang, nên không sinh trang gần trống giữa
chương; trong bài dẫn bằng "(cuối chương)". Thân bài (Mở đầu → Kết luận) theo khổ của mẫu khoa là 78 trang (21/10/2026): giữ
gọn, bảng dài, số đo phụ đặt ở phụ lục; danh sách 45 ca kiểm thử broker để ở `../bang-test.md` và tệp bằng chứng. Hình vẽ mới
vẽ ở khung rộng 720–1120 đơn vị với chữ 11–16 để còn khoảng 8–9 pt khi in.
