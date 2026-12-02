// Hợp đồng MQTT viết bằng Zod — bản sao "chạy được" của khoa-cua/mqtt/README.md.
// Mọi tin nhận về đều qua đây: sai hợp đồng thì KHÔNG vào giao diện mà vào danh sách "tin sai",
// để thấy ngay khi firmware / thiết bị giả / dashboard lệch nhau. Sửa README thì sửa file này.
import { z } from "zod";

export const KENH_NGHE = [
  "ketnoi",
  "trangthai",
  "nhatky",
  "canhbao",
  "phanhoi",
] as const;
export type KenhNghe = (typeof KENH_NGHE)[number];

export const SU_KIEN = [
  "khoi_dong",
  "mo",
  "tu_choi",
  "khoa_tam",
  "het_khoa_tam",
  "quan_tri",
  "them_the",
  "xoa_the",
  "dk_van_tay",
  "xoa_van_tay",
] as const;
export const CACH = [
  "the",
  "van_tay",
  "nut",
  "tu_xa",
  "serial",
  "he_thong",
] as const;
/** Lệnh v1 (Bài 5, không ký). Dashboard trình duyệt hiện vẫn gửi kiểu này; bản ký ở `LENH_V2`. */
export const LENH = ["mo", "trang_thai", "huy_khoa_tam"] as const;

export type TenSuKien = (typeof SU_KIEN)[number];
export type TenCach = (typeof CACH)[number];
export type TenLenh = (typeof LENH)[number];

// Mẫu chuỗi của giao thức v2. Mọi giá trị ghép vào chuỗi chuẩn đều qua một mẫu không chứa "|",
// nên không ai chèn được thêm trường vào chuỗi đem ký.
export const MAU_ID = /^[a-z0-9]{1,23}$/;
export const MAU_NONCE = /^[0-9a-f]{16}$/; // 64 bit, hex chữ thường
export const MAU_KY = /^[0-9a-f]{64}$/; // HMAC-SHA256, hex chữ thường
export const MAU_UID = /^[0-9A-F]{2}(:[0-9A-F]{2}){3}$/; // UID 4 byte viết hoa, như firmware lưu
export const MAU_TEN_TOPIC = /^[A-Za-z0-9-]{1,40}$/; // <nha>, <cua>: khớp mã nhà của máy ghi
export const VT_NHO_NHAT = 1; // ID vân tay AS608 — firmware nhận 1..299
export const VT_LON_NHAT = 299;

const giayUnix = z.number().int().positive().nullable();
const nonce = z.string().regex(MAU_NONCE, "nonce phải là 16 hex chữ thường");
const chuKy = z.string().regex(MAU_KY, "ky phải là 64 hex chữ thường");
const soDem = z.number().int().min(0);

/** Tin `nhatky` / `canhbao` — `(boot, stt)` là khóa duy nhất trong một cửa. */
export const SuKienSchema = z.object({
  boot: z.number().int().positive(),
  stt: z.number().int().positive(),
  t: giayUnix,
  su_kien: z.enum(SU_KIEN),
  cach: z.enum(CACH).optional(),
  ma: z.string().max(23).optional(),
  lydo: z.string().optional(),
  sai: z.number().int().min(0),
  /**
   * true = BẢN GỬI LẠI: firmware (nop-2.3) gửi lại các tin vừa publish trong khoảng mù trước khi nó biết kết nối
   * đã chết (sửa HT18, mqtt/README.md "Gửi lại sau khi nối lại"). Có thể trùng một tin server đã nhận: server
   * bỏ bản trùng theo (cửa, kênh, boot, stt, nội dung trừ trường này) — `noiDungSoSanh`.
   */
  gui_lai: z.boolean().optional(),
  /** Chữ ký HMAC-SHA256 bằng K_cua (v2.4 — đóng rủi ro #1 / OWASP I4). Không bao gồm `gui_lai`. */
  ky: chuKy.optional(),
});
export type SuKien = z.infer<typeof SuKienSchema>;

/**
 * Nội dung dùng để nhận ra bản trùng của một sự kiện: mọi trường TRỪ `gui_lai`. Đọc qua Zod nên thứ tự khóa
 * cố định theo schema (không phụ thuộc thứ tự trong JSON thiết bị gửi).
 */
export const noiDungSoSanh = (s: SuKien): string =>
  JSON.stringify({ ...s, gui_lai: undefined });

/**
 * Tin `trangthai` (giữ lại trên broker). `ip`/`rssi` chỉ có khi ESP32 đã nối WiFi.
 * Các trường từ `nonce` trở xuống là của giao thức v2 — để optional cho dashboard vẫn đọc được thiết
 * bị v1 (Bài 5, thiet-bi-gia.py). Muốn bắt buộc đủ v2 thì dùng `TrangThaiV2Schema`.
 */
export const TrangThaiSchema = z.object({
  t: giayUnix,
  boot: z.number().int().positive(),
  cua: z.enum(["mo", "khoa"]),
  che_do: z.enum(["thuong", "quan_tri", "khoa_tam"]),
  sai: soDem,
  so_the: soDem,
  van_tay: z.boolean(),
  so_van_tay: soDem,
  ip: z.string().optional(),
  rssi: z.number().int().optional(),
  fw: z.string(),
  // ---- v2
  nonce: nonce.optional(), // lệnh kế tiếp phải mang đúng nonce này
  uptime: soDem.optional(), // giây từ lúc khởi động
  heap: soDem.optional(), // byte RAM còn trống
  con_lai: soDem.optional(), // giây khóa tạm còn lại (0 = không khóa)
  muc_khoa: soDem.optional(), // bậc khóa tạm tăng dần: 0 = chưa bị khóa lần nào
  hai_lop: z.boolean().optional(), // chế độ 2 lớp (thẻ rồi vân tay) đang bật
  ky: chuKy.optional(), // chữ ký HMAC-SHA256 bằng K_cua (v2.4 — đóng rủi ro #1 / OWASP I4)
});
export type TrangThai = z.infer<typeof TrangThaiSchema>;

/**
 * Tin `phanhoi`. v1: `{id, ok, lydo, t}` với `lydo` là câu cho người đọc. v2 thêm `nonce_moi` + `ky`
 * và `lydo` là mã trong `MA_LYDO` — để optional ở đây; kiểm chặt v2 bằng `PhanHoiV2Schema`.
 */
export const PhanHoiSchema = z.object({
  id: z.string(),
  ok: z.boolean(),
  lydo: z.string(),
  t: giayUnix,
  nonce_moi: nonce.optional(),
  ky: chuKy.optional(),
});
export type PhanHoi = z.infer<typeof PhanHoiSchema>;

export const KetNoiSchema = z.enum(["online", "offline"]);

/** Tách topic `khoacua/<nha>/<cua>/<kenh>`. Không đúng dạng → null. */
export function tachTopic(
  topic: string,
): { nha: string; cua: string; kenh: KenhNghe } | null {
  const phan = topic.split("/");
  if (phan.length !== 4 || phan[0] !== "khoacua") return null;
  const kenh = phan[3] as KenhNghe;
  if (!KENH_NGHE.includes(kenh)) return null;
  return { nha: phan[1], cua: phan[2], kenh };
}

export const topicLenh = (nha: string, cua: string) =>
  `khoacua/${nha}/${cua}/lenh`;

// Hằng số luật cửa — khớp sketch.ino Bài 5 (dùng để đếm ngược khóa tạm)
export const THOI_GIAN_KHOA_TAM_GIAY = 30;
export const SAI_TOI_DA = 5;
export const CHO_PHAN_HOI_MS = 10_000; // Velxio chậm: đo được 1–9 s

// ---------------------------------------------------------------- nhãn tiếng Việt
export const NHAN_SU_KIEN: Record<TenSuKien, string> = {
  khoi_dong: "Khởi động",
  mo: "Mở cửa",
  tu_choi: "Từ chối",
  khoa_tam: "Khóa tạm",
  het_khoa_tam: "Hết khóa tạm",
  quan_tri: "Thẻ master",
  them_the: "Thêm thẻ",
  xoa_the: "Xóa thẻ",
  dk_van_tay: "Đăng ký vân tay",
  xoa_van_tay: "Xóa vân tay",
};

export const NHAN_CACH: Record<TenCach, string> = {
  the: "Thẻ",
  van_tay: "Vân tay",
  nut: "Nút Exit",
  tu_xa: "Từ xa",
  serial: "Serial",
  he_thong: "Hệ thống",
};

export const NHAN_CHE_DO: Record<TrangThai["che_do"], string> = {
  thuong: "Bình thường",
  quan_tri: "Quản trị",
  khoa_tam: "Khóa tạm",
};

// ================================================================ giao thức v2 (có bảo mật)
// Chi tiết + lý do: khoa-cua/mqtt/README.md, mục "Giao thức v2". Phần tính HMAC nằm ở
// may-chu/ky-lenh.ts (chỉ chạy phía server — trình duyệt không bao giờ giữ khóa).

/** Mọi lệnh v2. Tên người / tên thẻ lưu ở server, không phải lệnh gửi xuống thiết bị. */
export const LENH_V2 = [
  "mo",
  "trang_thai",
  "huy_khoa_tam",
  "them_the",
  "xoa_the",
  "dk_van_tay",
  "xoa_van_tay",
  "che_do_2_lop",
] as const;
export type TenLenhV2 = (typeof LENH_V2)[number];

export type TenThamSo = "uid" | "vt" | "bat";
/** Tham số của từng lệnh, đúng thứ tự ghép vào chuỗi chuẩn. Nguồn duy nhất cho schema và bộ ký. */
export const THAM_SO_LENH = {
  mo: [],
  trang_thai: [],
  huy_khoa_tam: [],
  them_the: ["uid"],
  xoa_the: ["uid"],
  dk_van_tay: ["vt"],
  xoa_van_tay: ["vt"],
  che_do_2_lop: ["bat"],
} as const satisfies Record<TenLenhV2, readonly TenThamSo[]>;

/** Tiền tố chuỗi đem ký = phiên bản ĐỊNH DẠNG CHỮ KÝ (khác số phiên bản giao thức). */
export const TIEN_TO_KY = "v1";
export const HAN_LENH_MS = 8000; // thiết bị bỏ lệnh tới quá 8 s mới tới lượt
/**
 * Nhịp đổi nonce + heartbeat: khi nonce hiện tại đủ 60 s tuổi thì ĐỔI NONCE rồi gửi trangthai. Thiết bị
 * còn đổi nonce mỗi lần nối MQTT và sau mỗi lệnh hợp lệ.
 *
 * Đồng hồ nhịp đếm từ LẦN ĐỔI NONCE CUỐI (`lucDoiNonce`, đặt lại ở cả 3 lúc đổi), KHÔNG đếm từ lần gửi
 * trangthai cuối. trangthai gửi vì đổi trạng thái (cửa mở rồi tự khóa, quẹt thẻ sai…) giữ nguyên nonce
 * và KHÔNG dời nhịp. Nếu đếm từ lần gửi, cửa dùng dưới 60 s một lần sẽ giữ một nonce mãi. Firmware:
 *   if (millis() - lucDoiNonce >= NHIP_TRANG_THAI_GIAY * 1000UL) { doiNonce(); guiTrangThai(); }
 * Bản TS: `toiNhipDoiNonce()` trong may-chu/ky-lenh.ts. Nhịp chạy trong loop(), nên tuổi thật của nonce
 * xem `TUOI_NONCE_TOI_DA_GIAY`.
 */
export const NHIP_TRANG_THAI_GIAY = 60;
/**
 * loop() của firmware bị chặn lâu nhất bao lâu: đăng ký vân tay (đặt ngón 2 lần trong 30 s). Firmware
 * bản nộp KHÔNG được chặn loop() lâu hơn — số này nằm trong phép tính tuổi nonce bên dưới.
 */
export const CHAN_LOOP_TOI_DA_GIAY = 30;
/**
 * Một nonce (cùng mọi lệnh đã ký với nó) sống tối đa một nhịp + lúc loop() bị chặn: nhịp tới hạn đúng lúc
 * đang đăng ký vân tay thì chỉ chạy được khi loop() rảnh lại.
 */
export const TUOI_NONCE_TOI_DA_GIAY =
  NHIP_TRANG_THAI_GIAY + CHAN_LOOP_TOI_DA_GIAY; // 90
/** Trễ mạng tối đa server chấp nhận cho một trangthai (thiết bị gửi → server nhận). */
export const DU_TRE_MANG_GIAY = 10;
/**
 * Phía server: tuổi nonce tính từ lúc SERVER thấy nó lần đầu (trangthai / nonce_moi). Tuổi này không bao
 * giờ lớn hơn tuổi thật ở thiết bị, trừ phần trễ mạng. Quá tuổi này thì server không ký lệnh với nonce đó,
 * và báo động nếu thiết bị vẫn đưa nonce đó ra (firmware không đổi nonce theo nhịp). Đây cũng là thời gian
 * server chờ sau khi khởi động rồi mới ký (luật 8): sau chừng ấy, mọi nonce mà tiến trình cũ có thể đã ký
 * đều đã chết ở thiết bị.
 */
export const TUOI_NONCE_SERVER_GIAY = TUOI_NONCE_TOI_DA_GIAY + DU_TRE_MANG_GIAY; // 100
/**
 * Mỗi cửa, server nhớ chừng này nonce đã ký gần nhất (luật 2). Nhớ theo SỐ LƯỢNG, không quên theo thời
 * gian, để luật 2 không phụ thuộc việc firmware đổi nonce đúng nhịp. Mỗi nonce đã ký cần một lần người
 * dùng bấm, nên kẻ tấn công không đẩy được nonce ra khỏi tập.
 */
export const NHO_NONCE_TOI_DA = 256;
/** Luật 5: server nhớ id các lệnh đã hết giờ chờ trong khoảng này (> TUOI_NONCE_SERVER_GIAY) để bắt phanhoi tới muộn. */
export const NHO_LENH_HET_GIO_MS = 120_000;

const truongLenh = {
  id: z.string().regex(MAU_ID, "id phải là 1–23 ký tự a-z0-9"),
  nonce,
  ky: chuKy,
};
const uid = z.string().regex(MAU_UID, "uid phải dạng AA:BB:CC:DD viết hoa");
const vt = z.number().int().min(VT_NHO_NHAT).max(VT_LON_NHAT);

/**
 * Tin `lenh` v2 — schema GỬI, chặt: thừa trường cũng sai (mọi thứ trong tin đều nằm trong chữ ký).
 * Tạo / kiểm chữ ký: may-chu/ky-lenh.ts (`taoLenh`, `kiemLenh`).
 */
export const LenhV2Schema = z.discriminatedUnion("lenh", [
  z.object({ ...truongLenh, lenh: z.literal("mo") }).strict(),
  z.object({ ...truongLenh, lenh: z.literal("trang_thai") }).strict(),
  z.object({ ...truongLenh, lenh: z.literal("huy_khoa_tam") }).strict(),
  z.object({ ...truongLenh, lenh: z.literal("them_the"), uid }).strict(),
  z.object({ ...truongLenh, lenh: z.literal("xoa_the"), uid }).strict(),
  z.object({ ...truongLenh, lenh: z.literal("dk_van_tay"), vt }).strict(),
  z.object({ ...truongLenh, lenh: z.literal("xoa_van_tay"), vt }).strict(),
  z
    .object({
      ...truongLenh,
      lenh: z.literal("che_do_2_lop"),
      bat: z.boolean(),
    })
    .strict(),
]);
export type LenhV2 = z.infer<typeof LenhV2Schema>;

/** Bị chặn TRƯỚC khi đụng tới nonce: không làm gì, nonce giữ nguyên. */
export const LYDO_TU_CHOI = [
  "sai_dinh_dang",
  "khong_ho_tro",
  "sai_tham_so",
  "ky_sai",
  "nonce_cu",
] as const;
/** Chữ ký + nonce đúng (nonce ĐÃ bị tiêu) nhưng không làm được. */
export const LYDO_KHONG_LAM = [
  "qua_han",
  "khong_khoa_tam",
  "the_master",
  "the_da_co",
  "the_khong_co",
  "the_day",
  "vt_khong_co",
  "khong_co_cam_bien",
  "loi_cam_bien",
  "dang_ban",
] as const;
/** Làm xong — chỉ những mã này đi với `ok: true`. */
export const LYDO_XONG = [
  "da_mo",
  "da_gui_trang_thai",
  "da_huy_khoa_tam",
  "da_them_the",
  "da_xoa_the",
  "cho_dat_ngon",
  "da_xoa_van_tay",
  "da_doi_che_do",
] as const;
export const MA_LYDO = [
  ...LYDO_TU_CHOI,
  ...LYDO_KHONG_LAM,
  ...LYDO_XONG,
] as const;
export type MaLyDo = (typeof MA_LYDO)[number];
export type MaLyDoTuChoi = (typeof LYDO_TU_CHOI)[number];

/** `phanhoi` v2 chặt — server dùng sau khi đã kiểm chữ ký (`kiemPhanHoi`). */
export const PhanHoiV2Schema = z
  .object({
    id: z.union([z.literal(""), z.string().regex(MAU_ID)]), // "" = lệnh tới không có id dùng được
    ok: z.boolean(),
    lydo: z.enum(MA_LYDO),
    t: giayUnix,
    nonce_moi: nonce,
    ky: chuKy,
  })
  .refine((p) => p.ok === (LYDO_XONG as readonly string[]).includes(p.lydo), {
    message: "ok = true đúng khi và chỉ khi lydo là mã làm xong",
    path: ["ok"],
  })
  .refine((p) => p.id !== "" || p.lydo === "sai_dinh_dang", {
    message: 'id rỗng chỉ đi với lydo "sai_dinh_dang"',
    path: ["id"],
  });
export type PhanHoiV2 = z.infer<typeof PhanHoiV2Schema>;

/** `trangthai` đủ trường v2 (thiết bị giả TS / firmware bản nộp phải qua được schema này). */
export const TrangThaiV2Schema = TrangThaiSchema.extend({
  nonce,
  uptime: soDem,
  heap: soDem,
  con_lai: soDem,
  muc_khoa: soDem,
  hai_lop: z.boolean(),
});
export type TrangThaiV2 = z.infer<typeof TrangThaiV2Schema>;

/** Thiết bị nói giao thức v2 khi `trangthai` có nonce — không có thì là v1 (không nhận lệnh ký). */
export const laThietBiV2 = (tt: TrangThai): boolean => tt.nonce !== undefined;

export const NHAN_LENH: Record<TenLenhV2, string> = {
  mo: "Mở cửa",
  trang_thai: "Làm mới",
  huy_khoa_tam: "Hủy khóa tạm",
  them_the: "Thêm thẻ",
  xoa_the: "Xóa thẻ",
  dk_van_tay: "Đăng ký vân tay",
  xoa_van_tay: "Xóa vân tay",
  che_do_2_lop: "Chế độ 2 lớp",
};

export const NHAN_LYDO: Record<MaLyDo, string> = {
  sai_dinh_dang: "Tin lệnh sai định dạng",
  khong_ho_tro: "Thiết bị không hỗ trợ lệnh này",
  sai_tham_so: "Tham số lệnh không hợp lệ",
  ky_sai: "Chữ ký sai — lệnh giả hoặc sai khóa",
  nonce_cu:
    "Nonce đã đổi (nhịp 60 s / thiết bị nối lại) hoặc lệnh bị phát lại — chưa rõ cửa đã làm hay chưa",
  qua_han: "Lệnh quá hạn 8 giây, thiết bị không làm",
  khong_khoa_tam: "Cửa không đang khóa tạm",
  the_master: "Thẻ master không thêm / xóa từ xa được",
  the_da_co: "Thẻ đã có trong danh sách",
  the_khong_co: "Thẻ không có trong danh sách",
  the_day: "Danh sách thẻ đã đầy",
  vt_khong_co: "Không có vân tay với ID này",
  khong_co_cam_bien: "Thiết bị không có cảm biến vân tay",
  loi_cam_bien: "Cảm biến vân tay báo lỗi",
  dang_ban: "Thiết bị đang bận việc khác",
  da_mo: "Đã mở cửa",
  da_gui_trang_thai: "Đã gửi trạng thái",
  da_huy_khoa_tam: "Đã hủy khóa tạm",
  da_them_the: "Đã thêm thẻ",
  da_xoa_the: "Đã xóa thẻ",
  cho_dat_ngon: "Đang chờ đặt ngón 2 lần (kết quả hiện trong nhật ký)",
  da_xoa_van_tay: "Đã xóa vân tay",
  da_doi_che_do: "Đã đặt chế độ 2 lớp",
};

/** Câu hiển thị cho `lydo`: mã v2 → nhãn tiếng Việt; câu v1 / mã lạ → giữ nguyên. */
export const nhanLyDo = (lydo: string): string =>
  Object.hasOwn(NHAN_LYDO, lydo) ? NHAN_LYDO[lydo as MaLyDo] : lydo; // hasOwn: "constructor" không lọt
