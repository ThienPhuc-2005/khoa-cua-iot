// Tiện ích HTTP nhỏ dùng chung cho các đường /api/* (không thư viện ngoài).
import type { IncomingMessage, ServerResponse } from "node:http";

export function traVe(res: ServerResponse, ma: number, du: unknown) {
  if (res.headersSent) return void res.end();
  res.writeHead(ma, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(du));
}

export class LoiHttp extends Error {
  constructor(
    public ma: number,
    message: string,
  ) {
    super(message);
  }
}

/** Đọc thân request dạng JSON, tối đa `gioiHan` byte. Rỗng → {}. Sai → LoiHttp 400 / 413. */
export async function docThanJson(
  req: IncomingMessage,
  gioiHan = 16 * 1024,
): Promise<unknown> {
  const manh: Buffer[] = [];
  let tong = 0;
  for await (const m of req as AsyncIterable<Buffer>) {
    tong += m.length;
    if (tong > gioiHan) throw new LoiHttp(413, "thân request quá lớn");
    manh.push(m);
  }
  const chuoi = Buffer.concat(manh).toString("utf8").trim();
  if (!chuoi) return {};
  try {
    return JSON.parse(chuoi);
  } catch {
    throw new LoiHttp(400, "thân request không phải JSON");
  }
}

/**
 * MỌI giá trị của một cookie theo tên, đúng thứ tự trong header (không giải mã gì thêm — giá trị của ta là
 * base64url). Trùng tên là chuyện có thật: cookie không phân biệt cổng (RFC 6265 §8.5), nên một trang ở
 * http://localhost:<cổng khác> đặt được `khoacua_phien=…; path=/api` — path dài hơn nên đứng TRƯỚC cookie
 * thật (§5.4). Lấy giá trị đầu tiên là bị đá ra khỏi phiên: bên gọi phải thử từng giá trị.
 */
export function docCookieTatCa(req: IncomingMessage, ten: string): string[] {
  const dong = req.headers.cookie;
  if (!dong) return [];
  const ra: string[] = [];
  for (const phan of dong.split(";")) {
    const i = phan.indexOf("=");
    if (i < 0) continue;
    if (phan.slice(0, i).trim() === ten) ra.push(phan.slice(i + 1).trim());
  }
  return ra;
}

const laLoopback = (ip: string) =>
  ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";

const boIpv4Mapped = (ip: string) =>
  ip.startsWith("::ffff:") ? ip.slice(7) : ip;

/**
 * IP phía kia (đã bỏ tiền tố IPv4-mapped "::ffff:").
 * Chỉ đọc X-Real-IP / X-Forwarded-For khi `tinProxy = true` (đã cấu hình origin_tu_xa) VÀ kết nối TCP
 * thực sự tới từ loopback (Nginx / Caddy trên cùng máy) — tránh bị client tự giả mạo header đổi IP.
 */
export function ipCua(req: IncomingMessage, tinProxy = false): string {
  const goc = boIpv4Mapped(req.socket.remoteAddress ?? "?");
  if (tinProxy && laLoopback(goc)) {
    const thuc = req.headers["x-real-ip"];
    const xff = req.headers["x-forwarded-for"];
    const raw =
      typeof thuc === "string"
        ? thuc.trim()
        : typeof xff === "string"
          ? (xff.split(",").pop() ?? "").trim()
          : "";
    if (raw && raw.length <= 64 && /^[0-9a-fA-F:.]+$/.test(raw))
      return boIpv4Mapped(raw);
  }
  return goc;
}
