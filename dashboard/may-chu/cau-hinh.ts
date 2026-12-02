// Một nguồn cấu hình duy nhất phía server.
//
// - Phần KHÔNG bí mật: du-lieu/cau-hinh.json (chế độ broker, mã nhà, danh sách cửa, địa chỉ broker).
//   Chưa có file thì tạo bằng giá trị mặc định. Trình duyệt chỉ thấy phần này (GET /api/cau-hinh).
// - Phần bí mật: khoa-cua/bi-mat/ (gitignore, do broker/tao-chung-chi.sh + tao-tai-khoan.sh sinh):
//   ca.crt (CA của broker riêng), tai-khoan.json (mật khẩu MQTT từng tài khoản), khoa-hmac.txt (K_goc,
//   đọc bằng docKGoc). Chỉ đọc khi cần, không bao giờ trả ra HTTP hay in ra log.
//
// Chế độ "rieng" (broker Mosquitto của nhóm, TLS 127.0.0.1:8883 + tài khoản) là MẶC ĐỊNH. Chế độ
// "cong_cong" (broker.hivemq.com, không mật khẩu, không TLS) chỉ là dự phòng khi broker riêng hỏng —
// lệnh VẪN ký HMAC v2, nhưng ai cũng đọc được tin (mất lớp A, xem mqtt/README.md "Mô hình kẻ tấn công").
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { MAU_TEN_TOPIC } from "../src/lib/hop-dong.ts";
import { chuanOriginTuXa } from "./gac-api.ts";
import { docKGoc, khoaCua } from "./ky-lenh.ts";

/** Thư mục dashboard/ (cha của may-chu/). */
export const THU_MUC_DASHBOARD = fileURLToPath(new URL("../", import.meta.url));
/** khoa-cua/bi-mat/ — bí mật của cả đồ án (gitignore). */
export const THU_MUC_BI_MAT_MAC_DINH = join(THU_MUC_DASHBOARD, "..", "bi-mat");
/** dashboard/du-lieu/ — SQLite, cấu hình, tài khoản web (gitignore). Đổi bằng KHOA_CUA_DU_LIEU (để thử). */
export const thuMucDuLieuMacDinh = () =>
  process.env.KHOA_CUA_DU_LIEU || join(THU_MUC_DASHBOARD, "du-lieu");

export const NHA_MAC_DINH = "nhom3-a7f2";
export const BROKER_CONG_CONG_MAC_DINH = "mqtt://broker.hivemq.com:1883";

const tenTopic = z
  .string()
  .regex(MAU_TEN_TOPIC, "chỉ chữ, số, gạch ngang (1–40 ký tự)");

export const CauHinhTepSchema = z
  .object({
    /** "rieng" = broker riêng TLS (mặc định); "cong_cong" = broker công cộng, chỉ dự phòng. */
    che_do: z.enum(["rieng", "cong_cong"]).default("rieng"),
    nha: tenTopic.default(NHA_MAC_DINH),
    cua: z
      .array(
        z
          .object({ id: tenTopic, ten: z.string().trim().min(1).max(60) })
          .strict(),
      )
      .min(1)
      .max(20)
      .refine((ds) => new Set(ds.map((c) => c.id)).size === ds.length, {
        message: "id cửa bị trùng",
      })
      .default([
        { id: "cua-chinh", ten: "Cửa chính" },
        { id: "cua-gia", ten: "Cửa giả (thiết bị giả trong app)" },
      ]),
    broker_rieng: z
      .object({
        // Windows phải dùng 127.0.0.1, không "localhost" (WSL chỉ chuyển cổng IPv4 — broker/README.md)
        host: z.string().min(1).max(253).default("127.0.0.1"),
        cong: z.number().int().min(1).max(65535).default(8883),
      })
      .strict()
      .default({}),
    broker_cong_cong: z
      .object({
        url: z
          .string()
          .regex(/^mqtts?:\/\/[^\s/]+(:\d+)?\/?$/, "dạng mqtt://host:cổng")
          .default(BROKER_CONG_CONG_MAC_DINH),
      })
      .strict()
      .default({}),
    /**
     * Origin HTTPS khi chạy sau reverse proxy trên VPS (vd "https://khoa.thienphuc.tech").
     * Mặc định "" = khóa chặt loopback (bản demo 1 máy không cần Internet).
     */
    origin_tu_xa: z
      .string()
      .trim()
      .refine(
        (s) => {
          if (!s) return true;
          try {
            return chuanOriginTuXa(s) !== null;
          } catch {
            return false;
          }
        },
        "phải để trống hoặc dạng https://ten-mien (không đường dẫn)",
      )
      .default(""),
  })
  .strict();
export type CauHinhTep = z.infer<typeof CauHinhTepSchema>;

/** Tài khoản MQTT có trong bi-mat/tai-khoan.json mà server dùng. */
export type VaiTroMqtt = "may-chu" | "cua-gia" | "ke-tan-cong";

const TaiKhoanJsonSchema = z.object({
  nha: z.string().optional(),
  tai_khoan: z.record(z.object({ mat_khau: z.string().min(1) }).passthrough()),
});

/** Tham số mqtt.connect() — CÓ bí mật (mật khẩu, CA): chỉ dùng trong tiến trình server. */
export type KetNoiMqtt = {
  url: string;
  /** Để hiển thị: không kèm tài khoản / mật khẩu. */
  moTa: string;
  tuyChon: {
    username?: string;
    password?: string;
    ca?: Buffer;
    rejectUnauthorized?: boolean;
  };
};

export type CauHinh = ReturnType<typeof napCauHinh>;

/**
 * Đọc du-lieu/cau-hinh.json (tạo nếu chưa có) và chuẩn bị cách đọc bí mật. File hỏng → ném lỗi rõ ràng
 * (không âm thầm quay về mặc định: chạy nhầm broker công cộng là mất lớp bảo vệ A).
 */
export function napCauHinh({
  thuMucDuLieu = thuMucDuLieuMacDinh(),
  thuMucBiMat = THU_MUC_BI_MAT_MAC_DINH,
}: { thuMucDuLieu?: string; thuMucBiMat?: string } = {}) {
  const duongDanTep = join(thuMucDuLieu, "cau-hinh.json");
  let tep: CauHinhTep;
  if (existsSync(duongDanTep)) {
    let tho: unknown;
    try {
      tho = JSON.parse(readFileSync(duongDanTep, "utf8").replace(/^﻿/, ""));
    } catch (e) {
      throw new Error(
        `${duongDanTep} không phải JSON hợp lệ: ${(e as Error).message}`,
      );
    }
    const kq = CauHinhTepSchema.safeParse(tho);
    if (!kq.success)
      throw new Error(
        `${duongDanTep} sai: ${kq.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
      );
    tep = kq.data;
  } else {
    tep = CauHinhTepSchema.parse({ nha: nhaTrongTaiKhoan(thuMucBiMat) });
    ghiTep(duongDanTep, tep);
  }
  let tepTrenDia: CauHinhTep = tep;

  const duongDan = {
    ca: join(thuMucBiMat, "ca.crt"),
    taiKhoan: join(thuMucBiMat, "tai-khoan.json"),
    kGoc: join(thuMucBiMat, "khoa-hmac.txt"),
    khoaKy: join(thuMucBiMat, "may-ky.lock"),
  };

  function matKhau(ten: VaiTroMqtt): string {
    let tho: unknown;
    try {
      tho = JSON.parse(readFileSync(duongDan.taiKhoan, "utf8"));
    } catch {
      throw new Error(
        `Không đọc được ${duongDan.taiKhoan} — chạy broker/tao-tai-khoan.sh (trong WSL)`,
      );
    }
    const kq = TaiKhoanJsonSchema.safeParse(tho);
    const tk = kq.success ? kq.data.tai_khoan[ten] : undefined;
    if (!tk)
      throw new Error(
        `${duongDan.taiKhoan} không có tài khoản "${ten}" — chạy lại broker/tao-tai-khoan.sh`,
      );
    return tk.mat_khau;
  }

  /** Tham số nối broker theo chế độ hiện tại, bằng tài khoản `vaiTro` (chế độ riêng). */
  function ketNoiMqtt(vaiTro: VaiTroMqtt): KetNoiMqtt {
    if (tep.che_do === "cong_cong")
      return {
        url: tep.broker_cong_cong.url,
        moTa: `${tep.broker_cong_cong.url} (công cộng, không mật khẩu)`,
        tuyChon: {},
      };
    const { host, cong } = tep.broker_rieng;
    const hostUrl = host.includes(":") ? `[${host}]` : host; // IPv6
    if (!existsSync(duongDan.ca))
      throw new Error(
        `Thiếu ${duongDan.ca} — chạy broker/tao-chung-chi.sh (trong WSL)`,
      );
    return {
      url: `mqtts://${hostUrl}:${cong}`,
      moTa: `mqtts://${hostUrl}:${cong} (TLS, tài khoản ${vaiTro})`,
      tuyChon: {
        username: vaiTro,
        password: matKhau(vaiTro),
        ca: readFileSync(duongDan.ca),
        rejectUnauthorized: true,
      },
    };
  }

  /** K_goc (64 hex) — chỉ server ký lệnh mới gọi. Lỗi không bao giờ kèm nội dung file. */
  const kGoc = () => docKGoc(duongDan.kGoc);

  return {
    duongDanTep,
    duongDanKhoaKy: duongDan.khoaKy,
    get tep(): CauHinhTep {
      return tep;
    },
    get tepTrenDia(): CauHinhTep {
      return tepTrenDia;
    },
    get canKhoiDongLai(): boolean {
      return (
        tepTrenDia.che_do !== tep.che_do ||
        tepTrenDia.nha !== tep.nha ||
        JSON.stringify(tepTrenDia.broker_rieng) !==
          JSON.stringify(tep.broker_rieng) ||
        tepTrenDia.broker_cong_cong.url !== tep.broker_cong_cong.url ||
        (tepTrenDia.origin_tu_xa ?? "") !== (tep.origin_tu_xa ?? "")
      );
    },
    get originTuXa(): string {
      const env = (process.env.KHOA_CUA_ORIGIN_TU_XA ?? "").trim();
      return env || tep.origin_tu_xa || "";
    },
    get nha() {
      return tep.nha;
    },
    coCua: (id: string) => tep.cua.some((c) => c.id === id),
    tenCua: (id: string) => tep.cua.find((c) => c.id === id)?.ten ?? id,
    ketNoiMqtt,
    kGoc,
    /** K_cua của một cửa (vd để nạp cho thiết bị giả — thiết bị chỉ giữ K_cua của chính nó). */
    kCua: (cua: string) => khoaCua(kGoc(), tep.nha, cua),
    /** Có đủ bí mật chưa — trả true/false, KHÔNG trả nội dung (cho /api/cau-hinh, /api/he-thong). */
    coBiMat: () => ({
      ca: existsSync(duongDan.ca),
      taiKhoan: existsSync(duongDan.taiKhoan),
      kGoc: existsSync(duongDan.kGoc),
    }),
    /**
     * Đổi phần không bí mật (Cài đặt). Kiểm bằng schema rồi mới ghi (ghi file tạm + rename, không để
     * file nửa vời). Đổi `che_do` / broker / `nha` cần khởi động lại server mới có hiệu lực.
     */
    luu(
      moi: unknown,
    ): { ok: true; canKhoiDongLai: boolean } | { ok: false; loi: string } {
      const kq = CauHinhTepSchema.safeParse(moi);
      if (!kq.success)
        return {
          ok: false,
          loi: kq.error.issues
            .map((i) => `${i.path.join(".") || "(gốc)"}: ${i.message}`)
            .join("; "),
        };
      const canKhoiDongLai =
        kq.data.che_do !== tep.che_do ||
        kq.data.nha !== tep.nha ||
        JSON.stringify(kq.data.broker_rieng) !==
          JSON.stringify(tep.broker_rieng) ||
        kq.data.broker_cong_cong.url !== tep.broker_cong_cong.url ||
        (kq.data.origin_tu_xa ?? "") !== (tep.origin_tu_xa ?? "");
      ghiTep(duongDanTep, kq.data);
      tepTrenDia = kq.data;
      // Danh sách / tên cửa có hiệu lực ngay; phần cần khởi động lại vẫn giữ giá trị đang chạy
      tep = canKhoiDongLai ? { ...tep, cua: kq.data.cua } : kq.data;
      return { ok: true, canKhoiDongLai };
    },
  };
}

function ghiTep(duongDan: string, tep: CauHinhTep) {
  mkdirSync(dirname(duongDan), { recursive: true });
  const tam = `${duongDan}.${process.pid}.tmp`;
  writeFileSync(tam, JSON.stringify(tep, null, 2) + "\n", "utf8");
  renameSync(tam, duongDan);
}

/** Mã nhà ghi trong bi-mat/tai-khoan.json (broker sinh ACL theo mã này) — để file cấu hình đầu tiên khớp broker. */
function nhaTrongTaiKhoan(thuMucBiMat: string): string {
  try {
    const j = JSON.parse(
      readFileSync(join(thuMucBiMat, "tai-khoan.json"), "utf8"),
    ) as { nha?: unknown };
    if (typeof j.nha === "string" && MAU_TEN_TOPIC.test(j.nha)) return j.nha;
  } catch {
    /* chưa có bí mật: dùng mặc định */
  }
  return NHA_MAC_DINH;
}
