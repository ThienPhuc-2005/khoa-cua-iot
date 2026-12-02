// Kiểm thử chức năng ĐẦU-CUỐI cả hệ thống (giai đoạn F, bảng test bao-cao/bang-test.md).
//
// Lái hệ thống thật như người dùng: trình duyệt (ở đây là script) → server dashboard (đăng nhập, lớp gác,
// ký lệnh, SSE, SQLite) → broker Mosquitto TLS → thiết bị. Hai thiết bị:
//   - cua-chinh: firmware bản nộp chạy trên Velxio (wokwi/chay-velxio.py ... --dieu-khien 8799), nhấn nút
//     thẻ / vân tay / Exit và gõ Serial qua cổng điều khiển;
//   - cua-gia: thiết bị giả TS trong server (POST /api/thiet-bi-gia).
// Script KHÔNG nối broker, KHÔNG giữ khóa, KHÔNG ký: lệnh đi qua POST /api/lenh (luật 10 — một tiến trình ký).
// Kết quả nhìn từ phía server: sự kiện SSE /api/su-kien (tin MQTT server đã nhận), /api/lich-su, /api/phan-hoi.
//
// Cần chạy trước:
//   broker + Velxio (launcher/bat-nen.sh, hoặc broker/chay-broker.sh + wokwi/cho-nhung-velxio.sh)
//   cd dashboard && npm run build && npm run preview          (cổng 5320; chờ 100 s mới ký được)
//   cd wokwi && python chay-velxio.py ../firmware-ban-nop --giay 7200 --dieu-khien 8799 --log fw.log
// Chạy:  node kiem-thu/thu-he-thong.mjs [--nhom cuc-bo,nhip,lwt,mang-gia,mang-velxio,web,dang-nhap]
//                                         [--cua cua-gia,cua-chinh]
// Ghi: bao-mat/bang-chung/he-thong-kiem-thu.json (gộp theo mã ca, chạy lại một nhóm thì thay ca của nhóm đó)
//      bao-mat/bang-chung/he-thong-kiem-thu.txt  (nhật ký từng lần chạy, nối thêm)
// Nhóm "dang-nhap" khóa đăng nhập 5 phút (RAM của server) — để cuối, phiên đang mở vẫn dùng được.
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  GOC,
  MAY,
  NHA,
  PhienWeb,
  dangNhapQuanTri,
  dangNhapXem,
  docMatKhau,
  gio,
  laTin,
  nghi,
  ngheSuKien,
  tinMqtt,
  velxio,
} from "./api.mjs";

const doiSo = process.argv.slice(2);
const lay = (ten, md) => {
  const i = doiSo.indexOf(ten);
  return i >= 0 && i + 1 < doiSo.length ? doiSo[i + 1] : md;
};
const NHOM = lay(
  "--nhom",
  "cuc-bo,nhip,lwt,mang-gia,mang-velxio,web,dang-nhap",
).split(",");
const DS_CUA = lay("--cua", "cua-gia,cua-chinh").split(",");
const TEP_JSON = resolve(
  GOC,
  "bao-mat",
  "bang-chung",
  "he-thong-kiem-thu.json",
);
const TEP_TXT = resolve(GOC, "bao-mat", "bang-chung", "he-thong-kiem-thu.txt");

// ------------------------------------------------------------------ ghi kết quả
const dongLog = [];
const t0 = Date.now();
function log(s) {
  const d = `[${gio()} +${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s] ${s}`;
  console.log(d);
  dongLog.push(d);
}
const KQ = [];
async function ca(ma, cua, ten, fn) {
  const dau = Date.now();
  log(`--- ${ma} ${cua ?? ""} ${ten}`);
  let r;
  try {
    r = await fn();
  } catch (e) {
    r = { dat: false, thuc_te: `LOI: ${e.message}` };
  }
  const muc = {
    ma,
    cua: cua ?? "-",
    ten,
    dat: !!r.dat,
    thuc_te: r.thuc_te,
    bang_chung: r.bang_chung ?? null,
    luc: new Date(dau).toISOString(),
    giay: +((Date.now() - dau) / 1000).toFixed(1),
  };
  KQ.push(muc);
  log(`${muc.dat ? "DAT " : "HONG"} ${ma} ${cua ?? ""}: ${muc.thuc_te}`);
  return r;
}
function luuKetQua() {
  let cu = { ca: [] };
  if (existsSync(TEP_JSON)) {
    try {
      cu = JSON.parse(readFileSync(TEP_JSON, "utf8"));
    } catch {
      /* hỏng thì ghi mới */
    }
  }
  const khoa = (m) => `${m.ma}|${m.cua}`;
  const moi = new Map(cu.ca.map((m) => [khoa(m), m]));
  for (const m of KQ) moi.set(khoa(m), m);
  const ds = [...moi.values()].sort(
    (a, b) => a.ma.localeCompare(b.ma) || a.cua.localeCompare(b.cua),
  );
  writeFileSync(
    TEP_JSON,
    JSON.stringify(
      {
        mo_ta:
          "Kiem thu dau-cuoi he thong (kiem-thu/thu-he-thong.mjs). Moi ca chay that qua server dashboard :5320.",
        cap_nhat: new Date().toISOString(),
        so_dat: ds.filter((m) => m.dat).length,
        so_hong: ds.filter((m) => !m.dat).length,
        ca: ds,
      },
      null,
      2,
    ) + "\n",
  );
  appendFileSync(
    TEP_TXT,
    `\n===== Lan chay ${new Date(t0).toISOString()} nhom=${NHOM.join(",")} cua=${DS_CUA.join(",")} =====\n` +
      dongLog.join("\n") +
      `\nTong lan nay: ${KQ.filter((m) => m.dat).length} dat / ${KQ.length}\n`,
  );
}

// ------------------------------------------------------------------ kết nối
const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
log(`SSE mo: HTTP ${await sse.daMo}`);
await nghi(500);
const vx = velxio();
let coVelxio = false;
try {
  const nut = await vx.napMach();
  coVelxio = true;
  log(`Velxio: ${JSON.stringify(nut)}`);
} catch (e) {
  log(`Velxio khong co cong dieu khien (${e.message}) — bo cac ca cua-chinh`);
}

// trạng thái mới nhất của từng cửa, cập nhật từ SSE
const tt = {};
const ketNoi = {};
const anh = sse.ds.find((s) => s.ten === "anh");
if (anh)
  for (const [id, c] of Object.entries(anh.du.cua)) {
    if (c.trangThai?.tho) tt[id] = JSON.parse(c.trangThai.tho);
    ketNoi[id] = c.ketNoi?.gt;
  }
const capNhatTt = (sk) => {
  const t = tinMqtt(sk);
  if (!t) return false;
  if (t.kenh === "trangthai" && t.json) tt[t.cua] = t.json;
  if (t.kenh === "ketnoi") ketNoi[t.cua] = t.tho;
  return false;
};
sse.nghe(capNhatTt);

const choNk = (cua, dk, han = 10000) =>
  sse.cho(
    laTin(cua, "nhatky", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choCb = (cua, dk, han = 10000) =>
  sse.cho(
    laTin(cua, "canhbao", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
async function choTt(cua, dk, han = 10000) {
  if (tt[cua] && dk(tt[cua]))
    return { json: tt[cua], luc: Date.now(), coSan: true };
  const sk = await sse.cho(
    laTin(cua, "trangthai", (j) => !!j && dk(j)),
    han,
  );
  return sk ? { json: tinMqtt(sk).json, luc: sk.luc } : null;
}
const choKetNoi = (cua, gt, han) =>
  sse.cho(
    laTin(cua, "ketnoi", (_j, t) => t.tho === gt),
    han,
  );
const nkTom = (sk) => {
  if (!sk) return "khong thay";
  const j = tinMqtt(sk).json;
  return `${j.su_kien}/${j.cach ?? "-"}${j.ma ? " ma=" + j.ma : ""} "${j.lydo}" sai=${j.sai} (boot ${j.boot} stt ${j.stt})`;
};
const ttTom = (j) =>
  j
    ? `cua=${j.cua} che_do=${j.che_do} sai=${j.sai} so_the=${j.so_the} muc_khoa=${j.muc_khoa} con_lai=${j.con_lai} hai_lop=${j.hai_lop} boot=${j.boot}`
    : "khong co trangthai";

async function lenh(cua, ten, thamso) {
  const r = await qt.lenh(cua, ten, thamso);
  const kq = r.kq;
  const tom = kq
    ? `${ten} -> ${kq.trangThai}/${kq.lydo} (server ${kq.xongLuc ? kq.xongLuc - kq.guiLuc : "?"} ms, client ${r.msClient.toFixed(0)} ms)`
    : `${ten} -> HTTP ${r.ma} ${r.maLoi}: ${r.loi}`;
  log(`  lenh ${cua}: ${tom}`);
  return { ...r, tom };
}

/** Gửi lệnh, gặp "chet"/"da_ky" (nhịp 60 s đổi nonce giữa chừng) thì chờ trạng thái mới rồi bấm lại (≤ 3 lần). */
async function lenhChac(cua, ten, thamso) {
  let r;
  for (let lan = 0; lan < 3; lan++) {
    r = await lenh(cua, ten, thamso);
    const tr = r.kq?.trangThai;
    if (tr === "xong" || tr === "khong_lam") return r;
    if (r.maLoi === "dang_cho") await nghi(3000);
    else await nghi(2500);
  }
  return r;
}

// ------------------------------------------------------------------ thiết bị
const UID_GIA_UNG_VIEN = [
  "C0:FF:EE:01",
  "C0:FF:EE:02",
  "C0:FF:EE:03",
  "C0:FF:EE:04",
];
let uidGia = UID_GIA_UNG_VIEN[0];
function thietBi(cua) {
  if (cua === "cua-chinh")
    return {
      cua,
      khe: 1900, // > 1,5 s chip giữ thẻ / ngón: mỗi lần là một lần đặt MỚI
      uid: "DE:AD:BE:EF", // DAT THE 2 (DAT THE 1 = A1:B2:C3:D4 = thẻ master)
      the: () => vx.nhan("DAT THE 2"),
      master: () => vx.nhan("DAT THE 1"),
      ngonDung: () => vx.nhan("NGON 1"),
      ngonLa: () => vx.nhan("NGON 2"),
      exit: () => vx.nhan("EXIT"),
      reset: () => vx.serial("reset\n"),
    };
  return {
    cua,
    khe: 500,
    get uid() {
      return uidGia;
    },
    the: () => qt.tbg({ hanh_dong: "quet", uid: uidGia }),
    master: () => qt.tbg({ hanh_dong: "quet", uid: "master" }),
    ngonDung: () => qt.tbg({ hanh_dong: "ngon", vt: 1 }),
    ngonLa: () => qt.tbg({ hanh_dong: "ngon", vt: "la" }),
    exit: () => qt.tbg({ hanh_dong: "exit" }),
    reset: () => qt.tbg({ hanh_dong: "reset" }),
  };
}

async function batThietBiGia() {
  const tbg = (await qt.get("/api/thiet-bi-gia")).json;
  if (tbg.tinhTrang !== "dang_chay") {
    // trangthai cũ (retained trên broker, của lần bật trước) không tính: chờ trangthai MỚI sau khi bật
    const pOn = choKetNoi("cua-gia", "online", 40000);
    const pTt = sse.cho(
      laTin("cua-gia", "trangthai", (j) => !!j?.nonce),
      40000,
    );
    const r = await qt.tbg({ hanh_dong: "bat" });
    if (r.ma !== 200) throw new Error(`bat thiet bi gia: ${r.json?.loi}`);
    if (!(await pOn)) throw new Error("thiet bi gia khong online sau 40 s");
    if (!(await pTt)) throw new Error("thiet bi gia khong gui trangthai");
  }
  await choTt("cua-gia", (j) => !!j.nonce && j.fw?.startsWith("gia"), 15000);
  return (await qt.get("/api/thiet-bi-gia")).json;
}

/** Mở bằng vân tay đúng để đếm sai và bậc khóa về 0 (chuẩn bị cho ca sau). */
async function veSach(tb) {
  const c = tb.cua;
  if (tt[c]?.che_do === "khoa_tam") await lenhChac(c, "huy_khoa_tam");
  if (tt[c]?.hai_lop) await lenhChac(c, "che_do_2_lop", { bat: false });
  if ((tt[c]?.sai ?? 0) > 0 || (tt[c]?.muc_khoa ?? 0) > 0) {
    const p = choNk(
      c,
      (j) => j.su_kien === "mo" && j.cach === "van_tay",
      10000,
    );
    await tb.ngonDung();
    await p;
    await nghi(tb.khe);
  }
  await choTt(c, (j) => j.cua === "khoa", 8000);
}

// ------------------------------------------------------------------ NHÓM cuc-bo: HT01–HT14 cho từng cửa
async function nhomCucBo(cua) {
  const tb = thietBi(cua);
  if (cua === "cua-gia") {
    const tbg = await batThietBiGia();
    const coSan = tbg.thietBi?.may?.the ?? [];
    uidGia = UID_GIA_UNG_VIEN.find((u) => !coSan.includes(u)) ?? uidGia;
    log(
      `thiet bi gia: the ${JSON.stringify(coSan)}, van tay ${JSON.stringify(tbg.thietBi?.may?.vanTay)}; uid thu ${uidGia}`,
    );
  } else {
    if (!coVelxio) return;
    await choTt(cua, (j) => !!j.nonce, 20000);
    if ((tt[cua]?.so_the ?? 0) > 0) {
      // chạy lại: thẻ DE:AD:BE:EF có thể đã có từ lần trước — xóa để HT01 là thẻ lạ thật
      await lenhChac(cua, "xoa_the", { uid: tb.uid });
    }
  }
  await veSach(tb);
  log(`trang thai dau: ${ttTom(tt[cua])}`);

  await ca(
    "HT01",
    cua,
    "Quet the khong co trong danh sach -> tu choi, cong sai",
    async () => {
      const saiTruoc = tt[cua]?.sai ?? 0;
      const p = choNk(cua, (j) => j.su_kien === "tu_choi" && j.cach === "the");
      if (cua === "cua-chinh") await tb.the();
      else await qt.tbg({ hanh_dong: "quet", uid: "la" });
      const sk = await p;
      const j = sk && tinMqtt(sk).json;
      return {
        dat:
          !!j &&
          j.sai === saiTruoc + 1 &&
          /khong co trong danh sach/i.test(j.lydo),
        thuc_te: nkTom(sk),
      };
    },
  );
  await nghi(tb.khe);

  await ca(
    "HT02",
    cua,
    "The master -> che do quan tri -> quet the moi -> them the",
    async () => {
      const soThe = tt[cua]?.so_the ?? 0;
      const pQt = choNk(cua, (j) => j.su_kien === "quan_tri");
      await tb.master();
      const qtr = await pQt;
      await nghi(tb.khe);
      const pThem = choNk(
        cua,
        (j) => j.su_kien === "them_the" && j.ma === tb.uid,
      );
      await tb.the();
      const them = await pThem;
      const t2 = await choTt(cua, (j) => j.so_the === soThe + 1, 8000);
      return {
        dat: !!qtr && !!them && !!t2,
        thuc_te: `${nkTom(qtr)} -> ${nkTom(them)}; so_the ${soThe} -> ${t2?.json.so_the ?? "?"}`,
      };
    },
  );
  await nghi(tb.khe + 600);

  await ca("HT03", cua, "Quet the dung -> mo 4 s roi tu khoa", async () => {
    const p = choNk(
      cua,
      (j) => j.su_kien === "mo" && j.cach === "the" && j.ma === tb.uid,
    );
    await tb.the();
    const sk = await p;
    if (!sk) return { dat: false, thuc_te: "khong mo" };
    const tMo = sk.luc;
    await choTt(cua, (j) => j.cua === "mo", 3000);
    const khoa = await sse.cho(
      laTin(cua, "trangthai", (j) => j?.cua === "khoa"),
      10000,
    );
    const giay = khoa ? (khoa.luc - tMo) / 1000 : null;
    return {
      dat: !!khoa && giay > 3 && giay < 6.5,
      thuc_te: `${nkTom(sk)}; trangthai cua=khoa sau ${giay?.toFixed(1)} s`,
    };
  });
  await nghi(tb.khe);

  await ca("HT04", cua, "Van tay dung (ID 1) -> mo", async () => {
    const p = choNk(cua, (j) => j.su_kien === "mo" && j.cach === "van_tay");
    await tb.ngonDung();
    const sk = await p;
    const j = sk && tinMqtt(sk).json;
    return { dat: !!j && j.ma === "1", thuc_te: nkTom(sk) };
  });
  await nghi(tb.khe);

  await ca("HT05", cua, "Van tay la -> tu choi, cong sai", async () => {
    const p = choNk(
      cua,
      (j) => j.su_kien === "tu_choi" && j.cach === "van_tay",
    );
    await tb.ngonLa();
    const sk = await p;
    const j = sk && tinMqtt(sk).json;
    return {
      dat: !!j && j.sai >= 1 && /khong co trong kho/i.test(j.lydo),
      thuc_te: nkTom(sk),
    };
  });
  await nghi(tb.khe);

  await ca("HT06", cua, "Nut Exit ben trong -> mo", async () => {
    const p = choNk(cua, (j) => j.su_kien === "mo" && j.cach === "nut");
    await tb.exit();
    const sk = await p;
    return { dat: !!sk, thuc_te: nkTom(sk) };
  });
  await nghi(tb.khe);
  await veSach(tb);

  // HT07 + HT08: sai 5 lần -> khóa 30 s; trong lúc khóa thẻ đúng bị từ chối, Exit vẫn mở; đo thời gian khóa
  let tc08 = null;
  await ca(
    "HT07",
    cua,
    "Sai 5 lan lien tiep -> khoa tam 30 s (muc 1) + canh bao; het 30 s tu mo khoa",
    async () => {
      const pKhoa = choNk(cua, (j) => j.su_kien === "khoa_tam", 30000);
      const pCb = choCb(cua, (j) => j.su_kien === "khoa_tam", 30000);
      for (let i = 0; i < 5; i++) {
        await tb.ngonLa();
        await nghi(tb.khe);
      }
      const [k, cb] = await Promise.all([pKhoa, pCb]);
      if (!k) return { dat: false, thuc_te: "khong vao khoa tam" };
      const t1 = await choTt(cua, (j) => j.che_do === "khoa_tam", 8000);
      // HT08 ngay trong lúc khóa
      tc08 = await kiemTrongKhoa(tb);
      const pHet = choNk(cua, (j) => j.su_kien === "het_khoa_tam", 45000);
      const het = await pHet;
      const giay = het ? (het.luc - k.luc) / 1000 : null;
      const j = tinMqtt(k).json;
      return {
        dat:
          /30 giay \(muc 1\)/.test(j.lydo) &&
          !!cb &&
          t1?.json.muc_khoa === 1 &&
          t1?.json.con_lai > 0 &&
          !!het &&
          giay > 27 &&
          giay < 34,
        thuc_te: `${nkTom(k)}; canhbao=${!!cb}; ${ttTom(t1?.json)}; het_khoa_tam sau ${giay?.toFixed(1)} s (${nkTom(het)})`,
      };
    },
  );
  if (tc08) {
    KQ.push({
      ...tc08,
      ma: "HT08",
      cua,
      ten: "Dang khoa tam: the dung bi tu choi, nut Exit van mo",
    });
    log(`${tc08.dat ? "DAT " : "HONG"} HT08 ${cua}: ${tc08.thuc_te}`);
  }
  await nghi(tb.khe);

  await ca(
    "HT09",
    cua,
    "Khong ai huy, sai 5 lan nua -> khoa 60 s (muc 2, tang dan)",
    async () => {
      const pKhoa = choNk(cua, (j) => j.su_kien === "khoa_tam", 30000);
      for (let i = 0; i < 5; i++) {
        await tb.ngonLa();
        await nghi(tb.khe);
      }
      const k = await pKhoa;
      const t1 = await choTt(
        cua,
        (j) => j.che_do === "khoa_tam" && j.muc_khoa === 2,
        8000,
      );
      const j = k && tinMqtt(k).json;
      return {
        dat: !!j && /60 giay \(muc 2\)/.test(j.lydo) && t1?.json.con_lai > 40,
        thuc_te: `${nkTom(k)}; ${ttTom(t1?.json)}`,
      };
    },
  );

  await ca(
    "HT10",
    cua,
    "Reset (khoi dong lai) trong luc khoa tam -> khoi dong xong VAN khoa",
    async () => {
      const bootTruoc = tt[cua]?.boot ?? 0;
      const p = choNk(
        cua,
        (j) => j.su_kien === "khoa_tam" && j.boot > bootTruoc,
        120000,
      );
      const dau = Date.now();
      await tb.reset();
      const sk = await p;
      const t1 = await choTt(
        cua,
        (j) => j.boot > bootTruoc && !!j.nonce,
        60000,
      );
      const j = sk && tinMqtt(sk).json;
      return {
        dat:
          !!j &&
          /Khoi dong lai luc khoa tam/.test(j.lydo) &&
          t1?.json.che_do === "khoa_tam",
        thuc_te: `boot ${bootTruoc} -> ${j?.boot}: ${nkTom(sk)}; noi lai sau ${((t1?.luc ?? NaN) - dau) / 1000} s; ${ttTom(t1?.json)}`,
      };
    },
  );

  await ca(
    "HT11",
    cua,
    "Huy khoa tam tu web (lenh ky) -> het khoa, bac khoa ve 0",
    async () => {
      const pHet = choNk(
        cua,
        (j) => j.su_kien === "het_khoa_tam" && j.cach === "tu_xa",
        15000,
      );
      const r = await lenhChac(cua, "huy_khoa_tam");
      const het = await pHet;
      const t1 = await choTt(
        cua,
        (j) => j.che_do === "thuong" && j.muc_khoa === 0,
        8000,
      );
      return {
        dat:
          r.kq?.trangThai === "xong" &&
          r.kq?.lydo === "da_huy_khoa_tam" &&
          !!het &&
          !!t1,
        thuc_te: `${r.tom}; ${nkTom(het)}; ${ttTom(t1?.json)}`,
      };
    },
  );
  await nghi(tb.khe);

  await ca(
    "HT12",
    cua,
    "Che do 2 lop: the + van tay trong 10 s -> mo; chi the -> qua 10 s tu choi; van tay khong the -> tu choi",
    async () => {
      const rBat = await lenhChac(cua, "che_do_2_lop", { bat: true });
      const tBat = await choTt(cua, (j) => j.hai_lop === true, 8000);
      // a) thẻ rồi vân tay
      const pMo = choNk(cua, (j) => j.su_kien === "mo", 15000);
      const pSomQua = choNk(cua, (j) => j.su_kien === "mo", 2000);
      await tb.the();
      const somQua = await pSomQua; // thẻ một mình KHÔNG được mở
      await nghi(cua === "cua-chinh" ? 600 : 300);
      await tb.ngonDung();
      const mo = await pMo;
      await choTt(cua, (j) => j.cua === "khoa", 8000);
      await nghi(tb.khe);
      // b) chỉ thẻ, chờ quá 10 s
      const pTc = choNk(
        cua,
        (j) => j.su_kien === "tu_choi" && j.cach === "the",
        18000,
      );
      const dau = Date.now();
      await tb.the();
      const tc = await pTc;
      const giay = tc ? (tc.luc - dau) / 1000 : null;
      await nghi(tb.khe);
      // c) vân tay đúng nhưng chưa quẹt thẻ
      const pVt = choNk(
        cua,
        (j) => j.su_kien === "tu_choi" && j.cach === "van_tay",
        8000,
      );
      await tb.ngonDung();
      const vt = await pVt;
      await nghi(tb.khe);
      const rTat = await lenhChac(cua, "che_do_2_lop", { bat: false });
      const tTat = await choTt(cua, (j) => j.hai_lop === false, 8000);
      const jm = mo && tinMqtt(mo).json;
      const jt = tc && tinMqtt(tc).json;
      const jv = vt && tinMqtt(vt).json;
      return {
        dat:
          rBat.kq?.lydo === "da_doi_che_do" &&
          !!tBat &&
          !somQua &&
          jm?.cach === "van_tay" &&
          /Hai lop/.test(jm?.lydo) &&
          /qua 10 s/.test(jt?.lydo) &&
          giay > 9 &&
          giay < 14 &&
          /Hai lop/.test(jv?.lydo) &&
          rTat.kq?.lydo === "da_doi_che_do" &&
          !!tTat,
        thuc_te: `bat: ${rBat.kq?.lydo}; the mot minh mo=${!!somQua}; the+van tay: ${nkTom(mo)}; chi the: ${nkTom(tc)} sau ${giay?.toFixed(1)} s; van tay khong the: ${nkTom(vt)}; tat: ${rTat.kq?.lydo} hai_lop=${tTat?.json.hai_lop}`,
      };
    },
  );
  await nghi(tb.khe);
  await veSach(tb);

  await ca(
    "HT13",
    cua,
    "Mo tu web (lenh mo ky HMAC) -> cua mo, phanhoi da_mo ky dung",
    async () => {
      const pNk = choNk(
        cua,
        (j) => j.su_kien === "mo" && j.cach === "tu_xa",
        10000,
      );
      const r = await lenhChac(cua, "mo");
      const nk = await pNk;
      await nghi(300);
      const ph = (await qt.get("/api/phan-hoi?gioi_han=20")).json.phanHoi.find(
        (x) => x.cua === cua && x.id_lenh === r.kq?.id,
      );
      return {
        dat:
          r.kq?.trangThai === "xong" &&
          r.kq?.lydo === "da_mo" &&
          !!nk &&
          ph?.kiem === "hop_le",
        thuc_te: `${r.tom}; ${nkTom(nk)}; phanhoi id=${r.kq?.id} kiem=${ph?.kiem} ok=${ph?.ok}`,
      };
    },
  );
  await choTt(cua, (j) => j.cua === "khoa", 8000);
  await nghi(tb.khe);

  await ca(
    "HT14",
    cua,
    "Xoa the tu xa -> the bi tu choi; them lai tu xa -> the mo duoc",
    async () => {
      const soThe = tt[cua]?.so_the ?? 0;
      const rXoa = await lenhChac(cua, "xoa_the", { uid: tb.uid });
      const tXoa = await choTt(cua, (j) => j.so_the === soThe - 1, 8000);
      await nghi(500);
      const pTc = choNk(
        cua,
        (j) => j.su_kien === "tu_choi" && j.cach === "the" && j.ma === tb.uid,
      );
      await tb.the();
      const tc = await pTc;
      await nghi(tb.khe);
      const rThem = await lenhChac(cua, "them_the", { uid: tb.uid });
      const tThem = await choTt(cua, (j) => j.so_the === soThe, 8000);
      await nghi(500);
      const pMo = choNk(
        cua,
        (j) => j.su_kien === "mo" && j.cach === "the" && j.ma === tb.uid,
      );
      await tb.the();
      const mo = await pMo;
      return {
        dat:
          rXoa.kq?.lydo === "da_xoa_the" &&
          !!tXoa &&
          !!tc &&
          rThem.kq?.lydo === "da_them_the" &&
          !!tThem &&
          !!mo,
        thuc_te: `xoa: ${rXoa.kq?.lydo} so_the ${soThe}->${tXoa?.json.so_the}; quet: ${nkTom(tc)}; them: ${rThem.kq?.lydo} so_the->${tThem?.json.so_the}; quet: ${nkTom(mo)}`,
      };
    },
  );
  await choTt(cua, (j) => j.cua === "khoa", 8000);
  await veSach(tb);
}

async function kiemTrongKhoa(tb) {
  const c = tb.cua;
  const p1 = choNk(c, (j) => j.su_kien === "tu_choi" && j.cach === "the", 8000);
  await tb.the();
  const r1 = await p1;
  await nghi(tb.khe);
  const p2 = choNk(c, (j) => j.su_kien === "mo" && j.cach === "nut", 8000);
  await tb.exit();
  const r2 = await p2;
  const j1 = r1 && tinMqtt(r1).json;
  const conKhoa = tt[c]?.che_do === "khoa_tam";
  return {
    dat: !!j1 && /Dang khoa tam/.test(j1.lydo) && !!r2 && conKhoa,
    thuc_te: `the dung: ${nkTom(r1)}; Exit: ${nkTom(r2)}; van khoa_tam=${conKhoa}`,
    luc: new Date().toISOString(),
    giay: 0,
    bang_chung: null,
  };
}

// ------------------------------------------------------------------ NHÓM nhip: HT15 heartbeat 60 s
async function nhomNhip() {
  const cacCua = DS_CUA.filter((c) => c !== "cua-chinh" || coVelxio);
  if (cacCua.includes("cua-gia")) await batThietBiGia();
  const doMot = (cua) =>
    ca(
      "HT15",
      cua,
      "Nhip (heartbeat) 60 s: trangthai moi mang nonce moi, khong can lenh",
      async () => {
        const n0 = tt[cua]?.nonce;
        const a = await sse.cho(
          laTin(cua, "trangthai", (j) => j?.nonce && j.nonce !== n0),
          80000,
        );
        if (!a)
          return {
            dat: false,
            thuc_te: "khong thay trangthai doi nonce trong 80 s",
          };
        const na = tinMqtt(a).json.nonce;
        const b = await sse.cho(
          laTin(cua, "trangthai", (j) => j?.nonce && j.nonce !== na),
          80000,
        );
        if (!b) return { dat: false, thuc_te: "khong thay nhip thu hai" };
        const giay = (b.luc - a.luc) / 1000;
        return {
          dat: giay > 55 && giay < 66,
          thuc_te: `hai trangthai lien tiep doi nonce cach ${giay.toFixed(1)} s (${na} -> ${tinMqtt(b).json.nonce}), uptime ${tinMqtt(a).json.uptime} -> ${tinMqtt(b).json.uptime}`,
        };
      },
    );
  await Promise.all(cacCua.map(doMot));
}

// ------------------------------------------------------------------ NHÓM lwt: HT16
async function nhomLwt() {
  await batThietBiGia();
  await ca(
    "HT16",
    "cua-gia",
    "Tat thiet bi gia dot ngot (kill, khong DISCONNECT) -> broker phat di chuc offline",
    async () => {
      const pOff = choKetNoi("cua-gia", "offline", 60000);
      const dau = Date.now();
      await qt.tbg({ hanh_dong: "tat" });
      const off = await pOff;
      const giay = off ? (off.luc - dau) / 1000 : null;
      await nghi(500);
      const ht = (await qt.get("/api/he-thong")).json;
      const kn = ht.lenh.cua["cua-gia"]?.ketNoi;
      // bật lại cho các ca sau
      const pOn = choKetNoi("cua-gia", "online", 40000);
      const dauBat = Date.now();
      await qt.tbg({ hanh_dong: "bat" });
      const on = await pOn;
      return {
        dat: !!off && kn === "offline" && !!on,
        thuc_te: `ketnoi=offline (di chuc) toi web sau ${giay?.toFixed(2)} s; /api/he-thong ketNoi=${kn}; bat lai -> online sau ${on ? ((on.luc - dauBat) / 1000).toFixed(1) : "?"} s`,
      };
    },
  );
}

// ------------------------------------------------------------------ kiểm stt liền mạch
async function kiemStt(cua, boot, tuLuc) {
  const tin = (await qt.get("/api/lich-su?gioi_han=5000")).json.tin;
  const stt = tin
    .filter(
      (x) => x.topic === `khoacua/${NHA}/${cua}/nhatky` && x.nhanLuc >= tuLuc,
    )
    .map((x) => JSON.parse(x.noiDung))
    .filter((j) => j.boot === boot)
    .map((j) => j.stt)
    .sort((a, b) => a - b);
  const thieu = [];
  for (let i = 1; i < stt.length; i++)
    for (let s = stt[i - 1] + 1; s < stt[i]; s++) thieu.push(s);
  const trung = stt.filter((s, i) => i > 0 && s === stt[i - 1]);
  return {
    soTin: stt.length,
    dau: stt[0],
    cuoi: stt[stt.length - 1],
    thieu,
    trung,
  };
}

// ------------------------------------------------------------------ NHÓM mang-gia: HT17
async function nhomMangGia() {
  await batThietBiGia();
  const tb = thietBi("cua-gia");
  await veSach(tb);
  await ca(
    "HT17",
    "cua-gia",
    "Mat mang 60 s -> offline; thao tac tai cho van chay; co mang -> online, gui bu dung gio goc, khong mat tin",
    async () => {
      const tuLuc = Date.now() - 1;
      const boot = tt["cua-gia"].boot;
      const pOff = choKetNoi("cua-gia", "offline", 30000);
      const dau = Date.now();
      await qt.tbg({ hanh_dong: "mat_mang", giay: 60 });
      const off = await pOff;
      const giayOff = off ? (off.luc - dau) / 1000 : null;
      await nghi(2000);
      // 3 thao tác trong lúc mất mạng: thẻ đúng, Exit, vân tay lạ
      const lucThaoTac = Date.now();
      const pDen = [
        choNk("cua-gia", (j) => j.su_kien === "mo" && j.cach === "the", 120000),
        choNk("cua-gia", (j) => j.su_kien === "mo" && j.cach === "nut", 120000),
        choNk(
          "cua-gia",
          (j) => j.su_kien === "tu_choi" && j.cach === "van_tay",
          120000,
        ),
      ];
      await tb.the();
      await nghi(600);
      await tb.exit();
      await nghi(600);
      await tb.ngonLa();
      await nghi(1500);
      const tbg = (await qt.get("/api/thiet-bi-gia")).json;
      const hang = tbg.thietBi?.hangCho;
      const dangNoi = tbg.thietBi?.dangNoi;
      const pOn = choKetNoi("cua-gia", "online", 90000);
      const on = await pOn;
      const giayOn = on ? (on.luc - dau) / 1000 : null;
      const den = await Promise.all(pDen);
      const dungGio = den.every((sk) => {
        if (!sk) return false;
        const j = tinMqtt(sk).json;
        return (
          j.t * 1000 < on.luc - 5000 &&
          j.t * 1000 >= lucThaoTac - 2000 &&
          sk.luc >= on.luc - 50
        );
      });
      await nghi(1500);
      const s = await kiemStt("cua-gia", boot, tuLuc);
      return {
        dat:
          !!off &&
          dangNoi === false &&
          hang >= 3 &&
          !!on &&
          dungGio &&
          s.thieu.length === 0 &&
          s.trung.length === 0,
        thuc_te: `offline toi web sau ${giayOff?.toFixed(2)} s; trong luc mat mang: dangNoi=${dangNoi}, hang cho ${hang} tin; online lai sau ${giayOn?.toFixed(1)} s; 3 su kien den sau khi online, t goc trong luc mat mang=${dungGio} (${den.map((sk) => (sk ? `stt ${tinMqtt(sk).json.stt} t=${new Date(tinMqtt(sk).json.t * 1000).toLocaleTimeString("vi-VN")}` : "thieu")).join(", ")}, online luc ${gio(on?.luc)}); stt boot ${boot} tu lan chay nay: ${s.soTin} tin ${s.dau}..${s.cuoi}, thieu [${s.thieu}], trung [${s.trung}]`,
      };
    },
  );
}

// ------------------------------------------------------------------ NHÓM mang-velxio: HT18
function docker(lenhDocker) {
  const r = spawnSync(
    "wsl",
    [
      "-d",
      "Ubuntu",
      "--",
      "bash",
      "-c",
      `export PATH=/usr/sbin:/usr/bin:/sbin:/bin; ${lenhDocker}`,
    ],
    { encoding: "utf8", timeout: 90000 },
  );
  return { ma: r.status, ra: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}
// HT18 (sửa ở nop-2.3): mất mạng NGẮN, bấm ngay sau khi ngắt (trong khoảng mù trước khi firmware biết) -> firmware
// gửi lại các tin của khoảng mù sau khi nối lại, server bỏ bản trùng. Lặp LAP_HT18 lần (mặc định 3, --lap N).
// HT28: tràn vòng đệm gửi lại (> 16 tin trong khoảng mù) -> mất thật đúng các tin cũ nhất, server lộ chỗ thiếu stt.
const LAP_HT18 = Number(lay("--lap", "3"));
const SO_O_GUI_LAI = 16; // khớp SO_O_GUI_LAI trong firmware-ban-nop/sketch.ino

/**
 * Các dòng nhatky của cửa trong một boot, server cất từ lúc `tuLuc` (ms). PHẢI lọc theo giờ nhận: Velxio xóa flash
 * mỗi lần Run nên các lần chạy trước trong ngày cũng có boot 1 với cùng stt (bẫy 27).
 */
async function nhatKyDaGhi(cua, boot, tuLuc) {
  const tin = (await qt.get("/api/lich-su?gioi_han=5000")).json.tin;
  return tin
    .filter((x) => x.topic.endsWith(`/${cua}/nhatky`) && x.nhanLuc >= tuLuc)
    .map((x) => JSON.parse(x.noiDung))
    .filter((j) => j.boot === boot);
}
const locSerialMang = (chu) =>
  chu
    .split(/\r?\n/)
    .filter(
      (d) =>
        /\[MQTT\]|\[GUI WEB\]|\[WIFI\]|Nut Exit|Van tay hop le/i.test(d) &&
        !/\[GUI WEB\] (Trang thai|Canh bao)/.test(d),
    );

async function motLanMatMangNgan(tb, cua, lan) {
  const boot = tt[cua].boot;
  const lucDau = Date.now() - 1000;
  const { sttTruoc, tTruoc } = await mocTruocMatMang(tb, boot);
  const viTri = (await vx.trangThai()).den;
  // đếm MỌI bản tới server của các tin trong lần thử (bản gửi lại trùng phải bị server bỏ, không tới SSE)
  const toiSse = [];
  const boDem = sse.nghe((sk) => {
    const t = tinMqtt(sk);
    if (
      t?.cua === cua &&
      t.kenh === "nhatky" &&
      t.json?.boot === boot &&
      t.json.stt >= sttTruoc
    )
      toiSse.push(t.json);
    return false;
  });
  const pOff = choKetNoi(cua, "offline", 150000);
  const dau = Date.now();
  const ngat = docker("docker network disconnect khoacua velxio");
  log(`  [lan ${lan}] ngat mang: ma ${ngat.ma} ${ngat.ra}`);
  await nghi(3000);
  const pDen = [
    choNk(
      cua,
      (j) =>
        j.su_kien === "mo" &&
        j.cach === "nut" &&
        j.boot === boot &&
        j.stt > sttTruoc,
      400000,
    ),
    choNk(
      cua,
      (j) =>
        j.su_kien === "mo" &&
        j.cach === "van_tay" &&
        j.boot === boot &&
        j.stt > sttTruoc,
      400000,
    ),
  ];
  await tb.exit();
  const coMo1 = await vx.choSerial("Nut Exit", viTri, 8);
  await nghi(tb.khe + 2500);
  await tb.ngonDung();
  const coMo2 = await vx.choSerial("Van tay hop le", coMo1?.vi_tri ?? viTri, 8);
  const off = await pOff;
  const giayOff = off ? (off.luc - dau) / 1000 : null;
  await nghi(5000);
  const pOn = choKetNoi(cua, "online", 300000);
  const dauNoi = Date.now();
  const noi = docker("docker network connect --ip 10.89.0.20 khoacua velxio");
  log(`  [lan ${lan}] noi mang lai: ma ${noi.ma} ${noi.ra}`);
  const pTtNoi = sse.cho(
    laTin(cua, "trangthai", (j) => !!j?.nonce),
    300000,
  );
  const on = await pOn;
  const giayOn = on ? (on.luc - dauNoi) / 1000 : null;
  const ttNoi = await Promise.race([pTtNoi, nghi(20000).then(() => null)]);
  const tNoi = ttNoi ? tinMqtt(ttNoi).json.t : null;
  const den = await Promise.all(
    pDen.map((p) => Promise.race([p, nghi(15000).then(() => null)])),
  );
  const dungGio = den.every(
    (sk) =>
      sk && tNoi && tinMqtt(sk).json.t > tTruoc && tinMqtt(sk).json.t < tNoi,
  );
  const guiLaiCo = den.map((sk) =>
    sk ? tinMqtt(sk).json.gui_lai === true : null,
  );
  // một sự kiện sau khi có mạng: stt của nó lộ ra số tin đã mất (nếu có)
  await nghi(2000);
  const pSau = choNk(
    cua,
    (j) =>
      j.su_kien === "mo" &&
      j.cach === "nut" &&
      j.boot === boot &&
      j.stt > sttTruoc &&
      !j.gui_lai,
    15000,
  );
  await tb.exit();
  const sau = await pSau;
  const sttSau = sau ? tinMqtt(sau).json.stt : NaN;
  await nghi(1500);
  boDem();
  const daNhan = den.filter(Boolean).length;
  const mat = sttSau - sttTruoc - 1 - daNhan;
  const serialDu = locSerialMang((await vx.docSerial(viTri)).chu);
  const iMat = serialDu.findIndex((x) => /Mat ket noi MQTT/.test(x));
  const iNoi = serialDu.findIndex((x) => /Dang noi TLS/.test(x));
  const guiVaoChet = serialDu.filter(
    (d, i) => /\[GUI WEB\] Nhat ky so/.test(d) && i < (iNoi < 0 ? Infinity : iNoi),
  ).length;
  const dongGuiLai = serialDu.filter((d) => /\(gui lai\)/.test(d));
  // không trùng: mỗi stt từ mốc tới sau-khi-có-mạng tới SSE đúng 1 lần và nằm trong SQLite đúng 1 dòng
  const demSse = new Map();
  for (const j of toiSse) demSse.set(j.stt, (demSse.get(j.stt) ?? 0) + 1);
  const ghi = await nhatKyDaGhi(cua, boot, lucDau);
  const demGhi = new Map();
  for (const j of ghi)
    if (j.stt >= sttTruoc && j.stt <= sttSau)
      demGhi.set(j.stt, (demGhi.get(j.stt) ?? 0) + 1);
  const khoang = [];
  for (let k = sttTruoc; k <= sttSau; k++) khoang.push(k);
  // mốc (sttTruoc) đã tới TRƯỚC khi bộ đếm bật: bản gửi lại của nó (nếu có) phải bị bỏ -> 0 lần ở SSE
  const sseMotLan =
    khoang.slice(1).every((k) => demSse.get(k) === 1) &&
    (demSse.get(sttTruoc) ?? 0) === 0;
  const ghiMotLan = khoang.every((k) => demGhi.get(k) === 1);
  const dat =
    ngat.ma === 0 &&
    noi.ma === 0 &&
    !!off &&
    !!coMo1 &&
    !!on &&
    daNhan === 2 &&
    dungGio &&
    mat === 0 &&
    iMat >= 0 &&
    dongGuiLai.length >= 2 &&
    sseMotLan &&
    ghiMotLan;
  const tom = `lan ${lan}: ngat ${gio(dau)}, Exit + van tay 3-8 s sau (mo tai cho ${!!coMo1}/${!!coMo2}); firmware in "[GUI WEB] Nhat ky" cho ${guiVaoChet} tin truoc khi tu biet mat ket noi; web offline sau ${giayOff?.toFixed(1)} s; noi lai ${gio(dauNoi)} -> online sau ${giayOn?.toFixed(1)} s; firmware gui lai ${dongGuiLai.length} tin (${serialDu[iMat]?.replace(/^.*\[MQTT\] /, "") ?? "KHONG thay dong 'Mat ket noi MQTT'"}); nhan ${daNhan}/2 su kien luc mat mang (gui_lai ${guiLaiCo.join("/")}), dung gio goc ${dungGio}; Exit sau khi co mang stt ${sttSau}, moc truoc mat mang stt ${sttTruoc} -> MAT ${mat} tin; moi stt ${sttTruoc + 1}..${sttSau} toi SSE dung 1 lan va ban gui lai cua moc bi bo: ${sseMotLan}; SQLite moi stt ${sttTruoc}..${sttSau} dung 1 dong: ${ghiMotLan}`;
  log(`  ${tom}`);
  return { dat, tom, serial: serialDu.slice(0, 50), mat };
}

async function nhomMangVelxio() {
  if (!coVelxio) return;
  const cua = "cua-chinh";
  const tb = thietBi(cua);
  await choTt(cua, (j) => !!j.nonce, 20000);
  await veSach(tb);
  await ca(
    "HT18",
    cua,
    `Velxio mat mang NGAN (ngat mang docker), bam ngay sau khi ngat -> offline; noi lai -> online, firmware gui lai tin cua khoang mu, khong mat, khong trung (${LAP_HT18} lan)`,
    async () => {
      const kq = [];
      for (let lan = 1; lan <= LAP_HT18; lan++) {
        kq.push(await motLanMatMangNgan(tb, cua, lan));
        await nghi(5000);
      }
      const soDat = kq.filter((k) => k.dat).length;
      const tongMat = kq.reduce(
        (s, k) => s + (Number.isNaN(k.mat) ? 99 : k.mat),
        0,
      );
      return {
        dat: soDat === kq.length,
        thuc_te:
          `${soDat}/${kq.length} lan dat, tong mat ${tongMat} tin. ` +
          kq.map((k) => k.tom).join(" || "),
        bang_chung: kq.map((k) => k.serial),
      };
    },
  );
  await nghi(5000);
  await ca(
    "HT28",
    cua,
    `Phat hien mat tin: trong khoang mu bam Exit ${SO_O_GUI_LAI + 4} lan (> ${SO_O_GUI_LAI} o vong dem gui lai) -> cac tin cu nhat mat that; server thay stt nhay coc, cac tin con lai toi bang ban gui lai`,
    async () => {
      const boot = tt[cua].boot;
      const lucDau = Date.now() - 1000;
      const { sttTruoc } = await mocTruocMatMang(tb, boot);
      const viTri = (await vx.trangThai()).den;
      const N = SO_O_GUI_LAI + 4;
      const pOff = choKetNoi(cua, "offline", 150000);
      const dau = Date.now();
      const ngat = docker("docker network disconnect khoacua velxio");
      log(`  ngat mang: ma ${ngat.ma} ${ngat.ra}`);
      await nghi(2000);
      for (let i = 0; i < N; i++) {
        await tb.exit();
        await nghi(900);
      }
      const giayBam = (Date.now() - dau) / 1000;
      const off = await pOff;
      // chờ firmware tự biết, để mọi lần bấm chắc chắn đã "gửi" vào kết nối chết hoặc xếp hàng
      await vx.choSerial("Mat ket noi MQTT", viTri, 120);
      await nghi(3000);
      const pOn = choKetNoi(cua, "online", 300000);
      const dauNoi = Date.now();
      const noi = docker(
        "docker network connect --ip 10.89.0.20 khoacua velxio",
      );
      log(`  noi mang lai: ma ${noi.ma} ${noi.ra}`);
      const on = await pOn;
      await nghi(8000);
      const pSau = choNk(
        cua,
        (j) =>
          j.su_kien === "mo" &&
          j.cach === "nut" &&
          j.boot === boot &&
          j.stt > sttTruoc + N &&
          !j.gui_lai,
        15000,
      );
      await tb.exit();
      const sau = await pSau;
      const sttSau = sau ? tinMqtt(sau).json.stt : NaN;
      await nghi(1500);
      const serialDu = locSerialMang((await vx.docSerial(viTri)).chu);
      const iMat = serialDu.findIndex((x) => /Mat ket noi MQTT/.test(x));
      // Log Velxio đôi khi chen chữ nhiễu vào giữa dòng JSON (bẫy 10) -> không đếm theo Serial. Lấy theo server:
      // tin của khoảng mù = từ mốc+1 tới stt gửi lại lớn nhất; firmware giữ 16 ô -> mất đúng (W - 16) tin CŨ NHẤT.
      const oVongDem = Number(
        /Mat ket noi MQTT: (\d+) tin/.exec(serialDu[iMat] ?? "")?.[1] ?? NaN,
      );
      const ghi = await nhatKyDaGhi(cua, boot, lucDau);
      const coStt = new Set(ghi.map((j) => j.stt));
      const guiLai = ghi
        .filter((j) => j.gui_lai === true && j.stt > sttTruoc)
        .map((j) => j.stt);
      const sttMuNhat = guiLai.length ? Math.max(...guiLai) : NaN;
      const W = sttMuNhat - sttTruoc; // số sự kiện trong khoảng mù
      const thieu = [];
      for (let k = sttTruoc + 1; k < sttSau; k++)
        if (!coStt.has(k)) thieu.push(k);
      const kyVong = [];
      for (let k = 1; k <= Math.max(0, W - SO_O_GUI_LAI); k++)
        kyVong.push(sttTruoc + k);
      const dungCho =
        thieu.length === kyVong.length &&
        thieu.every((k, i) => k === kyVong[i]);
      return {
        dat:
          ngat.ma === 0 &&
          noi.ma === 0 &&
          !!off &&
          !!on &&
          iMat >= 0 &&
          oVongDem === SO_O_GUI_LAI &&
          guiLai.length === SO_O_GUI_LAI &&
          thieu.length > 0 &&
          dungCho,
        thuc_te: `ngat ${gio(dau)}; bam Exit ${N} lan trong ${giayBam.toFixed(1)} s (moc truoc mat mang stt ${sttTruoc}); firmware tu biet mat ket noi: "${serialDu[iMat]?.replace(/^.*\[MQTT\] /, "")}"; noi lai -> online sau ${on ? ((on.luc - dauNoi) / 1000).toFixed(1) : "?"} s; ${W} su kien trong khoang mu (stt ${sttTruoc + 1}..${sttMuNhat}), server nhan ${guiLai.length} ban gui lai (stt ${guiLai[0]}..${guiLai[guiLai.length - 1]}); server thieu stt [${thieu.join(",")}] = ${kyVong.length} tin cu nhat [${kyVong.join(",")}]: ${dungCho}; Exit sau khi co mang stt ${sttSau}. Giao dien: "Thieu tin nhat ky stt ${thieu[0]}–${thieu[thieu.length - 1]}"`,
        bang_chung: {
          thieu,
          gui_lai: guiLai,
          serial: serialDu.slice(0, 80),
        },
      };
    },
  );
}
/** Bấm Exit trước khi mất mạng: mốc stt + độ lệch đồng hồ firmware (NTP trong QEMU) so với máy này. */
async function mocTruocMatMang(tb, boot) {
  const p = choNk(
    tb.cua,
    (j) => j.su_kien === "mo" && j.cach === "nut" && j.boot === boot,
    10000,
  );
  await tb.exit();
  const sk = await p;
  if (!sk) throw new Error("khong nhan duoc su kien moc truoc khi mat mang");
  const j = tinMqtt(sk).json;
  await choTt(tb.cua, (x) => x.cua === "khoa", 8000);
  await nghi(2000);
  const lech = j.t ? sk.du.nhanLuc - j.t * 1000 : 0; // ms: giờ máy này - giờ firmware (+ trễ gửi)
  log(
    `  moc truoc mat mang: stt ${j.stt}; dong ho firmware lech ${(lech / 1000).toFixed(1)} s so voi may nay`,
  );
  return { sttTruoc: j.stt, lech, tTruoc: j.t };
}
/** t (giây, đồng hồ firmware) quy về giờ máy này có nằm trong [tu, den] (ms) không (dư 2 s cho làm tròn). */
const trongKhoang = (t, lech, tu, den) =>
  typeof t === "number" &&
  t * 1000 + lech >= tu - 2000 &&
  t * 1000 + lech <= den + 2000;

// HT18b: mất mạng DÀI — chỉ bấm sau khi chính firmware đã biết mất kết nối (Serial có lần nối lại hỏng),
// để kiểm phần "xếp hàng rồi gửi bù" tách khỏi cửa sổ mù (HT18). Cũng là cách bấm giờ cảnh 5 của kịch bản demo.
async function nhomMangVelxioDai() {
  if (!coVelxio) return;
  const cua = "cua-chinh";
  const tb = thietBi(cua);
  await choTt(cua, (j) => !!j.nonce, 20000);
  await veSach(tb);
  await ca(
    "HT18b",
    cua,
    "Velxio mat mang dai: cho firmware tu phat hien mat ket noi roi moi bam -> xep hang -> noi lai gui bu, khong mat tin",
    async () => {
      const boot = tt[cua].boot;
      const { sttTruoc, lech, tTruoc } = await mocTruocMatMang(tb, boot);
      const viTri = (await vx.trangThai()).den;
      const pOff = choKetNoi(cua, "offline", 150000);
      const dau = Date.now();
      const ngat = docker("docker network disconnect khoacua velxio");
      log(`  ngat mang: ma ${ngat.ma} ${ngat.ra}`);
      // firmware TỰ biết mất kết nối = lúc nó bắt đầu nối lại (Serial "Dang noi TLS"; màn TFT đổi MQTT -> WIFI).
      // Chờ song song với di chúc phía broker để biết bên nào trước.
      const pBiet = vx
        .choSerial("Dang noi TLS", viTri, 150)
        .then((k) => ({ k, luc: Date.now() }));
      const [off, biet] = await Promise.all([pOff, pBiet]);
      const giayOff = off ? (off.luc - dau) / 1000 : null;
      const giayBiet = biet.k ? (biet.luc - dau) / 1000 : null;
      log(
        `  web bao offline sau ${giayOff?.toFixed(1)} s; firmware tu biet mat ket noi sau ${giayBiet?.toFixed(1)} s`,
      );
      await nghi(1000);
      const lucThaoTac = Date.now();
      const pDen = [
        choNk(
          cua,
          (j) =>
            j.su_kien === "mo" &&
            j.cach === "nut" &&
            j.boot === boot &&
            j.stt > sttTruoc,
          400000,
        ),
        choNk(
          cua,
          (j) =>
            j.su_kien === "mo" &&
            j.cach === "van_tay" &&
            j.boot === boot &&
            j.stt > sttTruoc,
          400000,
        ),
      ];
      const vt0 = (await vx.trangThai()).den;
      await tb.exit();
      const coMo1 = await vx.choSerial("Nut Exit", vt0, 8);
      await nghi(tb.khe + 2500);
      await tb.ngonDung();
      const coMo2 = await vx.choSerial(
        "Van tay hop le",
        coMo1?.vi_tri ?? vt0,
        8,
      );
      await nghi(15000);
      const pOn = choKetNoi(cua, "online", 300000);
      const dauNoi = Date.now();
      const noi = docker(
        "docker network connect --ip 10.89.0.20 khoacua velxio",
      );
      log(`  noi mang lai: ma ${noi.ma} ${noi.ra}`);
      const pTtNoi = sse.cho(
        laTin(cua, "trangthai", (j) => !!j?.nonce),
        300000,
      );
      const on = await pOn;
      const giayOn = on ? (on.luc - dauNoi) / 1000 : null;
      const ttNoi = await Promise.race([pTtNoi, nghi(20000).then(() => null)]);
      const tNoi = ttNoi ? tinMqtt(ttNoi).json.t : null;
      const den = await Promise.all(
        pDen.map((p) => Promise.race([p, nghi(20000).then(() => null)])),
      );
      // "đúng giờ gốc" theo đồng hồ của CHÍNH thiết bị (đồng hồ khách QEMU chạy chậm ~5 % nên lệch với máy này
      // tăng dần): sau sự kiện mốc trước khi mất mạng, trước trangthai lúc nối lại; và tới server sau lúc online
      const dungGio = den.every((sk) => {
        if (!sk || !tNoi) return false;
        const t = tinMqtt(sk).json.t;
        return (
          t > tTruoc &&
          t < tNoi &&
          tNoi - t >= 10 &&
          sk.luc >= (on?.luc ?? 0) - 50
        );
      });
      const sttDen = den.filter(Boolean).map((sk) => tinMqtt(sk).json.stt);
      const lienMach =
        sttDen.length === 2 &&
        sttDen[0] === sttTruoc + 1 &&
        sttDen[1] === sttTruoc + 2;
      const serial = (await vx.docSerial(viTri)).chu
        .split(/\r?\n/)
        .filter(
          (d) =>
            /\[MQTT\]|\[WIFI\]|Nut Exit|Van tay hop le/i.test(d) &&
            !/-> (trangthai|canhbao)/.test(d),
        )
        .slice(0, 40);
      return {
        dat:
          ngat.ma === 0 &&
          noi.ma === 0 &&
          !!off &&
          !!biet.k &&
          !!coMo1 &&
          !!coMo2 &&
          !!on &&
          dungGio &&
          lienMach,
        thuc_te: `ngat mang luc ${gio(dau)}; web bao offline sau ${giayOff?.toFixed(1)} s; firmware tu biet mat ket noi (bat dau noi lai) sau ${giayBiet?.toFixed(1)} s; bam Exit + van tay sau ca hai (mo tai cho: ${!!coMo1}/${!!coMo2}); noi mang lai luc ${gio(dauNoi)} (mat mang tong ${((dauNoi - dau) / 1000).toFixed(0)} s) -> online sau ${giayOn?.toFixed(1)} s; 2 su kien gui bu sau khi online, t goc (dong ho thiet bi) ${den.map((sk) => (sk ? new Date(tinMqtt(sk).json.t * 1000).toLocaleTimeString("vi-VN") : "-")).join(", ")} nam giua moc ${new Date(tTruoc * 1000).toLocaleTimeString("vi-VN")} va luc noi lai ${tNoi ? new Date(tNoi * 1000).toLocaleTimeString("vi-VN") : "?"}: ${dungGio}; stt ${sttDen.join(",")} noi tiep stt ${sttTruoc} truoc mat mang: ${lienMach}`,
        bang_chung: serial,
      };
    },
  );
}

// ------------------------------------------------------------------ NHÓM web
async function nhomWeb() {
  await ca(
    "HT19",
    null,
    "Thong ke + nhan xet phan tich (SQL that tren SQLite)",
    async () => {
      const homNay = new Date(Date.now() + 7 * 3600_000)
        .toISOString()
        .slice(0, 10);
      const r = await qt.get(`/api/thong-ke?tu=${homNay}&den=${homNay}`);
      const d = r.json;
      const rc = await qt.get(
        `/api/thong-ke?cua=cua-chinh&tu=${homNay}&den=${homNay}`,
      );
      const c = rc.json;
      return {
        dat:
          r.ma === 200 &&
          d.tong.suKien > 0 &&
          d.tong.mo > 0 &&
          d.nhanXet.length > 0 &&
          !!d.sql &&
          rc.ma === 200,
        thuc_te: `hom nay (${homNay}) ca nha: ${d.tong.suKien} su kien, ${d.tong.mo} lan mo (the/van tay ${d.tong.moBangTheVanTay}), ${d.tong.tuChoi} tu choi, ${d.tong.khoaTam} khoa tam, ty le tu choi ${d.tong.tyLeTuChoi}; theo cach ${JSON.stringify(d.theoCach)}; cua-chinh: ${c.tong.mo} mo / ${c.tong.tuChoi} tu choi; nhan xet: ${d.nhanXet.map((n) => `[${n.muc}] ${n.tieuDe}`).join(" | ")}`,
        bang_chung: { sql: d.sql, nhanXet: d.nhanXet, online: d.online },
      };
    },
  );

  await ca("HT20", null, "Xuat CSV nhat ky (/api/lich-su.csv)", async () => {
    const r = await qt.get("/api/lich-su.csv");
    const dong = r.chu.split("\r\n").filter(Boolean);
    // fetch().text() bỏ BOM khi giải mã: đọc byte thô để kiểm BOM (EF BB BF) cho Excel
    const tho = new Uint8Array(
      await (
        await fetch(`${MAY}/api/lich-su.csv`, {
          headers: { Cookie: qt.cookie },
        })
      ).arrayBuffer(),
    );
    const coBom = tho[0] === 0xef && tho[1] === 0xbb && tho[2] === 0xbf;
    const dau = dong[0].replace(/^﻿/, "");
    const homNay = new Date().toISOString().slice(0, 10);
    const dongHomNay = dong.filter((d) => d.startsWith(homNay)).length;
    const coMoTuXa = dong.some(
      (d) => d.includes(",cua-chinh,nhatky,") && d.includes("Mo tu xa"),
    );
    return {
      dat:
        r.ma === 200 &&
        /text\/csv/.test(r.headers.get("content-type")) &&
        coBom &&
        dau.startsWith("nhan_luc,cua,kenh,boot,stt") &&
        coMoTuXa,
      thuc_te: `HTTP ${r.ma} ${r.headers.get("content-type")}; ${r.headers.get("content-disposition")}; BOM=${coBom}; ${dong.length - 1} dong du lieu (${dongHomNay} dong hom nay); cot: ${dau}; co dong "Mo tu xa" cua-chinh=${coMoTuXa}`,
      bang_chung: dong
        .slice(0, 1)
        .concat(dong.filter((d) => d.includes(",cua-chinh,nhatky,")).slice(-3)),
    };
  });

  await ca(
    "HT22",
    null,
    "Tai khoan xem: doc duoc, KHONG gui lenh / doi gi duoc",
    async () => {
      const xem = await dangNhapXem(qt);
      const g = await xem.get("/api/trang-thai");
      const l = await xem.post("/api/lenh", { cua: "cua-chinh", lenh: "mo" });
      const t = await xem.post("/api/thiet-bi-gia", { hanh_dong: "exit" });
      const c = await xem.post("/api/cau-hinh", {});
      await xem.post("/api/dang-xuat", {});
      return {
        dat:
          g.ma === 200 &&
          g.json.vaiTro === "xem" &&
          l.ma === 403 &&
          l.json.ma === "chi_xem" &&
          t.ma === 403 &&
          c.ma === 403,
        thuc_te: `GET /api/trang-thai ${g.ma} (vaiTro=${g.json?.vaiTro}); POST /api/lenh mo -> ${l.ma} ${l.json?.ma} "${l.json?.loi}"; POST /api/thiet-bi-gia -> ${t.ma}; POST /api/cau-hinh -> ${c.ma}`,
      };
    },
  );

  await ca(
    "HT23",
    null,
    "Tab Tai lieu: danh sach + noi dung README do an",
    async () => {
      const ds = (await qt.get("/api/tai-lieu")).json.taiLieu;
      const dau = ds[0];
      const mot = await qt.get(`/api/tai-lieu/${encodeURIComponent(dau.id)}`);
      const xau = await qt.get(
        "/api/tai-lieu/..%2F..%2Fbi-mat%2Ftai-khoan.json",
      );
      return {
        dat:
          ds.length > 0 &&
          mot.ma === 200 &&
          mot.json.noiDung.length > 200 &&
          xau.ma !== 200,
        thuc_te: `${ds.length} tai lieu (${ds.map((x) => x.id).join(", ")}); /api/tai-lieu/${dau.id} -> ${mot.ma}, ${mot.json?.noiDung?.length} ky tu; thu doc bi-mat qua id -> ${xau.ma}`,
      };
    },
  );

  await ca(
    "HT24",
    null,
    "Nhung Velxio vao tab Mo phong (CSP frame-ancestors), dashboard khong cho trang khac nhung",
    async () => {
      const v = await fetch("http://127.0.0.1:3080/editor/");
      const csp = v.headers.get("content-security-policy");
      const xfo = v.headers.get("x-frame-options");
      const ht = (await qt.get("/api/he-thong")).json;
      const trang = await fetch(`${MAY}/`);
      return {
        dat:
          /frame-ancestors[^;]*http:\/\/localhost:5320/.test(csp ?? "") &&
          !xfo &&
          ht.velxioNhung.duoc &&
          ht.velxio.song &&
          trang.headers.get("x-frame-options") === "DENY" &&
          /frame-ancestors 'none'/.test(
            trang.headers.get("content-security-policy") ?? "",
          ),
        thuc_te: `Velxio /editor/: HTTP ${v.status}, CSP "${csp}", X-Frame-Options=${xfo}; /api/he-thong velxioNhung.duoc=${ht.velxioNhung.duoc} (${ht.velxioNhung.lyDo}), velxio.song=${ht.velxio.song} ${ht.velxio.ms} ms; dashboard / : X-Frame-Options=${trang.headers.get("x-frame-options")}, CSP "${trang.headers.get("content-security-policy")}"`,
      };
    },
  );

  await ca(
    "HT26",
    null,
    "Lop gac /api: chua dang nhap, Origin la, thieu header rieng",
    async () => {
      const vo = new PhienWeb();
      const a = await vo.get("/api/trang-thai");
      const b = await fetch(`${MAY}/api/lenh`, {
        method: "POST",
        headers: {
          Origin: "http://evil.example",
          "X-Khoa-Cua": "1",
          "Content-Type": "application/json",
          Cookie: qt.cookie,
        },
        body: JSON.stringify({ cua: "cua-chinh", lenh: "mo" }),
      });
      const c = await fetch(`${MAY}/api/lenh`, {
        method: "POST",
        headers: {
          Origin: MAY,
          "Content-Type": "application/json",
          Cookie: qt.cookie,
        },
        body: JSON.stringify({ cua: "cua-chinh", lenh: "mo" }),
      });
      const d = await fetch(`${MAY}/api/lenh`, {
        method: "POST",
        headers: {
          Origin: MAY,
          "X-Khoa-Cua": "1",
          "Content-Type": "text/plain",
          Cookie: qt.cookie,
        },
        body: JSON.stringify({ cua: "cua-chinh", lenh: "mo" }),
      });
      const e = await fetch(`${MAY}/api/trang-thai`, {
        headers: { Cookie: qt.cookie, "Sec-Fetch-Site": "same-site" },
      });
      return {
        dat:
          a.ma === 401 &&
          b.status === 403 &&
          c.status === 403 &&
          d.status === 403 &&
          e.status === 403,
        thuc_te: `khong cookie -> ${a.ma}; Origin http://evil.example -> ${b.status}; thieu X-Khoa-Cua -> ${c.status}; Content-Type text/plain -> ${d.status}; Sec-Fetch-Site same-site (trang o cong localhost khac) -> ${e.status}`,
      };
    },
  );
}

// ------------------------------------------------------------------ NHÓM dang-nhap: HT21 (để cuối)
async function nhomDangNhap() {
  await ca(
    "HT21",
    null,
    "Dang nhap sai 5 lan -> khoa 5 phut (ca mat khau dung cung bi tu choi); phien dang mo van dung",
    async () => {
      const la = new PhienWeb();
      const ma = [];
      for (let i = 0; i < 5; i++) {
        const r = await la.post("/api/dang-nhap", {
          ten: "quan_tri",
          mat_khau: `sai-${i}-${Date.now()}`,
        });
        ma.push(`${r.ma}${r.json?.ma ? "/" + r.json.ma : ""}`);
      }
      const dung = await la.post("/api/dang-nhap", {
        ten: "quan_tri",
        mat_khau: docMatKhau().quanTri,
      });
      const phienCu = await qt.get("/api/trang-thai");
      return {
        dat:
          ma.slice(0, 4).every((m) => m.startsWith("401")) &&
          ma[4].startsWith("429") &&
          dung.ma === 429 &&
          phienCu.ma === 200,
        thuc_te: `5 lan sai -> [${ma.join(", ")}]; lan 6 mat khau DUNG -> ${dung.ma} ${dung.json?.ma} (con ${dung.json?.conLaiGiay} s, Retry-After ${dung.headers.get("retry-after")}); phien quan tri dang mo GET /api/trang-thai -> ${phienCu.ma}`,
      };
    },
  );
}

// ------------------------------------------------------------------ chạy
try {
  for (const n of NHOM) {
    log(`===== NHOM ${n} =====`);
    if (n === "cuc-bo") for (const c of DS_CUA) await nhomCucBo(c);
    else if (n === "nhip") await nhomNhip();
    else if (n === "lwt") await nhomLwt();
    else if (n === "mang-gia") await nhomMangGia();
    else if (n === "mang-velxio") await nhomMangVelxio();
    else if (n === "mang-velxio-dai") await nhomMangVelxioDai();
    else if (n === "web") await nhomWeb();
    else if (n === "dang-nhap") await nhomDangNhap();
    else log(`khong co nhom ${n}`);
  }
} finally {
  sse.dung();
  luuKetQua();
  log(`TONG: ${KQ.filter((m) => m.dat).length} dat / ${KQ.length} ca`);
  setTimeout(() => process.exit(KQ.every((m) => m.dat) ? 0 : 1), 200);
}
