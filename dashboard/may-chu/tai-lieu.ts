// Tài liệu của đồ án cho tab "Tài liệu" (GET /api/tai-lieu, GET /api/tai-lieu/<id>).
//
// Chỉ đọc đúng các file trong bảng TAI_LIEU: id → đường dẫn CỐ ĐỊNH (tương đối với khoa-cua/). Không bao giờ
// ghép chuỗi người dùng gửi vào đường dẫn — id lạ là 404, nên không có kiểu "../../bi-mat/khoa-hmac.txt".
// Đường này nằm sau lớp gác + đăng nhập như mọi đường /api khác (may-chu.ts). Nội dung trả về là markdown
// THÔ; trình duyệt hiển thị bằng react-markdown không bật HTML thô (src/trang/TaiLieu.tsx).
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { THU_MUC_DASHBOARD } from "./cau-hinh.ts";

/** khoa-cua/ (cha của dashboard/). */
export const THU_MUC_KHOA_CUA = join(THU_MUC_DASHBOARD, "..");
/** README lớn nhất hiện ~100 kB (bao-mat/README.md); quá ngưỡng này là có gì sai — không đọc. */
export const CO_TOI_DA_BYTE = 1024 * 1024;

export type MucTaiLieu = {
  id: string;
  nhom: string;
  ten: string;
  /** Tương đối với khoa-cua/, dấu "/" (để giao diện đổi link tương đối giữa các README thành link trong app). */
  duong: string;
};

export const TAI_LIEU: readonly MucTaiLieu[] = [
  {
    id: "lap-mach",
    nhom: "Phần cứng",
    ten: "Bài 0 — Lắp mạch thật",
    duong: "lap-mach/README.md",
  },
  {
    id: "wokwi",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Tổng quan các bài mô phỏng",
    duong: "wokwi/README.md",
  },
  {
    id: "bai-1",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Bài 1 — Nút nhấn + relay",
    duong: "wokwi/bai-1-nut-relay/README.md",
  },
  {
    id: "bai-2",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Bài 2 — Quẹt thẻ RFID",
    duong: "wokwi/bai-2-rfid/README.md",
  },
  {
    id: "bai-3",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Bài 3 — Vân tay",
    duong: "wokwi/bai-3-van-tay/README.md",
  },
  {
    id: "bai-4",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Bài 4 — Tổng hợp thẻ + vân tay",
    duong: "wokwi/bai-4-tong-hop/README.md",
  },
  {
    id: "bai-5",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Bài 5 — MQTT",
    duong: "wokwi/bai-5-mqtt/README.md",
  },
  {
    id: "bai-6",
    nhom: "Mô phỏng (Wokwi / Velxio)",
    ten: "Bài 6 — Màn TFT",
    duong: "wokwi/bai-6-tft/README.md",
  },
  {
    id: "firmware",
    nhom: "Bản nộp",
    ten: "Firmware bản nộp (v2 có bảo mật)",
    duong: "firmware-ban-nop/README.md",
  },
  {
    id: "mqtt",
    nhom: "Giao thức & bảo mật",
    ten: "Giao thức MQTT (hợp đồng tin, v2)",
    duong: "mqtt/README.md",
  },
  {
    id: "broker",
    nhom: "Giao thức & bảo mật",
    ten: "Broker riêng (TLS + tài khoản + ACL)",
    duong: "broker/README.md",
  },
  {
    id: "bao-mat",
    nhom: "Giao thức & bảo mật",
    ten: "Phân tích bảo mật",
    duong: "bao-mat/README.md",
  },
];

/** Danh sách cho giao diện, kèm cờ file có tồn tại không. */
export function dsTaiLieu(goc = THU_MUC_KHOA_CUA) {
  return TAI_LIEU.map((m) => {
    let co = false;
    try {
      co = statSync(join(goc, m.duong)).isFile();
    } catch {
      /* chưa có file */
    }
    return { ...m, co };
  });
}

export type KetQuaTaiLieu =
  | { ok: true; muc: MucTaiLieu; noiDung: string; suaLuc: number }
  | { ok: false; ma: 404 | 413 | 500; loi: string };

/** Đọc một tài liệu theo id (chỉ id có trong bảng). Đọc mỗi lần gọi: sửa README là thấy ngay. */
export function docTaiLieu(id: string, goc = THU_MUC_KHOA_CUA): KetQuaTaiLieu {
  const muc = TAI_LIEU.find((m) => m.id === id);
  if (!muc) return { ok: false, ma: 404, loi: "không có tài liệu này" };
  const duong = join(goc, muc.duong);
  try {
    const st = statSync(duong);
    if (!st.isFile())
      return { ok: false, ma: 404, loi: `chưa có ${muc.duong}` };
    if (st.size > CO_TOI_DA_BYTE)
      return { ok: false, ma: 413, loi: `${muc.duong} quá lớn` };
    return {
      ok: true,
      muc,
      noiDung: readFileSync(duong, "utf8").replace(/^﻿/, ""),
      suaLuc: st.mtimeMs,
    };
  } catch (e) {
    const ma = (e as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 500;
    return {
      ok: false,
      ma,
      loi: ma === 404 ? `chưa có ${muc.duong}` : "không đọc được tài liệu",
    };
  }
}
