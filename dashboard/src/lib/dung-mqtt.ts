// Hook dữ liệu của dashboard — tên file giữ từ bản cũ, nhưng trình duyệt KHÔNG còn nối broker (không còn
// mqtt.js trong bundle) và không giữ bí mật nào. Mọi thứ đi qua server cùng origin:
//   - GET /api/su-kien (SSE): ảnh chụp lúc mở ("anh"), mọi tin MQTT hợp lệ ("tin"), tin sai ("tin_sai"),
//     trạng thái broker phía server ("broker"), vòng đời lệnh ("lenh"), cảnh báo bảo mật ("canh_bao");
//   - GET /api/lich-su: lịch sử của máy ghi (SQLite trên server);
//   - POST /api/lenh: server ký lệnh v2 (HMAC + nonce) rồi gửi; kết quả về qua SSE "lenh".
//   - SSE "thiet_bi_gia": trạng thái tiến trình thiết bị giả (khi đổi); "thay_the": nhường dòng cho tab mới.
// Mọi request ghi gửi kèm X-Khoa-Cua: 1 + Content-Type JSON (lớp gác của server đòi — chống CSRF).
// Thông báo (khiThongBao): canhbao khóa tạm / thẻ master của thiết bị, lệnh không thành, cảnh báo bảo mật
// mức "canh_bao" của server — chỉ tin SỐNG qua SSE, không bao giờ cho lịch sử nạp lại.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { z } from "zod";
import {
  CHO_PHAN_HOI_MS,
  LENH_V2,
  NHAN_LENH,
  NHAN_SU_KIEN,
  SuKienSchema,
  tachTopic,
  type TenLenhV2,
  type TenSuKien,
} from "./hop-dong";
import {
  NHAT_KY_TOI_DA,
  khoRong,
  xuLy,
  type Kho,
  type KetQuaLenh,
  type LenhDangCho,
  type Viec,
} from "./kho";
import { lyDoCoDau } from "./ly-do";

export type TinhTrangBroker = "dang_noi" | "da_noi" | "mat_noi";

/**
 * Dòng sự kiện SSE giữa TAB NÀY và server — tách khỏi trạng thái broker phía server (`tinhTrang`): dòng đứt
 * không có nghĩa là server mất broker.
 * - "dang_noi": chưa có ảnh đầu / EventSource đang tự nối lại (mạng đứt, server tắt);
 * - "mo": đã nhận ảnh, tin sống đang về;
 * - "nhuong_tab": server nhường dòng cho tab mở sau (mỗi phiên tối đa 3 dòng) — chỉ tải lại trang mới mở lại;
 * - "loi": server trả mã khác 200 (503 quá nhiều dòng, 500…) — hook tự thử lại có giãn cách.
 */
export type TinhTrangDong = "dang_noi" | "mo" | "nhuong_tab" | "loi";

/** Lịch sử đang hiện lấy từ đâu. */
export type NguonLichSu =
  | { loai: "dang_tai" }
  | { loai: "may_ghi"; tuLuc: number }
  | { loai: "trinh_duyet" };

export type CanhBao = {
  loai: string;
  muc: string;
  cua: string;
  nhan: string;
  luc: number;
};

export const HEADER_API = {
  "Content-Type": "application/json",
  "X-Khoa-Cua": "1",
} as const;

/** Lỗi HTTP từ /api: câu server trả (`message`), mã HTTP và nguyên thân JSON (vd `conLaiGiay` của 429). */
export class LoiApi extends Error {
  constructor(
    message: string,
    public trangThai: number,
    public du: Record<string, unknown>,
  ) {
    super(message);
  }
}
/** 401: chưa đăng nhập / phiên hết hạn. */
export class LoiPhien extends LoiApi {}

/** Gọi /api: JSON vào / ra; 401 → LoiPhien; lỗi khác → LoiApi với câu server trả. */
export async function goiApi<T = unknown>(
  duong: string,
  phuongThuc: "GET" | "POST" | "DELETE" = "GET",
  than?: unknown,
): Promise<T> {
  const r = await fetch(duong, {
    method: phuongThuc,
    headers: phuongThuc === "GET" ? undefined : HEADER_API,
    body: phuongThuc === "GET" ? undefined : JSON.stringify(than ?? {}),
    credentials: "same-origin",
  });
  const json = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  const loi = typeof json.loi === "string" ? json.loi : null;
  if (r.status === 401)
    throw new LoiPhien(loi ?? "Chưa đăng nhập", r.status, json);
  if (!r.ok) throw new LoiApi(loi ?? `Lỗi ${r.status}`, r.status, json);
  return json as T;
}

const LichSuSchema = z.object({
  tuLuc: z.number(),
  tin: z.array(
    z.object({ topic: z.string(), noiDung: z.string(), nhanLuc: z.number() }),
  ),
});
const LenhSuKienSchema = z.object({
  id: z.string(),
  cua: z.string(),
  lenh: z.string(),
  trangThai: z.string(),
  nhan: z.string(),
  guiLuc: z.number(),
  xongLuc: z.number().nullable(),
  lydo: z.string().nullable().optional(), // mã v2 thiết bị trả (đã kiểm chữ ký)
});
const AnhSchema = z.object({
  nha: z.string(),
  broker: z.object({ dangNoi: z.boolean(), loi: z.string().nullable() }),
  cua: z.record(
    z.object({
      ketNoi: z
        .object({ gt: z.enum(["online", "offline"]), luc: z.number() })
        .nullable(),
      trangThai: z
        .object({
          tho: z.string(),
          luc: z.number(),
          giuLai: z.boolean().optional(), // bản broker cất (retained), có thể cũ
        })
        .nullable(),
    }),
  ),
  // Lệnh đang chờ theo server (sự thật phía server) — dựng lại lenhCho mỗi lần dòng SSE mở / nối lại
  lenh: z
    .object({
      cua: z.record(z.object({ dangCho: LenhSuKienSchema.nullable() })),
    })
    .optional(),
  dsCua: z.array(z.object({ id: z.string(), ten: z.string() })).optional(),
  thietBiGia: z.unknown().optional(),
});
/** Một dòng của GET /api/lenh (lệnh đã gửi, server lưu trong SQLite). */
const LenhDaGuiSchema = z.object({
  daGui: z.array(
    z.object({
      id: z.string(),
      trangThai: z.string(),
      nhan: z.string().nullable(),
      xongLuc: z.number().nullable(),
    }),
  ),
});

/** Quá CHO_PHAN_HOI_MS + chừng này mà chưa có kết luận qua SSE thì trình duyệt tự gỡ lệnh khỏi "đang chờ". */
export const DU_PHONG_KET_LUAN_MS = 5000;
const NHAN_KHONG_RO_KET_LUAN =
  "Không nhận được kết luận từ server — xem trạng thái cửa / nhật ký rồi mới bấm lại";

export const duongLichSu = (nha: string, duoi = "") =>
  `/api/lich-su${duoi}?nha=${encodeURIComponent(nha)}`;

/** canhbao nào đáng bật thông báo: khóa tạm (có người sai 5 lần) và thẻ master (vào chế độ quản trị). */
const SU_KIEN_THONG_BAO: readonly TenSuKien[] = ["khoa_tam", "quan_tri"];

const laLenhV2 = (l: string): l is TenLenhV2 =>
  (LENH_V2 as readonly string[]).includes(l);

/** Một thông báo cho người dùng (thông báo trình duyệt + khung nổi trong app). */
export type ThongBao = {
  loai: "canh_bao_cua" | "lenh_hong" | "bao_mat";
  tieuDe: string;
  noiDung: string;
  cua: string;
};

/**
 * Gọi trong component có `key={nha}`. `khiHetPhien`: phiên hết / đăng xuất ở tab khác. `khiThongBao`: tin
 * sống đáng báo (xem đầu file).
 */
export function useKhoaCua(
  nha: string,
  khiHetPhien: () => void,
  khiThongBao?: (tb: ThongBao) => void,
) {
  const [kho, gui] = useReducer(xuLy, undefined, khoRong); // lịch sử lấy từ server, không từ trình duyệt
  const [tinhTrang, datTinhTrang] = useState<TinhTrangBroker>("dang_noi");
  const [loi, datLoi] = useState<string | null>(null);
  const [dong, datDong] = useState<{
    tinhTrang: TinhTrangDong;
    loi: string | null;
  }>({ tinhTrang: "dang_noi", loi: null });
  // Tăng = mở lại EventSource (sau khi server từ chối dòng); soLanLoi để giãn cách 3 → 6 → 12 → 24 → 30 s
  const [lanNoi, datLanNoi] = useState(0);
  const soLanLoi = useRef(0);
  // Đã nhận ảnh "anh" lần nào chưa / dòng đã đứt hay bị từ chối kể từ ảnh trước: ảnh tới sau một lần đứt
  // (kể cả dòng ĐẦU mở muộn vì bị 503) = có thể đã lỡ tin nhatky → nạp lại lịch sử máy ghi
  const daCoAnh = useRef(false);
  const dongDaDut = useRef(false);
  const [nguon, datNguon] = useState<NguonLichSu>({ loai: "dang_tai" });
  const [lenhCho, datLenhCho] = useState<Record<string, LenhDangCho>>({});
  const [ketQua, datKetQua] = useState<Record<string, KetQuaLenh>>({});
  const [canhBao, datCanhBao] = useState<CanhBao[]>([]);
  const [dsCuaCauHinh, datDsCuaCauHinh] = useState<
    { id: string; ten: string }[]
  >([]);
  /** Ảnh trạng thái thiết bị giả gần nhất qua SSE (dạng của GET /api/thiet-bi-gia). */
  const [thietBiGia, datThietBiGia] = useState<unknown>(null);
  const thongBao = useRef(khiThongBao);
  thongBao.current = khiThongBao;
  // Khác null = đang chờ lịch sử máy ghi: giữ tin sống lại, nạp lịch sử xong mới đẩy vào kho —
  // nếu không, tin mới tới trước rồi lịch sử cũ phát lại sau sẽ làm lệch mốc stt (báo thiếu tin oan).
  const tinCho = useRef<Viec[] | null>([]);
  // id lệnh đã có kết luận qua SSE. Server phát "lenh" dang_cho TRƯỚC khi gửi và kết luận có thể tới trước
  // trả lời 202 của POST /api/lenh: `.then` của POST không được thêm lại một lệnh đã đóng (nút kẹt "đang chờ").
  const daKetLuan = useRef(new Set<string>());
  const daBaoLenh = useRef(new Set<string>()); // id lệnh đã thông báo "không thành"
  const hetPhien = useRef(khiHetPhien);
  hetPhien.current = khiHetPhien;
  const lenhChoHienTai = useRef(lenhCho);
  lenhChoHienTai.current = lenhCho;

  const day = useCallback((v: Viec) => {
    if (tinCho.current) tinCho.current.push(v);
    else gui(v);
  }, []);

  const ghiDaKetLuan = useCallback((id: string) => {
    daKetLuan.current.add(id);
    if (daKetLuan.current.size > 200)
      daKetLuan.current.delete(daKetLuan.current.values().next().value!);
  }, []);

  /**
   * Lệnh bị gỡ khỏi "đang chờ" mà KHÔNG nhận được sự kiện kết luận (dòng SSE đứt rồi nối lại, server khởi
   * động lại / tắt khi lệnh đang chờ): hỏi kết quả server đã lưu (GET /api/lenh); không có thì nói thẳng là
   * chưa biết — không bao giờ để nút kẹt "đang chờ" tới khi tải lại trang.
   */
  const hoiKetLuan = useCallback(
    (ds: LenhDangCho[]) => {
      if (ds.length === 0) return;
      ds.forEach((l) => ghiDaKetLuan(l.id)); // `.then` của POST đến muộn không thêm lại
      goiApi<unknown>("/api/lenh?gioi_han=200")
        .then((json) => LenhDaGuiSchema.parse(json).daGui)
        .catch(() => [])
        .then((daGui) => {
          const theoId = new Map(daGui.map((h) => [h.id, h]));
          datKetQua((cu) => {
            const moi = { ...cu };
            for (const l of ds) {
              const co = moi[l.cua];
              if (co && (co.id === l.id || co.luc > l.guiLuc)) continue; // đã có kết luận thật / mới hơn
              const h = theoId.get(l.id);
              moi[l.cua] =
                h && h.trangThai !== "dang_cho"
                  ? {
                      id: l.id,
                      lenh: l.lenh,
                      ok: h.trangThai === "xong",
                      lydo: h.nhan ?? h.trangThai,
                      luc: h.xongLuc ?? Date.now(),
                    }
                  : {
                      id: l.id,
                      lenh: l.lenh,
                      ok: false,
                      lydo: NHAN_KHONG_RO_KET_LUAN,
                      luc: Date.now(),
                    };
            }
            return moi;
          });
        });
    },
    [ghiDaKetLuan],
  );

  // Hẹn giờ phòng hờ: lệnh nào quá CHO_PHAN_HOI_MS + 5 s vẫn "đang chờ" (server luôn kết luận trong 10 s) thì gỡ.
  useEffect(() => {
    if (Object.keys(lenhCho).length === 0) return;
    const t = setInterval(() => {
      const bayGio = Date.now();
      const qua = Object.values(lenhCho).filter(
        (l) => bayGio - l.guiLuc >= CHO_PHAN_HOI_MS + DU_PHONG_KET_LUAN_MS,
      );
      if (qua.length === 0) return;
      datLenhCho((cu) => {
        const con = { ...cu };
        for (const l of qua) delete con[l.id];
        return con;
      });
      hoiKetLuan(qua);
    }, 1000);
    return () => clearInterval(t);
  }, [lenhCho, hoiKetLuan]);

  /**
   * Nạp lịch sử của máy ghi — lúc mở trang VÀ mỗi lần dòng SSE nối lại (tin nhatky phát ra lúc dòng đứt chỉ
   * còn trong máy ghi; không nạp lại thì stt nhảy cóc và nhật ký báo "thiếu tin" oan). Trong lúc chờ, tin sống
   * giữ ở hàng chờ rồi mới đẩy vào kho. `nap_lich_su` thay hẳn nhật ký nên nạp lại không nhân đôi dòng.
   */
  const lanNap = useRef(0);
  const napLichSu = useCallback(() => {
    const lan = ++lanNap.current; // lần nạp cũ hơn trả về muộn thì bỏ
    if (!tinCho.current) tinCho.current = [];
    goiApi<unknown>(`${duongLichSu(nha)}&gioi_han=${NHAT_KY_TOI_DA * 2}`)
      .then((json) => {
        const du = LichSuSchema.parse(json);
        if (lan !== lanNap.current) return;
        gui({ loai: "nap_lich_su", tin: du.tin });
        datNguon({ loai: "may_ghi", tuLuc: du.tuLuc });
      })
      .catch((e) => {
        if (lan !== lanNap.current) return;
        if (e instanceof LoiPhien) hetPhien.current();
        datNguon({ loai: "trinh_duyet" });
      })
      .finally(() => {
        if (lan !== lanNap.current) return;
        const hang = tinCho.current ?? [];
        tinCho.current = null;
        hang.forEach(gui);
      });
  }, [nha]);
  const napLichSuHienTai = useRef(napLichSu);
  napLichSuHienTai.current = napLichSu;

  useEffect(() => {
    napLichSu();
    return () => {
      lanNap.current++; // gỡ component: kết quả đến sau bị bỏ
    };
  }, [napLichSu]);

  useEffect(() => {
    let huy = false;
    let hen: ReturnType<typeof setTimeout> | undefined;
    const es = new EventSource("/api/su-kien");
    const doc = (e: Event) => {
      try {
        return JSON.parse((e as MessageEvent<string>).data) as unknown;
      } catch {
        return undefined;
      }
    };
    es.addEventListener("anh", (e) => {
      const kq = AnhSchema.safeParse(doc(e));
      if (!kq.success) return;
      const a = kq.data;
      soLanLoi.current = 0;
      datDong({ tinhTrang: "mo", loi: null });
      // Ảnh của lần nối lại: nạp lại lịch sử TRƯỚC khi phát lại tin giữ lại bên dưới (chúng vào hàng chờ)
      if (daCoAnh.current || dongDaDut.current) napLichSuHienTai.current();
      daCoAnh.current = true;
      dongDaDut.current = false;
      datTinhTrang(a.broker.dangNoi ? "da_noi" : "mat_noi");
      datLoi(a.broker.loi);
      if (a.dsCua) datDsCuaCauHinh(a.dsCua);
      if (a.thietBiGia !== undefined) datThietBiGia(a.thietBiGia);
      if (a.lenh) {
        // Dòng vừa mở / nối lại: lệnh đang chờ lấy theo server. Lệnh trình duyệt còn giữ mà server không còn
        // chờ = đã kết luận lúc dòng đứt → hỏi kết quả đã lưu.
        const conCho: Record<string, LenhDangCho> = {};
        for (const c of Object.values(a.lenh.cua)) {
          const l = c.dangCho;
          if (l && l.trangThai === "dang_cho" && laLenhV2(l.lenh))
            conCho[l.id] = {
              id: l.id,
              cua: l.cua,
              lenh: l.lenh,
              guiLuc: l.guiLuc,
            };
        }
        const lo = Object.values(lenhChoHienTai.current).filter(
          (l) => !conCho[l.id],
        );
        datLenhCho(conCho);
        hoiKetLuan(lo);
      }
      // Tin "giữ lại" server đã nhận trước khi trình duyệt mở: phát lại như tin sống
      for (const [cua, c] of Object.entries(a.cua)) {
        if (c.ketNoi)
          day({
            loai: "tin",
            topic: `khoacua/${a.nha}/${cua}/ketnoi`,
            noiDung: c.ketNoi.gt,
            nhanLuc: c.ketNoi.luc,
          });
        if (c.trangThai)
          day({
            loai: "tin",
            topic: `khoacua/${a.nha}/${cua}/trangthai`,
            noiDung: c.trangThai.tho,
            nhanLuc: c.trangThai.luc,
            giuLai: c.trangThai.giuLai === true,
          });
      }
    });
    es.addEventListener("tin", (e) => {
      const t = doc(e) as {
        topic?: unknown;
        noiDung?: unknown;
        nhanLuc?: unknown;
        giuLai?: unknown;
      };
      if (
        typeof t?.topic === "string" &&
        typeof t.noiDung === "string" &&
        typeof t.nhanLuc === "number" &&
        !t.topic.endsWith("/phanhoi") // kết luận lệnh lấy từ server (đã kiểm chữ ký), không tự ghép
      ) {
        day({
          loai: "tin",
          topic: t.topic,
          noiDung: t.noiDung,
          nhanLuc: t.nhanLuc,
          giuLai: t.giuLai === true,
        });
        const tp = tachTopic(t.topic);
        if (tp?.kenh === "canhbao" && thongBao.current) {
          let json: unknown;
          try {
            json = JSON.parse(t.noiDung);
          } catch {
            json = undefined;
          }
          const sk = SuKienSchema.safeParse(json);
          // canhbao còn mang khởi động / thêm thẻ…: chỉ báo hai việc cần người để ý ngay
          if (sk.success && SU_KIEN_THONG_BAO.includes(sk.data.su_kien))
            thongBao.current({
              loai: "canh_bao_cua",
              cua: tp.cua,
              tieuDe: `${NHAN_SU_KIEN[sk.data.su_kien]} — ${tp.cua}`,
              noiDung: [
                sk.data.lydo ? lyDoCoDau(sk.data.lydo) : undefined,
                sk.data.ma && `mã ${sk.data.ma}`,
              ]
                .filter(Boolean)
                .join(" · "),
            });
        }
      }
    });
    es.addEventListener("tin_sai", (e) => {
      const t = doc(e) as {
        topic?: unknown;
        noiDung?: unknown;
        nhanLuc?: unknown;
      };
      if (typeof t?.topic === "string" && typeof t.noiDung === "string")
        day({
          loai: "tin",
          topic: t.topic,
          noiDung: t.noiDung,
          nhanLuc: typeof t.nhanLuc === "number" ? t.nhanLuc : Date.now(),
        });
    });
    es.addEventListener("broker", (e) => {
      const t = doc(e) as { dangNoi?: unknown; loi?: unknown };
      datTinhTrang(t?.dangNoi === true ? "da_noi" : "mat_noi");
      datLoi(typeof t?.loi === "string" ? t.loi : null);
    });
    es.addEventListener("lenh", (e) => {
      const kq = LenhSuKienSchema.safeParse(doc(e));
      if (!kq.success || !laLenhV2(kq.data.lenh)) return;
      const l = kq.data;
      const lenh = l.lenh as TenLenhV2;
      if (l.trangThai === "dang_cho") {
        datLenhCho((cu) => ({
          ...cu,
          [l.id]: { id: l.id, cua: l.cua, lenh, guiLuc: l.guiLuc },
        }));
        return;
      }
      ghiDaKetLuan(l.id);
      datLenhCho((cu) => {
        const { [l.id]: _bo, ...con } = cu;
        return con;
      });
      datKetQua((cu) => ({
        ...cu,
        [l.cua]: {
          id: l.id,
          lenh,
          ok: l.trangThai === "xong",
          lydo: l.nhan,
          luc: l.xongLuc ?? Date.now(),
          ma: l.lydo ?? null,
        },
      }));
      // Kết luận "trễ" (phanhoi tới sau khi đã hết giờ) cũng phát lại sự kiện này: chỉ báo một lần mỗi id
      if (l.trangThai !== "xong" && !daBaoLenh.current.has(l.id)) {
        daBaoLenh.current.add(l.id);
        if (daBaoLenh.current.size > 200)
          daBaoLenh.current.delete(daBaoLenh.current.values().next().value!);
        thongBao.current?.({
          loai: "lenh_hong",
          cua: l.cua,
          tieuDe: `Lệnh “${NHAN_LENH[lenh]}” không thành — ${l.cua}`,
          noiDung: l.nhan,
        });
      }
    });
    es.addEventListener("canh_bao", (e) => {
      const c = doc(e) as CanhBao;
      if (c && typeof c.nhan === "string") {
        datCanhBao((cu) => [c, ...cu].slice(0, 50));
        if (c.muc === "canh_bao")
          thongBao.current?.({
            loai: "bao_mat",
            cua: c.cua,
            tieuDe: `Cảnh báo bảo mật — ${c.cua === "*" ? "Hệ thống" : c.cua}`,
            noiDung: c.nhan,
          });
      }
    });
    es.addEventListener("thiet_bi_gia", (e) => {
      const t = doc(e);
      if (t && typeof t === "object") datThietBiGia(t);
    });
    es.addEventListener("cau_hinh", (e) => {
      const t = doc(e) as { dsCua?: unknown };
      if (
        Array.isArray(t?.dsCua) &&
        t.dsCua.every(
          (c) =>
            typeof c === "object" &&
            c !== null &&
            typeof (c as { id?: unknown }).id === "string" &&
            typeof (c as { ten?: unknown }).ten === "string",
        )
      )
        datDsCuaCauHinh(t.dsCua as { id: string; ten: string }[]);
    });
    es.addEventListener("het_phien", () => {
      es.close();
      hetPhien.current();
    });
    // Phiên này mở quá nhiều dòng (nhiều tab): server nhường chỗ cho tab mới nhất. KHÔNG tự nối lại — nối
    // lại sẽ đá một tab khác ra, các tab cứ thế đá nhau vòng tròn.
    // Trạng thái broker (`tinhTrang`) giữ nguyên: broker vẫn nối, chỉ tab này mất dòng.
    es.addEventListener("thay_the", () => {
      es.close();
      datDong({
        tinhTrang: "nhuong_tab",
        loi: "Tab này đã nhường dòng sự kiện cho tab mở sau (mỗi phiên tối đa 3 tab) — tải lại trang để dùng tiếp tab này.",
      });
    });
    es.onerror = () => {
      dongDaDut.current = true;
      if (es.readyState !== EventSource.CLOSED) {
        // Mạng đứt / server tắt: EventSource tự nối lại (CONNECTING). Mất server thì useHeThong báo.
        datDong((cu) =>
          cu.tinhTrang === "dang_noi" && cu.loi === null
            ? cu
            : { tinhTrang: "dang_noi", loi: null },
        );
        return;
      }
      // Server trả mã khác 200 (401 hết phiên, 503 quá nhiều dòng, 500…): EventSource KHÔNG tự nối lại.
      // Hết phiên → màn đăng nhập; còn phiên → tự mở lại dòng có giãn cách. Không tải lại trang: tải lại
      // gặp đúng mã đó và lại tải lại, lặp vô hạn.
      const henNoiLai = (viSao: string) => {
        if (huy) return;
        const choMs = Math.min(30_000, 3000 * 2 ** soLanLoi.current);
        soLanLoi.current = Math.min(soLanLoi.current + 1, 8);
        datDong({
          tinhTrang: "loi",
          loi: `${viSao} — thử lại sau ${Math.round(choMs / 1000)} s`,
        });
        hen = setTimeout(() => datLanNoi((n) => n + 1), choMs);
      };
      goiApi<{ dangNhap: boolean }>("/api/trang-thai-dang-nhap")
        .then((t) => {
          if (huy) return;
          if (!t.dangNhap) hetPhien.current();
          else henNoiLai("Server từ chối dòng sự kiện");
        })
        .catch((e) => {
          if (huy) return;
          if (e instanceof LoiPhien) hetPhien.current();
          else henNoiLai("Không nối được server dashboard");
        });
    };
    return () => {
      huy = true;
      clearTimeout(hen);
      es.close();
    };
  }, [day, hoiKetLuan, ghiDaKetLuan, lanNoi]);

  /**
   * Gửi một lệnh v2 (server ký). Trả null khi server đã nhận (kết quả về qua SSE), hoặc câu lỗi khi server
   * từ chối ngay (chưa có lệnh nào đi ra broker) — câu đó cũng được ghi vào ketQua của cửa.
   */
  const guiLenh = useCallback(
    (
      cua: string,
      lenh: TenLenhV2,
      thamso?: Record<string, unknown>,
    ): Promise<string | null> =>
      goiApi<{ ketQua: { id: string; guiLuc: number } }>("/api/lenh", "POST", {
        cua,
        lenh,
        ...(thamso ? { thamso } : {}),
        cho: false,
      })
        .then(({ ketQua: k }) => {
          // Bình thường SSE "dang_cho" đã thêm rồi; đây chỉ phòng khi SSE đang nối lại.
          if (!daKetLuan.current.has(k.id))
            datLenhCho((cu) => ({
              ...cu,
              [k.id]: { id: k.id, cua, lenh, guiLuc: k.guiLuc },
            }));
          return null;
        })
        .catch((e: Error) => {
          if (e instanceof LoiPhien) {
            hetPhien.current();
            return e.message;
          }
          datKetQua((cu) => ({
            ...cu,
            [cua]: {
              id: "",
              lenh,
              ok: false,
              lydo: e.message,
              luc: Date.now(),
              ma: null,
            },
          }));
          return e.message;
        }),
    [],
  );

  /** Xóa lịch sử trên máy ghi. Trả lời lỗi bằng chuỗi, thành công trả null. */
  const xoaLichSu = useCallback(async (): Promise<string | null> => {
    try {
      await goiApi(duongLichSu(nha), "DELETE");
    } catch (e) {
      return `Máy ghi không xóa được: ${(e as Error).message}`;
    }
    datNguon({ loai: "may_ghi", tuLuc: Date.now() });
    gui({ loai: "xoa_lich_su" });
    return null;
  }, [nha]);

  const khoGop: Kho = { ...kho, lenhCho, ketQua };
  return {
    kho: khoGop,
    tinhTrang,
    loi,
    dong,
    nguon,
    canhBao,
    guiLenh,
    xoaLichSu,
    dsCuaCauHinh,
    thietBiGia,
  };
}

export type KhoaCua = ReturnType<typeof useKhoaCua>;

/** Đồng hồ cho đếm ngược / "cập nhật N giây trước". */
export function useBayGio(chuKyMs = 1000): number {
  const [bayGio, dat] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => dat(Date.now()), chuKyMs);
    return () => clearInterval(id);
  }, [chuKyMs]);
  return bayGio;
}
