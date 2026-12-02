# Tài liệu nguồn cho báo cáo và buổi bảo vệ

Thư mục này gom nội dung để viết báo cáo (bản Word ở giai đoạn G), làm slide và chuẩn bị demo. Mọi số liệu đều trỏ
về file bằng chứng hoặc README gốc trong `khoa-cua/`; chỗ chưa có ghi rõ "giai đoạn F" hay `[ ... ]`.

| File                                           | Dùng cho                                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`kien-truc.md`](kien-truc.md)                 | Chương 3: kiến trúc 3 phần, bốn dịch vụ MQTT, luồng chính, **đối chiếu khuôn ch.5 tr.7** |
| [`phan-cung.md`](phan-cung.md)                 | Chương 3: BOM có giá, sơ đồ chân, nguồn, **ngân sách dòng**, fail-secure, hộp; Phụ lục B |
| [`../bao-mat/README.md`](../bao-mat/README.md) | Chương 4: CIA + Authenticity, 6 kiểu tấn công, OWASP I1–I10, rủi ro còn lại              |
| [`Slide-bao-ve.pptx`](Slide-bao-ve.pptx)       | **slide bảo vệ** 16:9, 22 slide chia theo 3 thành viên, có ghi chú người nói từng slide  |
| [`phan-cong.md`](phan-cong.md)                 | chia việc 3 người, thứ tự trình bày theo slide, 24 câu hội đồng hay hỏi, bảng đóng góp   |
| [`kich-ban-demo.md`](kich-ban-demo.md)         | demo 5–7 phút, bản cuối khớp slide 20 (tập dượt + bấm giờ bằng máy 12/10; cập nhật theo vòng sửa 3 ngày 13/10), checklist  |
| [`bang-test.md`](bang-test.md)                 | Chương 5: bảng kiểm thử HT01–HT28 chạy thật (44 ca, 43 đạt sau khi sửa HT27), lỗi tìm ra |
| [`do-tre.md`](do-tre.md)                       | Chương 5: trễ "bấm Mở → phản hồi" n = 20 (trung vị, p95), thời gian offline / nối lại    |
| [`dan-y-bao-cao.md`](dan-y-bao-cao.md)         | dàn ý báo cáo, mỗi mục lấy từ file nào                                                   |
| `Bao-cao-do-an-khoa-cua.docx` / `.pdf`         | **bản Word báo cáo** theo mẫu báo cáo của khoa (21/10/2026): Mở đầu, 7 chương, Kết luận + phụ lục, 113 trang (thân 78); thể thức ở `word/README.md`   |

Hình (SVG tự vẽ, nền trắng, in được):

| Hình                                                     | Nội dung                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| [`hinh/kien-truc.svg`](hinh/kien-truc.svg)               | kiến trúc 3 phần theo khuôn (in ngang trang)                    |
| [`hinh/so-do-khoi.svg`](hinh/so-do-khoi.svg)             | sơ đồ khối phần cứng                                            |
| [`hinh/so-do-noi-day.svg`](hinh/so-do-noi-day.svg)       | sơ đồ nối dây ESP32 30 chân (in ngang trang)                    |
| [`hinh/so-do-nguon.svg`](hinh/so-do-nguon.svg)           | cây nguồn và ngân sách dòng                                     |
| [`hinh/may-trang-thai.svg`](hinh/may-trang-thai.svg)     | máy trạng thái cửa (thường / quản trị / khóa tạm, 2 lớp, nonce) |
| [`hinh/luong-mo-tu-xa.svg`](hinh/luong-mo-tu-xa.svg)     | sơ đồ tuần tự mở cửa từ web có ký                               |
| [`hinh/mo-hinh-tan-cong.svg`](hinh/mo-hinh-tan-cong.svg) | mô hình kẻ tấn công A / B / C và hai lớp bảo vệ                 |

Slide bảo vệ sinh bằng mã trong `slide/` (đổi nội dung thì sửa `slide/tao-slide.cjs`, đừng sửa tay file pptx):

```bash
cd khoa-cua/bao-cao/slide
npm install                 # pptxgenjs 3.12.0 + playwright-core 1.63.0 (dùng trình duyệt Playwright đã cài)
node chuan-bi-anh.mjs       # SVG → PNG và cắt ảnh giao diện vào slide/anh-cat/ (gitignore), Chromium headless
node tao-slide.cjs          # ghi ../Slide-bao-ve.pptx
# xem thử từng slide thành ảnh (LibreOffice trong Docker, chạy trong WSL) → slide/anh-cat/xem-thu/slide-NN.jpg
MSYS_NO_PATHCONV=1 wsl -d Ubuntu --cd 'C:\dev\iot-hoc\khoa-cua\bao-cao\slide\xem-thu' -- bash xem-thu.sh
```

Không có bí mật nào trong thư mục này. Khi chép sang báo cáo: không đưa nội dung `bi-mat/`, mật khẩu, khóa, UID thẻ
thật; không chép địa chỉ hay tài khoản máy chủ demo trên slide của thầy.
