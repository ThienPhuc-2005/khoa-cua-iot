// Tiến trình thiết bị giả (chạy bằng child_process.fork + loader tsx, do giam-sat.ts bật / tắt).
// Đóng vai ESP32 bản nộp trên MQTT: tài khoản `cua-gia` (ACL: chỉ nhánh khoacua/<nha>/cua-gia/), giao thức
// v2 đầy đủ (nonce đổi 3 lúc, kiemLenhTho, phanhoi ký, trangthai v2 + nhịp 60 s), di chúc `ketnoi` =
// "offline" (retained). Luật cửa nằm ở luat-cua.ts (hàm thuần); file này chỉ lo I/O.
//
// Nhận cấu hình (kể cả mật khẩu MQTT, CA, K_cua của RIÊNG cửa này) qua kênh IPC lúc khởi tạo — không qua
// dòng lệnh / biến môi trường. Tiến trình cha chết (kênh IPC đóng) → thoát luôn: socket MQTT đóng không có
// DISCONNECT nên broker phát di chúc "offline" như rút điện.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import mqtt, { type MqttClient } from "mqtt";
import { nonceMoi } from "../ky-lenh.ts";
import {
  NGON_LA,
  THE_MASTER,
  anhTrangThai,
  bamExit,
  datBan,
  datNgon,
  khoiDong,
  layHang,
  luuTru,
  quetThe,
  theLaChuaCo,
  troi,
  vuaNoi,
  xuLyLenh,
  type LuuTru,
  type May,
  type MoiTruong,
} from "./luat-cua.ts";

export type CauHinhThietBi = {
  url: string;
  tuyChon: {
    username?: string;
    password?: string;
    /** PEM (chuỗi — Buffer không đi qua IPC JSON nguyên vẹn). */
    ca?: string;
    rejectUnauthorized?: boolean;
  };
  nha: string;
  cua: string;
  kCuaHex: string;
  duongDanLuu: string;
  tuDong: boolean;
};

/** Tin cha → con (sau khi_tao). */
export type ViecCon =
  | { loai: "khoi_tao"; cauHinh: CauHinhThietBi }
  | { loai: "quet"; uid?: string }
  | { loai: "ngon"; vt?: number | "la" }
  | { loai: "exit" }
  | { loai: "mat_mang"; giay: number }
  | { loai: "reset" }
  | { loai: "tu_dong"; bat: boolean }
  | { loai: "ban"; giay: number };

/** Tin con → cha. */
export type TinCon =
  | { loai: "nhat_ky"; dong: string }
  | {
      loai: "trang_thai";
      dangNoi: boolean;
      matMangDen: number | null;
      tuDong: boolean;
      ban: boolean;
      hangCho: number;
      boVi: number;
      may: ReturnType<typeof anhTrangThai> & {
        the: string[];
        vanTay: number[];
        dangKy: number | null;
        choVanTay: string | null;
      };
    }
  | { loai: "loi"; loi: string };

const gui = (t: TinCon) => {
  if (process.send && process.connected) process.send(t);
};
const ghiLog = (dong: string) => gui({ loai: "nhat_ky", dong });

process.on("disconnect", () => process.exit(0));
process.on("uncaughtException", (e) => {
  gui({ loai: "loi", loi: e.message });
  process.exit(1);
});

let ch: CauHinhThietBi | null = null;
let m: May | null = null;
let client: MqttClient | null = null;
let kCua: Buffer;
let matMangDen: number | null = null;
let tuDong = false;
let lucTuDong = 0;
const lenhCho: { tho: Buffer; lucToi: number }[] = [];
const viecHen: { luc: number; viec: ViecCon }[] = [];
const ip = `192.168.1.${20 + Math.floor(Math.random() * 180)}`;
let luuCu = "";

const moiTruong = (): MoiTruong => ({
  bayGio: performance.now(),
  gioThat: Math.floor(Date.now() / 1000),
  nonceMoi,
  kCua,
  ip: client?.connected ? ip : undefined,
  rssi: client?.connected ? -45 - Math.floor(Math.random() * 25) : undefined,
  heap: 180_000 - Math.floor(Math.random() * 4000), // giả: RAM trống của ESP32
});

const topic = (kenh: string) => `khoacua/${ch!.nha}/${ch!.cua}/${kenh}`;

function docLuu(): Partial<LuuTru> | null {
  try {
    return JSON.parse(readFileSync(ch!.duongDanLuu, "utf8")) as Partial<LuuTru>;
  } catch {
    return null;
  }
}
let daBaoLoiLuu = false;
/**
 * Ghi "NVS" (file JSON, ghi tạm rồi đổi tên). Trên Windows, renameSync ném EPERM khi file đích đang bị
 * tiến trình khác mở đọc (trình soạn thảo, antivirus quét, test đọc file) — đã đo: ~85 % lần đổi tên lỗi khi
 * có một vòng đọc liên tục. Lỗi ở đây KHÔNG được làm chết thiết bị (ném ra từ setInterval = uncaughtException
 * = exit 1): giữ nguyên `luuCu` để nhịp sau (50 ms) ghi lại.
 */
function ghiLuu() {
  if (!m) return;
  const s = JSON.stringify(luuTru(m), null, 2);
  if (s === luuCu) return;
  try {
    mkdirSync(dirname(ch!.duongDanLuu), { recursive: true });
    const tam = `${ch!.duongDanLuu}.tmp`;
    writeFileSync(tam, s + "\n", "utf8");
    renameSync(tam, ch!.duongDanLuu);
    luuCu = s;
    daBaoLoiLuu = false;
  } catch (e) {
    if (!daBaoLoiLuu)
      ghiLog(
        `chua ghi duoc file NVS gia (${(e as Error).message}) — thu lai o nhip sau`,
      );
    daBaoLoiLuu = true;
  }
}

function taoClient() {
  const c = ch!;
  const cl = mqtt.connect(c.url, {
    ...c.tuyChon,
    ca: c.tuyChon.ca ? Buffer.from(c.tuyChon.ca, "utf8") : undefined,
    clientId: `${c.cua}-gia-${Math.random().toString(16).slice(2, 8)}`,
    clean: true, // phiên sạch: lệnh lỡ lúc mất mạng phải chết (README "Nonce", lúc đổi 1)
    protocolVersion: 4,
    keepalive: 15,
    reconnectPeriod: 2000,
    connectTimeout: 30_000,
    will: {
      topic: topic("ketnoi"),
      payload: Buffer.from("offline"),
      qos: 1,
      retain: true,
    },
  });
  cl.on("connect", () => {
    if (!m) return;
    // ĐỔI NONCE TRƯỚC khi subscribe lenh: không tin lenh nào của kết nối mới được xét bằng nonce cũ
    m = vuaNoi(m, moiTruong());
    cl.publish(topic("ketnoi"), "online", { qos: 1, retain: true });
    xa();
    cl.subscribe(topic("lenh"), { qos: 1 }, (e) => {
      if (e) ghiLog(`khong subscribe duoc lenh: ${e.message}`);
    });
    ghiLog(`da noi ${c.url}, nonce moi, nghe ${topic("lenh")}`);
    baoTrangThai();
  });
  cl.on("message", (_t, payload) => {
    lenhCho.push({ tho: Buffer.from(payload), lucToi: performance.now() });
  });
  cl.on("close", () => baoTrangThai());
  cl.on("error", (e) => ghiLog(`loi MQTT: ${e.message}`));
  return cl;
}

/** Gửi hết hàng (QoS 0 như PubSubClient; trangthai giữ lại). Mất mạng thì để nguyên trong hàng (≤ 30). */
function xa() {
  if (!m || !client?.connected) return;
  const { may, tin } = layHang(m);
  m = may;
  for (const t of tin)
    client.publish(topic(t.kenh), t.noiDung, {
      qos: 0,
      retain: t.kenh === "trangthai",
    });
}

/** Rớt mạng đột ngột: đóng socket không gửi DISCONNECT → broker phát di chúc. */
function ngatDotNgot() {
  const cl = client;
  client = null;
  cl?.end(true);
}

function baoTrangThai() {
  if (!m) return;
  const e = moiTruong();
  gui({
    loai: "trang_thai",
    dangNoi: client?.connected ?? false,
    matMangDen: matMangDen
      ? Math.max(0, Math.ceil((matMangDen - e.bayGio) / 1000))
      : null,
    tuDong,
    ban: m.banDen > e.bayGio,
    hangCho: m.hang.length,
    boVi: m.boVi,
    may: {
      ...anhTrangThai(m, e),
      the: [...m.the],
      vanTay: [...m.vanTay],
      dangKy: m.dangKy?.vt ?? null,
      choVanTay: m.choVanTay?.uid ?? null,
    },
  });
}

function lamViec(v: ViecCon) {
  if (!m || !ch) return;
  const e = moiTruong();
  switch (v.loai) {
    case "quet": {
      // "la" = một UID chưa có trong danh sách thẻ LÚC NÀY (không viết cứng: thẻ lạ cố định sẽ thành thẻ
      // hợp lệ sau khi được thêm, rồi nút "Thẻ lạ" / chế độ tự động lại mở cửa)
      const uid = !v.uid
        ? (m.the[0] ?? theLaChuaCo(m.the))
        : v.uid === "master"
          ? THE_MASTER
          : v.uid === "la"
            ? theLaChuaCo(m.the)
            : v.uid.trim().toUpperCase();
      ghiLog(`quet the ${uid}`);
      m = quetThe(m, uid, e);
      break;
    }
    case "ngon": {
      const vt =
        v.vt === undefined
          ? Math.min(...m.vanTay) || NGON_LA
          : v.vt === "la"
            ? NGON_LA
            : v.vt;
      ghiLog(`dat ngon ${vt}`);
      m = datNgon(m, Number.isFinite(vt) ? vt : NGON_LA, e);
      break;
    }
    case "exit":
      ghiLog("bam nut Exit");
      m = bamExit(m, e);
      break;
    case "ban":
      ghiLog(`vong chinh bi chan ${v.giay} s (nhu dang dang ky van tay)`);
      m = datBan(m, v.giay, e);
      break;
    case "tu_dong":
      tuDong = v.bat;
      lucTuDong = e.bayGio + 3000;
      ghiLog(`tu dong: ${tuDong ? "bat" : "tat"}`);
      break;
    case "mat_mang":
      ghiLog(`rot mang ${v.giay} s — su kien van xep hang (toi da 30 tin)`);
      ngatDotNgot();
      matMangDen = e.bayGio + Math.min(Math.max(1, v.giay), 600) * 1000;
      break;
    case "reset":
      ghiLog("khoi dong lai (reset)");
      ngatDotNgot();
      matMangDen = null;
      m = khoiDong(ch.nha, ch.cua, luuTru(m), e, "Khoi dong lai bang phan mem");
      lenhCho.length = 0;
      ghiLuu();
      client = taoClient();
      break;
    default:
      break;
  }
  baoTrangThai();
}

/** Tự động: như người thật ở cửa; thỉnh thoảng có kẻ thử vân tay lạ 6 lần (khóa tạm). */
function sinhSuKien(bayGio: number) {
  const r = Math.random() * 100;
  if (r < 35) lamViec({ loai: "quet" });
  else if (r < 60) lamViec({ loai: "ngon" });
  else if (r < 75) lamViec({ loai: "exit" });
  else if (r < 87) lamViec({ loai: "quet", uid: "la" });
  else if (r < 95) lamViec({ loai: "ngon", vt: "la" });
  else {
    ghiLog("tu dong: ke la thu van tay 6 lan lien tiep");
    for (let i = 0; i < 6; i++)
      viecHen.push({
        luc: bayGio + i * 1500,
        viec: { loai: "ngon", vt: "la" },
      });
  }
  lucTuDong = bayGio + 4000 + Math.random() * 8000;
}

let demBao = 0;
function nhip() {
  if (!m || !ch) return;
  const e = moiTruong();
  if (matMangDen !== null && e.bayGio >= matMangDen) {
    matMangDen = null;
    ghiLog(`co mang lai, gui bu ${m.hang.length} tin`);
    client = taoClient();
  }
  if (m.banDen <= e.bayGio) {
    // Như loop(): xét nhịp đổi nonce TRƯỚC khi lấy lệnh kế tiếp khỏi hàng đợi
    m = troi(m, e);
    while (lenhCho.length > 0) {
      const l = lenhCho.shift()!;
      const kq = xuLyLenh(m, l.tho, l.lucToi, moiTruong());
      m = kq.may;
      if (kq.lydo) ghiLog(`lenh id ${kq.id || '""'} -> ${kq.lydo}`);
    }
    while (viecHen.length > 0 && viecHen[0].luc <= e.bayGio)
      lamViec(viecHen.shift()!.viec);
    if (tuDong && viecHen.length === 0 && e.bayGio >= lucTuDong)
      sinhSuKien(e.bayGio);
  }
  xa();
  ghiLuu();
  if (++demBao % 20 === 0) baoTrangThai(); // ~1 s một lần
}

process.on("message", (v: ViecCon) => {
  if (v.loai === "khoi_tao") {
    if (ch) return;
    ch = v.cauHinh;
    kCua = Buffer.from(ch.kCuaHex, "hex");
    tuDong = ch.tuDong;
    m = khoiDong(ch.nha, ch.cua, docLuu(), moiTruong());
    ghiLuu();
    ghiLog(
      `khoi dong lan ${m.boot}: ${m.the.length} the, ${m.vanTay.length} van tay`,
    );
    client = taoClient();
    setInterval(nhip, 50);
    return;
  }
  try {
    lamViec(v);
  } catch (e) {
    ghiLog(`loi khi lam ${v.loai}: ${(e as Error).message}`);
  }
});
