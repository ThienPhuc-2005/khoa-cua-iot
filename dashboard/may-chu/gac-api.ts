// Lớp gác đặt đầu MỌI đường /api/*. Phải có, vì middleware của plugin Vite (configureServer /
// configurePreviewServer) chạy TRƯỚC host-check và CORS của chính Vite — không tự gác thì một trang web
// lạ mở trong trình duyệt của người dùng gửi được request tới http://localhost:<cổng>/api/... (CSRF),
// hoặc đổi DNS tên miền của nó về 127.0.0.1 để đọc trả lời (DNS rebinding).
//
// Luật:
// 1. Host phải là localhost:<cổng>, 127.0.0.1:<cổng> hoặc [::1]:<cổng>, với <cổng> là cổng request đi
//    vào. Chặn DNS rebinding (Host là tên miền của kẻ tấn công).
// 2. Sec-Fetch-Site (trình duyệt tự gắn, trang web không sửa được) có mặt mà khác "same-origin" / "none"
//    → chặn, kể cả GET. Tức chặn cả "same-site": các cổng của localhost cùng một site, nên một trang ở
//    http://localhost:<cổng khác> (dev server khác, Velxio, app cục bộ bị XSS) gửi request kèm cookie phiên
//    SameSite=Strict được — chỉ header này phân biệt được nó với chính dashboard. Thiếu header (curl, công
//    cụ, trình duyệt rất cũ) thì để luật 1 và 3 lo.
// 3. Mọi request không phải GET/HEAD phải có cả ba:
//    - Origin đúng một origin ở luật 1 (trình duyệt luôn gắn Origin cho POST/PUT/DELETE từ trang web);
//    - header X-Khoa-Cua: 1 (header tự đặt = request "không đơn giản", form HTML không gửi được, fetch
//      khác origin phải qua preflight mà ta không bao giờ cho qua);
//    - Content-Type application/json (form HTML chỉ gửi được urlencoded / multipart / text/plain).
// 4. KHÔNG BAO GIỜ trả Access-Control-Allow-*: không origin nào khác được đọc trả lời.
// 5. GET không có tác dụng phụ (quy ước của các đường trong may-chu/; gác chỉ bảo đảm phần còn lại).
// Cookie phiên còn SameSite=Strict (dang-nhap.ts) — lớp thứ hai, nhưng chỉ với trang KHÁC site: trang ở cổng
// localhost khác vẫn được trình duyệt gửi cookie (luật 2 lo việc gọi thẳng; header chống nhúng khung ở
// plugin-vite.ts lo việc nhúng dashboard vào <iframe> rồi dụ người dùng tự bấm).
import type { IncomingMessage, ServerResponse } from "node:http";

export const HEADER_RIENG = "x-khoa-cua";

/** Các Host hợp lệ cho một cổng trên loopback. */
export const hostHopLe = (cong: number) => [
  `localhost:${cong}`,
  `127.0.0.1:${cong}`,
  `[::1]:${cong}`,
];

export type OriginTuXa = { origin: string; host: string; hostname: string };

/**
 * Chuẩn hóa `origin_tu_xa` (khi chạy sau Nginx/Caddy HTTPS trên VPS).
 * Bắt buộc dạng `https://<ten-mien>` (không đường dẫn, không query, không mật khẩu, tuyệt đối không `http://`).
 * Rỗng → null (chế độ loopback thuần mặc định). Sai định dạng → ném lỗi.
 */
export function chuanOriginTuXa(gt?: string | null): OriginTuXa | null {
  const sach = (gt ?? "").trim();
  if (!sach) return null;
  let u: URL;
  try {
    u = new URL(sach);
  } catch {
    throw new Error(`origin_tu_xa "${sach}" không phải URL hợp lệ`);
  }
  if (u.protocol !== "https:")
    throw new Error(`origin_tu_xa phải dùng https:// (nhận "${u.protocol}")`);
  if (u.username || u.password || u.search || u.hash || u.pathname !== "/")
    throw new Error(
      `origin_tu_xa chỉ được chứa scheme + host (vd https://khoa.thienphuc.tech)`,
    );
  return {
    origin: u.origin.toLowerCase(),
    host: u.host.toLowerCase(),
    hostname: u.hostname.toLowerCase(),
  };
}

/** Request đi qua origin từ xa (HTTPS sau reverse proxy) hay đi thẳng trên loopback? */
export function laRequestTuXa(
  req: IncomingMessage,
  originTuXa?: string | OriginTuXa | null,
): boolean {
  const xa =
    typeof originTuXa === "string" || !originTuXa
      ? chuanOriginTuXa(originTuXa)
      : originTuXa;
  if (!xa) return false;
  return (req.headers.host ?? "").toLowerCase() === xa.host;
}

export type KetQuaGac = { ok: true } | { ok: false; loi: string };
export type TuyChonGac = { originTuXa?: string | OriginTuXa | null };

/** Kiểm một request /api/* (thuần, không ghi response — test gọi thẳng). */
export function kiemRequest(
  req: IncomingMessage,
  tuyChon: TuyChonGac = {},
): KetQuaGac {
  const cong = req.socket.localPort;
  if (!cong) return { ok: false, loi: "không biết cổng" };
  const hopLe = hostHopLe(cong);
  const xa =
    typeof tuyChon.originTuXa === "string" || !tuyChon.originTuXa
      ? chuanOriginTuXa(tuyChon.originTuXa)
      : tuyChon.originTuXa;
  const host = (req.headers.host ?? "").toLowerCase();
  const quaXa = xa !== null && host === xa.host;
  if (!quaXa && !hopLe.includes(host))
    return {
      ok: false,
      loi: `Host "${host.slice(0, 80)}" không được phép — chỉ localhost / 127.0.0.1 / [::1] cổng ${cong}${xa ? ` hoặc ${xa.host}` : ""}`,
    };
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin" && site !== "none")
    return {
      ok: false,
      loi: `request từ trang web khác (Sec-Fetch-Site: ${String(site).slice(0, 20)})`,
    };

  const phuongThuc = (req.method ?? "GET").toUpperCase();
  if (phuongThuc === "GET" || phuongThuc === "HEAD") return { ok: true };

  const origin = (req.headers.origin ?? "").toLowerCase();
  if (!origin) return { ok: false, loi: "thiếu Origin" };
  const originOk = quaXa
    ? origin === xa.origin
    : hopLe.some((h) => origin === `http://${h}`);
  if (!originOk)
    return {
      ok: false,
      loi: `Origin "${origin.slice(0, 80)}" không được phép`,
    };
  if (req.headers[HEADER_RIENG] !== "1")
    return { ok: false, loi: "thiếu header X-Khoa-Cua: 1" };
  const loai = (req.headers["content-type"] ?? "").toLowerCase();
  if (!/^application\/json\s*(;|$)/.test(loai))
    return { ok: false, loi: "Content-Type phải là application/json" };
  return { ok: true };
}

/** Đường dẫn đã chuẩn hóa của request — đúng cách bộ định tuyến (may-chu.ts) đọc. */
export const duongChuan = (req: IncomingMessage): string =>
  new URL(req.url ?? "/", "http://x").pathname;

/**
 * Middleware kiểu connect. Đường không phải /api → `next()`. Bị chặn → 403 JSON. Qua → gắn header an toàn
 * rồi `next()`. Không bao giờ đặt Access-Control-Allow-*.
 *
 * `duong` = đường bên gọi dùng để định tuyến (mặc định: `duongChuan(req)`). Gác và định tuyến PHẢI đọc
 * đường dẫn cùng một cách: nếu gác cắt chuỗi thô còn định tuyến dùng đường đã chuẩn hóa thì
 * `/x/../api/...`, `/./api/...`, `/%2e/api/...` hay `GET http://evil/api/...` lọt qua gác (chuỗi thô không
 * bắt đầu bằng /api) mà vẫn tới đúng đường /api. Thêm một lớp: đường thô phải bắt đầu đúng bằng đường đã
 * chuẩn hóa, không thì 400 — trình duyệt luôn gửi đường đã chuẩn hóa, chỉ công cụ tự chế mới gửi kiểu kia.
 */
export function gacApi(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
  duong: string = duongChuan(req),
  tuyChon: TuyChonGac = {},
) {
  if (duong !== "/api" && !duong.startsWith("/api/")) return next();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!(req.url ?? "").startsWith(duong)) {
    res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ loi: "đường dẫn chưa chuẩn hóa", ma: "bi_chan" }));
    return;
  }
  const kq = kiemRequest(req, tuyChon);
  if (!kq.ok) {
    res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ loi: kq.loi, ma: "bi_chan" }));
    return;
  }
  next();
}
