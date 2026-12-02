// Tap phuong an du phong "Velxio treo -> lam lai canh 1-5 tren thiet bi gia cua-gia" (kich-ban-demo.md muc 2).
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import {
  GOC,
  dangNhapQuanTri,
  gio,
  laTin,
  nghi,
  ngheSuKien,
  tinMqtt,
} from "../api.mjs";

const RA =
  `${GOC}/kiem-thu/tap-duot-lan-2/du-phong.json`;
const CUA = "cua-gia";
const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
await sse.daMo;
await nghi(500);
let tt = null;
sse.nghe((sk) => {
  const t = tinMqtt(sk);
  if (t && t.cua === CUA && t.kenh === "trangthai" && t.json) tt = t.json;
});
const anh = sse.ds.find((s) => s.ten === "anh");
if (anh?.du.cua?.[CUA]?.trangThai?.tho)
  tt = JSON.parse(anh.du.cua[CUA].trangThai.tho);
const choNk = (dk, han = 10000) =>
  sse.cho(
    laTin(CUA, "nhatky", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choPh = (dk, han = 10000) =>
  sse.cho(
    laTin(CUA, "phanhoi", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choKhoa = () =>
  tt?.cua === "khoa"
    ? Promise.resolve(true)
    : sse.cho(
        laTin(CUA, "trangthai", (j) => j?.cua === "khoa"),
        15000,
      );
const nk = (sk) => {
  if (!sk) return "KHONG THAY";
  const j = tinMqtt(sk).json;
  return `${j.su_kien}/${j.cach ?? "-"} "${j.lydo}" (stt ${j.stt})`;
};
const kq = [];
async function buoc(ten, fn) {
  const dau = Date.now();
  const ghi = [];
  const g = (s) => {
    ghi.push(s);
    console.log(`  ${s}`);
  };
  console.log(`\n[${gio()}] === ${ten}`);
  let dat;
  try {
    dat = (await fn(g)) !== false;
  } catch (e) {
    dat = false;
    g(`LOI: ${e.stack}`);
  }
  const giay = +((Date.now() - dau) / 1000).toFixed(1);
  kq.push({ ten, giay, dat, ghi });
  console.log(`  -> ${giay} s ${dat ? "DAT" : "KHONG DAT"}`);
  writeFileSync(RA, JSON.stringify(kq, null, 1));
}
const bam = (hd) => qt.tbg(hd);

await buoc("DP canh 0: cua-gia online, khoa, co the", async (g) => {
  const ht = (await qt.get("/api/he-thong")).json;
  g(
    `ketNoi=${ht.lenh.cua[CUA].ketNoi} choKy=${ht.lenh.cua[CUA].choKy} cua=${tt?.cua} so_the=${tt?.so_the} fw=${tt?.fw}`,
  );
  return ht.lenh.cua[CUA].ketNoi === "online" && tt?.cua === "khoa";
});
await buoc("DP canh 1: quet the dung, ngon 1, Exit", async (g) => {
  let ok = true;
  for (const [hd, dk] of [
    [
      { hanh_dong: "quet", uid: "DE:AD:BE:EF" },
      (j) => j.su_kien === "mo" && j.cach === "the",
    ],
    [
      { hanh_dong: "ngon", vt: 1 },
      (j) => j.su_kien === "mo" && j.cach === "van_tay",
    ],
    [{ hanh_dong: "exit" }, (j) => j.su_kien === "mo" && j.cach === "nut"],
  ]) {
    const p = choNk(dk);
    const dau = Date.now();
    const r = await bam(hd);
    const sk = await p;
    g(
      `${JSON.stringify(hd)} -> ${r.ma} web "${nk(sk)}" sau ${sk ? ((sk.luc - dau) / 1000).toFixed(2) : "?"} s`,
    );
    ok &&= !!sk;
    await choKhoa();
    await nghi(500);
  }
  return ok;
});
await buoc(
  "DP canh 2: ngon la x5 -> khoa tam; the dung bi tu choi; Exit van mo; huy khoa tam",
  async (g) => {
    const pK = choNk((j) => j.su_kien === "khoa_tam", 20000);
    for (let i = 0; i < 5; i++) {
      await bam({ hanh_dong: "ngon", vt: "la" });
      await nghi(700);
    }
    g(`-> ${nk(await pK)}; tt che_do=${tt?.che_do} con_lai=${tt?.con_lai}`);
    const p1 = choNk((j) => j.su_kien === "tu_choi" && j.cach === "the");
    await bam({ hanh_dong: "quet", uid: "DE:AD:BE:EF" });
    g(`the dung luc khoa -> ${nk(await p1)}`);
    const p2 = choNk((j) => j.su_kien === "mo" && j.cach === "nut");
    await bam({ hanh_dong: "exit" });
    g(`Exit luc khoa -> ${nk(await p2)}`);
    await choKhoa();
    await nghi(500);
    const r = await qt.lenh(CUA, "huy_khoa_tam");
    await nghi(800);
    g(
      `huy khoa tam: ${r.ma} ${r.kq?.trangThai}/${r.kq?.lydo} ${r.loi ?? ""} (${r.msClient.toFixed(0)} ms); tt muc_khoa=${tt?.muc_khoa} che_do=${tt?.che_do}`,
    );
    return r.kq?.lydo === "da_huy_khoa_tam";
  },
);
// cảnh 3–4 dự phòng: kẻ tấn công nhắm cua-gia
const ra = [];
let maTc = null;
const tc = spawn(
  process.execPath,
  [
    "khoa-cua/kiem-thu/tan-cong-b.mjs",
    "--cua",
    CUA,
    "--cho",
    "120",
    "--sau",
    "3",
  ],
  { cwd: `${GOC}/..`, stdio: ["ignore", "pipe", "pipe"] },
);
tc.stdout.on("data", (b) =>
  ra.push(...b.toString().split(/\r?\n/).filter(Boolean)),
);
tc.stderr.on("data", (b) =>
  ra.push(...b.toString().split(/\r?\n/).filter(Boolean)),
);
const xong = new Promise((ok) =>
  tc.on("exit", (m) => {
    maTc = m;
    ok(m);
  }),
);
await buoc(
  "DP canh 3+4: Mo tu web + ke tan cong (--cua cua-gia)",
  async (g) => {
    while (!ra.some((d) => d.includes("da vao broker")) && maTc === null)
      await nghi(100);
    await nghi(3000);
    await choKhoa();
    const pPh = [
      choPh((j) => j.lydo === "sai_dinh_dang", 30000),
      choPh((j) => j.lydo === "nonce_cu", 30000),
      choPh((j) => j.lydo === "ky_sai", 30000),
    ];
    const r = await qt.lenh(CUA, "mo");
    g(
      `Mo: ${r.ma} ${r.kq?.trangThai}/${r.kq?.lydo} (${r.msClient.toFixed(0)} ms)`,
    );
    await xong;
    for (const d of ra) g(`[ke-tan-cong] ${d}`);
    const ph = await Promise.all(pPh);
    g(
      `phanhoi: ${ph.map((sk) => (sk ? tinMqtt(sk).json.lydo : "KHONG THAY")).join(", ")}; cua=${tt?.cua}`,
    );
    return r.kq?.lydo === "da_mo" && ph.every(Boolean) && maTc === 0;
  },
);
await buoc(
  "DP canh 5: mat_mang 60 s -> offline ngay, thao tac xep hang, online lai, gui bu",
  async (g) => {
    const pOff = sse.cho(
      laTin(CUA, "ketnoi", (_j, t) => t.tho === "offline"),
      30000,
    );
    const dau = Date.now();
    const r = await bam({ hanh_dong: "mat_mang", giay: 60 });
    const off = await pOff;
    g(
      `mat_mang: ${r.ma}; offline sau ${off ? ((off.luc - dau) / 1000).toFixed(2) : "?"} s`,
    );
    const pThe = choNk((j) => j.su_kien === "mo" && j.cach === "the", 120000);
    await nghi(2000);
    const lucQuet = Date.now();
    await bam({ hanh_dong: "quet", uid: "DE:AD:BE:EF" });
    const pOn = sse.cho(
      laTin(CUA, "ketnoi", (_j, t) => t.tho === "online"),
      120000,
    );
    const on = await pOn;
    g(
      `online lai sau ${on ? ((on.luc - dau) / 1000).toFixed(1) : "?"} s ke tu luc mat mang`,
    );
    const the = await pThe;
    g(
      `su kien quet luc offline: ${nk(the)}; t goc ${the ? new Date(tinMqtt(the).json.t * 1000).toLocaleTimeString("vi-VN") : "?"}; quet luc ${gio(lucQuet)}`,
    );
    return !!off && !!on && !!the;
  },
);
sse.dung();
await qt.post("/api/dang-xuat");
console.log(`\nDat ${kq.filter((x) => x.dat).length}/${kq.length}`);
process.exit(0);
