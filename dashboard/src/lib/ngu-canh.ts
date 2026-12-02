// Ngữ cảnh dùng chung của app sau khi đăng nhập: một dòng SSE (useKhoaCua), một vòng hỏi /api/he-thong,
// vai trò, thông báo. Các tab đọc qua useApp() thay vì truyền props qua nhiều tầng.
import { createContext, useCallback, useContext } from "react";
import type { KhoaCua, TinhTrangBroker } from "./dung-mqtt";
import { LoiPhien, goiApi } from "./dung-mqtt";
import type { HeThong } from "./he-thong";
import type { ThongBaoApp } from "./thong-bao";
import type { TenTab } from "./dinh-tuyen";

export type NguCanhApp = {
  nha: string;
  vaiTro: "quan_tri" | "xem";
  laQuanTri: boolean;
  hetPhien: () => void;
  kc: KhoaCua;
  ht: HeThong | null;
  /** Lúc nhận `ht` (ms). */
  htLuc: number;
  /** Server dashboard không trả lời (xem useHeThong): `ht`, `kc` trên màn là ảnh cũ. */
  matServer: boolean;
  /**
   * Trạng thái broker phía server để HIỂN THỊ: theo SSE khi dòng sự kiện mở, không thì theo /api/he-thong;
   * "khong_ro" khi mất server.
   */
  broker: { tinhTrang: TinhTrangBroker | "khong_ro"; loi: string | null };
  /** null = gửi lệnh được (về phía server); khác null = câu giải thích vì sao chưa (chung cho mọi cửa). */
  lyDoKhongGui: string | null;
  /** Trạng thái cửa trên màn có thể đã cũ: mất server, hoặc dòng sự kiện của tab này đã đóng. */
  anhCu: boolean;
  lamMoiHeThong: () => Promise<void>;
  thongBao: ThongBaoApp;
  /** Tên hiển thị của cửa (theo du-lieu/cau-hinh.json), không có thì trả id. */
  tenCua: (id: string) => string;
  /** Danh sách cửa cần hiện: cửa trong cấu hình trước, rồi cửa lạ đã gửi tin. */
  dsCua: string[];
  di: (tab: TenTab, phu?: string) => void;
};

export const NguCanh = createContext<NguCanhApp | null>(null);

export function useApp(): NguCanhApp {
  const n = useContext(NguCanh);
  if (!n) throw new Error("useApp() ngoài <NguCanh.Provider>");
  return n;
}

/** goiApi + tự về màn đăng nhập khi phiên hết (401). */
export function useGoiApi() {
  const { hetPhien } = useApp();
  return useCallback(
    async <T = unknown>(
      duong: string,
      phuongThuc: "GET" | "POST" | "DELETE" = "GET",
      than?: unknown,
    ): Promise<T> => {
      try {
        return await goiApi<T>(duong, phuongThuc, than);
      } catch (e) {
        if (e instanceof LoiPhien) hetPhien();
        throw e;
      }
    },
    [hetPhien],
  );
}
