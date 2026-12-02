// Luật cửa của thiết bị giả TS — HÀM THUẦN (không mạng, không file, không đồng hồ riêng): mọi hàm nhận
// trạng thái cũ + môi trường (giờ, bộ sinh nonce, K_cua) và trả trạng thái MỚI kèm các tin cần gửi trong
// `hang`. chay.ts lo phần I/O (MQTT, file NVS giả). Test: tests/luat-cua.test.ts.
//
// Luật (bản nộp, giống firmware giai đoạn C phải làm):
// - Cửa mở 4 s rồi tự khóa. Nút Exit luôn mở được (kể cả đang khóa tạm).
// - Thẻ master A1:B2:C3:D4 → 10 s quản trị: quẹt thẻ thường để thêm (chưa có) / xóa (đã có).
// - Sai 5 lần liên tiếp → khóa tạm TĂNG DẦN: lần 1 30 s, lần 2 60 s, lần 3 trở đi 300 s (`muc_khoa`, lưu
//   như NVS). Mở thành công bằng thẻ / vân tay, hoặc lệnh huy_khoa_tam, thì `muc_khoa` về 0 (chủ nhà đã có
//   mặt / quản trị đã xem xét). Khóa tạm: thẻ / vân tay bị từ chối "Dang khoa tam", không cộng sai.
// - Đếm sai và cờ đang khóa tạm cũng lưu NVS: reset / rút điện giữa lúc khóa thì khởi động xong khóa lại ĐỦ
//   thời gian của bậc hiện tại (không lên bậc); rút điện sau 4 lần sai thì lần sai kế tiếp vẫn bị khóa.
// - Chế độ 2 lớp: thẻ đúng → chờ vân tay đúng trong 10 s mới mở; quá 10 s = một lần sai của thẻ đó (cach
//   "the", lydo "Hai lop: qua 10 s khong dat van tay"). Mở được thì nhật ký ghi cach "van_tay" với lydo bắt
//   đầu "Hai lop" (hợp đồng chưa có cach riêng — thong-ke.ts tách theo lydo).
// - Đăng ký vân tay (lệnh dk_van_tay): trả cho_dat_ngon ngay, chờ đặt ngón trong 30 s; trong lúc đó lệnh
//   quản lý thẻ / vân tay khác trả dang_ban. Quá 30 s chưa đặt ngón → hủy và báo `tu_choi` (cach tu_xa,
//   ma = ID) vào nhatky + canhbao, như huyDangKy của firmware.
// - Hàng gửi tối đa 30 tin, đầy thì bỏ tin CŨ nhất (như firmware: QoS 0 + hàng đợi + stt). Hàng chỉ giữ
//   MỘT trangthai (bản mới nhất): xếp trangthai mới thì bỏ trangthai cũ chưa gửi (`guiTrangThai`).
// - Lệnh v2: kiemLenhTho (bước 1–7) → trùng id bỏ im lặng → hợp lệ thì ĐỔI NONCE NGAY → tới quá 8 s thì
//   qua_han → làm lệnh → phanhoi có chữ ký mang nonce_moi. Nonce đổi ở 3 lúc: vừa nối MQTT (`vuaNoi`), đủ
//   60 s tuổi (`troi`, đồng hồ đếm từ lần ĐỔI nonce cuối), sau mỗi lệnh hợp lệ.
import {
  HAN_LENH_MS,
  type LenhV2,
  type MaLyDo,
  type SuKien,
  type TenCach,
  type TenSuKien,
  type TrangThaiV2,
} from "../../src/lib/hop-dong.ts";
import {
  kiemLenhTho,
  kySuKien,
  kyTrangThai,
  taoPhanHoi,
  toiNhipDoiNonce,
} from "../ky-lenh.ts";
import {
  THE_LA_UNG_VIEN,
  THE_MASTER,
  theLaChuaCo,
} from "../../src/lib/the-gia.ts";

export const THOI_GIAN_MO_MS = 4000;
export const THOI_GIAN_QUAN_TRI_MS = 10_000;
/** Bậc khóa tạm theo `muc_khoa` 1, 2, ≥3. */
export const KHOA_TAM_BAC_MS = [30_000, 60_000, 300_000] as const;
export const SAI_TOI_DA = 5;
export const SO_THE_TOI_DA = 20;
export const HANG_DOI_TOI_DA = 30;
export const CHO_VAN_TAY_HAI_LOP_MS = 10_000;
export const DANG_KY_VAN_TAY_MS = 30_000;
export const BAN_TOI_DA_GIAY = 30; // CHAN_LOOP_TOI_DA_GIAY trong hop-dong.ts
// THE_MASTER và cách chọn thẻ lạ nằm ở src/lib/the-gia.ts (tab Thiết bị giả dùng chung). Nút "thẻ lạ" phải
// chọn bằng theLaChuaCo(m.the): THE_LA chỉ là ứng viên đầu, sẽ thành thẻ hợp lệ nếu đã được thêm.
export { THE_MASTER, theLaChuaCo };
export const THE_LA = THE_LA_UNG_VIEN[0];
export const NGON_LA = 99;
export const PHIEN_BAN_FW = "gia-ts-2.4";

export type KenhGui = "trangthai" | "nhatky" | "canhbao" | "phanhoi";
export type TinGui = { kenh: KenhGui; noiDung: string };

/**
 * Phần "NVS" — chay.ts lưu file, khởi động lại vẫn còn. Như firmware (napNvs / luuNvsNeuDoi): lưu cả đếm
 * sai và cờ đang khóa tạm, để reset / rút điện KHÔNG xóa được khóa tạm hay cho thêm lượt thử.
 */
export type LuuTru = {
  boot: number;
  the: string[];
  vanTay: number[];
  mucKhoa: number;
  haiLop: boolean;
  sai: number;
  dangKhoa: boolean;
};

/** Trạng thái máy. `dangKhoa` của NVS không giữ riêng: suy từ `cheDo === "khoa_tam"` lúc lưu (luuTru). */
export type May = Omit<LuuTru, "dangKhoa"> & {
  nha: string;
  cua: string;
  khoiDongLuc: number;
  stt: number;
  cuaMo: boolean;
  lucMo: number;
  cheDo: "thuong" | "quan_tri" | "khoa_tam";
  lucVaoCheDo: number;
  khoaTamMs: number;
  sai: number;
  choVanTay: { uid: string; den: number } | null;
  dangKy: { vt: number; den: number } | null;
  /** null = chưa nối MQTT lần nào (không sinh nonce lúc boot — README "Nonce"). */
  nonce: string | null;
  lucDoiNonce: number;
  idCuoi: string | undefined;
  /** loop() bị chặn tới lúc này (giả lập đăng ký vân tay chặn loop) — chay.ts không gọi luật khi đang bận. */
  banDen: number;
  hang: TinGui[];
  anhCu: string | null;
  /** Tin bị bỏ vì hàng đầy (để hiển thị). */
  boVi: number;
};

export type MoiTruong = {
  /** ms, đồng hồ đơn điệu (millis()). */
  bayGio: number;
  /** giây Unix (giờ máy — thiết bị giả luôn có giờ). */
  gioThat: number;
  nonceMoi: () => string;
  kCua: Buffer;
  ip?: string;
  rssi?: number;
  heap?: number;
};

const LUU_MAC_DINH: LuuTru = {
  boot: 0,
  the: ["DE:AD:BE:EF", "11:22:33:44"],
  vanTay: [1, 2],
  mucKhoa: 0,
  haiLop: false,
  sai: 0,
  dangKhoa: false,
};

const sao = (m: May): May => ({
  ...m,
  the: [...m.the],
  vanTay: [...m.vanTay],
  hang: [...m.hang],
  choVanTay: m.choVanTay ? { ...m.choVanTay } : null,
  dangKy: m.dangKy ? { ...m.dangKy } : null,
});

export const luuTru = (m: May): LuuTru => ({
  boot: m.boot,
  the: [...m.the],
  vanTay: [...m.vanTay].sort((a, b) => a - b),
  mucKhoa: m.mucKhoa,
  haiLop: m.haiLop,
  sai: m.sai,
  dangKhoa: m.cheDo === "khoa_tam",
});

export const thoiGianKhoaTam = (mucKhoa: number) =>
  KHOA_TAM_BAC_MS[Math.min(Math.max(mucKhoa, 1), KHOA_TAM_BAC_MS.length) - 1];

// ------------------------------------------------------------------ hàng gửi + nhật ký

function xepHang(m: May, kenh: KenhGui, du: unknown) {
  m.hang.push({ kenh, noiDung: JSON.stringify(du) });
  while (m.hang.length > HANG_DOI_TOI_DA) {
    m.hang.shift(); // đầy thì bỏ tin cũ nhất
    m.boVi += 1;
  }
}

function ghi(
  m: May,
  e: MoiTruong,
  suKien: TenSuKien,
  cach: TenCach | null,
  ma: string | null,
  lydo: string,
  canhBao = false,
) {
  m.stt += 1;
  const tin: SuKien = {
    boot: m.boot,
    stt: m.stt,
    t: e.gioThat,
    su_kien: suKien,
    ...(cach ? { cach } : {}),
    ...(ma ? { ma } : {}),
    lydo,
    sai: m.sai,
  };
  tin.ky = kySuKien(e.kCua, m.nha, m.cua, tin);
  xepHang(m, "nhatky", tin);
  if (canhBao) xepHang(m, "canhbao", tin);
}

/** Ảnh chụp trangthai v2 (con_lai tính theo giờ hiện tại), ký HMAC-SHA256 bằng K_cua. */
export function anhTrangThai(m: May, e: MoiTruong): TrangThaiV2 {
  const conLai =
    m.cheDo === "khoa_tam"
      ? Math.max(0, Math.ceil((m.lucVaoCheDo + m.khoaTamMs - e.bayGio) / 1000))
      : 0;
  const tt: TrangThaiV2 = {
    t: e.gioThat,
    boot: m.boot,
    cua: m.cuaMo ? "mo" : "khoa",
    che_do: m.cheDo,
    sai: m.sai,
    so_the: m.the.length,
    van_tay: true,
    so_van_tay: m.vanTay.length,
    ...(e.ip ? { ip: e.ip } : {}),
    ...(e.rssi !== undefined ? { rssi: e.rssi } : {}),
    fw: PHIEN_BAN_FW,
    nonce: m.nonce ?? "0000000000000000",
    uptime: Math.max(0, Math.floor((e.bayGio - m.khoiDongLuc) / 1000)),
    heap: e.heap ?? 180_000,
    con_lai: conLai,
    muc_khoa: m.mucKhoa,
    hai_lop: m.haiLop,
  };
  tt.ky = kyTrangThai(e.kCua, m.nha, m.cua, tt);
  return tt;
}

/** Khóa ảnh chụp: chỉ các trường "trạng thái" (uptime, heap, rssi, con_lai đổi liên tục nên không tính). */
const khoaAnh = (m: May) =>
  JSON.stringify([
    m.cuaMo,
    m.cheDo,
    m.sai,
    m.the.length,
    m.vanTay.length,
    m.mucKhoa,
    m.haiLop,
    m.nonce,
  ]);

/**
 * Xếp một trangthai mới và BỎ mọi trangthai cũ còn chưa gửi trong hàng: trangthai là ảnh chụp, chỉ bản mới
 * nhất có nghĩa. Không bỏ thì rớt mạng lâu (> 100 s) xong nối lại, các trangthai cũ mang nonce đã cũ được gửi
 * bù TRƯỚC trangthai mới → server thấy lại nonce đã thấy từ ≥ 100 s và báo động sai "thiết bị không đổi nonce
 * theo nhịp" (luật 9). Bỏ bớt còn chừa chỗ cho nhatky trong hàng 30 tin. Firmware giai đoạn C làm y hệt.
 */
function guiTrangThai(m: May, e: MoiTruong) {
  if (m.nonce === null) return; // chưa nối lần nào: chưa có gì để gửi
  m.anhCu = khoaAnh(m);
  m.hang = m.hang.filter((t) => t.kenh !== "trangthai");
  xepHang(m, "trangthai", anhTrangThai(m, e));
}
function guiTrangThaiNeuDoi(m: May, e: MoiTruong) {
  if (m.nonce !== null && khoaAnh(m) !== m.anhCu) guiTrangThai(m, e);
}
function doiNonce(m: May, e: MoiTruong) {
  m.nonce = e.nonceMoi();
  m.lucDoiNonce = e.bayGio;
}

// ------------------------------------------------------------------ vòng đời

/**
 * Như setup(): boot + 1 (NVS), RAM về đầu, xếp khoi_dong. Không sinh nonce (chưa nối). Đếm sai lấy lại từ
 * NVS (rút điện sau 4 lần sai không được thêm lượt thử); tắt giữa lúc khóa tạm thì khóa lại ĐỦ thời gian của
 * bậc hiện tại, không lên bậc (firmware: vaoKhoaTam(..., doKhoiDong = true)).
 */
export function khoiDong(
  nha: string,
  cua: string,
  luu: Partial<LuuTru> | null,
  e: MoiTruong,
  lydo = "Bat dien",
): May {
  const l = { ...LUU_MAC_DINH, ...(luu ?? {}) };
  const m: May = {
    nha,
    cua,
    boot: l.boot + 1,
    the: [...l.the],
    vanTay: [...l.vanTay],
    mucKhoa: l.mucKhoa,
    haiLop: l.haiLop,
    khoiDongLuc: e.bayGio,
    stt: 0,
    cuaMo: false,
    lucMo: 0,
    cheDo: "thuong",
    lucVaoCheDo: 0,
    khoaTamMs: 0,
    sai: Math.max(0, l.sai),
    choVanTay: null,
    dangKy: null,
    nonce: null,
    lucDoiNonce: e.bayGio,
    idCuoi: undefined,
    banDen: 0,
    hang: [],
    anhCu: null,
    boVi: 0,
  };
  ghi(m, e, "khoi_dong", "he_thong", null, lydo, true);
  if (l.dangKhoa) {
    m.cheDo = "khoa_tam";
    m.khoaTamMs = thoiGianKhoaTam(m.mucKhoa);
    m.lucVaoCheDo = e.bayGio;
    ghi(
      m,
      e,
      "khoa_tam",
      "he_thong",
      null,
      `Khoi dong lai luc khoa tam: khoa lai ${m.khoaTamMs / 1000} giay (muc ${m.mucKhoa})`,
      true,
    );
  }
  return m;
}

/**
 * Vừa nối MQTT (CONNACK, phiên sạch) — gọi TRƯỚC khi subscribe `lenh`: đổi nonce rồi xếp trangthai.
 * Lệnh ký trước / trong lúc mất mạng tới sau đó đều ra nonce_cu.
 */
export function vuaNoi(m0: May, e: MoiTruong): May {
  const m = sao(m0);
  doiNonce(m, e);
  guiTrangThai(m, e);
  return m;
}

/** Một vòng loop(): tự khóa, hết quản trị / khóa tạm / chờ 2 lớp / đăng ký, nhịp đổi nonce 60 s. */
export function troi(m0: May, e: MoiTruong): May {
  const m = sao(m0);
  if (m.banDen > e.bayGio) return m; // loop() đang bị chặn
  if (m.cuaMo && e.bayGio - m.lucMo >= THOI_GIAN_MO_MS) m.cuaMo = false;
  if (
    m.cheDo === "quan_tri" &&
    e.bayGio - m.lucVaoCheDo >= THOI_GIAN_QUAN_TRI_MS
  )
    m.cheDo = "thuong";
  if (m.cheDo === "khoa_tam" && e.bayGio - m.lucVaoCheDo >= m.khoaTamMs) {
    m.cheDo = "thuong";
    m.sai = 0;
    ghi(m, e, "het_khoa_tam", "he_thong", null, "Het thoi gian khoa tam");
  }
  if (m.choVanTay && e.bayGio >= m.choVanTay.den) {
    // Như firmware (kiemHetHan): quá 10 s không đặt vân tay = một lần sai của THẺ đó (chặn kẻ cầm thẻ nhặt
    // được thử mãi mà không bị khóa)
    const uid = m.choVanTay.uid;
    m.choVanTay = null;
    ghiNhanSai(m, e, "the", uid, "Hai lop: qua 10 s khong dat van tay");
  }
  if (m.dangKy && e.bayGio >= m.dangKy.den) {
    // Hết 30 s chưa đặt ngón: hủy, và BÁO như firmware (huyDangKy). Lệnh dk_van_tay đã trả cho_dat_ngon (ok)
    // từ trước, người bấm chờ kết quả trong nhật ký — hủy im lặng thì họ chờ mãi.
    const vt = m.dangKy.vt;
    m.dangKy = null;
    huyDangKy(m, e, vt, "qua 30 giay");
  }
  // Nhịp: đồng hồ đếm từ lần ĐỔI NONCE cuối (không phải lần gửi trangthai cuối)
  if (m.nonce !== null && toiNhipDoiNonce(e.bayGio, m.lucDoiNonce)) {
    doiNonce(m, e);
    guiTrangThai(m, e);
  }
  guiTrangThaiNeuDoi(m, e);
  return m;
}

/**
 * Đăng ký vân tay TỪ XA thất bại → nhatky + canhbao `tu_choi`, cach `tu_xa`, `ma` = ID, `lydo` cùng mẫu với
 * firmware (`huyDangKy` trong firmware-ban-nop/sketch.ino): "Dang ky van tay ID <vt> that bai: <vì sao>".
 * Không cộng đếm sai: không phải người lạ thử mở cửa. Thiết bị giả chỉ có một đường hỏng là quá 30 s.
 */
function huyDangKy(m: May, e: MoiTruong, vt: number, viSao: string) {
  ghi(
    m,
    e,
    "tu_choi",
    "tu_xa",
    String(vt),
    `Dang ky van tay ID ${vt} that bai: ${viSao}`,
    true,
  );
}

/** Giả lập loop() bị chặn `giay` giây (tối đa 30 — như đăng ký vân tay của firmware). */
export function datBan(m0: May, giay: number, e: MoiTruong): May {
  const m = sao(m0);
  const g = Math.min(Math.max(0, giay), BAN_TOI_DA_GIAY);
  m.banDen = e.bayGio + g * 1000;
  return m;
}

// ------------------------------------------------------------------ thẻ / vân tay / nút

function moCua(m: May, e: MoiTruong) {
  m.cuaMo = true;
  m.lucMo = e.bayGio;
}

function moThanhCong(
  m: May,
  e: MoiTruong,
  cach: TenCach,
  ma: string | null,
  lydo: string,
) {
  m.sai = 0;
  m.mucKhoa = 0;
  moCua(m, e);
  ghi(m, e, "mo", cach, ma, lydo);
}

function ghiNhanSai(
  m: May,
  e: MoiTruong,
  cach: TenCach,
  ma: string,
  lydo: string,
) {
  m.sai += 1;
  ghi(m, e, "tu_choi", cach, ma, lydo);
  if (m.sai >= SAI_TOI_DA) {
    m.mucKhoa += 1;
    m.khoaTamMs = thoiGianKhoaTam(m.mucKhoa);
    m.cheDo = "khoa_tam";
    m.lucVaoCheDo = e.bayGio;
    m.choVanTay = null;
    ghi(
      m,
      e,
      "khoa_tam",
      cach,
      ma,
      `Sai ${SAI_TOI_DA} lan lien tiep, khoa ${m.khoaTamMs / 1000} giay (muc ${m.mucKhoa})`,
      true,
    );
  }
}

export function quetThe(m0: May, uid: string, e: MoiTruong): May {
  const m = sao(m0);
  if (m.banDen > e.bayGio || m.dangKy) return m; // loop bận: không đọc thẻ
  if (m.cheDo === "khoa_tam") {
    ghi(m, e, "tu_choi", "the", uid, "Dang khoa tam");
  } else if (uid === THE_MASTER) {
    m.cheDo = "quan_tri";
    m.lucVaoCheDo = e.bayGio;
    m.choVanTay = null;
    ghi(m, e, "quan_tri", "the", uid, "Vao che do quan tri", true);
  } else if (m.cheDo === "quan_tri") {
    if (m.the.includes(uid)) {
      m.the = m.the.filter((x) => x !== uid);
      ghi(m, e, "xoa_the", "the", uid, "Xoa the bang the master", true);
    } else if (m.the.length < SO_THE_TOI_DA) {
      m.the.push(uid);
      ghi(m, e, "them_the", "the", uid, "Them the bang the master", true);
    }
    m.cheDo = "thuong";
  } else if (m.the.includes(uid)) {
    if (m.haiLop) m.choVanTay = { uid, den: e.bayGio + CHO_VAN_TAY_HAI_LOP_MS };
    else moThanhCong(m, e, "the", uid, "The hop le");
  } else {
    ghiNhanSai(m, e, "the", uid, "The khong co trong danh sach");
  }
  guiTrangThaiNeuDoi(m, e);
  return m;
}

export function datNgon(m0: May, vt: number, e: MoiTruong): May {
  const m = sao(m0);
  if (m.banDen > e.bayGio) return m;
  if (m.dangKy) {
    // Đang đăng ký: ngón đặt vào được lưu ở ID đã yêu cầu (AS608 ghi đè nếu ID đã có mẫu)
    const id = m.dangKy.vt;
    if (!m.vanTay.includes(id)) m.vanTay.push(id);
    m.dangKy = null;
    ghi(m, e, "dk_van_tay", "tu_xa", String(id), "Dang ky van tay xong", true);
    guiTrangThaiNeuDoi(m, e);
    return m;
  }
  const co = m.vanTay.includes(vt);
  const ma = co ? String(vt) : "0"; // AS608 không tìm thấy -> firmware ghi 0
  if (m.cheDo === "khoa_tam") {
    ghi(m, e, "tu_choi", "van_tay", ma, "Dang khoa tam");
  } else if (m.haiLop) {
    const cho = m.choVanTay && m.choVanTay.den > e.bayGio ? m.choVanTay : null;
    if (cho && co) {
      m.choVanTay = null;
      moThanhCong(
        m,
        e,
        "van_tay",
        ma,
        `Hai lop: the ${cho.uid} + van tay ${vt}`,
      );
    } else if (co) {
      ghi(m, e, "tu_choi", "van_tay", ma, "Hai lop: can quet the truoc");
    } else {
      ghiNhanSai(m, e, "van_tay", ma, "Hai lop: van tay khong co trong kho");
    }
  } else if (co) {
    moThanhCong(m, e, "van_tay", ma, "Van tay hop le");
  } else {
    ghiNhanSai(m, e, "van_tay", ma, "Van tay khong co trong kho");
  }
  guiTrangThaiNeuDoi(m, e);
  return m;
}

export function bamExit(m0: May, e: MoiTruong): May {
  const m = sao(m0);
  if (m.banDen > e.bayGio) return m;
  moCua(m, e);
  ghi(m, e, "mo", "nut", null, "Nut Exit ben trong");
  guiTrangThaiNeuDoi(m, e);
  return m;
}

// ------------------------------------------------------------------ lệnh từ xa (v2)

const LAM_XONG = {
  mo: "da_mo",
  trang_thai: "da_gui_trang_thai",
  huy_khoa_tam: "da_huy_khoa_tam",
  them_the: "da_them_the",
  xoa_the: "da_xoa_the",
  dk_van_tay: "cho_dat_ngon",
  xoa_van_tay: "da_xoa_van_tay",
  che_do_2_lop: "da_doi_che_do",
} as const satisfies Record<LenhV2["lenh"], MaLyDo>;

function lamLenh(m: May, X: LenhV2, e: MoiTruong): MaLyDo {
  const ban = m.dangKy !== null || m.cheDo === "quan_tri";
  switch (X.lenh) {
    case "mo":
      moCua(m, e); // không xóa đếm sai (như firmware v1)
      ghi(m, e, "mo", "tu_xa", X.id, "Mo tu xa");
      break;
    case "trang_thai":
      break; // trangthai luôn được gửi sau lệnh hợp lệ
    case "huy_khoa_tam":
      if (m.cheDo !== "khoa_tam") return "khong_khoa_tam";
      m.cheDo = "thuong";
      m.sai = 0;
      m.mucKhoa = 0; // quản trị đã xem xét → bậc khóa về 0 (như firmware)
      ghi(m, e, "het_khoa_tam", "tu_xa", X.id, "Huy khoa tam tu xa");
      break;
    case "them_the":
      if (ban) return "dang_ban";
      if (X.uid === THE_MASTER) return "the_master";
      if (m.the.includes(X.uid)) return "the_da_co";
      if (m.the.length >= SO_THE_TOI_DA) return "the_day";
      m.the.push(X.uid);
      ghi(m, e, "them_the", "tu_xa", X.uid, "Them the tu xa", true);
      break;
    case "xoa_the":
      if (ban) return "dang_ban";
      if (X.uid === THE_MASTER) return "the_master";
      if (!m.the.includes(X.uid)) return "the_khong_co";
      m.the = m.the.filter((x) => x !== X.uid);
      ghi(m, e, "xoa_the", "tu_xa", X.uid, "Xoa the tu xa", true);
      break;
    case "dk_van_tay":
      if (ban) return "dang_ban";
      m.dangKy = { vt: X.vt, den: e.bayGio + DANG_KY_VAN_TAY_MS };
      break;
    case "xoa_van_tay":
      if (ban) return "dang_ban";
      if (!m.vanTay.includes(X.vt)) return "vt_khong_co";
      m.vanTay = m.vanTay.filter((x) => x !== X.vt);
      ghi(
        m,
        e,
        "xoa_van_tay",
        "tu_xa",
        String(X.vt),
        "Xoa van tay tu xa",
        true,
      );
      break;
    case "che_do_2_lop":
      m.haiLop = X.bat;
      m.choVanTay = null;
      break;
  }
  return LAM_XONG[X.lenh];
}

export type KetQuaXuLyLenh = {
  may: May;
  /** null = bỏ im lặng (trùng id, hoặc chưa có nonce). */
  lydo: MaLyDo | null;
  id: string;
};

/**
 * Một tin tới `lenh` (payload thô, `lucToi` = millis() lúc tới hàng đợi). Đúng thứ tự README: bước 1–7
 * (kiemLenhTho) → ghi idCuoi → hợp lệ thì đổi nonce NGAY (bước 8) → quá 8 s thì qua_han (bước 9) → làm
 * lệnh (bước 10) → xếp trangthai (nonce mới) + phanhoi đã ký.
 */
export function xuLyLenh(
  m0: May,
  tho: string | Uint8Array,
  lucToi: number,
  e: MoiTruong,
): KetQuaXuLyLenh {
  const m = sao(m0);
  if (m.nonce === null) return { may: m, lydo: null, id: "" };
  const kq = kiemLenhTho(tho, {
    kCua: e.kCua,
    nha: m.nha,
    cua: m.cua,
    nonce: m.nonce,
    idCuoi: m.idCuoi,
  });
  if (kq.loai === "trung_id") return { may: m, lydo: null, id: kq.id };
  if (kq.id) m.idCuoi = kq.id;
  let lydo: MaLyDo;
  if (kq.loai === "tu_choi") {
    lydo = kq.lydo; // nonce giữ nguyên
  } else {
    doiNonce(m, e); // bước 8: đổi TRƯỚC khi xét hạn / làm lệnh
    lydo = e.bayGio - lucToi > HAN_LENH_MS ? "qua_han" : lamLenh(m, kq.lenh, e);
    guiTrangThai(m, e); // nonce mới (và trạng thái sau khi làm lệnh)
  }
  xepHang(
    m,
    "phanhoi",
    taoPhanHoi(e.kCua, m.nha, m.cua, {
      id: kq.id,
      lydo,
      nonce_moi: m.nonce,
      t: e.gioThat,
    }),
  );
  return { may: m, lydo, id: kq.id };
}

/** Lấy hết tin trong hàng ra để gửi (trả trạng thái với hàng rỗng). */
export function layHang(m0: May): { may: May; tin: TinGui[] } {
  return { may: { ...sao(m0), hang: [] }, tin: [...m0.hang] };
}
