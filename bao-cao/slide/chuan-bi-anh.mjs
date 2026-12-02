// Chuẩn bị ảnh cho slide bảo vệ, dùng Chromium headless của Playwright (không mở cửa sổ).
// Mọi ảnh ra nằm trong bao-cao/slide/anh-cat/ (gitignore, sinh lại được bất cứ lúc nào):
//   - hinh/<tên>.png : mọi hình SVG của bao-cao/hinh/ đổi sang PNG, nhân 2 độ phân giải (dùng được cho báo cáo Word);
//   - <tên>.png      : vùng cắt dùng trên slide. Hình SVG bỏ dòng tiêu đề (slide đã có tiêu đề); ảnh giao diện
//                      1920×1080 cắt sát phần nội dung để chữ đủ to khi chiếu.
// Chạy: node chuan-bi-anh.mjs   (cần trình duyệt của Playwright 1.63: npx playwright@1.63.0 install chromium)
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const thuMuc = dirname(fileURLToPath(import.meta.url));
const thuMucHinh = join(thuMuc, "..", "hinh");
const thuMucAnh = join(thuMuc, "..", "anh");
const raCat = join(thuMuc, "anh-cat");
const raHinh = join(raCat, "hinh");
mkdirSync(raHinh, { recursive: true });

// Vùng cắt: theo đơn vị viewBox của SVG, hoặc theo điểm ảnh của ảnh chụp 1920×1080.
const CAT_SVG = {
  "kien-truc": { x: 0, y: 62, width: 1200, height: 636 }, // bỏ tiêu đề + 3 ô "Khuôn Part" ở đáy
  "so-do-khoi": { x: 0, y: 72, width: 1100, height: 618 }, // bỏ tiêu đề, giữ chú giải màu dây
  "so-do-nguon": { x: 0, y: 84, width: 1100, height: 596 }, // bỏ tiêu đề 2 dòng
  "may-trang-thai": { x: 0, y: 66, width: 1100, height: 472 }, // bỏ tiêu đề + ô nonce ở đáy
  "mo-hinh-tan-cong": { x: 0, y: 64, width: 1100, height: 478 }, // bỏ tiêu đề + dòng "giới hạn" ở đáy
};
const CAT_ANH = [
  {
    nguon: "04-mo-phong-demo.png",
    ra: "bia-mach",
    x: 250,
    y: 200,
    width: 640,
    height: 630,
  },
  {
    // toàn khối nội dung trang Cửa (Home Assistant nền sáng)
    nguon: "02-dieu-khien.png",
    ra: "dieu-khien",
    x: 414,
    y: 144,
    width: 1156,
    height: 744,
  },
  {
    // thẻ Cửa chính Đang mở (xanh) + Cửa giả sau lệnh mở có ký (02/12) — slide 20
    nguon: "02-dieu-khien-dang-mo.png",
    ra: "o-cua-dang-mo",
    x: 414,
    y: 148,
    width: 660,
    height: 342,
  },
  {
    nguon: "01-dang-nhap.png",
    ra: "dang-nhap",
    x: 744,
    y: 382,
    width: 432,
    height: 316,
  },
  {
    nguon: "06-thong-ke.png",
    ra: "thong-ke",
    x: 414,
    y: 76,
    width: 1156,
    height: 506,
  },
  {
    // bảng Ghi xuống thiết bị (thêm / xóa thẻ, vân tay, 2 lớp) — slide 18
    nguon: "09-nguoi-dung.png",
    ra: "nguoi-dung",
    x: 1088,
    y: 74,
    width: 484,
    height: 440,
  },
  {
    // thẻ cửa đang Khóa tạm 30 s kèm nút Hủy khóa — slide 7
    nguon: "14-khoa-tam.png",
    ra: "khoa-tam",
    x: 738,
    y: 177,
    width: 336,
    height: 298,
  },
  {
    // slide 15: riêng thẻ Cửa chính (nop-2.4) để chữ lớn khi chiếu 1024×768
    nguon: "02-dieu-khien.png",
    ra: "o-cua-chinh",
    x: 412,
    y: 177,
    width: 336,
    height: 271,
  },
  {
    // slide 15: đầu khung Hoạt động gần đây (bộ lọc + các sự kiện mới nhất)
    nguon: "02-dieu-khien.png",
    ra: "nhat-ky-dau",
    x: 1078,
    y: 148,
    width: 494,
    height: 520,
  },
  {
    // slide 17: biểu đồ lượt mở theo giờ của cửa mẫu (dữ liệu mô phỏng), phóng to
    nguon: "06-thong-ke.png",
    ra: "thong-ke-gio",
    x: 416,
    y: 262,
    width: 572,
    height: 318,
  },
  {
    // slide 14: danh sách phản hồi từ chối có chữ ký đúng ở trang Bảo mật
    nguon: "11-bao-mat-tan-cong.png",
    ra: "bao-mat-tu-choi",
    x: 416,
    y: 344,
    width: 1152,
    height: 536,
  },
];

const trinhDuyet = await chromium.launch({ headless: true });
try {
  for (const ten of readdirSync(thuMucHinh)
    .filter((f) => f.endsWith(".svg"))
    .sort()) {
    const svg = readFileSync(join(thuMucHinh, ten), "utf8");
    const rong = Number(/\swidth="(\d+)"/.exec(svg)?.[1] ?? 1200);
    const cao = Number(/\sheight="(\d+)"/.exec(svg)?.[1] ?? 800);
    const trang = await trinhDuyet.newPage({
      viewport: { width: rong, height: cao },
      deviceScaleFactor: 2,
    });
    await trang.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}svg{display:block}</style></head><body>${svg}</body></html>`,
    );
    const goc = basename(ten, ".svg");
    await trang.screenshot({
      path: join(raHinh, goc + ".png"),
      clip: { x: 0, y: 0, width: rong, height: cao },
    });
    console.log(`anh-cat/hinh/${goc}.png (${rong * 2}x${cao * 2})`);
    if (CAT_SVG[goc]) {
      await trang.screenshot({
        path: join(raCat, goc + ".png"),
        clip: CAT_SVG[goc],
      });
      console.log(
        `anh-cat/${goc}.png (${CAT_SVG[goc].width * 2}x${CAT_SVG[goc].height * 2})`,
      );
    }
    await trang.close();
  }

  const trang = await trinhDuyet.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  for (const c of CAT_ANH) {
    // Trang setContent (about:blank) không được tải file://, nên nhúng ảnh dạng data URL.
    const url =
      "data:image/png;base64," +
      readFileSync(join(thuMucAnh, c.nguon)).toString("base64");
    await trang.setContent(
      `<!doctype html><html><head><style>html,body{margin:0;padding:0;background:#000}img{display:block}</style></head><body><img src="${url}"></body></html>`,
    );
    await trang.waitForFunction(
      () => document.images[0]?.complete && document.images[0].naturalWidth > 0,
    );
    const { x, y, width, height } = c;
    await trang.screenshot({
      path: join(raCat, c.ra + ".png"),
      clip: { x, y, width, height },
    });
    console.log(`anh-cat/${c.ra}.png <- anh/${c.nguon} (${width}x${height})`);
  }
  await trang.close();
} finally {
  await trinhDuyet.close();
}
