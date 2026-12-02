// Sinh dữ liệu MẪU cho trang Thống kê: vài tuần sự kiện theo nhịp sinh hoạt của một nhà, cho cửa
// "cua-mau", ghi thẳng vào SQLite của máy ghi với cờ mo_phong = 1 (giao diện gắn nhãn "dữ liệu mô phỏng",
// /api/lich-su mặc định không trả các dòng này). Chạy lại không nhân đôi: xóa dữ liệu mô phỏng cũ của cửa
// đó rồi sinh lại (bộ sinh số ngẫu nhiên cố định hạt giống → cùng ngày chạy ra cùng dữ liệu).
//
//   npm run sinh-du-lieu-mau                 # 28 ngày tới hôm nay, cửa cua-mau
//   npm run sinh-du-lieu-mau -- --ngay 21 --cua cua-mau
//   KHOA_CUA_DU_LIEU=<thư mục> npm run sinh-du-lieu-mau   # ghi vào CSDL khác (thử)
//
// Nhịp: ngày thường đi làm 6:30–8:30 (thẻ / vân tay ở ngoài, nút Exit ở trong), về 17:00–20:00, trưa lác
// đác; cuối tuần rải 8:00–22:00; thỉnh thoảng mở từ web, về muộn sau 23 h, đặt nhầm ngón; một thẻ lạ thử
// vài hôm; một đêm có kẻ dò thẻ (3 lần khóa tạm, tăng dần 30 s → 60 s → 300 s); hai đợt mất mạng.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { napCauHinh, thuMucDuLieuMacDinh } from "./cau-hinh.ts";
import { moSoGhi, type SoGhi } from "./so-ghi.ts";
import { MUI_GIO_GIAY, giayDauNgayVN, ngayVN } from "./thong-ke.ts";

export const CUA_MAU = "cua-mau";
const THE_LA = "12:34:56:78";

/** Người trong nhà mẫu: UID tiền tố 5A: để không trùng thẻ thật. */
export const NGUOI_MAU = [
  { ten: "Bố (mẫu)", the: "5A:00:00:01", vt: 11 },
  { ten: "Mẹ (mẫu)", the: "5A:00:00:02", vt: 12 },
  { ten: "Con lớn (mẫu)", the: "5A:00:00:03", vt: 13 },
  { ten: "Con nhỏ (mẫu)", the: "5A:00:00:04", vt: null },
] as const;

/** mulberry32 — đủ cho dữ liệu mẫu, lặp lại được. */
function rngCoDinh(hat: number) {
  let a = hat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type SuKienMau = {
  t: number; // giây UTC
  su_kien: string;
  cach?: string;
  ma?: string;
  lydo: string;
  sai: number;
  canhBao?: boolean;
};

export function sinhDuLieuMau(
  so: SoGhi,
  {
    nha,
    cua = CUA_MAU,
    soNgay = 28,
    bayGioMs = Date.now(),
  }: { nha: string; cua?: string; soNgay?: number; bayGioMs?: number },
): { suKien: number; ketNoi: number; daXoa: number; tu: string; den: string } {
  const homNay = ngayVN(Math.floor(bayGioMs / 1000));
  const ngayDau = giayDauNgayVN(homNay) - (soNgay - 1) * 86400;
  const bayGio = Math.floor(bayGioMs / 1000);
  const r = rngCoDinh(4735 + soNgay);
  const ngauNhien = (a: number, b: number) => a + r() * (b - a);
  const chon = <T>(ds: readonly T[]) => ds[Math.floor(r() * ds.length)];
  const ds: SuKienMau[] = [];
  const gio = (ngay: number, h: number) => Math.round(ngay + h * 3600);

  const ngayDo = Math.floor(soNgay * 0.55); // đêm có kẻ dò thẻ
  const ngayHaiLop = Math.floor(soNgay * 0.6); // từ ngày này "Mẹ" bật 2 lớp

  for (let d = 0; d < soNgay; d++) {
    const ngay = ngayDau + d * 86400;
    const thu = new Date((ngay + MUI_GIO_GIAY) * 1000).getUTCDay(); // 0 = CN
    const cuoiTuan = thu === 0 || thu === 6;
    const moNguoi = (h: number, nguoi: (typeof NGUOI_MAU)[number]) => {
      const dungVanTay = nguoi.vt !== null && r() < 0.45;
      if (dungVanTay && nguoi.ten.startsWith("Mẹ") && d >= ngayHaiLop)
        ds.push({
          t: gio(ngay, h),
          su_kien: "mo",
          cach: "van_tay",
          ma: String(nguoi.vt),
          lydo: `Hai lop: the ${nguoi.the} + van tay ${nguoi.vt}`,
          sai: 0,
        });
      else if (dungVanTay)
        ds.push({
          t: gio(ngay, h),
          su_kien: "mo",
          cach: "van_tay",
          ma: String(nguoi.vt),
          lydo: "Van tay hop le",
          sai: 0,
        });
      else
        ds.push({
          t: gio(ngay, h),
          su_kien: "mo",
          cach: "the",
          ma: nguoi.the,
          lydo: "The hop le",
          sai: 0,
        });
    };
    const exit = (h: number) =>
      ds.push({
        t: gio(ngay, h),
        su_kien: "mo",
        cach: "nut",
        lydo: "Nut Exit ben trong",
        sai: 0,
      });

    if (!cuoiTuan) {
      for (const n of NGUOI_MAU) {
        exit(ngauNhien(6.4, 8.4)); // ra khỏi nhà buổi sáng
        if (r() < 0.85) moNguoi(ngauNhien(16.8, 20.2), n); // về buổi chiều
      }
      if (r() < 0.4) moNguoi(ngauNhien(11.3, 13.2), chon(NGUOI_MAU));
    } else {
      const so = 5 + Math.floor(r() * 6);
      for (let i = 0; i < so; i++) {
        moNguoi(ngauNhien(8, 22), chon(NGUOI_MAU));
        if (r() < 0.6) exit(ngauNhien(8, 22));
      }
    }
    if (r() < 0.3)
      ds.push({
        t: gio(ngay, ngauNhien(9, 21)),
        su_kien: "mo",
        cach: "tu_xa",
        ma: Math.floor(r() * 2 ** 32).toString(16),
        lydo: "Mo tu xa",
        sai: 0,
      });
    if (r() < 0.18) moNguoi(ngauNhien(23.1, 23.9), NGUOI_MAU[2]); // con lớn về muộn
    if (r() < 0.35)
      ds.push({
        t: gio(ngay, ngauNhien(7, 21)),
        su_kien: "tu_choi",
        cach: "van_tay",
        ma: "0",
        lydo: "Van tay khong co trong kho",
        sai: 1,
      });
    if (d % 5 === 2)
      ds.push({
        t: gio(ngay, ngauNhien(10, 16)),
        su_kien: "tu_choi",
        cach: "the",
        ma: THE_LA,
        lydo: "The khong co trong danh sach",
        sai: 1,
      });

    if (d === ngayDo) {
      // 2:10 sáng: kẻ lạ quẹt liên tục — 3 lần khóa tạm tăng dần (30 s, 60 s, 300 s)
      let t = gio(ngay, 2.17);
      for (const [muc, giay] of [
        [1, 30],
        [2, 60],
        [3, 300],
      ] as const) {
        for (let lan = 1; lan <= 5; lan++) {
          ds.push({
            t,
            su_kien: "tu_choi",
            cach: "the",
            ma: "DE:AD:00:99",
            lydo: "The khong co trong danh sach",
            sai: lan,
          });
          t += 4;
        }
        ds.push({
          t,
          su_kien: "khoa_tam",
          cach: "the",
          ma: "DE:AD:00:99",
          lydo: `Sai 5 lan lien tiep, khoa ${giay} giay (muc ${muc})`,
          sai: 5,
          canhBao: true,
        });
        t += giay;
        ds.push({
          t,
          su_kien: "het_khoa_tam",
          cach: "he_thong",
          lydo: "Het thoi gian khoa tam",
          sai: 0,
        });
        t += 8;
      }
    }
  }

  // Bỏ sự kiện tương lai, xếp theo giờ, đánh boot (khởi động lại mỗi thứ Hai 3:00) + stt
  const suKien = ds.filter((s) => s.t <= bayGio).sort((a, b) => a.t - b.t);
  const voiBoot: (SuKienMau & { boot: number; stt: number })[] = [];
  let boot = 1;
  let stt = 0;
  let tuanTruoc = -1;
  for (const s of suKien) {
    const tuan = Math.floor((s.t - ngayDau) / (7 * 86400));
    if (tuan !== tuanTruoc) {
      if (tuanTruoc >= 0) boot += 1;
      tuanTruoc = tuan;
      stt = 1;
      voiBoot.push({
        t: Math.max(ngayDau, s.t - 3600),
        su_kien: "khoi_dong",
        cach: "he_thong",
        lydo: "Bat dien",
        sai: 0,
        canhBao: true,
        boot,
        stt,
      });
    }
    stt += 1;
    voiBoot.push({ ...s, boot, stt });
  }

  // Kết nối: online từ đầu, hai đợt mất mạng (ngày 9: 1:00–3:30, ngày 17: 40 phút buổi chiều)
  const ketNoi: { trangThai: "online" | "offline"; luc: number }[] = [
    { trangThai: "online", luc: (ngayDau + 60) * 1000 },
  ];
  for (const [d, tu, phut] of [
    [Math.min(8, soNgay - 1), 1, 150],
    [Math.min(16, soNgay - 1), 15.5, 40],
  ] as const) {
    const tuGiay = gio(ngayDau + d * 86400, tu);
    if (tuGiay + phut * 60 > bayGio) continue;
    ketNoi.push({ trangThai: "offline", luc: tuGiay * 1000 });
    ketNoi.push({ trangThai: "online", luc: (tuGiay + phut * 60) * 1000 });
  }

  let soDong = 0;
  let daXoa = 0;
  so.db.exec("BEGIN IMMEDIATE");
  try {
    daXoa = so.xoaMoPhong(nha, cua);
    const goc = `khoacua/${nha}/${cua}`;
    for (const s of voiBoot) {
      const tin: Record<string, unknown> = {
        boot: s.boot,
        stt: s.stt,
        t: s.t,
        su_kien: s.su_kien,
      };
      if (s.cach) tin.cach = s.cach;
      if (s.ma) tin.ma = s.ma;
      tin.lydo = s.lydo;
      tin.sai = s.sai;
      const noiDung = JSON.stringify(tin);
      const nhanLuc = s.t * 1000 + 150 + Math.floor(r() * 700);
      if (so.ghi(`${goc}/nhatky`, noiDung, nhanLuc, true)) soDong++;
      if (s.canhBao) so.ghi(`${goc}/canhbao`, noiDung, nhanLuc + 5, true);
    }
    for (const k of ketNoi.sort((a, b) => a.luc - b.luc))
      so.ghiKetNoi(nha, cua, k.trangThai, k.luc, true);
    for (const n of NGUOI_MAU) {
      so.luuThe(
        nha,
        { loai: "the", ma: n.the, ten: n.ten, ghiChu: "dữ liệu mô phỏng" },
        bayGioMs,
      );
      if (n.vt !== null)
        so.luuThe(
          nha,
          {
            loai: "van_tay",
            ma: String(n.vt),
            ten: n.ten,
            ghiChu: "dữ liệu mô phỏng",
          },
          bayGioMs,
        );
    }
    so.db.exec("COMMIT");
  } catch (e) {
    so.db.exec("ROLLBACK");
    throw e;
  }
  return {
    suKien: soDong,
    ketNoi: ketNoi.length,
    daXoa,
    tu: ngayVN(ngayDau),
    den: homNay,
  };
}

// ---------------------------------------------------------------- chạy từ dòng lệnh
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const thamSo = (ten: string) => {
    const i = process.argv.indexOf(ten);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const soNgay = Number(thamSo("--ngay") ?? 28);
  const cua = thamSo("--cua") ?? CUA_MAU;
  if (!Number.isInteger(soNgay) || soNgay < 7 || soNgay > 90) {
    console.error("--ngay phải là số nguyên 7–90");
    process.exit(2);
  }
  if (!/^[A-Za-z0-9-]{1,40}$/.test(cua)) {
    console.error("--cua chỉ chữ, số, gạch ngang");
    process.exit(2);
  }
  const thuMuc = thuMucDuLieuMacDinh();
  const nha = napCauHinh({ thuMucDuLieu: thuMuc }).nha;
  const so = moSoGhi(join(thuMuc, "nhat-ky.sqlite"));
  const kq = sinhDuLieuMau(so, { nha, cua, soNgay });
  so.dong();
  console.log(
    `Da sinh ${kq.suKien} su kien + ${kq.ketNoi} moc ket noi (mo_phong = 1) cho ${nha}/${cua}, ${kq.tu} -> ${kq.den}` +
      (kq.daXoa ? ` (thay ${kq.daXoa} dong mo phong cu)` : ""),
  );
}
