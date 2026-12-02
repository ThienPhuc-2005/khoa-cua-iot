// TOTP (RFC 6238 / RFC 4226) thuần bằng node:crypto — không cần thư viện ngoài.
// Dùng cho xác thực 2 bước (2FA) tài khoản quản trị web (đóng rủi ro #13):
// - Bí mật 160 bit (20 byte ngẫu nhiên → 32 ký tự Base32, chuẩn Google Authenticator / Aegis / Bitwarden).
// - Bước thời gian 30 s, HMAC-SHA1, 6 chữ số, chấp nhận lệch đồng hồ ±1 bước (±30 s).
// - Chống dùng lại mã trong cùng bước thời gian (`buocCuoi`), so thời gian hằng định (`timingSafeEqual`).
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BANG_B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const CHU_KY_TOTP_MS = 30_000;
export const MAU_BI_MAT_TOTP = /^[A-Z2-7]{32}$/;
export const MAU_MA_TOTP = /^\d{6}$/;

/** Mã hóa Buffer sang Base32 (RFC 4648, không padding '='). */
export function maHoaBase32(buf: Buffer): string {
  let bit = 0;
  let gt = 0;
  let ra = "";
  for (const b of buf) {
    gt = (gt << 8) | b;
    bit += 8;
    while (bit >= 5) {
      ra += BANG_B32[(gt >>> (bit - 5)) & 31];
      bit -= 5;
    }
  }
  if (bit > 0) ra += BANG_B32[(gt << (5 - bit)) & 31];
  return ra;
}

/** Giải mã Base32 (bỏ khoảng trắng / gạch ngang, không phân biệt hoa thường). */
export function giaiMaBase32(chuoi: string): Buffer {
  const sach = chuoi.toUpperCase().replace(/[\s=-]/g, "");
  let bit = 0;
  let gt = 0;
  const ra: number[] = [];
  for (const ch of sach) {
    const idx = BANG_B32.indexOf(ch);
    if (idx < 0) throw new Error(`Ký tự Base32 không hợp lệ: "${ch}"`);
    gt = (gt << 5) | idx;
    bit += 5;
    if (bit >= 8) {
      ra.push((gt >>> (bit - 8)) & 0xff);
      bit -= 8;
    }
  }
  return Buffer.from(ra);
}

/** Sinh bí mật TOTP 160 bit (32 ký tự Base32). */
export function taoBiMatTotp(): string {
  return maHoaBase32(randomBytes(20));
}

/** Tính mã HOTP/TOTP 6 chữ số tại bộ đếm `buoc` (floor(unixMs / 30_000)). */
export function tinhTotp(biMatBase32: string, buoc: number): string {
  const khoa = giaiMaBase32(biMatBase32);
  const dem = Buffer.alloc(8);
  dem.writeBigUInt64BE(BigInt(buoc));
  const mac = createHmac("sha1", khoa).update(dem).digest();
  const lech = mac[mac.length - 1] & 0x0f;
  const so =
    ((mac[lech] & 0x7f) << 24) |
    ((mac[lech + 1] & 0xff) << 16) |
    ((mac[lech + 2] & 0xff) << 8) |
    (mac[lech + 3] & 0xff);
  return String(so % 1_000_000).padStart(6, "0");
}

/**
 * Kiểm mã 6 chữ số trong cửa sổ `±cuaSo` bước (mặc định ±1 = 90 s quanh giờ hiện tại).
 * Chống phát lại: từ chối mọi bước `<= buocCuoi` (mã đã dùng hoặc mã cũ hơn bước đã dùng).
 */
export function kiemTotp(
  biMatBase32: string,
  ma: unknown,
  bayGioMs = Date.now(),
  buocCuoi = -1,
  cuaSo = 1,
): { ok: true; buoc: number } | { ok: false } {
  if (typeof ma !== "string") return { ok: false };
  const sach = ma.replace(/\s+/g, "");
  if (!MAU_MA_TOTP.test(sach)) return { ok: false };
  const hienTai = Math.floor(bayGioMs / CHU_KY_TOTP_MS);
  const bMa = Buffer.from(sach, "utf8");
  let khopBuoc: number | null = null;
  for (let d = -cuaSo; d <= cuaSo; d++) {
    const b = hienTai + d;
    if (b < 0 || b <= buocCuoi) continue;
    const dung = Buffer.from(tinhTotp(biMatBase32, b), "utf8");
    if (timingSafeEqual(bMa, dung) && khopBuoc === null) khopBuoc = b;
  }
  return khopBuoc !== null ? { ok: true, buoc: khopBuoc } : { ok: false };
}

/** Tạo URI otpauth:// để quét QR bằng ứng dụng Authenticator. */
export function taoUriTotp(
  biMatBase32: string,
  taiKhoan = "quan_tri",
  nhaPhatHanh = "KhoaCua",
): string {
  const nhan = `${encodeURIComponent(nhaPhatHanh)}:${encodeURIComponent(taiKhoan)}`;
  return `otpauth://totp/${nhan}?secret=${biMatBase32}&issuer=${encodeURIComponent(nhaPhatHanh)}&algorithm=SHA1&digits=6&period=30`;
}
