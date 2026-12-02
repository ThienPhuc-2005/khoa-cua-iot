// Kho dữ liệu của dashboard — một hàm `xuLy(kho, viec)` thuần (không đụng mạng, không đụng DOM),
// nên kiểm được bằng test chạy trên Node. Hook MQTT chỉ việc đẩy tin vào đây.
import {
  THOI_GIAN_KHOA_TAM_GIAY,
  KetNoiSchema,
  PhanHoiSchema,
  SuKienSchema,
  TrangThaiSchema,
  noiDungSoSanh,
  tachTopic,
  type PhanHoi,
  type SuKien,
  type TenLenhV2,
  type TrangThai,
} from "./hop-dong";

export const NHAT_KY_TOI_DA = 1000; // số dòng giữ trên màn; lịch sử đầy đủ ở máy ghi (SQLite trên server)
const TIN_SAI_TOI_DA = 30;

export type DongSuKien = {
  loai: "su_kien";
  khoa: string; // "<cua>/<boot>/<stt>@<nhanLuc>" — chỉ để làm key, không dùng nhận tin trùng
  cua: string;
  tin: SuKien;
  nhanLuc: number; // ms
  canhBao: boolean;
};

/** stt nhảy cóc trong cùng một lần khởi động = có tin nhật ký không tới (QoS 0, hàng đợi ESP32 đầy). */
export type DongThieuTin = {
  loai: "thieu";
  khoa: string;
  cua: string;
  boot: number;
  tu: number;
  den: number;
  nhanLuc: number;
  thoiDiem: number; // giây — đặt ngay trước sự kiện làm lộ chỗ thiếu
};

export type DongNhatKy = DongSuKien | DongThieuTin;

export type Cua = {
  ten: string;
  ketNoi: "online" | "offline" | null;
  ketNoiLuc: number | null;
  trangThai: TrangThai | null;
  /** Lúc (ms, giờ máy) server nhận trangthai đang giữ. */
  trangThaiLuc: number | null;
  /**
   * trangthai đang giữ là bản broker CẤT (retained) gửi lúc server vừa đăng ký — có thể cũ cả ngày — chứ không phải
   * tin thiết bị vừa gửi. Chỉ khi đó mới tính tuổi theo `t` của thiết bị (xem lucTrangThai).
   */
  trangThaiGiuLai: boolean;
  sttCuoi: { boot: number; stt: number } | null;
};

export type LenhDangCho = {
  id: string;
  cua: string;
  lenh: TenLenhV2;
  guiLuc: number;
};
export type KetQuaLenh = {
  id: string;
  lenh: TenLenhV2;
  ok: boolean;
  /** Câu cho người đọc (server đã dịch mã lydo bằng nhanLyDo). */
  lydo: string;
  luc: number;
  /** Mã lydo v2 thiết bị trả (đã kiểm chữ ký) — để hiện kèm dạng mã; null/không có = lệnh chưa tới cửa. */
  ma?: string | null;
};
export type TinSai = {
  topic: string;
  noiDung: string;
  loi: string;
  nhanLuc: number;
};

export type Kho = {
  cua: Record<string, Cua>;
  nhatKy: DongNhatKy[]; // mới nhất trước
  tinSai: TinSai[];
  lenhCho: Record<string, LenhDangCho>;
  ketQua: Record<string, KetQuaLenh>; // theo cửa: kết quả lệnh gần nhất
};

export type Viec =
  | {
      loai: "tin";
      topic: string;
      noiDung: string;
      nhanLuc: number;
      /** Bản broker cất (retained) gửi lúc server đăng ký — server báo qua SSE (cong-mqtt.ts `giuLai`). */
      giuLai?: boolean;
    }
  | { loai: "gui_lenh"; id: string; cua: string; lenh: TenLenhV2; luc: number }
  | { loai: "het_gio"; id: string; luc: number }
  | { loai: "xoa_lich_su" }
  | { loai: "nap_lich_su"; tin: TinLichSu[] };

/** Một tin máy ghi đã cất (may-chu/so-ghi.ts) — phát lại y như tin vừa nhận từ broker. */
export type TinLichSu = { topic: string; noiDung: string; nhanLuc: number };

export const khoRong = (): Kho => ({
  cua: {},
  nhatKy: [],
  tinSai: [],
  lenhCho: {},
  ketQua: {},
});

/** Giây Unix dùng để xếp hàng: giờ xảy ra (t) nếu có, không thì giờ dashboard nhận. */
export function thoiDiem(d: DongNhatKy): number {
  return d.loai === "thieu" ? d.thoiDiem : (d.tin.t ?? d.nhanLuc / 1000);
}

function sapXep(a: DongNhatKy, b: DongNhatKy): number {
  const lech = thoiDiem(b) - thoiDiem(a);
  if (lech !== 0) return lech;
  // cùng giây: chỗ thiếu đứng sau (cũ hơn) sự kiện làm lộ nó; còn lại theo stt giảm dần
  if (a.loai !== b.loai) return a.loai === "thieu" ? 1 : -1;
  return (
    (b.loai === "su_kien" ? b.tin.stt : 0) -
    (a.loai === "su_kien" ? a.tin.stt : 0)
  );
}

const cuaMoi = (ten: string): Cua => ({
  ten,
  ketNoi: null,
  ketNoiLuc: null,
  trangThai: null,
  trangThaiLuc: null,
  trangThaiGiuLai: false,
  sttCuoi: null,
});

function voiCua(kho: Kho, ten: string, sua: (c: Cua) => Partial<Cua>): Kho {
  const cu = kho.cua[ten] ?? cuaMoi(ten);
  return { ...kho, cua: { ...kho.cua, [ten]: { ...cu, ...sua(cu) } } };
}

function ghiTinSai(
  kho: Kho,
  topic: string,
  noiDung: string,
  loi: string,
  nhanLuc: number,
): Kho {
  return {
    ...kho,
    tinSai: [{ topic, noiDung, loi, nhanLuc }, ...kho.tinSai].slice(
      0,
      TIN_SAI_TOI_DA,
    ),
  };
}

function docJson(noiDung: string): unknown {
  try {
    return JSON.parse(noiDung);
  } catch {
    return undefined;
  }
}

function loiZod(e: {
  issues: { path: (string | number)[]; message: string }[];
}): string {
  return e.issues
    .map((i) => `${i.path.join(".") || "(gốc)"}: ${i.message}`)
    .join("; ");
}

// Bản canhbao tới ngay sau bản nhatky; quá khoảng này mà trùng (boot, stt) là một "đời" khác của bộ đếm
const CUA_SO_TRUNG_MS = 60_000;
// Bản GỬI LẠI (gui_lai, firmware nop-2.3) có thể tới rất muộn sau tin gốc (nối lại sau khi mất mạng lâu).
// Server đã bỏ bản trùng (cong-mqtt.ts); ở đây chỉ phòng hờ, cùng cửa sổ với server.
const CUA_SO_GUI_LAI_MS = 24 * 3600_000;
const CUA_SO_GUI_LAI_KHONG_GIO_MS = 15 * 60_000;

/** Bỏ `stt` khỏi các dòng "thiếu tin" của (cửa, boot): bản gửi lại tới muộn lấp đúng chỗ đó. */
function lapChoThieu(
  nhatKy: DongNhatKy[],
  cua: string,
  boot: number,
  stt: number,
): DongNhatKy[] {
  return nhatKy.flatMap((d): DongNhatKy[] => {
    if (
      d.loai !== "thieu" ||
      d.cua !== cua ||
      d.boot !== boot ||
      stt < d.tu ||
      stt > d.den
    )
      return [d];
    const con: DongThieuTin[] = [];
    if (d.tu <= stt - 1)
      con.push({
        ...d,
        den: stt - 1,
        khoa: `${cua}/${boot}/thieu-${d.tu}@${d.nhanLuc}`,
      });
    if (stt + 1 <= d.den)
      con.push({
        ...d,
        tu: stt + 1,
        khoa: `${cua}/${boot}/thieu-${stt + 1}@${d.nhanLuc}`,
      });
    return con;
  });
}

function nhanSuKien(
  kho: Kho,
  cua: string,
  kenh: "nhatky" | "canhbao",
  tin: SuKien,
  nhanLuc: number,
): Kho {
  // (boot, stt) KHÔNG đủ để nhận ra tin trùng: số boot nằm trong NVS, mà Velxio xóa flash mỗi lần
  // Run, thay ESP32 hay thiết bị giả cũng đếm lại từ 1. Trùng thật = cùng khóa + cùng nội dung + tới sát nhau.
  // Bản gửi lại (gui_lai) so nội dung trừ cờ đó, với cửa sổ rộng hơn (xem CUA_SO_GUI_LAI_MS).
  const noiDung = noiDungSoSanh(tin);
  const guiLai = tin.gui_lai === true;
  const cuaSo = !guiLai
    ? CUA_SO_TRUNG_MS
    : tin.t === null
      ? CUA_SO_GUI_LAI_KHONG_GIO_MS
      : CUA_SO_GUI_LAI_MS;
  const daCo = kho.nhatKy.find(
    (d): d is DongSuKien =>
      d.loai === "su_kien" &&
      d.cua === cua &&
      d.tin.boot === tin.boot &&
      d.tin.stt === tin.stt &&
      Math.abs(d.nhanLuc - nhanLuc) <
        (d.tin.gui_lai === true
          ? Math.max(cuaSo, CUA_SO_GUI_LAI_KHONG_GIO_MS)
          : cuaSo) &&
      noiDungSoSanh(d.tin) === noiDung,
  );
  if (daCo) {
    // canhbao là bản sao của nhatky -> chỉ bật cờ, không thêm dòng
    if (kenh === "canhbao" && !daCo.canhBao)
      return {
        ...kho,
        nhatKy: kho.nhatKy.map((d) =>
          d === daCo ? { ...daCo, canhBao: true } : d,
        ),
      };
    return kho;
  }

  const khoa = `${cua}/${tin.boot}/${tin.stt}@${nhanLuc}`;
  const moi: DongNhatKy[] = [
    { loai: "su_kien", khoa, cua, tin, nhanLuc, canhBao: kenh === "canhbao" },
  ];
  let ketQua = kho;
  const truocGuiLai = kho.cua[cua]?.sttCuoi;
  if (
    kenh === "nhatky" &&
    guiLai &&
    truocGuiLai &&
    truocGuiLai.boot === tin.boot &&
    tin.stt <= truocGuiLai.stt
  ) {
    // Bản gửi lại tới SAU một tin mới hơn (đã báo "thiếu"): thêm sự kiện, lấp chỗ thiếu, mốc stt giữ nguyên
    const nhatKy = [...moi, ...lapChoThieu(kho.nhatKy, cua, tin.boot, tin.stt)]
      .sort(sapXep)
      .slice(0, NHAT_KY_TOI_DA);
    return { ...kho, nhatKy };
  }
  if (kenh === "nhatky") {
    const truoc = kho.cua[cua]?.sttCuoi;
    // Chỉ kết luận "thiếu" trong CÙNG một lần khởi động mà dashboard đã thấy tin trước đó.
    // stt đi lùi trong cùng boot = bộ đếm bị xóa (flash bị xóa) -> coi như dãy mới, không báo gì.
    if (truoc && truoc.boot === tin.boot && tin.stt > truoc.stt + 1) {
      moi.push({
        loai: "thieu",
        khoa: `${cua}/${tin.boot}/thieu-${truoc.stt + 1}@${nhanLuc}`,
        cua,
        boot: tin.boot,
        tu: truoc.stt + 1,
        den: tin.stt - 1,
        nhanLuc,
        thoiDiem: tin.t ?? nhanLuc / 1000,
      });
    }
    // Một thiết bị gửi tin theo đúng thứ tự (hàng đợi FIFO) -> tin mới nhất luôn là mốc
    ketQua = voiCua(ketQua, cua, () => ({
      sttCuoi: { boot: tin.boot, stt: tin.stt },
    }));
  } else {
    ketQua = voiCua(ketQua, cua, () => ({}));
  }
  const nhatKy = [...moi, ...ketQua.nhatKy]
    .sort(sapXep)
    .slice(0, NHAT_KY_TOI_DA);
  return { ...ketQua, nhatKy };
}

function nhanPhanHoi(kho: Kho, cua: string, ph: PhanHoi, nhanLuc: number): Kho {
  const cho = kho.lenhCho[ph.id];
  if (!cho || cho.cua !== cua) return kho; // lệnh của dashboard khác / của nghe.py -> không phải việc mình
  const { [ph.id]: _bo, ...conLai } = kho.lenhCho;
  return {
    ...kho,
    lenhCho: conLai,
    ketQua: {
      ...kho.ketQua,
      [cua]: {
        id: ph.id,
        lenh: cho.lenh,
        ok: ph.ok,
        lydo: ph.lydo,
        luc: nhanLuc,
      },
    },
  };
}

export function xuLy(kho: Kho, viec: Viec): Kho {
  switch (viec.loai) {
    case "xoa_lich_su": {
      // sttCuoi về null để không báo "thiếu tin" oan sau khi xóa
      const cua = Object.fromEntries(
        Object.entries(kho.cua).map(([k, c]) => [k, { ...c, sttCuoi: null }]),
      );
      return { ...kho, cua, nhatKy: [], tinSai: [] };
    }
    case "nap_lich_su": {
      // Lịch sử của máy ghi thay hẳn bản trong trình duyệt. Phát lại theo thứ tự nhận qua đúng
      // đường của tin sống -> gộp cảnh báo, báo thiếu tin y hệt. sttCuoi về null như lúc xóa.
      const cua = Object.fromEntries(
        Object.entries(kho.cua).map(([k, c]) => [k, { ...c, sttCuoi: null }]),
      );
      return viec.tin.reduce(
        (k, t) => nhanTin(k, t.topic, t.noiDung, t.nhanLuc),
        { ...kho, cua, nhatKy: [] } as Kho,
      );
    }
    case "gui_lenh":
      return {
        ...kho,
        lenhCho: {
          ...kho.lenhCho,
          [viec.id]: {
            id: viec.id,
            cua: viec.cua,
            lenh: viec.lenh,
            guiLuc: viec.luc,
          },
        },
      };
    case "het_gio": {
      const cho = kho.lenhCho[viec.id];
      if (!cho) return kho; // đã có phản hồi
      const { [viec.id]: _bo, ...conLai } = kho.lenhCho;
      const lydo = "Cửa không trả lời (ESP32 mất mạng?)";
      return {
        ...kho,
        lenhCho: conLai,
        ketQua: {
          ...kho.ketQua,
          [cho.cua]: {
            id: cho.id,
            lenh: cho.lenh,
            ok: false,
            lydo,
            luc: viec.luc,
          },
        },
      };
    }
    case "tin":
      return nhanTin(
        kho,
        viec.topic,
        viec.noiDung,
        viec.nhanLuc,
        viec.giuLai === true,
      );
  }
}

function nhanTin(
  kho: Kho,
  topic: string,
  noiDung: string,
  nhanLuc: number,
  giuLai = false,
): Kho {
  const t = tachTopic(topic);
  if (!t)
    return ghiTinSai(
      kho,
      topic,
      noiDung,
      "topic không đúng dạng khoacua/<nha>/<cua>/<kenh>",
      nhanLuc,
    );

  if (t.kenh === "ketnoi") {
    const kq = KetNoiSchema.safeParse(noiDung);
    if (!kq.success)
      return ghiTinSai(
        kho,
        topic,
        noiDung,
        'phải là "online" hoặc "offline"',
        nhanLuc,
      );
    return voiCua(kho, t.cua, () => ({ ketNoi: kq.data, ketNoiLuc: nhanLuc }));
  }

  const json = docJson(noiDung);
  if (json === undefined)
    return ghiTinSai(kho, topic, noiDung, "không phải JSON", nhanLuc);

  if (t.kenh === "trangthai") {
    const kq = TrangThaiSchema.safeParse(json);
    if (!kq.success)
      return ghiTinSai(kho, topic, noiDung, loiZod(kq.error), nhanLuc);
    return voiCua(kho, t.cua, () => ({
      trangThai: kq.data,
      trangThaiLuc: nhanLuc,
      trangThaiGiuLai: giuLai,
    }));
  }
  if (t.kenh === "phanhoi") {
    const kq = PhanHoiSchema.safeParse(json);
    if (!kq.success)
      return ghiTinSai(kho, topic, noiDung, loiZod(kq.error), nhanLuc);
    return nhanPhanHoi(kho, t.cua, kq.data, nhanLuc);
  }
  const kq = SuKienSchema.safeParse(json);
  if (!kq.success)
    return ghiTinSai(kho, topic, noiDung, loiZod(kq.error), nhanLuc);
  return nhanSuKien(kho, t.cua, t.kenh, kq.data, nhanLuc);
}

// ---------------------------------------------------------------- tra cứu cho giao diện

/**
 * Lúc (ms, theo đồng hồ máy) coi như thiết bị gửi trangthai đang giữ — mốc để tính tuổi nhịp sống và đếm ngược
 * khóa tạm.
 * - Tin SỐNG (thiết bị vừa gửi): lúc server nhận. KHÔNG dùng `t` của thiết bị: đồng hồ ESP32 có thể lệch so với
 *   máy (ESP32 ảo của Velxio chạy chậm ≈ 5 %, sau 30 phút `t` trễ ~100 s) → "còn 0 s" ngay khi vừa khóa, "thiết bị
 *   treo?" giả (HT27). Độ trễ mạng chỉ vài trăm ms, nhỏ hơn nhiều.
 * - Tin GIỮ LẠI (broker cất, gửi lúc server vừa đăng ký): lúc nhận là lúc server khởi động, tin có thể cũ cả ngày
 *   → dùng `t` (NTP lúc thiết bị gửi) nếu có, nhưng không muộn hơn lúc nhận.
 */
export function lucTrangThai(c: Cua | undefined): number | null {
  if (!c?.trangThai) return null;
  const nhan = c.trangThaiLuc;
  const t = c.trangThai.t;
  if (c.trangThaiGiuLai && t !== null)
    return nhan !== null ? Math.min(t * 1000, nhan) : t * 1000;
  return nhan ?? (t !== null ? t * 1000 : null);
}

/**
 * Số giây khóa tạm còn lại của một cửa lúc `bayGioMs`, hoặc null nếu không khóa tạm.
 * Thiết bị v2 gửi `con_lai` trong trangthai (bậc tăng dần 30 s → 60 s → 5 phút): trừ đi thời gian đã trôi từ
 * mốc của lucTrangThai (tin sống: lúc server nhận — không dính đồng hồ lệch của thiết bị). Thiết bị v1 (Bài 5)
 * không có `con_lai`: tính từ giờ sự kiện khoa_tam + 30 s như bản cũ.
 */
export function conLaiKhoaTam(
  kho: Kho,
  cua: string,
  bayGioMs: number,
): number | null {
  const c = kho.cua[cua];
  const tt = c?.trangThai;
  if (!tt || tt.che_do !== "khoa_tam") return null;
  const luc = lucTrangThai(c);
  if (tt.con_lai !== undefined && luc !== null)
    return Math.max(
      0,
      Math.ceil(tt.con_lai - Math.max(0, bayGioMs - luc) / 1000), // trôi < 0 khi đồng hồ giao diện chậm hơn lúc nhận
    );
  const batDau = lucBatDauKhoaTam(kho, cua);
  return batDau === null
    ? null
    : Math.max(
        0,
        Math.ceil(batDau + THOI_GIAN_KHOA_TAM_GIAY - bayGioMs / 1000),
      );
}

/** Thời điểm (giây) bắt đầu khóa tạm hiện tại của một cửa, từ sự kiện khoa_tam cùng boot. */
export function lucBatDauKhoaTam(kho: Kho, cua: string): number | null {
  const tt = kho.cua[cua]?.trangThai;
  if (!tt || tt.che_do !== "khoa_tam") return null;
  const d = kho.nhatKy.find(
    (x): x is DongSuKien =>
      x.loai === "su_kien" &&
      x.cua === cua &&
      x.tin.boot === tt.boot &&
      x.tin.su_kien === "khoa_tam",
  );
  return d ? thoiDiem(d) : null;
}
