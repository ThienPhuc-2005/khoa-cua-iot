// Đổi mọi hình SVG của bao-cao/hinh/ sang PNG (2,5 lần độ phân giải) vào bao-cao/word/hinh-png/ để chèn vào báo cáo
// Word. Dùng Chromium headless của Playwright, không mở cửa sổ.
// Chạy: node svg-png.mjs [tên.svg ...]   (không có tên = đổi hết; cần trình duyệt của Playwright 1.63:
// npx playwright@1.63.0 install chromium)
import { chromium } from "playwright-core";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const thuMuc = dirname(fileURLToPath(import.meta.url));
const vao = join(thuMuc, "..", "hinh");
const ra = join(thuMuc, "hinh-png");
mkdirSync(ra, { recursive: true });
const TI_LE = 2.5;
const chi = process.argv.slice(2);

const trinh = await chromium.launch({ headless: true });
try {
  for (const ten of readdirSync(vao)
    .filter((f) => f.endsWith(".svg") && (!chi.length || chi.includes(f)))
    .sort()) {
    const f = join(vao, ten);
    const m = readFileSync(f, "utf8").match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    if (!m) throw new Error("SVG không có viewBox: " + ten);
    const w = Math.ceil(Number(m[1]));
    const h = Math.ceil(Number(m[2]));
    const ctx = await trinh.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: TI_LE,
    });
    const trang = await ctx.newPage();
    await trang.goto(pathToFileURL(f).href);
    await trang.waitForTimeout(150);
    const dich = join(ra, basename(ten, ".svg") + ".png");
    await trang.screenshot({
      path: dich,
      clip: { x: 0, y: 0, width: w, height: h },
    });
    await ctx.close();
    console.log("xong", basename(dich), `${w * TI_LE}x${h * TI_LE}`);
  }
} finally {
  await trinh.close();
}
