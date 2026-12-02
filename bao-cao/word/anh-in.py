"""Sinh ảnh giao diện "bản in" cho báo cáo Word: cắt đúng vùng cần xem từ ảnh chụp 1920×1080 (bao-cao/anh/, ảnh kiểm
thử trong bao-mat/bang-chung/anh-kiem-thu/), ghép lại nếu cần.
- Bộ ảnh giao diện Home Assistant mới (02/12/2026) vốn đã dùng NỀN SÁNG (#FAFAFA / #FFFFFF) nên giữ nguyên màu gốc
  để in sắc nét, không đảo sáng.
- Chỉ đảo độ sáng giữ màu (nền tối → nền sáng) cho ảnh canvas Velxio cũ (04-mo-phong-demo.png) và các ảnh bằng chứng
  cũ nền tối trong bao-mat/bang-chung/anh-kiem-thu/.
Ra: bao-cao/word/anh-in/*.png (gitignore). build.js đọc các ảnh này qua tiền tố "@in/".
Chạy (trong bao-cao/word/): python -I anh-in.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

GOC = Path(__file__).resolve().parent
ANH = GOC.parent / "anh"
KT = GOC.parent.parent / "bao-mat" / "bang-chung" / "anh-kiem-thu"
RA = GOC / "anh-in"
RA.mkdir(exist_ok=True)


def mo(p):
    return Image.open(p).convert("RGB")


def cat(p, hop):
    return mo(p).crop(hop)


def ghep_doc(ds, khe=16, nen=(250, 250, 250)):
    w = max(a.width for a in ds)
    h = sum(a.height for a in ds) + khe * (len(ds) - 1)
    out = Image.new("RGB", (w, h), nen)
    y = 0
    for a in ds:
        out.paste(a, (0, y))
        y += a.height + khe
    return out


def dao_sang(im):
    """Đảo độ sáng L = (max + min) / 2, giữ sắc độ: c' = c + (1 − 2L)."""
    a = np.asarray(im).astype(np.float32) / 255.0
    l = (a.max(axis=2) + a.min(axis=2)) / 2.0
    b = np.clip(a + (1.0 - 2.0 * l)[..., None], 0.0, 1.0)
    return Image.fromarray((b * 255.0 + 0.5).astype(np.uint8))


def luu(im, ten, dao=False):
    out = dao_sang(im) if dao else im
    out.save(RA / ten, optimize=True)
    print("xong", ten, out.size, "(dao)" if dao else "(sang-goc)")


# --- Bộ ảnh giao diện Home Assistant nền sáng (02/12/2026) ---
luu(cat(ANH / "01-dang-nhap.png", (744, 382, 1176, 698)), "01-dang-nhap.png")

# Thống kê cửa mẫu (mô phỏng 295 lượt): thanh nhãn Mô phỏng + 5 ô KPI + 2 biểu đồ chính
tk_mau = cat(ANH / "06-thong-ke.png", (414, 76, 1570, 582))
luu(tk_mau, "06-thong-ke.png")

# Thống kê "Tất cả cửa" (dữ liệu thật): nút "Xem dữ liệu mẫu (295)" + 5 ô KPI dữ liệu thật
tk_that = cat(ANH / "08-thong-ke-du-lieu-that.png", (414, 76, 1570, 256))
luu(tk_that, "08-thong-ke-du-lieu-that.png")

# Một hình hai phần cho báo cáo: trên là cửa mẫu (mô phỏng), dưới là "Tất cả cửa" (dữ liệu thật)
ke = Image.new("RGB", (tk_mau.width, 2), (218, 222, 228))
luu(ghep_doc([tk_mau, ke, tk_that], khe=14, nen=(250, 250, 250)), "thong-ke-ghep.png")

# Trang Cửa: thanh tóm tắt + 2 thẻ cửa (nop-2.4, gia-ts-2.4) + Truy cập nhanh + Hoạt động gần đây
luu(cat(ANH / "02-dieu-khien.png", (414, 76, 1570, 894)), "02-dieu-khien.png")

# Trang Thẻ & Người dùng: cả Danh bạ định danh (trái) và Ghi xuống thiết bị (phải)
luu(cat(ANH / "09-nguoi-dung.png", (414, 76, 1570, 724)), "09-nguoi-dung.png")

# Trang Bảo mật: 6 lớp bảo vệ đạt (gồm Ký hai chiều)
luu(cat(ANH / "10-bao-mat.png", (414, 76, 1570, 300)), "10-bao-mat.png")

# Trang Bảo mật (thẻ Từ chối): 6 lớp bảo vệ + các phản hồi từ chối có chữ ký đúng
luu(cat(ANH / "11-bao-mat-tan-cong.png", (414, 76, 1570, 882)), "11-bao-mat-tan-cong.png")

# --- Ảnh mạch Velxio & bằng chứng kiểm thử nền tối cũ (đảo độ sáng để in rõ) ---
luu(cat(ANH / "04-mo-phong-demo.png", (250, 200, 890, 830)), "04-mo-phong-demo.png", dao=True)
luu(cat(KT / "nhat-ky-bao-thieu-tin-stt.jpg", (337, 85, 776, 600)), "nhat-ky-bao-thieu-tin-stt.png", dao=True)
luu(cat(KT / "ht18-ht28-gui-lai.png", (0, 0, 1197, 610)), "ht18-ht28-gui-lai.png", dao=True)
luu(mo(KT / "velxio-dong-ho-lech-dem-nguoc-0s.png"), "velxio-dong-ho-lech-dem-nguoc-0s.png", dao=True)
luu(cat(KT / "velxio-dong-ho-lech-dem-nguoc-dung.png", (176, 100, 576, 670)), "velxio-dong-ho-lech-dem-nguoc-dung.png", dao=True)
