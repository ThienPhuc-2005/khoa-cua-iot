// Server HTTP độc lập cho VPS (không nạp Vite / Rollup / esbuild vào RAM — tốn ~50 MB thay vì ~160 MB).
// Chỉ lắng nghe 127.0.0.1:<KHOA_CUA_CONG> (mặc định 5320) để đứng sau Nginx/Caddy HTTPS reverse proxy.
// Phục vụ toàn bộ API + SSE từ batMayChu() và tệp tĩnh đã build sẵn trong dashboard/dist/.
//
// Chạy:
//   KHOA_CUA_ORIGIN_TU_XA=https://khoa.thienphuc.tech npm run server
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { THU_MUC_BI_MAT_MAC_DINH, THU_MUC_DASHBOARD, thuMucDuLieuMacDinh } from "./cau-hinh.ts";
import { chuanOriginTuXa } from "./gac-api.ts";
import { batMayChu } from "./may-chu.ts";
import { chongNhungKhung } from "./plugin-vite.ts";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const cong = Math.trunc(Number(process.env.KHOA_CUA_CONG)) || 5320;
const thuMucDist = resolve(THU_MUC_DASHBOARD, "dist");
if (!existsSync(join(thuMucDist, "index.html"))) {
  console.error(`[server] Thieu ${join(thuMucDist, "index.html")} — hay chay "npm run build" truoc.`);
  process.exit(1);
}

const originEnv = (process.env.KHOA_CUA_ORIGIN_TU_XA ?? "").trim();
if (originEnv) chuanOriginTuXa(originEnv); // kiểm định dạng ngay lúc bật
const velxioHealthEnv = (process.env.KHOA_CUA_VELXIO_HEALTH ?? "").trim();
const velxioUrlEnv = process.env.KHOA_CUA_VELXIO_URL?.trim();

const may = batMayChu({
  thuMucDuLieu: thuMucDuLieuMacDinh(),
  thuMucBiMat: process.env.KHOA_CUA_BI_MAT || THU_MUC_BI_MAT_MAC_DINH,
  ...(originEnv ? { originTuXa: originEnv } : {}),
  ...(velxioHealthEnv ? { velxioHealth: velxioHealthEnv } : {}),
  ...(velxioUrlEnv !== undefined ? { velxioUrl: velxioUrlEnv || null } : {}),
});

const hostChoPhep = (() => {
  const xa = chuanOriginTuXa(may.cauHinh.originTuXa);
  const ds = [
    `localhost:${cong}`,
    `127.0.0.1:${cong}`,
    `[::1]:${cong}`,
  ];
  if (xa) {
    ds.push(xa.host.toLowerCase());
    if (!xa.host.includes(":")) ds.push(`${xa.hostname.toLowerCase()}:443`);
  }
  return new Set(ds);
})();

const CSP_TINH = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'self' http://localhost:3080 http://127.0.0.1:3080",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function phucVuTinh(urlPath: string, res: import("node:http").ServerResponse, headOnly: boolean) {
  let duong = "/";
  try {
    duong = decodeURIComponent(urlPath);
  } catch {
    res.writeHead(400);
    return res.end("Bad Request");
  }
  const sach = duong === "/" ? "index.html" : duong.replace(/^\/+/, "");
  const dich = resolve(thuMucDist, sach);
  // Chặn path traversal ra khỏi dist/
  if (dich !== thuMucDist && !dich.startsWith(thuMucDist + "/") && !dich.startsWith(thuMucDist + "\\")) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  let tep = dich;
  if (!existsSync(tep) || !statSync(tep).isFile()) {
    // SPA fallback cho các đường trang (không phải tệp tài nguyên thiếu)
    if (extname(sach)) {
      res.writeHead(404);
      return res.end("Not Found");
    }
    tep = join(thuMucDist, "index.html");
  }
  const ext = extname(tep).toLowerCase();
  const noiDung = readFileSync(tep);
  res.writeHead(200, {
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    "Content-Length": noiDung.length,
    "Content-Security-Policy": CSP_TINH,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control":
      sach.startsWith("khoa-assets/") || sach.startsWith("assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
  });
  res.end(headOnly ? undefined : noiDung);
}

const server = createServer((req, res) => {
  const host = (req.headers.host ?? "").toLowerCase();
  if (!hostChoPhep.has(host)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Host khong duoc phep");
  }
  chongNhungKhung(req, res, () => {
    may.xuLyHttp(req, res, () => {
      const m = (req.method ?? "GET").toUpperCase();
      if (m !== "GET" && m !== "HEAD") {
        res.writeHead(405);
        return res.end("Method Not Allowed");
      }
      let pathname: string;
      try {
        pathname = new URL(req.url ?? "/", "http://x").pathname;
      } catch {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Bad Request");
      }
      phucVuTinh(pathname, res, m === "HEAD");
    });
  });
});

server.listen(cong, "127.0.0.1", () => {
  console.log(
    `[server] dang chay doc lap tai http://127.0.0.1:${cong}${may.cauHinh.originTuXa ? ` (origin_tu_xa: ${may.cauHinh.originTuXa})` : " (chi loopback)"}`,
  );
});

let dangTat = false;
function tat(tinHieu: string) {
  if (dangTat) return;
  dangTat = true;
  console.log(`[server] nhan ${tinHieu}, dang dong...`);
  may.dong();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on("SIGINT", () => tat("SIGINT"));
process.on("SIGTERM", () => tat("SIGTERM"));
