// Thông báo trình duyệt (Notification API) + khung nổi trong app cho tin đáng báo (dung-mqtt.ts ThongBao).
// - Xin quyền CHỈ khi người dùng bấm nút (trình duyệt chặn xin quyền tự động, và tự xin là phiền).
// - Bật / tắt nhớ trong localStorage của trình duyệt này (tiện ích riêng mỗi người xem; đọc / ghi đều bọc
//   try — chế độ ẩn danh / chặn lưu trữ vẫn chạy, chỉ không nhớ).
// - Khung nổi trong app luôn hiện (kể cả khi chưa cho phép thông báo), tự tắt sau 8 s.
// http://localhost và http://127.0.0.1 là "ngữ cảnh an toàn" nên Notification dùng được không cần HTTPS.
import { useCallback, useEffect, useRef, useState } from "react";
import type { ThongBao } from "./dung-mqtt";

const KHOA_BAT = "khoacua.thong-bao.bat";
const HIEN_MS = 8000;

export type QuyenThongBao = NotificationPermission | "khong_ho_tro";

const docQuyen = (): QuyenThongBao =>
  typeof Notification === "undefined"
    ? "khong_ho_tro"
    : Notification.permission;

function docBat(): boolean {
  try {
    return localStorage.getItem(KHOA_BAT) !== "0";
  } catch {
    return true;
  }
}

export type MucNoi = ThongBao & { khoa: number; luc: number };

export function useThongBao() {
  const [quyen, datQuyen] = useState<QuyenThongBao>(docQuyen);
  const [bat, datBatState] = useState<boolean>(docBat);
  const [dsNoi, datDsNoi] = useState<MucNoi[]>([]);
  const dem = useRef(0);
  const batRef = useRef(bat);
  batRef.current = bat;

  const xinQuyen = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    try {
      datQuyen(await Notification.requestPermission());
    } catch {
      datQuyen(docQuyen());
    }
  }, []);

  const datBat = useCallback((b: boolean) => {
    datBatState(b);
    try {
      localStorage.setItem(KHOA_BAT, b ? "1" : "0");
    } catch {
      /* không lưu được: chỉ có hiệu lực tới khi tải lại trang */
    }
  }, []);

  const boNoi = useCallback(
    (khoa: number) => datDsNoi((ds) => ds.filter((m) => m.khoa !== khoa)),
    [],
  );

  const gui = useCallback(
    (tb: ThongBao) => {
      const khoa = ++dem.current;
      // Tin y hệt đang hiện (vd lệnh lạ lặp lại dồn dập) thì thay chỗ, không chồng thêm khung
      datDsNoi((ds) =>
        [
          { ...tb, khoa, luc: Date.now() },
          ...ds.filter(
            (m) => m.tieuDe !== tb.tieuDe || m.noiDung !== tb.noiDung,
          ),
        ].slice(0, 4),
      );
      setTimeout(() => boNoi(khoa), HIEN_MS);
      if (
        batRef.current &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          // tag theo cửa + loại: tin dồn dập của cùng một cửa thay nhau, không chất đống
          new Notification(tb.tieuDe, {
            body: tb.noiDung,
            tag: `${tb.loai}:${tb.cua}`,
          });
        } catch {
          /* vài trình duyệt chỉ cho tạo qua service worker — vẫn còn khung nổi trong app */
        }
      }
    },
    [boNoi],
  );

  // Người dùng đổi quyền trong cài đặt trang của trình duyệt: cập nhật khi quay lại tab
  useEffect(() => {
    const kiem = () => datQuyen(docQuyen());
    document.addEventListener("visibilitychange", kiem);
    return () => document.removeEventListener("visibilitychange", kiem);
  }, []);

  return { quyen, bat, datBat, xinQuyen, gui, dsNoi, boNoi };
}

export type ThongBaoApp = ReturnType<typeof useThongBao>;
