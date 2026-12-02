// Đếm test tự động của dashboard theo từng tệp (chạy thật từng tệp bằng tsx --test), ghi so-lieu-test.json.
// build.js (báo cáo Word) và ../slide/tao-slide.cjs đọc tệp này, nên số test trong báo cáo, slide luôn là số của
// lần chạy gần nhất — không gõ tay. Chạy lại sau mỗi lần thêm / bớt test:  node dem-test.mjs   (mất khoảng 1 phút)
import { execFileSync } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const day = dirname(fileURLToPath(import.meta.url));
const dash = join(day, "..", "..", "dashboard");
const tsx = join(dash, "node_modules", "tsx", "dist", "cli.mjs");
const tep = readdirSync(join(dash, "tests"))
  .filter((f) => f.endsWith(".test.ts"))
  .sort();
const theoTep = {};
let tong = 0;
let dat = 0;
for (const f of tep) {
  let ra = "";
  try {
    ra = execFileSync(process.execPath, [tsx, "--test", join("tests", f)], {
      cwd: dash,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 300000,
    });
  } catch (e) {
    ra = String(e.stdout || "") + String(e.stderr || ""); // có test hỏng vẫn đọc được số đếm
  }
  const n = Number((ra.match(/ℹ tests (\d+)/) || [])[1] || NaN);
  const p = Number((ra.match(/ℹ pass (\d+)/) || [])[1] || NaN);
  if (!Number.isFinite(n) || !Number.isFinite(p))
    throw new Error("không đọc được số test của " + f);
  theoTep[f] = { test: n, dat: p };
  tong += n;
  dat += p;
  console.log(`${f}: ${p}/${n}`);
}
const d = new Date();
const ngay = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
writeFileSync(
  join(day, "so-lieu-test.json"),
  JSON.stringify({ ngay, tong, dat, theo_tep: theoTep }, null, 2) + "\n",
);
console.log(`tổng ${dat}/${tong} (${ngay}) -> so-lieu-test.json`);
