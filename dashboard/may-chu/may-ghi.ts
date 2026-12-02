// Máy ghi nhật ký: nghe nhatky / canhbao / ketnoi qua cổng MQTT CHUNG của server (cong-mqtt.ts — không
// mở client riêng) rồi cất vào SQLite, ghi cả lúc không ai mở dashboard. Dashboard hỏi lịch sử qua HTTP
// (sau lớp gác + đăng nhập của may-chu.ts):
//   GET    /api/lich-su?nha=<nha>&gioi_han=<n>[&mo_phong=1]   tin đã ghi (cũ → mới) + mốc bắt đầu ghi
//   GET    /api/lich-su.csv?nha=<nha>                         xuất CSV (mở bằng Excel) cho báo cáo
//   DELETE /api/lich-su?nha=<nha>                             xóa lịch sử của nhà đó
// `nha` bỏ trống = nhà trong cấu hình. GET KHÔNG có tác dụng phụ: bản cũ "hỏi một nhà chưa ghi = bắt đầu
// ghi nhà đó" đã bỏ — nhà được ghi là nhà trong du-lieu/cau-hinh.json (đổi bằng POST /api/cau-hinh).
import type { IncomingMessage, ServerResponse } from "node:http";
import { taoCongMqtt, type CongMqtt } from "./cong-mqtt.ts";
import { traVe } from "./http.ts";
import { MA_NHA_HOP_LE, moSoGhi, type SoGhi } from "./so-ghi.ts";
import { khoangNgay } from "./thong-ke.ts";

export const NHA_MAC_DINH = "nhom3-a7f2";
export const DOC_TOI_DA = 5000;

type CauHinh = {
  /** File SQLite (bỏ qua nếu truyền `so`). */
  duongDan: string;
  /** Sổ đã mở sẵn (may-chu.ts mở một lần, dùng chung). */
  so?: SoGhi;
  /** Cổng MQTT chung của server. Không truyền thì tự mở một cổng tới `broker` (chạy riêng / test). */
  cong?: CongMqtt;
  broker?: string;
  nha?: string;
  bao?: (dong: string) => void;
  /**
   * Có được ghi tin MQTT vào SQLite lúc này không (mặc định: luôn được). may-chu.ts trả false khi một server
   * KHÁC trên máy đang giữ quyền ký: server đó đã ghi, ghi thêm ở đây = mỗi tin hai dòng (thống kê gấp đôi).
   */
  choGhi?: () => boolean;
};

export function batMayGhi({
  duongDan,
  so: soCoSan,
  cong: congCoSan,
  broker = "mqtt://127.0.0.1:1883",
  nha = NHA_MAC_DINH,
  bao = (d) => console.log(`[may-ghi] ${d}`),
  choGhi = () => true,
}: CauHinh) {
  const so = soCoSan ?? moSoGhi(duongDan);
  if (so.saoLuu) bao(`da nang cap CSDL, ban sao luu: ${so.saoLuu}`);
  so.themNha(nha, Date.now());
  const cong =
    congCoSan ??
    taoCongMqtt({
      ketNoi: { url: broker, moTa: broker, tuyChon: {} },
      nha,
      coCua: () => true,
      bao,
    });

  const boNghe = cong.nghe((t) => {
    if (t.kenh !== "nhatky" && t.kenh !== "canhbao" && t.kenh !== "ketnoi")
      return;
    if (!choGhi()) return;
    try {
      if (t.kenh === "nhatky" || t.kenh === "canhbao")
        so.ghi(t.topic, t.noiDung, t.nhanLuc);
      else if (t.kenh === "ketnoi") so.ghiKetNoi(nha, t.cua, t.gt, t.nhanLuc);
    } catch (e) {
      bao(`khong ghi duoc: ${(e as Error).message}`);
    }
  });

  function tuLuc(n: string): number {
    return so.dsNha().find((x) => x.nha === n)?.tuLuc ?? Date.now();
  }

  /** Middleware kiểu connect: không phải đường /api/lich-su thì chuyển cho `next`. */
  function xuLyHttp(
    req: IncomingMessage,
    res: ServerResponse,
    next?: () => void,
  ) {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname !== "/api/lich-su" && url.pathname !== "/api/lich-su.csv")
      return next ? next() : traVe(res, 404, { loi: "khong co duong nay" });

    const n = url.searchParams.get("nha") ?? nha;
    if (!MA_NHA_HOP_LE.test(n))
      return traVe(res, 400, { loi: "nha phai la chu/so/gach ngang" });

    try {
      if (req.method === "DELETE" && url.pathname === "/api/lich-su") {
        const daXoa = so.xoa(n, Date.now());
        bao(`xoa ${daXoa} tin cua ${n}`);
        return traVe(res, 200, { daXoa });
      }
      if (req.method !== "GET" && req.method !== "HEAD")
        return traVe(res, 405, { loi: "chi GET hoac DELETE" });

      const moPhong = url.searchParams.get("mo_phong") === "1";
      if (url.pathname === "/api/lich-su.csv") {
        const cuaLoc = url.searchParams.get("cua") || null;
        if (cuaLoc !== null && !/^[A-Za-z0-9-]{1,40}$/.test(cuaLoc))
          return traVe(res, 400, { loi: "cua sai dạng" });
        const tu = url.searchParams.get("tu");
        const den = url.searchParams.get("den");
        let kh: { tuGiay: number; denGiay: number } | null = null;
        if (tu || den) {
          const r = khoangNgay(tu, den, Date.now());
          if (typeof r === "string") return traVe(res, 400, { loi: r });
          kh = r;
        }
        const gomCanhBao = url.searchParams.get("gom_canh_bao") === "1";
        // Mặc định chỉ xuất kenh = 'nhatky' để không nhân đôi các bản sao trên kênh 'canhbao'
        const ds = so.doc(n, Number.MAX_SAFE_INTEGER, { moPhong }).filter((x) => {
          const [, , c, kenh] = x.topic.split("/");
          if (!gomCanhBao && kenh !== "nhatky") return false;
          if (cuaLoc && c !== cuaLoc) return false;
          if (kh) {
            try {
              const s = JSON.parse(x.noiDung) as { t?: unknown };
              const ts = typeof s.t === "number" ? s.t : Math.floor(x.nhanLuc / 1000);
              if (ts < kh.tuGiay || ts >= kh.denGiay) return false;
            } catch {
              return false;
            }
          }
          return true;
        });
        const csv = thanhCsv(ds);
        const tenTep = `nhat-ky-${n}${cuaLoc ? `-${cuaLoc}` : ""}.csv`;
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Length": Buffer.byteLength(csv, "utf8"),
          "Content-Disposition": `attachment; filename="${tenTep}"`,
        });
        return res.end(req.method === "HEAD" ? undefined : csv);
      }
      const gioiHan = Math.min(
        DOC_TOI_DA,
        Math.max(1, Math.trunc(Number(url.searchParams.get("gioi_han"))) || 2000),
      );
      return traVe(res, 200, {
        nha: n,
        tuLuc: tuLuc(n),
        noiBroker: cong.dangNoi(),
        tin: so.doc(n, gioiHan, { moPhong }),
      });
    } catch (e) {
      return traVe(res, 500, { loi: (e as Error).message });
    }
  }

  return {
    xuLyHttp,
    so,
    dong() {
      boNghe();
      if (!congCoSan) cong.dong();
      if (!soCoSan) so.dong();
    },
  };
}

const COT_CSV = [
  "nhan_luc",
  "cua",
  "kenh",
  "boot",
  "stt",
  "t",
  "su_kien",
  "cach",
  "ma",
  "lydo",
  "sai",
] as const;

/** CSV có BOM để Excel đọc đúng tiếng Việt; giờ ghi dạng ISO (UTC). */
export function thanhCsv(
  tin: { topic: string; noiDung: string; nhanLuc: number }[],
): string {
  const o = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    // Chặn "CSV injection": ô bắt đầu bằng = + - @ bị Excel coi là công thức
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const dong = tin.map((x) => {
    const [, , cua, kenh] = x.topic.split("/");
    const s = JSON.parse(x.noiDung) as Record<string, unknown>;
    const t = typeof s.t === "number" ? new Date(s.t * 1000).toISOString() : "";
    return [
      new Date(x.nhanLuc).toISOString(),
      cua,
      kenh,
      s.boot,
      s.stt,
      t,
      s.su_kien,
      s.cach,
      s.ma,
      s.lydo,
      s.sai,
    ]
      .map(o)
      .join(",");
  });
  return "﻿" + [COT_CSV.join(","), ...dong].join("\r\n") + "\r\n";
}
