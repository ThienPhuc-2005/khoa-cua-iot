// Tap duot kich-ban-demo.md tu T-10 buoc 7 den canh 6, lam nhu nguoi that, bam gio tung buoc.
// Dung thu vien kiem-thu/api.mjs cua du an (khong tu ky, khong noi broker; moi lenh qua /api/lenh).
// Lenh docker cua TV2 doc NGUYEN VAN tu muc 4 cua kich-ban-demo.md. Ghi ket qua vao kiem-thu/tap-duot-lan-2/ket-qua.json.
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import {
  GOC,
  dangNhapQuanTri,
  gio,
  laTin,
  nghi,
  ngheSuKien,
  tinMqtt,
  velxio,
} from "../api.mjs";

const RA = `${GOC}/kiem-thu/tap-duot-lan-2/ket-qua.json`; // gitignore nếu không muốn commit lần chạy mới
const CUA = "cua-chinh";
const KB = readFileSync(`${GOC}/bao-cao/kich-ban-demo.md`, "utf8");

// ---- lệnh docker mục 4 (ghép dòng nối "\")
const m4 = KB.slice(KB.indexOf("## 4. Lệnh dán sẵn"));
const khoi = m4.slice(
  m4.indexOf("```bash") + 7,
  m4.indexOf("```", m4.indexOf("```bash") + 7),
);
const lenhM4 = [];
let dang = "";
for (const d of khoi.split(/\r?\n/)) {
  if (d.trim().startsWith("#") || !d.trim()) {
    if (dang) {
      lenhM4.push(dang);
      dang = "";
    }
    continue;
  }
  if (d.endsWith("\\")) dang += d.slice(0, -1) + " ";
  else {
    dang += d;
    lenhM4.push(dang.trim());
    dang = "";
  }
}
const timLenh = (s) => lenhM4.find((l) => l.includes(s));
const L_TRANG_THAI = timLenh("--trang-thai");
const L_AN_DANH = timLenh("mosquitto_pub");
const L_LOG = timLenh("docker logs");
const L_NGAT = timLenh("network disconnect");
const L_NOI = timLenh("network connect");
const L_TAN_CONG = (() => {
  const i = KB.indexOf("node khoa-cua/kiem-thu/tan-cong-b.mjs");
  return KB.slice(i, KB.indexOf("\n", i)).trim();
})();

const wsl = (lenh) => {
  const dau = Date.now();
  const r = spawnSync("wsl", ["-d", "Ubuntu", "--", "bash", "-c", lenh], {
    encoding: "utf8",
    timeout: 120000,
  });
  return {
    ma: r.status,
    ra: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(),
    giay: +((Date.now() - dau) / 1000).toFixed(2),
  };
};

const ketQua = {
  bat_dau: new Date().toISOString(),
  lenh_m4: { L_TRANG_THAI, L_AN_DANH, L_LOG, L_NGAT, L_NOI, L_TAN_CONG },
  buoc: [],
};
const luu = () => writeFileSync(RA, JSON.stringify(ketQua, null, 1));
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
    g(`LOI: ${e.stack ?? e.message}`);
  }
  const giay = +((Date.now() - dau) / 1000).toFixed(1);
  ketQua.buoc.push({ ten, giay, dat, ghi });
  console.log(`  -> ${giay} s ${dat ? "DAT" : "KHONG DAT"}`);
  luu();
}

const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
await sse.daMo;
await nghi(500);
const vx = velxio();
await vx.napMach();
let tt = null;
const anh = sse.ds.find((s) => s.ten === "anh");
if (anh?.du.cua?.[CUA]?.trangThai?.tho)
  tt = JSON.parse(anh.du.cua[CUA].trangThai.tho);
const lichSuTt = [];
sse.nghe((sk) => {
  const t = tinMqtt(sk);
  if (t && t.cua === CUA && t.kenh === "trangthai" && t.json) {
    tt = t.json;
    lichSuTt.push({ luc: sk.luc, j: t.json });
  }
});
const choNk = (dk, han = 10000) =>
  sse.cho(
    laTin(CUA, "nhatky", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choCb = (dk, han = 10000) =>
  sse.cho(
    laTin(CUA, "canhbao", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choPh = (dk, han = 10000) =>
  sse.cho(
    laTin(CUA, "phanhoi", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choTt = (dk, han = 15000) =>
  sse.cho(
    laTin(CUA, "trangthai", (j) => !!j && typeof j === "object" && dk(j)),
    han,
  );
const choKhoa = () =>
  tt?.cua === "khoa"
    ? Promise.resolve(true)
    : choTt((j) => j.cua === "khoa", 15000);
const nk = (sk) => {
  if (!sk) return "KHONG THAY";
  const j = tinMqtt(sk).json;
  return `${j.su_kien}/${j.cach ?? "-"} "${j.lydo}" ma=${j.ma ?? "-"} (stt ${j.stt})`;
};
const sv = async (mau, han = 10, tu) =>
  vx.choSerial(mau, tu ?? (await vx.trangThai()).den, han);

const PHA = process.argv[2] ?? "tat-ca";

// ================================================================ T-10 bước 7–10
if (PHA === "tat-ca" || PHA === "t10") {
  await buoc(
    "T-10 b7(a): them the dung bang the master (DAT THE 1 roi DAT THE 2 trong 10 s)",
    async (g) => {
      g(`truoc: so_the=${tt?.so_the}`);
      const tu = (await vx.trangThai()).den;
      const dau = Date.now();
      await vx.nhan("DAT THE 1");
      const qtri = await vx.choSerial("QUAN TRI\\] Quet the", tu, 8);
      g(
        `DAT THE 1 -> Serial "${qtri ? (qtri.chu?.trim?.().slice(0, 80) ?? "khop") : "KHONG THAY"}" sau ${((Date.now() - dau) / 1000).toFixed(2)} s`,
      );
      await nghi(2500); // người thật: nhìn TFT "QUAN TRI 10 s" rồi bấm
      const p = choNk((j) => j.su_kien === "them_the");
      await vx.nhan("DAT THE 2");
      const sk = await p;
      g(`DAT THE 2 -> web "${nk(sk)}"`);
      const t2 = await choTt((j) => j.so_the >= 1, 70000);
      g(
        `trangthai so_the=${tt?.so_the} (${t2 ? "co trangthai moi" : "chua thay trangthai moi trong 70 s"})`,
      );
      return !!sk && tt?.so_the >= 1;
    },
  );
  await buoc(
    "T-10 b8: dat ten the DE:AD:BE:EF va van tay ID 1 = Chu nha",
    async (g) => {
      const a = await qt.post("/api/the", {
        loai: "the",
        ma: "DE:AD:BE:EF",
        ten: "Chủ nhà",
      });
      const b = await qt.post("/api/the", {
        loai: "van_tay",
        ma: "1",
        ten: "Chủ nhà",
      });
      g(
        `POST /api/the: ${a.ma}, ${b.ma} ${a.json?.loi ?? ""} ${b.json?.loi ?? ""}`,
      );
      return a.ma === 200 && b.ma === 200;
    },
  );
  await buoc("T-10 b9: bat thiet bi gia cua-gia chay nen", async (g) => {
    const p = sse.cho(
      laTin("cua-gia", "ketnoi", (_j, t) => t.tho === "online"),
      30000,
    );
    const dau = Date.now();
    const r = await qt.tbg({ hanh_dong: "bat" });
    const on = await p;
    g(
      `POST bat: ${r.ma}; cua-gia online ${on ? `sau ${((on.luc - dau) / 1000).toFixed(1)} s` : "KHONG THAY trong 30 s"}`,
    );
    return r.ma === 200 && !!on;
  });
  await buoc("T-10 b10: Thong ke co du lieu", async (g) => {
    const d = (await qt.get(`/api/thong-ke?cua=${CUA}`)).json;
    g(
      `thong-ke cua-chinh (mac dinh): tong=${JSON.stringify(d?.tong)}; ${d?.nhanXet?.length} nhan xet`,
    );
    return (d?.tong?.mo ?? 0) > 0;
  });
}

// ================================================================ các cảnh
if (PHA === "tat-ca" || PHA === "canh") {
  const lechT = () => (tt?.t ? +(Date.now() / 1000 - tt.t).toFixed(1) : null);
  await buoc("Canh 0. Gioi thieu: online, khoa, 1 the", async (g) => {
    const ht = (await qt.get("/api/he-thong")).json;
    g(
      `ketNoi=${ht.lenh.cua[CUA].ketNoi} choKy=${ht.lenh.cua[CUA].choKy} cua=${tt?.cua} so_the=${tt?.so_the} fw=${tt?.fw} nonce=${tt?.nonce ? "co" : "khong"}; lech t (gio may - t thiet bi, luc nhan) ~ ${lechT()} s`,
    );
    return (
      ht.lenh.cua[CUA].ketNoi === "online" &&
      tt?.cua === "khoa" &&
      tt?.so_the >= 1
    );
  });

  await buoc(
    "Canh 1. DAT THE 2 -> NGON 1 -> EXIT, moi lan cho tu khoa",
    async (g) => {
      let ok = true;
      for (const [nut, dk] of [
        ["DAT THE 2", (j) => j.su_kien === "mo" && j.cach === "the"],
        ["NGON 1", (j) => j.su_kien === "mo" && j.cach === "van_tay"],
        ["EXIT", (j) => j.su_kien === "mo" && j.cach === "nut"],
      ]) {
        const p = choNk(dk);
        const tu = (await vx.trangThai()).den;
        const dau = Date.now();
        await vx.nhan(nut);
        const sk = await p;
        const pMo = await vx.choSerial("\\[MO\\]", tu, 5);
        const pDong = await vx.choSerial("Chot da khoa", pMo?.vi_tri ?? tu, 10);
        const dong = Date.now();
        g(
          `${nut}: web "${nk(sk)}" sau ${sk ? ((sk.luc - dau) / 1000).toFixed(2) : "?"} s; Serial [MO]=${!!pMo}, khoa lai sau ${((dong - dau) / 1000).toFixed(1)} s ke tu luc bam (${pDong ? "thay" : "KHONG thay"} "Chot da khoa")`,
        );
        ok &&= !!sk && !!pDong;
        await choKhoa();
        await nghi(1500);
      }
      return ok;
    },
  );

  await buoc(
    "Canh 2. NGON 2 x5 cach 2 s -> khoa tam; DAT THE 2 bi tu choi; EXIT van mo; Huy khoa tam 1 lan",
    async (g) => {
      const pKhoa = choNk((j) => j.su_kien === "khoa_tam", 30000);
      const pCb = choCb((j) => j.su_kien === "khoa_tam", 30000);
      const tu = (await vx.trangThai()).den;
      let lanKhoa = null;
      for (let i = 1; i <= 5; i++) {
        await vx.nhan("NGON 2");
        if (i === 5) lanKhoa = Date.now();
        await nghi(2000);
      }
      const k = await pKhoa;
      const cb = await pCb;
      const ktSerial = await vx.choSerial("\\[KHOA TAM\\] Sai", tu, 3);
      g(
        `5 lan NGON 2 -> ${nk(k)}; canhbao khoa_tam: ${cb ? "co" : "KHONG"}; web thay sau lan 5: ${k ? ((k.luc - lanKhoa) / 1000).toFixed(2) : "?"} s; Serial: ${ktSerial ? "co [KHOA TAM]" : "khong"}`,
      );
      g(
        `trangthai luc khoa: cua=${tt?.cua} con_lai=${tt?.con_lai} muc_khoa=${tt?.muc_khoa}; lech t ~ ${lechT()} s (HT27)`,
      );
      const p1 = choNk((j) => j.su_kien === "tu_choi" && j.cach === "the");
      await vx.nhan("DAT THE 2");
      g(`DAT THE 2 luc khoa -> ${nk(await p1)}`);
      await nghi(2000);
      const p2 = choNk((j) => j.su_kien === "mo" && j.cach === "nut");
      await vx.nhan("EXIT");
      g(`EXIT luc khoa -> ${nk(await p2)}`);
      await choKhoa();
      await nghi(1000);
      const pHet = choNk((j) => j.su_kien === "het_khoa_tam");
      const pTtSau = choTt((j) => j.muc_khoa === 0 && j.cua === "khoa", 70000);
      const r = await qt.lenh(CUA, "huy_khoa_tam");
      const het = await pHet;
      g(
        `Huy khoa tam: ${r.ma} ${r.kq?.trangThai}/${r.kq?.lydo} (${r.msClient.toFixed(0)} ms) -> ${nk(het)}; muc_khoa trong tt cu nhat=${tt?.muc_khoa}`,
      );
      const ttSau = await pTtSau;
      g(
        `trangthai sau huy co muc_khoa=0: ${ttSau ? `co, sau ${((ttSau.luc - Date.now()) / 1000 + 0).toFixed(1)} s` : "KHONG thay trong 70 s"}; tt hien tai muc_khoa=${tt?.muc_khoa} sai=${tt?.sai}`,
      );
      return !!k && r.kq?.lydo === "da_huy_khoa_tam" && !!ttSau;
    },
  );

  // ---------------- cảnh 3: TV2 chạy script kẻ tấn công ĐÚNG lệnh mục 4, đứng ở thư mục gốc repo
  const raTc = [];
  let tcMa = null;
  const dauTc = Date.now();
  const [cmd, ...thamSo] = L_TAN_CONG.split(/\s+/);
  const tc = spawn(cmd === "node" ? process.execPath : cmd, thamSo, {
    cwd: `${GOC}/..`,
    stdio: ["ignore", "pipe", "pipe"],
  });
  tc.stdout.on("data", (b) =>
    raTc.push(
      ...b
        .toString()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((d) => `+${((Date.now() - dauTc) / 1000).toFixed(1)}s ${d}`),
    ),
  );
  tc.stderr.on("data", (b) =>
    raTc.push(
      ...b
        .toString()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((d) => `ERR ${d}`),
    ),
  );
  const xongTc = new Promise((ok) =>
    tc.on("exit", (m) => {
      tcMa = m;
      ok(m);
    }),
  );
  await buoc(
    "Canh 3. (TV2 chay tan-cong-b.mjs tu goc repo) TV3 bam Mo; nonce moi ngay sau lenh",
    async (g) => {
      const hetCho = Date.now() + 30000;
      while (
        !raTc.some((d) => d.includes("da vao broker")) &&
        Date.now() < hetCho &&
        tcMa === null
      )
        await nghi(100);
      g(
        `ke tan cong vao broker: ${raTc.find((d) => d.includes("da vao broker")) ?? "KHONG (" + raTc.join(" | ") + ")"}`,
      );
      await nghi(15000); // TV3 nói trước khi bấm (thực tế 10–40 s; script chờ tối đa 120 s)
      await choKhoa();
      const nonceTruoc = tt?.nonce;
      const pTt = choTt((j) => j.nonce && j.nonce !== nonceTruoc, 10000);
      const r = await qt.lenh(CUA, "mo");
      const t2 = await pTt;
      g(
        `Mo: ${r.ma} ${r.kq?.trangThai}/${r.kq?.lydo} nhan="${r.kq?.nhan}" sau ${r.msClient.toFixed(0)} ms; trangthai nonce moi ${t2 ? `sau ${((t2.luc - Date.now()) / 1000).toFixed(1)}… co (khac nonce truoc)` : "KHONG thay trong 10 s"}`,
      );
      const ph = (await qt.get("/api/phan-hoi?gioi_han=3")).json?.phanHoi?.[0];
      g(
        `phan hoi moi nhat (api/phan-hoi): ${JSON.stringify(ph).slice(0, 300)}`,
      );
      await nghi(1500);
      g(
        `terminal TV2: ${raTc.filter((d) => d.includes("BAT DUOC")).join(" | ") || "CHUA BAT DUOC"}`,
      );
      return r.kq?.lydo === "da_mo" && !!t2;
    },
  );

  let lucNgat = 0;
  await buoc(
    "Canh 4. Script tu gui c1, b, c2; roi (a) an danh 8883, grep log, ngat mang Velxio (lenh muc 4 nguyen van)",
    async (g) => {
      const dau = Date.now();
      const pPh = [
        choPh((j) => j.lydo === "sai_dinh_dang", 30000),
        choPh((j) => j.lydo === "nonce_cu", 30000),
        choPh((j) => j.lydo === "ky_sai", 30000),
      ];
      let moTrongLuc = false;
      choNk((j) => j.su_kien === "mo", 20000).then((sk) => (moTrongLuc = !!sk));
      const ma = await xongTc;
      for (const d of raTc) g(`[TV2 terminal] ${d}`);
      const ph = await Promise.all(pPh);
      g(
        `phanhoi: ${ph.map((sk) => (sk ? `${tinMqtt(sk).json.lydo} ok=${tinMqtt(sk).json.ok} (+${((sk.luc - dau) / 1000).toFixed(1)}s)` : "KHONG THAY")).join(", ")}; cua=${tt?.cua}; mo trong luc tan cong: ${moTrongLuc}`,
      );
      const cb = (await qt.get("/api/bao-mat?gioi_han=30")).json?.canhBao ?? [];
      const moi = cb.filter((c) => (c.luc ?? c.nhanLuc ?? 0) >= dauTc - 2000);
      g(
        `canh bao bao mat tu luc chay script: ${moi.length} — ${moi.map((c) => c.loai ?? c.ma ?? c.kieu ?? JSON.stringify(c).slice(0, 60)).join(", ")}`,
      );
      if (!moi.length)
        g(`(mau 1 dong canh bao: ${JSON.stringify(cb[0]).slice(0, 300)})`);
      const a0 = wsl(L_TRANG_THAI);
      g(
        `[TV2] trang thai broker: ma ${a0.ma} (${a0.giay} s) ${a0.ra.split("\n").slice(0, 4).join(" / ")}`,
      );
      const a = wsl(L_AN_DANH);
      g(
        `[TV2] (a) an danh 8883+TLS: ma ${a.ma} (${a.giay} s) "${a.ra.replace(/\n/g, " / ")}"`,
      );
      const l = wsl(L_LOG);
      g(
        `[TV2] grep log (${l.giay} s, ma ${l.ma}): ${l.ra.split("\n").slice(-3).join(" | ")}`,
      );
      lucNgat = Date.now();
      const n = wsl(L_NGAT);
      g(`[TV2] ngat mang Velxio: ma ${n.ma} (${n.giay} s) ${n.ra}`);
      return (
        ma === 0 &&
        ph.every(Boolean) &&
        !moTrongLuc &&
        a.ma === 5 &&
        n.ma === 0 &&
        /not authorised/.test(l.ra)
      );
    },
  );

  await buoc(
    "Canh 5. Cho offline; cho TFT MQTT->WIFI; quet DAT THE 2; noi lai ngay; online; gui bu gio goc",
    async (g) => {
      const viTri = (await vx.trangThai()).den;
      const sttTruoc = (await qt.get(`/api/lich-su?cua=${CUA}&gioi_han=1`))
        .json;
      const pOff = sse.cho(
        laTin(CUA, "ketnoi", (_j, t) => t.tho === "offline"),
        150000,
      );
      const pBiet = vx
        .choSerial(
          "Dang noi TLS|Mat ket noi|mat broker|MQTT\\].*(loi|mat)",
          viTri,
          150,
        )
        .then((k) => ({ k, luc: Date.now() }));
      const off = await pOff;
      g(
        `web bao offline sau ${off ? ((off.luc - lucNgat) / 1000).toFixed(1) : "?"} s tu luc ngat`,
      );
      const biet = await pBiet;
      g(
        `firmware tu biet (Serial "${biet.k?.chu?.trim?.().slice(0, 70) ?? "?"}") sau ${biet.k ? ((biet.luc - lucNgat) / 1000).toFixed(1) : "?"} s`,
      );
      await nghi(1500); // TV1 nhìn TFT rồi quẹt
      const pThe = choNk((j) => j.su_kien === "mo" && j.cach === "the", 300000);
      const tu = (await vx.trangThai()).den;
      const lucQuet = Date.now();
      await vx.nhan("DAT THE 2");
      const coMo = await vx.choSerial("The hop le", tu, 8);
      g(
        `quet the luc offline: mo tai cho = ${!!coMo} (+${((Date.now() - lucNgat) / 1000).toFixed(1)} s tu luc ngat)`,
      );
      await nghi(3000); // TV2 nối lại "ngay sau đó"
      const pOn = sse.cho(
        laTin(CUA, "ketnoi", (_j, t) => t.tho === "online"),
        300000,
      );
      const dauNoi = Date.now();
      const n = wsl(L_NOI);
      g(
        `[TV2] noi mang lai: ma ${n.ma} (${n.giay} s) ${n.ra}; mat mang tong ${((dauNoi - lucNgat) / 1000).toFixed(0)} s`,
      );
      const on = await pOn;
      g(
        `online lai sau ${on ? ((on.luc - dauNoi) / 1000).toFixed(1) : "?"} s tu luc noi`,
      );
      const the = await Promise.race([pThe, nghi(20000).then(() => null)]);
      g(
        `su kien quet luc offline toi web: ${nk(the)}; t goc ${the ? new Date(tinMqtt(the).json.t * 1000).toLocaleTimeString("vi-VN") : "?"} (dong ho thiet bi); quet luc ${gio(lucQuet)} (may); den web luc ${the ? gio(the.luc) : "?"}`,
      );
      const cbThieu =
        (await qt.get("/api/bao-mat?gioi_han=10")).json?.canhBao?.filter((c) =>
          JSON.stringify(c).includes("hieu"),
        ) ?? [];
      g(
        `canh bao "Thieu tin" gan day: ${cbThieu.length ? JSON.stringify(cbThieu[0]).slice(0, 200) : "khong"}`,
      );
      void sttTruoc;
      return !!off && !!biet.k && !!coMo && !!on && !!the;
    },
  );

  await buoc("Canh 6. Thong ke & phan tich, xuat CSV", async (g) => {
    const homNay = new Date(Date.now() + 7 * 3600_000)
      .toISOString()
      .slice(0, 10);
    const dau = Date.now();
    const d = (
      await qt.get(`/api/thong-ke?cua=${CUA}&tu=${homNay}&den=${homNay}`)
    ).json;
    const dAll = (await qt.get(`/api/thong-ke?tu=${homNay}&den=${homNay}`))
      .json;
    const csvR = await fetch(qt.url + "/api/lich-su.csv", {
      headers: { Cookie: qt.cookie, Origin: qt.url, "X-Khoa-Cua": "1" },
    });
    const buf = Buffer.from(await csvR.arrayBuffer());
    const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    const dong = buf.toString("utf8").split("\r\n").length - 2;
    g(
      `thong ke hom nay ${CUA}: ${JSON.stringify(d?.tong)}; ${d?.nhanXet?.length} nhan xet (ca nha: ${dAll?.nhanXet?.length}); CSV ${csvR.status} ${dong} dong, BOM=${bom}, ${buf.length} byte; ${Date.now() - dau} ms`,
    );
    g(
      `nhan xet cua-chinh: ${(d?.nhanXet ?? [])
        .map((x) =>
          typeof x === "string" ? x : (x.chu ?? x.noiDung ?? JSON.stringify(x)),
        )
        .join(" || ")
        .slice(0, 600)}`,
    );
    return (d?.tong?.mo ?? 0) > 0 && bom;
  });
}

sse.dung();
ketQua.xong = new Date().toISOString();
ketQua.lich_su_tt = lichSuTt.map((x) => ({
  luc: x.luc,
  t: x.j.t,
  nonce: x.j.nonce,
  cua: x.j.cua,
  muc_khoa: x.j.muc_khoa,
  sai: x.j.sai,
  con_lai: x.j.con_lai,
  so_the: x.j.so_the,
}));
luu();
await qt.post("/api/dang-xuat");
const tong = ketQua.buoc.reduce((s, b) => s + b.giay, 0);
console.log(
  `\nTong ${tong.toFixed(1)} s; dat ${ketQua.buoc.filter((b) => b.dat).length}/${ketQua.buoc.length}`,
);
process.exit(0);
