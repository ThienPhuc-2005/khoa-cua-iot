// Plugin Vite cắm server của app (may-chu.ts) vào server Vite: `vite` (dev) lẫn `vite preview` (bản demo).
// Mọi response (kể cả trang và file tĩnh) mang header chống nhúng khung — xem HEADER_CHONG_NHUNG.
// Tách khỏi vite.config.ts để test dựng được server Vite thật với thư mục dữ liệu / bí mật tạm
// (tests/plugin-vite.test.ts) — vite.config.ts chỉ gọi `mayChuKhoaCua()` không tham số.
//
// Vite KHỞI ĐỘNG LẠI server ngay trong tiến trình cũ mỗi khi sửa vite.config.ts hoặc BẤT KỲ file nào nó
// import (cả may-chu/*.ts, src/lib/hop-dong.ts), hoặc khi bấm `r`. Thứ tự của Vite 6 (restartServer):
// dựng server MỚI trước (configureServer → batMayChu mới), rồi mới `await server.close()` server cũ.
// Vì vậy:
// - Bản mới lấy khóa ký (cùng pid → "duoc") TRƯỚC khi bản cũ tắt; bản cũ tắt thì KHÔNG được xóa file khóa
//   của bản mới — may-chu.ts chỉ cho bản mới nhất trong tiến trình nhả khóa (sổ trên globalThis).
// - Dựng bản mới xong thì đóng bản cũ NGAY (không đợi Vite đóng httpServer cũ), để không có hai client
//   MQTT, hai bộ giám sát thiết bị giả, hai kết nối SQLite chạy chồng nhau. Dựng bản mới lỗi (vd
//   cau-hinh.json hỏng) thì bản cũ vẫn chạy nguyên — Vite báo "server restart failed" và giữ server cũ.
// - Vite nạp lại module config mỗi lần khởi động lại nên biến của module này mất; tham chiếu bản đang
//   chạy phải giữ trên globalThis.
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { batMayChu, type MayChu } from "./may-chu.ts";

type ToanCuc = { __mayChuKhoaCua?: MayChu };

/** Bản server đang chạy trong tiến trình này (để test / script xem). */
export const mayChuDangChay = (): MayChu | undefined =>
  (globalThis as ToanCuc).__mayChuKhoaCua;

/**
 * Header chống nhúng khung (clickjacking) cho MỌI response — index.html, file tĩnh lẫn /api. Các cổng của
 * localhost cùng một "site", nên cookie phiên SameSite=Strict VẪN đi theo khi một trang ở cổng localhost
 * khác (dev server khác, Velxio 3080, app cục bộ bị XSS) nhúng dashboard vào <iframe>; request do khung gửi
 * mang đúng Origin của dashboard nên lớp gác /api không phân biệt được. Không cho nhúng là cách duy nhất
 * chặn trò "dụ nhấp đúp vào nút Mở cửa nằm dưới một lớp trong suốt".
 */
export const HEADER_CHONG_NHUNG = {
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'",
} as const;

export function chongNhungKhung(
  _req: unknown,
  res: { setHeader: (ten: string, gt: string) => unknown },
  next: () => void,
) {
  for (const [ten, gt] of Object.entries(HEADER_CHONG_NHUNG))
    res.setHeader(ten, gt);
  next();
}

export function mayChuKhoaCua(
  tuyChon: Parameters<typeof batMayChu>[0] = {},
): Plugin {
  const bat = (server: ViteDevServer | PreviewServer) => {
    const g = globalThis as ToanCuc;
    const cu = g.__mayChuKhoaCua;
    const may = batMayChu(tuyChon); // ném lỗi → bản cũ không bị đụng tới
    g.__mayChuKhoaCua = may;
    cu?.dong(); // dong() idempotent: lúc Vite đóng httpServer cũ, lần gọi thứ hai không làm gì
    // Middleware thêm thẳng trong configureServer / configurePreviewServer chạy TRƯỚC middleware nội bộ của
    // Vite (sirv, indexHtml, transform, 404) → phủ cả `vite` lẫn `vite preview`.
    server.middlewares.use(chongNhungKhung);
    server.middlewares.use(may.xuLyHttp);
    server.httpServer?.once("close", () => {
      may.dong();
      if (g.__mayChuKhoaCua === may) g.__mayChuKhoaCua = undefined;
    });
  };
  return {
    name: "may-chu-khoa-cua",
    configureServer: bat,
    configurePreviewServer: bat,
  };
}
