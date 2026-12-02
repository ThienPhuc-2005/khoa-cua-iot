// Ký / kiểm lệnh giao thức v2: HMAC-SHA256 + nonce do thiết bị phát.
// Chỉ chạy phía server (ký lệnh gửi đi, kiểm phanhoi) và trong thiết bị giả (kiểm lệnh tới) —
// trình duyệt không bao giờ giữ khóa. Định nghĩa đầy đủ: khoa-cua/mqtt/README.md, mục "Giao thức v2".
// Vector thử dùng chung với firmware: khoa-cua/mqtt/vector-thu.json (sinh bằng Python, kiểm ở
// tests/ky-lenh.test.ts) — sửa gì ở đây mà vector lệch là sai giao thức, không phải sai vector.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  closeSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import {
  LENH_V2,
  LYDO_KHONG_LAM,
  LYDO_XONG,
  LenhV2Schema,
  MA_LYDO,
  MAU_ID,
  MAU_KY,
  MAU_NONCE,
  MAU_TEN_TOPIC,
  MAU_UID,
  NHIP_TRANG_THAI_GIAY,
  NHO_NONCE_TOI_DA,
  PhanHoiV2Schema,
  THAM_SO_LENH,
  TIEN_TO_KY,
  TUOI_NONCE_SERVER_GIAY,
  VT_LON_NHAT,
  VT_NHO_NHAT,
  type LenhV2,
  type MaLyDo,
  type MaLyDoTuChoi,
  type PhanHoiV2,
  type SuKien,
  type TenLenhV2,
  type TrangThai,
} from "../src/lib/hop-dong.ts";

const DO_DAI_KHOA = 32; // byte — K_goc và K_cua đều 256 bit
const MAU_KHOA_HEX = /^[0-9a-fA-F]{64}$/;

type BoTruong<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;
/** Lệnh chưa có chữ ký — đầu vào của `chuoiLenh` / `kyLenh`. */
export type LenhChuaKy = BoTruong<LenhV2, "ky">;
/** Đầu vào của `taoLenh`: không cần `ky`, `id` để trống thì tự sinh, `uid` viết thường cũng được. */
export type LenhCanTao = BoTruong<LenhV2, "ky" | "id"> & { id?: string };

// ---------------------------------------------------------------- khóa

/** Đọc khóa 32 byte lưu dạng 64 ký tự hex (K_goc ở server, K_cua nạp vào thiết bị). Chặt: không tự trim. */
export function khoaTuHex(hex: string): Buffer {
  if (!MAU_KHOA_HEX.test(hex))
    throw new Error("Khóa phải là đúng 64 ký tự hex (32 byte)");
  return Buffer.from(hex, "hex");
}

/**
 * Đọc K_goc từ file (mặc định ở server: khoa-cua/bi-mat/khoa-hmac.txt, do broker/tao-tai-khoan.sh sinh):
 * 64 ký tự hex, cho phép xuống dòng / khoảng trắng / BOM ở hai đầu (file tạo bằng `echo` hay Notepad).
 * Trả chuỗi hex đã bỏ khoảng trắng, đưa thẳng vào `khoaCua`. Báo lỗi KHÔNG bao giờ kèm nội dung file.
 */
export function docKGoc(duongDan: string): string {
  const hex = readFileSync(duongDan, "utf8").trim(); // trim() bỏ cả \r\n và BOM U+FEFF
  if (!MAU_KHOA_HEX.test(hex))
    throw new Error(
      `File K_goc ${duongDan} phải chứa đúng 64 ký tự hex (32 byte); đọc được ${hex.length} ký tự sau khi bỏ khoảng trắng`,
    );
  return hex;
}

/**
 * K_cua = HMAC-SHA256(K_goc, "cua|" + nha + "|" + cua). Mỗi thiết bị chỉ được nạp K_cua của chính nó —
 * lấy được flash của một cửa cũng không ký được lệnh cho cửa khác, KỂ CẢ cửa cùng tên ở nhà khác dùng
 * chung K_goc (mọi nhà đều có "cua-chinh"), và không suy ngược ra K_goc. nha, cua đều qua MAU_TEN_TOPIC
 * nên không chứa "|": "cua|a|b-c" chỉ tách được một cách.
 */
export function khoaCua(kGocHex: string, nha: string, cua: string): Buffer {
  kiemTen("nha", nha);
  kiemTen("cua", cua);
  return createHmac("sha256", khoaTuHex(kGocHex))
    .update(`cua|${nha}|${cua}`, "utf8")
    .digest();
}

function kiemKhoa(k: Buffer) {
  if (!Buffer.isBuffer(k) || k.length !== DO_DAI_KHOA)
    throw new Error("K_cua phải là Buffer 32 byte");
}

function kiemTen(truong: "nha" | "cua", gt: string) {
  if (!MAU_TEN_TOPIC.test(gt))
    throw new Error(`${truong} "${gt}" không đúng mẫu [A-Za-z0-9-]{1,40}`);
}

const hmacHex = (k: Buffer, chuoi: string) =>
  createHmac("sha256", k).update(chuoi, "utf8").digest("hex");

/** So hai chữ ký hex đã đúng mẫu 64 ký tự — thời gian không phụ thuộc vị trí byte khác đầu tiên. */
function cungChuKy(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

// ---------------------------------------------------------------- chuỗi chuẩn của lệnh

/**
 * Tham số dạng chuẩn, nối bằng "|" theo thứ tự trong THAM_SO_LENH (hiện mỗi lệnh có tối đa 1):
 * uid giữ nguyên (đã phải viết hoa AA:BB:CC:DD), vt số nguyên thập phân, bat "1"/"0", không có → "".
 * Sai kiểu / sai dạng → null (thiết bị trả `sai_tham_so`).
 */
export function thamSoChuan(
  lenh: TenLenhV2,
  tin: Record<string, unknown>,
): string | null {
  const ra: string[] = [];
  for (const ten of THAM_SO_LENH[lenh]) {
    const gt = tin[ten];
    if (ten === "uid") {
      if (typeof gt !== "string" || !MAU_UID.test(gt)) return null;
      ra.push(gt);
    } else if (ten === "vt") {
      if (
        typeof gt !== "number" ||
        !Number.isInteger(gt) ||
        gt < VT_NHO_NHAT ||
        gt > VT_LON_NHAT
      )
        return null;
      ra.push(String(gt));
    } else {
      if (typeof gt !== "boolean") return null;
      ra.push(gt ? "1" : "0");
    }
  }
  return ra.join("|");
}

/** "v1|<nha>|<cua>|<id>|<lenh>|<nonce>|<thamso>" — chuỗi đem ký. Thành phần sai mẫu thì ném lỗi. */
export function chuoiLenh(nha: string, cua: string, lenh: LenhChuaKy): string {
  kiemTen("nha", nha);
  kiemTen("cua", cua);
  if (!MAU_ID.test(lenh.id))
    throw new Error(`id "${lenh.id}" không đúng mẫu [a-z0-9]{1,23}`);
  if (!(LENH_V2 as readonly string[]).includes(lenh.lenh))
    throw new Error(`lệnh "${lenh.lenh}" không có`);
  if (!MAU_NONCE.test(lenh.nonce))
    throw new Error("nonce phải là 16 hex chữ thường");
  const thamSo = thamSoChuan(lenh.lenh, lenh as Record<string, unknown>);
  if (thamSo === null)
    throw new Error(`tham số của lệnh "${lenh.lenh}" không hợp lệ`);
  return [TIEN_TO_KY, nha, cua, lenh.id, lenh.lenh, lenh.nonce, thamSo].join(
    "|",
  );
}

/** ky = hex(HMAC-SHA256(K_cua, chuỗi chuẩn)), chữ thường. */
export function kyLenh(
  kCua: Buffer,
  nha: string,
  cua: string,
  lenh: LenhChuaKy,
): string {
  kiemKhoa(kCua);
  return hmacHex(kCua, chuoiLenh(nha, cua, lenh));
}

/** id ngẫu nhiên 64 bit (16 hex) — server không bao giờ dùng lại id, phanhoi ghép theo id. */
export const idMoi = () => randomBytes(8).toString("hex");
/** Nonce mới cho thiết bị (giả): 64 bit ngẫu nhiên, 16 hex chữ thường. */
export const nonceMoi = () => randomBytes(8).toString("hex");

/**
 * Dựng tin `lenh` hoàn chỉnh (đã ký) để publish. `nonce` lấy từ `trangthai` (hoặc `nonce_moi` của
 * phanhoi đã kiểm chữ ký VÀ mang id lệnh đang chờ — luật 3) mới nhất của cửa, và server phải hỏi
 * `nhoNonceDaKy().choKy` trước (chỉ ký khi ra "duoc": chưa ký lệnh nào, chưa quá tuổi, không vừa khởi
 * động) cùng `giuQuyenKy().conGiu()` (luật 10), rồi `ghi` ngay sau khi ký (luật 2, 8).
 * uid được chuẩn hóa (bỏ khoảng trắng, viết hoa). Đầu vào sai → ném lỗi, không bao giờ ký một tin sai
 * hợp đồng.
 */
export function taoLenh(
  kCua: Buffer,
  nha: string,
  cua: string,
  vao: LenhCanTao,
): LenhV2 {
  const chuaKy = { ...vao, id: vao.id ?? idMoi() } as Record<string, unknown>;
  if (typeof chuaKy.uid === "string")
    chuaKy.uid = chuaKy.uid.trim().toUpperCase();
  const ky = kyLenh(kCua, nha, cua, chuaKy as LenhChuaKy);
  const kq = LenhV2Schema.safeParse({ ...chuaKy, ky });
  if (!kq.success)
    throw new Error(
      `Lệnh sai hợp đồng: ${kq.error.issues.map((i) => i.message).join("; ")}`,
    );
  return kq.data;
}

// ---------------------------------------------------------------- kiểm lệnh (phía thiết bị)

export type NguCanhKiem = {
  kCua: Buffer;
  nha: string;
  cua: string;
  /**
   * Nonce hiện tại của thiết bị (cái đang nằm trong trangthai). Bên gọi đổi nonce: mỗi lần nối MQTT
   * (phiên sạch; ngay khi có CONNACK, trước khi xét bất kỳ tin nào tới), khi nonce đủ 60 s tuổi
   * (`toiNhipDoiNonce`: đếm từ lần ĐỔI NONCE cuối, không từ lần gửi trangthai), và ngay sau mỗi lệnh
   * hợp lệ — nên một nonce sống tối đa
   * `TUOI_NONCE_TOI_DA_GIAY` (một nhịp + lúc loop() bị chặn) và lệnh bị giữ lại chết theo nó (README, "Nonce").
   */
  nonce: string;
  /** id của lệnh vừa xét trước đó — trùng thì là bản QoS 1 gửi lại, bỏ im lặng. */
  idCuoi?: string;
};

export type KetQuaKiem =
  | { loai: "hop_le"; id: string; lenh: LenhV2 } // gọi xong PHẢI đổi nonce ngay, rồi mới xét hạn 8 s / làm lệnh
  | { loai: "tu_choi"; id: string; lydo: MaLyDoTuChoi } // trả phanhoi ok:false, nonce giữ nguyên
  | { loai: "trung_id"; id: string }; // không trả lời gì

const laDoiTuong = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * Bước 1–7 của thiết bị khi nhận `lenh` (README, "Thứ tự kiểm ở thiết bị"): định dạng → trùng id →
 * lệnh có hỗ trợ → đủ trường → tham số → chữ ký (so thời gian hằng định) → nonce. Thuần: không đổi
 * trạng thái — bên gọi tự ghi `idCuoi = kq.id` (khi khác ""), và khi `hop_le` thì tự làm bước 8–10
 * (đổi nonce ngay, xét hạn 8 s, làm lệnh). `tin` là kết quả của `docTinLenh` (payload thô), KHÔNG phải
 * JSON.parse trần — nhận payload MQTT thì gọi thẳng `kiemLenhTho`.
 */
export function kiemLenh(tin: unknown, nc: NguCanhKiem): KetQuaKiem {
  kiemKhoa(nc.kCua);
  if (!MAU_NONCE.test(nc.nonce))
    throw new Error("Nonce hiện tại của thiết bị không đúng mẫu");
  const tuChoi = (id: string, lydo: MaLyDoTuChoi): KetQuaKiem => ({
    loai: "tu_choi",
    id,
    lydo,
  });

  // 1. phải là object JSON có id đúng mẫu — không thì không có id để trả lời (phanhoi id "")
  if (!laDoiTuong(tin)) return tuChoi("", "sai_dinh_dang");
  const id = tin.id;
  if (typeof id !== "string" || !MAU_ID.test(id))
    return tuChoi("", "sai_dinh_dang");
  // 2. trùng id lệnh trước = broker gửi lại (QoS 1): xét TRƯỚC nonce, vì nonce đã đổi sau lần đầu
  if (nc.idCuoi !== undefined && id === nc.idCuoi)
    return { loai: "trung_id", id };
  // 3. tên lệnh
  if (typeof tin.lenh !== "string") return tuChoi(id, "sai_dinh_dang");
  if (!(LENH_V2 as readonly string[]).includes(tin.lenh))
    return tuChoi(id, "khong_ho_tro");
  const lenh = tin.lenh as TenLenhV2;
  // 4. không có trường lạ (chỉ id, lenh, nonce, ky + tham số của lệnh; thừa = sai vì không nằm trong chữ
  //    ký), có nonce + ky đúng mẫu. Bước này KHÔNG đếm số trường: thiếu tham số (them_the không có uid) đi
  //    tiếp và ra sai_tham_so ở bước 5. Firmware đừng kiểm bằng doc.size() — thiếu uid thì size 4 ≠ 5 sẽ ra
  //    sai_dinh_dang, lệch TS / Python (vector có ca "THIEU uid", "THIEU vt").
  const duocCo = new Set<string>([
    "id",
    "lenh",
    "nonce",
    "ky",
    ...THAM_SO_LENH[lenh],
  ]);
  if (Object.keys(tin).some((k) => !duocCo.has(k)))
    return tuChoi(id, "sai_dinh_dang");
  if (typeof tin.nonce !== "string" || !MAU_NONCE.test(tin.nonce))
    return tuChoi(id, "sai_dinh_dang");
  if (typeof tin.ky !== "string" || !MAU_KY.test(tin.ky))
    return tuChoi(id, "sai_dinh_dang");
  // 5. tham số
  if (thamSoChuan(lenh, tin) === null) return tuChoi(id, "sai_tham_so");
  // 6. chữ ký
  const dung = kyLenh(nc.kCua, nc.nha, nc.cua, tin as unknown as LenhChuaKy);
  if (!cungChuKy(dung, tin.ky)) return tuChoi(id, "ky_sai");
  // 7. nonce: chữ ký đúng mà nonce cũ = tin thật bị phát lại (hoặc lệnh khác đã chen trước)
  if (tin.nonce !== nc.nonce) return tuChoi(id, "nonce_cu");
  // Hợp lệ. Kiểm lại bằng schema để chắc hai cách kiểm (tay ở trên, Zod) không lệch nhau.
  const kq = LenhV2Schema.safeParse(tin);
  return kq.success
    ? { loai: "hop_le", id, lenh: kq.data }
    : tuChoi(id, "sai_dinh_dang");
}

/**
 * Thiết bị (thiết bị giả TS, firmware làm y hệt): tới lúc đổi nonce theo nhịp chưa. Đồng hồ đếm từ LẦN ĐỔI
 * NONCE CUỐI (`lucDoiNonceMs`, đặt lại ở cả 3 lúc đổi: nối MQTT, nhịp, sau lệnh hợp lệ), KHÔNG đếm từ lần
 * gửi trangthai cuối: trangthai gửi vì cửa mở / tự khóa / quẹt sai giữ nguyên nonce và không dời nhịp.
 * Tới nhịp thì đổi nonce rồi gửi trangthai. Xét TRƯỚC khi lấy tin `lenh` kế tiếp ra khỏi hàng đợi.
 */
export const toiNhipDoiNonce = (bayGioMs: number, lucDoiNonceMs: number) =>
  bayGioMs - lucDoiNonceMs >= NHIP_TRANG_THAI_GIAY * 1000;

// ---------------------------------------------------------------- đọc tin thô (phía thiết bị)

/** Số JSON viết có phần thập phân / số mũ (`7.0`, `7e0`): là số thực, không phải số nguyên. */
export type SoKhongNguyen = { readonly so_khong_nguyen: string };
const SO_NGUYEN_JSON = /^-?(0|[1-9][0-9]*)$/;
type NguCanhDocJson = { source?: string };
/** JSON.parse có đưa chuỗi gốc của từng số cho reviver không (Node ≥ 21: `context.source`). */
const CO_SOURCE = (() => {
  let source: string | undefined;
  JSON.parse("7.0", (_k: string, v: unknown, nc?: NguCanhDocJson) => {
    source = nc?.source;
    return v;
  });
  return source === "7.0";
})();
const giaiMaUtf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * JSON đã đọc được (JSON.parse không ném lỗi) có khóa trùng ở bất kỳ tầng nào không. JSON.parse lấy khóa
 * sau, nên phải quét chuỗi gốc. Khóa so sau khi giải mã escape (`"\u0069d"` trùng `"id"`).
 */
function coKhoaTrung(chuoi: string): boolean {
  const tang: (Set<string> | null)[] = []; // Set = object (các khóa đã gặp), null = mảng
  let choKhoa = false;
  for (let i = 0; i < chuoi.length; i++) {
    const c = chuoi[i];
    if (c === '"') {
      let j = i + 1;
      while (chuoi[j] !== '"') j += chuoi[j] === "\\" ? 2 : 1;
      const top = tang[tang.length - 1];
      if (top && choKhoa) {
        const khoa = JSON.parse(chuoi.slice(i, j + 1)) as string;
        if (top.has(khoa)) return true;
        top.add(khoa);
        choKhoa = false;
      }
      i = j;
    } else if (c === "{") {
      tang.push(new Set());
      choKhoa = true;
    } else if (c === "[") tang.push(null);
    else if (c === "}" || c === "]") tang.pop();
    else if (c === ",") choKhoa = tang[tang.length - 1] instanceof Set;
  }
  return false;
}

/**
 * Đọc payload `lenh` thô (chuỗi hoặc byte MQTT) đúng như firmware / bộ kiểm Python phải đọc. Thiết bị giả
 * TS PHẢI đọc tin bằng hàm này (hoặc `kiemLenhTho`), không dùng thẳng JSON.parse, vì JSON.parse:
 * - coi `7.0`, `7e0`, `70e-1` là số nguyên 7, trong khi json.loads và ArduinoJson coi là số thực
 *   (`vt` phải ra `sai_tham_so`). Ở đây số như thế thành `SoKhongNguyen`, không lọt kiểm kiểu nào;
 * - lấy khóa sau khi có khóa trùng (`{"id":"a","id":"b"}`). Ở đây khóa trùng = không đọc được.
 * Không đọc được (UTF-8 hỏng, có BOM, JSON hỏng, NaN, khóa trùng) → `undefined`, và `kiemLenh(undefined)`
 * ra `sai_dinh_dang` với phanhoi id "" (bước 1). Vector: mục `tin_tho` của vector-thu.json.
 */
export function docTinLenh(tho: string | Uint8Array): unknown {
  if (!CO_SOURCE)
    throw new Error(
      "JSON.parse của Node này không có context.source (cần Node ≥ 21)",
    );
  let chuoi: string;
  try {
    chuoi = typeof tho === "string" ? tho : giaiMaUtf8.decode(tho);
  } catch {
    return undefined; // UTF-8 hỏng
  }
  let tin: unknown;
  try {
    tin = JSON.parse(
      chuoi,
      (_k: string, v: unknown, nc?: NguCanhDocJson): unknown =>
        typeof v === "number" &&
        nc?.source !== undefined &&
        !SO_NGUYEN_JSON.test(nc.source)
          ? ({ so_khong_nguyen: nc.source } satisfies SoKhongNguyen)
          : v,
    );
  } catch {
    return undefined; // JSON hỏng (kể cả BOM ở đầu, NaN, dấu phẩy cuối)
  }
  return coKhoaTrung(chuoi) ? undefined : tin;
}

/** `kiemLenh(docTinLenh(tho), nc)` — đường thiết bị giả TS nhận payload MQTT. */
export const kiemLenhTho = (tho: string | Uint8Array, nc: NguCanhKiem) =>
  kiemLenh(docTinLenh(tho), nc);

// ---------------------------------------------------------------- phanhoi

export type PhanHoiChuaKy = { id: string; lydo: MaLyDo; nonce_moi: string };

/** "v1|ph|<nha>|<cua>|<id>|<ok 1/0>|<lydo>|<nonce_moi>" — `ok` suy từ `lydo` (mã làm xong ⇔ 1). */
export function chuoiPhanHoi(
  nha: string,
  cua: string,
  ph: PhanHoiChuaKy,
): string {
  kiemTen("nha", nha);
  kiemTen("cua", cua);
  if (ph.id !== "" && !MAU_ID.test(ph.id))
    throw new Error(`id "${ph.id}" không đúng mẫu`);
  if (!(MA_LYDO as readonly string[]).includes(ph.lydo))
    throw new Error(`lydo "${ph.lydo}" không có trong bảng mã`);
  if (!MAU_NONCE.test(ph.nonce_moi))
    throw new Error("nonce_moi phải là 16 hex chữ thường");
  return [
    TIEN_TO_KY,
    "ph",
    nha,
    cua,
    ph.id,
    laXong(ph.lydo) ? "1" : "0",
    ph.lydo,
    ph.nonce_moi,
  ].join("|");
}

const laXong = (lydo: string) =>
  (LYDO_XONG as readonly string[]).includes(lydo);

export function kyPhanHoi(
  kCua: Buffer,
  nha: string,
  cua: string,
  ph: PhanHoiChuaKy,
): string {
  kiemKhoa(kCua);
  return hmacHex(kCua, chuoiPhanHoi(nha, cua, ph));
}

/** Dựng phanhoi đã ký (thiết bị giả dùng). `t` không nằm trong chữ ký — chỉ để hiển thị. */
export function taoPhanHoi(
  kCua: Buffer,
  nha: string,
  cua: string,
  ph: PhanHoiChuaKy & { t: number | null },
): PhanHoiV2 {
  return {
    id: ph.id,
    ok: laXong(ph.lydo),
    lydo: ph.lydo,
    t: ph.t,
    nonce_moi: ph.nonce_moi,
    ky: kyPhanHoi(kCua, nha, cua, ph),
  };
}

export type KetQuaPhanHoi =
  | { loai: "hop_le"; phanHoi: PhanHoiV2 }
  | { loai: "sai_dinh_dang"; loi: string }
  | { loai: "ky_sai" };

/**
 * Server kiểm phanhoi trước khi tin `ok` và `nonce_moi`. Sai dạng (gồm cả ok lệch với lydo) hay ký
 * sai đều KHÔNG được dùng — ghi vào nhật ký bảo mật. Hợp lệ thì quyết định đóng lệnh đang chờ hay chưa
 * bằng `ketLuanPhanHoi` (chữ ký đúng chỉ chứng minh thiết bị đã nói câu đó, chưa chứng minh câu đó nói
 * về đúng tin server đã gửi).
 */
export function kiemPhanHoi(
  kCua: Buffer,
  nha: string,
  cua: string,
  tin: unknown,
): KetQuaPhanHoi {
  const kq = PhanHoiV2Schema.safeParse(tin);
  if (!kq.success)
    return {
      loai: "sai_dinh_dang",
      loi: kq.error.issues.map((i) => i.message).join("; "),
    };
  const dung = kyPhanHoi(kCua, nha, cua, kq.data);
  return cungChuKy(dung, kq.data.ky)
    ? { loai: "hop_le", phanHoi: kq.data }
    : { loai: "ky_sai" };
}

// ---------------------------------------------------------------- dữ liệu đi lên có ký (v2.4 — đóng rủi ro #1, OWASP I4)

export type KetQuaKiemDiLen = "hop_le" | "thieu_ky" | "ky_sai";

/**
 * Chuỗi chuẩn của sự kiện `nhatky` / `canhbao` (không gồm `gui_lai` để bản gửi lại từ vòng đệm giữ
 * nguyên chữ ký gốc; `lydo` đặt cuối cùng vì 11 trường trước không chứa "|"):
 *   "v1|sk|<nha>|<cua>|<boot>|<stt>|<t>|<su_kien>|<cach>|<ma>|<sai>|<lydo>"
 */
export function chuoiSuKien(
  nha: string,
  cua: string,
  sk: Omit<SuKien, "ky" | "gui_lai">,
): string {
  kiemTen("nha", nha);
  kiemTen("cua", cua);
  return [
    TIEN_TO_KY,
    "sk",
    nha,
    cua,
    String(sk.boot),
    String(sk.stt),
    sk.t === null ? "" : String(sk.t),
    sk.su_kien,
    sk.cach ?? "",
    sk.ma ?? "",
    String(sk.sai),
    sk.lydo ?? "",
  ].join("|");
}

export function kySuKien(
  kCua: Buffer,
  nha: string,
  cua: string,
  sk: Omit<SuKien, "ky" | "gui_lai">,
): string {
  kiemKhoa(kCua);
  return hmacHex(kCua, chuoiSuKien(nha, cua, sk));
}

export function kiemSuKien(
  kCua: Buffer,
  nha: string,
  cua: string,
  sk: SuKien,
): KetQuaKiemDiLen {
  if (!sk.ky || !MAU_KY.test(sk.ky)) return "thieu_ky";
  const dung = kySuKien(kCua, nha, cua, sk);
  return cungChuKy(dung, sk.ky) ? "hop_le" : "ky_sai";
}

/**
 * Chuỗi chuẩn của `trangthai` (ràng cả nonce + trạng thái cửa + chế độ + khóa tạm + 2 lớp vào chữ ký,
 * chặn kẻ B giả trạng thái hoặc bơm nonce giả / cũ):
 *   "v1|tt|<nha>|<cua>|<boot>|<t>|<cua_tt>|<che_do>|<sai>|<so_the>|<van_tay 1/0>|<so_van_tay>|<nonce>|<muc_khoa>|<hai_lop 1/0>|<con_lai>"
 */
export function chuoiTrangThai(
  nha: string,
  cua: string,
  tt: Omit<TrangThai, "ky">,
): string {
  kiemTen("nha", nha);
  kiemTen("cua", cua);
  if (!tt.nonce || !MAU_NONCE.test(tt.nonce))
    throw new Error("trangthai v2 thiếu nonce hợp lệ để ký");
  return [
    TIEN_TO_KY,
    "tt",
    nha,
    cua,
    String(tt.boot),
    tt.t === null ? "" : String(tt.t),
    tt.cua,
    tt.che_do,
    String(tt.sai),
    String(tt.so_the),
    tt.van_tay ? "1" : "0",
    String(tt.so_van_tay),
    tt.nonce,
    String(tt.muc_khoa ?? 0),
    tt.hai_lop ? "1" : "0",
    String(tt.con_lai ?? 0),
  ].join("|");
}

export function kyTrangThai(
  kCua: Buffer,
  nha: string,
  cua: string,
  tt: Omit<TrangThai, "ky">,
): string {
  kiemKhoa(kCua);
  return hmacHex(kCua, chuoiTrangThai(nha, cua, tt));
}

export function kiemTrangThai(
  kCua: Buffer,
  nha: string,
  cua: string,
  tt: TrangThai,
): KetQuaKiemDiLen {
  if (!tt.ky || !MAU_KY.test(tt.ky)) return "thieu_ky";
  if (!tt.nonce || !MAU_NONCE.test(tt.nonce)) return "ky_sai";
  const dung = kyTrangThai(kCua, nha, cua, tt);
  return cungChuKy(dung, tt.ky) ? "hop_le" : "ky_sai";
}

// ---------------------------------------------------------------- luật 2 phía server: mỗi nonce ký một lệnh

/**
 * Server hỏi trước khi ký: "duoc" mới ký. Còn lại thì chờ nonce mới (trangthai kế tiếp tới tối đa sau một
 * nhịp) và báo người dùng lý do:
 * - `vua_khoi_dong`: server mới chạy chưa đủ `TUOI_NONCE_SERVER_GIAY` (luật 8);
 * - `da_ky`: nonce này đã ký một lệnh (luật 2);
 * - `chua_thay`: chưa từng thấy nonce này qua trangthai / nonce_moi (server chỉ ký nonce đã thấy);
 * - `qua_tuoi`: thấy lần đầu đã ≥ `TUOI_NONCE_SERVER_GIAY` trước — thiết bị đúng đã đổi nonce rồi.
 */
export type ChoKy =
  "duoc" | "vua_khoi_dong" | "da_ky" | "chua_thay" | "qua_tuoi";

/**
 * Sổ nonce phía server của MỘT cửa (server giữ một sổ cho mỗi cửa): nonce đã ký (luật 2), lúc thấy mỗi
 * nonce lần đầu (tuổi nonce phía server), lúc khởi động (luật 8). README, "Luật phía server".
 *
 * Luật 2 — nhớ CẢ TẬP nonce đã ký, không chỉ "nonce ký gần nhất": `trangthai` không ký, nên kẻ giữ broker
 * đưa lại được một nonce thật đã thấy. Chuỗi N1 → N_gia → N1: server ký X(mo, N1), kẻ đó giữ X; đăng
 * trangthai N_gia → server ký Y bằng N_gia, kẻ đó vứt Y; đăng lại trangthai N1 (thiết bị vẫn ở N1) → N1
 * khác "gần nhất" nên server ký Z(xoa_the, N1) → hai lệnh cùng sống trên N1, kẻ đó thả X, vứt Z. Tập nhớ
 * `NHO_NONCE_TOI_DA` nonce đã ký gần nhất, KHÔNG quên theo thời gian: nếu quên sau một khoảng cố định
 * mà firmware lỡ không đổi nonce theo nhịp, chuỗi trên mở lại. Mỗi nonce đã ký cần một lần người dùng
 * bấm, nên kẻ tấn công không đẩy được nonce ra khỏi tập.
 *
 * Tuổi nonce phía server — `thay()` ghi lúc thấy mỗi nonce lần đầu. Server thấy nonce SAU khi thiết bị
 * sinh ra nó, nên tuổi đo ở server không lớn hơn tuổi thật (trừ trễ mạng, đã cộng `DU_TRE_MANG_GIAY`).
 * Thiết bị vẫn đưa ra một nonce đã ≥ `TUOI_NONCE_SERVER_GIAY` tuổi → firmware không đổi nonce theo nhịp,
 * hoặc trangthai cũ bị phát lại: `thay()` trả "qua_tuoi" để server báo động, `choKy()` không cho ký.
 *
 * Luật 8 — sổ chỉ nằm trong RAM, khởi động lại là mất (tsx watch, crash, Ctrl+C lúc demo). Trong
 * `TUOI_NONCE_SERVER_GIAY` đầu, nonce mà tiến trình cũ đã ký có thể còn sống ở thiết bị, nên `choKy()`
 * trả "vua_khoi_dong". Sau đó mọi nonce tiến trình cũ có thể đã ký đều đã chết (firmware đúng); firmware
 * không đổi nonce thì nonce đó cũng đã quá tuổi phía server.
 *
 * `lucKhoiDong` và mọi `bayGio` (ms) lấy từ MỘT đồng hồ đơn điệu — `performance.now()` của chính tiến
 * trình này, không dùng `Date.now()` (chỉnh giờ hệ thống sẽ làm sai tuổi). `lucKhoiDong` là lúc TẠO sổ:
 * để mặc định, đừng truyền 0 với ý "tiến trình mới chạy". Sửa vite.config.ts (hay bấm `r`) thì Vite
 * khởi động lại server ngay trong tiến trình cũ: sổ mất, nhưng `performance.now()` không quay về 0 —
 * truyền 0 là mất luật 8 đúng lúc cần nó.
 *
 * Luật 10 — luật 2 và 8 chỉ đúng khi mỗi cửa có ĐÚNG MỘT sổ, trong ĐÚNG MỘT tiến trình ký. Hai tiến trình
 * (hai server Vite khác cổng, hai laptop cùng chép khoa-hmac.txt) là hai sổ: cả hai thấy N1, mỗi bên ký
 * một lệnh trên N1, thiết bị nhận cả hai. Server lấy `giuQuyenKy()` lúc bật và hỏi `conGiu()` trước mỗi
 * lần ký.
 */
export function nhoNonceDaKy(
  lucKhoiDong: number = performance.now(),
  toiDa: number = NHO_NONCE_TOI_DA,
) {
  const TUOI_MS = TUOI_NONCE_SERVER_GIAY * 1000;
  const daKyTap = new Set<string>(); // giữ thứ tự thêm vào → bỏ cái cũ nhất khi vượt toiDa
  const thayLuc = new Map<string, number>(); // nonce -> lúc server thấy lần đầu
  const catBot = (tap: Set<string> | Map<string, number>) => {
    while (tap.size > toiDa) tap.delete(tap.keys().next().value as string);
  };
  const kiemMau = (nonce: string) => {
    if (!MAU_NONCE.test(nonce))
      throw new Error("nonce phải là 16 hex chữ thường");
  };
  /**
   * Gọi mỗi khi trangthai mang nonce, và với nonce_moi của phanhoi ĐÃ qua kiemPhanHoi VÀ mang id lệnh
   * đang chờ (luật 3). Phanhoi khác (id lạ, lệnh đã đóng, đã hết giờ chờ) KHÔNG đưa vào đây: phanhoi không
   * chống phát lại, phanhoi thật cũ đem phát lại mang nonce cũ → báo động nhầm "qua_tuoi". "qua_tuoi" →
   * ghi nhật ký bảo mật, báo trên giao diện: "thiết bị không đổi nonce theo nhịp (hoặc trangthai cũ bị
   * phát lại)".
   */
  const thay = (
    nonce: string,
    bayGio: number,
  ): "moi" | "con_song" | "qua_tuoi" => {
    kiemMau(nonce);
    const luc = thayLuc.get(nonce);
    if (luc === undefined) {
      thayLuc.set(nonce, bayGio);
      catBot(thayLuc);
      return "moi";
    }
    return bayGio - luc >= TUOI_MS ? "qua_tuoi" : "con_song";
  };
  /** Hỏi ngay trước khi ký lệnh với nonce này. */
  const choKy = (nonce: string, bayGio: number): ChoKy => {
    if (bayGio - lucKhoiDong < TUOI_MS) return "vua_khoi_dong";
    if (daKyTap.has(nonce)) return "da_ky";
    const luc = thayLuc.get(nonce);
    if (luc === undefined) return "chua_thay";
    return bayGio - luc >= TUOI_MS ? "qua_tuoi" : "duoc";
  };
  /** Nonce này đã ký một lệnh — đúng thì KHÔNG được ký thêm. */
  const daKy = (nonce: string): boolean => daKyTap.has(nonce);
  /** Ghi ngay sau khi ký. Ký khi `choKy` chưa ra "duoc" là lỗi lập trình (vd hai lệnh trên một nonce) → ném lỗi. */
  const ghi = (nonce: string, bayGio: number): void => {
    kiemMau(nonce);
    const cho = choKy(nonce, bayGio);
    if (cho === "da_ky")
      throw new Error(
        "Nonce này đã ký một lệnh — luật 2: mỗi nonce ký tối đa một lệnh",
      );
    if (cho !== "duoc") throw new Error(`Không được ký với nonce này: ${cho}`);
    daKyTap.add(nonce);
    catBot(daKyTap);
  };
  /** Số nonce đã ký đang nhớ (để test / theo dõi). */
  const soLuong = () => daKyTap.size;
  return { thay, choKy, daKy, ghi, soLuong };
}
export type NhoNonceDaKy = ReturnType<typeof nhoNonceDaKy>;

// ---------------------------------------------------------------- luật 10 phía server: chỉ một tiến trình ký

/** pid còn chạy không. `process.kill(pid, 0)` không gửi tín hiệu, chỉ hỏi; chạy được cả trên Windows. */
export function pidConSong(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM: tiến trình có thật nhưng không được phép gửi tín hiệu (Windows: tiến trình hệ thống) = còn sống
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

export type QuyenKy =
  | {
      loai: "duoc";
      /** Hỏi NGAY TRƯỚC mỗi lần ký: file khóa còn ghi pid này không. false → không ký, báo "mất quyền ký". */
      conGiu: () => boolean;
      /** Gọi khi tắt server: xóa file khóa nếu nó vẫn ghi pid này. */
      tha: () => void;
    }
  | { loai: "may_khac_dang_ky"; pid: number };

/**
 * Luật 10 (README, "Luật phía server"): chỉ MỘT tiến trình trên máy này được ký lệnh. Gọi lúc server bật,
 * trước khi tạo sổ nonce. File khóa (vd khoa-cua/bi-mat/may-ky.lock — thư mục đã gitignore) tạo độc quyền
 * (`openSync(…, "wx")`), chứa pid. File đã có thì:
 * - ghi pid của chính tiến trình này → lấy lại (Vite khởi động lại server ngay trong tiến trình cũ);
 * - ghi pid khác còn sống → "may_khac_dang_ky": KHÔNG ký, giao diện báo "đã có server khác đang ký (pid …)";
 * - pid đã chết hay nội dung hỏng (crash, tắt máy) → xóa rồi lấy.
 * Hai tiến trình cùng lấy lại một file hỏng trong cùng một lúc có thể cùng ra "duoc", nhưng file cuối cùng
 * chỉ ghi một pid, nên chỉ một bên còn `conGiu()`; bên kia thôi ký trước khi kịp ký (luật 8 chờ 100 s).
 * Windows dùng lại pid: file của tiến trình đã chết mang pid nay thuộc chương trình khác thì bị coi là còn
 * sống — chắc chắn không còn server nào chạy thì xóa file bằng tay.
 * KHÔNG chặn được máy KHÁC giữ bản chép khoa-hmac.txt: "không chép khóa sang máy khác để cùng ký" là luật
 * của nhóm, không làm bằng mã được.
 */
export function giuQuyenKy(
  duongDan: string,
  pid: number = process.pid,
  conSong: (pid: number) => boolean = pidConSong,
): QuyenKy {
  const cuaToi = String(pid);
  const docPid = () => readFileSync(duongDan, "utf8").trim();
  const conGiu = () => {
    try {
      return docPid() === cuaToi;
    } catch {
      return false; // file bị xóa
    }
  };
  const tha = () => {
    if (!conGiu()) return; // file đã thuộc tiến trình khác: không xóa của người ta
    try {
      unlinkSync(duongDan);
    } catch {
      /* vừa bị xóa */
    }
  };
  for (let lan = 0; lan < 3; lan++) {
    try {
      const fd = openSync(duongDan, "wx"); // ném EEXIST nếu file đã có — tạo và kiểm là một bước
      try {
        writeFileSync(fd, cuaToi);
      } finally {
        closeSync(fd);
      }
      return { loai: "duoc", conGiu, tha };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    let cu: string;
    try {
      cu = docPid();
    } catch {
      continue; // bên kia vừa xóa: thử tạo lại
    }
    if (cu === cuaToi) return { loai: "duoc", conGiu, tha };
    const so = Number(cu);
    if (/^[1-9][0-9]*$/.test(cu) && Number.isSafeInteger(so) && conSong(so))
      return { loai: "may_khac_dang_ky", pid: so };
    try {
      unlinkSync(duongDan); // của tiến trình đã chết / hỏng
    } catch {
      /* bên kia vừa xóa */
    }
  }
  throw new Error(`Không lấy được file khóa ký ${duongDan} sau 3 lần thử`);
}

// ---------------------------------------------------------------- server kết luận lệnh đang chờ

/**
 * - `xong`: thiết bị đã làm lệnh (ok: true) → đóng lệnh.
 * - `khong_lam`: chữ ký + nonce đúng (nonce đã bị tiêu) nhưng không làm được (qua_han, the_da_co…) → đóng.
 * - `chet`: nonce_cu — chữ ký đúng nên chính tin X của server đã tới, nhưng nonce đã đổi: X không bao giờ
 *   dùng được nữa → đóng, ghi nhật ký bảo mật, và **KHÔNG tự thử lại**. Lý do: `nonce_cu` không cho biết
 *   X đã được làm hay chưa. Nonce có thể đổi vì nhịp 60 s / nối lại (X chưa làm), NHƯNG cũng có thể chính
 *   X đã tiêu nó: kẻ giữ broker chuyển X tới (cửa mở), vứt phanhoi `da_mo`, gửi tin rác id khác để xóa
 *   `idCuoi`, phát lại X → `nonce_cu` có chữ ký thật. Server tự ký lại X2 bằng `nonce_moi` thì cửa mở lần
 *   hai mà server chỉ thấy một lần `xong` (với `dk_van_tay` là mở thêm một phiên đăng ký). Người dùng xem
 *   cửa / nhật ký rồi tự bấm lại (`NHAN_KET_LUAN.chet`).
 * - `nghi_gia`: không đóng lệnh, ghi nhật ký bảo mật (xem `ketLuanPhanHoi`).
 */
export type KetLuan = "xong" | "khong_lam" | "chet" | "nghi_gia";

/** Câu server báo cho người dùng theo kết luận (`khong_lam` thì kèm `nhanLyDo(lydo)`). */
export const NHAN_KET_LUAN: Record<KetLuan, string> = {
  xong: "Thiết bị đã làm lệnh",
  khong_lam: "Thiết bị nhận lệnh nhưng không làm được",
  chet: "Lệnh không tới kịp (nonce đã đổi) — chưa chắc cửa đã làm hay chưa: xem cửa / nhật ký rồi mới bấm lại",
  nghi_gia: "Có tin lạ mang trùng id lệnh — vẫn đang chờ phản hồi thật",
};

/**
 * Server làm gì với một phanhoi ĐÃ qua `kiemPhanHoi` mang id của lệnh đang chờ. Phanhoi từ chối chỉ gắn
 * với id, không gắn với nội dung tin — ai ghi được `lenh` cũng gửi được tin rác mang id lệnh đang chờ để
 * lấy một phanhoi `ky_sai` có chữ ký thật. Nếu server "nhận phanhoi đầu tiên", kẻ đó đóng được lệnh bằng
 * kết luận giả rồi thả lệnh thật sau. Lệnh do server ký luôn đúng dạng, đúng tham số, đúng chữ ký, và
 * firmware v2 phải có đủ 8 lệnh, nên `sai_dinh_dang` / `khong_ho_tro` / `sai_tham_so` / `ky_sai` cho id
 * đang chờ chỉ có thể do một tin KHÁC mang trùng id gây ra (hoặc cửa nạp sai K_cua / firmware thiếu lệnh)
 * → `nghi_gia`: lệnh vẫn chờ (nonce chưa bị tiêu, tin thật có thể còn đang tới); hết giờ chờ mà không có
 * kết luận khác thì báo kèm các phanhoi này. Còn `nonce_cu` cần chữ ký đúng, tức đúng tin của server —
 * nhưng không cho biết tin đó đã được làm hay chưa, nên chỉ đóng, không tự thử lại (xem `KetLuan`).
 */
export function ketLuanPhanHoi(ph: Pick<PhanHoiV2, "lydo">): KetLuan {
  if ((LYDO_XONG as readonly string[]).includes(ph.lydo)) return "xong";
  if ((LYDO_KHONG_LAM as readonly string[]).includes(ph.lydo))
    return "khong_lam";
  if (ph.lydo === "nonce_cu") return "chet";
  return "nghi_gia"; // sai_dinh_dang, khong_ho_tro, sai_tham_so, ky_sai
}
