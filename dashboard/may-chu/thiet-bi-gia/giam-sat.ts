// Giám sát tiến trình thiết bị giả (chay.ts) từ server: bật / tắt / gửi thao tác, theo dõi chết bất ngờ.
//   GET  /api/thiet-bi-gia   trạng thái tiến trình + ảnh chụp thiết bị + nhật ký gần nhất
//   POST /api/thiet-bi-gia   {hanh_dong: "bat" | "tat" | "quet" {uid?} | "ngon" {vt?} | "exit"
//                              | "mat_mang" {giay} | "reset" | "tu_dong" {bat} | "ban" {giay}}
// - "tat" = KILL tiến trình (không gửi DISCONNECT) → broker phát di chúc `ketnoi: offline` THẬT.
// - "ban" chỉ đặt mốc thời gian trong tiến trình con — không chặn event loop của ai cả.
// - Tiến trình chết bất ngờ → trạng thái "loi" + sự kiện cho giao diện, server không sập.
// - Server đóng (httpServer close) → kill con. Cha chết đột ngột → con tự thoát (kênh IPC đóng).
// - Chỉ MỘT thiết bị giả cho mỗi danh tính: bên gọi truyền `kiemTruocKhiBat` (may-chu.ts từ chối khi server
//   này không giữ quyền ký, hoặc cửa đang online từ tiến trình khác). Hai thiết bị giả cùng tài khoản
//   cua-gia cùng nhận một lệnh: bản kia trả nonce_cu có chữ ký đúng, có thể tới trước da_mo → server kết
//   luận sai "chet" trong khi cửa đã mở.
import { fork, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import type { CauHinh } from "../cau-hinh.ts";
import type { CauHinhThietBi, TinCon, ViecCon } from "./chay.ts";

const NHAT_KY_TOI_DA = 100;

export const HanhDongSchema = z.discriminatedUnion("hanh_dong", [
  z
    .object({ hanh_dong: z.literal("bat"), tu_dong: z.boolean().optional() })
    .strict(),
  z.object({ hanh_dong: z.literal("tat") }).strict(),
  z
    .object({
      hanh_dong: z.literal("quet"),
      uid: z
        .union([
          z.literal("master"),
          z.literal("la"),
          z
            .string()
            .regex(
              /^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){3}$/,
              "uid dạng AA:BB:CC:DD",
            ),
        ])
        .optional(),
    })
    .strict(),
  z
    .object({
      hanh_dong: z.literal("ngon"),
      vt: z
        .union([z.literal("la"), z.number().int().min(1).max(299)])
        .optional(),
    })
    .strict(),
  z.object({ hanh_dong: z.literal("exit") }).strict(),
  z
    .object({
      hanh_dong: z.literal("mat_mang"),
      giay: z.number().int().min(1).max(600).default(20),
    })
    .strict(),
  z.object({ hanh_dong: z.literal("reset") }).strict(),
  z.object({ hanh_dong: z.literal("tu_dong"), bat: z.boolean() }).strict(),
  z
    .object({
      hanh_dong: z.literal("ban"),
      giay: z.number().int().min(1).max(30).default(12),
    })
    .strict(),
]);
export type HanhDong = z.infer<typeof HanhDongSchema>;

export type TinhTrang = "tat" | "dang_bat" | "dang_chay" | "loi";

export type GiamSat = ReturnType<typeof taoGiamSat>;

export function taoGiamSat({
  cauHinh,
  cua = "cua-gia",
  thuMucDuLieu,
  bao = (d) => console.log(`[thiet-bi-gia] ${d}`),
  khiDoi = () => {},
  duongDanChay = fileURLToPath(new URL("./chay.ts", import.meta.url)),
  kiemTruocKhiBat = () => null,
}: {
  cauHinh: CauHinh;
  cua?: string;
  thuMucDuLieu: string;
  bao?: (dong: string) => void;
  /** Gọi mỗi khi trạng thái đổi (server phát SSE "thiet_bi_gia"). */
  khiDoi?: (tt: ReturnType<GiamSat["trangThai"]>) => void;
  duongDanChay?: string;
  /** Gọi trước khi bật (chưa có tiến trình con của chính mình): trả câu lý do để TỪ CHỐI, hoặc null. */
  kiemTruocKhiBat?: (cua: string) => string | null;
}) {
  let con: ChildProcess | null = null;
  let tinhTrang: TinhTrang = "tat";
  let loi: string | null = null;
  let batLuc: number | null = null;
  let yeuCauTat = false;
  let anh: Extract<TinCon, { loai: "trang_thai" }> | null = null;
  const nhatKy: { luc: number; dong: string }[] = [];

  const ghiNhatKy = (dong: string) => {
    nhatKy.push({ luc: Date.now(), dong });
    if (nhatKy.length > NHAT_KY_TOI_DA) nhatKy.shift();
  };

  function trangThai() {
    return {
      cua,
      tinhTrang,
      loi,
      pid: con?.pid ?? null,
      batLuc,
      thietBi: anh
        ? {
            dangNoi: anh.dangNoi,
            matMangConGiay: anh.matMangDen,
            tuDong: anh.tuDong,
            ban: anh.ban,
            hangCho: anh.hangCho,
            boVi: anh.boVi,
            // nonce là thông tin công khai (nằm trong trangthai trên broker); không có khóa nào ở đây
            may: anh.may,
          }
        : null,
      nhatKy: nhatKy.slice(-50),
    };
  }
  const doi = () => {
    try {
      khiDoi(trangThai());
    } catch {
      /* bên nghe lỗi không làm hỏng giám sát */
    }
  };

  function bat(tuDong = false): { ok: true } | { ok: false; loi: string } {
    // Vừa bấm "tắt": đã gửi SIGKILL nhưng sự kiện exit chưa về (vài chục ms) — trả ok ở đây là nói dối
    // (exit về sau đó, tinhTrang thành "tat", không có gì được bật).
    if (con)
      return yeuCauTat
        ? {
            ok: false,
            loi: "thiết bị giả đang tắt — bấm lại sau 1 giây (vừa tắt thì có thể phải chờ broker phát offline)",
          }
        : { ok: true }; // đang chạy
    if (!cauHinh.coCua(cua))
      return {
        ok: false,
        loi: `cửa "${cua}" không có trong du-lieu/cau-hinh.json — server sẽ bỏ qua tin của nó`,
      };
    const tuChoi = kiemTruocKhiBat(cua);
    if (tuChoi) return { ok: false, loi: tuChoi };
    let khoiTao: CauHinhThietBi;
    try {
      const kn = cauHinh.ketNoiMqtt("cua-gia");
      khoiTao = {
        url: kn.url,
        tuyChon: {
          username: kn.tuyChon.username,
          password: kn.tuyChon.password,
          ca: kn.tuyChon.ca?.toString("utf8"),
          rejectUnauthorized: kn.tuyChon.rejectUnauthorized,
        },
        nha: cauHinh.nha,
        cua,
        // Thiết bị chỉ được nạp K_cua của chính nó, không bao giờ K_goc (README "Khóa")
        kCuaHex: cauHinh.kCua(cua).toString("hex"),
        duongDanLuu: join(thuMucDuLieu, `thiet-bi-gia.${cua}.json`),
        tuDong,
      };
    } catch (e) {
      return { ok: false, loi: (e as Error).message };
    }
    let tsx: string;
    try {
      tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
    } catch {
      return {
        ok: false,
        loi: "không tìm thấy tsx (npm install trong dashboard/)",
      };
    }
    yeuCauTat = false;
    loi = null;
    anh = null;
    tinhTrang = "dang_bat";
    batLuc = Date.now();
    const c = fork(duongDanChay, [], {
      execArgv: ["--import", tsx],
      stdio: ["ignore", "pipe", "pipe", "ipc"],
      serialization: "json",
    });
    con = c;
    const docDong = (chuoi: Buffer) => {
      for (const d of chuoi.toString("utf8").split(/\r?\n/))
        if (d.trim()) ghiNhatKy(d.trim().slice(0, 300));
    };
    c.stdout?.on("data", docDong);
    c.stderr?.on("data", docDong);
    c.on("message", (t: TinCon) => {
      if (t.loai === "nhat_ky") ghiNhatKy(t.dong);
      else if (t.loai === "loi") {
        loi = t.loi;
        ghiNhatKy(`LOI: ${t.loi}`);
      } else if (t.loai === "trang_thai") {
        const dau = tinhTrang !== "dang_chay";
        anh = t;
        tinhTrang = "dang_chay";
        if (dau) doi();
        return; // trạng thái định kỳ: không phát SSE mỗi giây
      }
      doi();
    });
    c.on("error", (e) => {
      loi = `Không chạy được thiết bị giả: ${e.message}`;
      bao(loi);
    });
    c.on("exit", (ma, tinHieu) => {
      if (con === c) con = null;
      batLuc = null;
      anh = null;
      if (yeuCauTat) {
        tinhTrang = "tat";
        ghiNhatKy("da tat (kill) — broker phat di chuc offline");
      } else {
        tinhTrang = "loi";
        loi = `${loi ? loi + " — " : ""}Thiết bị giả thoát bất ngờ (mã ${ma ?? "?"}${tinHieu ? `, tín hiệu ${tinHieu}` : ""})`;
        bao(loi);
      }
      doi();
    });
    c.send({ loai: "khoi_tao", cauHinh: khoiTao } satisfies ViecCon);
    bao(`da bat tien trinh pid ${c.pid}`);
    doi();
    return { ok: true };
  }

  function tat() {
    if (!con) return;
    yeuCauTat = true;
    con.kill("SIGKILL"); // không cho dọn dẹp: socket đóng không có DISCONNECT → di chúc thật
  }

  function hanhDong(hd: HanhDong): { ok: true } | { ok: false; loi: string } {
    if (hd.hanh_dong === "bat") return bat(hd.tu_dong ?? false);
    if (hd.hanh_dong === "tat") {
      tat();
      return { ok: true };
    }
    if (!con || !con.connected)
      return { ok: false, loi: "thiết bị giả chưa bật" };
    let v: ViecCon;
    switch (hd.hanh_dong) {
      case "quet":
        v = { loai: "quet", uid: hd.uid };
        break;
      case "ngon":
        v = { loai: "ngon", vt: hd.vt };
        break;
      case "exit":
        v = { loai: "exit" };
        break;
      case "mat_mang":
        v = { loai: "mat_mang", giay: hd.giay };
        break;
      case "reset":
        v = { loai: "reset" };
        break;
      case "tu_dong":
        v = { loai: "tu_dong", bat: hd.bat };
        break;
      case "ban":
        v = { loai: "ban", giay: hd.giay };
        break;
    }
    con.send(v);
    return { ok: true };
  }

  return {
    trangThai,
    hanhDong,
    dangChay: () => con !== null,
    dong() {
      tat();
    },
  };
}
