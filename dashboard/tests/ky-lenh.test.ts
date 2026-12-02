// Chạy: npm test — kiểm bộ ký lệnh giao thức v2 (may-chu/ky-lenh.ts, node:crypto) khớp từng byte
// với vector thử do một cài đặt độc lập sinh ra (mqtt/tao-vector-thu.py, Python hmac), và mọi kiểu
// tin giả / phát lại / sai dạng đều bị từ chối với đúng mã lydo và đúng id phanhoi; tin thô (7.0,
// khóa trùng, NaN) đọc bằng docTinLenh ra cùng kết quả với bộ đọc Python. Phần cuối chạy thiết bị tí
// hon (có đồng hồ nhịp) với server tí hon (`mayChu`) theo "Luật phía server" của README: tin rác trùng
// id, vứt phanhoi rồi phát lại (không tự thử lại), trangthai giả đưa lại nonce đã ký (nhớ cả tập),
// firmware đếm nhịp sai (nonce sống mãi → server báo quá tuổi), server khởi động lại giữa chuỗi,
// phanhoi thật cũ đem phát lại (không lấy nonce_moi), hai tiến trình ký (khóa giuQuyenKy).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  chuoiLenh,
  chuoiPhanHoi,
  chuoiSuKien,
  chuoiTrangThai,
  docKGoc,
  docTinLenh,
  giuQuyenKy,
  idMoi,
  ketLuanPhanHoi,
  khoaCua,
  khoaTuHex,
  kiemLenh,
  kiemLenhTho,
  kiemPhanHoi,
  kiemSuKien,
  kiemTrangThai,
  kyLenh,
  kyPhanHoi,
  kySuKien,
  kyTrangThai,
  NHAN_KET_LUAN,
  nhoNonceDaKy,
  nonceMoi,
  pidConSong,
  taoLenh,
  taoPhanHoi,
  toiNhipDoiNonce,
  type ChoKy,
  type KetLuan,
  type LenhCanTao,
  type LenhChuaKy,
  type NguCanhKiem,
  type QuyenKy,
} from "../may-chu/ky-lenh.ts";
import {
  CHAN_LOOP_TOI_DA_GIAY,
  CHO_PHAN_HOI_MS,
  DU_TRE_MANG_GIAY,
  LENH_V2,
  LYDO_KHONG_LAM,
  LYDO_TU_CHOI,
  LYDO_XONG,
  LenhV2Schema,
  MA_LYDO,
  NHAN_LYDO,
  NHIP_TRANG_THAI_GIAY,
  NHO_LENH_HET_GIO_MS,
  NHO_NONCE_TOI_DA,
  PhanHoiSchema,
  PhanHoiV2Schema,
  SuKienSchema,
  THAM_SO_LENH,
  TrangThaiSchema,
  TrangThaiV2Schema,
  TUOI_NONCE_SERVER_GIAY,
  TUOI_NONCE_TOI_DA_GIAY,
  laThietBiV2,
  nhanLyDo,
  type LenhV2,
  type MaLyDo,
  type PhanHoiV2,
  type TenLenhV2,
} from "../src/lib/hop-dong.ts";

const CaSchema = z.object({
  ten: z.string(),
  cua: z.string(),
  chuoi_chuan: z.string(),
  ky: z.string(),
});
const VectorSchema = z.object({
  k_goc_hex: z.string(),
  nha: z.string(),
  khoa_cua: z.array(z.object({ cua: z.string(), k_cua_hex: z.string() })),
  lenh: z.array(CaSchema.extend({ tin: LenhV2Schema })),
  phan_hoi: z.array(CaSchema.extend({ tin: PhanHoiV2Schema })),
  su_kien: z.array(CaSchema.extend({ tin: SuKienSchema })),
  trang_thai: z.array(CaSchema.extend({ tin: TrangThaiV2Schema })),
  lenh_sai: z.array(
    z.object({
      ten: z.string(),
      cua: z.string(),
      nonce_hien_tai: z.string(),
      id_cuoi: z.string().nullable(),
      tin: z.unknown(),
      ket_qua: z.string(),
      id_tra_loi: z.string().nullable(), // id phanhoi phải mang; null = không trả lời (trung_id)
    }),
  ),
  tin_tho: z.array(
    z.object({
      ten: z.string(),
      cua: z.string(),
      nonce_hien_tai: z.string(),
      id_cuoi: z.string().nullable(),
      tho: z.string(), // payload đúng từng byte — thiết bị phải tự đọc
      ket_qua: z.string(),
      id_tra_loi: z.string().nullable(),
    }),
  ),
});
const V = VectorSchema.parse(
  JSON.parse(
    readFileSync(
      new URL("../../mqtt/vector-thu.json", import.meta.url),
      "utf8",
    ),
  ),
);
const NHA = V.nha;
const K = (cua: string) => khoaCua(V.k_goc_hex, NHA, cua);
const boKy = ({ ky: _bo, ...con }: LenhV2) => con as LenhChuaKy;
const nguCanh = (
  cua: string,
  nonce: string,
  them: Partial<NguCanhKiem> = {},
): NguCanhKiem => ({
  kCua: K(cua),
  nha: NHA,
  cua,
  nonce,
  ...them,
});

/** Lệnh `mo` hợp lệ của cua-chinh trong vector (nonce 0123456789abcdef). */
const MO = V.lenh.find(
  (c) => c.tin.lenh === "mo" && c.cua === "cua-chinh",
)!.tin;

// ---------------------------------------------------------------- khớp vector (2 cài đặt độc lập)

test("K_cua khớp vector: Python hmac == node:crypto, mỗi cửa một khóa", () => {
  assert.equal(V.khoa_cua.length >= 2, true);
  for (const x of V.khoa_cua)
    assert.equal(khoaCua(V.k_goc_hex, NHA, x.cua).toString("hex"), x.k_cua_hex);
  assert.notEqual(V.khoa_cua[0].k_cua_hex, V.khoa_cua[1].k_cua_hex);
  assert.deepEqual(khoaTuHex(V.khoa_cua[0].k_cua_hex), K(V.khoa_cua[0].cua)); // nạp K_cua hex như thiết bị
});

test("dữ liệu đi lên có ký (v2.4 — rủi ro #1 / OWASP I4): su_kien và trang_thai khớp vector Python từng byte, chặn sửa / thiếu chữ ký", () => {
  assert.ok(V.su_kien.length >= 2);
  for (const ca of V.su_kien) {
    assert.equal(chuoiSuKien(NHA, ca.cua, ca.tin), ca.chuoi_chuan, ca.ten);
    assert.equal(kySuKien(K(ca.cua), NHA, ca.cua, ca.tin), ca.ky, ca.ten);
    assert.equal(kiemSuKien(K(ca.cua), NHA, ca.cua, ca.tin), "hop_le", ca.ten);
    assert.equal(
      kiemSuKien(K(ca.cua), NHA, ca.cua, { ...ca.tin, gui_lai: true }),
      "hop_le",
      `${ca.ten} + gui_lai`,
    );
    assert.equal(
      kiemSuKien(K(ca.cua), NHA, ca.cua, { ...ca.tin, sai: ca.tin.sai + 1 }),
      "ky_sai",
    );
    assert.equal(
      kiemSuKien(K(ca.cua), NHA, ca.cua, { ...ca.tin, ky: undefined }),
      "thieu_ky",
    );
    assert.equal(
      kiemSuKien(
        K(ca.cua === "cua-chinh" ? "cua-sau" : "cua-chinh"),
        NHA,
        ca.cua,
        ca.tin,
      ),
      "ky_sai",
    );
  }
  assert.ok(V.trang_thai.length >= 2);
  for (const ca of V.trang_thai) {
    assert.equal(chuoiTrangThai(NHA, ca.cua, ca.tin), ca.chuoi_chuan, ca.ten);
    assert.equal(kyTrangThai(K(ca.cua), NHA, ca.cua, ca.tin), ca.ky, ca.ten);
    assert.equal(
      kiemTrangThai(K(ca.cua), NHA, ca.cua, ca.tin),
      "hop_le",
      ca.ten,
    );
    assert.equal(
      kiemTrangThai(K(ca.cua), NHA, ca.cua, {
        ...ca.tin,
        nonce: "0000000000000000",
      }),
      "ky_sai",
    );
    assert.equal(
      kiemTrangThai(K(ca.cua), NHA, ca.cua, {
        ...ca.tin,
        cua: ca.tin.cua === "mo" ? "khoa" : "mo",
      }),
      "ky_sai",
    );
    assert.equal(
      kiemTrangThai(K(ca.cua), NHA, ca.cua, { ...ca.tin, ky: undefined }),
      "thieu_ky",
    );
  }
});

test("K_cua ràng theo cả nhà: cùng K_goc, cùng tên cửa, khác nhà -> khác khóa, không ký chéo được", () => {
  const nhaKhac = khoaCua(V.k_goc_hex, "nha-khac", "cua-chinh");
  assert.notDeepEqual(nhaKhac, K("cua-chinh"));
  // kẻ có flash "cua-chinh" của nhà khác ký một lệnh mang nhà này -> thiết bị nhà này trả ky_sai
  const gia = taoLenh(nhaKhac, NHA, "cua-chinh", {
    lenh: "mo",
    nonce: MO.nonce,
  });
  assert.deepEqual(kiemLenh(gia, nguCanh("cua-chinh", MO.nonce)), {
    loai: "tu_choi",
    id: gia.id,
    lydo: "ky_sai",
  });
  // đổi chỗ nha/cua cũng ra khóa khác ("cua|a|b" khác "cua|b|a")
  assert.notDeepEqual(
    khoaCua(V.k_goc_hex, "aa", "bb"),
    khoaCua(V.k_goc_hex, "bb", "aa"),
  );
});

test("vector có đủ cả 8 lệnh v2, bảng tham số phủ đúng LENH_V2", () => {
  assert.deepEqual(new Set(V.lenh.map((c) => c.tin.lenh)), new Set(LENH_V2));
  assert.deepEqual(Object.keys(THAM_SO_LENH).sort(), [...LENH_V2].sort());
});

test("mọi lệnh trong vector: chuỗi chuẩn + chữ ký khớp từng byte, taoLenh dựng lại y hệt, kiemLenh nhận", () => {
  for (const ca of V.lenh) {
    const chuaKy = boKy(ca.tin);
    assert.equal(chuoiLenh(NHA, ca.cua, chuaKy), ca.chuoi_chuan, ca.ten);
    assert.equal(kyLenh(K(ca.cua), NHA, ca.cua, chuaKy), ca.ky, ca.ten);
    assert.equal(ca.tin.ky, ca.ky, ca.ten);
    assert.deepEqual(
      taoLenh(K(ca.cua), NHA, ca.cua, chuaKy as LenhCanTao),
      ca.tin,
      ca.ten,
    );
    assert.deepEqual(
      kiemLenh(ca.tin, nguCanh(ca.cua, ca.tin.nonce)),
      { loai: "hop_le", id: ca.tin.id, lenh: ca.tin },
      ca.ten,
    );
  }
});

test("phanhoi trong vector: chuỗi chuẩn + chữ ký khớp, taoPhanHoi dựng lại y hệt, kiemPhanHoi nhận", () => {
  for (const ca of V.phan_hoi) {
    const { id, lydo, nonce_moi, t } = ca.tin;
    assert.equal(chuoiPhanHoi(NHA, ca.cua, ca.tin), ca.chuoi_chuan, ca.ten);
    assert.equal(kyPhanHoi(K(ca.cua), NHA, ca.cua, ca.tin), ca.ky, ca.ten);
    assert.deepEqual(
      taoPhanHoi(K(ca.cua), NHA, ca.cua, { id, lydo, nonce_moi, t }),
      ca.tin,
      ca.ten,
    );
    assert.deepEqual(kiemPhanHoi(K(ca.cua), NHA, ca.cua, ca.tin), {
      loai: "hop_le",
      phanHoi: ca.tin,
    });
  }
});

test("các ca sai trong vector ra đúng mã VÀ đúng id phanhoi (cùng kết quả bộ kiểm Python)", () => {
  let idRong = 0;
  for (const ca of V.lenh_sai) {
    const kq = kiemLenh(
      ca.tin,
      nguCanh(ca.cua, ca.nonce_hien_tai, { idCuoi: ca.id_cuoi ?? undefined }),
    );
    const ra = kq.loai === "tu_choi" ? kq.lydo : kq.loai;
    assert.equal(ra, ca.ket_qua, ca.ten);
    // trung_id: không trả lời; id sai mẫu: phanhoi id "" (không dội nguyên "A1B2C3"); còn lại: id của tin
    assert.equal(
      kq.loai === "trung_id" ? null : kq.id,
      ca.id_tra_loi,
      `${ca.ten} / id phanhoi`,
    );
    if (ca.id_tra_loi === null) continue;
    if (ca.id_tra_loi === "") idRong++;
    // phanhoi dựng đúng như firmware phải gửi thì server nhận được (id "" chỉ đi với sai_dinh_dang)
    const ph = taoPhanHoi(K(ca.cua), NHA, ca.cua, {
      id: ca.id_tra_loi,
      lydo: ca.ket_qua as MaLyDo,
      nonce_moi: ca.nonce_hien_tai,
      t: null,
    });
    assert.equal(
      kiemPhanHoi(K(ca.cua), NHA, ca.cua, ph).loai,
      "hop_le",
      `${ca.ten} / phanhoi`,
    );
  }
  assert.equal(idRong >= 5, true); // null, [], id rỗng, id chữ hoa, id 24 ký tự

  // Thiếu tham số là bước 5 (sai_tham_so), không phải bước 4 (bước 4 chỉ loại trường lạ). Firmware kiểm
  // bước 4 bằng cách đếm doc.size() sẽ ra sai_dinh_dang ở các ca này — vector phải có ca để bắt.
  const thieuThamSo = V.lenh_sai.filter((ca) => {
    const t = ca.tin;
    return (
      typeof t === "object" &&
      t !== null &&
      !Array.isArray(t) &&
      (LENH_V2 as readonly unknown[]).includes(
        (t as { lenh?: unknown }).lenh,
      ) &&
      THAM_SO_LENH[(t as { lenh: TenLenhV2 }).lenh].some((ts) => !(ts in t))
    );
  });
  assert.equal(thieuThamSo.length >= 2, true); // them_the thiếu uid, dk_van_tay thiếu vt
  for (const ca of thieuThamSo) {
    assert.equal(ca.ket_qua, "sai_tham_so", ca.ten);
    const t = ca.tin as Record<string, unknown>;
    const dem = 4 + THAM_SO_LENH[t.lenh as TenLenhV2].length; // id, lenh, nonce, ky + tham số
    assert.notEqual(
      Object.keys(t).length,
      dem,
      `${ca.ten}: đếm số trường sẽ ra sai_dinh_dang`,
    );
  }
});

/** Kết quả rút gọn để so với vector: [mã, id phanhoi] (null = không trả lời). */
const rutGon = (kq: ReturnType<typeof kiemLenh>) =>
  [
    kq.loai === "tu_choi" ? kq.lydo : kq.loai,
    kq.loai === "trung_id" ? null : kq.id,
  ] as const;

test("tin thô trong vector: kiemLenhTho (chuỗi và byte) ra đúng mã + id như bộ đọc Python; JSON.parse trần thì lệch", () => {
  assert.equal(V.tin_tho.length >= 10, true);
  let lech = 0;
  for (const ca of V.tin_tho) {
    const nc = nguCanh(ca.cua, ca.nonce_hien_tai, {
      idCuoi: ca.id_cuoi ?? undefined,
    });
    for (const tho of [ca.tho, new TextEncoder().encode(ca.tho)])
      assert.deepEqual(
        rutGon(kiemLenhTho(tho, nc)),
        [ca.ket_qua, ca.id_tra_loi],
        ca.ten,
      );
    // đối chứng: thiết bị giả đọc bằng JSON.parse trần thì 7.0 thành 7, khóa trùng lấy khóa sau
    let tran: unknown;
    try {
      tran = JSON.parse(ca.tho);
    } catch {
      continue; // NaN, JSON hỏng: JSON.parse cũng từ chối
    }
    const [ma, id] = rutGon(kiemLenh(tran, nc));
    if (ma !== ca.ket_qua || id !== ca.id_tra_loi) lech++;
  }
  assert.equal(lech, 6); // 7.0, 7e0, 70e-1, trùng id, trùng lenh, trùng trong object lồng nhau
});

test("docTinLenh: UTF-8 hỏng / BOM → không đọc được; số thực ở chỗ nào cũng không lọt kiểm kiểu; không báo trùng nhầm", () => {
  const nc = nguCanh("cua-chinh", MO.nonce);
  const moTho = JSON.stringify(MO);
  const ma = new TextEncoder();
  assert.equal(kiemLenhTho(moTho, nc).loai, "hop_le");
  const hongBom = new Uint8Array([0xef, 0xbb, 0xbf, ...ma.encode(moTho)]);
  const hongUtf8 = ma.encode(moTho);
  hongUtf8[8] = 0xff; // giữa id "a1b2c3"
  for (const tho of [hongBom, hongUtf8, "\ufeff" + moTho]) {
    assert.equal(docTinLenh(tho), undefined);
    assert.deepEqual(kiemLenhTho(tho, nc), {
      loai: "tu_choi",
      id: "",
      lydo: "sai_dinh_dang",
    });
  }
  // số nguyên giữ nguyên là số; số viết thập phân / số mũ thành SoKhongNguyen
  assert.deepEqual(docTinLenh('{"vt":7,"a":[-0,10]}'), { vt: 7, a: [-0, 10] });
  assert.deepEqual(docTinLenh('{"vt":7.0,"a":[1e2]}'), {
    vt: { so_khong_nguyen: "7.0" },
    a: [{ so_khong_nguyen: "1e2" }],
  });
  const thayTruong = (tu: string, sang: string) =>
    rutGon(kiemLenhTho(moTho.replace(tu, sang), nc));
  assert.deepEqual(thayTruong('"lenh":"mo"', '"lenh":1.0'), [
    "sai_dinh_dang",
    MO.id,
  ]); // json.loads: float không phải chuỗi
  assert.deepEqual(thayTruong('"id":"a1b2c3"', '"id":7.0'), [
    "sai_dinh_dang",
    "",
  ]);
  const hl1 = V.lenh.find((c) => c.tin.lenh === "che_do_2_lop")!.tin;
  assert.deepEqual(
    rutGon(
      kiemLenhTho(
        JSON.stringify(hl1).replace(/"bat":(true|false)/, '"bat":1.0'),
        nguCanh("cua-chinh", hl1.nonce),
      ),
    ),
    ["sai_tham_so", hl1.id],
  );
  // khóa trùng so sau khi giải mã escape; không báo trùng nhầm qua mảng hay chuỗi có ngoặc / dấu nháy
  assert.equal(docTinLenh('{"id":"zz","\\u0069d":"a1b2c3"}'), undefined);
  assert.notEqual(docTinLenh('[{"a":1},{"a":2}]'), undefined);
  assert.notEqual(docTinLenh('{"a":{},"b":[{}],"c":{"a":1}}'), undefined);
  assert.deepEqual(
    thayTruong('"lenh":"mo"', '"lenh":"mo","x":"{\\"id\\":1,\\"id\\":2}"'),
    ["sai_dinh_dang", MO.id],
  ); // trường thừa, KHÔNG phải khóa trùng
});

// ---------------------------------------------------------------- chữ ký phủ mọi trường

/** Đổi đúng một giá trị sang một giá trị khác vẫn đúng mẫu — để tin đi tới bước kiểm chữ ký. */
function doiMotTruong(
  tin: LenhV2,
): { truong: string; tin: Record<string, unknown> }[] {
  const ra: { truong: string; tin: Record<string, unknown> }[] = [];
  const doiHexCuoi = (s: string) =>
    s.slice(0, -1) + (s.endsWith("0") ? "1" : "0");
  ra.push({
    truong: "id",
    tin: { ...tin, id: tin.id.length < 23 ? tin.id + "x" : doiHexCuoi(tin.id) },
  });
  ra.push({ truong: "nonce", tin: { ...tin, nonce: doiHexCuoi(tin.nonce) } });
  const cungDang: Partial<Record<LenhV2["lenh"], LenhV2["lenh"]>> = {
    mo: "huy_khoa_tam",
    trang_thai: "mo",
    huy_khoa_tam: "trang_thai",
    them_the: "xoa_the",
    xoa_the: "them_the",
    dk_van_tay: "xoa_van_tay",
    xoa_van_tay: "dk_van_tay",
  };
  const lenhKhac = cungDang[tin.lenh];
  if (lenhKhac) ra.push({ truong: "lenh", tin: { ...tin, lenh: lenhKhac } });
  if ("uid" in tin)
    ra.push({ truong: "uid", tin: { ...tin, uid: doiHexCuoi(tin.uid) } });
  if ("vt" in tin)
    ra.push({ truong: "vt", tin: { ...tin, vt: tin.vt > 1 ? tin.vt - 1 : 2 } });
  if ("bat" in tin) ra.push({ truong: "bat", tin: { ...tin, bat: !tin.bat } });
  return ra;
}

test("đổi 1 trường bất kỳ của chuỗi chuẩn (giữ nguyên chữ ký) -> ky_sai", () => {
  let soCa = 0;
  for (const ca of V.lenh) {
    for (const { truong, tin } of doiMotTruong(ca.tin)) {
      // nonce hiện tại đặt bằng nonce của tin đã sửa: thứ chặn lại phải là chữ ký, không phải nonce
      const kq = kiemLenh(tin, nguCanh(ca.cua, tin.nonce as string));
      assert.deepEqual(
        kq,
        { loai: "tu_choi", id: tin.id, lydo: "ky_sai" },
        `${ca.ten} / ${truong}`,
      );
      soCa++;
    }
    const nc = nguCanh(ca.cua, ca.tin.nonce);
    const khacCua = ca.cua === "cua-chinh" ? "cua-sau" : "cua-chinh";
    // nha, cua không nằm trong tin nhưng nằm trong chuỗi chuẩn: tin của nhà/cửa khác không dùng được
    assert.equal(
      kiemLenh(ca.tin, { ...nc, nha: NHA + "x" }).loai,
      "tu_choi",
      `${ca.ten} / nha`,
    );
    assert.equal(
      kiemLenh(ca.tin, { ...nc, cua: khacCua }).loai,
      "tu_choi",
      `${ca.ten} / cua`,
    );
    assert.equal(
      kiemLenh(ca.tin, { ...nc, kCua: K(khacCua) }).loai,
      "tu_choi",
      `${ca.ten} / khóa`,
    );
  }
  assert.equal(soCa > 30, true); // mỗi lệnh 3–4 trường
});

test("tiền tố định dạng chữ ký nằm trong chuỗi chuẩn: v1|", () => {
  for (const ca of V.lenh) assert.equal(ca.chuoi_chuan.startsWith("v1|"), true);
  for (const ca of V.phan_hoi)
    assert.equal(ca.chuoi_chuan.startsWith("v1|ph|"), true);
});

// ---------------------------------------------------------------- id, định dạng, tham số

test("id không hợp lệ bị từ chối (sai_dinh_dang, phanhoi id rỗng); taoLenh không chịu ký", () => {
  const idSai: unknown[] = [
    "",
    "A1B2",
    "a-b",
    "a_b",
    "a|b",
    "a b",
    "đ",
    "a".repeat(24),
    123,
    null,
    true,
  ];
  for (const id of idSai) {
    assert.deepEqual(
      kiemLenh({ ...MO, id }, nguCanh("cua-chinh", MO.nonce)),
      { loai: "tu_choi", id: "", lydo: "sai_dinh_dang" },
      JSON.stringify(id),
    );
    if (typeof id === "string")
      assert.throws(() =>
        taoLenh(K("cua-chinh"), NHA, "cua-chinh", {
          id,
          lenh: "mo",
          nonce: MO.nonce,
        }),
      );
  }
  const { id: _bo, ...khongId } = MO;
  assert.equal(
    kiemLenh(khongId, nguCanh("cua-chinh", MO.nonce)).loai,
    "tu_choi",
  );
  // biên: 23 ký tự là hợp lệ
  const dai = taoLenh(K("cua-chinh"), NHA, "cua-chinh", {
    id: "z".repeat(23),
    lenh: "mo",
    nonce: MO.nonce,
  });
  assert.equal(kiemLenh(dai, nguCanh("cua-chinh", MO.nonce)).loai, "hop_le");
});

test("tin sai dạng không bao giờ làm bộ kiểm ném lỗi — luôn trả sai_dinh_dang", () => {
  const nc = nguCanh("cua-chinh", MO.nonce);
  const { ky: _k, ...khongKy } = MO;
  const { nonce: _n, ...khongNonce } = MO;
  const caSai: unknown[] = [
    null,
    "mo",
    42,
    [MO],
    khongKy,
    khongNonce,
    { ...MO, ky: MO.ky.toUpperCase() },
    { ...MO, ky: MO.ky.slice(2) },
    { ...MO, nonce: MO.nonce.toUpperCase() },
    { ...MO, nonce: 123 },
    { ...MO, lenh: 1 },
    { ...MO, bat: true }, // tham số của lệnh khác = trường thừa
    JSON.parse(
      `{"__proto__":{"x":1},"id":"a1b2c3","lenh":"mo","nonce":"${MO.nonce}","ky":"${MO.ky}"}`,
    ),
  ];
  for (const tin of caSai) {
    const kq = kiemLenh(tin, nc);
    assert.equal(
      kq.loai === "tu_choi" && kq.lydo,
      "sai_dinh_dang",
      JSON.stringify(tin),
    );
  }
});

test("tham số: taoLenh chuẩn hóa uid; sai dạng -> taoLenh ném lỗi, kiemLenh trả sai_tham_so", () => {
  const k = K("cua-chinh");
  const nonce = "1111222233334444";
  const them = taoLenh(k, NHA, "cua-chinh", {
    lenh: "them_the",
    nonce,
    uid: " de:ad:be:ef ",
  });
  assert.equal(them.lenh === "them_the" && them.uid, "DE:AD:BE:EF");
  assert.match(them.id, /^[0-9a-f]{16}$/); // id tự sinh
  assert.equal(kiemLenh(them, nguCanh("cua-chinh", nonce)).loai, "hop_le");

  const sai: [string, Record<string, unknown>][] = [
    ["uid thường", { lenh: "them_the", uid: "de:ad:be:ef" }],
    ["uid 7 byte", { lenh: "xoa_the", uid: "04:11:22:33:44:55:66" }],
    ["uid không dấu :", { lenh: "them_the", uid: "DEADBEEF" }],
    ["thiếu uid", { lenh: "them_the" }],
    ["vt = 0", { lenh: "dk_van_tay", vt: 0 }],
    ["vt = 300", { lenh: "dk_van_tay", vt: 300 }],
    ["vt số thực", { lenh: "xoa_van_tay", vt: 2.5 }],
    ["vt chuỗi", { lenh: "xoa_van_tay", vt: "7" }],
    ["bat chuỗi", { lenh: "che_do_2_lop", bat: "1" }],
    ["bat số", { lenh: "che_do_2_lop", bat: 1 }],
  ];
  for (const [ten, phan] of sai) {
    const tin = { id: "thu1", nonce, ky: "0".repeat(64), ...phan };
    const kq = kiemLenh(tin, nguCanh("cua-chinh", nonce));
    assert.equal(kq.loai === "tu_choi" && kq.lydo, "sai_tham_so", ten);
    if (ten !== "uid thường")
      assert.throws(
        () =>
          taoLenh(k, NHA, "cua-chinh", {
            id: "thu1",
            nonce,
            ...phan,
          } as LenhCanTao),
        ten,
      );
  }
});

test("lệnh lạ -> khong_ho_tro (xét trước chữ ký: không cần khóa để biết)", () => {
  const kq = kiemLenh(
    { ...MO, lenh: "dat_ten" },
    nguCanh("cua-chinh", MO.nonce),
  );
  assert.deepEqual(kq, { loai: "tu_choi", id: MO.id, lydo: "khong_ho_tro" });
});

test("nha / cua có ký tự lạ (vd '|') không được ghép vào chuỗi đem ký", () => {
  assert.throws(() => chuoiLenh("nha|x", "cua-chinh", boKy(MO)));
  assert.throws(() => chuoiLenh(NHA, "cua/chinh", boKy(MO)));
  assert.throws(() => khoaCua(V.k_goc_hex, NHA, "a|b"));
  assert.throws(() => khoaCua(V.k_goc_hex, "nha|x", "cua-chinh"));
  assert.throws(() => khoaTuHex(V.k_goc_hex + "\n")); // khoaTuHex chặt; đọc file thì dùng docKGoc
  assert.throws(() => khoaTuHex("abcd")); // khóa phải đủ 32 byte
  assert.throws(() => kyLenh(Buffer.alloc(16), NHA, "cua-chinh", boKy(MO)));
});

// ---------------------------------------------------------------- nonce: dùng một lần

test("vòng đời nonce: nhận -> đổi nonce; gửi lại cùng id im lặng; phát lại sau lệnh khác -> nonce_cu", () => {
  const k = K("cua-chinh");
  // thiết bị tí hon: đúng thứ tự README (kiểm -> ghi idCuoi -> hợp lệ thì đổi nonce ngay)
  const tb = {
    nonce: nonceMoi(),
    idCuoi: undefined as string | undefined,
    daMo: 0,
  };
  const nhan = (tin: unknown) => {
    const kq = kiemLenh(tin, {
      kCua: k,
      nha: NHA,
      cua: "cua-chinh",
      nonce: tb.nonce,
      idCuoi: tb.idCuoi,
    });
    if (kq.loai !== "trung_id" && kq.id) tb.idCuoi = kq.id;
    if (kq.loai === "hop_le") {
      tb.nonce = nonceMoi();
      if (kq.lenh.lenh === "mo") tb.daMo++;
    }
    return kq.loai === "tu_choi" ? kq.lydo : kq.loai;
  };
  const mo1 = taoLenh(k, NHA, "cua-chinh", { lenh: "mo", nonce: tb.nonce });
  assert.equal(nhan(mo1), "hop_le");
  assert.equal(nhan(mo1), "trung_id"); // broker gửi lại QoS 1: không mở lần 2, không trả lời
  const tt = taoLenh(k, NHA, "cua-chinh", {
    lenh: "trang_thai",
    nonce: tb.nonce,
  });
  assert.equal(nhan(tt), "hop_le");
  assert.equal(nhan(mo1), "nonce_cu"); // kẻ ghi lại tin mo1 rồi phát lại: chữ ký vẫn đúng, nonce thì cũ
  assert.equal(tb.daMo, 1);
  // sửa nonce cho khớp (và đổi id để khỏi bị coi là bản gửi lại) thì chữ ký hỏng
  assert.equal(nhan({ ...mo1, id: "sua1", nonce: tb.nonce }), "ky_sai");
  assert.equal(tb.daMo, 1);
});

test("idMoi / nonceMoi: đúng mẫu, mỗi lần một giá trị", () => {
  const id = new Set(Array.from({ length: 50 }, idMoi));
  const nonce = new Set(Array.from({ length: 50 }, nonceMoi));
  assert.equal(id.size, 50);
  assert.equal(nonce.size, 50);
  for (const x of [...id, ...nonce]) assert.match(x, /^[0-9a-f]{16}$/);
});

// ---------------------------------------------------------------- thiết bị tí hon + luật phía server

/** lydo "làm xong" của từng lệnh (README, bảng lệnh). */
const LAM_XONG: Record<TenLenhV2, MaLyDo> = {
  mo: "da_mo",
  trang_thai: "da_gui_trang_thai",
  huy_khoa_tam: "da_huy_khoa_tam",
  them_the: "da_them_the",
  xoa_the: "da_xoa_the",
  dk_van_tay: "cho_dat_ngon",
  xoa_van_tay: "da_xoa_van_tay",
  che_do_2_lop: "da_doi_che_do",
};

/**
 * Thiết bị tí hon làm đúng README: kiểm (bước 1–7) → ghi idCuoi → hợp lệ thì đổi nonce ngay rồi mới làm.
 * Đổi nonce ở 3 lúc: nối MQTT (`noiLai`: phiên sạch, ngay khi có CONNACK, trước khi xét tin nào tới),
 * khi nonce đủ 60 s tuổi (`troi` xét `toiNhipDoiNonce` mỗi giây — đồng hồ đếm từ lần ĐỔI NONCE cuối), và
 * sau lệnh hợp lệ. Mỗi lần đổi thì gửi trangthai. `doiTrangThai()` = trangthai vì một trường đổi (cửa mở / tự khóa, quẹt sai): giữ
 * nonce, không dời nhịp. `demTuLanGui: true` là cách viết SAI để đối chứng: đếm nhịp từ lần gửi trangthai
 * cuối. `nhan` trả phanhoi đã ký, hoặc null khi bỏ im lặng (trùng id).
 */
function thietBi(cua = "cua-chinh", { demTuLanGui = false } = {}) {
  const k = K(cua);
  const tb = {
    bayGio: 0, // ms, millis() của thiết bị
    nonce: nonceMoi(),
    lucDoiNonce: 0,
    lucGuiCuoi: 0,
    idCuoi: undefined as string | undefined,
    daLam: [] as TenLenhV2[],
    /** Mọi trangthai đã gửi: nonce mang theo + lúc gửi. */
    trangThai: [] as { nonce: string; luc: number }[],
    guiTrangThai() {
      tb.trangThai.push({ nonce: tb.nonce, luc: tb.bayGio });
      tb.lucGuiCuoi = tb.bayGio;
    },
    doiNonce() {
      tb.nonce = nonceMoi();
      tb.lucDoiNonce = tb.bayGio;
    },
    noiLai() {
      tb.doiNonce();
      tb.guiTrangThai();
    },
    doiTrangThai() {
      tb.guiTrangThai();
    },
    /** Thời gian trôi; loop() xét nhịp mỗi giây. */
    troi(ms: number) {
      for (let con = ms; con > 0; con -= 1000) {
        tb.bayGio += Math.min(1000, con);
        const moc = demTuLanGui ? tb.lucGuiCuoi : tb.lucDoiNonce;
        if (toiNhipDoiNonce(tb.bayGio, moc)) {
          tb.doiNonce();
          tb.guiTrangThai();
        }
      }
    },
    nhan(tin: unknown): PhanHoiV2 | null {
      const kq = kiemLenh(tin, {
        kCua: k,
        nha: NHA,
        cua,
        nonce: tb.nonce,
        idCuoi: tb.idCuoi,
      });
      if (kq.loai === "trung_id") return null;
      if (kq.id) tb.idCuoi = kq.id;
      let lydo: MaLyDo;
      if (kq.loai === "hop_le") {
        tb.doiNonce(); // bước 8: đổi nonce TRƯỚC khi làm
        tb.guiTrangThai();
        tb.daLam.push(kq.lenh.lenh);
        lydo = LAM_XONG[kq.lenh.lenh];
      } else lydo = kq.lydo;
      return taoPhanHoi(k, NHA, cua, {
        id: kq.id,
        lydo,
        nonce_moi: tb.nonce,
        t: null,
      });
    },
  };
  return tb;
}

/**
 * Server tí hon làm đúng "Luật phía server" (README): một lệnh đang chờ mỗi cửa (luật 1); chỉ ký khi
 * `nhoNonceDaKy().choKy` ra "duoc" — mỗi nonce ký tối đa một lệnh, nhớ CẢ TẬP (luật 2), nonce chưa quá
 * tuổi phía server, không vừa khởi động (luật 8); ghép phanhoi theo id sau `kiemPhanHoi`, và CHỈ phanhoi
 * mang id lệnh đang chờ mới đưa `nonce_moi` vào sổ (luật 3); kết luận bằng `ketLuanPhanHoi` (luật 4) —
 * `chet` thì đóng, KHÔNG tự ký lại; phanhoi của lệnh đã hết giờ chờ thành cảnh báo trễ (luật 5).
 * `bayGio` (ms) là đồng hồ giả do test đẩy; mặc định server đã chạy đủ lâu (`lucKhoiDong` lùi về trước
 * một TUOI_NONCE_SERVER_GIAY). `nonceTuMoiPhanHoi: true` là cách viết SAI để đối chứng: lấy `nonce_moi`
 * của MỌI phanhoi qua `kiemPhanHoi` (trước khi so id).
 */
function mayChu(
  cua = "cua-chinh",
  lucKhoiDong = -TUOI_NONCE_SERVER_GIAY * 1000,
  { nonceTuMoiPhanHoi = false } = {},
) {
  const k = K(cua);
  const nho = nhoNonceDaKy(lucKhoiDong);
  const ms = {
    bayGio: 0,
    /** Nonce mới nhất biết được: từ trangthai (không ký) hoặc nonce_moi của phanhoi cho lệnh đang chờ. */
    nonce: undefined as string | undefined,
    dangCho: undefined as LenhV2 | undefined,
    daKy: [] as LenhV2[],
    /** Kết quả `choKy` của lần bấm gần nhất (lý do báo người dùng khi không ký). */
    choKyCuoi: undefined as ChoKy | undefined,
    /** Nonce bị `thay()` báo quá tuổi: "thiết bị không đổi nonce theo nhịp / trangthai cũ bị phát lại". */
    canhBao: [] as string[],
    /** Lệnh đã hết giờ chờ, nhớ trong NHO_LENH_HET_GIO_MS (luật 5). */
    hetGioCho: [] as { id: string; luc: number }[],
    /** id lệnh có phanhoi hợp lệ tới sau khi hết giờ chờ: "lệnh bị trễ — nghi có kẻ giữ tin" (luật 5). */
    treCanhBao: [] as string[],
    biet(nonce: string) {
      if (nho.thay(nonce, ms.bayGio) === "qua_tuoi") ms.canhBao.push(nonce);
      ms.nonce = nonce;
    },
    nhanTrangThai(nonce: string) {
      ms.biet(nonce);
    },
    /** Người dùng bấm nút. Trả lệnh đã ký để publish, hoặc null khi phải chờ (xem `choKyCuoi`). */
    bam(vao: Record<string, unknown>): LenhV2 | null {
      if (ms.dangCho || ms.nonce === undefined) return null;
      ms.choKyCuoi = nho.choKy(ms.nonce, ms.bayGio);
      if (ms.choKyCuoi !== "duoc") return null;
      const X = taoLenh(k, NHA, cua, {
        ...vao,
        nonce: ms.nonce,
      } as LenhCanTao);
      nho.ghi(X.nonce, ms.bayGio);
      ms.dangCho = X;
      ms.daKy.push(X);
      return X;
    },
    /** Hết CHO_PHAN_HOI_MS mà không có kết luận đóng: bỏ lệnh chờ (nonce của nó vẫn nằm trong tập đã ký). */
    hetGio() {
      ms.bayGio += CHO_PHAN_HOI_MS;
      if (ms.dangCho) ms.hetGioCho.push({ id: ms.dangCho.id, luc: ms.bayGio });
      ms.dangCho = undefined;
    },
    nhanPhanHoi(ph: unknown): KetLuan | null {
      const kq = kiemPhanHoi(k, NHA, cua, ph);
      if (kq.loai !== "hop_le") return null;
      if (nonceTuMoiPhanHoi) ms.biet(kq.phanHoi.nonce_moi); // SAI: phanhoi cũ phát lại cũng vào sổ
      if (ms.dangCho === undefined || kq.phanHoi.id !== ms.dangCho.id) {
        // id lạ / lệnh đã đóng / lệnh đã hết giờ chờ: không kết luận gì, KHÔNG lấy nonce_moi (luật 3).
        // Phanhoi không chống phát lại: phanhoi thật cũ mang nonce cũ.
        const i = ms.hetGioCho.findIndex(
          (x) =>
            x.id === kq.phanHoi.id && ms.bayGio - x.luc < NHO_LENH_HET_GIO_MS,
        );
        if (i >= 0) {
          ms.treCanhBao.push(kq.phanHoi.id); // luật 5
          if (ketLuanPhanHoi(kq.phanHoi) !== "nghi_gia")
            ms.hetGioCho.splice(i, 1);
        }
        return null;
      }
      if (!nonceTuMoiPhanHoi) ms.biet(kq.phanHoi.nonce_moi);
      const kl = ketLuanPhanHoi(kq.phanHoi);
      if (kl !== "nghi_gia") ms.dangCho = undefined; // xong / khong_lam / chet: đóng, không ký lại
      return kl;
    },
  };
  return ms;
}

/**
 * Thời gian trôi cùng lúc ở thiết bị và server (hai đồng hồ khác gốc); trangthai thiết bị gửi trong lúc
 * đó tới server ngay, đúng thời điểm (trễ mạng 0).
 */
function troiCung(
  tb: ReturnType<typeof thietBi>,
  ms: ReturnType<typeof mayChu>,
  thoiGian: number,
) {
  const lech = ms.bayGio - tb.bayGio;
  const tu = tb.trangThai.length;
  tb.troi(thoiGian);
  for (const tt of tb.trangThai.slice(tu)) {
    ms.bayGio = tt.luc + lech;
    ms.nhanTrangThai(tt.nonce);
  }
  ms.bayGio = tb.bayGio + lech;
}

/** Server nhận phanhoi: kiểm chữ ký trước, rồi mới kết luận. */
const ketLuan = (ph: PhanHoiV2 | null, cua = "cua-chinh"): KetLuan => {
  const kq = kiemPhanHoi(K(cua), NHA, cua, ph);
  assert.equal(
    kq.loai,
    "hop_le",
    "phanhoi do thiết bị ký phải qua kiemPhanHoi",
  );
  return ketLuanPhanHoi((kq as { phanHoi: PhanHoiV2 }).phanHoi);
};

test("ketLuanPhanHoi: mỗi mã lydo thuộc đúng một kết luận", () => {
  const mong: Record<KetLuan, readonly string[]> = {
    xong: LYDO_XONG,
    khong_lam: LYDO_KHONG_LAM,
    chet: ["nonce_cu"],
    nghi_gia: LYDO_TU_CHOI.filter((x) => x !== "nonce_cu"),
  };
  assert.deepEqual(
    [...mong.nghi_gia].sort(),
    ["ky_sai", "khong_ho_tro", "sai_dinh_dang", "sai_tham_so"].sort(),
  );
  let dem = 0;
  for (const [kl, ds] of Object.entries(mong))
    for (const lydo of ds) {
      assert.equal(ketLuanPhanHoi({ lydo: lydo as MaLyDo }), kl, lydo);
      dem++;
    }
  assert.equal(dem, MA_LYDO.length); // không mã nào bị sót hay thuộc hai nhóm
});

test("tin rác mang trùng id lệnh đang chờ: phanhoi từ chối có chữ ký thật nhưng KHÔNG đóng được lệnh", () => {
  const tb = thietBi();
  const k = K("cua-chinh");
  // server ký lệnh mo X; kẻ có quyền đọc/ghi `lenh` giữ X lại, chưa cho tới thiết bị
  const X = taoLenh(k, NHA, "cua-chinh", { lenh: "mo", nonce: tb.nonce });
  const tinRac: [string, Record<string, unknown>][] = [
    ["ky_sai", { id: X.id, lenh: "mo", nonce: X.nonce, ky: "0".repeat(64) }],
    ["ky_sai", { ...X, lenh: "trang_thai" }], // chép nguyên chữ ký thật của X, đổi tên lệnh
    ["sai_dinh_dang", { id: X.id, lenh: "mo", nonce: X.nonce }],
    ["khong_ho_tro", { ...X, lenh: "mo_het" }],
    [
      "sai_tham_so",
      { id: X.id, lenh: "them_the", nonce: X.nonce, uid: "x", ky: X.ky },
    ],
  ];
  let soRac = 0;
  for (const [lydo, tin] of tinRac) {
    tb.nhan({ id: `rac${soRac++}`, lenh: "mo" }); // tin rác id khác: xóa idCuoi để tin sau không bị coi là gửi lại
    const ph = tb.nhan(tin);
    assert.equal(ph?.lydo, lydo);
    assert.equal(ph?.id, X.id);
    assert.equal(ketLuan(ph), "nghi_gia", lydo); // lệnh X vẫn chờ, ghi nhật ký bảo mật
    assert.equal(ph?.nonce_moi, X.nonce); // nonce chưa bị tiêu
  }
  // kẻ đó thả X: thiết bị làm, server vẫn đang chờ X nên nhận đúng kết luận thật
  tb.nhan({ id: `rac${soRac++}`, lenh: "mo" });
  const ph = tb.nhan(X);
  assert.equal(ph?.lydo, "da_mo");
  assert.equal(ketLuan(ph), "xong");
  assert.deepEqual(tb.daLam, ["mo"]);
});

test("nonce sống tối đa một lần nối / một nhịp: lệnh lỡ hoặc bị giữ rồi phát lại -> nonce_cu, server đóng (chet), KHÔNG tự ký lại", () => {
  const tb = thietBi();
  const ms = mayChu();
  ms.nhanTrangThai(tb.nonce);
  // (a) thiết bị rớt mạng nên lỡ X (broker vứt tin QoS 1 vì phiên sạch). Nối lại -> nonce mới ngay khi có
  // CONNACK, trước khi xét tin nào tới. Kẻ có quyền đọc/ghi `lenh` đã chép X thì giờ phát lại (hoặc X là
  // tin retained).
  const X = ms.bam({ lenh: "mo" })!;
  tb.noiLai();
  const ph = tb.nhan(X);
  assert.equal(ph?.lydo, "nonce_cu");
  assert.deepEqual(tb.daLam, []); // cửa không mở
  assert.equal(ms.nhanPhanHoi(ph), "chet"); // X không bao giờ dùng được nữa
  assert.equal(ms.dangCho, undefined); // đóng lệnh
  assert.equal(ms.daKy.length, 1); // KHÔNG tự thử lại: nonce_cu không cho biết X đã làm hay chưa (test dưới)
  // người dùng xem cửa rồi TỰ bấm lại: lệnh mới, id mới, nonce = nonce_moi của phanhoi đã kiểm chữ ký
  const X2 = ms.bam({ lenh: "mo" })!;
  assert.notEqual(X2.id, X.id);
  assert.equal(X2.nonce, ph!.nonce_moi);
  assert.equal(ms.nhanPhanHoi(tb.nhan(X2)), "xong");
  assert.deepEqual(tb.daLam, ["mo"]);
  assert.equal(tb.nhan(X)?.lydo, "nonce_cu"); // X vẫn chết

  // (b) thiết bị không rớt mạng, nhưng Y bị giữ qua một nhịp trangthai (nhịp đổi nonce) -> chết
  const Y = ms.bam({ lenh: "mo" })!;
  tb.troi(NHIP_TRANG_THAI_GIAY * 1000); // nonce đủ 60 s tuổi (tính từ lần đổi sau X2) -> đổi
  const phY = tb.nhan(Y);
  assert.equal(phY?.lydo, "nonce_cu");
  assert.equal(ms.nhanPhanHoi(phY), "chet");
  assert.deepEqual(tb.daLam, ["mo"]);

  // đối chứng: chưa qua nhịp nào, chưa nối lại thì lệnh tới muộn vẫn hợp lệ — vì vậy lệnh bị giữ sống
  // tối đa một nhịp (+ lúc loop() bị chặn), không phải vô thời hạn như khi chỉ đổi nonce lúc boot / sau lệnh
  const Z = ms.bam({ lenh: "trang_thai" })!;
  assert.equal(tb.nhan(Z)?.lydo, "da_gui_trang_thai");
});

test("kẻ giữ broker vứt phanhoi da_mo rồi phát lại X: server kết luận chet, KHÔNG tự ký lại -> cửa mở đúng 1 lần", () => {
  const tb = thietBi();
  const ms = mayChu();
  ms.nhanTrangThai(tb.nonce);
  const X = ms.bam({ lenh: "mo" })!; // người dùng bấm "Mở" MỘT lần
  assert.equal(tb.nhan(X)?.lydo, "da_mo"); // kẻ đó chuyển X tới: cửa mở lần 1, phanhoi da_mo bị VỨT
  assert.equal(ms.nhanPhanHoi(tb.nhan({ id: "rac1", lenh: "mo" })), null); // tin rác id khác: xóa idCuoi
  const ph = tb.nhan(X)!; // phát lại X
  assert.equal(ph.lydo, "nonce_cu"); // chữ ký thật — giống hệt trường hợp X chưa từng được làm ở test trên
  assert.equal(ms.nhanPhanHoi(ph), "chet");
  assert.equal(ms.dangCho, undefined);
  assert.equal(ms.daKy.length, 1); // server không ký thêm lệnh nào
  assert.deepEqual(tb.daLam, ["mo"]); // cửa mở đúng 1 lần
  assert.match(NHAN_KET_LUAN.chet, /chưa chắc/); // báo "không rõ đã làm chưa", không báo "xong"

  // Đối chứng — luật cũ "chet -> tự thử lại một lần bằng nonce_moi": cửa mở lần 2, server chỉ thấy 1 lần xong
  const X2 = taoLenh(K("cua-chinh"), NHA, "cua-chinh", {
    lenh: "mo",
    nonce: ph.nonce_moi,
  });
  assert.equal(ketLuan(tb.nhan(X2)), "xong");
  assert.deepEqual(tb.daLam, ["mo", "mo"]);
});

test("luật 2: server nhớ CẢ TẬP nonce đã ký — trangthai giả đưa lại nonce thật N1 không làm server ký lệnh thứ hai trên N1", () => {
  const tb = thietBi();
  const ms = mayChu();
  const N1 = tb.nonce;
  const xoaThe = { lenh: "xoa_the", uid: "11:22:33:44" }; // thẻ bị mất
  ms.nhanTrangThai(N1);
  const X = ms.bam({ lenh: "mo" })!; // kẻ giữ broker GIỮ X
  ms.hetGio();
  assert.equal(ms.bam(xoaThe), null); // N1 đã ký X: chờ nonce mới
  assert.equal(ms.choKyCuoi, "da_ky");
  const N_GIA = "6e6f6e6365676961";
  ms.nhanTrangThai(N_GIA); // trangthai giả (không ký)
  const Y = ms.bam(xoaThe)!; // kẻ đó VỨT Y
  assert.equal(Y.nonce, N_GIA);
  ms.hetGio();
  ms.nhanTrangThai(N1); // đăng lại trangthai mang nonce thật N1 (thiết bị vẫn ở N1, mới qua 20 s)
  assert.equal(ms.bam(xoaThe), null); // N1 nằm trong tập đã ký: KHÔNG ký Z
  assert.equal(ms.choKyCuoi, "da_ky");
  assert.equal(ms.daKy.filter((l) => l.nonce === N1).length, 1);
  assert.equal(tb.nonce, N1);

  // Đối chứng — nhớ mỗi "nonce ký gần nhất" (N_GIA khác N1) thì Z được ký, và thiết bị có HAI lệnh cùng
  // sống trên N1: kẻ đó thả X (mo cũ), vứt Z (xoa_the) — đúng điều luật 2 định chặn
  const Z = taoLenh(K("cua-chinh"), NHA, "cua-chinh", {
    ...xoaThe,
    nonce: N1,
  } as LenhCanTao);
  const nc = nguCanh("cua-chinh", tb.nonce);
  assert.equal(kiemLenh(X, nc).loai, "hop_le");
  assert.equal(kiemLenh(Z, nc).loai, "hop_le");
});

test("nhịp đổi nonce đếm từ lần ĐỔI NONCE cuối: trangthai vì cửa mở / tự khóa không dời nhịp; đếm từ lần gửi thì nonce sống mãi và server báo quá tuổi", () => {
  // cửa dùng liên tục: cứ 20 s mở một lần (trangthai "mo"), 4 s sau tự khóa (trangthai "khoa") — 10 phút
  const dungLienTuc = (
    tb: ReturnType<typeof thietBi>,
    ms: ReturnType<typeof mayChu>,
  ) => {
    for (let i = 0; i < 30; i++) {
      troiCung(tb, ms, 16_000);
      tb.doiTrangThai();
      ms.nhanTrangThai(tb.nonce);
      troiCung(tb, ms, 4_000);
      tb.doiTrangThai();
      ms.nhanTrangThai(tb.nonce);
    }
  };

  const tb = thietBi();
  const ms = mayChu();
  tb.noiLai();
  ms.nhanTrangThai(tb.nonce);
  const N0 = tb.nonce;
  dungLienTuc(tb, ms);
  assert.equal(tb.bayGio, 600_000);
  // nonce đổi đúng lúc đủ 60 s tuổi: mọi trangthai trước giây 60 mang N0, từ giây 60 mang nonce khác
  for (const tt of tb.trangThai)
    assert.equal(
      tt.nonce === N0,
      tt.luc < NHIP_TRANG_THAI_GIAY * 1000,
      `giây ${tt.luc / 1000}`,
    );
  // tuổi của nonce trong mọi trangthai < một nhịp (mô hình không chặn loop()); server không báo động
  const lucDau = new Map<string, number>();
  for (const tt of tb.trangThai) {
    if (!lucDau.has(tt.nonce)) lucDau.set(tt.nonce, tt.luc);
    assert.equal(
      tt.luc - lucDau.get(tt.nonce)! < NHIP_TRANG_THAI_GIAY * 1000,
      true,
    );
  }
  assert.equal(lucDau.size, 11); // nối + 10 nhịp trong 600 s
  assert.deepEqual(ms.canhBao, []);
  assert.notEqual(ms.bam({ lenh: "mo" }), null);

  // Đối chứng — firmware đếm nhịp từ lần GỬI trangthai cuối: cửa dùng dưới 60 s một lần thì nonce không đổi
  const sai = thietBi("cua-chinh", { demTuLanGui: true });
  const msSai = mayChu();
  sai.noiLai();
  msSai.nhanTrangThai(sai.nonce);
  const S0 = sai.nonce;
  dungLienTuc(sai, msSai);
  assert.equal(sai.nonce, S0); // 10 phút vẫn một nonce: lệnh bị giữ sống mãi, luật 1 mất
  // server phát hiện: trangthai vẫn mang S0 khi S0 đã ≥ TUOI_NONCE_SERVER_GIAY tuổi phía server -> báo động
  assert.equal(msSai.canhBao.length > 0, true);
  assert.equal(
    msSai.canhBao.every((n) => n === S0),
    true,
  );
  assert.equal(msSai.bam({ lenh: "mo" }), null); // không ký với nonce quá tuổi
  assert.equal(msSai.choKyCuoi, "qua_tuoi");
});

test("luật 2 không phụ thuộc firmware: thiết bị lỗi không đổi nonce, 10 phút sau trangthai đưa lại N1 -> server vẫn không ký Z trên N1", () => {
  const tb = thietBi("cua-chinh", { demTuLanGui: true }); // firmware lỗi
  const ms = mayChu();
  tb.noiLai();
  const N1 = tb.nonce;
  ms.nhanTrangThai(N1);
  const X = ms.bam({ lenh: "mo" })!; // kẻ giữ broker GIỮ X
  ms.hetGio();
  for (let i = 0; i < 20; i++) {
    troiCung(tb, ms, 30_000);
    tb.doiTrangThai(); // quẹt sai, cửa mở bằng nút… -> trangthai vẫn mang N1
    ms.nhanTrangThai(tb.nonce);
  }
  assert.equal(tb.nonce, N1);
  // sổ nonce không quên theo thời gian: N1 vẫn là "đã ký" (bản cũ quên sau 120 s rồi ký Z ở đây)
  assert.equal(ms.bam({ lenh: "xoa_the", uid: "11:22:33:44" }), null);
  assert.equal(ms.choKyCuoi, "da_ky");
  assert.equal(ms.daKy.length, 1);
  assert.equal(ms.canhBao.includes(N1), true); // và báo "thiết bị không đổi nonce theo nhịp"
  assert.equal(kiemLenh(X, nguCanh("cua-chinh", tb.nonce)).loai, "hop_le"); // X còn sống — lỗi của firmware
});

test("luật 8: server khởi động lại khi kẻ giữ broker đang giữ X(N1) — 100 s đầu không ký; sau đó N1 đã chết (firmware đúng) hoặc đã quá tuổi (firmware lỗi)", () => {
  const xoaThe = { lenh: "xoa_the", uid: "11:22:33:44" }; // thẻ bị mất
  for (const firmwareLoi of [false, true]) {
    const ten = firmwareLoi ? "firmware lỗi" : "firmware đúng";
    const tb = thietBi("cua-chinh", { demTuLanGui: firmwareLoi });
    tb.noiLai();
    const N1 = tb.nonce;
    const cu = mayChu();
    cu.nhanTrangThai(N1);
    const X = cu.bam({ lenh: "mo" })!; // kẻ giữ broker GIỮ X
    // tiến trình server chạy lại (tsx watch / crash / Ctrl+C): sổ nonce trong RAM mất, performance.now() đếm lại
    const ms = mayChu("cua-chinh", 0);
    ms.nhanTrangThai(N1); // trangthai retained vẫn mang N1
    assert.equal(ms.bam(xoaThe), null, ten);
    assert.equal(ms.choKyCuoi, "vua_khoi_dong", ten);
    for (let i = 0; i < 5; i++) {
      troiCung(tb, ms, 20_000);
      tb.doiTrangThai(); // cửa vẫn được dùng
      ms.nhanTrangThai(tb.nonce);
      if (ms.bayGio < TUOI_NONCE_SERVER_GIAY * 1000)
        assert.equal(ms.bam(xoaThe), null, `${ten}, giây ${ms.bayGio / 1000}`);
    }
    assert.equal(ms.bayGio, TUOI_NONCE_SERVER_GIAY * 1000);
    const Z = ms.bam(xoaThe);
    if (!firmwareLoi) {
      // firmware đúng: N1 đã đổi ở giây 60, server ký Z trên nonce mới; X chết
      assert.notEqual(Z, null, ten);
      assert.notEqual(Z!.nonce, N1);
      assert.equal(tb.nhan(X)?.lydo, "nonce_cu");
      assert.equal(tb.nhan(Z)?.lydo, "da_xoa_the");
    } else {
      // firmware lỗi: thiết bị vẫn ở N1, nhưng N1 đã 100 s tuổi phía server -> không ký, báo động
      assert.equal(Z, null, ten);
      assert.equal(ms.choKyCuoi, "qua_tuoi");
      assert.equal(ms.canhBao.includes(N1), true);
    }
    assert.deepEqual(tb.daLam, firmwareLoi ? [] : ["xoa_the"], ten);
  }
  // Đối chứng — không có luật 8: server mới ký ngay Z trên N1 -> hai lệnh cùng sống trên N1
  const tb = thietBi();
  tb.noiLai();
  const cu = mayChu();
  cu.nhanTrangThai(tb.nonce);
  const X = cu.bam({ lenh: "mo" })!;
  const khongLuat8 = mayChu("cua-chinh", -1e9);
  khongLuat8.nhanTrangThai(tb.nonce);
  const Z = khongLuat8.bam(xoaThe)!;
  assert.equal(Z.nonce, X.nonce);
  const nc = nguCanh("cua-chinh", tb.nonce);
  assert.equal(kiemLenh(X, nc).loai, "hop_le");
  assert.equal(kiemLenh(Z, nc).loai, "hop_le");
});

test("luật 3: phanhoi thật cũ đem phát lại vẫn qua kiemPhanHoi, nhưng server KHÔNG lấy nonce_moi của nó — không báo động nhầm, không bị chặn ký", () => {
  /** Kẻ ghi được `lenh` ghi lại 2 phanhoi thật (ky_sai của tin rác, da_mo của lệnh X), 150 s sau phát lại. */
  const kichBan = (ms: ReturnType<typeof mayChu>) => {
    const tb = thietBi();
    tb.noiLai();
    ms.nhanTrangThai(tb.nonce);
    const N0 = tb.nonce;
    const phRac = tb.nhan({
      id: "rac1",
      lenh: "mo",
      nonce: N0,
      ky: "0".repeat(64),
    })!;
    assert.equal(phRac.lydo, "ky_sai"); // chữ ký thật của thiết bị, nonce_moi = N0
    assert.equal(ms.nhanPhanHoi(phRac), null);
    const X = ms.bam({ lenh: "mo" })!;
    const phX = tb.nhan(X)!;
    assert.equal(ms.nhanPhanHoi(phX), "xong");
    troiCung(tb, ms, 150_000); // thiết bị đổi nonce đúng nhịp ở giây 60, 120; server nhận trangthai
    assert.equal(ms.nonce, tb.nonce);
    for (const ph of [phRac, phX]) {
      assert.equal(
        kiemPhanHoi(K("cua-chinh"), NHA, "cua-chinh", ph).loai,
        "hop_le",
      ); // phanhoi không có gì chống phát lại
      assert.equal(ms.nhanPhanHoi(ph), null); // không khớp lệnh đang chờ: không đóng / mở gì
    }
    return { tb, N0, nonceMoiX: phX.nonce_moi };
  };

  const ms = mayChu();
  const { tb } = kichBan(ms);
  assert.equal(ms.nonce, tb.nonce); // nonce của server không bị kéo về nonce cũ
  assert.deepEqual(ms.canhBao, []); // không báo nhầm "thiết bị không đổi nonce theo nhịp"
  const Y = ms.bam({ lenh: "mo" })!; // lệnh kế tiếp ký ngay, đúng nonce hiện tại
  assert.equal(ms.nhanPhanHoi(tb.nhan(Y)), "xong");

  // Luật 5: phanhoi thật tới SAU khi hết giờ chờ (kẻ giữ broker giữ Z rồi giữ cả phanhoi 110 s) → cảnh
  // báo trễ, và cũng không lấy nonce_moi (đã cũ 110 s)
  const Z = ms.bam({ lenh: "trang_thai" })!;
  ms.hetGio();
  const phZ = tb.nhan(Z)!;
  assert.equal(phZ.lydo, "da_gui_trang_thai");
  ms.nhanTrangThai(tb.nonce); // trangthai sau lệnh hợp lệ vẫn tới
  troiCung(tb, ms, 110_000);
  assert.equal(ms.nhanPhanHoi(phZ), null);
  assert.deepEqual(ms.treCanhBao, [Z.id]);
  assert.equal(ms.nhanPhanHoi(phZ), null); // phát lại lần nữa: mỗi id chỉ cảnh báo một lần
  assert.deepEqual(ms.treCanhBao, [Z.id]);
  assert.equal(ms.nonce, tb.nonce);
  assert.deepEqual(ms.canhBao, []);
  assert.notEqual(ms.bam({ lenh: "mo" }), null);

  // Đối chứng — server lấy nonce_moi của MỌI phanhoi qua kiemPhanHoi (biet() trước khi so id): phát lại
  // phanhoi cũ kéo nonce về N0 / nonce sau X → báo động giả "lỗi firmware" và không ký được tới trangthai sau
  const sai = mayChu("cua-chinh", undefined, { nonceTuMoiPhanHoi: true });
  const { N0, nonceMoiX } = kichBan(sai);
  assert.deepEqual(sai.canhBao, [N0, nonceMoiX]);
  assert.equal(sai.bam({ lenh: "mo" }), null);
  assert.equal(sai.choKyCuoi, "qua_tuoi");
});

test("luật 10: hai tiến trình ký (hai sổ nonce) ký được hai lệnh trên cùng N1; giuQuyenKy chỉ cho một tiến trình ký", () => {
  // Đối chứng: hai server cùng giữ K_goc (hai Vite khác cổng, hai laptop chép khoa-hmac.txt) = hai sổ
  const tb = thietBi();
  tb.noiLai();
  const A = mayChu();
  const B = mayChu();
  A.nhanTrangThai(tb.nonce);
  B.nhanTrangThai(tb.nonce);
  const X = A.bam({ lenh: "mo" })!;
  const Z = B.bam({ lenh: "xoa_the", uid: "11:22:33:44" })!; // sổ B không biết A đã ký trên N1
  assert.equal(X.nonce, Z.nonce);
  const nc = nguCanh("cua-chinh", tb.nonce);
  assert.equal(kiemLenh(X, nc).loai, "hop_le");
  assert.equal(kiemLenh(Z, nc).loai, "hop_le"); // hai lệnh cùng sống trên N1 — điều luật 2 định chặn

  type Duoc = Extract<QuyenKy, { loai: "duoc" }>;
  const thuMuc = mkdtempSync(join(tmpdir(), "quyen-ky-"));
  try {
    const f = join(thuMuc, "may-ky.lock");
    const song = new Set([111, 222, 333]);
    const conSong = (p: number) => song.has(p);
    const lay = (pid: number) => {
      const q = giuQuyenKy(f, pid, conSong);
      assert.equal(q.loai, "duoc", `pid ${pid}`);
      return q as Duoc;
    };
    const a = lay(111);
    assert.equal(readFileSync(f, "utf8"), "111");
    assert.equal(a.conGiu(), true);
    assert.deepEqual(giuQuyenKy(f, 222, conSong), {
      loai: "may_khac_dang_ky",
      pid: 111,
    }); // server thứ hai: không ký, báo "đã có server khác đang ký (pid 111)"
    assert.equal(readFileSync(f, "utf8"), "111"); // và không đụng vào file
    assert.equal(lay(111).conGiu(), true); // Vite khởi động lại server trong cùng tiến trình: lấy lại
    // 111 crash, không kịp tha → 222 lấy lại; nếu 111 vẫn còn chạy thì conGiu() = false nên thôi ký
    song.delete(111);
    const b = lay(222);
    assert.equal(a.conGiu(), false);
    a.tha(); // không xóa file của 222
    assert.equal(readFileSync(f, "utf8"), "222");
    assert.equal(b.conGiu(), true);
    // tha() của chủ file xóa file; sau đó bên khác lấy được
    b.tha();
    assert.equal(b.conGiu(), false);
    const c = lay(333);
    // nội dung hỏng (file rỗng, chữ, số âm) → coi như của tiến trình đã chết
    for (const hong of ["", "rac", "-5", "0", "12abc"]) {
      writeFileSync(f, hong);
      assert.equal(c.conGiu(), false, JSON.stringify(hong));
      assert.equal(lay(333).conGiu(), true, JSON.stringify(hong));
    }
    c.tha();
    // mặc định: pid của chính tiến trình này + pidConSong thật
    const d = giuQuyenKy(f);
    assert.equal(d.loai, "duoc");
    assert.equal(readFileSync(f, "utf8"), String(process.pid));
    (d as Duoc).tha();
    // thư mục không có → ném lỗi (không ký mà không có khóa), không nuốt lỗi
    assert.throws(() => giuQuyenKy(join(thuMuc, "khong-co", "may-ky.lock")));
  } finally {
    rmSync(thuMuc, { recursive: true, force: true });
  }
  // pidConSong thật (cả trên Windows): tiến trình này còn sống; tiến trình con đã thoát thì không
  assert.equal(pidConSong(process.pid), true);
  const con = spawnSync(process.execPath, ["-e", ""]);
  assert.equal(typeof con.pid, "number");
  assert.equal(pidConSong(con.pid!), false);
});

test("nhoNonceDaKy: nhớ theo số lượng, không quên theo thời gian; tuổi phía server; vừa khởi động; ký khi chưa được thì ném lỗi", () => {
  assert.equal(
    TUOI_NONCE_TOI_DA_GIAY,
    NHIP_TRANG_THAI_GIAY + CHAN_LOOP_TOI_DA_GIAY,
  );
  assert.equal(
    TUOI_NONCE_SERVER_GIAY,
    TUOI_NONCE_TOI_DA_GIAY + DU_TRE_MANG_GIAY,
  );
  assert.equal(NHO_LENH_HET_GIO_MS > TUOI_NONCE_SERVER_GIAY * 1000, true);
  assert.equal(NHO_NONCE_TOI_DA >= 64, true);
  const T = TUOI_NONCE_SERVER_GIAY * 1000;
  const nho = nhoNonceDaKy(0, 4);
  const N = "0123456789abcdef";
  const M = "fedcba9876543210";
  // luật 8: chưa đủ T kể từ lúc khởi động thì không ký gì
  assert.equal(nho.thay(N, 0), "moi");
  assert.equal(nho.choKy(N, T - 1), "vua_khoi_dong");
  assert.throws(() => nho.ghi(N, T - 1), /vua_khoi_dong/);
  // tuổi phía server tính từ lúc thấy lần đầu (N thấy ở 0 -> đến T là quá tuổi)
  assert.equal(nho.thay(N, T - 1), "con_song");
  assert.equal(nho.choKy(N, T), "qua_tuoi");
  assert.equal(nho.thay(N, T), "qua_tuoi"); // thiết bị vẫn đưa N ra -> server báo động
  assert.equal(nho.choKy(M, T), "chua_thay"); // chỉ ký nonce đã thấy qua trangthai / nonce_moi
  assert.equal(nho.thay(M, T), "moi");
  assert.equal(nho.choKy(M, 2 * T - 1), "duoc");
  // luật 2: đã ký thì không bao giờ ký thêm — kể cả rất lâu sau
  nho.ghi(M, T);
  assert.equal(nho.daKy(M), true);
  assert.equal(nho.choKy(M, T), "da_ky");
  assert.throws(() => nho.ghi(M, T + 1), /luật 2/);
  assert.equal(nho.choKy(M, 1e12), "da_ky");
  // giới hạn theo số lượng: giữ toiDa (4) nonce đã ký gần nhất
  const ds = ["1", "2", "3", "4"].map((c) => c.repeat(16));
  for (const n of ds) {
    nho.thay(n, 2 * T);
    nho.ghi(n, 2 * T);
  }
  assert.equal(nho.soLuong(), 4);
  assert.equal(nho.daKy(M), false); // cũ nhất bị bỏ (cần thêm 4 lần người dùng bấm)
  assert.equal(
    ds.every((n) => nho.daKy(n)),
    true,
  );
  assert.throws(() => nho.thay("XYZ", 0));
  assert.throws(() => nho.ghi("XYZ", 0));
  // mặc định lucKhoiDong = performance.now(): sổ mới tạo chưa cho ký
  assert.equal(nhoNonceDaKy().choKy(N, performance.now()), "vua_khoi_dong");
});

// ---------------------------------------------------------------- đọc K_goc từ file

test("docKGoc: nhận file có xuống dòng / CRLF / BOM / khoảng trắng; báo lỗi không lộ nội dung", () => {
  const thuMuc = mkdtempSync(join(tmpdir(), "kgoc-"));
  try {
    const ghi = (ten: string, noiDung: string) => {
      const p = join(thuMuc, ten);
      writeFileSync(p, noiDung, "utf8");
      return p;
    };
    const dung: [string, string][] = [
      ["tran", V.k_goc_hex],
      ["lf", V.k_goc_hex + "\n"], // như broker/tao-tai-khoan.sh ghi (65 byte)
      ["crlf", V.k_goc_hex + "\r\n"],
      ["bom", "﻿" + V.k_goc_hex + "\r\n"], // Notepad
      ["cach", "  " + V.k_goc_hex.toUpperCase() + " \n\n"],
    ];
    for (const [ten, noiDung] of dung) {
      const hex = docKGoc(ghi(ten + ".txt", noiDung));
      assert.equal(hex.toLowerCase(), V.k_goc_hex, ten);
      assert.deepEqual(khoaCua(hex, NHA, "cua-chinh"), K("cua-chinh"), ten);
    }
    const sai = [
      "ab".repeat(31) + "zz", // 64 ký tự nhưng không phải hex
      V.k_goc_hex.slice(2) + "\n", // thiếu 1 byte
      V.k_goc_hex + "00",
      V.k_goc_hex.slice(0, 32) + " " + V.k_goc_hex.slice(32), // khoảng trắng ở giữa
    ];
    for (const noiDung of sai)
      assert.throws(
        () => docKGoc(ghi("sai.txt", noiDung)),
        (e: Error) =>
          !e.message.includes(noiDung.trim().slice(0, 16)) &&
          /64 ký tự hex/.test(e.message),
      );
    assert.throws(() => docKGoc(join(thuMuc, "khong-co.txt")));
  } finally {
    rmSync(thuMuc, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- phanhoi bị sửa

test("phanhoi bị sửa (ok, lydo, id, nonce_moi, chữ ký, khóa cửa khác) đều không được tin", () => {
  const ca = V.phan_hoi[0];
  const k = K(ca.cua);
  const loai = (tin: unknown, kk = k) => kiemPhanHoi(kk, NHA, ca.cua, tin).loai;
  assert.equal(loai({ ...ca.tin, ok: !ca.tin.ok }), "sai_dinh_dang"); // ok lệch với lydo
  assert.equal(loai({ ...ca.tin, lydo: "da_huy_khoa_tam" }), "ky_sai");
  assert.equal(loai({ ...ca.tin, id: "khac1" }), "ky_sai");
  assert.equal(loai({ ...ca.tin, nonce_moi: "0000000000000000" }), "ky_sai");
  assert.equal(loai({ ...ca.tin, ky: "f".repeat(64) }), "ky_sai");
  assert.equal(loai(ca.tin, K("cua-sau")), "ky_sai");
  assert.equal(loai({ ...ca.tin, t: 1 }), "hop_le"); // t không nằm trong chữ ký — chỉ để hiển thị
  assert.equal(
    loai({ id: "a1", ok: true, lydo: "Da mo cua", t: 1 }),
    "sai_dinh_dang",
  ); // phanhoi v1
});

// ---------------------------------------------------------------- tương thích ngược (schema đọc)

const TT_V1 = {
  t: 1790846460,
  boot: 3,
  cua: "khoa",
  che_do: "khoa_tam",
  sai: 5,
  so_the: 1,
  van_tay: true,
  so_van_tay: 2,
  ip: "10.0.2.15",
  rssi: -45,
  fw: "bai5-1.0",
};
const TT_V2 = {
  ...TT_V1,
  fw: "nop-2.0",
  nonce: "0123456789abcdef",
  uptime: 3600,
  heap: 182344,
  con_lai: 17,
  muc_khoa: 1,
  hai_lop: false,
};

test("schema đọc vẫn nhận thiết bị v1 (Bài 5, thiet-bi-gia.py) lẫn v2", () => {
  const v1 = TrangThaiSchema.parse(TT_V1);
  assert.equal(laThietBiV2(v1), false);
  const v2 = TrangThaiSchema.parse(TT_V2);
  assert.equal(laThietBiV2(v2), true);
  assert.equal(v2.con_lai, 17); // trường v2 giữ lại, không bị Zod lọc mất
  assert.equal(TrangThaiV2Schema.safeParse(TT_V1).success, false);
  assert.equal(TrangThaiV2Schema.safeParse(TT_V2).success, true);
  assert.equal(
    TrangThaiSchema.safeParse({ ...TT_V2, nonce: "XYZ" }).success,
    false,
  );

  assert.equal(
    PhanHoiSchema.safeParse({ id: "a1", ok: true, lydo: "Da mo cua", t: 1 })
      .success,
    true,
  );
  for (const ca of V.phan_hoi)
    assert.equal(PhanHoiSchema.safeParse(ca.tin).success, true);
  assert.equal(
    PhanHoiV2Schema.safeParse({ ...V.phan_hoi[0].tin, lydo: "Da mo cua" })
      .success,
    false,
  );
  assert.equal(
    PhanHoiV2Schema.safeParse({ ...V.phan_hoi[1].tin, id: "" }).success,
    false,
  ); // id "" chỉ đi với sai_dinh_dang
});

test("nhãn lydo: mã v2 ra tiếng Việt, câu v1 và mã lạ giữ nguyên", () => {
  for (const ma of MA_LYDO) assert.equal(nhanLyDo(ma), NHAN_LYDO[ma]);
  assert.equal(nhanLyDo("da_mo"), "Đã mở cửa");
  assert.equal(nhanLyDo("Da mo cua"), "Da mo cua");
  assert.equal(nhanLyDo("constructor"), "constructor");
});
