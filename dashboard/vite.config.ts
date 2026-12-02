import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { chuanOriginTuXa } from "./may-chu/gac-api.ts";
import { mayChuKhoaCua } from "./may-chu/plugin-vite.ts";

// Nếu đặt KHOA_CUA_ORIGIN_TU_XA (vd https://khoa.thienphuc.tech) khi chạy vite preview sau Nginx,
// cho Vite nhận đúng hostname đó (vẫn chỉ nghe loopback 127.0.0.1:5320).
const hostTuXa = (() => {
  const s = process.env.KHOA_CUA_ORIGIN_TU_XA?.trim();
  return s ? [chuanOriginTuXa(s)!.hostname] : undefined;
})();

// Server của app (đăng nhập, SSE, ký lệnh v2, máy ghi SQLite, thống kê, thiết bị giả) chạy cùng tiến trình
// server Vite: bật dashboard (Khoa-Cua.exe / `npm run preview` / `npm run dev`) là bắt đầu ghi, kể cả khi
// đóng cửa sổ. Tắt bằng tat-khoa-cua.bat. Chi tiết: may-chu/may-chu.ts.
// Chạy được cả bằng `vite preview` (bản build, dùng cho demo): plugin cắm vào configurePreviewServer.
// Sửa file này (hay may-chu/*.ts, hay bấm `r`) thì Vite dựng server MỚI trước rồi mới đóng server cũ, ngay
// trong tiến trình cũ — plugin lo đóng bản cũ và giữ khóa ký cho bản mới (may-chu/plugin-vite.ts).
// KHÔNG chạy với --host: server chỉ nghe loopback, lớp gác /api còn tự kiểm Host + Origin (may-chu/gac-api.ts).

export default defineConfig({
  plugins: [react(), tailwindcss(), mayChuKhoaCua()],
  server: {
    port: 5320,
    strictPort: true,
    // Server dev phục vụ được file bất kỳ trong thư mục cho phép: chặn hẳn bí mật của đồ án.
    // (Mặc định của Vite 6 là 4 mẫu đầu — khai báo deny là THAY danh sách nên phải chép lại.)
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/bi-mat/**",
        "**/broker/**",
        "**/*.khoa",
        "**/du-lieu/**",
      ],
    },
  },
  preview: { port: 5320, strictPort: true, ...(hostTuXa ? { allowedHosts: hostTuXa } : {}) },
  build: { chunkSizeWarningLimit: 800, assetsDir: "khoa-assets" },
});
