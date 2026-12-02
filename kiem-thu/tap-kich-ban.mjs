// Tập dượt kịch bản demo (bao-cao/kich-ban-demo.md mục 1) trên firmware bản nộp chạy trong Velxio, đúng thứ tự
// cảnh 1 -> 6, làm đúng thao tác của từng cảnh và BẤM GIỜ phần máy (không tính thời gian người nói).
// Chạy khi server dashboard + Velxio (chay-velxio.py --dieu-khien 8799) + broker đang chạy, cửa cua-chinh online
// và thẻ DE:AD:BE:EF (nút DAT THE 2) đã có trong danh sách thẻ của cửa:
//   node kiem-thu/tap-kich-ban.mjs
// Ghi bao-mat/bang-chung/tap-kich-ban.json.
import { spawn, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  GOC,
  dangNhapQuanTri,
  gio,
  laTin,
  nghi,
  ngheSuKien,
  tinMqtt,
  velxio,
} from "./api.mjs";

const CUA = "cua-chinh";
const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
await sse.daMo;
await nghi(300);
const vx = velxio();
await vx.napMach();
let tt = null;
const anh = sse.ds.find((s) => s.ten === "anh");
if (anh?.du.cua[CUA]?.trangThai?.tho)
  tt = JSON.parse(anh.du.cua[CUA].trangThai.tho);
sse.nghe((sk) => {
  const t = tinMqtt(sk);
  if (t && t.cua === CUA && t.kenh === "trangthai" && t.json) tt = t.json;
});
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
        10000,
      );
const nk = (sk) => {
  if (!sk) return "KHONG THAY";
  const j = tinMqtt(sk).json;
  return `${j.su_kien}/${j.cach ?? "-"} "${j.lydo}" (stt ${j.stt})`;
};
const docker = (lenh) => {
  const dau = Date.now();
  const r = spawnSync(
    "wsl",
    [
      "-d",
      "Ubuntu",
      "--",
      "bash",
      "-c",
      `export PATH=/usr/sbin:/usr/bin:/sbin:/bin; ${lenh}`,
    ],
    {
      encoding: "utf8",
      timeout: 120000,
    },
  );
  return {
    ma: r.status,
    ra: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(),
    giay: (Date.now() - dau) / 1000,
  };
};

const canh = [];
async function bamGio(so, ten, fn) {
  const dau = Date.now();
  console.log(`\n[${gio()}] === Canh ${so}. ${ten}`);
  const ghiChu = [];
  const ghi = (s) => {
    ghiChu.push(s);
    console.log(`  ${s}`);
  };
  let dat = true;
  try {
    dat = (await fn(ghi)) !== false;
  } catch (e) {
    dat = false;
    ghi(`LOI: ${e.message}`);
  }
  const giay = (Date.now() - dau) / 1000;
  canh.push({ so, ten, giay_may: +giay.toFixed(1), dat, ghi_chu: ghiChu });
  console.log(
    `  -> canh ${so}: ${giay.toFixed(1)} s (${dat ? "dung nhu kich ban" : "KHAC kich ban"})`,
  );
}

// ---------------------------------------------------------------- cảnh 0
await bamGio(
  0,
  "Gioi thieu man hinh: cua online, trang thai khoa",
  async (ghi) => {
    const ht = (await qt.get("/api/he-thong")).json;
    ghi(
      `ketNoi=${ht.lenh.cua[CUA].ketNoi}, cua=${tt?.cua}, so_the=${tt?.so_the}, fw=${tt?.fw}`,
    );
    return (
      ht.lenh.cua[CUA].ketNoi === "online" &&
      tt?.cua === "khoa" &&
      tt?.so_the >= 1
    );
  },
);

// ---------------------------------------------------------------- cảnh 1
await bamGio(
  1,
  "Mo tai cho: the dung (DAT THE 2) -> van tay dung (NGON 1) -> nut Exit",
  async (ghi) => {
    let ok = true;
    for (const [nut, dk] of [
      ["DAT THE 2", (j) => j.su_kien === "mo" && j.cach === "the"],
      ["NGON 1", (j) => j.su_kien === "mo" && j.cach === "van_tay"],
      ["EXIT", (j) => j.su_kien === "mo" && j.cach === "nut"],
    ]) {
      const p = choNk(dk);
      const dau = Date.now();
      await vx.nhan(nut);
      const sk = await p;
      ghi(
        `${nut}: web thay "${nk(sk)}" sau ${sk ? ((sk.luc - dau) / 1000).toFixed(2) : "?"} s`,
      );
      ok &&= !!sk;
      await choKhoa();
      await nghi(1900);
    }
    return ok;
  },
);

// ---------------------------------------------------------------- cảnh 2
await bamGio(
  2,
  "Sai 5 lan -> khoa tam; trong luc khoa: the dung bi tu choi, Exit van mo; Huy khoa tam tu web",
  async (ghi) => {
    const pKhoa = choNk((j) => j.su_kien === "khoa_tam", 30000);
    for (let i = 0; i < 5; i++) {
      await vx.nhan("NGON 2"); // vân tay lạ (THE2 là thẻ ĐÚNG đã thêm ở T-10)
      await nghi(1900);
    }
    const k = await pKhoa;
    ghi(`5 lan van tay la (NGON 2) -> ${nk(k)}`);
    const p1 = choNk((j) => j.su_kien === "tu_choi" && j.cach === "the");
    await vx.nhan("DAT THE 2");
    ghi(`the dung luc khoa -> ${nk(await p1)}`);
    await nghi(1900);
    const p2 = choNk((j) => j.su_kien === "mo" && j.cach === "nut");
    await vx.nhan("EXIT");
    ghi(`Exit luc khoa -> ${nk(await p2)}`);
    await choKhoa();
    const pHet = choNk((j) => j.su_kien === "het_khoa_tam");
    // Chờ trangthai KẾ TIẾP mang muc_khoa = 0 (đọc biến tt ngay sau lệnh là đọc ảnh chụp CŨ, trước khi cửa gửi
    // trangthai mới — lần tập 1 vì vậy ghi nhầm "muc_khoa=1" dù bậc khóa đã về 0)
    const pTt = sse.cho(
      laTin(CUA, "trangthai", (j) => j?.muc_khoa === 0),
      5000,
    );
    const r = await qt.lenh(CUA, "huy_khoa_tam");
    const ttSau = await pTt;
    ghi(
      `Huy khoa tam: ${r.kq?.trangThai}/${r.kq?.lydo} (${r.msClient.toFixed(0)} ms) -> ${nk(await pHet)}; trangthai ke tiep: muc_khoa=${ttSau ? tinMqtt(ttSau).json.muc_khoa : "khong thay trong 5 s"}`,
    );
    return !!k && r.kq?.lydo === "da_huy_khoa_tam";
  },
);

// ---------------------------------------------------------------- cảnh 3 (kẻ tấn công nghe trước)
const raTanCong = [];
const keTanCong = spawn(
  process.execPath,
  [
    resolve(GOC, "kiem-thu", "tan-cong-b.mjs"),
    "--cua",
    CUA,
    "--cho",
    "60",
    "--sau",
    "3",
  ],
  {
    stdio: ["ignore", "pipe", "pipe"],
  },
);
keTanCong.stdout.on("data", (b) =>
  raTanCong.push(...b.toString().split(/\r?\n/).filter(Boolean)),
);
keTanCong.stderr.on("data", (b) =>
  raTanCong.push(...b.toString().split(/\r?\n/).filter(Boolean)),
);
const xongTanCong = new Promise((ok) => keTanCong.on("exit", ok));
while (!raTanCong.some((d) => d.includes("da vao broker"))) await nghi(100);
await nghi(500);

await bamGio(
  3,
  "Mo tu web (lenh ky); tab Bao mat hien id, nonce, ky",
  async (ghi) => {
    await choKhoa();
    const r = await qt.lenh(CUA, "mo");
    const ds = (await qt.get("/api/lenh?gioi_han=5")).json.daGui[0];
    ghi(
      `Mo: ${r.kq?.trangThai}/${r.kq?.lydo} sau ${r.msClient.toFixed(0)} ms; lenh vua gui trong /api/lenh: ${JSON.stringify(ds).slice(0, 220)}`,
    );
    return r.kq?.lydo === "da_mo";
  },
);

// ---------------------------------------------------------------- cảnh 4
let lucNgat = 0;
await bamGio(
  4,
  "Tan cong: (c1) v1 tu che, (b) phat lai, (c2) sua chu ky [ke-tan-cong]; (a) noi broker khong mat khau; ngat mang Velxio",
  async (ghi) => {
    await choKhoa();
    const pPh = [
      choPh((j) => j.lydo === "sai_dinh_dang", 30000),
      choPh((j) => j.lydo === "nonce_cu", 30000),
      choPh((j) => j.lydo === "ky_sai", 30000),
    ];
    let moTrongLuc = false;
    const pMo = choNk((j) => j.su_kien === "mo", 20000).then(
      (sk) => (moTrongLuc = !!sk),
    );
    const ma = await xongTanCong;
    for (const d of raTanCong) ghi(`[ke-tan-cong] ${d}`);
    const ph = await Promise.all(pPh);
    ghi(
      `phanhoi tren server: ${ph.map((sk) => (sk ? tinMqtt(sk).json.lydo + " ok=" + tinMqtt(sk).json.ok : "KHONG THAY")).join(", ")}; cua van khoa: ${tt?.cua}`,
    );
    void pMo;
    const a = docker(
      "docker run --rm -i --network khoacua --entrypoint sh eclipse-mosquitto:2.0.22 -c 'cat > /tmp/ca.crt && mosquitto_pub -h 10.89.0.10 -p 8883 --cafile /tmp/ca.crt -t khoacua/nhom3-a7f2/cua-chinh/lenh -m thu-an-danh' < /mnt/c/dev/iot-hoc/khoa-cua/bi-mat/ca.crt",
    );
    ghi(
      `(a) an danh qua 8883+TLS: ma thoat ${a.ma}, "${a.ra}" (${a.giay.toFixed(1)} s)`,
    );
    const l = docker(
      'docker logs --since 2m khoacua-broker 2>&1 | grep -E "not authorised|Denied" | tail -3',
    );
    ghi(
      `log broker: ${l.ra.split("\n").slice(-2).join(" | ")} (${l.giay.toFixed(1)} s)`,
    );
    lucNgat = Date.now();
    const n = docker("docker network disconnect khoacua velxio");
    ghi(`ngat mang Velxio: ma ${n.ma} (${n.giay.toFixed(1)} s)`);
    return (
      ma === 0 && ph.every(Boolean) && !moTrongLuc && a.ma === 5 && n.ma === 0
    );
  },
);

// ---------------------------------------------------------------- cảnh 5
await bamGio(
  5,
  "Rot mang -> web offline; cho man TFT doi MQTT -> WIFI; quet the; noi mang lai -> online, gui bu",
  async (ghi) => {
    const viTri = (await vx.trangThai()).den;
    const pOff = sse.cho(
      laTin(CUA, "ketnoi", (_j, t) => t.tho === "offline"),
      150000,
    );
    const pBiet = vx
      .choSerial("Dang noi TLS", viTri, 150)
      .then((k) => ({ k, luc: Date.now() }));
    const off = await pOff;
    ghi(
      `web bao offline sau ${off ? ((off.luc - lucNgat) / 1000).toFixed(1) : "?"} s tu luc ngat`,
    );
    const biet = await pBiet;
    ghi(
      `firmware tu biet mat broker (TFT: MQTT -> WIFI) sau ${biet.k ? ((biet.luc - lucNgat) / 1000).toFixed(1) : "?"} s tu luc ngat`,
    );
    await nghi(1000);
    const sttTruoc = tt ? null : null;
    void sttTruoc;
    const pThe = choNk((j) => j.su_kien === "mo" && j.cach === "the", 300000);
    const lucQuet = Date.now();
    await vx.nhan("DAT THE 2");
    const coMo = await vx.choSerial("The hop le", viTri, 8);
    ghi(`quet the luc offline: cua mo tai cho = ${!!coMo}`);
    await nghi(5000);
    const pOn = sse.cho(
      laTin(CUA, "ketnoi", (_j, t) => t.tho === "online"),
      300000,
    );
    const dauNoi = Date.now();
    const n = docker("docker network connect --ip 10.89.0.20 khoacua velxio");
    ghi(
      `noi mang lai: ma ${n.ma} (${n.giay.toFixed(1)} s), mat mang tong ${((dauNoi - lucNgat) / 1000).toFixed(0)} s`,
    );
    const on = await pOn;
    ghi(
      `online lai sau ${on ? ((on.luc - dauNoi) / 1000).toFixed(1) : "?"} s tu luc noi mang`,
    );
    const the = await Promise.race([pThe, nghi(20000).then(() => null)]);
    ghi(
      `su kien quet the luc offline den web: ${nk(the)}; t goc ${the ? new Date(tinMqtt(the).json.t * 1000).toLocaleTimeString("vi-VN") : "?"} (dong ho thiet bi), quet luc ${gio(lucQuet)} (may nay)`,
    );
    return !!off && !!biet.k && !!coMo && !!on && !!the;
  },
);

// ---------------------------------------------------------------- cảnh 6
await bamGio(6, "Thong ke va phan tich; xuat CSV", async (ghi) => {
  const homNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const d = (
    await qt.get(`/api/thong-ke?cua=${CUA}&tu=${homNay}&den=${homNay}`)
  ).json;
  const csv = await qt.get("/api/lich-su.csv");
  ghi(
    `thong ke hom nay ${CUA}: ${d.tong.mo} mo, ${d.tong.tuChoi} tu choi, ${d.tong.khoaTam} khoa tam; ${d.nhanXet.length} nhan xet; CSV ${csv.chu.split("\r\n").length - 2} dong`,
  );
  return d.tong.mo > 0;
});

sse.dung();
const tong = canh.reduce((s, c) => s + c.giay_may, 0);
writeFileSync(
  resolve(GOC, "bao-mat", "bang-chung", "tap-kich-ban.json"),
  JSON.stringify(
    { luc: new Date().toISOString(), tong_giay_may: +tong.toFixed(1), canh },
    null,
    2,
  ) + "\n",
);
console.log(`\nTong thoi gian may (khong tinh loi noi): ${tong.toFixed(0)} s`);
process.exit(canh.every((c) => c.dat) ? 0 : 1);
