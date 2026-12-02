// Chụp khung nhật ký của tab Điều khiển (lọc "Cảnh báo" hoặc "Tất cả") bằng Chromium HEADLESS của Playwright
// (playwright-core của bao-cao/word/, không mở cửa sổ). Phiên đăng nhập lấy qua API rồi cắm cookie.
// Trước khi chụp kiểm chữ trên trang không chứa mật khẩu web / MQTT, K_goc (chỉ in OK / LO).
// Chạy: node kiem-thu/chup-nhat-ky.mjs <tệp.png> [canh_bao|tat_ca] [chuỗi neo] [px trên] [px dưới]
// Có chuỗi neo thì chỉ chụp một đoạn quanh dòng chứa chuỗi đó.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { GOC, MAY, dangNhapQuanTri, docMatKhau } from "./api.mjs";

const ra = resolve(process.argv[2] ?? "nhat-ky.png");
const loc = process.argv[3] ?? "canh_bao";
const phaiThay = process.argv[4] ?? "";
const yeuCau = createRequire(resolve(GOC, "bao-cao", "word", "package.json"));
const { chromium } = yeuCau("playwright-core");

const biMat = [];
const mk = docMatKhau();
for (const x of [mk.quanTri, mk.xem]) if (x && x.length >= 8) biMat.push(x);
const tk = JSON.parse(
  readFileSync(resolve(GOC, "bi-mat", "tai-khoan.json"), "utf8"),
);
for (const o of Object.values(tk["tai_khoan"] ?? {}))
  if (o["mat_khau"]) biMat.push(o["mat_khau"]);
biMat.push(
  readFileSync(resolve(GOC, "bi-mat", "khoa-hmac.txt"), "utf8").trim(),
);

const qt = await dangNhapQuanTri();
const giaTri = /khoacua_phien=([^;]+)/.exec(qt.cookie ?? "")?.[1];
if (!giaTri) throw new Error("khong co cookie phien");
const trinh = await chromium.launch({ headless: true });
try {
  const ctx = await trinh.newContext({
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 1.5,
  });
  await ctx.addCookies([{ name: "khoacua_phien", value: giaTri, url: MAY }]);
  const trang = await ctx.newPage();
  await trang.goto(`${MAY}/#dieu-khien`);
  await trang.waitForTimeout(4000); // nạp lịch sử từ máy ghi + SSE
  if (loc === "canh_bao")
    await trang.getByRole("button", { name: "Cảnh báo" }).first().click();
  await trang.waitForTimeout(800);
  const chu = await trang.evaluate(() => document.body.innerText);
  const lo = biMat.filter((b) => chu.includes(b)).length;
  console.log(lo ? `LO: ${lo} bi mat tren trang — KHONG chup` : "kiem lo: OK");
  if (lo) process.exit(2);
  if (phaiThay && !chu.includes(phaiThay))
    console.log(`CANH BAO: khong thay "${phaiThay}" tren trang`);
  const khung = trang
    .locator("ol")
    .filter({ has: trang.locator("li") })
    .first();
  if (phaiThay && (await trang.getByText(phaiThay).count()) > 0) {
    // chụp một đoạn quanh dòng cần thấy (danh sách dài vài nghìn điểm ảnh): đưa nó vào giữa khung nhìn rồi cắt
    const neo = trang.getByText(phaiThay).first();
    await neo.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await trang.waitForTimeout(300);
    const hopKhung = await khung.boundingBox();
    const hopNeo = await neo.boundingBox();
    const tren = Number(process.argv[5] ?? 520); // điểm ảnh CSS phía trên dòng neo
    const duoi = Number(process.argv[6] ?? 260); // và phía dưới
    const y = Math.max(0, hopNeo.y - tren);
    await trang.screenshot({
      path: ra,
      clip: {
        x: hopKhung.x,
        y,
        width: hopKhung.width,
        height: Math.min(1000 - y, tren + duoi),
      },
    });
  } else {
    await khung.screenshot({ path: ra });
  }
  const dong = (await khung.innerText())
    .split("\n")
    .filter((d) => /Thiếu tin|gửi lại/.test(d));
  console.log(`chup ${ra}\n${dong.slice(0, 12).join("\n")}`);
} finally {
  await trinh.close();
}
