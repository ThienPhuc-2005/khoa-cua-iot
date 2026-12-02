// Thống kê + phân tích nhật ký bằng SQL thật trên SQLite của máy ghi (GET /api/thong-ke).
//
// Quy ước chung của mọi câu truy vấn (xem hằng SQL_* bên dưới — trả kèm trong kết quả để dán vào báo cáo):
// - Chỉ đếm kenh = 'nhatky': `canhbao` là BẢN SAO của một số sự kiện nhatky (cùng boot/stt), đếm cả hai
//   là nhân đôi.
// - Thời điểm = COALESCE(t, nhan_luc / 1000): giờ thiết bị ghi (giây UTC, NTP) nếu có, không thì giờ máy
//   ghi nhận được tin (ms → giây).
// - Giờ Việt Nam: strftime / date(..., 'unixepoch', '+7 hours'). Tham số tu / den là ngày theo giờ VN.
// - Mở bằng 2 lớp (thẻ rồi vân tay trong 10 s): hợp đồng chưa có `cach` riêng, thiết bị ghi
//   cach = 'van_tay' với lydo bắt đầu "Hai lop" (thiet-bi-gia/luat-cua.ts) — truy vấn tách theo lydo.
// - Dữ liệu mô phỏng (mo_phong = 1, do sinh-du-lieu-mau.ts ghi) KHÔNG trộn vào số liệu thật: mặc định chỉ
//   tính dòng thật; tính cả mô phỏng khi gọi với moPhong = true, hoặc khi xem riêng một cửa chỉ có dữ liệu
//   mô phỏng (cua-mau). Như /api/lich-su (mặc định bỏ mô phỏng).
// Phần "nhận xét" là luật cố định trên các con số (không phải học máy), viết rõ ngưỡng trong mã; riêng "khung giờ
// bất thường" là phép thống kê: điểm z của số lượt trong một (ngày, khung giờ) so với chính khung giờ đó ở mọi ngày
// trong khoảng (batThuongTheoGio).
import type { DatabaseSync } from "node:sqlite";

export const MUI_GIO_GIAY = 7 * 3600;
const MAU_NGAY = /^\d{4}-\d{2}-\d{2}$/;
export const KHOANG_TOI_DA_NGAY = 366;
export const MAC_DINH_NGAY = 28;

const CTE = `
WITH su AS (
  SELECT *, COALESCE(t, nhan_luc / 1000) AS ts
  FROM tin
  WHERE nha = :nha AND kenh = 'nhatky' AND (:cua IS NULL OR cua = :cua)
    AND (mo_phong = 0 OR :mo_phong = 1)
    AND COALESCE(t, nhan_luc / 1000) >= :tu AND COALESCE(t, nhan_luc / 1000) < :den
)`;
const GIO_VN = `CAST(strftime('%H', ts, 'unixepoch', '+7 hours') AS INTEGER)`;

export const SQL = {
  tong: `${CTE}
SELECT COUNT(*) AS su_kien,
  COALESCE(SUM(su_kien = 'mo'), 0) AS mo,
  COALESCE(SUM(su_kien = 'mo' AND cach IN ('the', 'van_tay')), 0) AS mo_bang_the_van_tay,
  COALESCE(SUM(su_kien = 'tu_choi'), 0) AS tu_choi,
  COALESCE(SUM(su_kien = 'tu_choi' AND cach IN ('the', 'van_tay')), 0) AS tu_choi_the_van_tay,
  COALESCE(SUM(su_kien = 'khoa_tam'), 0) AS khoa_tam,
  COALESCE(SUM(mo_phong), 0) AS mo_phong
FROM su`,
  theoGio: `${CTE}
SELECT ${GIO_VN} AS gio, COUNT(*) AS so_luot
FROM su WHERE su_kien = 'mo'
GROUP BY gio ORDER BY gio`,
  theoNgay: `${CTE}
SELECT date(ts, 'unixepoch', '+7 hours') AS ngay,
  SUM(su_kien = 'mo') AS mo, SUM(su_kien = 'tu_choi') AS tu_choi, SUM(su_kien = 'khoa_tam') AS khoa_tam
FROM su
GROUP BY ngay ORDER BY ngay`,
  // số lượt mở / từ chối theo (ngày, khung giờ) — đầu vào của phép điểm z (batThuongTheoGio)
  theoNgayGio: `${CTE}
SELECT date(ts, 'unixepoch', '+7 hours') AS ngay, ${GIO_VN} AS gio,
  SUM(su_kien = 'mo') AS mo, SUM(su_kien = 'tu_choi') AS tu_choi
FROM su
GROUP BY ngay, gio`,
  theoCach: `${CTE}
SELECT CASE
    WHEN cach = 'van_tay' AND json_extract(noi_dung, '$.lydo') LIKE 'Hai lop%' THEN 'hai_lop'
    WHEN cach = 'nut' THEN 'exit'
    WHEN cach = 'tu_xa' THEN 'web'
    ELSE COALESCE(cach, 'khac')
  END AS cach_mo, COUNT(*) AS so_luot
FROM su WHERE su_kien = 'mo'
GROUP BY cach_mo ORDER BY so_luot DESC`,
  topThe: `${CTE}
SELECT su.cach AS loai, su.ma AS ma, COUNT(*) AS so_luot, MAX(su.ts) AS lan_cuoi, tn.ten AS ten
FROM su LEFT JOIN the_nguoi tn ON tn.nha = :nha AND tn.loai = su.cach AND tn.ma = su.ma
WHERE su.su_kien = 'mo' AND su.cach IN ('the', 'van_tay') AND su.ma IS NOT NULL
GROUP BY su.cach, su.ma ORDER BY so_luot DESC LIMIT 10`,
  theLa: `${CTE}
SELECT ma, COUNT(*) AS so_lan, MIN(ts) AS dau, MAX(ts) AS cuoi
FROM su
WHERE su_kien = 'tu_choi' AND cach = 'the' AND ma IS NOT NULL
  AND ma NOT IN (SELECT ma FROM su WHERE su_kien = 'mo' AND cach = 'the' AND ma IS NOT NULL)
  AND ma NOT IN (SELECT ma FROM the_nguoi WHERE nha = :nha AND loai = 'the')
GROUP BY ma ORDER BY so_lan DESC LIMIT 10`,
  ngoaiGio: `${CTE}
SELECT ts, cua, cach, ma
FROM su WHERE su_kien = 'mo' AND (${GIO_VN} >= 23 OR ${GIO_VN} < 5)
ORDER BY ts DESC`,
  online: `
WITH hd AS (
  SELECT cua, mo_phong, MAX(moc) AS cuoi_hd FROM (
    SELECT cua, mo_phong, COALESCE(t * 1000, nhan_luc) AS moc
    FROM tin
    WHERE nha = :nha AND (:cua IS NULL OR cua = :cua) AND (mo_phong = 0 OR :mo_phong = 1)
      AND COALESCE(t * 1000, nhan_luc) <= :cuoi_ms
    UNION ALL
    SELECT cua, mo_phong, luc AS moc
    FROM ket_noi
    WHERE nha = :nha AND (:cua IS NULL OR cua = :cua) AND (mo_phong = 0 OR :mo_phong = 1)
      AND luc <= :cuoi_ms
  )
  GROUP BY cua, mo_phong
),
kn AS (
  SELECT k.cua, k.trang_thai, k.luc, k.mo_phong,
    LEAD(k.luc) OVER (PARTITION BY k.cua ORDER BY k.luc, k.id) AS ke,
    COALESCE(hd.cuoi_hd, k.luc) AS cuoi_hd
  FROM ket_noi k
  LEFT JOIN hd ON hd.cua = k.cua AND hd.mo_phong = k.mo_phong
  WHERE k.nha = :nha AND (:cua IS NULL OR k.cua = :cua) AND k.luc < :cuoi_ms
    AND (k.mo_phong = 0 OR :mo_phong = 1)
),
doan AS (
  SELECT cua, trang_thai, luc,
    CASE
      WHEN ke IS NOT NULL THEN MIN(ke, :cuoi_ms)
      WHEN mo_phong = 1 THEN MIN(cuoi_hd, :cuoi_ms)
      WHEN trang_thai = 'online' THEN MIN(cuoi_hd + 86400000, :cuoi_ms)
      ELSE :cuoi_ms
    END AS den_ms
  FROM kn
)
SELECT cua,
  SUM(CASE WHEN trang_thai = 'online'
      THEN MAX(0, den_ms - MAX(luc, :tu_ms)) ELSE 0 END) AS online_ms,
  SUM(MAX(0, den_ms - MAX(luc, :tu_ms))) AS quan_sat_ms
FROM doan
GROUP BY cua ORDER BY cua`,
} as const;

export type MucNhanXet = "thong_tin" | "chu_y" | "canh_bao";

/** Ngưỡng của phép điểm z (ghi ở đây để báo cáo trích được). */
export const Z_NGUONG = 3;
export const Z_SO_LUOT_TOI_THIEU = 3; // ít hơn 3 lượt thì không gọi là bất thường dù z cao
export const Z_SO_NGAY_TOI_THIEU = 7; // dưới 7 ngày thì trung bình / độ lệch theo khung giờ chưa có nghĩa
export type BatThuong = {
  ngay: string;
  gio: number;
  chiSo: "mo" | "tu_choi";
  soLuot: number;
  trungBinh: number;
  doLechChuan: number;
  z: number;
};

/**
 * Khung giờ bất thường (leave-one-out z-score với sàn phân tán Poisson): với mỗi chỉ số (mở, từ chối),
 * mỗi khung giờ h (0–23) và từng ngày i trong N ≥ 7 ngày, tính trung bình μ_{-i} và độ lệch chuẩn mẫu s_{-i}
 * trên N−1 ngày CÒN LẠI (loại ngày i để tránh nghịch lý Samuelson √(N−1) < 3 ở cửa sổ 7 ngày và tránh
 * 2 ngày tấn công tự che nhau). Đặt σ_eff = max(s_{-i}, √max(μ_{-i}, 0.25)) để vừa xử lý khung giờ
 * toàn 0 (s_{-i} = 0 → σ_eff = 0.5) vừa tránh báo giả ở giờ bình thường có μ cao nhưng dao động đều.
 * Bất thường khi z = (x_i − μ_{-i}) / σ_eff ≥ Z_NGUONG và x_i ≥ Z_SO_LUOT_TOI_THIEU. Trả tối đa 10 dòng.
 */
export function batThuongTheoGio(
  dsNgay: string[],
  hang: { ngay: string; gio: number; mo: number; tu_choi: number }[],
): BatThuong[] {
  const n = dsNgay.length;
  if (n < Z_SO_NGAY_TOI_THIEU) return [];
  const ra: BatThuong[] = [];
  const chiMuc = new Map(hang.map((h) => [`${h.ngay}|${h.gio}`, h]));
  for (const chiSo of ["mo", "tu_choi"] as const) {
    for (let gio = 0; gio < 24; gio++) {
      const x = dsNgay.map((ng) => chiMuc.get(`${ng}|${gio}`)?.[chiSo] ?? 0);
      const tong = x.reduce((a, b) => a + b, 0);
      if (tong < Z_SO_LUOT_TOI_THIEU) continue;
      const tongBinhPhuong = x.reduce((a, b) => a + b * b, 0);
      const m = n - 1;
      for (let i = 0; i < n; i++) {
        const v = x[i];
        if (v < Z_SO_LUOT_TOI_THIEU) continue;
        const tb = (tong - v) / m;
        if (v <= tb) continue;
        const phuongSai = Math.max(0, (tongBinhPhuong - v * v - m * tb * tb) / (m - 1));
        const sLoo = Math.sqrt(phuongSai);
        const dl = Math.max(sLoo, Math.sqrt(Math.max(tb, 0.25)));
        const z = (v - tb) / dl;
        if (z >= Z_NGUONG)
          ra.push({
            ngay: dsNgay[i],
            gio,
            chiSo,
            soLuot: v,
            trungBinh: tb,
            doLechChuan: dl,
            z,
          });
      }
    }
  }
  return ra.sort((a, b) => b.z - a.z).slice(0, 10);
}
export type NhanXet = { muc: MucNhanXet; tieuDe: string; chiTiet: string };

/** "2026-10-12" (giờ VN) → giây Unix của 00:00 ngày đó ở +07:00. */
export function giayDauNgayVN(ngay: string): number {
  const [y, m, d] = ngay.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 1000 - MUI_GIO_GIAY;
}
/** Giây Unix → "YYYY-MM-DD" giờ VN. */
export function ngayVN(giay: number): string {
  return new Date((giay + MUI_GIO_GIAY) * 1000).toISOString().slice(0, 10);
}
const gioPhutVN = (giay: number) =>
  new Date((giay + MUI_GIO_GIAY) * 1000).toISOString().slice(11, 16);

// Câu nhận xét hiện thẳng trên giao diện: định dạng như phần còn lại của trang (số kiểu Việt Nam "19,7%",
// ngày "06/10", tên cách mở có dấu) — không lộ mã thô kiểu "van_tay" hay ngày ISO.
const SO_VN = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const SO_VN_2 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const phanTram = (x: number) => `${SO_VN.format(x * 100)}%`;
/** "YYYY-MM-DD" → "dd/mm" (thêm "/yyyy" khi khác năm hiện tại). */
export function ngayNgan(
  ngay: string,
  namNay = new Date().getFullYear(),
): string {
  const [y, m, d] = ngay.split("-");
  return Number(y) === namNay ? `${d}/${m}` : `${d}/${m}/${y}`;
}
const ngayGioNgan = (giay: number, namNay?: number) =>
  `${ngayNgan(ngayVN(giay), namNay)} ${gioPhutVN(giay)}`;
const NHAN_CACH_NX: Record<string, string> = {
  the: "thẻ",
  van_tay: "vân tay",
  nut: "nút Exit",
  tu_xa: "lệnh web",
  serial: "Serial",
  he_thong: "hệ thống",
};

export type ThamSoThongKe = {
  nha: string;
  cua?: string | null;
  tu?: string | null;
  den?: string | null;
  bayGioMs?: number;
  /**
   * Tính cả dữ liệu mô phỏng? Không truyền = tự chọn: chỉ khi `cua` là cửa CHỈ có dữ liệu mô phỏng (xem
   * riêng cua-mau thì mới có gì để xem); mọi trường hợp khác chỉ tính dữ liệu thật.
   */
  moPhong?: boolean | null;
};

/** Kiểm + chuẩn hóa khoảng ngày. Sai → chuỗi lỗi. */
export function khoangNgay(
  tu: string | null | undefined,
  den: string | null | undefined,
  bayGioMs: number,
): { tu: string; den: string; tuGiay: number; denGiay: number } | string {
  const homNay = ngayVN(Math.floor(bayGioMs / 1000));
  const d = den || homNay;
  if (!MAU_NGAY.test(d) || Number.isNaN(giayDauNgayVN(d)))
    return "den phải dạng YYYY-MM-DD";
  const t = tu || ngayVN(giayDauNgayVN(d) - (MAC_DINH_NGAY - 1) * 86400);
  if (!MAU_NGAY.test(t) || Number.isNaN(giayDauNgayVN(t)))
    return "tu phải dạng YYYY-MM-DD";
  // Ngày không có thật (2026-02-31) thì Date.UTC tự trôi sang tháng sau: so lại cho chắc
  if (ngayVN(giayDauNgayVN(t)) !== t || ngayVN(giayDauNgayVN(d)) !== d)
    return "ngày không hợp lệ";
  const tuGiay = giayDauNgayVN(t);
  const denGiay = giayDauNgayVN(d) + 86400; // hết ngày `den`
  if (tuGiay >= denGiay) return "tu phải trước hoặc bằng den";
  if ((denGiay - tuGiay) / 86400 > KHOANG_TOI_DA_NGAY)
    return `khoảng tối đa ${KHOANG_TOI_DA_NGAY} ngày`;
  return { tu: t, den: d, tuGiay, denGiay };
}

export function thongKe(db: DatabaseSync, ts: ThamSoThongKe) {
  const bayGioMs = ts.bayGioMs ?? Date.now();
  const kh = khoangNgay(ts.tu, ts.den, bayGioMs);
  if (typeof kh === "string") throw new Error(kh);
  const all = <T>(sql: string, p: Record<string, string | number | null>) =>
    db.prepare(sql).all(p) as T[];

  const cuaCoDuLieu = all<{
    cua: string;
    co_mo_phong: number;
    chi_mo_phong: number;
    so_tin: number;
  }>(
    `SELECT cua, MAX(mo_phong) AS co_mo_phong, MIN(mo_phong) AS chi_mo_phong, COUNT(*) AS so_tin FROM tin
     WHERE nha = :nha AND kenh = 'nhatky' GROUP BY cua ORDER BY cua`,
    { nha: ts.nha },
  );
  const gomMoPhong =
    ts.moPhong ??
    (ts.cua != null &&
      cuaCoDuLieu.some((c) => c.cua === ts.cua && c.chi_mo_phong === 1));
  const thamSo = {
    nha: ts.nha,
    cua: ts.cua ?? null,
    tu: kh.tuGiay,
    den: kh.denGiay,
    mo_phong: gomMoPhong ? 1 : 0,
  };

  const tong = all<{
    su_kien: number;
    mo: number;
    mo_bang_the_van_tay: number;
    tu_choi: number;
    tu_choi_the_van_tay: number;
    khoa_tam: number;
    mo_phong: number;
  }>(SQL.tong, thamSo)[0];

  const theoGio = new Array<number>(24).fill(0);
  for (const h of all<{ gio: number; so_luot: number }>(SQL.theoGio, thamSo))
    theoGio[h.gio] = h.so_luot;

  const ngayCo = new Map(
    all<{ ngay: string; mo: number; tu_choi: number; khoa_tam: number }>(
      SQL.theoNgay,
      thamSo,
    ).map((h) => [h.ngay, h]),
  );
  const theoNgay: {
    ngay: string;
    mo: number;
    tuChoi: number;
    khoaTam: number;
  }[] = [];
  for (let g = kh.tuGiay; g < kh.denGiay; g += 86400) {
    const ngay = ngayVN(g);
    const h = ngayCo.get(ngay);
    theoNgay.push({
      ngay,
      mo: h?.mo ?? 0,
      tuChoi: h?.tu_choi ?? 0,
      khoaTam: h?.khoa_tam ?? 0,
    });
  }

  const batThuong = batThuongTheoGio(
    theoNgay.map((h) => h.ngay),
    all<{ ngay: string; gio: number; mo: number; tu_choi: number }>(
      SQL.theoNgayGio,
      thamSo,
    ),
  );

  const theoCach = all<{ cach_mo: string; so_luot: number }>(
    SQL.theoCach,
    thamSo,
  ).map((h) => ({ cach: h.cach_mo, soLuot: h.so_luot }));

  const topThe = all<{
    loai: string;
    ma: string;
    so_luot: number;
    lan_cuoi: number;
    ten: string | null;
  }>(SQL.topThe, thamSo).map((h) => ({
    loai: h.loai,
    ma: h.ma,
    ten: h.ten,
    soLuot: h.so_luot,
    lanCuoi: h.lan_cuoi,
  }));

  const theLa = all<{ ma: string; so_lan: number; dau: number; cuoi: number }>(
    SQL.theLa,
    thamSo,
  ).map((h) => ({ ma: h.ma, soLan: h.so_lan, dau: h.dau, cuoi: h.cuoi }));

  const ngoaiGioHang = all<{
    ts: number;
    cua: string;
    cach: string | null;
    ma: string | null;
  }>(SQL.ngoaiGio, thamSo);

  const cuoiMs = Math.min(kh.denGiay * 1000, bayGioMs);
  const online = all<{ cua: string; online_ms: number; quan_sat_ms: number }>(
    SQL.online,
    {
      nha: ts.nha,
      cua: ts.cua ?? null,
      tu_ms: kh.tuGiay * 1000,
      cuoi_ms: cuoiMs,
      mo_phong: thamSo.mo_phong,
    },
  ).map((h) => ({
    cua: h.cua,
    tyLe: h.quan_sat_ms > 0 ? h.online_ms / h.quan_sat_ms : null,
    onlineGiay: Math.round(h.online_ms / 1000),
    quanSatGiay: Math.round(h.quan_sat_ms / 1000),
  }));

  const tyLeTuChoi =
    tong.mo_bang_the_van_tay + tong.tu_choi_the_van_tay > 0
      ? tong.tu_choi_the_van_tay /
        (tong.mo_bang_the_van_tay + tong.tu_choi_the_van_tay)
      : null;

  // Số sự kiện mô phỏng trong khoảng đã BỎ ra (để giao diện nói "đã bỏ N dòng mô phỏng")
  const moPhongDaBo = gomMoPhong
    ? 0
    : (
        db
          .prepare(
            `SELECT COUNT(*) AS n FROM tin
             WHERE nha = :nha AND kenh = 'nhatky' AND (:cua IS NULL OR cua = :cua) AND mo_phong = 1
               AND COALESCE(t, nhan_luc / 1000) >= :tu AND COALESCE(t, nhan_luc / 1000) < :den`,
          )
          .get({
            nha: thamSo.nha,
            cua: thamSo.cua,
            tu: thamSo.tu,
            den: thamSo.den,
          }) as { n: number }
      ).n;

  const namNay = Number(ngayVN(Math.floor(bayGioMs / 1000)).slice(0, 4));
  const nhanXet = phanTich({
    tong,
    theoGio,
    theoNgay,
    batThuong,
    theLa,
    ngoaiGio: ngoaiGioHang,
    online,
    tyLeTuChoi,
    moPhongDaBo,
    namNay,
  });

  return {
    nha: ts.nha,
    cua: ts.cua ?? null,
    /** Các cửa có nhật ký trong CSDL (để giao diện chọn), kèm cờ mô phỏng. */
    cuaCoDuLieu: cuaCoDuLieu.map((h) => ({
      cua: h.cua,
      moPhong: h.co_mo_phong === 1,
      soTin: h.so_tin,
    })),
    /** Số liệu dưới đây có tính dữ liệu mô phỏng không (xem ThamSoThongKe.moPhong). */
    gomMoPhong,
    /** Số sự kiện mô phỏng trong khoảng đã bị bỏ ra (0 khi gomMoPhong). */
    moPhongDaBo,
    tu: kh.tu,
    den: kh.den,
    muiGio: "+07:00",
    /** Số sự kiện trong khoảng là dữ liệu mô phỏng (sinh-du-lieu-mau.ts) — giao diện phải gắn nhãn. */
    moPhong: tong.mo_phong,
    tong: {
      suKien: tong.su_kien,
      mo: tong.mo,
      moBangTheVanTay: tong.mo_bang_the_van_tay,
      tuChoi: tong.tu_choi,
      khoaTam: tong.khoa_tam,
      tyLeTuChoi,
    },
    theoGio,
    theoNgay,
    theoCach,
    topThe,
    theLa,
    ngoaiGio: {
      soLuot: ngoaiGioHang.length,
      ganNhat: ngoaiGioHang.slice(0, 20),
    },
    online,
    /** Khung giờ bất thường theo điểm z (batThuongTheoGio). */
    batThuong,
    nhanXet,
    sql: SQL,
  };
}

/** Luật phân tích — ngưỡng ghi thẳng ở đây để báo cáo trích được. */
export function phanTich(d: {
  tong: {
    su_kien: number;
    mo: number;
    tu_choi: number;
    khoa_tam: number;
    mo_phong: number;
  };
  theoGio: number[];
  theoNgay: { ngay: string; khoaTam: number }[];
  /** Khung giờ bất thường theo điểm z; không truyền = không xét. */
  batThuong?: BatThuong[];
  theLa: { ma: string; soLan: number; dau: number; cuoi: number }[];
  ngoaiGio: { ts: number; cach: string | null; ma: string | null }[];
  online: { cua: string; tyLe: number | null }[];
  tyLeTuChoi: number | null;
  /** Số sự kiện mô phỏng trong khoảng đã bỏ ra khỏi số liệu. */
  moPhongDaBo?: number;
  /** Năm hiện tại dùng để định dạng ngày ngắn (mặc định: năm hệ thống). */
  namNay?: number;
}): NhanXet[] {
  const ra: NhanXet[] = [];
  const { tong } = d;
  const nam = d.namNay ?? new Date().getFullYear();

  if (tong.mo_phong > 0)
    ra.push({
      muc: "thong_tin",
      tieuDe: "Có dữ liệu mô phỏng",
      chiTiet: `${tong.mo_phong} sự kiện trong khoảng này do script sinh-du-lieu-mau.ts tạo, không phải cửa thật.`,
    });
  if ((d.moPhongDaBo ?? 0) > 0)
    ra.push({
      muc: "thong_tin",
      tieuDe: "Đã bỏ dữ liệu mô phỏng",
      chiTiet: `${d.moPhongDaBo} sự kiện mô phỏng (sinh-du-lieu-mau.ts) trong khoảng này không được tính — chọn riêng cửa mẫu hoặc tích "Gộp dữ liệu mô phỏng" để xem.`,
    });
  if (tong.mo + tong.tu_choi < 20)
    ra.push({
      muc: "thong_tin",
      tieuDe: "Ít dữ liệu",
      chiTiet: `Chỉ có ${tong.mo + tong.tu_choi} lượt mở / từ chối — các nhận xét dưới đây chưa đáng tin.`,
    });

  // Giờ cao điểm: giờ có nhiều lượt mở nhất (và giờ nhì nếu ≥ 80% giờ nhất)
  if (tong.mo > 0) {
    const xep = d.theoGio
      .map((n, gio) => ({ gio, n }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || a.gio - b.gio);
    const dinh = xep.filter(
      (x, i) => i === 0 || (i === 1 && x.n >= 0.8 * xep[0].n),
    );
    const n = dinh.reduce((s, x) => s + x.n, 0);
    ra.push({
      muc: "thong_tin",
      tieuDe: "Giờ cao điểm",
      chiTiet: `${dinh.map((x) => `${x.gio} h–${x.gio + 1} h`).join(" và ")}: ${n} lượt mở (${phanTram(n / tong.mo)} tổng số lần mở).`,
    });
  }

  // Mở ngoài giờ 23 h – 5 h: > 5% số lần mở là đáng ngờ
  if (d.ngoaiGio.length > 0) {
    const tyLe = tong.mo > 0 ? d.ngoaiGio.length / tong.mo : 1;
    const g = d.ngoaiGio[0];
    ra.push({
      muc: tyLe > 0.05 ? "canh_bao" : "chu_y",
      tieuDe: "Mở cửa ngoài giờ (23 h – 5 h)",
      chiTiet: `${d.ngoaiGio.length} lượt (${phanTram(tyLe)} số lần mở). Gần nhất ${ngayGioNgan(g.ts, nam)}${g.cach ? ` bằng ${NHAN_CACH_NX[g.cach] ?? g.cach}` : ""}${g.ma ? ` (${g.ma})` : ""}.`,
    });
  }

  // Thẻ lạ bị từ chối lặp lại (≥ 3 lần)
  for (const t of d.theLa.filter((x) => x.soLan >= 3).slice(0, 3))
    ra.push({
      muc: "canh_bao",
      tieuDe: `Thẻ lạ ${t.ma} thử nhiều lần`,
      chiTiet: `Bị từ chối ${t.soLan} lần, từ ${ngayGioNgan(t.dau, nam)} đến ${ngayGioNgan(t.cuoi, nam)} — có người thử thẻ không có trong danh sách.`,
    });

  // Khóa tạm theo ngày: ngày nào ≥ 3 lần là dấu hiệu dò thẻ / vân tay
  if (tong.khoa_tam > 0) {
    const ngayNhieu = [...d.theoNgay].sort((a, b) => b.khoaTam - a.khoaTam)[0];
    const soNgay = d.theoNgay.length || 1;
    if (ngayNhieu.khoaTam >= 3)
      ra.push({
        muc: "canh_bao",
        tieuDe: "Nhiều lần khóa tạm trong một ngày",
        chiTiet: `Ngày ${ngayNgan(ngayNhieu.ngay, nam)} có ${ngayNhieu.khoaTam} lần khóa tạm (sai 5 lần liên tiếp) — dấu hiệu có người dò thẻ / vân tay. Cả khoảng: ${tong.khoa_tam} lần, trung bình ${SO_VN_2.format(tong.khoa_tam / soNgay)} lần/ngày.`,
      });
    else
      ra.push({
        muc: "chu_y",
        tieuDe: "Có khóa tạm",
        chiTiet: `${tong.khoa_tam} lần khóa tạm trong khoảng, nhiều nhất ${ngayNhieu.khoaTam} lần/ngày (${ngayNgan(ngayNhieu.ngay, nam)}).`,
      });
  }

  // Tỷ lệ từ chối = từ chối (thẻ/vân tay) / (mở bằng thẻ hoặc vân tay + từ chối thẻ/vân tay)
  if (d.tyLeTuChoi !== null) {
    const muc: MucNhanXet =
      d.tyLeTuChoi > 0.4
        ? "canh_bao"
        : d.tyLeTuChoi > 0.2
          ? "chu_y"
          : "thong_tin";
    ra.push({
      muc,
      tieuDe: "Tỷ lệ từ chối",
      chiTiet: `${phanTram(d.tyLeTuChoi)} số lần quẹt thẻ / đặt vân tay bị từ chối${muc === "thong_tin" ? " (bình thường, ≤ 20%)" : muc === "chu_y" ? " (cao hơn 20%)" : " (rất cao, > 40%)"}.`,
    });
  }

  // Khung giờ bất thường (điểm z theo khung giờ): từ chối dồn bất thường -> cảnh báo; mở dồn bất thường -> chú ý
  if (d.batThuong && d.theoNgay.length >= Z_SO_NGAY_TOI_THIEU) {
    const bt = d.batThuong;
    const nhan = (b: BatThuong) =>
      `${ngayNgan(b.ngay, nam)} ${b.gio} h–${b.gio + 1} h: ${b.soLuot} lượt ${b.chiSo === "mo" ? "mở" : "từ chối"} (thường ${SO_VN.format(b.trungBinh)} ± ${SO_VN.format(b.doLechChuan)}, z = ${SO_VN.format(b.z)})`;
    if (bt.length === 0)
      ra.push({
        muc: "thong_tin",
        tieuDe: "Khung giờ bất thường (điểm z)",
        chiTiet: `Không có (ngày, khung giờ) nào lệch ≥ ${Z_NGUONG} độ lệch chuẩn so với chính khung giờ đó trong ${d.theoNgay.length} ngày.`,
      });
    else
      ra.push({
        muc: bt.some((b) => b.chiSo === "tu_choi") ? "canh_bao" : "chu_y",
        tieuDe: "Khung giờ bất thường (điểm z)",
        chiTiet: `${bt.length} khung lệch ≥ ${Z_NGUONG} độ lệch chuẩn so với cùng khung giờ các ngày khác: ${bt.slice(0, 3).map(nhan).join("; ")}${bt.length > 3 ? "; …" : ""}.`,
      });
  }

  // Tỷ lệ online (từ bảng ket_noi): < 95% là đáng chú ý, < 80% là có vấn đề mạng / nguồn
  for (const o of d.online) {
    if (o.tyLe === null) continue;
    const muc: MucNhanXet =
      o.tyLe < 0.8 ? "canh_bao" : o.tyLe < 0.95 ? "chu_y" : "thong_tin";
    ra.push({
      muc,
      tieuDe: `Thời gian online — ${o.cua}`,
      chiTiet: `${phanTram(o.tyLe)} thời gian quan sát${muc === "thong_tin" ? "" : " — kiểm tra WiFi / nguồn của cửa"}.`,
    });
  }
  return ra;
}
