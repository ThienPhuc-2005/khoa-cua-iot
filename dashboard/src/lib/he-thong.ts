// Trạng thái hệ thống phía server (GET /api/he-thong): broker, Velxio (+ có cho nhúng iframe không), thiết
// bị giả, quyền ký lệnh, ai ghi nhật ký. Hỏi lại mỗi 5 s — chip ở phần đầu app và các tab dùng chung.
// Kiểu ở đây chỉ mô tả những trường giao diện đọc; server trả thêm trường khác cũng không sao.
import { useCallback, useEffect, useRef, useState } from "react";
import type { TrangThaiV2 } from "./hop-dong";
import { LoiPhien, goiApi } from "./dung-mqtt";

export type TinhTrangTbg = "tat" | "dang_bat" | "dang_chay" | "loi";

/** Dạng của GET /api/thiet-bi-gia (may-chu/thiet-bi-gia/giam-sat.ts trangThai()). */
export type TrangThaiTbg = {
  cua: string;
  tinhTrang: TinhTrangTbg;
  loi: string | null;
  pid: number | null;
  batLuc: number | null;
  thietBi: {
    dangNoi: boolean;
    matMangConGiay: number | null;
    tuDong: boolean;
    ban: boolean;
    hangCho: number;
    boVi: number;
    may: TrangThaiV2 & {
      the: string[];
      vanTay: number[];
      dangKy: number | null;
      choVanTay: string | null;
    };
  } | null;
  nhatKy: { luc: number; dong: string }[];
};

export type TrangThaiBroker = {
  dangNoi: boolean;
  moTa: string;
  loi: string | null;
  noiLuc: number | null;
  matLuc: number | null;
};

export type HeThong = {
  broker: TrangThaiBroker;
  cheDo: "rieng" | "cong_cong";
  originTuXa?: string | null;
  velxioUrl?: string | null;
  coTotp?: boolean;
  velxio: { song: boolean; ms: number | null; loi: string | null; luc: number };
  velxioNhung?: {
    duoc: boolean | null;
    lyDo: string;
    xfo: string | null;
    frameAncestors: string | null;
    luc: number;
  };
  thietBiGia: TrangThaiTbg;
  lenh: {
    quyenKy: string; // "duoc" | "mat_quyen_ky" | "may_khac_dang_ky (pid N)"
    conLaiKhoiDongGiay: number;
    cua: Record<
      string,
      {
        laV2: boolean | null;
        ketNoi: "online" | "offline" | null;
        choKy: string;
      }
    >;
  };
  ghiNhatKy: { chiDoc: boolean; pidBenGhi: number | null; nhan: string | null };
  biMat: { ca: boolean; taiKhoan: boolean; kGoc: boolean };
  soTinBoQua: number;
  soKhachSse: number;
  node: string;
  pid: number;
  chayTu: number;
};

/** Địa chỉ mở Velxio mặc định khi chạy cục bộ (localhost). */
export const VELXIO_URL = "http://localhost:3080/editor/";

/** True khi web đang mở qua tên miền từ xa (VPS HTTPS), không phải localhost demo 1 máy. */
export function laChayTuXa(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h !== "localhost" && h !== "127.0.0.1" && h !== "[::1]";
}

/** URL iframe Velxio theo cấu hình từ /api/he-thong (trước khi có ht thì fallback theo origin). */
export function urlVelxioCua(ht: HeThong | null): string | null {
  if (ht && "velxioUrl" in ht) return ht.velxioUrl ?? null;
  return laChayTuXa() ? null : VELXIO_URL;
}

/** Câu dễ đọc cho `lenh.quyenKy` của server (giữ mã gốc ở title= để tra cứu). */
export function nhanQuyenKy(quyenKy: string): string {
  if (quyenKy === "duoc") return "được ký";
  if (quyenKy === "mat_quyen_ky") return "mất quyền ký";
  const m = /^may_khac_dang_ky \(pid (\d+)\)$/.exec(quyenKy);
  if (m) return `máy khác đang ký (pid ${m[1]})`;
  return quyenKy;
}

export function useHeThong(khiHetPhien: () => void, chuKyMs = 5000) {
  const [ht, datHt] = useState<HeThong | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  /** Lúc nhận ảnh `ht` (ms) — để đếm ngược các số "còn N giây" giữa hai lần hỏi. */
  const [hoiLuc, datHoiLuc] = useState(0);
  /**
   * Server dashboard không trả lời: lần hỏi gần nhất lỗi, hoặc một lần hỏi treo quá 2 chu kỳ (server treo,
   * fetch không về). Khi đó `ht` và mọi trạng thái trên màn là ẢNH CŨ. EventSource không báo được việc này:
   * server tắt thì nó lặng lẽ tự nối lại mãi.
   */
  const [matServer, datMatServer] = useState(false);
  const lucBatDauHoi = useRef(0);
  const hetPhien = useRef(khiHetPhien);
  hetPhien.current = khiHetPhien;
  const dangHoi = useRef(false);

  const lamMoi = useCallback(async () => {
    if (dangHoi.current) return;
    dangHoi.current = true;
    lucBatDauHoi.current = Date.now();
    try {
      datHt(await goiApi<HeThong>("/api/he-thong"));
      datHoiLuc(Date.now());
      datLoi(null);
      datMatServer(false);
    } catch (e) {
      if (e instanceof LoiPhien) hetPhien.current();
      else {
        // fetch ném TypeError khi không nối được (server tắt); LoiApi = server trả mã lỗi
        datLoi(
          e instanceof TypeError ? "không nối được" : (e as Error).message,
        );
        datMatServer(true);
      }
    } finally {
      dangHoi.current = false;
    }
  }, []);

  useEffect(() => {
    void lamMoi();
    const t = setInterval(() => {
      // Chỉ tính lần hỏi đang treo (không tính khoảng tab bị ẩn làm hẹn giờ chạy thưa)
      if (dangHoi.current && Date.now() - lucBatDauHoi.current > 2 * chuKyMs)
        datMatServer(true);
      void lamMoi();
    }, chuKyMs);
    return () => clearInterval(t);
  }, [lamMoi, chuKyMs]);

  return { ht, loi, lamMoi, hoiLuc, matServer };
}
