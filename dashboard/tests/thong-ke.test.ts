// Thống kê bằng SQL thật (may-chu/thong-ke.ts) trên CSDL tạm + script dữ liệu mẫu (sinh-du-lieu-mau.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { moSoGhi, type SoGhi } from "../may-chu/so-ghi.ts";
import { CUA_MAU, sinhDuLieuMau } from "../may-chu/sinh-du-lieu-mau.ts";
import {
  batThuongTheoGio,
  giayDauNgayVN,
  khoangNgay,
  ngayVN,
  thongKe,
} from "../may-chu/thong-ke.ts";

const NHA = "nhom3-a7f2";
const luc = (ngay: string, gio: number) =>
  giayDauNgayVN(ngay) + Math.round(gio * 3600);

function ghi(
  so: SoGhi,
  cua: string,
  ngay: string,
  gio: number,
  suKien: string,
  them: Record<string, unknown> = {},
  kenh = "nhatky",
) {
  const t = luc(ngay, gio);
  so.ghi(
    `khoacua/${NHA}/${cua}/${kenh}`,
    JSON.stringify({
      boot: 1,
      stt: Math.floor(Math.random() * 1e6) + 1,
      t,
      su_kien: suKien,
      lydo: "x",
      sai: 0,
      ...them,
    }),
    t * 1000 + 300,
  );
}

function duLieu() {
  const so = moSoGhi(":memory:");
  const mo = (
    ngay: string,
    gio: number,
    cach: string,
    ma?: string,
    lydo = "x",
  ) =>
    ghi(so, "cua-chinh", ngay, gio, "mo", {
      cach,
      ...(ma ? { ma } : {}),
      lydo,
    });
  mo("2026-10-05", 7 + 10 / 60, "the", "DE:AD:BE:EF");
  mo("2026-10-05", 7 + 40 / 60, "the", "DE:AD:BE:EF");
  mo("2026-10-05", 18, "the", "DE:AD:BE:EF");
  mo("2026-10-05", 7 + 20 / 60, "van_tay", "3");
  mo("2026-10-05", 7.5, "nut");
  mo("2026-10-05", 12, "tu_xa", "a1b2c3");
  mo("2026-10-05", 19, "van_tay", "3", "Hai lop: the DE:AD:BE:EF + van tay 3");
  mo("2026-10-06", 23.5, "the", "DE:AD:BE:EF"); // ngoài giờ
  mo("2026-10-07", 4.5, "van_tay", "3"); // ngoài giờ
  // t = null → dùng giờ nhận (nhan_luc)
  so.ghi(
    `khoacua/${NHA}/cua-chinh/nhatky`,
    JSON.stringify({
      boot: 1,
      stt: 999,
      t: null,
      su_kien: "mo",
      cach: "nut",
      lydo: "x",
      sai: 0,
    }),
    luc("2026-10-07", 8) * 1000,
  );
  for (let i = 0; i < 3; i++)
    ghi(so, "cua-chinh", "2026-10-05", 10 + i / 60, "tu_choi", {
      cach: "the",
      ma: "12:34:56:78",
    });
  ghi(so, "cua-chinh", "2026-10-05", 11, "tu_choi", {
    cach: "van_tay",
    ma: "0",
  });
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 5; i++)
      ghi(so, "cua-chinh", "2026-10-06", 2 + k / 12 + i / 3600, "tu_choi", {
        cach: "the",
        ma: "AA:AA:AA:AA",
      });
    ghi(so, "cua-chinh", "2026-10-06", 2 + k / 12 + 6 / 3600, "khoa_tam", {
      cach: "the",
      ma: "AA:AA:AA:AA",
      sai: 5,
    });
    // bản sao canhbao: KHÔNG được đếm lần hai
    ghi(
      so,
      "cua-chinh",
      "2026-10-06",
      2 + k / 12 + 6 / 3600,
      "khoa_tam",
      { cach: "the", ma: "AA:AA:AA:AA", sai: 5 },
      "canhbao",
    );
  }
  mo("2026-10-04", 9, "the", "DE:AD:BE:EF"); // ngoài khoảng
  ghi(so, "cua-sau", "2026-10-05", 9, "mo", { cach: "the", ma: "11:22:33:44" }); // cửa khác
  so.luuThe(NHA, { loai: "the", ma: "DE:AD:BE:EF", ten: "Lan", ghiChu: "" }, 1);
  so.ghiKetNoi(NHA, "cua-chinh", "online", luc("2026-10-05", 0) * 1000);
  so.ghiKetNoi(NHA, "cua-chinh", "offline", luc("2026-10-06", 0) * 1000);
  so.ghiKetNoi(NHA, "cua-chinh", "online", luc("2026-10-06", 6) * 1000);
  return so;
}

const THAM_SO = {
  nha: NHA,
  cua: "cua-chinh",
  tu: "2026-10-05",
  den: "2026-10-07",
  bayGioMs: luc("2026-10-08", 0) * 1000,
};

test("đếm theo giờ / ngày / cách mở (the, van_tay, exit, web, hai_lop); chỉ kenh nhatky; giờ +7; t null dùng giờ nhận", () => {
  const so = duLieu();
  const tk = thongKe(so.db, THAM_SO);
  assert.equal(tk.tong.mo, 10);
  assert.equal(tk.tong.khoaTam, 3, "canhbao là bản sao, không đếm hai lần");
  assert.equal(tk.tong.tuChoi, 19);
  assert.equal(tk.theoGio[7], 4);
  assert.equal(tk.theoGio[8], 1, "t null → giờ nhận 08:00");
  assert.equal(tk.theoGio[23], 1);
  assert.equal(tk.theoGio[4], 1);
  assert.deepEqual(
    tk.theoNgay.map((n) => [n.ngay, n.mo, n.tuChoi, n.khoaTam]),
    [
      ["2026-10-05", 7, 4, 0],
      ["2026-10-06", 1, 15, 3],
      ["2026-10-07", 2, 0, 0],
    ],
  );
  const cach = Object.fromEntries(tk.theoCach.map((c) => [c.cach, c.soLuot]));
  assert.deepEqual(cach, { the: 4, van_tay: 2, exit: 2, web: 1, hai_lop: 1 });
  assert.equal(tk.moPhong, 0);
  so.dong();
});

test("top thẻ / người có tên, thẻ lạ lặp lại, mở ngoài giờ, tỷ lệ từ chối, tỷ lệ online từ bảng ket_noi", () => {
  const so = duLieu();
  const tk = thongKe(so.db, THAM_SO);
  assert.deepEqual(tk.topThe[0], {
    loai: "the",
    ma: "DE:AD:BE:EF",
    ten: "Lan",
    soLuot: 4,
    lanCuoi: luc("2026-10-06", 23.5),
  });
  assert.equal(tk.topThe[1].ma, "3");
  assert.equal(tk.topThe[1].soLuot, 3);
  assert.deepEqual(
    tk.theLa.map((t) => [t.ma, t.soLan]),
    [
      ["AA:AA:AA:AA", 15],
      ["12:34:56:78", 3],
    ],
  );
  assert.equal(tk.ngoaiGio.soLuot, 2);
  assert.ok(Math.abs(tk.tong.tyLeTuChoi! - 19 / 26) < 1e-9);
  assert.equal(tk.online.length, 1);
  assert.ok(
    Math.abs(tk.online[0].tyLe! - 66 / 72) < 1e-9,
    String(tk.online[0].tyLe),
  );
  so.dong();
});

test("nhận xét theo luật: giờ cao điểm, ngoài giờ, thẻ lạ, khóa tạm nhiều trong ngày, từ chối cao, online < 95%", () => {
  const so = duLieu();
  const nx = thongKe(so.db, THAM_SO).nhanXet;
  const theo = (tieuDe: string) => nx.find((n) => n.tieuDe.startsWith(tieuDe));
  assert.match(theo("Giờ cao điểm")!.chiTiet, /^7 h–8 h: 4 lượt mở \(40%/);
  assert.equal(theo("Mở cửa ngoài giờ")!.muc, "canh_bao");
  assert.equal(theo("Thẻ lạ AA:AA:AA:AA")!.muc, "canh_bao");
  assert.ok(theo("Thẻ lạ 12:34:56:78"));
  // Ngày dạng dd/mm như phần còn lại của trang (thêm /yyyy khi khác năm hiện tại)
  assert.match(theo("Nhiều lần khóa tạm")!.chiTiet, /06\/10(\/2026)? có 3 lần/);
  // Số kiểu Việt Nam (dấu phẩy thập phân), tên cách mở có dấu — không lộ mã thô
  const tc = theo("Tỷ lệ từ chối")!.chiTiet;
  assert.match(tc, /^73,1% số lần quẹt/, tc);
  const ng = theo("Mở cửa ngoài giờ")!.chiTiet;
  assert.doesNotMatch(
    ng,
    /\bbằng (the|van_tay|nut|tu_xa)\b|\d{4}-\d\d-\d\d/,
    ng,
  );
  assert.equal(theo("Tỷ lệ từ chối")!.muc, "canh_bao");
  assert.equal(theo("Thời gian online")!.muc, "chu_y");
  assert.equal(
    theo("Ít dữ liệu"),
    undefined,
    "29 lượt mở + từ chối (≥ 20) thì không báo ít dữ liệu",
  );
});

test("lọc theo cửa / khoảng ngày; tham số ngày sai bị từ chối", () => {
  const so = duLieu();
  assert.equal(
    thongKe(so.db, { ...THAM_SO, cua: null }).tong.mo,
    11,
    "gồm cả cua-sau",
  );
  assert.equal(
    thongKe(so.db, { ...THAM_SO, tu: "2026-10-04" }).tong.mo,
    11,
    "gồm ngày 04",
  );
  assert.equal(typeof khoangNgay("2026-13-01", null, Date.now()), "string");
  assert.equal(
    typeof khoangNgay("2026-02-31", "2026-03-01", Date.now()),
    "string",
  );
  assert.equal(
    typeof khoangNgay("2026-10-07", "2026-10-05", Date.now()),
    "string",
  );
  assert.equal(
    typeof khoangNgay("2024-01-01", "2026-01-01", Date.now()),
    "string",
  );
  assert.throws(() => thongKe(so.db, { ...THAM_SO, den: "hom-nay" }));
  // mặc định: 28 ngày tới hôm nay (giờ VN)
  const md = khoangNgay(null, null, luc("2026-10-12", 23.9) * 1000);
  assert.ok(
    typeof md !== "string" && md.den === "2026-10-12" && md.tu === "2026-09-15",
  );
  assert.equal(ngayVN(luc("2026-10-12", 23.99)), "2026-10-12");
  so.dong();
});

test("dữ liệu mẫu: gắn mo_phong, chạy lại KHÔNG nhân đôi, không lẫn vào lịch sử thật; thống kê gắn cờ mô phỏng và có nhận xét", () => {
  const so = moSoGhi(":memory:");
  const bayGioMs = luc("2026-10-12", 21) * 1000;
  const kq1 = sinhDuLieuMau(so, { nha: NHA, soNgay: 28, bayGioMs });
  const kq2 = sinhDuLieuMau(so, { nha: NHA, soNgay: 28, bayGioMs });
  assert.ok(kq1.suKien > 250, `${kq1.suKien} sự kiện`);
  assert.equal(kq2.suKien, kq1.suKien);
  assert.ok(kq2.daXoa > 0);
  const dem = (sql: string) => (so.db.prepare(sql).get() as { n: number }).n;
  assert.equal(
    dem(
      `SELECT COUNT(*) AS n FROM tin WHERE cua = '${CUA_MAU}' AND kenh = 'nhatky'`,
    ),
    kq1.suKien,
  );
  assert.equal(
    dem(
      `SELECT COUNT(*) AS n FROM tin WHERE cua = '${CUA_MAU}' AND mo_phong = 0`,
    ),
    0,
  );
  assert.equal(
    so.doc(NHA, 5000).length,
    0,
    "lịch sử thật không có dòng mô phỏng",
  );
  assert.ok(so.doc(NHA, 5000, { moPhong: true }).length > 0);

  const tk = thongKe(so.db, { nha: NHA, cua: CUA_MAU, bayGioMs });
  assert.equal(tk.theoNgay.length, 28);
  assert.ok(tk.moPhong > 0);
  assert.ok(tk.tong.mo > 180, `${tk.tong.mo} lượt mở`);
  assert.ok(tk.tong.khoaTam >= 3);
  assert.ok(tk.ngoaiGio.soLuot > 0);
  assert.ok(tk.online[0].tyLe! < 1 && tk.online[0].tyLe! > 0.9);
  assert.ok(tk.topThe[0].ten?.endsWith("(mẫu)"));
  assert.ok(tk.theoCach.some((c) => c.cach === "hai_lop"));
  const tieuDe = tk.nhanXet.map((n) => n.tieuDe);
  for (const t of [
    "Có dữ liệu mô phỏng",
    "Giờ cao điểm",
    "Nhiều lần khóa tạm trong một ngày",
    "Mở cửa ngoài giờ (23 h – 5 h)",
  ])
    assert.ok(tieuDe.includes(t), t);
  assert.deepEqual(tk.cuaCoDuLieu, [
    { cua: CUA_MAU, moPhong: true, soTin: kq1.suKien },
  ]);
  so.dong();
});

test("dữ liệu mô phỏng KHÔNG trộn vào thống kê cả nhà: mặc định chỉ dữ liệu thật; mo_phong = true mới gộp; xem riêng cửa mẫu thì tự gộp", () => {
  const so = duLieu();
  const ca = { ...THAM_SO, cua: null };
  const truoc = thongKe(so.db, ca);
  sinhDuLieuMau(so, { nha: NHA, soNgay: 28, bayGioMs: THAM_SO.bayGioMs });
  const sau = thongKe(so.db, ca);
  assert.equal(sau.gomMoPhong, false);
  assert.deepEqual(
    sau.tong,
    truoc.tong,
    "số liệu thật không đổi khi có thêm dữ liệu mẫu",
  );
  assert.deepEqual(sau.theLa, truoc.theLa);
  assert.deepEqual(sau.online, truoc.online, "ket_noi mô phỏng không tính");
  assert.equal(sau.moPhong, 0);
  assert.ok(sau.moPhongDaBo > 0);
  const tieuDe = sau.nhanXet.map((n) => n.tieuDe);
  assert.ok(tieuDe.includes("Đã bỏ dữ liệu mô phỏng"));
  assert.ok(!tieuDe.includes("Có dữ liệu mô phỏng"));
  assert.ok(
    !tieuDe.some((t) => t.includes(CUA_MAU)),
    "không có nhận xét nào về cửa mẫu",
  );

  const gop = thongKe(so.db, { ...ca, moPhong: true });
  assert.equal(gop.gomMoPhong, true);
  assert.ok(gop.tong.mo > truoc.tong.mo);
  assert.equal(gop.moPhongDaBo, 0);
  assert.ok(gop.nhanXet.some((n) => n.tieuDe === "Có dữ liệu mô phỏng"));

  const rieng = thongKe(so.db, { ...THAM_SO, cua: CUA_MAU });
  assert.equal(rieng.gomMoPhong, true, "cửa chỉ có dữ liệu mô phỏng: tự gộp");
  assert.ok(rieng.tong.mo > 0);
  const that = thongKe(so.db, THAM_SO);
  assert.equal(that.gomMoPhong, false);
  assert.deepEqual(that.tong, thongKe(duLieu().db, THAM_SO).tong);
  so.dong();
});

test("khung giờ bất thường (điểm z): 14 ngày mỗi sáng 1–2 lượt mở; một đêm 2 h có 6 lượt từ chối -> cảnh báo, ngày thường không bị gắn", () => {
  const so = moSoGhi(":memory:");
  const ngay = (i: number) => ngayVN(giayDauNgayVN("2026-09-28") + i * 86400);
  for (let i = 0; i < 14; i++) {
    ghi(so, "cua-chinh", ngay(i), 7.2, "mo", {
      cach: "the",
      ma: "DE:AD:BE:EF",
    });
    if (i % 2) ghi(so, "cua-chinh", ngay(i), 7.6, "mo", { cach: "nut" });
  }
  for (let k = 0; k < 6; k++)
    ghi(so, "cua-chinh", ngay(9), 2 + k / 60, "tu_choi", {
      cach: "the",
      ma: "AA:BB:CC:DD",
    });
  const tk = thongKe(so.db, {
    nha: NHA,
    tu: ngay(0),
    den: ngay(13),
    bayGioMs: (giayDauNgayVN(ngay(13)) + 86399) * 1000,
  });
  assert.equal(tk.batThuong.length, 1);
  const b = tk.batThuong[0];
  assert.deepEqual(
    [b.ngay, b.gio, b.chiSo, b.soLuot],
    [ngay(9), 2, "tu_choi", 6],
  );
  assert.equal(b.trungBinh, 0);
  assert.equal(b.doLechChuan, 0.5);
  assert.ok(Math.abs(b.z - 12) < 1e-9, String(b.z)); // leave-one-out với sàn Poisson 0.5: (6 - 0) / 0.5 = 12
  const nx = tk.nhanXet.find((n) =>
    n.tieuDe.startsWith("Khung giờ bất thường"),
  )!;
  assert.equal(nx.muc, "canh_bao");
  assert.match(nx.chiTiet, /2 h–3 h: 6 lượt từ chối/);
  assert.ok(tk.sql.theoNgayGio.includes("GROUP BY ngay, gio"));
  // dưới 7 ngày: không xét (trung bình theo khung giờ chưa có nghĩa)
  assert.deepEqual(
    batThuongTheoGio(
      ["2026-10-01", "2026-10-02"],
      [{ ngay: "2026-10-01", gio: 2, mo: 0, tu_choi: 9 }],
    ),
    [],
  );
  // 7 ngày (nút 7d): leave-one-out vẫn bắt được đột biến 6 lượt lúc 2h (trước đây √6 = 2.45 < 3 không bao giờ báo)
  const ngay7 = Array.from({ length: 7 }, (_, i) => ngay(i));
  const bt7 = batThuongTheoGio(ngay7, [
    { ngay: ngay7[6], gio: 2, mo: 0, tu_choi: 6 },
    // giờ cao điểm đều 2 lượt/ngày, một ngày 4 lượt: sàn Poisson √2 ≈ 1.41 → z ≈ 1.41 < 3 (không báo giả)
    ...ngay7.map((ng, idx) => ({
      ngay: ng,
      gio: 7,
      mo: idx === 6 ? 4 : 2,
      tu_choi: 0,
    })),
  ]);
  assert.equal(bt7.length, 1);
  assert.equal(bt7[0].gio, 2);
  assert.equal(bt7[0].z, 12);
  // 14 ngày có 2 đêm cùng bị tấn công 6 lượt lúc 2h: cả 2 đêm đều bị bắt
  const ngay14 = Array.from({ length: 14 }, (_, i) => ngay(i));
  const bt2Dem = batThuongTheoGio(ngay14, [
    { ngay: ngay14[4], gio: 2, mo: 0, tu_choi: 6 },
    { ngay: ngay14[10], gio: 2, mo: 0, tu_choi: 6 },
  ]);
  assert.equal(bt2Dem.length, 2);
  assert.ok(bt2Dem.every((x) => x.z >= 3));
  so.dong();
});

test("tyLeTuChoi bỏ qua tu_choi từ lệnh tu_xa; SQL.online không kéo dài online ảo cho mô phỏng đã dừng hay server tắt", () => {
  const so = moSoGhi(":memory:");
  // 4 mở bằng thẻ + 1 từ chối bằng thẻ + 3 từ chối từ lệnh tu_xa (đăng ký vân tay lỗi)
  for (let i = 0; i < 4; i++)
    ghi(so, "cua-chinh", "2026-10-05", 8 + i * 0.1, "mo", {
      cach: "the",
      ma: "DE:AD:BE:EF",
    });
  ghi(so, "cua-chinh", "2026-10-05", 9, "tu_choi", {
    cach: "the",
    ma: "AA:BB:CC:DD",
  });
  for (let i = 0; i < 3; i++)
    ghi(so, "cua-chinh", "2026-10-05", 10 + i * 0.1, "tu_choi", {
      cach: "tu_xa",
      lydo: "Dang ky van tay that bai",
    });
  // Cửa thật online ngày 05/10 rồi server tắt mất 30 ngày không có offline
  so.ghiKetNoi(NHA, "cua-chinh", "online", luc("2026-10-05", 0) * 1000);
  const tkThat = thongKe(so.db, {
    nha: NHA,
    cua: "cua-chinh",
    tu: "2026-10-05",
    den: "2026-11-04",
    bayGioMs: luc("2026-11-05", 0) * 1000,
  });
  assert.equal(tkThat.tong.tuChoi, 4, "tổng số sự kiện từ chối vẫn đủ 4");
  assert.ok(
    Math.abs(tkThat.tong.tyLeTuChoi! - 1 / 5) < 1e-9,
    `tyLeTuChoi chỉ tính thẻ/vân tay: 1/5 = 0.2, nhận ${tkThat.tong.tyLeTuChoi}`,
  );
  assert.ok(
    tkThat.online[0].quanSatGiay <= 40 * 3600,
    `không tính 30 ngày im lặng thành online: ${tkThat.online[0].quanSatGiay}s`,
  );

  // Cửa mô phỏng sinh ngày 12/10, xem lại 50 ngày sau (02/12) trong cửa sổ 90d và 7d
  const ngaySinhMs = luc("2026-10-12", 21) * 1000;
  sinhDuLieuMau(so, { nha: NHA, soNgay: 28, bayGioMs: ngaySinhMs });
  const sau50NgayMs = luc("2026-12-02", 12) * 1000;
  const tk90 = thongKe(so.db, {
    nha: NHA,
    cua: CUA_MAU,
    tu: "2026-09-04",
    den: "2026-12-02",
    bayGioMs: sau50NgayMs,
  });
  assert.ok(
    tk90.online[0].quanSatGiay <= 29 * 86400,
    `cua-mau chỉ quan sát ~28 ngày, không thành 78 ngày: ${tk90.online[0].quanSatGiay}s`,
  );
  const tk7Sau = thongKe(so.db, {
    nha: NHA,
    cua: CUA_MAU,
    tu: "2026-11-26",
    den: "2026-12-02",
    bayGioMs: sau50NgayMs,
  });
  assert.equal(
    tk7Sau.online[0]?.tyLe ?? null,
    null,
    "7 ngày sau khi mô phỏng đã dừng 50 ngày không báo 100% online ảo",
  );
  so.dong();
});
