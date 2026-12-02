// Kiểm từ phía server xem trang editor của Velxio (http://127.0.0.1:3080/editor/) có cho app NHÚNG vào
// <iframe> không — trình duyệt không cho JS biết một iframe khác origin bị chặn (trang lỗi của Chrome vẫn
// bắn sự kiện load), nên giao diện hỏi /api/he-thong (trường velxioNhung) rồi mới quyết định hiện iframe
// hay hiện hướng dẫn + nút mở cửa sổ riêng.
//
// Luật trình duyệt (CSP Level 3 + HTML): có chỉ thị `frame-ancestors` thì X-Frame-Options bị BỎ QUA;
// không có thì X-Frame-Options DENY / SAMEORIGIN chặn (app và Velxio khác cổng = khác origin). Velxio gốc
// gửi "X-Frame-Options: SAMEORIGIN"; wokwi/cho-nhung-velxio.sh gỡ nó và thêm
// "frame-ancestors 'self' http://localhost:5320 http://127.0.0.1:5320" (+ NHUNG_THEM khi thử ở cổng khác).
// URL kiểm là hằng số (không lấy từ request) — không có SSRF.

export const VELXIO_EDITOR = "http://127.0.0.1:3080/editor/";

export type KetQuaNhung = {
  /** null = chưa biết (Velxio không trả lời). */
  duoc: boolean | null;
  lyDo: string;
  /** Header thật Velxio gửi — để hướng dẫn trên giao diện nói đúng chỗ cần sửa. */
  xfo: string | null;
  frameAncestors: string | null;
  luc: number;
};

/** Một nguồn trong frame-ancestors có cho `origin` (vd "http://localhost:5332") nhúng không. */
function nguonKhop(nguon: string, origin: URL, goc: URL): boolean {
  const n = nguon.trim();
  if (!n) return false;
  const thuong = n.toLowerCase();
  if (thuong === "'none'") return false;
  if (thuong === "'self'") return origin.origin === goc.origin;
  if (thuong === "*")
    return origin.protocol === "http:" || origin.protocol === "https:";
  if (/^[a-z][a-z0-9+.-]*:$/.test(thuong)) {
    // scheme-source: "http:" cho phép cả https (nâng cấp an toàn)
    return (
      thuong === origin.protocol ||
      (thuong === "http:" && origin.protocol === "https:")
    );
  }
  // host-source: [scheme://]host[:port][/path]
  const m =
    /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([^/:]+|\[[^\]]+\])(?::(\d+|\*))?(?:\/.*)?$/.exec(
      thuong,
    );
  if (!m) return false;
  const [, scheme, saoCon, host, cong] = m;
  if (scheme && scheme + ":" !== origin.protocol) return false;
  if (!scheme && origin.protocol !== goc.protocol) return false;
  const hostO = origin.hostname.toLowerCase();
  if (saoCon ? !hostO.endsWith("." + host) : hostO !== host) return false;
  const congO = origin.port || (origin.protocol === "https:" ? "443" : "80");
  if (cong === "*") return true;
  const congN = cong ?? (scheme === "https" ? "443" : "80");
  return congN === congO;
}

/**
 * Thuần (test gọi thẳng): với header Velxio trả về, trang ở `origin` có nhúng được `urlTrang` không.
 * `csp` có thể gồm nhiều chính sách (header lặp lại được nối bằng ", "): MỌI chính sách có frame-ancestors
 * đều phải cho phép.
 */
export function velxioChoNhung(
  h: { xfo: string | null; csp: string | null },
  origin: string,
  urlTrang = VELXIO_EDITOR,
): { duoc: boolean; lyDo: string; frameAncestors: string | null } {
  let o: URL;
  let goc: URL;
  try {
    o = new URL(origin);
    goc = new URL(urlTrang);
  } catch {
    return { duoc: false, lyDo: "origin không hợp lệ", frameAncestors: null };
  }
  const dsFa = (h.csp ?? "")
    .split(",")
    .map((chinhSach) =>
      chinhSach
        .split(";")
        .map((d) => d.trim())
        .find((d) => /^frame-ancestors(\s|$)/i.test(d)),
    )
    .filter((d): d is string => d !== undefined);
  if (dsFa.length > 0) {
    const fa = dsFa.join(" ; ");
    for (const d of dsFa) {
      const nguon = d.split(/\s+/).slice(1);
      if (!nguon.some((n) => nguonKhop(n, o, goc)))
        return {
          duoc: false,
          lyDo: `Velxio chỉ cho nhúng từ: ${nguon.join(" ") || "(không ai)"} — app đang ở ${o.origin}`,
          frameAncestors: fa,
        };
    }
    return {
      duoc: true,
      lyDo: `frame-ancestors cho phép ${o.origin}`,
      frameAncestors: fa,
    };
  }
  const xfo = (h.xfo ?? "").trim().toUpperCase();
  if (xfo === "DENY")
    return {
      duoc: false,
      lyDo: "Velxio gửi X-Frame-Options: DENY",
      frameAncestors: null,
    };
  if (xfo === "SAMEORIGIN")
    return o.origin === goc.origin
      ? { duoc: true, lyDo: "cùng origin", frameAncestors: null }
      : {
          duoc: false,
          lyDo: "Velxio gửi X-Frame-Options: SAMEORIGIN (app khác cổng = khác origin)",
          frameAncestors: null,
        };
  return {
    duoc: true,
    lyDo: "Velxio không gửi header chống nhúng",
    frameAncestors: null,
  };
}

/** Bộ kiểm có đệm ngắn: hỏi Velxio tối đa một lần mỗi `ttlMs`, tính kết quả cho từng origin. */
export function taoKiemNhung(url = VELXIO_EDITOR, ttlMs = 5000) {
  let dem: {
    xfo: string | null;
    csp: string | null;
    loi: string | null;
    luc: number;
  } | null = null;
  return async function kiem(origin: string): Promise<KetQuaNhung> {
    if (!dem || Date.now() - dem.luc >= ttlMs) {
      try {
        const r = await fetch(url, {
          method: "HEAD",
          signal: AbortSignal.timeout(1500),
        });
        dem = {
          xfo: r.headers.get("x-frame-options"),
          csp: r.headers.get("content-security-policy"),
          loi: r.ok ? null : `HTTP ${r.status}`,
          luc: Date.now(),
        };
      } catch (e) {
        dem = {
          xfo: null,
          csp: null,
          loi: (e as Error).message,
          luc: Date.now(),
        };
      }
    }
    if (dem.loi)
      return {
        duoc: null,
        lyDo: `Velxio không trả lời (${dem.loi})`,
        xfo: null,
        frameAncestors: null,
        luc: dem.luc,
      };
    const kq = velxioChoNhung(dem, origin, url);
    return { ...kq, xfo: dem.xfo, luc: dem.luc };
  };
}
