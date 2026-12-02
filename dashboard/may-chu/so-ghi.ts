// Sổ ghi nhật ký trên máy (SQLite có sẵn trong Node ≥ 22.5, không cần thư viện native).
// Chỉ lo cất / đọc / xóa — không đụng mạng, nên test chạy với ":memory:".
// Lưu NGUYÊN VĂN tin (topic + nội dung + giờ nhận): dashboard phát lại qua đúng hàm `xuLy` như tin
// sống, nên luật gộp cảnh báo / phát hiện thiếu tin chỉ nằm một chỗ (src/lib/kho.ts).
//
// Lược đồ (PRAGMA user_version):
//   v0  (bản đầu, 02/10): tin (CHECK kenh IN nhatky/canhbao), nha_ghi.
//   v1  (giai đoạn B): + cột tin.mo_phong (dữ liệu mô phỏng do sinh-du-lieu-mau.ts ghi);
//       + ket_noi (chỉ ghi khi online/offline ĐỔI — để tính tỷ lệ online), phanhoi (mọi phanhoi kèm kết
//       quả kiểm chữ ký), lenh_gui (ai gửi lệnh gì, lúc nào, kết quả), the_nguoi (UID thẻ / ID vân tay →
//       tên người), bao_mat (cảnh báo bảo mật của bộ lệnh).
//   Giữ nguyên CHECK cũ của bảng tin (không dựng lại bảng): kênh mới đi vào bảng mới.
//   v2  (vòng sửa 2): + thiet_bi — danh sách thiết bị (cửa) đã đăng ký và trạng thái hoat_dong / thu_hoi (nút "Thu hồi"
//       ở tab Cài đặt). Khóa ngoại thiet_bi.nha -> nha_ghi.nha (PRAGMA foreign_keys = ON). Các bảng cũ KHÔNG thêm khóa
//       ngoại: SQLite phải dựng lại bảng mới thêm được, và các bảng nhật ký / phanhoi cố ý giữ cả tin của cửa lạ hay
//       lệnh không do server này gửi (bằng chứng tấn công) — quan hệ của chúng là quan hệ logic qua (nha, cua) và id_lenh.
// Nâng cấp an toàn: CSDL cũ có dữ liệu thì chép một bản `<file>.truoc-v1.bak` (VACUUM INTO — bản chụp nhất
// quán, gồm cả phần còn trong WAL) TRƯỚC khi đổi gì, rồi đổi trong một giao dịch BEGIN IMMEDIATE.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  SuKienSchema,
  noiDungSoSanh,
  tachTopic,
  type SuKien,
} from "../src/lib/hop-dong.ts";

export const MA_NHA_HOP_LE = /^[a-z0-9-]{1,40}$/i; // khớp FormCaiDat của dashboard
export const PHIEN_BAN_LUOC_DO = 2;

export type TinDaGhi = { topic: string; noiDung: string; nhanLuc: number };

export type SoGhi = ReturnType<typeof moSoGhi>;

export type HangLenhGui = {
  id: string;
  cua: string;
  lenh: string;
  thamSo: Record<string, unknown>;
  nguoiGui: string;
  guiLuc: number;
  trangThai: string;
  lydo: string | null;
  nhan: string;
  xongLuc: number | null;
  tre: { lydo: string; sauGiay: number } | null;
};

export type LoaiThe = "the" | "van_tay";
export type TrangThaiThietBi = "hoat_dong" | "thu_hoi";
export type HangThietBi = {
  cua: string;
  ten: string;
  trangThai: TrangThaiThietBi;
  dangKyLuc: number;
  thuHoiLuc: number | null;
  lyDo: string | null;
};
export type HangThe = {
  loai: LoaiThe;
  ma: string;
  ten: string;
  ghiChu: string;
  capNhat: number;
};

const coCot = (db: DatabaseSync, bang: string, cot: string) =>
  (db.prepare(`PRAGMA table_info(${bang})`).all() as { name: string }[]).some(
    (c) => c.name === cot,
  );
const coBang = (db: DatabaseSync, bang: string) =>
  db
    .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(bang) !== undefined;

/** Nâng lược đồ lên PHIEN_BAN_LUOC_DO. Trả đường dẫn bản sao lưu nếu có chép. */
function nangCap(db: DatabaseSync, duongDan: string): string | null {
  const phienBan = () =>
    (db.prepare("PRAGMA user_version").get() as { user_version: number })
      .user_version;
  if (phienBan() >= PHIEN_BAN_LUOC_DO) return null;

  let saoLuu: string | null = null;
  const laFile = duongDan !== ":memory:" && duongDan !== "";
  if (laFile && coBang(db, "tin")) {
    const n = (
      db.prepare("SELECT COUNT(*) AS n FROM tin").get() as { n: number }
    ).n;
    if (n > 0) {
      saoLuu = `${duongDan}.truoc-v${PHIEN_BAN_LUOC_DO}.bak`;
      if (existsSync(saoLuu)) saoLuu = `${saoLuu}.${Date.now()}`;
      db.prepare("VACUUM INTO ?").run(saoLuu);
    }
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    if (phienBan() < 1) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS tin (
          id       INTEGER PRIMARY KEY,
          nha      TEXT    NOT NULL,
          cua      TEXT    NOT NULL,
          kenh     TEXT    NOT NULL CHECK (kenh IN ('nhatky', 'canhbao')),
          noi_dung TEXT    NOT NULL,
          nhan_luc INTEGER NOT NULL,           -- ms, giờ máy ghi nhận
          -- tách sẵn vài trường để truy vấn khi viết báo cáo (đếm lượt mở theo ngày, thẻ lạ...)
          boot INTEGER, stt INTEGER, t INTEGER, su_kien TEXT, cach TEXT, ma TEXT
        );
        CREATE INDEX IF NOT EXISTS tin_nha_luc ON tin (nha, nhan_luc);
        CREATE TABLE IF NOT EXISTS nha_ghi (
          nha    TEXT    PRIMARY KEY,
          tu_luc INTEGER NOT NULL              -- ms, bắt đầu ghi nhà này từ lúc nào
        );
      `);
      if (!coCot(db, "tin", "mo_phong"))
        db.exec(
          "ALTER TABLE tin ADD COLUMN mo_phong INTEGER NOT NULL DEFAULT 0",
        );
      db.exec(`
        CREATE INDEX IF NOT EXISTS tin_cua_kenh ON tin (nha, cua, kenh);
        CREATE TABLE IF NOT EXISTS ket_noi (
          id         INTEGER PRIMARY KEY,
          nha        TEXT    NOT NULL,
          cua        TEXT    NOT NULL,
          trang_thai TEXT    NOT NULL CHECK (trang_thai IN ('online', 'offline')),
          luc        INTEGER NOT NULL,         -- ms, giờ máy chủ nhận
          mo_phong   INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS ket_noi_cua_luc ON ket_noi (nha, cua, luc);
        CREATE TABLE IF NOT EXISTS phanhoi (
          id        INTEGER PRIMARY KEY,
          nha       TEXT    NOT NULL,
          cua       TEXT    NOT NULL,
          id_lenh   TEXT,
          ok        INTEGER,
          lydo      TEXT,
          nonce_moi TEXT,
          kiem      TEXT    NOT NULL,          -- hop_le | ky_sai | sai_dinh_dang | v1 | loi_khoa
          noi_dung  TEXT    NOT NULL,
          nhan_luc  INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS phanhoi_luc ON phanhoi (nha, nhan_luc);
        CREATE TABLE IF NOT EXISTS lenh_gui (
          id        TEXT    PRIMARY KEY,       -- id lệnh v2 (16 hex, không bao giờ dùng lại)
          nha       TEXT    NOT NULL,
          cua       TEXT    NOT NULL,
          lenh      TEXT    NOT NULL,
          tham_so   TEXT    NOT NULL,          -- JSON
          nguoi_gui TEXT    NOT NULL,
          gui_luc   INTEGER NOT NULL,          -- ms
          ket_qua   TEXT    NOT NULL,          -- dang_cho | xong | khong_lam | chet | het_gio | loi_gui
          lydo      TEXT,
          nhan      TEXT,
          xong_luc  INTEGER,
          tre       TEXT                       -- JSON {lydo, sauGiay}: phanhoi tới sau khi hết giờ chờ
        );
        CREATE INDEX IF NOT EXISTS lenh_gui_luc ON lenh_gui (nha, gui_luc);
        CREATE TABLE IF NOT EXISTS the_nguoi (
          nha      TEXT    NOT NULL,
          loai     TEXT    NOT NULL CHECK (loai IN ('the', 'van_tay')),
          ma       TEXT    NOT NULL,           -- UID "DE:AD:BE:EF" hoặc ID vân tay "3" (như cột tin.ma)
          ten      TEXT    NOT NULL,
          ghi_chu  TEXT    NOT NULL DEFAULT '',
          cap_nhat INTEGER NOT NULL,
          PRIMARY KEY (nha, loai, ma)
        );
        CREATE TABLE IF NOT EXISTS bao_mat (
          id       INTEGER PRIMARY KEY,
          nha      TEXT    NOT NULL,
          cua      TEXT    NOT NULL,
          loai     TEXT    NOT NULL,
          muc      TEXT    NOT NULL,           -- thong_tin | canh_bao
          nhan     TEXT    NOT NULL,
          chi_tiet TEXT    NOT NULL,           -- JSON
          luc      INTEGER NOT NULL            -- ms
        );
        CREATE INDEX IF NOT EXISTS bao_mat_luc ON bao_mat (nha, luc);
      `);
      db.exec("PRAGMA user_version = 1");
    }
    if (phienBan() < 2) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS thiet_bi (
          nha         TEXT    NOT NULL REFERENCES nha_ghi (nha) ON UPDATE CASCADE ON DELETE CASCADE,
          cua         TEXT    NOT NULL,
          ten         TEXT    NOT NULL DEFAULT '',
          trang_thai  TEXT    NOT NULL DEFAULT 'hoat_dong' CHECK (trang_thai IN ('hoat_dong', 'thu_hoi')),
          dang_ky_luc INTEGER NOT NULL,        -- ms, lần đầu thấy cửa trong cấu hình
          thu_hoi_luc INTEGER,                 -- ms, null khi đang hoạt động
          ly_do       TEXT,                    -- lý do thu hồi (người quản trị ghi)
          PRIMARY KEY (nha, cua)
        );
      `);
      db.exec("PRAGMA user_version = 2");
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return saoLuu;
}

export function moSoGhi(duongDan: string) {
  const db = new DatabaseSync(duongDan);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;");
  const saoLuu = nangCap(db, duongDan);
  db.exec("PRAGMA foreign_keys = ON"); // thiet_bi.nha -> nha_ghi.nha
  const lenhThemThietBi = db.prepare(`
    INSERT INTO thiet_bi (nha, cua, ten, dang_ky_luc) VALUES (?, ?, ?, ?)
    ON CONFLICT (nha, cua) DO UPDATE SET ten = excluded.ten`);
  const lenhDsThietBi = db.prepare(`
    SELECT cua, ten, trang_thai, dang_ky_luc, thu_hoi_luc, ly_do FROM thiet_bi WHERE nha = ? ORDER BY cua`);
  const lenhDoiThietBi = db.prepare(`
    UPDATE thiet_bi SET trang_thai = ?, thu_hoi_luc = ?, ly_do = ? WHERE nha = ? AND cua = ?`);

  const lenhGhi = db.prepare(`
    INSERT INTO tin (nha, cua, kenh, noi_dung, nhan_luc, boot, stt, t, su_kien, cach, ma, mo_phong)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const lenhTimSuKien = db.prepare(`
    SELECT noi_dung FROM tin
    WHERE nha = ? AND cua = ? AND kenh = ? AND boot = ? AND stt = ? AND nhan_luc >= ? AND mo_phong = 0`);
  const lenhDoc = db.prepare(`
    SELECT kenh, cua, noi_dung, nhan_luc FROM tin
    WHERE nha = ? AND (mo_phong = 0 OR ?) ORDER BY nhan_luc DESC, id DESC LIMIT ?`);
  const lenhXoa = db.prepare(`DELETE FROM tin WHERE nha = ?`);
  const lenhThemNha = db.prepare(
    `INSERT OR IGNORE INTO nha_ghi (nha, tu_luc) VALUES (?, ?)`,
  );
  const lenhDoiMocNha = db.prepare(
    `UPDATE nha_ghi SET tu_luc = ? WHERE nha = ?`,
  );
  const lenhDsNha = db.prepare(`SELECT nha, tu_luc FROM nha_ghi ORDER BY nha`);
  const lenhKetNoiCuoi = db.prepare(`
    SELECT trang_thai FROM ket_noi WHERE nha = ? AND cua = ? AND mo_phong = ?
    ORDER BY luc DESC, id DESC LIMIT 1`);
  const lenhGhiKetNoi = db.prepare(
    `INSERT INTO ket_noi (nha, cua, trang_thai, luc, mo_phong) VALUES (?, ?, ?, ?, ?)`,
  );
  const lenhGhiPhanHoi = db.prepare(`
    INSERT INTO phanhoi (nha, cua, id_lenh, ok, lydo, nonce_moi, kiem, noi_dung, nhan_luc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const lenhGhiLenhGui = db.prepare(`
    INSERT INTO lenh_gui (id, nha, cua, lenh, tham_so, nguoi_gui, gui_luc, ket_qua, lydo, nhan, xong_luc, tre)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET ket_qua = excluded.ket_qua, lydo = excluded.lydo,
      nhan = excluded.nhan, xong_luc = excluded.xong_luc, tre = excluded.tre`);
  const lenhGhiBaoMat = db.prepare(`
    INSERT INTO bao_mat (nha, cua, loai, muc, nhan, chi_tiet, luc) VALUES (?, ?, ?, ?, ?, ?, ?)`);

  const chuoiHoacNull = (x: unknown) => (typeof x === "string" ? x : null);

  return {
    db,
    /** Đường dẫn bản sao lưu đã chép khi nâng cấp lược đồ lần này (null = không nâng cấp / CSDL trống). */
    saoLuu,

    /** Cất một tin nhận từ broker. Chỉ cất nhatky/canhbao đúng hợp đồng; trả false nếu bỏ qua. */
    ghi(
      topic: string,
      noiDung: string,
      nhanLuc: number,
      moPhong = false,
    ): boolean {
      const tp = tachTopic(topic);
      if (!tp || (tp.kenh !== "nhatky" && tp.kenh !== "canhbao")) return false;
      let json: unknown;
      try {
        json = JSON.parse(noiDung);
      } catch {
        return false;
      }
      const kq = SuKienSchema.safeParse(json);
      if (!kq.success) return false; // tin sai hợp đồng: dashboard sống tự báo, sổ không cất rác
      const s = kq.data;
      lenhGhi.run(
        tp.nha,
        tp.cua,
        tp.kenh,
        noiDung,
        nhanLuc,
        s.boot,
        s.stt,
        s.t,
        s.su_kien,
        s.cach ?? null,
        s.ma ?? null,
        moPhong ? 1 : 0,
      );
      return true;
    },

    /**
     * Sự kiện này (cùng cửa, kênh, boot, stt, nội dung trừ `gui_lai`) đã cất từ lúc `tuLuc` (ms) chưa — để bỏ
     * bản gửi lại trùng khi server khởi động lại giữa tin gốc và bản gửi lại (cong-mqtt.ts, `daGhiTruoc`).
     */
    coSuKien(
      nha: string,
      cua: string,
      kenh: "nhatky" | "canhbao",
      s: SuKien,
      tuLuc: number,
    ): boolean {
      const nd = noiDungSoSanh(s);
      const hang = lenhTimSuKien.all(nha, cua, kenh, s.boot, s.stt, tuLuc) as {
        noi_dung: string;
      }[];
      return hang.some((h) => {
        try {
          const kq = SuKienSchema.safeParse(JSON.parse(h.noi_dung));
          return kq.success && noiDungSoSanh(kq.data) === nd;
        } catch {
          return false;
        }
      });
    },

    /**
     * `gioiHan` tin mới nhất của một nhà, trả theo thứ tự nhận (cũ → mới) để phát lại. Mặc định bỏ dữ liệu
     * mô phỏng (không trộn vào nhật ký thật).
     */
    doc(nha: string, gioiHan: number, { moPhong = false } = {}): TinDaGhi[] {
      const hang = lenhDoc.all(nha, moPhong ? 1 : 0, gioiHan) as {
        kenh: string;
        cua: string;
        noi_dung: string;
        nhan_luc: number;
      }[];
      return hang.reverse().map((h) => ({
        topic: `khoacua/${nha}/${h.cua}/${h.kenh}`,
        noiDung: h.noi_dung,
        nhanLuc: h.nhan_luc,
      }));
    },

    /** Xóa lịch sử một nhà; vẫn tiếp tục ghi, mốc "ghi từ" dời về lúc xóa. */
    xoa(nha: string, luc: number): number {
      const n = Number(lenhXoa.run(nha).changes);
      lenhDoiMocNha.run(luc, nha);
      return n;
    },

    /** Thêm nhà vào danh sách ghi. Trả true nếu là nhà mới. */
    themNha(nha: string, luc: number): boolean {
      return Number(lenhThemNha.run(nha, luc).changes) > 0;
    },

    dsNha(): { nha: string; tuLuc: number }[] {
      return (lenhDsNha.all() as { nha: string; tu_luc: number }[]).map(
        (h) => ({
          nha: h.nha,
          tuLuc: h.tu_luc,
        }),
      );
    },

    /** Ghi online/offline CHỈ KHI khác trạng thái ghi lần trước của cửa đó. Trả true nếu có ghi. */
    ghiKetNoi(
      nha: string,
      cua: string,
      trangThai: "online" | "offline",
      luc: number,
      moPhong = false,
    ): boolean {
      const cuoi = lenhKetNoiCuoi.get(nha, cua, moPhong ? 1 : 0) as
        { trang_thai: string } | undefined;
      if (cuoi?.trang_thai === trangThai) return false;
      lenhGhiKetNoi.run(nha, cua, trangThai, luc, moPhong ? 1 : 0);
      return true;
    },

    docKetNoi(nha: string, cua: string | null, gioiHan = 200) {
      return (
        db
          .prepare(
            `SELECT cua, trang_thai, luc, mo_phong FROM ket_noi
             WHERE nha = ? AND (? IS NULL OR cua = ?) ORDER BY luc DESC, id DESC LIMIT ?`,
          )
          .all(nha, cua, cua, gioiHan) as {
          cua: string;
          trang_thai: string;
          luc: number;
          mo_phong: number;
        }[]
      ).map((h) => ({
        cua: h.cua,
        trangThai: h.trang_thai,
        luc: h.luc,
        moPhong: h.mo_phong === 1,
      }));
    },

    /** Cất mọi phanhoi (kể cả sai chữ ký — là bằng chứng tấn công) kèm kết quả kiểm. */
    ghiPhanHoi(
      nha: string,
      cua: string,
      json: unknown,
      noiDung: string,
      kiem: string,
      nhanLuc: number,
    ) {
      const o =
        typeof json === "object" && json !== null
          ? (json as Record<string, unknown>)
          : {};
      lenhGhiPhanHoi.run(
        nha,
        cua,
        chuoiHoacNull(o.id),
        typeof o.ok === "boolean" ? (o.ok ? 1 : 0) : null,
        chuoiHoacNull(o.lydo),
        chuoiHoacNull(o.nonce_moi),
        kiem,
        noiDung.slice(0, 2000),
        nhanLuc,
      );
    },

    /** Thêm / cập nhật một lệnh đã gửi (cùng id thì chỉ cập nhật kết quả). */
    ghiLenhGui(nha: string, h: HangLenhGui) {
      lenhGhiLenhGui.run(
        h.id,
        nha,
        h.cua,
        h.lenh,
        JSON.stringify(h.thamSo),
        h.nguoiGui,
        h.guiLuc,
        h.trangThai,
        h.lydo,
        h.nhan,
        h.xongLuc,
        h.tre ? JSON.stringify(h.tre) : null,
      );
    },

    docLenhGui(nha: string, gioiHan = 100) {
      return (
        db
          .prepare(
            `SELECT * FROM lenh_gui WHERE nha = ? ORDER BY gui_luc DESC LIMIT ?`,
          )
          .all(nha, gioiHan) as Record<string, unknown>[]
      ).map((h) => ({
        id: h.id as string,
        cua: h.cua as string,
        lenh: h.lenh as string,
        thamSo: JSON.parse(h.tham_so as string) as Record<string, unknown>,
        nguoiGui: h.nguoi_gui as string,
        guiLuc: h.gui_luc as number,
        trangThai: h.ket_qua as string,
        lydo: h.lydo as string | null,
        nhan: h.nhan as string | null,
        xongLuc: h.xong_luc as number | null,
        tre: h.tre ? JSON.parse(h.tre as string) : null,
      }));
    },

    ghiBaoMat(
      nha: string,
      c: {
        cua: string;
        loai: string;
        muc: string;
        nhan: string;
        chiTiet: unknown;
        luc: number;
      },
    ) {
      lenhGhiBaoMat.run(
        nha,
        c.cua,
        c.loai,
        c.muc,
        c.nhan,
        JSON.stringify(c.chiTiet ?? {}),
        c.luc,
      );
    },

    docBaoMat(nha: string, gioiHan = 100) {
      return (
        db
          .prepare(
            `SELECT cua, loai, muc, nhan, chi_tiet, luc FROM bao_mat
             WHERE nha = ? ORDER BY luc DESC, id DESC LIMIT ?`,
          )
          .all(nha, gioiHan) as Record<string, unknown>[]
      ).map((h) => ({
        cua: h.cua as string,
        loai: h.loai as string,
        muc: h.muc as string,
        nhan: h.nhan as string,
        chiTiet: JSON.parse(h.chi_tiet as string) as Record<string, unknown>,
        luc: h.luc as number,
      }));
    },

    docPhanHoi(nha: string, gioiHan = 100) {
      return db
        .prepare(
          `SELECT cua, id_lenh, ok, lydo, kiem, nhan_luc FROM phanhoi
           WHERE nha = ? ORDER BY nhan_luc DESC, id DESC LIMIT ?`,
        )
        .all(nha, gioiHan) as Record<string, unknown>[];
    },

    // -------------------------------------------------------------- tên thẻ / vân tay (lưu ở server)
    dsThe(nha: string): HangThe[] {
      return (
        db
          .prepare(
            `SELECT loai, ma, ten, ghi_chu, cap_nhat FROM the_nguoi WHERE nha = ? ORDER BY loai, ten`,
          )
          .all(nha) as Record<string, unknown>[]
      ).map((h) => ({
        loai: h.loai as LoaiThe,
        ma: h.ma as string,
        ten: h.ten as string,
        ghiChu: h.ghi_chu as string,
        capNhat: h.cap_nhat as number,
      }));
    },
    luuThe(nha: string, h: Omit<HangThe, "capNhat">, luc: number) {
      db.prepare(
        `INSERT INTO the_nguoi (nha, loai, ma, ten, ghi_chu, cap_nhat) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (nha, loai, ma) DO UPDATE SET ten = excluded.ten, ghi_chu = excluded.ghi_chu,
           cap_nhat = excluded.cap_nhat`,
      ).run(nha, h.loai, h.ma, h.ten, h.ghiChu, luc);
    },
    xoaThe(nha: string, loai: LoaiThe, ma: string): boolean {
      return (
        Number(
          db
            .prepare(
              `DELETE FROM the_nguoi WHERE nha = ? AND loai = ? AND ma = ?`,
            )
            .run(nha, loai, ma).changes,
        ) > 0
      );
    },

    /** Xóa dữ liệu mô phỏng của một cửa (sinh-du-lieu-mau.ts chạy lại không bị nhân đôi). */
    xoaMoPhong(nha: string, cua: string): number {
      const a = Number(
        db
          .prepare(`DELETE FROM tin WHERE nha = ? AND cua = ? AND mo_phong = 1`)
          .run(nha, cua).changes,
      );
      const b = Number(
        db
          .prepare(
            `DELETE FROM ket_noi WHERE nha = ? AND cua = ? AND mo_phong = 1`,
          )
          .run(nha, cua).changes,
      );
      return a + b;
    },

    /**
     * Đưa các cửa trong cấu hình vào bảng thiet_bi (cửa mới: hoat_dong; cửa đã có: chỉ cập nhật tên, GIỮ trạng thái
     * thu hồi). Cửa đã bỏ khỏi cấu hình vẫn nằm lại trong bảng (lịch sử). Gọi lúc server bật và mỗi lần lưu cấu hình.
     */
    dongBoThietBi(nha: string, ds: { id: string; ten: string }[], luc: number) {
      lenhThemNha.run(nha, luc); // khóa ngoại thiet_bi.nha cần nhà có trong nha_ghi
      for (const c of ds) lenhThemThietBi.run(nha, c.id, c.ten, luc);
    },
    dsThietBi(nha: string): HangThietBi[] {
      return (
        lenhDsThietBi.all(nha) as {
          cua: string;
          ten: string;
          trang_thai: TrangThaiThietBi;
          dang_ky_luc: number;
          thu_hoi_luc: number | null;
          ly_do: string | null;
        }[]
      ).map((h) => ({
        cua: h.cua,
        ten: h.ten,
        trangThai: h.trang_thai,
        dangKyLuc: h.dang_ky_luc,
        thuHoiLuc: h.thu_hoi_luc,
        lyDo: h.ly_do,
      }));
    },
    /** Thu hồi / khôi phục một thiết bị đã đăng ký. Trả false nếu không có cửa đó trong bảng. */
    doiTrangThaiThietBi(
      nha: string,
      cua: string,
      trangThai: TrangThaiThietBi,
      luc: number,
      lyDo: string | null = null,
    ): boolean {
      const r =
        trangThai === "thu_hoi"
          ? lenhDoiThietBi.run("thu_hoi", luc, lyDo, nha, cua)
          : lenhDoiThietBi.run("hoat_dong", null, null, nha, cua);
      return Number(r.changes) > 0;
    },

    dong() {
      db.close();
    },
  };
}
