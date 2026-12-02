// Server của app Khóa cửa — chạy NGAY TRONG server Vite (plugin ở vite.config.ts), cả `vite` lẫn
// `vite preview` (bản demo). Ghép các phần:
//
//   trình duyệt ──HTTP/SSE──► gacApi (Host/Origin/X-Khoa-Cua/JSON) ► phiên đăng nhập ► các đường /api/*
//                                                                         │
//   broker ◄──── MỘT client MQTT (cong-mqtt) ────► máy ghi SQLite (may-ghi, so-ghi)
//                    │                          ├► bộ ký lệnh v2 (gui-lenh: nonce, kết luận, cảnh báo)
//                    │                          └► SSE /api/su-kien (su-kien)
//   thiết bị giả (tiến trình con, thiet-bi-gia/) ──MQTT (tài khoản cua-gia)──► broker
//
// Trình duyệt không nối broker, không giữ bí mật nào (K_goc, mật khẩu MQTT, CA chỉ nằm ở server).
// Hai server trên cùng máy: chỉ bản giữ quyền ký ghi tin MQTT vào SQLite và phát cảnh báo bảo mật; bản kia
// chỉ đọc (cờ chiDoc trong /api/he-thong) — xem "ai ghi nhật ký" bên dưới.
//
// Đường /api (mọi đường đều qua gacApi; đường có * không cần phiên):
//   GET  /api/trang-thai-dang-nhap*   POST /api/tao-mat-khau* (chỉ lần đầu)   POST /api/dang-nhap*
//   POST /api/dang-xuat*              POST /api/doi-mat-khau                   POST /api/mat-khau-xem
//   GET  /api/su-kien (SSE)           GET  /api/trang-thai (ảnh chụp như sự kiện "anh" của SSE)
//   POST /api/lenh {cua, lenh, thamso?, cho?}    GET /api/lenh (lệnh đã gửi)
//   GET  /api/lich-su | /api/lich-su.csv | DELETE /api/lich-su
//   GET  /api/thong-ke?cua=&tu=&den=&mo_phong=   GET /api/ket-noi?cua=   GET /api/bao-mat   GET /api/phan-hoi
//   GET  /api/the | POST /api/the {loai, ma, ten, ghi_chu?} | DELETE /api/the {loai, ma}
//   GET  /api/he-thong                GET|POST /api/cau-hinh                    GET|POST /api/thiet-bi-gia
//   GET  /api/thiet-bi | POST /api/thiet-bi {cua, hanh_dong: thu_hoi|khoi_phuc, ly_do?} (bảng thiet_bi, chỉ quản trị)
//   GET  /api/tai-lieu | /api/tai-lieu/<id> (README của đồ án, id → đường dẫn CỐ ĐỊNH — tai-lieu.ts)
// Tài khoản "xem" chỉ được GET (và đăng xuất).
import type { IncomingMessage, ServerResponse } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import {
  LENH_V2,
  MAU_UID,
  VT_LON_NHAT,
  VT_NHO_NHAT,
} from "../src/lib/hop-dong.ts";
import {
  napCauHinh,
  thuMucDuLieuMacDinh,
  THU_MUC_BI_MAT_MAC_DINH,
} from "./cau-hinh.ts";
import { taoCongMqtt } from "./cong-mqtt.ts";
import {
  TEN_COOKIE,
  cookiePhien,
  cookieXoa,
  cookieXoaChen,
  taoDangNhap,
  type Phien,
} from "./dang-nhap.ts";
import { chuanOriginTuXa, gacApi, laRequestTuXa } from "./gac-api.ts";
import { taoBoLenh } from "./gui-lenh.ts";
import { LoiHttp, docCookieTatCa, docThanJson, ipCua, traVe } from "./http.ts";
import {
  giuQuyenKy,
  kiemSuKien,
  kiemTrangThai,
  pidConSong,
  type QuyenKy,
} from "./ky-lenh.ts";
import type { SuKien, TrangThai } from "../src/lib/hop-dong.ts";
import { batMayGhi } from "./may-ghi.ts";
import { moSoGhi } from "./so-ghi.ts";
import { taoHubSuKien } from "./su-kien.ts";
import { HanhDongSchema, taoGiamSat } from "./thiet-bi-gia/giam-sat.ts";
import { thongKe } from "./thong-ke.ts";
import { docTaiLieu, dsTaiLieu } from "./tai-lieu.ts";
import { taoKiemNhung } from "./velxio.ts";

export const VELXIO_HEALTH = "http://127.0.0.1:3080/health";

/**
 * File khóa ký → bản server (trong TIẾN TRÌNH này) được phép nhả nó. Vite khởi động lại server ngay trong
 * tiến trình cũ và dựng bản MỚI trước khi đóng bản cũ (may-chu/plugin-vite.ts): cả hai cùng pid nên
 * `conGiu()` của bản cũ vẫn true — không có sổ này thì bản cũ tắt sẽ xóa mất file khóa của bản mới (bản mới
 * thành "mất quyền ký" tới khi tắt hẳn tiến trình, luật 10 cũng mất). Giữ trên globalThis vì Vite nạp lại
 * module mỗi lần khởi động lại.
 */
const chuKhoaKy = ((
  globalThis as { __khoaCuaChuKhoaKy?: Map<string, object> }
).__khoaCuaChuKhoaKy ??= new Map<string, object>());

type NguCanh = {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  phien: Phien | null;
  ip: string;
};
type XuLy = (n: NguCanh) => unknown | Promise<unknown>;

const MatKhauSchema = z.object({ mat_khau: z.unknown() }).passthrough();
const ThietBiSchema = z
  .object({
    cua: z.string().regex(/^[A-Za-z0-9-]{1,40}$/),
    hanh_dong: z.enum(["thu_hoi", "khoi_phuc"]),
    ly_do: z.string().max(200).optional(),
  })
  .strict();
const DangNhapSchema = z
  .object({
    ten: z.enum(["quan_tri", "xem"]).default("quan_tri"),
    mat_khau: z.unknown(),
    ma_totp: z.unknown().optional(),
  })
  .strict();
const LenhSchema = z
  .object({
    cua: z.string().max(40),
    lenh: z.enum(LENH_V2),
    thamso: z.record(z.unknown()).optional(),
    cho: z.boolean().default(true),
  })
  .strict();
const TheSchema = z
  .object({
    loai: z.enum(["the", "van_tay"]),
    ma: z.string().trim().min(1).max(23),
    ten: z.string().trim().min(1).max(60),
    ghi_chu: z.string().trim().max(200).default(""),
  })
  .strict()
  .superRefine((t, ctx) => {
    if (t.loai === "the" && !MAU_UID.test(t.ma.toUpperCase()))
      ctx.addIssue({
        code: "custom",
        message: "UID thẻ dạng AA:BB:CC:DD",
        path: ["ma"],
      });
    if (t.loai === "van_tay") {
      const n = Number(t.ma);
      if (
        !/^[1-9][0-9]{0,2}$/.test(t.ma) ||
        n < VT_NHO_NHAT ||
        n > VT_LON_NHAT
      )
        ctx.addIssue({
          code: "custom",
          message: `ID vân tay ${VT_NHO_NHAT}–${VT_LON_NHAT}`,
          path: ["ma"],
        });
    }
  });
const XoaTheSchema = z
  .object({ loai: z.enum(["the", "van_tay"]), ma: z.string().min(1).max(23) })
  .strict();

const loiZod = (e: z.ZodError) =>
  e.issues
    .map((i) => `${i.path.join(".") || "(gốc)"}: ${i.message}`)
    .join("; ");

export type MayChu = ReturnType<typeof batMayChu>;

export function batMayChu({
  thuMucDuLieu = thuMucDuLieuMacDinh(),
  thuMucBiMat = THU_MUC_BI_MAT_MAC_DINH,
  bao = (d: string) => console.log(`[may-chu] ${d}`),
  velxioHealth = VELXIO_HEALTH,
  velxioEditor = new URL("/editor/", velxioHealth).href, // cùng máy với /health (test đổi một chỗ là đủ)
  velxioUrl: velxioUrlTruyen,
  originTuXa: originTruyen,
}: {
  thuMucDuLieu?: string;
  thuMucBiMat?: string;
  bao?: (d: string) => void;
  velxioHealth?: string;
  /** Trang editor của Velxio — đọc header chống nhúng khung (velxio.ts). */
  velxioEditor?: string;
  /** URL (hoặc đường dẫn cùng origin như "/editor/") mà trình duyệt mở Velxio; null = tắt Velxio trên giao diện. */
  velxioUrl?: string | null;
  /** Origin HTTPS khi chạy sau reverse proxy VPS (vd https://khoa.thienphuc.tech). */
  originTuXa?: string;
} = {}) {
  const lucBat = Date.now();
  mkdirSync(thuMucDuLieu, { recursive: true });
  const cauHinh = napCauHinh({ thuMucDuLieu, thuMucBiMat });
  const originTuXa = chuanOriginTuXa(originTruyen ?? cauHinh.originTuXa);
  const velxioUrl = (() => {
    const gt =
      velxioUrlTruyen === undefined
        ? originTuXa
          ? null
          : "http://localhost:3080/editor/"
        : velxioUrlTruyen;
    if (gt === null) return null;
    const sach = gt.trim();
    if (!sach) return null;
    if (sach.startsWith("/")) return sach;
    const u = new URL(sach);
    if (u.protocol !== "http:" && u.protocol !== "https:")
      throw new Error(`velxioUrl phải dùng http://, https:// hoặc đường dẫn / (${sach})`);
    return u.href;
  })();
  const nha = cauHinh.nha;
  const so = moSoGhi(join(thuMucDuLieu, "nhat-ky.sqlite"));
  // ---------------------------------------------------------------- thiết bị đã đăng ký (bảng thiet_bi)
  // Đăng ký = có trong danh sách cửa của cấu hình (tab Cài đặt); thu hồi = nút "Thu hồi" (POST /api/thiet-bi).
  // Cửa bị thu hồi: tin của nó bị bỏ trước máy ghi / SSE (ghi một cảnh báo bao_mat mỗi phút), server từ chối ký
  // lệnh cho nó. Tài khoản broker của cửa đó vẫn phải gỡ theo quy trình ở bao-mat/README.md (server không chạm
  // vào broker) — nút thu hồi chặn phía server ngay, việc gỡ tài khoản chặn phía broker.
  so.dongBoThietBi(nha, cauHinh.tep.cua, Date.now());
  let dsThuHoi = new Set<string>();
  const docLaiThuHoi = () => {
    dsThuHoi = new Set(
      so
        .dsThietBi(nha)
        .filter((t) => t.trangThai === "thu_hoi")
        .map((t) => t.cua),
    );
  };
  docLaiThuHoi();
  const daThuHoi = (id: string) => dsThuHoi.has(id);
  const lanBaoThuHoi = new Map<string, number>();
  const dangNhap = taoDangNhap({
    duongDan: join(thuMucDuLieu, "tai-khoan-web.json"),
    khoaToanCuc: originTuXa === null,
  });
  const hub = taoHubSuKien({ conSong: (k) => dangNhap.conSong(k) });
  dangNhap.ngheHetPhien((k) => hub.dongPhien(k));

  // ---------------------------------------------------------------- cổng MQTT (một client cho cả server)
  let ketNoi;
  let loiKetNoi: string | undefined;
  try {
    ketNoi = cauHinh.ketNoiMqtt("may-chu");
  } catch (e) {
    loiKetNoi = (e as Error).message;
    ketNoi = { url: "", moTa: "chưa cấu hình được broker", tuyChon: {} };
    bao(`KHONG NOI BROKER: ${loiKetNoi}`);
  }
  const lanBaoKyDiLen = new Map<string, number>();
  function ghiBaoMatHeThong(c: {
    cua: string;
    loai: string;
    muc: "thong_tin" | "canh_bao";
    nhan: string;
    chiTiet: Record<string, unknown>;
    luc?: number;
  }) {
    const mucGhi = { ...c, luc: c.luc ?? Date.now() };
    bao(`[bao-mat] ${mucGhi.cua} ${mucGhi.loai}: ${mucGhi.nhan}`);
    try {
      if (duocGhi()) so.ghiBaoMat(nha, mucGhi);
    } catch (e) {
      bao(`khong ghi duoc bao_mat: ${(e as Error).message}`);
    }
    hub.phat("canh_bao", mucGhi);
  }
  function baoKyDiLenSai(
    cua: string,
    kenh: "trangthai" | "nhatky" | "canhbao",
    lyDo: "thieu_ky" | "ky_sai" | "loi_khoa",
    luc: number,
  ) {
    const khoa = `${cua}|${kenh}|${lyDo}`;
    if (luc - (lanBaoKyDiLen.get(khoa) ?? 0) < 10_000) return;
    lanBaoKyDiLen.set(khoa, luc);
    ghiBaoMatHeThong({
      cua,
      loai:
        lyDo === "thieu_ky"
          ? "tin_di_len_thieu_ky"
          : lyDo === "loi_khoa"
            ? "tin_di_len_loi_khoa"
            : "tin_di_len_ky_sai",
      muc: "canh_bao",
      nhan:
        lyDo === "thieu_ky"
          ? `Tin ${kenh} không có chữ ký HMAC — đã bỏ (nghi giả mạo từ broker)`
          : lyDo === "loi_khoa"
            ? `Thiếu khóa HMAC (bi-mat/khoa-hmac.txt) — từ chối tin ${kenh} (fail-closed)`
            : `Tin ${kenh} sai chữ ký HMAC — đã bỏ (nghi giả mạo từ broker)`,
      chiTiet: { kenh, lyDo },
      luc,
    });
  }
  function baoPhatLaiDiLen(
    cua: string,
    kenh: "trangthai" | "nhatky" | "canhbao",
    chiTiet: Record<string, unknown>,
    luc: number,
  ) {
    const khoa = `${cua}|${kenh}|phat_lai`;
    if (luc - (lanBaoKyDiLen.get(khoa) ?? 0) < 10_000) return;
    lanBaoKyDiLen.set(khoa, luc);
    ghiBaoMatHeThong({
      cua,
      loai: "tin_di_len_phat_lai",
      muc: "canh_bao",
      nhan:
        kenh === "trangthai"
          ? "Tin trangthai có chữ ký nhưng thời gian lùi lại — nghi phát lại bản cũ, đã chặn"
          : `Tin ${kenh} có chữ ký bị gửi trùng không có cờ gui_lai — nghi phát lại, đã chặn`,
      chiTiet: { kenh, ...chiTiet },
      luc,
    });
  }

  const cong = taoCongMqtt({
    ketNoi,
    nha,
    // cửa đã thu hồi: bỏ tin (như cửa lạ), nhưng để lại dấu vết trong bao_mat (tối đa 1 dòng / phút / cửa)
    coCua: (id) => {
      if (!cauHinh.coCua(id)) return false;
      if (!daThuHoi(id)) return true;
      const bayGio = Date.now();
      if (bayGio - (lanBaoThuHoi.get(id) ?? 0) >= 60_000) {
        lanBaoThuHoi.set(id, bayGio);
        baoTinThuHoi(id, bayGio);
      }
      return false;
    },
    bao: (d) => bao(`mqtt: ${d}`),
    loiCoDinh: loiKetNoi,
    // bản gửi lại (firmware nop-2.3) trùng tin đã cất trước lần khởi động này của server -> bỏ
    daGhiTruoc: (c, kenh, gt, tuLuc) => so.coSuKien(nha, c, kenh, gt, tuLuc),
    // Kiểm chữ ký HMAC-SHA256 dữ liệu đi lên (v2.4 — đóng rủi ro #1 / OWASP I4) — luôn fail-closed cả chế độ riêng lẫn công cộng
    kiemChuKy: (cua, kenh, gt, nhanLuc) => {
      if (!cauHinh.coBiMat().kGoc) {
        baoKyDiLenSai(cua, kenh, "loi_khoa", nhanLuc);
        return false;
      }
      let kCua: Buffer;
      try {
        kCua = cauHinh.kCua(cua);
      } catch {
        baoKyDiLenSai(cua, kenh, "loi_khoa", nhanLuc);
        return false;
      }
      const kq =
        kenh === "trangthai"
          ? kiemTrangThai(kCua, nha, cua, gt as TrangThai)
          : kiemSuKien(kCua, nha, cua, gt as SuKien);
      if (kq === "hop_le") return true;
      baoKyDiLenSai(cua, kenh, kq, nhanLuc);
      return false;
    },
    khiPhatLaiDiLen: baoPhatLaiDiLen,
  });

  // ---------------------------------------------------------------- quyền ký (luật 10) + bộ lệnh
  let quyenKy: QuyenKy;
  try {
    quyenKy = giuQuyenKy(cauHinh.duongDanKhoaKy);
  } catch (e) {
    bao(`khong lay duoc quyen ky: ${(e as Error).message}`);
    quyenKy = { loai: "duoc", conGiu: () => false, tha: () => {} };
  }
  if (quyenKy.loai === "may_khac_dang_ky")
    bao(
      `DA CO SERVER KHAC DANG KY LENH (pid ${quyenKy.pid}) — server nay KHONG ky`,
    );
  const banNay = {}; // danh tính của bản server này trong sổ chuKhoaKy
  const duongKhoaKy = resolve(cauHinh.duongDanKhoaKy);
  if (quyenKy.loai === "duoc") chuKhoaKy.set(duongKhoaKy, banNay);

  // ---------------------------------------------------------------- ai ghi nhật ký (một bản ghi cho mỗi máy)
  // Hai server trên cùng máy (vd Khoa-Cua.exe + `npm run dev --port ...` không đặt KHOA_CUA_DU_LIEU) dùng
  // chung du-lieu/: cả hai cùng ghi thì mỗi tin nhatky / canhbao / ketnoi / phanhoi thành HAI dòng (thống kê
  // gấp đôi), và bộ lệnh của server không ký coi mọi lệnh của server đang ký là "lệnh lạ" → báo động giả
  // trong bảng bao_mat thật. Luật: server SỐNG đang giữ file khóa ký (luật 10) là bản ghi; bản kia CHỈ ĐỌC
  // (vẫn SSE, vẫn /api đọc, không ghi tin MQTT, không phát cảnh báo bảo mật). Không ai sống giữ file khóa
  // (bên kia đã tắt, file mất) thì bản này ghi — máy ghi không bao giờ im hẳn. Đọc lại file mỗi 2 s.
  // KHÔNG chặn trùng bằng UNIQUE(boot, stt): Velxio xóa flash mỗi lần Run nên boot lặp lại — mất tin thật.
  let benGhiKhac: number | null = null;
  let kiemBenGhiLuc = Number.NEGATIVE_INFINITY;
  function serverKhacDangGhi(): number | null {
    const bayGio = performance.now();
    if (bayGio - kiemBenGhiLuc < 2000) return benGhiKhac;
    kiemBenGhiLuc = bayGio;
    let pid: number | null = null;
    try {
      const cu = readFileSync(cauHinh.duongDanKhoaKy, "utf8").trim();
      const so = Number(cu);
      if (
        /^[1-9][0-9]*$/.test(cu) &&
        so !== process.pid &&
        Number.isSafeInteger(so) &&
        pidConSong(so)
      )
        pid = so;
    } catch {
      /* không có file khóa ký: không ai giữ → bản này ghi */
    }
    if (pid !== benGhiKhac)
      bao(
        pid !== null
          ? `CHI DOC: server pid ${pid} dang giu quyen ky va ghi nhat ky — server nay khong ghi tin MQTT, khong phat canh bao bao mat`
          : "ghi nhat ky (khong con server nao khac giu quyen ky)",
      );
    benGhiKhac = pid;
    return pid;
  }
  const duocGhi = () => serverKhacDangGhi() === null;
  const trangThaiGhi = () => {
    const pid = serverKhacDangGhi();
    return {
      chiDoc: pid !== null,
      pidBenGhi: pid,
      nhan:
        pid !== null
          ? `Server khác (pid ${pid}) đang giữ quyền ký và ghi nhật ký — server này chỉ đọc: không ghi tin MQTT, không phát cảnh báo bảo mật`
          : null,
    };
  };
  serverKhacDangGhi(); // báo ngay lúc bật nếu là bản chỉ đọc

  function baoTinThuHoi(id: string, luc: number) {
    const c = {
      cua: id,
      loai: "tin_thiet_bi_thu_hoi",
      muc: "canh_bao",
      nhan: "Thiết bị đã thu hồi vẫn gửi tin lên broker — tin bị bỏ; kiểm tra đã gỡ tài khoản broker của cửa này chưa",
      chiTiet: {
        thuHoiLuc:
          so.dsThietBi(nha).find((t) => t.cua === id)?.thuHoiLuc ?? null,
      },
      luc,
    };
    bao(`[bao-mat] ${id}: tin tu thiet bi da thu hoi (bo)`);
    try {
      if (duocGhi()) so.ghiBaoMat(nha, c);
    } catch (e) {
      bao(`khong ghi duoc bao_mat: ${(e as Error).message}`);
    }
    hub.phat("canh_bao", c);
  }

  const boLenh = taoBoLenh({
    nha,
    coCua: (id) => cauHinh.coCua(id) && !daThuHoi(id),
    kCua: (c) => cauHinh.kCua(c),
    quyenKy,
    dangNoi: () => cong.dangNoi(),
    gui: (topic, noiDung) => cong.gui(topic, noiDung),
    baoDong: (c) => {
      if (!duocGhi()) return; // bản chỉ đọc: lệnh của server đang ký với nó đều "lạ" — báo động giả
      bao(`[bao-mat] ${c.cua} ${c.loai}: ${c.nhan}`);
      try {
        so.ghiBaoMat(nha, c);
      } catch (e) {
        bao(`khong ghi duoc bao_mat: ${(e as Error).message}`);
      }
      hub.phat("canh_bao", c);
    },
    capNhat: (k) => {
      try {
        so.ghiLenhGui(nha, k);
      } catch (e) {
        bao(`khong ghi duoc lenh_gui: ${(e as Error).message}`);
      }
      hub.phat("lenh", k);
    },
  });

  const mayGhi = batMayGhi({
    duongDan: "",
    so,
    cong,
    nha,
    bao: (d) => bao(`may-ghi: ${d}`),
    choGhi: duocGhi,
  });

  cong.nghe((t) => {
    const kiem = boLenh.nhanTin(t);
    if (t.kenh === "phanhoi" && duocGhi()) {
      try {
        so.ghiPhanHoi(nha, t.cua, t.json, t.noiDung, kiem ?? "?", t.nhanLuc);
      } catch (e) {
        bao(`khong ghi duoc phanhoi: ${(e as Error).message}`);
      }
    }
    if (t.kenh !== "lenh")
      hub.phat("tin", {
        topic: t.topic,
        noiDung: t.noiDung,
        nhanLuc: t.nhanLuc,
        // Bản broker cất (retained): giao diện tính tuổi trạng thái theo `t` của tin thay vì lúc nhận
        ...(t.giuLai ? { giuLai: true } : {}),
      });
  });
  cong.ngheTinSai((t) => hub.phat("tin_sai", t));
  cong.ngheBroker((t) => hub.phat("broker", t));

  // ---------------------------------------------------------------- thiết bị giả
  const giamSat = taoGiamSat({
    cauHinh,
    thuMucDuLieu,
    bao: (d) => bao(`thiet-bi-gia: ${d}`),
    khiDoi: (tt) => hub.phat("thiet_bi_gia", tt),
    // Một danh tính, một thiết bị giả: hai server trên cùng máy (Khoa-Cua.exe + `npm run dev`) không được
    // cùng bật cua-gia — luật 10 chỉ chặn việc ký, không chặn việc bật thiết bị giả.
    kiemTruocKhiBat: (c) => {
      if (quyenKy.loai !== "duoc")
        return `Server khác (pid ${quyenKy.pid}) đang chạy và giữ quyền ký — bật thiết bị giả ở server đó`;
      if (!quyenKy.conGiu())
        return "Server này đã mất quyền ký (file khóa ký thuộc tiến trình khác) — bật thiết bị giả ở server đang ký";
      if (daThuHoi(c))
        return `${c} đang ở trạng thái thu hồi — khôi phục ở tab Cài đặt trước khi bật thiết bị giả`;
      if (cong.anhCua()[c]?.ketNoi?.gt === "online")
        return `${c} đang online từ một tiến trình khác (server khác / mqtt/thiet-bi-gia.py) — tắt nó trước; vừa tắt thì chờ broker phát "offline" (≤ 30 s)`;
      return null;
    },
  });

  // ---------------------------------------------------------------- Velxio (kiểm từ server: CORS của Velxio chỉ cho cổng dev của nó)
  let velxio: {
    song: boolean;
    ms: number | null;
    loi: string | null;
    luc: number;
  } = {
    song: false,
    ms: null,
    loi: "chưa kiểm",
    luc: 0,
  };
  async function kiemVelxio() {
    if (Date.now() - velxio.luc < 3000) return velxio;
    const dau = performance.now();
    try {
      const r = await fetch(velxioHealth, {
        signal: AbortSignal.timeout(1500),
      });
      velxio = {
        song: r.ok,
        ms: Math.round(performance.now() - dau),
        loi: r.ok ? null : `HTTP ${r.status}`,
        luc: Date.now(),
      };
    } catch (e) {
      velxio = {
        song: false,
        ms: null,
        loi: (e as Error).message,
        luc: Date.now(),
      };
    }
    return velxio;
  }
  const kiemNhung = taoKiemNhung(velxioEditor);

  // ---------------------------------------------------------------- ảnh chụp cho SSE / GET /api/trang-thai
  function anhChup(phien: Phien) {
    const anh = cong.anhCua();
    return {
      nha,
      cheDo: cauHinh.tep.che_do,
      vaiTro: phien.vaiTro,
      broker: cong.trangThai(),
      dsCua: cauHinh.tep.cua,
      cua: Object.fromEntries(
        Object.entries(anh).map(([id, a]) => [
          id,
          {
            ketNoi: a.ketNoi,
            trangThai: a.trangThai
              ? {
                  tho: a.trangThai.tho,
                  luc: a.trangThai.luc,
                  giuLai: a.trangThai.giuLai,
                }
              : null,
          },
        ]),
      ),
      tinSai: cong.tinSai(),
      lenh: boLenh.trangThai(),
      thietBiGia: giamSat.trangThai(),
      ghiNhatKy: trangThaiGhi(),
    };
  }

  // ---------------------------------------------------------------- phiên từ cookie
  /**
   * Phiên hợp lệ ĐẦU TIÊN trong các cookie khoacua_phien (không phải giá trị đầu tiên: trang ở cổng
   * localhost khác cài được cookie cùng tên đứng trước cookie thật — http.ts docCookieTatCa). Có hơn một
   * giá trị thì gửi kèm lệnh xóa cookie chen ngang Path=/api.
   */
  function docPhien(
    req: IncomingMessage,
    res: ServerResponse,
  ): { phien: Phien | null; ids: string[] } {
    const ids = docCookieTatCa(req, TEN_COOKIE);
    if (ids.length > 1) res.appendHeader("Set-Cookie", cookieXoaChen());
    for (const id of ids) {
      const p = dangNhap.kiemPhien(id);
      if (p) return { phien: p, ids };
    }
    return { phien: null, ids };
  }

  // ---------------------------------------------------------------- đường không cần phiên
  const laAnToan = (req: IncomingMessage) => laRequestTuXa(req, originTuXa);
  const datPhien = (req: IncomingMessage, res: ServerResponse, id: string) =>
    res.setHeader("Set-Cookie", cookiePhien(id, laAnToan(req)));

  const lanBaoKhoaDangNhap = new Map<string, number>();

  const CONG_KHAI: Record<string, XuLy> = {
    "GET /api/trang-thai-dang-nhap": ({ req, res }) => {
      const p = docPhien(req, res).phien;
      traVe(res, 200, {
        daCoMatKhau: dangNhap.daCoMatKhau(),
        coTaiKhoanXem: dangNhap.coTaiKhoanXem(),
        dangNhap: p !== null,
        vaiTro: p?.vaiTro ?? null,
        hetHan: p?.hetHan ?? null,
      });
    },
    "POST /api/tao-mat-khau": async ({ req, res, ip }) => {
      const than = MatKhauSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: "thiếu mat_khau" });
      const kq = await dangNhap.taoMatKhauDau(than.data.mat_khau, ip);
      if (!kq.ok)
        return traVe(res, dangNhap.daCoMatKhau() ? 409 : 400, { loi: kq.loi });
      bao(`da tao mat khau quan tri (tu ${ip})`);
      datPhien(req, res, kq.id);
      traVe(res, 200, {
        ok: true,
        vaiTro: kq.phien.vaiTro,
        hetHan: kq.phien.hetHan,
      });
    },
    "POST /api/dang-nhap": async ({ req, res, ip }) => {
      const than = DangNhapSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: loiZod(than.error) });
      const kq = await dangNhap.dangNhap(
        than.data.ten,
        than.data.mat_khau,
        ip,
        than.data.ma_totp,
      );
      if (kq.ok) {
        datPhien(req, res, kq.id);
        return traVe(res, 200, {
          ok: true,
          vaiTro: kq.phien.vaiTro,
          hetHan: kq.phien.hetHan,
        });
      }
      if (kq.ma === "bi_khoa") {
        const luc = Date.now();
        const khoa = `${ip}|${than.data.ten}`;
        if (luc - (lanBaoKhoaDangNhap.get(khoa) ?? 0) >= 60_000) {
          lanBaoKhoaDangNhap.set(khoa, luc);
          ghiBaoMatHeThong({
            cua: "*",
            loai: "dang_nhap_bi_khoa",
            muc: "canh_bao",
            nhan: `Khóa đăng nhập tài khoản "${than.data.ten}" từ ${ip} do sai quá nhiều lần (${kq.conLaiGiay} s)`,
            chiTiet: { ip, ten: than.data.ten, conLaiGiay: kq.conLaiGiay },
            luc,
          });
        }
        res.setHeader("Retry-After", String(kq.conLaiGiay ?? 300));
        return traVe(res, 429, {
          loi: `Sai quá nhiều lần — thử lại sau ${kq.conLaiGiay} giây`,
          ma: "bi_khoa",
          conLaiGiay: kq.conLaiGiay,
        });
      }
      if (kq.ma === "chua_co_mat_khau")
        return traVe(res, 409, {
          loi: "Chưa có mật khẩu quản trị — hãy tạo",
          ma: kq.ma,
        });
      if (kq.ma === "can_totp")
        return traVe(res, 401, {
          loi: "Nhập mã xác thực 2 bước (6 chữ số)",
          ma: "can_totp",
        });
      if (kq.ma === "sai_totp") {
        ghiBaoMatHeThong({
          cua: "*",
          loai: "dang_nhap_sai_totp",
          muc: "canh_bao",
          nhan: `Đăng nhập tài khoản "${than.data.ten}" từ ${ip} sai mã xác thực 2 bước`,
          chiTiet: { ip, ten: than.data.ten },
        });
        return traVe(res, 401, {
          loi: "Mã xác thực 2 bước không đúng hoặc đã hết hạn",
          ma: "sai_totp",
        });
      }
      ghiBaoMatHeThong({
        cua: "*",
        loai: "dang_nhap_sai",
        muc: "thong_tin",
        nhan: `Đăng nhập thất bại vào tài khoản "${than.data.ten}" từ ${ip}`,
        chiTiet: { ip, ten: than.data.ten },
      });
      return traVe(res, 401, { loi: "Sai tên hoặc mật khẩu", ma: "sai" });
    },
    "POST /api/dang-xuat": ({ req, res }) => {
      const ids = docCookieTatCa(req, TEN_COOKIE);
      for (const id of ids) dangNhap.dangXuat(id); // id lạ / giả: không làm gì
      const anToan = laAnToan(req);
      res.setHeader(
        "Set-Cookie",
        ids.length > 1
          ? [cookieXoa(anToan), cookieXoaChen()]
          : cookieXoa(anToan),
      );
      traVe(res, 200, { ok: true });
    },
  };

  // ---------------------------------------------------------------- đường cần phiên
  const chiQuanTri = (p: Phien | null) => p?.vaiTro === "quan_tri";

  const BANG: Record<string, XuLy> = {
    "POST /api/doi-mat-khau": async ({ req, res, phien, ip }) => {
      const than = z
        .object({ mat_khau_cu: z.unknown(), mat_khau_moi: z.unknown() })
        .strict()
        .safeParse(await docThanJson(req));
      if (!than.success)
        return traVe(res, 400, { loi: "cần mat_khau_cu, mat_khau_moi" });
      const kq = await dangNhap.doiMatKhau(
        phien!,
        than.data.mat_khau_cu,
        than.data.mat_khau_moi,
        ip,
      );
      if (kq.ok) {
        ghiBaoMatHeThong({
          cua: "*",
          loai: "doi_mat_khau",
          muc: "thong_tin",
          nhan: `Quản trị đã đổi mật khẩu đăng nhập (từ ${ip})`,
          chiTiet: { ip },
        });
        return traVe(res, 200, { ok: true });
      }
      if (kq.conLaiGiay) {
        res.setHeader("Retry-After", String(kq.conLaiGiay));
        return traVe(res, 429, kq);
      }
      if (kq.loi === "mật khẩu cũ không đúng") {
        ghiBaoMatHeThong({
          cua: "*",
          loai: "doi_mat_khau_sai",
          muc: "canh_bao",
          nhan: `Nhập sai mật khẩu cũ khi đổi mật khẩu quản trị (từ ${ip})`,
          chiTiet: { ip },
        });
      }
      return traVe(res, 400, kq);
    },
    "POST /api/mat-khau-xem": async ({ req, res, phien, ip }) => {
      const than = z
        .object({ mat_khau: z.union([z.string(), z.null()]) })
        .strict()
        .safeParse(await docThanJson(req));
      if (!than.success)
        return traVe(res, 400, { loi: "mat_khau là chuỗi hoặc null" });
      const kq = await dangNhap.datMatKhauXem(phien!, than.data.mat_khau);
      if (kq.ok) {
        ghiBaoMatHeThong({
          cua: "*",
          loai: "doi_tai_khoan_xem",
          muc: "thong_tin",
          nhan:
            than.data.mat_khau === null
              ? `Quản trị đã tắt tài khoản chỉ xem (từ ${ip})`
              : `Quản trị đã đặt/đổi mật khẩu tài khoản chỉ xem (từ ${ip})`,
          chiTiet: { ip, hanhDong: than.data.mat_khau === null ? "xoa" : "dat" },
        });
        return traVe(res, 200, { ok: true });
      }
      return traVe(res, 400, kq);
    },

    "GET /api/su-kien": ({ req, res, phien }) => {
      hub.mo(
        req,
        res,
        phien!.khoa,
        [{ ten: "anh", du: anhChup(phien!) }],
        phien!.vaiTro,
      );
    },
    "GET /api/trang-thai": ({ res, phien }) => traVe(res, 200, anhChup(phien!)),

    "POST /api/lenh": async ({ req, res, phien, ip }) => {
      const than = LenhSchema.safeParse(await docThanJson(req));
      if (!than.success)
        return traVe(res, 400, { loi: loiZod(than.error), ma: "sai_yeu_cau" });
      const { cua, lenh, thamso, cho } = than.data;
      if (daThuHoi(cua))
        return traVe(res, 409, {
          loi: "Thiết bị này đã bị thu hồi — server không ký lệnh cho nó (khôi phục ở tab Cài đặt)",
          ma: "da_thu_hoi",
          chiTiet: null,
        });
      const kq = await boLenh.gui(
        { cua, lenh, thamso },
        `${phien!.vaiTro}@${ip}`,
      );
      if (!kq.ok) {
        const ma =
          kq.ma === "khong_co_cua" ||
          kq.ma === "lenh_khong_co" ||
          kq.ma === "sai_tham_so"
            ? 400
            : kq.ma === "mat_broker" || kq.ma === "loi_khoa"
              ? 503
              : 409;
        return traVe(res, ma, {
          loi: kq.nhan,
          ma: kq.ma,
          chiTiet: kq.chiTiet ?? null,
        });
      }
      if (!cho) return traVe(res, 202, { ketQua: kq.ketQua });
      return traVe(res, 200, { ketQua: await kq.xong });
    },
    "GET /api/lenh": ({ res, url }) =>
      traVe(res, 200, {
        dangCho: boLenh.dangCho(),
        daGui: so.docLenhGui(nha, gioiHan(url, 100, 1000)),
      }),

    "GET /api/thong-ke": ({ res, url }) => {
      const cua = url.searchParams.get("cua") || null;
      if (cua !== null && !/^[A-Za-z0-9-]{1,40}$/.test(cua))
        return traVe(res, 400, { loi: "cua sai dạng" });
      // mo_phong=1 / 0: có / không tính dữ liệu mô phỏng; không có = tự chọn (thong-ke.ts)
      const mp = url.searchParams.get("mo_phong");
      try {
        traVe(
          res,
          200,
          thongKe(so.db, {
            nha,
            cua,
            tu: url.searchParams.get("tu"),
            den: url.searchParams.get("den"),
            moPhong: mp === "1" ? true : mp === "0" ? false : null,
          }),
        );
      } catch (e) {
        traVe(res, 400, { loi: (e as Error).message });
      }
    },
    "GET /api/ket-noi": ({ res, url }) => {
      const cua = url.searchParams.get("cua") || null;
      traVe(res, 200, {
        ketNoi: so.docKetNoi(nha, cua, gioiHan(url, 200, 2000)),
      });
    },
    "GET /api/bao-mat": ({ res, url }) =>
      traVe(res, 200, { canhBao: so.docBaoMat(nha, gioiHan(url, 100, 1000)) }),
    "GET /api/phan-hoi": ({ res, url }) =>
      traVe(res, 200, { phanHoi: so.docPhanHoi(nha, gioiHan(url, 100, 1000)) }),

    "GET /api/the": ({ res }) => traVe(res, 200, { the: so.dsThe(nha) }),
    "POST /api/the": async ({ req, res }) => {
      const than = TheSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: loiZod(than.error) });
      const t = than.data;
      so.luuThe(
        nha,
        {
          loai: t.loai,
          ma: t.loai === "the" ? t.ma.toUpperCase() : t.ma,
          ten: t.ten,
          ghiChu: t.ghi_chu,
        },
        Date.now(),
      );
      traVe(res, 200, { ok: true, the: so.dsThe(nha) });
    },
    "DELETE /api/the": async ({ req, res }) => {
      const than = XoaTheSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: loiZod(than.error) });
      const ma =
        than.data.loai === "the" ? than.data.ma.toUpperCase() : than.data.ma;
      const co = so.xoaThe(nha, than.data.loai, ma);
      traVe(res, co ? 200 : 404, { ok: co, the: so.dsThe(nha) });
    },

    "GET /api/totp": ({ res }) => traVe(res, 200, dangNhap.thongTinTotp()),
    "POST /api/totp/khoi-tao": async ({ req, res, phien, ip }) => {
      const than = MatKhauSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: "thiếu mat_khau" });
      const kq = await dangNhap.khoiTaoTotp(
        phien!,
        than.data.mat_khau,
        ip,
        originTuXa ? `KhoaCua (${originTuXa.hostname})` : "KhoaCua",
      );
      if (!kq.ok)
        return traVe(res, kq.conLaiGiay ? 429 : 400, {
          loi: kq.loi,
          ...(kq.conLaiGiay ? { conLaiGiay: kq.conLaiGiay } : {}),
        });
      traVe(res, 200, { ok: true, biMat: kq.biMat, uri: kq.uri });
    },
    "POST /api/totp/xac-nhan": async ({ req, res, phien, ip }) => {
      const than = z.object({ ma: z.unknown() }).strict().safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: "thiếu ma" });
      const kq = await dangNhap.xacNhanTotp(phien!, than.data.ma, ip);
      if (!kq.ok)
        return traVe(res, kq.conLaiGiay ? 429 : 400, {
          loi: kq.loi,
          ...(kq.conLaiGiay ? { conLaiGiay: kq.conLaiGiay } : {}),
        });
      const c = {
        cua: "*",
        loai: "bat_totp",
        muc: "thong_tin",
        nhan: "Quản trị đã bật xác thực 2 bước (2FA TOTP)",
        chiTiet: { ip },
        luc: Date.now(),
      };
      bao(`[bao-mat] bat_totp (tu ${ip})`);
      try {
        if (duocGhi()) so.ghiBaoMat(nha, c);
      } catch {
        /* bỏ qua */
      }
      hub.phat("canh_bao", c);
      traVe(res, 200, { ok: true, ...dangNhap.thongTinTotp() });
    },
    "POST /api/totp/tat": async ({ req, res, phien, ip }) => {
      const than = z
        .object({ mat_khau: z.unknown(), ma: z.unknown() })
        .strict()
        .safeParse(await docThanJson(req));
      if (!than.success)
        return traVe(res, 400, { loi: "cần mat_khau và ma" });
      const kq = await dangNhap.tatTotp(
        phien!,
        than.data.mat_khau,
        than.data.ma,
        ip,
      );
      if (!kq.ok)
        return traVe(res, kq.conLaiGiay ? 429 : 400, {
          loi: kq.loi,
          ...(kq.conLaiGiay ? { conLaiGiay: kq.conLaiGiay } : {}),
        });
      const c = {
        cua: "*",
        loai: "tat_totp",
        muc: "canh_bao",
        nhan: "Quản trị đã tắt xác thực 2 bước (2FA TOTP)",
        chiTiet: { ip },
        luc: Date.now(),
      };
      bao(`[bao-mat] tat_totp (tu ${ip})`);
      try {
        if (duocGhi()) so.ghiBaoMat(nha, c);
      } catch {
        /* bỏ qua */
      }
      hub.phat("canh_bao", c);
      traVe(res, 200, { ok: true, ...dangNhap.thongTinTotp() });
    },

    "GET /api/auth-velxio": ({ res, phien }) => {
      if (!chiQuanTri(phien)) return traVe(res, 403, { loi: "chỉ quản trị" });
      res.writeHead(204, { "Cache-Control": "no-store" });
      res.end();
    },

    "GET /api/he-thong": async ({ req, res, phien }) => {
      const anToan = laAnToan(req);
      const gocOrigin = anToan
        ? originTuXa!.origin
        : `http://${req.headers.host ?? "localhost"}`;
      const cungOrigin = typeof velxioUrl === "string" && velxioUrl.startsWith("/");
      const [vx, nhung] = await Promise.all([
        kiemVelxio(),
        cungOrigin ? Promise.resolve(null) : kiemNhung(gocOrigin),
      ]);
      const velxioNhung = cungOrigin
        ? {
            duoc: vx.song ? true : null,
            lyDo: vx.song
              ? "cùng origin qua Nginx (frame-ancestors 'self')"
              : (vx.loi ?? "Velxio chưa trả lời"),
            xfo: null,
            frameAncestors: "frame-ancestors 'self'",
            luc: vx.luc,
          }
        : nhung!;
      traVe(res, 200, {
        broker: cong.trangThai(),
        cheDo: cauHinh.tep.che_do,
        originTuXa: originTuXa?.origin ?? null,
        velxioUrl: phien?.vaiTro === "quan_tri" ? velxioUrl : null,
        coTotp: dangNhap.coTotp(),
        velxio: vx,
        velxioNhung,
        thietBiGia: giamSat.trangThai(),
        lenh: boLenh.trangThai(),
        ghiNhatKy: trangThaiGhi(),
        chiDoc: trangThaiGhi().chiDoc,
        biMat: cauHinh.coBiMat(),
        soTinBoQua: cong.soTinBoQua(),
        soKhachSse: hub.soKhach(),
        node: process.version,
        pid: process.pid,
        chayTu: lucBat,
      });
    },
    "GET /api/cau-hinh": ({ res }) =>
      traVe(res, 200, {
        cauHinh: cauHinh.tepTrenDia,
        nhaDangChay: nha,
        canKhoiDongLai: cauHinh.canKhoiDongLai,
        biMat: cauHinh.coBiMat(),
        tep: "du-lieu/cau-hinh.json",
      }),
    "POST /api/cau-hinh": async ({ req, res, phien }) => {
      if (!chiQuanTri(phien)) return traVe(res, 403, { loi: "chỉ quản trị" });
      const kq = cauHinh.luu(await docThanJson(req));
      if (!kq.ok) return traVe(res, 400, { loi: kq.loi });
      so.dongBoThietBi(nha, cauHinh.tep.cua, Date.now()); // cửa mới thêm = thiết bị mới đăng ký
      hub.phat("cau_hinh", { dsCua: cauHinh.tep.cua });
      bao(
        `da doi cau hinh${kq.canKhoiDongLai ? " (can khoi dong lai server)" : ""}`,
      );
      traVe(res, 200, {
        ok: true,
        canKhoiDongLai: kq.canKhoiDongLai,
        cauHinh: cauHinh.tepTrenDia,
      });
    },

    "GET /api/thiet-bi": ({ res }) =>
      traVe(res, 200, {
        thietBi: so
          .dsThietBi(nha)
          .map((t) => ({ ...t, trongCauHinh: cauHinh.coCua(t.cua) })),
      }),
    "POST /api/thiet-bi": async ({ req, res, phien }) => {
      if (!chiQuanTri(phien)) return traVe(res, 403, { loi: "chỉ quản trị" });
      const than = ThietBiSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: loiZod(than.error) });
      const { cua, hanh_dong, ly_do } = than.data;
      const luc = Date.now();
      const co = so.doiTrangThaiThietBi(
        nha,
        cua,
        hanh_dong === "thu_hoi" ? "thu_hoi" : "hoat_dong",
        luc,
        ly_do ?? null,
      );
      if (!co) return traVe(res, 404, { loi: "không có thiết bị này" });
      docLaiThuHoi();
      const c = {
        cua,
        loai:
          hanh_dong === "thu_hoi" ? "thu_hoi_thiet_bi" : "khoi_phuc_thiet_bi",
        muc: "thong_tin",
        nhan:
          hanh_dong === "thu_hoi"
            ? `Quản trị thu hồi thiết bị${ly_do ? `: ${ly_do}` : ""}`
            : "Quản trị khôi phục thiết bị",
        chiTiet: { boi: phien!.vaiTro },
        luc,
      };
      bao(`[bao-mat] ${cua}: ${c.loai}`);
      if (duocGhi()) so.ghiBaoMat(nha, c);
      hub.phat("canh_bao", c);
      traVe(res, 200, {
        ok: true,
        thietBi: so
          .dsThietBi(nha)
          .map((t) => ({ ...t, trongCauHinh: cauHinh.coCua(t.cua) })),
      });
    },

    "GET /api/tai-lieu": ({ res }) => traVe(res, 200, { taiLieu: dsTaiLieu() }),

    "GET /api/thiet-bi-gia": ({ res }) => traVe(res, 200, giamSat.trangThai()),
    "POST /api/thiet-bi-gia": async ({ req, res }) => {
      const than = HanhDongSchema.safeParse(await docThanJson(req));
      if (!than.success) return traVe(res, 400, { loi: loiZod(than.error) });
      const kq = giamSat.hanhDong(than.data);
      if (!kq.ok) return traVe(res, 409, { loi: kq.loi });
      traVe(res, 200, { ok: true, trangThai: giamSat.trangThai() });
    },
  };
  const DUONG_CO = new Set(Object.keys(BANG).map((k) => k.split(" ")[1]));

  async function dinhTuyen(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
  ) {
    const phuongThuc = (req.method ?? "GET").toUpperCase();
    const khoa = `${phuongThuc === "HEAD" ? "GET" : phuongThuc} ${url.pathname}`;
    const ip = ipCua(req, laAnToan(req));
    const congKhai = CONG_KHAI[khoa];
    if (congKhai) return congKhai({ req, res, url, phien: null, ip });

    const { phien } = docPhien(req, res);
    if (!phien)
      return traVe(res, 401, {
        loi: "Chưa đăng nhập hoặc phiên đã hết hạn",
        ma: "chua_dang_nhap",
      });
    if (phien.vaiTro === "xem" && phuongThuc !== "GET" && phuongThuc !== "HEAD")
      return traVe(res, 403, {
        loi: "Tài khoản xem chỉ được đọc",
        ma: "chi_xem",
      });

    if (url.pathname === "/api/lich-su" && phuongThuc === "DELETE") {
      // Rủi ro 20: mọi lần xóa nhật ký phải để lại dấu vết trong bảng bao_mat (không xóa im lặng)
      const n = url.searchParams.get("nha") ?? nha;
      if (n !== nha)
        return traVe(res, 400, { loi: "chỉ được xóa lịch sử của nhà hiện tại" });
      const luc = Date.now();
      const daXoa = so.xoa(n, luc);
      const c = {
        cua: "*",
        loai: "xoa_lich_su",
        muc: "canh_bao",
        nhan: `Quản trị đã xóa toàn bộ nhật ký ra vào (${daXoa} bản ghi)`,
        chiTiet: { boi: phien.vaiTro, ip, nha: n, daXoa },
        luc,
      };
      bao(`[bao-mat] xoa_lich_su: ${daXoa} tin cua ${n} (tu ${ip})`);
      try {
        if (duocGhi()) so.ghiBaoMat(nha, c);
      } catch (e) {
        bao(`khong ghi duoc bao_mat: ${(e as Error).message}`);
      }
      hub.phat("canh_bao", c);
      return traVe(res, 200, { daXoa });
    }
    if (url.pathname === "/api/lich-su" || url.pathname === "/api/lich-su.csv") {
      const n = url.searchParams.get("nha") ?? nha;
      if (n !== nha)
        return traVe(res, 400, { loi: "chỉ được xem lịch sử của nhà hiện tại" });
      return mayGhi.xuLyHttp(req, res);
    }
    if (url.pathname.startsWith("/api/tai-lieu/")) {
      if (khoa.split(" ")[0] !== "GET")
        return traVe(res, 405, { loi: "sai phương thức" });
      // id chỉ dùng để TRA bảng cố định trong tai-lieu.ts, không bao giờ ghép vào đường dẫn file
      const kq = docTaiLieu(url.pathname.slice("/api/tai-lieu/".length));
      return kq.ok
        ? traVe(res, 200, { ...kq.muc, noiDung: kq.noiDung, suaLuc: kq.suaLuc })
        : traVe(res, kq.ma, { loi: kq.loi });
    }
    const f = BANG[khoa];
    if (f) return f({ req, res, url, phien, ip });
    return DUONG_CO.has(url.pathname)
      ? traVe(res, 405, { loi: "sai phương thức" })
      : traVe(res, 404, { loi: "không có đường này" });
  }

  /** Middleware kiểu connect cho Vite: chỉ nhận /api, còn lại chuyển cho `next` (file tĩnh / Vite). */
  function xuLyHttp(
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) {
    // MỘT cách đọc đường dẫn cho cả gác lẫn định tuyến: đường đã chuẩn hóa (bỏ /./, /x/../, %2e, dạng
    // tuyệt đối http://host/...). gacApi tự từ chối request có đường thô khác đường chuẩn hóa.
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://x");
    } catch {
      return traVe(res, 400, { loi: "URL không hợp lệ", ma: "bi_chan" });
    }
    if (url.pathname !== "/api" && !url.pathname.startsWith("/api/"))
      return next();
    gacApi(
      req,
      res,
      () => {
        dinhTuyen(req, res, url).catch((e: unknown) => {
          const ma = e instanceof LoiHttp ? e.ma : 500;
          if (ma === 500)
            bao(`loi ${req.method} ${url.pathname}: ${(e as Error).message}`);
          if (!res.headersSent)
            traVe(res, ma, {
              loi: ma === 500 ? "lỗi server" : (e as Error).message,
            });
          else res.end();
        });
      },
      url.pathname,
      { originTuXa },
    );
  }

  bao(
    `bat: nha ${nha}, che do ${cauHinh.tep.che_do}, ${cauHinh.tep.cua.length} cua, du lieu ${thuMucDuLieu}`,
  );

  let daDong = false;
  return {
    xuLyHttp,
    // cho test / script
    cauHinh,
    so,
    cong,
    boLenh,
    dangNhap,
    giamSat,
    hub,
    dong() {
      if (daDong) return;
      daDong = true;
      giamSat.dong();
      boLenh.dong();
      hub.dong();
      mayGhi.dong();
      cong.dong();
      dangNhap.dong();
      // Chỉ bản mới nhất trong tiến trình nhả khóa (xem chuKhoaKy)
      if (quyenKy.loai === "duoc" && chuKhoaKy.get(duongKhoaKy) === banNay) {
        quyenKy.tha();
        chuKhoaKy.delete(duongKhoaKy);
      }
      so.dong();
      bao("da dong");
    },
  };
}

function gioiHan(url: URL, macDinh: number, toiDa: number) {
  return Math.min(
    toiDa,
    Math.max(1, Math.trunc(Number(url.searchParams.get("gioi_han"))) || macDinh),
  );
}
