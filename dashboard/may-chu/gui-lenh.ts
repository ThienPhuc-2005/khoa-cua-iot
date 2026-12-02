// Server ký và gửi lệnh v2 theo đúng "Luật phía server" trong khoa-cua/mqtt/README.md:
//
// 1. Một lệnh đang chờ cho mỗi cửa, chờ phanhoi tối đa CHO_PHAN_HOI_MS (10 s).
// 2. Mỗi nonce ký tối đa một lệnh, nhớ CẢ TẬP (nhoNonceDaKy). Nonce lấy từ trangthai mới nhất (hoặc
//    nonce_moi của phanhoi cho chính lệnh đang chờ).
// 3. Chỉ phanhoi ĐÃ qua kiemPhanHoi VÀ mang id lệnh đang chờ mới đưa nonce_moi vào sổ.
// 4. Kết luận bằng ketLuanPhanHoi; KHÔNG BAO GIỜ tự ký lại (kể cả `chet`) — mỗi lệnh do người bấm.
// 5. phanhoi hợp lệ của lệnh đã hết giờ chờ (trong NHO_LENH_HET_GIO_MS = 120 s) → cảnh báo "lệnh bị trễ".
// 6. Không retain. 7. Đồng hồ đơn điệu (performance.now). 8. 100 s đầu sau khi khởi động không ký.
// 9. Nonce đã thấy ≥ 100 s mà thiết bị vẫn đưa ra → báo động. 10. Chỉ một tiến trình ký (giuQuyenKy).
// Thiết bị v1 (trangthai không có nonce) → từ chối "thiết bị không hỗ trợ v2", không gửi lệnh không ký.
//
// Không đụng mạng / file trực tiếp: bên gọi truyền hàm gửi, đồng hồ, hẹn giờ — test chạy được với broker
// giả (tests/gui-lenh.test.ts).
import {
  CHO_PHAN_HOI_MS,
  LENH_V2,
  NHAN_LENH,
  NHO_LENH_HET_GIO_MS,
  NHO_NONCE_TOI_DA,
  THAM_SO_LENH,
  TUOI_NONCE_SERVER_GIAY,
  nhanLyDo,
  topicLenh,
  type LenhV2,
  type PhanHoiV2,
  type TenLenhV2,
} from "../src/lib/hop-dong.ts";
import type { TinHopLe } from "./cong-mqtt.ts";
import {
  NHAN_KET_LUAN,
  ketLuanPhanHoi,
  kiemPhanHoi,
  nhoNonceDaKy,
  taoLenh,
  type ChoKy,
  type KetLuan,
  type LenhCanTao,
  type NhoNonceDaKy,
  type QuyenKy,
} from "./ky-lenh.ts";

export type TrangThaiLenh =
  "dang_cho" | Exclude<KetLuan, "nghi_gia"> | "het_gio" | "loi_gui";

export type KetQuaLenh = {
  id: string;
  cua: string;
  lenh: TenLenhV2;
  thamSo: Record<string, unknown>;
  nguoiGui: string;
  guiLuc: number; // ms, giờ thật (để hiển thị / lưu)
  trangThai: TrangThaiLenh;
  /** Mã lydo thiết bị trả (đã kiểm chữ ký), hoặc null. */
  lydo: string | null;
  /** Câu tiếng Việt cho người dùng. */
  nhan: string;
  xongLuc: number | null;
  /** Số phanhoi `nghi_gia` (tin khác mang trùng id) đã nhận cho lệnh này. */
  nghiGia: number;
  /** phanhoi tới SAU khi đã hết giờ chờ (luật 5). */
  tre: { lydo: string; sauGiay: number } | null;
};

/** Lý do không ký / không gửi được (chưa có lệnh nào đi ra broker). */
export type MaTuChoi =
  | "khong_co_cua"
  | "lenh_khong_co"
  | "sai_tham_so"
  | "may_khac_dang_ky"
  | "mat_quyen_ky"
  | "mat_broker"
  | "cua_offline"
  | "chua_co_trang_thai"
  | "khong_ho_tro_v2"
  | "dang_cho"
  | "loi_khoa"
  | Exclude<ChoKy, "duoc">;

export const NHAN_TU_CHOI: Record<MaTuChoi, string> = {
  khong_co_cua: "Không có cửa này trong cấu hình",
  lenh_khong_co: "Không có lệnh này",
  sai_tham_so: "Tham số lệnh không hợp lệ",
  may_khac_dang_ky:
    "Đã có server khác đang ký lệnh trên máy này (luật 10) — tắt server kia trước",
  mat_quyen_ky:
    "Server mất quyền ký (file khóa ký đã thuộc tiến trình khác) — khởi động lại server",
  mat_broker: "Server chưa nối broker — chưa gửi lệnh được",
  cua_offline: "Cửa đang offline — lệnh sẽ không tới",
  chua_co_trang_thai: "Chưa nhận được trạng thái của cửa — chưa có nonce để ký",
  khong_ho_tro_v2:
    "Thiết bị không hỗ trợ giao thức v2 (trangthai không có nonce) — server không gửi lệnh không ký",
  dang_cho: "Cửa đang có một lệnh chờ phản hồi — đợi xong rồi bấm lại",
  loi_khoa: "Server không đọc được khóa ký (bi-mat/khoa-hmac.txt)",
  vua_khoi_dong:
    "Server vừa khởi động — chờ hết 100 s mới ký lệnh (luật 8: lệnh tiến trình cũ ký có thể còn sống)",
  da_ky:
    "Nonce hiện tại đã ký một lệnh — chờ thiết bị đổi nonce (tối đa 60 s) rồi bấm lại",
  chua_thay: "Chưa thấy nonce này qua trangthai — chờ trạng thái mới",
  qua_tuoi:
    "Nonce của thiết bị đã quá 100 s — thiết bị không đổi nonce theo nhịp? Chờ trạng thái mới",
};

export type MucCanhBao = "thong_tin" | "canh_bao";
export type CanhBaoBaoMat = {
  loai:
    | "nonce_qua_tuoi"
    | "trangthai_phat_lai"
    | "phanhoi_sai_dinh_dang"
    | "phanhoi_ky_sai"
    | "nghi_gia"
    | "lenh_chet"
    | "lenh_tre"
    | "phat_lai_bi_chan"
    | "phanhoi_id_la"
    | "lenh_la"
    | "lenh_lap_lai";
  muc: MucCanhBao;
  cua: string;
  nhan: string;
  chiTiet: Record<string, unknown>;
  luc: number; // ms giờ thật
};

export type KetQuaGui =
  | { ok: true; ketQua: KetQuaLenh; xong: Promise<KetQuaLenh> }
  | {
      ok: false;
      ma: MaTuChoi;
      nhan: string;
      chiTiet?: Record<string, unknown>;
    };

type DangCho = {
  lenh: LenhV2;
  kq: KetQuaLenh;
  guiDongHo: number;
  huyHen: () => void;
  xong: (k: KetQuaLenh) => void;
};

type TrangThaiCua = {
  nho: NhoNonceDaKy;
  nonce?: string;
  /** null = chưa có trangthai nào. */
  laV2: boolean | null;
  ketNoi: "online" | "offline" | null;
  dangCho?: DangCho;
  /** Lệnh đã hết giờ chờ (luật 5): id → lúc hết giờ (đồng hồ đơn điệu) + kết quả. */
  hetGio: Map<string, { luc: number; guiDongHo: number; kq: KetQuaLenh }>;
  /** Lệnh đã đóng gần đây — để nhận ra phanhoi của lệnh bị phát lại. */
  daDong: Map<string, KetQuaLenh>;
  daBaoQuaTuoi: Set<string>;
};

const NHO_DA_DONG_TOI_DA = 64;
const NHO_DA_GUI_TOI_DA = 512;

export type BoLenh = ReturnType<typeof taoBoLenh>;

export function taoBoLenh({
  nha,
  coCua,
  kCua,
  quyenKy,
  dangNoi,
  gui,
  dongHo = () => performance.now(),
  gioThat = Date.now,
  hen = (f, ms) => {
    const t = setTimeout(f, ms);
    return () => clearTimeout(t);
  },
  baoDong = () => {},
  capNhat = () => {},
}: {
  nha: string;
  coCua: (id: string) => boolean;
  /** K_cua của một cửa (đọc K_goc mỗi lần — ném lỗi nếu thiếu file). */
  kCua: (cua: string) => Buffer;
  quyenKy: QuyenKy;
  dangNoi: () => boolean;
  /** Publish QoS 1, KHÔNG retain; trả khi broker PUBACK. */
  gui: (topic: string, noiDung: string) => Promise<void>;
  dongHo?: () => number;
  gioThat?: () => number;
  hen?: (f: () => void, ms: number) => () => void;
  baoDong?: (c: CanhBaoBaoMat) => void;
  /** Mỗi lần một lệnh đổi trạng thái (gửi đi, kết luận, hết giờ, phanhoi trễ). */
  capNhat?: (k: KetQuaLenh) => void;
}) {
  const lucKhoiDong = dongHo(); // luật 8: lúc TẠO bộ lệnh, không phải 0
  const cua = new Map<string, TrangThaiCua>();
  /** id lệnh server đã gửi → số lần thấy nó dội lại trên broker. */
  const daGui = new Map<string, number>();

  const layCua = (id: string): TrangThaiCua => {
    let c = cua.get(id);
    if (!c)
      cua.set(
        id,
        (c = {
          nho: nhoNonceDaKy(lucKhoiDong),
          laV2: null,
          ketNoi: null,
          hetGio: new Map(),
          daDong: new Map(),
          daBaoQuaTuoi: new Set(),
        }),
      );
    return c;
  };

  const canhBao = (
    loai: CanhBaoBaoMat["loai"],
    muc: MucCanhBao,
    id: string,
    nhan: string,
    chiTiet: Record<string, unknown> = {},
  ) => baoDong({ loai, muc, cua: id, nhan, chiTiet, luc: gioThat() });

  /** Ghi nhận nonce vừa thấy (luật 9). `giuLai`: bản broker cất, gửi lại vì server vừa subscribe. */
  function thayNonce(
    id: string,
    c: TrangThaiCua,
    nonce: string,
    giuLai: boolean,
  ) {
    const t = dongHo();
    const r = c.nho.thay(nonce, t);
    // Nếu cửa đang giữ một nonce KHÁC còn sạch (chưa ký, chưa quá tuổi), KHÔNG để trangthai cũ /
    // phát lại mang nonce đã ký hoặc đã quá tuổi ghi đè làm tắc việc ký lệnh.
    const nonceDangCoSach =
      c.nonce !== undefined &&
      c.nonce !== nonce &&
      !c.nho.daKy(c.nonce) &&
      c.nho.choKy(c.nonce, t) !== "qua_tuoi";
    const biCuHoacDaKy = r === "qua_tuoi" || c.nho.daKy(nonce);
    if (!(biCuHoacDaKy && nonceDangCoSach)) c.nonce = nonce;
    // Bản giữ lại broker gửi lại lúc server nối lại không phải thiết bị vừa nói: không báo động
    if (r === "qua_tuoi" && !giuLai && !c.daBaoQuaTuoi.has(nonce)) {
      c.daBaoQuaTuoi.add(nonce);
      while (c.daBaoQuaTuoi.size > NHO_NONCE_TOI_DA)
        c.daBaoQuaTuoi.delete(c.daBaoQuaTuoi.values().next().value as string);
      canhBao(
        "nonce_qua_tuoi",
        "canh_bao",
        id,
        "Thiết bị không đổi nonce theo nhịp (lỗi firmware), hoặc trangthai cũ bị phát lại",
        { nonce },
      );
    } else if (
      c.nho.daKy(nonce) &&
      nonceDangCoSach &&
      !giuLai &&
      !c.daBaoQuaTuoi.has(nonce)
    ) {
      c.daBaoQuaTuoi.add(nonce);
      while (c.daBaoQuaTuoi.size > NHO_NONCE_TOI_DA)
        c.daBaoQuaTuoi.delete(c.daBaoQuaTuoi.values().next().value as string);
      canhBao(
        "trangthai_phat_lai",
        "canh_bao",
        id,
        "Nhận trangthai mang nonce đã ký trước đó — nghi phát lại bản cũ, giữ nguyên nonce hiện tại",
        { nonce },
      );
    }
  }

  const conLaiKhoiDongGiay = () =>
    Math.max(
      0,
      Math.ceil(TUOI_NONCE_SERVER_GIAY - (dongHo() - lucKhoiDong) / 1000),
    );

  function dong(c: TrangThaiCua, kq: KetQuaLenh) {
    const dc = c.dangCho;
    if (!dc || dc.kq !== kq) return;
    dc.huyHen();
    c.dangCho = undefined;
    kq.xongLuc = gioThat();
    c.daDong.set(kq.id, kq);
    while (c.daDong.size > NHO_DA_DONG_TOI_DA)
      c.daDong.delete(c.daDong.keys().next().value as string);
    capNhat({ ...kq });
    dc.xong({ ...kq });
  }

  function hetGioCho(id: string, xid: string) {
    const c = layCua(id);
    const dc = c.dangCho;
    if (!dc || dc.kq.id !== xid) return;
    const kq = dc.kq;
    kq.trangThai = "het_gio";
    kq.nhan =
      "Cửa không trả lời trong 10 s (mất mạng? lệnh bị giữ?)" +
      (kq.nghiGia > 0
        ? ` — kèm ${kq.nghiGia} phản hồi lạ mang trùng id (nghi có tin giả)`
        : "");
    c.hetGio.set(xid, { luc: dongHo(), guiDongHo: dc.guiDongHo, kq });
    dong(c, kq);
  }

  function donHetGio(c: TrangThaiCua) {
    const t = dongHo();
    for (const [k, v] of c.hetGio)
      if (t - v.luc >= NHO_LENH_HET_GIO_MS) c.hetGio.delete(k);
  }

  // ------------------------------------------------------------------ nhận tin từ broker
  function nhanPhanHoi(
    id: string,
    json: unknown,
  ): "hop_le" | "ky_sai" | "sai_dinh_dang" | "v1" | "loi_khoa" {
    const c = layCua(id);
    let k: Buffer;
    try {
      k = kCua(id);
    } catch {
      return "loi_khoa";
    }
    const kq = kiemPhanHoi(k, nha, id, json);
    if (kq.loai === "sai_dinh_dang") {
      const laV1 =
        typeof json === "object" &&
        json !== null &&
        !("nonce_moi" in json) &&
        !("ky" in json);
      if (laV1 && c.laV2 !== true) return "v1"; // thiết bị v1 trả lời lệnh v1 của công cụ khác (nghe.py)
      canhBao(
        "phanhoi_sai_dinh_dang",
        "canh_bao",
        id,
        "phanhoi sai định dạng v2 — bỏ, không tin",
        { loi: kq.loi },
      );
      return "sai_dinh_dang";
    }
    if (kq.loai === "ky_sai") {
      canhBao(
        "phanhoi_ky_sai",
        "canh_bao",
        id,
        "phanhoi có chữ ký sai — phanhoi giả hoặc thiết bị nạp sai khóa; bỏ, không tin",
        { id: (json as { id?: unknown })?.id ?? null },
      );
      return "ky_sai";
    }
    const ph: PhanHoiV2 = kq.phanHoi;
    const dc = c.dangCho;
    if (dc && ph.id === dc.kq.id) {
      // Luật 3: chỉ phanhoi của lệnh đang chờ mới đưa nonce_moi vào sổ
      thayNonce(id, c, ph.nonce_moi, false);
      const kl = ketLuanPhanHoi(ph);
      if (kl === "nghi_gia") {
        dc.kq.nghiGia += 1;
        canhBao(
          "nghi_gia",
          "canh_bao",
          id,
          `${NHAN_KET_LUAN.nghi_gia} (${nhanLyDo(ph.lydo)})`,
          { id: ph.id, lydo: ph.lydo },
        );
        capNhat({ ...dc.kq });
        return "hop_le";
      }
      dc.kq.trangThai = kl;
      dc.kq.lydo = ph.lydo;
      dc.kq.nhan =
        kl === "xong"
          ? nhanLyDo(ph.lydo)
          : kl === "khong_lam"
            ? `${NHAN_KET_LUAN.khong_lam}: ${nhanLyDo(ph.lydo)}`
            : NHAN_KET_LUAN.chet;
      if (kl === "chet")
        canhBao("lenh_chet", "thong_tin", id, NHAN_KET_LUAN.chet, {
          id: ph.id,
          lenh: dc.kq.lenh,
        });
      dong(c, dc.kq);
      return "hop_le";
    }
    // id lạ / lệnh đã đóng / đã hết giờ chờ: KHÔNG lấy nonce_moi (luật 3)
    donHetGio(c);
    const tre = c.hetGio.get(ph.id);
    if (tre) {
      const kl = ketLuanPhanHoi(ph);
      const sauGiay = Math.round((dongHo() - tre.guiDongHo) / 1000);
      canhBao(
        "lenh_tre",
        "canh_bao",
        id,
        `Lệnh "${NHAN_LENH[tre.kq.lenh]}" bị trễ ${sauGiay} giây (${nhanLyDo(ph.lydo)}) — nghi có kẻ giữ tin`,
        { id: ph.id, lydo: ph.lydo, sauGiay, ketLuan: kl },
      );
      if (kl !== "nghi_gia") {
        c.hetGio.delete(ph.id); // mỗi id cảnh báo một lần
        tre.kq.tre = { lydo: ph.lydo, sauGiay };
        capNhat({ ...tre.kq });
      }
      return "hop_le";
    }
    const daDong = c.daDong.get(ph.id);
    if (daDong) {
      if (ph.lydo === "nonce_cu")
        canhBao(
          "phat_lai_bi_chan",
          "canh_bao",
          id,
          `Lệnh "${NHAN_LENH[daDong.lenh]}" đã xong bị gửi lại lên broker — thiết bị đã chặn (nonce_cu)`,
          { id: ph.id, lenh: daDong.lenh },
        );
      else
        canhBao(
          "phanhoi_id_la",
          "canh_bao",
          id,
          `Thêm một phanhoi cho lệnh đã đóng (${nhanLyDo(ph.lydo)}) — có tin khác mang trùng id`,
          { id: ph.id, lydo: ph.lydo },
        );
      return "hop_le";
    }
    canhBao(
      "phanhoi_id_la",
      "canh_bao",
      id,
      `Thiết bị trả lời một lệnh không do server gửi: ${nhanLyDo(ph.lydo)}`,
      { id: ph.id, lydo: ph.lydo },
    );
    return "hop_le";
  }

  function nhanLenhTrenBroker(id: string, json: unknown) {
    const xid =
      typeof json === "object" && json !== null && "id" in json
        ? String((json as { id: unknown }).id).slice(0, 40)
        : "";
    const lan = daGui.get(xid);
    if (lan !== undefined) {
      daGui.set(xid, lan + 1);
      if (lan >= 1)
        canhBao(
          "lenh_lap_lai",
          "canh_bao",
          id,
          "Một lệnh server đã gửi xuất hiện lại trên broker — có người phát lại",
          { id: xid },
        );
      return;
    }
    canhBao(
      "lenh_la",
      "canh_bao",
      id,
      "Có lệnh không do server này gửi trên broker (ai đó có quyền ghi lenh)",
      {
        id: xid || null,
        lenh:
          typeof json === "object" && json !== null && "lenh" in json
            ? String((json as { lenh: unknown }).lenh).slice(0, 30)
            : null,
      },
    );
  }

  /** Đưa mọi tin hợp lệ từ cong-mqtt vào đây. Với phanhoi, trả kết quả kiểm (để máy ghi lưu). */
  function nhanTin(t: TinHopLe): string | undefined {
    const c = layCua(t.cua);
    switch (t.kenh) {
      case "ketnoi":
        c.ketNoi = t.gt;
        return;
      case "trangthai":
        if (t.gt.nonce !== undefined) {
          c.laV2 = true;
          thayNonce(t.cua, c, t.gt.nonce, t.giuLai);
        } else {
          c.laV2 = false;
          c.nonce = undefined;
        }
        return;
      case "phanhoi":
        return nhanPhanHoi(t.cua, t.json);
      case "lenh":
        nhanLenhTrenBroker(t.cua, t.json);
        return;
      default:
        return;
    }
  }

  // ------------------------------------------------------------------ gửi lệnh
  function tuChoi(ma: MaTuChoi, chiTiet?: Record<string, unknown>): KetQuaGui {
    return { ok: false, ma, nhan: NHAN_TU_CHOI[ma], chiTiet };
  }

  /**
   * Người dùng bấm một lệnh. Kiểm đủ luật rồi mới ký; ký xong ghi sổ NGAY, rồi publish. Trả `xong` =
   * promise kết luận cuối (xong / khong_lam / chet / het_gio / loi_gui), không bao giờ tự thử lại.
   */
  async function guiLenh(
    yc: { cua: string; lenh: string; thamso?: Record<string, unknown> },
    nguoiGui: string,
  ): Promise<KetQuaGui> {
    const id = yc.cua;
    if (!coCua(id)) return tuChoi("khong_co_cua");
    if (!(LENH_V2 as readonly string[]).includes(yc.lenh))
      return tuChoi("lenh_khong_co");
    const lenh = yc.lenh as TenLenhV2;
    const thamSo = { ...(yc.thamso ?? {}) };
    const duoc = THAM_SO_LENH[lenh] as readonly string[];
    const la = Object.keys(thamSo).filter((k) => !duoc.includes(k));
    if (la.length > 0)
      return tuChoi("sai_tham_so", { thua: la, can: [...duoc] });

    if (quyenKy.loai !== "duoc")
      return tuChoi("may_khac_dang_ky", { pid: quyenKy.pid });
    if (!dangNoi()) return tuChoi("mat_broker");
    const c = layCua(id);
    if (c.ketNoi === "offline") return tuChoi("cua_offline");
    if (c.laV2 === null || (c.laV2 && c.nonce === undefined))
      return tuChoi("chua_co_trang_thai");
    if (!c.laV2) return tuChoi("khong_ho_tro_v2");
    if (c.dangCho) return tuChoi("dang_cho", { id: c.dangCho.kq.id });
    const nonce = c.nonce as string;
    const bayGio = dongHo();
    const cho = c.nho.choKy(nonce, bayGio);
    if (cho !== "duoc")
      return tuChoi(
        cho,
        cho === "vua_khoi_dong" ? { conLaiGiay: conLaiKhoiDongGiay() } : {},
      );
    // Luật 10: hỏi quyền ký NGAY TRƯỚC khi ký
    if (!quyenKy.conGiu()) return tuChoi("mat_quyen_ky");
    let k: Buffer;
    try {
      k = kCua(id);
    } catch {
      return tuChoi("loi_khoa");
    }
    let X: LenhV2;
    try {
      X = taoLenh(k, nha, id, { ...thamSo, lenh, nonce } as LenhCanTao);
    } catch (e) {
      return tuChoi("sai_tham_so", { loi: (e as Error).message });
    }
    c.nho.ghi(X.nonce, bayGio); // luật 2: ghi ngay sau khi ký, trước khi gửi

    const kq: KetQuaLenh = {
      id: X.id,
      cua: id,
      lenh,
      thamSo: Object.fromEntries(
        duoc.map((t) => [t, (X as Record<string, unknown>)[t]]),
      ),
      nguoiGui,
      guiLuc: gioThat(),
      trangThai: "dang_cho",
      lydo: null,
      nhan: "Đang chờ cửa trả lời…",
      xongLuc: null,
      nghiGia: 0,
      tre: null,
    };
    let xongFn: (k: KetQuaLenh) => void = () => {};
    const xong = new Promise<KetQuaLenh>((r) => (xongFn = r));
    c.dangCho = {
      lenh: X,
      kq,
      guiDongHo: bayGio,
      huyHen: hen(() => hetGioCho(id, X.id), CHO_PHAN_HOI_MS),
      xong: xongFn,
    };
    daGui.set(X.id, 0);
    while (daGui.size > NHO_DA_GUI_TOI_DA)
      daGui.delete(daGui.keys().next().value as string);
    capNhat({ ...kq });

    try {
      await gui(topicLenh(nha, id), JSON.stringify(X));
    } catch (e) {
      // Nonce đã ghi là "đã ký" — đúng: không biết tin có tới broker hay chưa, không ký lại trên nonce đó.
      // gui() đã bỏ tin khỏi hàng của mqtt.js (cong-mqtt.ts) nên nó không tự gửi lại khi nối lại; nhưng tin
      // có thể ĐÃ tới broker (chỉ mất PUBACK) → nói rõ "chưa chắc", và nhớ như lệnh hết giờ để phanhoi tới
      // sau vẫn được báo kèm kết quả thật (luật 5) thay vì thành "phanhoi cho lệnh đã đóng".
      if (c.dangCho?.kq === kq) {
        kq.trangThai = "loi_gui";
        kq.nhan = `Broker không xác nhận lệnh (${(e as Error).message}) — chưa chắc lệnh đã tới cửa: xem cửa / nhật ký rồi mới bấm lại`;
        c.hetGio.set(kq.id, { luc: dongHo(), guiDongHo: bayGio, kq });
        dong(c, kq);
      }
    }
    return { ok: true, ketQua: { ...kq }, xong };
  }

  return {
    nhanTin,
    gui: guiLenh,
    /** Tóm tắt từng cửa cho giao diện: v1/v2, lệnh đang chờ, có ký được ngay không (và vì sao). */
    trangThai() {
      const bayGio = dongHo();
      return {
        quyenKy:
          quyenKy.loai === "duoc"
            ? quyenKy.conGiu()
              ? "duoc"
              : "mat_quyen_ky"
            : `may_khac_dang_ky (pid ${quyenKy.pid})`,
        conLaiKhoiDongGiay: conLaiKhoiDongGiay(),
        cua: Object.fromEntries(
          [...cua].map(([id, c]) => [
            id,
            {
              laV2: c.laV2,
              ketNoi: c.ketNoi,
              dangCho: c.dangCho ? { ...c.dangCho.kq } : null,
              choKy:
                c.laV2 && c.nonce
                  ? c.dangCho
                    ? "dang_cho"
                    : c.nho.choKy(c.nonce, bayGio)
                  : c.laV2 === false
                    ? "khong_ho_tro_v2"
                    : "chua_co_trang_thai",
            },
          ]),
        ),
      };
    },
    dangCho: () =>
      [...cua.values()]
        .filter((c) => c.dangCho)
        .map((c) => ({ ...(c.dangCho as DangCho).kq })),
    /**
     * Server tắt (hoặc Vite khởi động lại) khi còn lệnh chờ: kết luận het_gio "chưa biết" thay vì bỏ lửng —
     * capNhat ghi lenh_gui + phát SSE "lenh" (trình duyệt mở khóa nút), `xong` của POST /api/lenh trả lời.
     */
    dong() {
      for (const c of cua.values()) {
        const dc = c.dangCho;
        if (!dc) continue;
        dc.kq.trangThai = "het_gio";
        dc.kq.nhan =
          "Server tắt khi lệnh đang chờ — chưa biết cửa đã làm chưa: xem cửa / nhật ký rồi mới bấm lại";
        dong(c, dc.kq);
      }
    },
  };
}
