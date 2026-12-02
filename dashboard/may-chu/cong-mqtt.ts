// Cổng MQTT phía server: MỘT client mqtt.js cho cả server (máy ghi, ký lệnh, SSE dùng chung).
//
// - Chế độ riêng: mqtts://127.0.0.1:8883 + ca.crt + tài khoản `may-chu` (đọc khoacua/<nha>/#, ghi
//   khoacua/<nha>/+/lenh — broker/README.md). Chế độ công cộng: broker.hivemq.com, không mật khẩu.
// - connectTimeout 30 s (bẫy 13 trong HANDOFF: broker công cộng có lúc trả CONNACK sau 8–9 s).
// - Subscribe khoacua/<nha>/+/# QoS 1. Mỗi tin parse bằng Zod của hop-dong.ts; chỉ nhận cửa có trong
//   danh sách cấu hình; tin sai hợp đồng thành "tin sai" (giữ 30 tin gần nhất), không làm sập gì.
// - Tin trên `lenh` cũng tới (server đọc được #): chuyển cho bộ lệnh để phát hiện lệnh lạ / phát lại.
// - Gửi chỉ khi đang nối, QoS 1, KHÔNG BAO GIỜ retain (retain thì cửa nhận lại lệnh mỗi lần nối lại).
// - KHÔNG BAO GIỜ để mqtt.js gửi lại lệnh sau khi nối lại: tin QoS 1 đã gửi mà chưa có PUBACK lúc rớt kết
//   nối nằm trong outgoingStore, và mqtt.js phát lại cả store mỗi lần nối lại (không xét `clean`). Lệnh
//   tới muộn như thế là đúng cái README cấm ("lệnh lỡ lúc mất mạng thì phải chết") — cửa có thể mở sau khi
//   giao diện đã báo "không trả lời". Nên: mất kết nối → bỏ hết tin đang bay; gửi quá HAN_GUI_MS chưa có
//   PUBACK (kết nối "chết lặng": `connected` còn true tới khi keepalive phát hiện) → bỏ tin, báo lỗi.
import mqtt, { type IClientOptions, type MqttClient } from "mqtt";
import {
  KetNoiSchema,
  PhanHoiSchema,
  SuKienSchema,
  TrangThaiSchema,
  noiDungSoSanh,
  tachTopic,
  type PhanHoi,
  type SuKien,
  type TrangThai,
} from "../src/lib/hop-dong.ts";
import type { KetNoiMqtt } from "./cau-hinh.ts";

export const TIN_SAI_TOI_DA = 30;
/**
 * Bản gửi lại (`gui_lai: true`, firmware nop-2.3 — sửa HT18) trùng một sự kiện đã nhận thì BỎ trước khi tới máy
 * ghi và SSE: không thành hai dòng trong SQLite, không báo động hai lần. Trùng = cùng cửa + kênh + boot + stt +
 * nội dung (trừ `gui_lai`), và tin gốc tới chưa quá:
 * - 24 giờ nếu có `t` (giờ NTP nằm trong nội dung: hai "đời" bộ đếm khác nhau không thể trùng giờ tới từng giây);
 *   bản gửi lại có thể tới rất muộn — nối lại sau khi mất mạng lâu;
 * - 15 phút nếu `t` = null (không NTP): (boot, stt) lặp lại khi Velxio xóa flash, nên giữ cửa sổ hẹp (bẫy 27).
 * Tin thường (không cờ) KHÔNG bao giờ bị bỏ ở đây — luật 60 s cũ của giao diện giữ nguyên.
 */
export const CUA_SO_GUI_LAI_MS = 24 * 3600_000;
export const CUA_SO_GUI_LAI_KHONG_GIO_MS = 15 * 60_000;
const NHO_SU_KIEN_TOI_DA = 2000;
/** Chờ PUBACK tối đa (ms). Quá hạn thì bỏ tin khỏi hàng của mqtt.js để nó không gửi lại khi nối lại. */
export const HAN_GUI_MS = 5000;

type Chung = {
  cua: string;
  topic: string;
  noiDung: string;
  nhanLuc: number;
  /**
   * Bản broker cất (retained) gửi vì server vừa subscribe — KHÔNG phải tin thiết bị vừa gửi. MQTT 3.1.1:
   * tin gửi cho subscription đang có luôn mang retain = 0, nên cờ này không giả được bằng cách publish kèm
   * retain.
   */
  giuLai: boolean;
};
export type TinHopLe =
  | (Chung & { kenh: "ketnoi"; gt: "online" | "offline" })
  | (Chung & { kenh: "trangthai"; gt: TrangThai })
  | (Chung & { kenh: "nhatky" | "canhbao"; gt: SuKien })
  /** `json` là bản đọc thô — bộ lệnh kiểm chặt bằng kiemPhanHoi (chữ ký + PhanHoiV2Schema). */
  | (Chung & { kenh: "phanhoi"; gt: PhanHoi | null; json: unknown })
  /** Lệnh thấy trên broker (của chính server dội lại, hoặc của ai khác). */
  | (Chung & { kenh: "lenh"; json: unknown });

export type TinSai = {
  topic: string;
  noiDung: string;
  loi: string;
  nhanLuc: number;
};

export type TrangThaiBroker = {
  dangNoi: boolean;
  moTa: string;
  loi: string | null;
  noiLuc: number | null;
  matLuc: number | null;
};

export type AnhCua = {
  ketNoi: { gt: "online" | "offline"; luc: number } | null;
  /** `giuLai`: bản broker cất gửi lúc server đăng ký (có thể cũ) — giao diện tính tuổi theo `t` của tin. */
  trangThai: {
    gt: TrangThai;
    tho: string;
    luc: number;
    giuLai: boolean;
  } | null;
};

export type CongMqtt = ReturnType<typeof taoCongMqtt>;

const loiZod = (e: {
  issues: { path: (string | number)[]; message: string }[];
}) =>
  e.issues
    .map((i) => `${i.path.join(".") || "(gốc)"}: ${i.message}`)
    .join("; ");

export function taoCongMqtt({
  ketNoi,
  nha,
  coCua,
  bao = (d) => console.log(`[cong-mqtt] ${d}`),
  taoClient = (url, tuyChon) => mqtt.connect(url, tuyChon),
  loiCoDinh,
  hanGuiMs = HAN_GUI_MS,
  daGhiTruoc,
  kiemChuKy,
  khiPhatLaiDiLen,
}: {
  ketNoi: KetNoiMqtt;
  /** Cấu hình hỏng (thiếu CA / tài khoản…): không mở client, luôn báo lỗi này. */
  loiCoDinh?: string;
  nha: string;
  coCua: (id: string) => boolean;
  bao?: (dong: string) => void;
  taoClient?: (url: string, tuyChon: IClientOptions) => MqttClient;
  hanGuiMs?: number;
  /**
   * Hỏi sổ ghi (SQLite) xem sự kiện này đã cất từ lúc `tuLuc` (ms) chưa — chỉ hỏi cho bản gửi lại không thấy
   * trong bộ nhớ (server vừa khởi động lại giữa tin gốc và bản gửi lại).
   */
  daGhiTruoc?: (
    cua: string,
    kenh: "nhatky" | "canhbao",
    gt: SuKien,
    tuLuc: number,
  ) => boolean;
  /**
   * Kiểm chữ ký HMAC-SHA256 của dữ liệu đi lên (`trangthai`, `nhatky`, `canhbao`) — đóng rủi ro #1 / OWASP I4.
   * Trả false → bỏ tin trước khi vào ảnh trạng thái, máy ghi SQLite, bộ lệnh và SSE.
   */
  kiemChuKy?: (
    cua: string,
    kenh: "trangthai" | "nhatky" | "canhbao",
    gt: TrangThai | SuKien,
    nhanLuc: number,
  ) => boolean;
  /** Gọi khi chặn một tin đi lên có chữ ký bị phát lại (nhatky/canhbao trùng không có gui_lai, hoặc trangthai lùi thời gian). */
  khiPhatLaiDiLen?: (
    cua: string,
    kenh: "trangthai" | "nhatky" | "canhbao",
    chiTiet: Record<string, unknown>,
    nhanLuc: number,
  ) => void;
}) {
  const ngheTin = new Set<(t: TinHopLe) => void>();
  const ngheSai = new Set<(t: TinSai) => void>();
  const ngheBroker = new Set<(t: TrangThaiBroker) => void>();
  const tinSai: TinSai[] = [];
  const cua = new Map<string, AnhCua>();
  let boQua = 0; // tin của cửa không có trong cấu hình
  // Sự kiện đã nhận gần đây (cửa|kênh|boot|stt → nội dung so sánh + lúc nhận) để nhận ra bản gửi lại trùng.
  // Map giữ thứ tự chèn: quá NHO_SU_KIEN_TOI_DA thì bỏ khóa cũ nhất.
  const daThay = new Map<string, { nd: string; luc: number }>();
  let banGuiLaiTrung = 0;
  let banGuiLaiMoi = 0;
  const tt: TrangThaiBroker = {
    dangNoi: false,
    moTa: ketNoi.moTa,
    loi: null,
    noiLuc: null,
    matLuc: null,
  };
  const doiTrangThai = (sua: Partial<TrangThaiBroker>) => {
    Object.assign(tt, sua);
    for (const f of ngheBroker) f({ ...tt });
  };

  if (loiCoDinh) tt.loi = loiCoDinh;
  const client: MqttClient | null = loiCoDinh
    ? null
    : taoClient(ketNoi.url, {
        ...ketNoi.tuyChon,
        clientId: `may-chu-${Math.random().toString(16).slice(2, 10)}`,
        clean: true,
        protocolVersion: 4,
        keepalive: 30,
        reconnectPeriod: 3000,
        connectTimeout: 30_000,
      });

  const goc = `khoacua/${nha}/+/#`;
  client?.on("connect", () => {
    client.subscribe(goc, { qos: 1 }, (e) => {
      if (e) bao(`khong subscribe duoc ${goc}: ${e.message}`);
    });
    doiTrangThai({ dangNoi: true, loi: null, noiLuc: Date.now() });
    bao(`da noi ${ketNoi.moTa}, nghe ${goc}`);
  });
  /** Bỏ khỏi hàng của mqtt.js mọi PUBLISH đang chờ PUBACK (callback của tin nhận Error → gui() reject). */
  function boTinDangBay(lyDo: string) {
    if (!client?.outgoing) return;
    let n = 0;
    for (const [id, v] of Object.entries(client.outgoing))
      if ((v as { cmd?: string }).cmd === "publish") {
        client.removeOutgoingMessage(Number(id));
        n++;
      }
    if (n > 0)
      bao(
        `bo ${n} tin dang gui (${lyDo}) — khong de mqtt.js gui lai khi noi lai`,
      );
  }

  let daDong = false; // dong() đã gọi: đóng là chủ ý, không "tự nối lại"
  client?.on("close", () => {
    boTinDangBay("mat ket noi truoc khi broker xac nhan");
    if (tt.dangNoi && !daDong) {
      doiTrangThai({ dangNoi: false, matLuc: Date.now() });
      bao("mat ket noi broker, tu noi lai...");
    }
  });
  client?.on("error", (e) => {
    doiTrangThai({ loi: e.message });
    bao(`loi: ${e.message}`);
  });
  client?.on("message", (topic, payload, packet) => {
    try {
      nhan(topic, payload.toString("utf8"), Date.now(), packet.retain);
    } catch (e) {
      bao(`loi khi xu ly tin ${topic}: ${(e as Error).message}`);
    }
  });

  function ghiSai(
    topic: string,
    noiDung: string,
    loi: string,
    nhanLuc: number,
  ) {
    const t = { topic, noiDung: noiDung.slice(0, 500), loi, nhanLuc };
    tinSai.unshift(t);
    tinSai.length = Math.min(tinSai.length, TIN_SAI_TOI_DA);
    for (const f of ngheSai) f(t);
  }
  function phat(t: TinHopLe) {
    for (const f of ngheTin) {
      try {
        f(t);
      } catch (e) {
        bao(`loi o bo nghe tin: ${(e as Error).message}`);
      }
    }
  }
  const anh = (id: string): AnhCua => {
    let a = cua.get(id);
    if (!a) cua.set(id, (a = { ketNoi: null, trangThai: null }));
    return a;
  };

  /** Xử lý một tin (tách riêng để test gọi thẳng, không cần broker). */
  function nhan(
    topic: string,
    noiDung: string,
    nhanLuc: number,
    giuLai = false,
  ) {
    const phan = topic.split("/");
    if (phan[0] !== "khoacua" || phan[1] !== nha) return; // không phải nhà mình (ACL vốn chặn)
    const id = phan[2] ?? "";
    if (!coCua(id)) {
      boQua++;
      return;
    }
    const chung = { cua: id, topic, noiDung, nhanLuc, giuLai };
    if (phan.length === 4 && phan[3] === "lenh") {
      let json: unknown;
      try {
        json = JSON.parse(noiDung);
      } catch {
        json = undefined;
      }
      return phat({ ...chung, kenh: "lenh", json });
    }
    const tp = tachTopic(topic);
    if (!tp)
      return ghiSai(
        topic,
        noiDung,
        "topic không đúng dạng khoacua/<nha>/<cua>/<kenh>",
        nhanLuc,
      );
    // Tin rỗng giữ lại = ai đó xóa tin retained của topic này: không phải tin
    if (noiDung === "" && (tp.kenh === "trangthai" || tp.kenh === "ketnoi"))
      return;

    if (tp.kenh === "ketnoi") {
      const kq = KetNoiSchema.safeParse(noiDung);
      if (!kq.success)
        return ghiSai(
          topic,
          noiDung,
          'phải là "online" hoặc "offline"',
          nhanLuc,
        );
      anh(id).ketNoi = { gt: kq.data, luc: nhanLuc };
      return phat({ ...chung, kenh: "ketnoi", gt: kq.data });
    }
    let json: unknown;
    try {
      json = JSON.parse(noiDung);
    } catch {
      return ghiSai(topic, noiDung, "không phải JSON", nhanLuc);
    }
    if (tp.kenh === "trangthai") {
      const kq = TrangThaiSchema.safeParse(json);
      if (!kq.success) return ghiSai(topic, noiDung, loiZod(kq.error), nhanLuc);
      if (kiemChuKy && !kiemChuKy(id, "trangthai", kq.data, nhanLuc)) return;
      // Chống phát lại trangthai cũ (kịch bản B — có chữ ký hợp lệ nhưng bị broker/kẻ nghe lén đẩy lại bản cũ)
      const truoc = cua.get(id)?.trangThai?.gt;
      if (
        kq.data.ky !== undefined &&
        !giuLai &&
        truoc?.ky !== undefined &&
        truoc.boot === kq.data.boot &&
        ((kq.data.t !== null && truoc.t !== null && kq.data.t < truoc.t) ||
          (kq.data.uptime !== undefined &&
            truoc.uptime !== undefined &&
            kq.data.uptime < truoc.uptime))
      ) {
        bao(
          `bo trangthai phat lai lui thoi gian: ${id} boot ${kq.data.boot} t=${kq.data.t} < ${truoc.t}`,
        );
        khiPhatLaiDiLen?.(
          id,
          "trangthai",
          {
            boot: kq.data.boot,
            t: kq.data.t,
            tTruoc: truoc.t,
            uptime: kq.data.uptime ?? null,
            uptimeTruoc: truoc.uptime ?? null,
          },
          nhanLuc,
        );
        return;
      }
      anh(id).trangThai = { gt: kq.data, tho: noiDung, luc: nhanLuc, giuLai };
      return phat({ ...chung, kenh: "trangthai", gt: kq.data });
    }
    if (tp.kenh === "phanhoi") {
      const kq = PhanHoiSchema.safeParse(json);
      if (!kq.success) ghiSai(topic, noiDung, loiZod(kq.error), nhanLuc);
      return phat({
        ...chung,
        kenh: "phanhoi",
        gt: kq.success ? kq.data : null,
        json,
      });
    }
    const kq = SuKienSchema.safeParse(json);
    if (!kq.success) return ghiSai(topic, noiDung, loiZod(kq.error), nhanLuc);
    const gt = kq.data;
    if (kiemChuKy && !kiemChuKy(id, tp.kenh, gt, nhanLuc)) return;
    const khoa = `${id}|${tp.kenh}|${gt.boot}|${gt.stt}`;
    const nd = noiDungSoSanh(gt);
    const cuaSo =
      gt.t === null ? CUA_SO_GUI_LAI_KHONG_GIO_MS : CUA_SO_GUI_LAI_MS;
    if (gt.gui_lai === true) {
      const cu = daThay.get(khoa);
      const trung =
        (cu !== undefined && cu.nd === nd && nhanLuc - cu.luc < cuaSo) ||
        (daGhiTruoc?.(id, tp.kenh, gt, nhanLuc - cuaSo) ?? false);
      if (trung) {
        banGuiLaiTrung++;
        bao(
          `bo ban gui lai trung: ${id} ${tp.kenh} boot ${gt.boot} stt ${gt.stt} (tin goc da nhan)`,
        );
        return;
      }
      banGuiLaiMoi++;
      bao(
        `nhan ban gui lai MOI (tin goc da mat): ${id} ${tp.kenh} boot ${gt.boot} stt ${gt.stt}`,
      );
    } else if (gt.ky !== undefined) {
      // Tin v2.4 đã ký nhưng không mang cờ gui_lai mà trùng hệt (cửa, kênh, boot, stt, nội dung) → phát lại (kịch bản B)
      const cu = daThay.get(khoa);
      const trung =
        (cu !== undefined && cu.nd === nd && nhanLuc - cu.luc < cuaSo) ||
        (daGhiTruoc?.(id, tp.kenh, gt, nhanLuc - cuaSo) ?? false);
      if (trung) {
        bao(
          `chan tin di len phat lai: ${id} ${tp.kenh} boot ${gt.boot} stt ${gt.stt}`,
        );
        khiPhatLaiDiLen?.(
          id,
          tp.kenh,
          { boot: gt.boot, stt: gt.stt, t: gt.t },
          nhanLuc,
        );
        return;
      }
    }
    daThay.delete(khoa);
    daThay.set(khoa, { nd, luc: nhanLuc });
    if (daThay.size > NHO_SU_KIEN_TOI_DA)
      daThay.delete(daThay.keys().next().value as string);
    return phat({ ...chung, kenh: tp.kenh, gt });
  }

  return {
    nhan,
    nghe(f: (t: TinHopLe) => void) {
      ngheTin.add(f);
      return () => ngheTin.delete(f);
    },
    ngheTinSai(f: (t: TinSai) => void) {
      ngheSai.add(f);
      return () => ngheSai.delete(f);
    },
    ngheBroker(f: (t: TrangThaiBroker) => void) {
      ngheBroker.add(f);
      return () => ngheBroker.delete(f);
    },
    dangNoi: () => client?.connected ?? false,
    trangThai: (): TrangThaiBroker => ({
      ...tt,
      dangNoi: client?.connected ?? false,
    }),
    /** Trạng thái cuối của mỗi cửa (đã gồm tin giữ lại broker gửi lúc nối). */
    anhCua: (): Record<string, AnhCua> => Object.fromEntries(cua),
    tinSai: () => [...tinSai],
    soTinBoQua: () => boQua,
    /** Bản gửi lại (gui_lai) đã nhận: `trung` = bỏ vì tin gốc đã tới, `moi` = tin gốc đã mất, bản này thay. */
    soBanGuiLai: () => ({ trung: banGuiLaiTrung, moi: banGuiLaiMoi }),
    /**
     * Gửi QoS 1, retain: false. Trả khi broker đã PUBACK. Không bao giờ để tin tới muộn:
     * - không nối → từ chối ngay (mqtt.js mặc định xếp hàng tin QoS 1 lúc mất mạng rồi gửi bù khi nối lại);
     * - kiểm `connected` thôi CHƯA đủ: tin đã gửi mà rớt kết nối trước PUBACK vẫn nằm trong store và được
     *   mqtt.js gửi lại khi nối lại — handler "close" bỏ chúng (reject "Message removed");
     * - quá `hanGuiMs` chưa có PUBACK (kết nối chết lặng) → bỏ tin khỏi store, reject.
     * Reject KHÔNG có nghĩa là tin chưa tới broker: chỉ là không được xác nhận.
     */
    gui(topic: string, noiDung: string): Promise<void> {
      if (!client?.connected)
        return Promise.reject(new Error("server chưa nối broker"));
      return new Promise((ok, loi) => {
        let xong = false;
        const ket = (e?: Error | null) => {
          if (xong) return;
          xong = true;
          clearTimeout(hen);
          if (e) loi(e);
          else ok();
        };
        const cb = (e?: Error) => ket(e);
        const hen = setTimeout(() => {
          ket(
            new Error(
              `broker không xác nhận trong ${Math.round(hanGuiMs / 1000)} s`,
            ),
          ); // trước: removeOutgoingMessage gọi cb(Error "Message removed") — đã kết thúc thì bỏ qua
          for (const [id, v] of Object.entries(client.outgoing ?? {}))
            if (v.cb === cb) client.removeOutgoingMessage(Number(id));
        }, hanGuiMs);
        hen.unref?.();
        client.publish(topic, noiDung, { qos: 1, retain: false }, cb);
      });
    },
    dong() {
      daDong = true;
      client?.end(true);
      ngheTin.clear();
      ngheSai.clear();
      ngheBroker.clear();
    },
  };
}
