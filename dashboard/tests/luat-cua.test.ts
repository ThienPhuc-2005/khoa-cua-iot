// Luật cửa của thiết bị giả TS (may-chu/thiet-bi-gia/luat-cua.ts) — hàm thuần, chạy không cần broker.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SuKienSchema,
  TrangThaiV2Schema,
  type LenhV2,
  type TenLenhV2,
} from "../src/lib/hop-dong.ts";
import {
  khoaCua,
  kiemPhanHoi,
  nonceMoi,
  taoLenh,
  type LenhCanTao,
} from "../may-chu/ky-lenh.ts";
import {
  HANG_DOI_TOI_DA,
  THE_LA,
  THE_MASTER,
  anhTrangThai,
  bamExit,
  datBan,
  datNgon,
  khoiDong,
  layHang,
  luuTru,
  quetThe,
  troi,
  vuaNoi,
  xuLyLenh,
  type May,
  type MoiTruong,
} from "../may-chu/thiet-bi-gia/luat-cua.ts";
import { K_GOC_THU } from "./tien-ich.ts";

const NHA = "nhom3-a7f2";
const CUA = "cua-gia";
const K = khoaCua(K_GOC_THU, NHA, CUA);
const THE_DUNG = "DE:AD:BE:EF";

function moiTruong(bayGio: number): MoiTruong {
  return {
    bayGio,
    gioThat: 1_800_000_000 + Math.floor(bayGio / 1000),
    nonceMoi,
    kCua: K,
  };
}

/** Máy đã khởi động và nối MQTT lúc 0 ms, hàng gửi đã xả. */
function mayMoi(): { m: May; e: (t: number) => MoiTruong } {
  let m = khoiDong(NHA, CUA, null, moiTruong(0));
  m = vuaNoi(m, moiTruong(0));
  m = layHang(m).may;
  return { m, e: moiTruong };
}

/** Lấy tin trong hàng theo kênh (đã parse JSON). */
const tin = (m: May, kenh: string) =>
  m.hang.filter((t) => t.kenh === kenh).map((t) => JSON.parse(t.noiDung));
const suKien = (m: May) => tin(m, "nhatky").map((x) => SuKienSchema.parse(x));

function lenh(
  m: May,
  vao: Record<string, unknown> & { lenh: TenLenhV2 },
  id?: string,
): LenhV2 {
  return taoLenh(K, NHA, CUA, { ...vao, nonce: m.nonce!, id } as LenhCanTao);
}

test("mở bằng thẻ đúng: cửa mở, 4 s sau tự khóa; trangthai v2 đúng schema", () => {
  let { m, e } = mayMoi();
  m = quetThe(m, THE_DUNG, e(1000));
  assert.equal(m.cuaMo, true);
  assert.deepEqual(
    suKien(m).map((s) => [s.su_kien, s.cach, s.ma]),
    [["mo", "the", THE_DUNG]],
  );
  const tt = tin(m, "trangthai").at(-1);
  assert.equal(TrangThaiV2Schema.safeParse(tt).success, true);
  assert.equal(tt.cua, "mo");
  m = troi(m, e(4999));
  assert.equal(m.cuaMo, true);
  m = troi(m, e(5000));
  assert.equal(m.cuaMo, false);
});

test("thẻ master: 10 s quản trị, quẹt thẻ mới = thêm, quẹt lại = xóa; hết 10 s về thường", () => {
  let { m, e } = mayMoi();
  m = quetThe(m, THE_MASTER, e(1000));
  assert.equal(m.cheDo, "quan_tri");
  m = quetThe(m, "AA:BB:CC:DD", e(2000));
  assert.ok(m.the.includes("AA:BB:CC:DD"));
  assert.equal(m.cheDo, "thuong");
  m = quetThe(m, THE_MASTER, e(3000));
  m = quetThe(m, "AA:BB:CC:DD", e(4000));
  assert.ok(!m.the.includes("AA:BB:CC:DD"));
  m = quetThe(m, THE_MASTER, e(5000));
  m = troi(m, e(15_000));
  assert.equal(m.cheDo, "thuong");
  assert.deepEqual(
    suKien(m).map((s) => s.su_kien),
    ["quan_tri", "them_the", "quan_tri", "xoa_the", "quan_tri"],
  );
});

test("sai 5 lần → khóa tạm TĂNG DẦN 30 s → 60 s → 300 s; đang khóa thì từ chối không cộng sai; mở đúng thì muc_khoa về 0", () => {
  let { m, e } = mayMoi();
  let t = 1000;
  const daGui: { kenh: string; noiDung: string }[] = [];
  const saiNamLan = () => {
    for (let i = 0; i < 5; i++) m = quetThe(m, THE_LA, e((t += 100)));
    const x = layHang(m); // xả hàng như khi đang có mạng (hàng chỉ giữ 30 tin)
    m = x.may;
    daGui.push(...x.tin);
  };
  saiNamLan();
  assert.equal(m.cheDo, "khoa_tam");
  assert.equal(m.mucKhoa, 1);
  assert.equal(m.khoaTamMs, 30_000);
  assert.equal(anhTrangThai(m, e(t)).con_lai, 30);
  m = quetThe(m, THE_DUNG, e((t += 100))); // thẻ đúng lúc đang khóa
  assert.equal(m.cuaMo, false);
  assert.equal(m.sai, 5, "đang khóa: không cộng sai");
  assert.equal(suKien(m).at(-1)!.lydo, "Dang khoa tam");
  m = bamExit(m, e((t += 100)));
  assert.equal(
    m.cuaMo,
    true,
    "nút Exit luôn mở được (an toàn người bên trong)",
  );
  m = troi(m, e((t += 30_000)));
  assert.equal(m.cheDo, "thuong");
  assert.equal(m.sai, 0);
  assert.equal(suKien(m).at(-1)!.su_kien, "het_khoa_tam");

  saiNamLan();
  assert.equal(m.mucKhoa, 2);
  assert.equal(m.khoaTamMs, 60_000);
  m = troi(m, e((t += 60_000)));
  saiNamLan();
  assert.equal(m.mucKhoa, 3);
  assert.equal(m.khoaTamMs, 300_000);
  m = troi(m, e((t += 300_000)));
  saiNamLan();
  assert.equal(m.khoaTamMs, 300_000, "từ bậc 3 trở đi giữ 300 s");
  assert.equal(
    daGui.filter(
      (x) =>
        x.kenh === "canhbao" && JSON.parse(x.noiDung).su_kien === "khoa_tam",
    ).length,
    4,
  );
  m = troi(m, e((t += 300_000)));
  m = quetThe(m, THE_DUNG, e((t += 100)));
  assert.equal(m.mucKhoa, 0);
  assert.equal(m.cuaMo, true);
});

test("chế độ 2 lớp: thẻ rồi vân tay trong 10 s mới mở; quá 10 s = một lần sai của thẻ (5 lần thì khóa tạm); vân tay một mình không mở, không cộng sai", () => {
  let { m, e } = mayMoi();
  const X = lenh(m, { lenh: "che_do_2_lop", bat: true });
  m = xuLyLenh(m, JSON.stringify(X), 0, e(100)).may;
  assert.equal(m.haiLop, true);
  m = quetThe(m, THE_DUNG, e(1000));
  assert.equal(m.cuaMo, false, "thẻ đúng chưa đủ");
  m = datNgon(m, 1, e(5000));
  assert.equal(m.cuaMo, true);
  const mo = suKien(m).at(-1)!;
  assert.equal(mo.cach, "van_tay");
  assert.match(mo.lydo!, /^Hai lop: the DE:AD:BE:EF \+ van tay 1/);

  m = troi(m, e(20_000));
  m = quetThe(m, THE_DUNG, e(21_000));
  m = troi(m, e(31_001));
  // như firmware: quá 10 s không đặt vân tay = một lần sai của THẺ đó
  const het = suKien(m).at(-1)!;
  assert.deepEqual(
    [het.su_kien, het.cach, het.ma, het.lydo, het.sai],
    ["tu_choi", "the", THE_DUNG, "Hai lop: qua 10 s khong dat van tay", 1],
  );
  assert.equal(m.sai, 1);
  m = datNgon(m, 1, e(32_000));
  assert.equal(m.cuaMo, false);
  assert.equal(m.sai, 1, "vân tay một mình: từ chối, không cộng sai");
  assert.equal(suKien(m).at(-1)!.lydo, "Hai lop: can quet the truoc");
  // cầm thẻ nhặt được, quẹt rồi bỏ đi 5 lần → bị khóa tạm như sai thẻ
  let t = 40_000;
  for (let i = 0; i < 4; i++) {
    m = quetThe(m, THE_DUNG, e((t += 100)));
    m = troi(m, e((t += 10_000)));
  }
  assert.equal(m.cheDo, "khoa_tam");
  assert.equal(m.mucKhoa, 1);
});

test("khởi động lại (reset / rút điện) giữa lúc khóa tạm: vẫn khóa ĐỦ 30 s của bậc hiện tại, không lên bậc; thẻ đúng bị từ chối", () => {
  let { m, e } = mayMoi();
  let t = 1000;
  for (let i = 0; i < 5; i++) m = quetThe(m, THE_LA, e((t += 100)));
  assert.equal(m.cheDo, "khoa_tam");
  const luu = luuTru(m);
  assert.equal(luu.dangKhoa, true);
  assert.equal(luu.sai, 5);
  assert.equal(luu.mucKhoa, 1);

  // khởi động lại 10 s sau khi bị khóa (đồng hồ millis() đếm lại từ 0 — dùng mốc mới)
  const T0 = 500_000;
  m = khoiDong(NHA, CUA, luu, e(T0), "Nut reset");
  assert.equal(m.boot, 2);
  assert.equal(m.cheDo, "khoa_tam");
  assert.equal(m.mucKhoa, 1, "không lên bậc vì khởi động lại");
  assert.equal(m.khoaTamMs, 30_000);
  const sk = suKien(m);
  assert.deepEqual(
    sk.map((s) => s.su_kien),
    ["khoi_dong", "khoa_tam"],
  );
  assert.equal(
    sk[1].lydo,
    "Khoi dong lai luc khoa tam: khoa lai 30 giay (muc 1)",
  );
  assert.ok(
    tin(m, "canhbao").some((x) => x.su_kien === "khoa_tam"),
    "khóa lại lúc khởi động có gửi canhbao",
  );
  m = vuaNoi(m, e(T0 + 100));
  const tt = tin(m, "trangthai").at(-1);
  assert.equal(tt.che_do, "khoa_tam");
  assert.equal(tt.con_lai, 30);
  assert.equal(tt.sai, 5);
  m = layHang(m).may;

  m = quetThe(m, THE_DUNG, e(T0 + 1000));
  assert.equal(m.cuaMo, false, "thẻ đúng vẫn bị từ chối lúc đang khóa");
  assert.equal(suKien(m).at(-1)!.lydo, "Dang khoa tam");
  m = troi(m, e(T0 + 30_000));
  assert.equal(m.cheDo, "thuong");
  assert.equal(m.sai, 0);
  assert.equal(luuTru(m).dangKhoa, false);
  m = quetThe(m, THE_DUNG, e(T0 + 31_000));
  assert.equal(m.cuaMo, true);
  assert.equal(m.mucKhoa, 0);
});

test("đếm sai lưu NVS: sai 4 lần → khởi động lại → sai thêm 1 lần là khóa (không được thêm lượt thử)", () => {
  let { m, e } = mayMoi();
  let t = 1000;
  for (let i = 0; i < 4; i++) m = quetThe(m, THE_LA, e((t += 100)));
  assert.equal(m.sai, 4);
  m = khoiDong(NHA, CUA, luuTru(m), e(0), "Nut reset");
  assert.equal(m.sai, 4);
  assert.equal(m.cheDo, "thuong");
  m = vuaNoi(m, e(10));
  m = quetThe(m, THE_LA, e(1000));
  assert.equal(m.cheDo, "khoa_tam");
  assert.equal(m.mucKhoa, 1);
  // file NVS cũ (trước bản này) không có sai / dangKhoa → mặc định 0 / không khóa
  const cu = {
    boot: 3,
    the: ["DE:AD:BE:EF"],
    vanTay: [1],
    mucKhoa: 2,
    haiLop: false,
  };
  const m2 = khoiDong(NHA, CUA, cu, e(0));
  assert.equal(m2.sai, 0);
  assert.equal(m2.cheDo, "thuong");
  assert.equal(m2.mucKhoa, 2);
});

test("huy_khoa_tam từ xa: hết khóa, đếm sai VÀ bậc khóa về 0 (lần khóa sau lại từ 30 s)", () => {
  let { m, e } = mayMoi();
  let t = 1000;
  for (let i = 0; i < 5; i++) m = quetThe(m, THE_LA, e((t += 100)));
  m = troi(m, e((t += 30_000)));
  for (let i = 0; i < 5; i++) m = quetThe(m, THE_LA, e((t += 100)));
  assert.equal(m.mucKhoa, 2);
  assert.equal(m.khoaTamMs, 60_000);
  const kq = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "huy_khoa_tam" })),
    t,
    e((t += 10)),
  );
  assert.equal(kq.lydo, "da_huy_khoa_tam");
  m = kq.may;
  assert.equal(m.cheDo, "thuong");
  assert.equal(m.sai, 0);
  assert.equal(m.mucKhoa, 0);
  for (let i = 0; i < 5; i++) m = quetThe(m, THE_LA, e((t += 100)));
  assert.equal(m.khoaTamMs, 30_000);
});

test("dk_van_tay: trả cho_dat_ngon, chờ đặt ngón; trong lúc đó lệnh quản lý khác dang_ban; xóa vân tay không có → vt_khong_co", () => {
  let { m, e } = mayMoi();
  let kq = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "dk_van_tay", vt: 7 })),
    0,
    e(100),
  );
  assert.equal(kq.lydo, "cho_dat_ngon");
  m = kq.may;
  kq = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "them_the", uid: "AA:BB:CC:DD" })),
    200,
    e(200),
  );
  assert.equal(kq.lydo, "dang_ban");
  m = kq.may;
  m = datNgon(m, 42, e(3000)); // ngón người dùng đặt vào → lưu ở ID 7
  assert.ok(m.vanTay.includes(7));
  assert.equal(suKien(m).at(-1)!.su_kien, "dk_van_tay");
  kq = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "xoa_van_tay", vt: 99 })),
    4000,
    e(4000),
  );
  assert.equal(kq.lydo, "vt_khong_co");
  m = kq.may;
  kq = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "xoa_van_tay", vt: 7 })),
    5000,
    e(5000),
  );
  assert.equal(kq.lydo, "da_xoa_van_tay");
  assert.ok(!kq.may.vanTay.includes(7));
});

test("dk_van_tay từ xa quá 30 s không đặt ngón: hủy + tu_choi (cach tu_xa, ma = ID) vào nhatky VÀ canhbao như firmware; không cộng sai; hết bận", () => {
  let { m, e } = mayMoi();
  const kq = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "dk_van_tay", vt: 7 })),
    0,
    e(100),
  );
  assert.equal(kq.lydo, "cho_dat_ngon");
  m = layHang(kq.may).may;
  m = troi(m, e(30_099)); // chưa đủ 30 s kể từ lúc nhận lệnh
  assert.notEqual(m.dangKy, null);
  assert.equal(suKien(m).length, 0);
  m = troi(m, e(30_100));
  assert.equal(m.dangKy, null);
  assert.equal(m.sai, 0, "đăng ký hỏng không phải lần thử mở cửa sai");
  assert.ok(!m.vanTay.includes(7));
  const nk = suKien(m);
  assert.equal(nk.length, 1);
  assert.deepEqual(
    [nk[0].su_kien, nk[0].cach, nk[0].ma, nk[0].lydo],
    ["tu_choi", "tu_xa", "7", "Dang ky van tay ID 7 that bai: qua 30 giay"],
  );
  const cb = tin(m, "canhbao").map((x) => SuKienSchema.parse(x));
  assert.equal(cb.length, 1, "bản sao vào canhbao");
  assert.deepEqual([cb[0].boot, cb[0].stt], [nk[0].boot, nk[0].stt]);
  // hết bận: lệnh quản lý khác làm được ngay
  const kq2 = xuLyLenh(
    m,
    JSON.stringify(lenh(m, { lenh: "them_the", uid: "AA:BB:CC:DD" })),
    30_200,
    e(30_200),
  );
  assert.equal(kq2.lydo, "da_them_the");
});

test("thêm / xóa thẻ từ xa: master, đã có, không có, đầy", () => {
  let { m, e } = mayMoi();
  const lam = (
    vao: Record<string, unknown> & { lenh: TenLenhV2 },
    t: number,
  ) => {
    const kq = xuLyLenh(m, JSON.stringify(lenh(m, vao)), t, e(t));
    m = kq.may;
    return kq.lydo;
  };
  assert.equal(lam({ lenh: "them_the", uid: THE_MASTER }, 100), "the_master");
  assert.equal(lam({ lenh: "them_the", uid: THE_DUNG }, 200), "the_da_co");
  assert.equal(
    lam({ lenh: "xoa_the", uid: "99:99:99:99" }, 300),
    "the_khong_co",
  );
  assert.equal(lam({ lenh: "xoa_the", uid: THE_DUNG }, 400), "da_xoa_the");
  for (let i = m.the.length; i < 20; i++)
    assert.equal(
      lam(
        { lenh: "them_the", uid: `AA:00:00:${String(i).padStart(2, "0")}` },
        500 + i,
      ),
      "da_them_the",
    );
  assert.equal(lam({ lenh: "them_the", uid: "BB:00:00:00" }, 900), "the_day");
  assert.equal(lam({ lenh: "huy_khoa_tam" }, 1000), "khong_khoa_tam");
});

test("lệnh hợp lệ: đổi nonce NGAY (kể cả khi quá hạn 8 s → qua_han, không làm); phanhoi ký đúng, mang nonce mới", () => {
  let { m, e } = mayMoi();
  const n0 = m.nonce!;
  const X = lenh(m, { lenh: "mo" }, "lenh1");
  let kq = xuLyLenh(m, JSON.stringify(X), 0, e(8001)); // tới lúc 0, tới lượt lúc 8001
  assert.equal(kq.lydo, "qua_han");
  assert.equal(kq.may.cuaMo, false);
  assert.notEqual(kq.may.nonce, n0);
  const ph = tin(kq.may, "phanhoi").at(-1);
  const kiem = kiemPhanHoi(K, NHA, CUA, ph);
  assert.equal(kiem.loai, "hop_le");
  assert.equal(ph.nonce_moi, kq.may.nonce);
  assert.equal(ph.id, "lenh1");
  m = kq.may;
  // phát lại đúng tin đó sau một tin khác (xóa idCuoi) → nonce_cu
  kq = xuLyLenh(
    m,
    '{"id":"rac1","lenh":"mo","nonce":"0000000000000000","ky":"' +
      "0".repeat(64) +
      '"}',
    9000,
    e(9000),
  );
  assert.equal(kq.lydo, "ky_sai");
  m = kq.may;
  kq = xuLyLenh(m, JSON.stringify(X), 9100, e(9100));
  assert.equal(kq.lydo, "nonce_cu");
  assert.equal(kq.may.cuaMo, false);
});

test("trùng id với tin vừa xét (QoS 1 gửi lại) → bỏ im lặng, không phanhoi", () => {
  let { m, e } = mayMoi();
  const X = lenh(m, { lenh: "mo" }, "lap1");
  m = xuLyLenh(m, JSON.stringify(X), 0, e(10)).may;
  m = layHang(m).may;
  const kq = xuLyLenh(m, JSON.stringify(X), 20, e(20));
  assert.equal(kq.lydo, null);
  assert.equal(kq.may.hang.length, 0);
});

test("nonce đổi lúc nối lại, và theo nhịp 60 s tính từ lần ĐỔI cuối — trangthai vì cửa mở không dời nhịp", () => {
  let { m, e } = mayMoi();
  const n0 = m.nonce!;
  m = bamExit(m, e(20_000)); // trangthai vì cửa mở / tự khóa giữ nonce
  m = troi(m, e(24_000));
  m = bamExit(m, e(45_000));
  m = troi(m, e(49_000));
  assert.equal(m.nonce, n0);
  m = troi(m, e(59_999));
  assert.equal(m.nonce, n0);
  m = troi(m, e(60_000));
  assert.notEqual(m.nonce, n0);
  const n1 = m.nonce!;
  assert.equal(tin(m, "trangthai").at(-1).nonce, n1);
  m = vuaNoi(m, e(61_000));
  assert.notEqual(m.nonce, n1);
});

test("hàng gửi tối đa 30 tin: mất mạng lâu thì bỏ tin CŨ nhất", () => {
  let { m, e } = mayMoi();
  for (let i = 0; i < 40; i++) m = quetThe(m, THE_LA, e(1000 + i * 31_000)); // không xả hàng
  assert.equal(m.hang.length, HANG_DOI_TOI_DA);
  assert.ok(m.boVi > 0);
  const stt = suKien(m).map((s) => s.stt);
  assert.ok(stt[0] > 1, "tin đầu (stt 1) đã bị bỏ");
});

test("rớt mạng lâu rồi nối lại: hàng chỉ còn MỘT trangthai, mang nonce MỚI (không gửi bù trangthai cũ mang nonce cũ)", () => {
  let { m, e } = mayMoi();
  const nTruoc = m.nonce!;
  // mất mạng 115 s (không xả hàng): cửa vẫn được dùng, nhịp 60 s vẫn đổi nonce
  m = bamExit(m, e(5_000));
  m = troi(m, e(9_000));
  m = quetThe(m, THE_DUNG, e(30_000));
  m = troi(m, e(61_000));
  m = troi(m, e(100_000));
  assert.equal(
    tin(m, "trangthai").length,
    1,
    "đang mất mạng: hàng giữ một ảnh chụp mới nhất",
  );
  m = vuaNoi(m, e(115_000));
  const tt = tin(m, "trangthai");
  assert.equal(tt.length, 1);
  assert.equal(tt[0].nonce, m.nonce);
  assert.notEqual(tt[0].nonce, nTruoc);
  assert.equal(
    m.hang.at(-1)?.kenh,
    "trangthai",
    "ảnh chụp mới nhất đi sau nhật ký",
  );
  assert.deepEqual(
    suKien(m).map((s) => s.su_kien),
    ["mo", "mo"],
    "nhật ký trong lúc mất mạng vẫn còn đủ (Exit + thẻ)",
  );
});

test("loop bận (như đang đăng ký vân tay): bỏ qua thẻ; lệnh xếp hàng tới lượt sau 8 s thì qua_han", () => {
  let { m, e } = mayMoi();
  m = datBan(m, 12, e(1000));
  m = quetThe(m, THE_DUNG, e(2000));
  assert.equal(m.cuaMo, false);
  const X = lenh(m, { lenh: "mo" });
  // chay.ts không gọi xuLyLenh khi đang bận; hết bận (13 s) mới xét tin đã tới lúc 2 s
  m = troi(m, e(13_001));
  const kq = xuLyLenh(m, JSON.stringify(X), 2000, e(13_001));
  assert.equal(kq.lydo, "qua_han");
  assert.equal(kq.may.cuaMo, false);
});
