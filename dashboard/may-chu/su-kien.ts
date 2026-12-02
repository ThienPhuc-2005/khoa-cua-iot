// Dòng sự kiện cho trình duyệt: Server-Sent Events ở GET /api/su-kien.
// Trình duyệt KHÔNG nối broker và không giữ bí mật nào: mọi tin MQTT đi qua server (cong-mqtt.ts), server
// đẩy xuống bằng SSE. SSE là HTTP thường nên đi qua đúng lớp gác + phiên như mọi đường /api khác.
//
// - text/event-stream, không nén (middleware của ta chạy trước compression của Vite và không gọi next),
//   không đệm (flushHeaders, X-Accel-Buffering: no, setNoDelay).
// - Mỗi 15 s gửi một dòng chú thích ": ping" để proxy / trình duyệt không cắt kết nối im lặng, và nhân
//   dịp đó hỏi phiên còn sống không — đăng xuất / hết hạn thì đóng luôn dòng sự kiện.
// - Client đọc chậm (đệm > 1 MB) thì bị cắt, không để RAM server phình.
// - Giới hạn chỗ: tối đa `toiDa` dòng cho cả server, `toiDaMoiPhien` dòng cho MỘT phiên (mở thêm thì dòng CŨ
//   NHẤT của chính phiên đó nhận "thay_the" rồi bị đóng — tab mới / tab vừa tải lại vẫn chạy), và
//   `danhChoQuanTri` chỗ cuối chỉ dành cho vai quan_tri. Nhờ vậy một tài khoản "xem" (chỉ đọc) đăng nhập bao
//   nhiêu lần cũng không chiếm hết chỗ làm quản trị mất bảng điều khiển trực tiếp (503).
import type { IncomingMessage, ServerResponse } from "node:http";

export const NHIP_GIU_KET_NOI_MS = 15_000;
const DEM_TOI_DA = 1024 * 1024;

export type VaiTroSuKien = "quan_tri" | "xem";

type Khach = { res: ServerResponse; khoa: string; vaiTro: VaiTroSuKien };

export type SuKien = { ten: string; du: unknown };

export type HubSuKien = ReturnType<typeof taoHubSuKien>;

export function taoHubSuKien({
  conSong = () => true,
  nhipMs = NHIP_GIU_KET_NOI_MS,
  toiDa = 20,
  toiDaMoiPhien = 3,
  danhChoQuanTri = 4,
}: {
  /** Phiên (theo khóa) còn hợp lệ không. */
  conSong?: (khoa: string) => boolean;
  nhipMs?: number;
  /** Số dòng tối đa cho cả server. */
  toiDa?: number;
  /** Số dòng tối đa của một phiên; vượt thì đóng dòng cũ nhất của phiên đó. */
  toiDaMoiPhien?: number;
  /** Số chỗ cuối chỉ vai quan_tri được dùng. */
  danhChoQuanTri?: number;
} = {}) {
  const khach = new Set<Khach>();

  const dongGoi = (ten: string, du: unknown) =>
    `event: ${ten}\ndata: ${JSON.stringify(du)}\n\n`;

  function ghi(k: Khach, chuoi: string) {
    if (k.res.writableEnded || k.res.destroyed) return void khach.delete(k);
    if (k.res.writableLength > DEM_TOI_DA) {
      khach.delete(k);
      k.res.destroy();
      return;
    }
    k.res.write(chuoi);
  }

  const hen = setInterval(() => {
    for (const k of [...khach]) {
      if (!conSong(k.khoa)) dongKhach(k, "het_phien");
      else ghi(k, ": ping\n\n");
    }
  }, nhipMs);
  hen.unref();

  /** Đóng một dòng: gửi sự kiện báo lý do rồi kết thúc. */
  function dongKhach(k: Khach, ten: string) {
    ghi(k, dongGoi(ten, {}));
    khach.delete(k);
    k.res.end();
  }

  return {
    /**
     * Mở một dòng sự kiện cho phiên `khoa` (vai `vaiTro`); `dau` = các sự kiện gửi ngay (ảnh chụp hiện tại).
     * Phiên đã có đủ `toiDaMoiPhien` dòng → dòng cũ nhất của nó nhận "thay_the" rồi bị đóng; trình duyệt
     * nhận "thay_the" thì KHÔNG tự nối lại dòng đó (dung-mqtt.ts), nên các tab không đá nhau vòng tròn.
     */
    mo(
      req: IncomingMessage,
      res: ServerResponse,
      khoa: string,
      dau: SuKien[] = [],
      vaiTro: VaiTroSuKien = "quan_tri",
    ) {
      const cuaPhien = [...khach].filter((k) => k.khoa === khoa); // Set giữ thứ tự thêm: đầu = cũ nhất
      const thua = cuaPhien.length - toiDaMoiPhien + 1;
      if (thua > 0)
        for (const k of cuaPhien.slice(0, thua)) dongKhach(k, "thay_the");
      const choPhep =
        vaiTro === "quan_tri" ? toiDa : Math.max(0, toiDa - danhChoQuanTri);
      if (khach.size >= choPhep) {
        res.writeHead(503, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            loi:
              vaiTro === "quan_tri"
                ? "quá nhiều dòng sự kiện đang mở"
                : "quá nhiều dòng sự kiện đang mở — các chỗ còn lại dành cho quản trị",
          }),
        );
        return;
      }
      req.socket.setNoDelay(true);
      req.socket.setKeepAlive(true);
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-store, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      const k: Khach = { res, khoa, vaiTro };
      khach.add(k);
      ghi(k, "retry: 3000\n\n");
      for (const s of dau) ghi(k, dongGoi(s.ten, s.du));
      const bo = () => khach.delete(k);
      req.on("close", bo);
      res.on("close", bo);
    },

    /** Gửi một sự kiện cho mọi trình duyệt đang mở. */
    phat(ten: string, du: unknown) {
      if (khach.size === 0) return;
      const chuoi = dongGoi(ten, du);
      for (const k of [...khach]) ghi(k, chuoi);
    },

    /** Đóng mọi dòng sự kiện của một phiên (đăng xuất / đổi mật khẩu). */
    dongPhien(khoa: string) {
      for (const k of [...khach])
        if (k.khoa === khoa) dongKhach(k, "het_phien");
    },

    soKhach: () => khach.size,

    dong() {
      clearInterval(hen);
      for (const k of khach) k.res.end();
      khach.clear();
    },
  };
}
