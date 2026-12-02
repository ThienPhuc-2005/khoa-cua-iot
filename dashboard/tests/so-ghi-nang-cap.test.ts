// Nâng cấp CSDL cũ (lược đồ bản 02/10, user_version 0) lên lược đồ giai đoạn B một cách an toàn:
// giữ nguyên dữ liệu, chép bản sao lưu trước khi đổi, thêm bảng mới, chạy lại không làm gì thêm.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PHIEN_BAN_LUOC_DO, moSoGhi } from "../may-chu/so-ghi.ts";
import { thuMucTam } from "./tien-ich.ts";

/** Dựng đúng lược đồ + dữ liệu của bản cũ (so-ghi.ts trước giai đoạn B). */
function taoCsdlCu(duongDan: string) {
  const db = new DatabaseSync(duongDan);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS tin (
      id       INTEGER PRIMARY KEY,
      nha      TEXT    NOT NULL,
      cua      TEXT    NOT NULL,
      kenh     TEXT    NOT NULL CHECK (kenh IN ('nhatky', 'canhbao')),
      noi_dung TEXT    NOT NULL,
      nhan_luc INTEGER NOT NULL,
      boot INTEGER, stt INTEGER, t INTEGER, su_kien TEXT, cach TEXT, ma TEXT
    );
    CREATE INDEX IF NOT EXISTS tin_nha_luc ON tin (nha, nhan_luc);
    CREATE TABLE IF NOT EXISTS nha_ghi (nha TEXT PRIMARY KEY, tu_luc INTEGER NOT NULL);
  `);
  const ghi = db.prepare(
    `INSERT INTO tin (nha, cua, kenh, noi_dung, nhan_luc, boot, stt, t, su_kien, cach, ma)
     VALUES ('nhom3-a7f2', 'cua-chinh', ?, ?, ?, 3, ?, ?, ?, 'the', 'DE:AD:BE:EF')`,
  );
  for (let i = 1; i <= 50; i++) {
    const nd = JSON.stringify({
      boot: 3,
      stt: i,
      t: 1791006000 + i,
      su_kien: i % 5 ? "mo" : "tu_choi",
      cach: "the",
      ma: "DE:AD:BE:EF",
      lydo: "x",
      sai: 0,
    });
    ghi.run(
      i % 10 ? "nhatky" : "canhbao",
      nd,
      1791006000_000 + i * 1000,
      i,
      1791006000 + i,
      i % 5 ? "mo" : "tu_choi",
    );
  }
  db.prepare(`INSERT INTO nha_ghi VALUES ('nhom3-a7f2', 1791006000000)`).run();
  db.close(); // WAL còn dữ liệu chưa checkpoint cũng không sao: VACUUM INTO đọc bản nhất quán
}

test("CSDL cũ: giữ nguyên dữ liệu, chép .bak TRƯỚC khi đổi, thêm cột mo_phong + 6 bảng mới, user_version mới nhất", () => {
  const tm = thuMucTam("khoacua-sql-");
  try {
    const duongDan = join(tm.duLieu, "nhat-ky.sqlite");
    taoCsdlCu(duongDan);
    const so = moSoGhi(duongDan);
    assert.ok(so.saoLuu && existsSync(so.saoLuu), "phải có bản sao lưu");
    assert.match(so.saoLuu!, /nhat-ky\.sqlite\.truoc-v2\.bak$/);
    // dữ liệu cũ còn đủ, đọc bằng API cũ được
    assert.equal(so.doc("nhom3-a7f2", 1000).length, 50);
    assert.equal(so.dsNha()[0].tuLuc, 1791006000000);
    const bang = (
      so.db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`,
        )
        .all() as { name: string }[]
    ).map((b) => b.name);
    for (const b of [
      "tin",
      "nha_ghi",
      "ket_noi",
      "phanhoi",
      "lenh_gui",
      "the_nguoi",
      "bao_mat",
      "thiet_bi",
    ])
      assert.ok(bang.includes(b), b);
    const pv = so.db.prepare("PRAGMA user_version").get() as {
      user_version: number;
    };
    assert.equal(pv.user_version, PHIEN_BAN_LUOC_DO);
    const mp = so.db
      .prepare("SELECT COUNT(*) AS n FROM tin WHERE mo_phong = 0")
      .get() as { n: number };
    assert.equal(mp.n, 50, "dữ liệu cũ là dữ liệu thật (mo_phong = 0)");
    // CHECK cũ của bảng tin vẫn giữ: kênh mới không lọt vào bảng tin
    assert.throws(() =>
      so.db
        .prepare(
          `INSERT INTO tin (nha, cua, kenh, noi_dung, nhan_luc) VALUES ('a', 'b', 'trangthai', '{}', 1)`,
        )
        .run(),
    );
    // bản sao lưu là CSDL cũ nguyên vẹn
    const bak = new DatabaseSync(so.saoLuu!, { readOnly: true });
    assert.equal(
      (bak.prepare("SELECT COUNT(*) AS n FROM tin").get() as { n: number }).n,
      50,
    );
    assert.equal(
      (bak.prepare("PRAGMA user_version").get() as { user_version: number })
        .user_version,
      0,
    );
    bak.close();
    // ghi tiếp vào bảng mới được
    assert.equal(so.ghiKetNoi("nhom3-a7f2", "cua-chinh", "online", 1), true);
    so.dong();

    // mở lại: không nâng cấp lần nữa, không thêm bản sao lưu
    const so2 = moSoGhi(duongDan);
    assert.equal(so2.saoLuu, null);
    assert.equal(so2.doc("nhom3-a7f2", 1000).length, 50);
    so2.dong();
    assert.equal(
      readdirSync(tm.duLieu).filter((f) => f.includes(".bak")).length,
      1,
    );
  } finally {
    tm.don();
  }
});

test("CSDL mới tinh: tạo đủ bảng, không chép sao lưu", () => {
  const tm = thuMucTam("khoacua-sql-");
  try {
    const so = moSoGhi(join(tm.duLieu, "moi.sqlite"));
    assert.equal(so.saoLuu, null);
    assert.equal(
      so.ghi(
        "khoacua/n/c/nhatky",
        JSON.stringify({ boot: 1, stt: 1, t: null, su_kien: "mo", sai: 0 }),
        1,
      ),
      true,
    );
    so.dong();
  } finally {
    tm.don();
  }
});

test("ket_noi chỉ ghi khi ĐỔI trạng thái; lenh_gui cập nhật theo id; the_nguoi thêm / sửa / xóa", () => {
  const so = moSoGhi(":memory:");
  assert.equal(so.ghiKetNoi("n", "c", "online", 1), true);
  assert.equal(so.ghiKetNoi("n", "c", "online", 2), false); // tin giữ lại gửi lại lúc server nối lại
  assert.equal(so.ghiKetNoi("n", "c", "offline", 3), true);
  assert.equal(so.ghiKetNoi("n", "c2", "offline", 4), true);
  assert.deepEqual(
    so.docKetNoi("n", "c").map((k) => k.trangThai),
    ["offline", "online"],
  );

  const h = {
    id: "abc123",
    cua: "c",
    lenh: "mo",
    thamSo: {},
    nguoiGui: "quan_tri@127.0.0.1",
    guiLuc: 10,
    trangThai: "dang_cho",
    lydo: null,
    nhan: "chờ",
    xongLuc: null,
    tre: null,
  };
  so.ghiLenhGui("n", h);
  so.ghiLenhGui("n", { ...h, trangThai: "xong", lydo: "da_mo", xongLuc: 20 });
  const ds = so.docLenhGui("n");
  assert.equal(ds.length, 1);
  assert.equal(ds[0].trangThai, "xong");
  assert.equal(ds[0].nguoiGui, "quan_tri@127.0.0.1");

  so.luuThe("n", { loai: "the", ma: "DE:AD:BE:EF", ten: "Lan", ghiChu: "" }, 1);
  so.luuThe(
    "n",
    { loai: "the", ma: "DE:AD:BE:EF", ten: "Lan (sửa)", ghiChu: "phòng 2" },
    2,
  );
  so.luuThe("n", { loai: "van_tay", ma: "3", ten: "Minh", ghiChu: "" }, 3);
  assert.deepEqual(
    so.dsThe("n").map((t) => [t.loai, t.ma, t.ten]),
    [
      ["the", "DE:AD:BE:EF", "Lan (sửa)"],
      ["van_tay", "3", "Minh"],
    ],
  );
  assert.equal(so.xoaThe("n", "van_tay", "3"), true);
  assert.equal(so.xoaThe("n", "van_tay", "3"), false);
  so.dong();
});

test("v1 -> v2: thêm bảng thiet_bi (khóa ngoại tới nha_ghi), giữ dữ liệu; thu hồi / khôi phục; đồng bộ cấu hình giữ trạng thái", () => {
  const tm = thuMucTam("khoacua-sql-");
  try {
    const duongDan = join(tm.duLieu, "nhat-ky.sqlite");
    taoCsdlCu(duongDan);
    // giả lập CSDL v1: mở bằng bản hiện tại rồi hạ về v1 bằng cách bỏ thiet_bi
    const a = moSoGhi(duongDan);
    a.db.exec("DROP TABLE thiet_bi; PRAGMA user_version = 1");
    a.dong();
    const so = moSoGhi(duongDan);
    assert.match(so.saoLuu!, /truoc-v2\.bak/);
    assert.equal(so.doc("nhom3-a7f2", 1000).length, 50);
    const fk = so.db.prepare("PRAGMA foreign_key_list(thiet_bi)").all() as {
      table: string;
      from: string;
    }[];
    assert.deepEqual(
      fk.map((k) => [k.table, k.from]),
      [["nha_ghi", "nha"]],
    );
    // khóa ngoại có hiệu lực: nhà chưa có trong nha_ghi thì không thêm được thiết bị
    assert.throws(() =>
      so.db
        .prepare(
          "INSERT INTO thiet_bi (nha, cua, dang_ky_luc) VALUES ('nha-la', 'x', 1)",
        )
        .run(),
    );
    so.dongBoThietBi(
      "nhom3-a7f2",
      [
        { id: "cua-chinh", ten: "Cửa chính" },
        { id: "cua-gia", ten: "Giả" },
      ],
      100,
    );
    assert.deepEqual(
      so.dsThietBi("nhom3-a7f2").map((t) => [t.cua, t.trangThai]),
      [
        ["cua-chinh", "hoat_dong"],
        ["cua-gia", "hoat_dong"],
      ],
    );
    assert.equal(
      so.doiTrangThaiThietBi(
        "nhom3-a7f2",
        "cua-gia",
        "thu_hoi",
        200,
        "mất thiết bị",
      ),
      true,
    );
    assert.equal(
      so.doiTrangThaiThietBi("nhom3-a7f2", "khong-co", "thu_hoi", 200),
      false,
    );
    // đồng bộ lại cấu hình (đổi tên) KHÔNG gỡ trạng thái thu hồi
    so.dongBoThietBi("nhom3-a7f2", [{ id: "cua-gia", ten: "Giả 2" }], 300);
    const gia = so.dsThietBi("nhom3-a7f2").find((t) => t.cua === "cua-gia")!;
    assert.deepEqual(
      [gia.ten, gia.trangThai, gia.thuHoiLuc, gia.lyDo, gia.dangKyLuc],
      ["Giả 2", "thu_hoi", 200, "mất thiết bị", 100],
    );
    assert.equal(
      so.doiTrangThaiThietBi("nhom3-a7f2", "cua-gia", "hoat_dong", 400),
      true,
    );
    const gia2 = so.dsThietBi("nhom3-a7f2").find((t) => t.cua === "cua-gia")!;
    assert.deepEqual(
      [gia2.trangThai, gia2.thuHoiLuc, gia2.lyDo],
      ["hoat_dong", null, null],
    );
    so.dong();
  } finally {
    tm.don();
  }
});
