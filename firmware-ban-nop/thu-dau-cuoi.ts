// Kiểm chứng đầu-cuối firmware bản nộp trên Velxio — PHÍA SERVER (giai đoạn C).
//
// Một script lái cả hai phía cùng lúc:
//   - MQTT: nối broker riêng 127.0.0.1:8883 qua TLS (kiểm chứng chỉ bằng bi-mat/ca.crt), tài khoản
//     may-chu; KÝ LỆNH bằng dashboard/may-chu/ky-lenh.ts (đúng bộ ký của dashboard bản nộp). Các ca mô
//     hình B (phát lại, ký sai, lệnh v1 trần) gửi qua tài khoản ke-tan-cong. KHÔNG tự viết lại HMAC.
//   - Velxio: nhấn nút thẻ / vân tay và gõ Serial qua cổng điều khiển HTTP của chay-velxio.py
//     (--dieu-khien), nên quẹt thẻ / sai 5 lần / reset đều là thao tác thật trên ESP32 ảo.
//
// Nonce: luôn lấy nonce hiện tại từ (a) nonce_moi của phanhoi vừa ký (chắc chắn, ngay sau lệnh) và
// (b) trangthai mới nhất (bắt được cả nhịp 60 s). Không đoán theo thời gian.
//
// Cần: WSL + container velxio + broker đang chạy, tài khoản ke-tan-cong đã BẬT (cấu hình bản nộp không có nó:
// trong WSL chạy `DEMO_TAN_CONG=1 bash broker/chay-broker.sh`, thử xong `DEMO_TAN_CONG=0`), VÀ firmware đang chạy
// trên Velxio kèm cổng điều khiển:
//   (cửa sổ 1)  cd khoa-cua/wokwi && python chay-velxio.py ../firmware-ban-nop --giay 900 --dieu-khien 8799 --log fw.log
//   (cửa sổ 2)  cd khoa-cua/dashboard && npx tsx ../firmware-ban-nop/thu-dau-cuoi.ts --dieu-khien http://127.0.0.1:8799 --do-tre 20 --ra ket-qua.json
// In từng ca ĐẠT/HỎNG, đo trễ "lệnh mở -> phanhoi" n lần (trung vị, p95), mã thoát 0 nếu mọi ca đạt.
// mqtt nằm trong dashboard/node_modules (script này ở firmware-ban-nop/) — trỏ thẳng đường dẫn.
import mqtt from "../dashboard/node_modules/mqtt/build/index.js";
import { readFileSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  docKGoc,
  khoaCua,
  taoLenh,
  idMoi,
  kiemPhanHoi,
  ketLuanPhanHoi,
  type LenhCanTao,
  type LenhV2,
} from "../dashboard/may-chu/ky-lenh.ts";
import {
  TrangThaiV2Schema,
  SuKienSchema,
  type TrangThaiV2,
  type SuKien,
} from "../dashboard/src/lib/hop-dong.ts";

const DAY = dirname(fileURLToPath(import.meta.url));
const BI_MAT = resolve(DAY, "..", "bi-mat");
const doiSo = process.argv.slice(2);
const lay = (ten: string, md: string) => {
  const i = doiSo.indexOf(ten);
  return i >= 0 && i + 1 < doiSo.length ? doiSo[i + 1] : md;
};
const SO_DO_TRE = parseInt(lay("--do-tre", "20"), 10);
const CUA = lay("--cua", "cua-chinh");
const DK = doiSo.includes("--dieu-khien") ? lay("--dieu-khien", "") : null;
const FILE_RA = doiSo.includes("--ra") ? lay("--ra", "") : null;

type TaiKhoan = {
  nha: string;
  tai_khoan: Record<string, { mat_khau: string; vai_tro: string }>;
};
const tk = JSON.parse(
  readFileSync(resolve(BI_MAT, "tai-khoan.json"), "utf8"),
) as TaiKhoan;
const NHA = tk.nha;
const ca = readFileSync(resolve(BI_MAT, "ca.crt"));
const kGoc = docKGoc(resolve(BI_MAT, "khoa-hmac.txt"));
const kCua = khoaCua(kGoc, NHA, CUA);
const goc = `khoacua/${NHA}/${CUA}`;
const T_CHO_LENH = 10000;

// ---- đếm ca ----
let soDat = 0,
  soHong = 0;
const ket: { ten: string; dat: boolean; chi_tiet?: string }[] = [];
const t0 = performance.now();
function ghi(dat: boolean, ten: string, chiTiet = "") {
  dat ? soDat++ : soHong++;
  ket.push({ ten, dat, chi_tiet: chiTiet || undefined });
  const giay = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(
    `[${giay.padStart(6)}s] ${dat ? "DAT " : "HONG"} ${ten}${chiTiet ? "  (" + chiTiet + ")" : ""}`,
  );
}
const nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- cổng điều khiển Velxio (HTTP) ----
const nutGpio: Record<string, number> = {};
const dkGet = (d: string) => fetch(`${DK}${d}`).then((r) => r.json());
const dkPost = (d: string, b: unknown) =>
  fetch(`${DK}${d}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b),
  }).then((r) => r.json());
async function napMach() {
  if (!DK) throw new Error("ca nay can --dieu-khien <url cong chay-velxio>");
  const m = await dkGet("/mach");
  for (const n of m.nut as { nhan: string; gpio: number }[])
    nutGpio[n.nhan] = n.gpio;
}
async function nhanNut(nhan: string, giu = 250) {
  const gpio = nutGpio[nhan];
  if (gpio === undefined) throw new Error(`khong co nut "${nhan}"`);
  await dkPost("/buoc", { nut: gpio, giu_ms: giu });
}
const goSerial = (chu: string) => dkPost("/buoc", { serial: chu });
const soLanReboot = async (): Promise<number> =>
  (await dkGet("/trang-thai")).so_lan_reboot;
const viTriSerial = async (): Promise<number> =>
  (await dkGet("/trang-thai")).den;
// Chờ Serial khớp regex, tính từ vị trí `tu`; trả vị trí ngay sau chỗ khớp (null = hết giờ)
async function choSerial(
  mau: string,
  tu: number,
  han = 20,
): Promise<number | null> {
  const r = await dkPost("/buoc", { cho: mau, tu, han });
  const kq = r.ket_qua?.[0];
  return kq?.khop ? (kq.vi_tri as number) : null;
}
// Gõ `bonho`, đọc stack_loop_con (byte stack loop() CHƯA BAO GIỜ dùng tới — mức thấp nhất từ lúc boot)
async function stackLoopCon(): Promise<number | null> {
  const tu = await viTriSerial();
  await goSerial("bonho\n");
  const r = await dkPost("/buoc", { cho: "stack_loop_con=\\d+", tu, han: 10 });
  const kq = r.ket_qua?.[0];
  return kq?.khop ? parseInt(String(kq.chu).split("=")[1], 10) : null;
}

// ---- MQTT + theo dõi nonce ----
let nonceHt = ""; // nonce hiện tại của thiết bị
let dangGuiLenh = false; // đang chờ phanhoi của một lệnh ký: đừng để trangthai cũ đè nonce
let ttCuoi: TrangThaiV2 | null = null;
const suKien: SuKien[] = [];
const canhBao: SuKien[] = [];
type Tin = { topic: string; payload: string };
const nghe: ((t: Tin) => void)[] = [];

function noi(taiKhoan: string, nhan: string): Promise<mqtt.MqttClient> {
  if (!tk.tai_khoan[taiKhoan])
    throw new Error(
      taiKhoan === "ke-tan-cong"
        ? "chua bat tai khoan ke-tan-cong (cau hinh ban nop da go): trong WSL chay 'DEMO_TAN_CONG=1 bash broker/chay-broker.sh', xong thi DEMO_TAN_CONG=0"
        : `bi-mat/tai-khoan.json khong co tai khoan ${taiKhoan}`,
    );
  return new Promise((ok, loi) => {
    const c = mqtt.connect("mqtts://127.0.0.1:8883", {
      clientId: `${nhan}-${Math.random().toString(16).slice(2, 10)}`,
      username: taiKhoan,
      password: tk.tai_khoan[taiKhoan].mat_khau,
      ca,
      protocolVersion: 4,
      reconnectPeriod: 0,
      connectTimeout: 15000,
    });
    c.on("connect", () => ok(c));
    c.on("error", loi);
  });
}

function choTrangThai(
  han: number,
  dk: (tt: TrangThaiV2) => boolean = () => true,
): Promise<TrangThaiV2 | null> {
  return new Promise((ok) => {
    const h = setTimeout(() => {
      bo();
      ok(null);
    }, han);
    const f = (t: Tin) => {
      if (!t.topic.endsWith("/trangthai")) return;
      const kq = TrangThaiV2Schema.safeParse(JSON.parse(t.payload));
      if (kq.success && kq.data.nonce && dk(kq.data)) {
        clearTimeout(h);
        bo();
        ok(kq.data);
      }
    };
    const bo = () => {
      const i = nghe.indexOf(f);
      if (i >= 0) nghe.splice(i, 1);
    };
    nghe.push(f);
  });
}

// Chờ một nhatky / canhbao thỏa điều kiện (đăng ký TRƯỚC khi gây ra sự kiện)
function choSuKien(
  kenh: "nhatky" | "canhbao",
  dk: (s: SuKien) => boolean,
  han: number,
): Promise<SuKien | null> {
  return new Promise((ok) => {
    const h = setTimeout(() => {
      bo();
      ok(null);
    }, han);
    const f = (t: Tin) => {
      if (!t.topic.endsWith("/" + kenh)) return;
      const k = SuKienSchema.safeParse(JSON.parse(t.payload));
      if (k.success && dk(k.data)) {
        clearTimeout(h);
        bo();
        ok(k.data);
      }
    };
    const bo = () => {
      const i = nghe.indexOf(f);
      if (i >= 0) nghe.splice(i, 1);
    };
    nghe.push(f);
  });
}

// tin: object -> JSON.stringify; chuỗi -> gửi THÔ y nguyên (ca tin rác do kẻ tấn công tự viết)
function guiChoPhanHoi(
  c: mqtt.MqttClient,
  tin: object | string,
  id: string,
  han: number,
): Promise<{ tho: string; treMs: number } | null> {
  return new Promise((ok) => {
    const luc = performance.now();
    const h = setTimeout(() => {
      bo();
      ok(null);
    }, han);
    const f = (t: Tin) => {
      if (!t.topic.endsWith("/phanhoi")) return;
      try {
        if (JSON.parse(t.payload).id !== id) return;
      } catch {
        return;
      }
      clearTimeout(h);
      bo();
      ok({ tho: t.payload, treMs: performance.now() - luc });
    };
    const bo = () => {
      const i = nghe.indexOf(f);
      if (i >= 0) nghe.splice(i, 1);
    };
    nghe.push(f);
    c.publish(
      `${goc}/lenh`,
      typeof tin === "string" ? tin : JSON.stringify(tin),
      { qos: 1 },
    );
  });
}

// Ký lệnh bằng nonce HIỆN TẠI (taoLenh của ky-lenh.ts), gửi, kết luận bằng ketLuanPhanHoi. Cập nhật
// nonceHt từ nonce_moi của phanhoi (chắc chắn hơn chờ trangthai). Trả cả `tin` để test phát lại.
type Kq = { ketLuan: string; lydo?: string; tin: LenhV2; tre?: number };
// Gửi một lần (ký bằng nonce hiện tại). nonce_cu vẫn cho nonce_moi thật trong phanhoi -> cập nhật nonceHt.
async function lenhKyMot(
  c: mqtt.MqttClient,
  vao: Omit<LenhCanTao, "nonce">,
  han: number,
): Promise<Kq> {
  const tin = taoLenh(kCua, NHA, CUA, { ...vao, nonce: nonceHt } as LenhCanTao);
  dangGuiLenh = true;
  try {
    const pr = await guiChoPhanHoi(c, tin, tin.id, han);
    if (!pr) return { ketLuan: "khong_tra_loi", tin };
    const kq = kiemPhanHoi(kCua, NHA, CUA, JSON.parse(pr.tho));
    if (kq.loai !== "hop_le")
      return { ketLuan: "phanhoi_" + kq.loai, tin, tre: pr.treMs };
    nonceHt = kq.phanHoi.nonce_moi; // nonce sau khi xử lý (nonce_cu vẫn kèm nonce hiện tại thật)
    return {
      ketLuan: ketLuanPhanHoi(kq.phanHoi),
      lydo: kq.phanHoi.lydo,
      tin,
      tre: pr.treMs,
    };
  } finally {
    dangGuiLenh = false;
  }
}
// Gửi + tự thử lại khi nhịp 60 s đổi nonce ngay giữa lúc tin đang bay (ketLuan "chet" = nonce_cu) hoặc
// tin lỡ. nonceHt đã được sửa đúng từ nonce_moi của phanhoi nonce_cu, nên lần sau trúng nonce. Các lệnh
// trong kịch bản đều KỲ VỌNG thành công, nên thử lại nonce_cu là đúng (không phải ca thử phát lại).
async function lenhKy(
  c: mqtt.MqttClient,
  vao: Omit<LenhCanTao, "nonce">,
  han = T_CHO_LENH,
): Promise<Kq> {
  let r = await lenhKyMot(c, vao, han);
  for (
    let i = 0;
    i < 3 && (r.ketLuan === "chet" || r.ketLuan === "khong_tra_loi");
    i++
  ) {
    if (r.ketLuan === "khong_tra_loi") await choTrangThai(6000); // chờ nonce mới nhất
    r = await lenhKyMot(c, vao, han);
  }
  return r;
}

const dungTt = (tt: TrangThaiV2) =>
  `cua=${tt.cua} che_do=${tt.che_do} sai=${tt.sai} so_the=${tt.so_the} muc_khoa=${tt.muc_khoa} hai_lop=${tt.hai_lop} con_lai=${tt.con_lai}`;

async function main() {
  await napMach();
  console.log("Nut Velxio:", nutGpio);
  const server = await noi("may-chu", "server");
  const keTanCong = await noi("ke-tan-cong", "ke-tan-cong");
  for (const c of [server, keTanCong]) {
    c.on("message", (topic, payload) => {
      // CHỈ tin của cửa đang thử: cửa khác cùng nhà (thiết bị giả cua-gia, cua-sau của người khác đang chạy)
      // mà lọt vào đây thì nonce/trạng thái của nó đè lên nonceHt / ttCuoi -> ký sai nonce, ca thử ra HỎNG oan
      if (!topic.startsWith(goc + "/")) return;
      const t = { topic, payload: payload.toString() };
      if (topic.endsWith("/trangthai")) {
        const k = TrangThaiV2Schema.safeParse(JSON.parse(t.payload));
        if (k.success && k.data.nonce) {
          ttCuoi = k.data;
          if (!dangGuiLenh) nonceHt = k.data.nonce; // bắt cả nhịp 60 s; không đè lúc đang chờ phanhoi
        }
      } else if (topic.endsWith("/nhatky")) {
        const k = SuKienSchema.safeParse(JSON.parse(t.payload));
        if (k.success) suKien.push(k.data);
      } else if (topic.endsWith("/canhbao")) {
        const k = SuKienSchema.safeParse(JSON.parse(t.payload));
        if (k.success) canhBao.push(k.data);
      }
      for (const f of [...nghe]) f(t);
    });
  }
  server.subscribe(`${goc}/#`, { qos: 1 });
  ghi(
    true,
    "noi broker TLS (may-chu + ke-tan-cong)",
    "mqtts://127.0.0.1:8883, kiem CA",
  );

  // 1) trangthai v2 có nonce
  const tt1 = await choTrangThai(90000);
  ghi(
    !!tt1,
    "trangthai co nonce + truong v2",
    tt1 ? dungTt(tt1) : "khong co trangthai",
  );

  // 2) lệnh mở ký đúng -> mở + phanhoi ký đúng; nhật ký có "mo" cách "tu_xa"
  {
    suKien.length = 0;
    const r = await lenhKy(server, { lenh: "mo" });
    const coNk = suKien.some((s) => s.su_kien === "mo" && s.cach === "tu_xa");
    ghi(
      r.ketLuan === "xong" && r.lydo === "da_mo" && coNk,
      "lenh mo ky dung -> mo + phanhoi ky dung + nhatky",
      `ketLuan=${r.ketLuan} lydo=${r.lydo} tre=${r.tre?.toFixed(0)}ms nhatky_mo=${coNk}`,
    );
    await choTrangThai(8000, (x) => x.cua === "khoa");
  }

  // 3) ký sai -> ky_sai; nonce giữ nguyên (lệnh thật sau đó vẫn mở)
  {
    const tin = taoLenh(kCua, NHA, CUA, { lenh: "mo", nonce: nonceHt });
    const hong = {
      ...tin,
      ky: tin.ky.slice(0, -1) + (tin.ky.slice(-1) === "0" ? "1" : "0"),
    };
    const pr = await guiChoPhanHoi(keTanCong, hong, tin.id, 8000);
    const r = pr ? kiemPhanHoi(kCua, NHA, CUA, JSON.parse(pr.tho)) : null;
    const laKySai = r?.loai === "hop_le" && r.phanHoi.lydo === "ky_sai";
    const r2 = await lenhKy(server, { lenh: "mo" });
    ghi(
      laKySai && r2.ketLuan === "xong",
      "ky sai -> ky_sai, nonce giu nguyen (lenh that van mo)",
      `ky_sai=${laKySai} lenh_that=${r2.ketLuan}`,
    );
    await choTrangThai(8000, (x) => x.cua === "khoa");
  }

  // 4) phát lại lệnh mở (ke-tan-cong). Cần một lệnh CHEN GIỮA (đổi idCuoi) trước khi phát lại, không thì
  //    firmware coi id trùng = bản gửi lại QoS 1 và bỏ IM LẶNG (bước 2), chưa tới bước nonce.
  {
    // mở thật (giữ lại tin để phát lại). Nhịp 60 s có thể đổi nonce ngay khi tin đang bay -> nonce_cu:
    // ký lại bằng nonce mới và thử lại tới khi mở được, rồi mới dùng tin đó làm "tin cũ" để phát lại.
    let r1 = await lenhKy(server, { lenh: "mo" });
    for (let i = 0; i < 3 && r1.lydo !== "da_mo"; i++) {
      await choTrangThai(6000);
      r1 = await lenhKy(server, { lenh: "mo" });
    }
    const cu = r1.tin;
    await choTrangThai(8000, (x) => x.cua === "khoa");
    const rChen = await lenhKy(server, { lenh: "trang_thai" }); // đổi idCuoi + nonce
    const p2 = await guiChoPhanHoi(keTanCong, cu, cu.id, 8000); // phát lại tin mo cũ
    const r2 = p2 ? kiemPhanHoi(kCua, NHA, CUA, JSON.parse(p2.tho)) : null;
    const nonceCu =
      r2?.loai === "hop_le" &&
      r2.phanHoi.lydo === "nonce_cu" &&
      ketLuanPhanHoi(r2.phanHoi) === "chet";
    ghi(
      r1.lydo === "da_mo" && rChen.ketLuan === "xong" && nonceCu,
      "phat lai lenh cu (ke-tan-cong) -> nonce_cu",
      `lan1=${r1.lydo} phatlai=${r2 && r2.loai === "hop_le" ? r2.phanHoi.lydo : r2?.loai}`,
    );
  }

  // 5) lệnh v1 trần (thiếu nonce/ky) -> sai_dinh_dang
  {
    const id = idMoi();
    const pr = await guiChoPhanHoi(keTanCong, { id, lenh: "mo" }, id, 8000);
    const r = pr ? kiemPhanHoi(kCua, NHA, CUA, JSON.parse(pr.tho)) : null;
    ghi(
      r?.loai === "hop_le" && r.phanHoi.lydo === "sai_dinh_dang",
      "lenh v1 tran -> sai_dinh_dang",
      `lydo=${r && r.loai === "hop_le" ? r.phanHoi.lydo : r?.loai}`,
    );
  }

  // 5b) tin rác lồng sâu (ke-tan-cong). Bộ đọc JSON của firmware nhận tối đa 8 tầng (tính cả object gốc):
  //     8 tầng -> đọc được, trường lạ "x" -> sai_dinh_dang mang id của tin; 9 tầng và 32 tầng -> không đọc
  //     được -> sai_dinh_dang id "". Bản cũ nhận tới 32 tầng và đệ quy ăn thêm ~2,6 KB stack loop(): ở đây
  //     stack_loop_con (mức thấp nhất từ lúc boot) không được tụt quá 1 KB sau cả ba tin.
  {
    const truoc = await stackLoopCon();
    const long = (n: number) => "[".repeat(n) + "1" + "]".repeat(n);
    const kiem = (pr: { tho: string } | null, id: string) => {
      const r = pr ? kiemPhanHoi(kCua, NHA, CUA, JSON.parse(pr.tho)) : null;
      return (
        r?.loai === "hop_le" &&
        r.phanHoi.lydo === "sai_dinh_dang" &&
        r.phanHoi.id === id
      );
    };
    const id8 = idMoi();
    const p8 = await guiChoPhanHoi(
      keTanCong,
      `{"id":"${id8}","lenh":"mo","x":${long(7)}}`,
      id8,
      8000,
    );
    const p9 = await guiChoPhanHoi(
      keTanCong,
      `{"id":"${idMoi()}","lenh":"mo","x":${long(8)}}`,
      "",
      8000,
    );
    const p32 = await guiChoPhanHoi(
      keTanCong,
      `{"id":"${idMoi()}","lenh":"mo","x":${long(31)}}`,
      "",
      8000,
    );
    const sau = await stackLoopCon();
    const dung8 = kiem(p8, id8),
      dung9 = kiem(p9, ""),
      dung32 = kiem(p32, "");
    ghi(
      dung8 &&
        dung9 &&
        dung32 &&
        truoc !== null &&
        sau !== null &&
        truoc - sau < 1024,
      "tin long sau: 8 tang -> id cua tin, 9/32 tang -> id rong; stack loop on dinh",
      `8_tang=${dung8} 9_tang=${dung9} 32_tang=${dung32} stack_loop_con ${truoc} -> ${sau}`,
    );
  }

  // 6) [Velxio] quẹt thẻ lạ (DAT THE 2) 5 lần -> khóa tạm 30 s (muc_khoa 1)
  {
    canhBao.length = 0;
    const pKhoa = choTrangThai(
      20000,
      (x) => x.che_do === "khoa_tam" && x.muc_khoa === 1,
    ); // đăng ký TRƯỚC khi nhấn
    for (let i = 0; i < 5; i++) {
      await nhanNut("DAT THE 2");
      await nghi(1900); // > 1,5 s chip giữ thẻ: mỗi lần là một thẻ MỚI (có nhấc ra giữa 2 lần)
    }
    const ttKhoa = await pKhoa;
    const coCanhBao = canhBao.some((s) => s.su_kien === "khoa_tam");
    ghi(
      !!ttKhoa && ttKhoa.con_lai > 0 && coCanhBao,
      "sai 5 lan -> khoa tam 30 s (muc 1)",
      ttKhoa
        ? `${dungTt(ttKhoa)} canhbao_khoa=${coCanhBao}`
        : "khong vao khoa_tam",
    );
  }

  // 7) [Velxio] reset trong lúc khóa -> ESP32 khởi động lại, KHÓA LẠI (NVS giữ dang_khoa + muc_khoa).
  //    Chứng cứ khởi động lại: boot TĂNG + uptime nhỏ (lệnh Serial reset = ESP.restart, là boot sạch nên
  //    Velxio không đếm là "reboot" của riêng nó — dùng boot/uptime của chính firmware).
  {
    const bootTruoc = ttCuoi?.boot ?? 1;
    // Chứng cứ khởi động lại mà KHÔNG phụ thuộc thời điểm nối lại (TLS trên Velxio có lúc chậm, khóa 30 s
    // có thể hết trước khi server thấy trangthai): firmware khi boot với NVS dang_khoa=1 gọi vaoKhoaTam
    // (doKhoiDong) và ghi một canhbao khoa_tam với lydo "Khoi dong lai luc khoa tam ... (muc 1)". Bắt
    // CHÍNH sự kiện đó (boot > bootTruoc) là bằng chứng "reset -> khóa lại đủ, NVS giữ muc_khoa".
    canhBao.length = 0;
    const pBoot = new Promise<SuKien | null>((ok) => {
      const h = setTimeout(() => {
        bo();
        ok(null);
      }, 90000);
      const f = (t: Tin) => {
        if (!t.topic.endsWith("/canhbao") && !t.topic.endsWith("/nhatky"))
          return;
        const k = SuKienSchema.safeParse(JSON.parse(t.payload));
        if (
          k.success &&
          k.data.su_kien === "khoa_tam" &&
          k.data.boot > bootTruoc &&
          (k.data.lydo || "").includes("Khoi dong")
        ) {
          clearTimeout(h);
          bo();
          ok(k.data);
        }
      };
      const bo = () => {
        const i = nghe.indexOf(f);
        if (i >= 0) nghe.splice(i, 1);
      };
      nghe.push(f);
    });
    await goSerial("reset\n");
    const skBoot = await pBoot;
    ghi(
      !!skBoot,
      "reset trong luc khoa -> van khoa (NVS giu muc_khoa)",
      skBoot
        ? `su_kien khoa_tam boot ${bootTruoc}->${skBoot.boot}: "${skBoot.lydo}"`
        : "khong thay khoa lai khi boot",
    );
  }

  // 8) để lock 30 s hết tự nhiên (muc_khoa giữ 1), rồi sai 5 lần nữa -> khóa 60 s (muc_khoa 2)
  {
    const ttHet = await choTrangThai(45000, (x) => x.che_do !== "khoa_tam");
    const pKhoa2 = choTrangThai(
      20000,
      (x) => x.che_do === "khoa_tam" && x.muc_khoa === 2,
    );
    for (let i = 0; i < 5; i++) {
      await nhanNut("DAT THE 2");
      await nghi(1900);
    }
    const ttKhoa2 = await pKhoa2;
    ghi(
      !!ttHet && !!ttKhoa2 && ttKhoa2.con_lai > 40,
      "lan sau khoa 60 s (muc 2 - tang dan)",
      ttKhoa2 ? dungTt(ttKhoa2) : "khong len muc 2",
    );
  }

  // 9) huy_khoa_tam ký -> hết khóa, muc_khoa về 0
  {
    const pHet = choTrangThai(
      8000,
      (x) => x.che_do !== "khoa_tam" && x.muc_khoa === 0,
    );
    const r = await lenhKy(server, { lenh: "huy_khoa_tam" });
    const ttHet = await pHet;
    ghi(
      r.ketLuan === "xong" && r.lydo === "da_huy_khoa_tam" && !!ttHet,
      "huy_khoa_tam ky -> het khoa, muc 0",
      `ketLuan=${r.ketLuan} ${ttHet ? dungTt(ttHet) : "van khoa"}`,
    );
  }

  // 10) them_the tu xa (lenh ky) rồi [Velxio] quẹt thẻ mới (DAT THE 2 = DE:AD:BE:EF) -> mở
  {
    const soTruoc = ttCuoi?.so_the ?? 0;
    const pThem = choTrangThai(8000, (x) => x.so_the === soTruoc + 1);
    const r = await lenhKy(server, { lenh: "them_the", uid: "DE:AD:BE:EF" });
    const ttThem = await pThem;
    suKien.length = 0;
    const pMo = choTrangThai(8000, (x) => x.cua === "mo");
    await nhanNut("DAT THE 2");
    const ttMo = await pMo;
    const coNk = suKien.some((s) => s.su_kien === "mo" && s.cach === "the");
    ghi(
      r.ketLuan === "xong" && !!ttThem && !!ttMo && coNk,
      "them_the tu xa -> quet the moi -> mo",
      `them=${r.lydo} so_the=${ttThem?.so_the} mo=${!!ttMo} nhatky_the=${coNk}`,
    );
    await choTrangThai(8000, (x) => x.cua === "khoa");
  }

  // 11) chế độ 2 lớp: bật; quẹt thẻ (lớp 1) -> chờ vân tay; đặt NGON 1 (ID1 hợp lệ) -> mở
  {
    const pBat = choTrangThai(8000, (x) => x.hai_lop === true);
    const rBat = await lenhKy(server, { lenh: "che_do_2_lop", bat: true });
    const ttBat = await pBat;
    suKien.length = 0;
    const pMo = choTrangThai(12000, (x) => x.cua === "mo");
    await nhanNut("DAT THE 2"); // lớp 1: thẻ đúng
    await nghi(2500);
    await nhanNut("NGON 1"); // lớp 2: vân tay ID1 (đăng ký sẵn trong chip)
    const ttMo = await pMo;
    const coNk = suKien.some((s) => s.su_kien === "mo" && s.cach === "van_tay");
    ghi(
      rBat.ketLuan === "xong" && !!ttBat && !!ttMo && coNk,
      "che do 2 lop: the + van tay -> mo",
      `bat=${rBat.lydo} hai_lop=${ttBat?.hai_lop} mo=${!!ttMo} nhatky_vt=${coNk}`,
    );
    await choTrangThai(8000, (x) => x.cua === "khoa");
    const pTat = choTrangThai(8000, (x) => x.hai_lop === false);
    const rTat = await lenhKy(server, { lenh: "che_do_2_lop", bat: false });
    const ttTat = await pTat;
    ghi(
      rTat.ketLuan === "xong" && !!ttTat,
      "che do 2 lop: tat",
      `tat=${rTat.lydo} hai_lop=${ttTat?.hai_lop}`,
    );
  }

  // 11b) dk_van_tay từ xa ở ID 100 (>= 64): đặt NGON 2 hai lần -> nhatky dk_van_tay; quét NGON 2 -> MỞ.
  //      Bắt lỗi thiếu getParameters(): thư viện Adafruit để capacity = 64 nên fingerSearch() chỉ tìm ID 0..63
  //      (chip AS608 tôn trọng StartPage/PageNum như cảm biến thật) -> ID 100 lưu được mà không bao giờ khớp.
  {
    const pDk = choSuKien(
      "nhatky",
      (s) => s.su_kien === "dk_van_tay" && s.cach === "tu_xa" && s.ma === "100",
      30000,
    );
    const tu = await viTriSerial();
    const r = await lenhKy(server, { lenh: "dk_van_tay", vt: 100 });
    let vt = await choSerial("\\[DK\\] Dang ky ID 100", tu, 10);
    if (vt !== null) {
      await nhanNut("NGON 2");
      vt = await choSerial("\\[DK\\] Dat LAI", vt, 15);
    }
    if (vt !== null) {
      await nghi(300);
      await nhanNut("NGON 2");
    }
    const skDk = await pDk;
    await nghi(2500); // chip nhấc ngón sau 1,5 s; firmware thấy "không có ngón" rồi mới quét lần kế
    const pMo = choSuKien(
      "nhatky",
      (s) => s.su_kien === "mo" && s.cach === "van_tay" && s.ma === "100",
      10000,
    );
    await nhanNut("NGON 2");
    const skMo = await pMo;
    ghi(
      r.ketLuan === "xong" && r.lydo === "cho_dat_ngon" && !!skDk && !!skMo,
      "dk_van_tay tu xa ID 100 (>= 64) -> dat ngon 2 lan -> quet -> mo",
      `dk=${r.lydo} nhatky_dk=${!!skDk} mo_bang_vt_100=${!!skMo}`,
    );
    await choTrangThai(8000, (x) => x.cua === "khoa");
  }

  // 11c) dk_van_tay từ xa THẤT BẠI (lần 1 NGON 2, lần 2 NGON 1 -> 2 lần không khớp). Lệnh đã trả
  //      cho_dat_ngon (ok) từ trước, nên kết quả hỏng phải tới server: nhatky + canhbao tu_choi, cach tu_xa,
  //      ma = ID — không thì người bấm trên dashboard chờ mãi.
  {
    const laHong = (s: SuKien) =>
      s.su_kien === "tu_choi" && s.cach === "tu_xa" && s.ma === "101";
    const pNk = choSuKien("nhatky", laHong, 30000);
    const pCb = choSuKien("canhbao", laHong, 30000);
    const tu = await viTriSerial();
    const r = await lenhKy(server, { lenh: "dk_van_tay", vt: 101 });
    let vt = await choSerial("\\[DK\\] Dang ky ID 101", tu, 10);
    if (vt !== null) {
      await nhanNut("NGON 2");
      vt = await choSerial("\\[DK\\] Dat LAI", vt, 15);
    }
    if (vt !== null) {
      await nghi(300);
      await nhanNut("NGON 1");
    }
    const [nk, cb] = await Promise.all([pNk, pCb]);
    ghi(
      r.ketLuan === "xong" &&
        r.lydo === "cho_dat_ngon" &&
        !!nk &&
        !!cb &&
        (nk?.lydo ?? "").includes("that bai"),
      "dk_van_tay tu xa that bai -> nhatky + canhbao tu_choi (tu_xa)",
      `dk=${r.lydo} nhatky="${nk?.lydo}" canhbao=${!!cb}`,
    );
  }

  // 12) nhịp 60 s: trangthai kế tiếp mang nonce KHÁC mà không cần lệnh nào
  {
    const truoc = nonceHt;
    console.log(`         ... cho nhip 60 s (nonce ${truoc})`);
    const ttNhip = await choTrangThai(80000, (x) => x.nonce !== truoc);
    ghi(
      !!ttNhip,
      "nhip 60 s doi nonce (heartbeat)",
      ttNhip ? `${truoc} -> ${ttNhip.nonce}` : "nonce khong doi trong 80 s",
    );
  }

  // 13) đo trễ "lệnh mở -> phanhoi" n lần. Nhịp 60 s có lúc đổi nonce ngay giữa lúc lệnh đang bay ->
  //    nonce_cu (chet): đó là đúng giao thức, không tính vào số đo, ký lại bằng nonce mới và thử tiếp.
  const tre: number[] = [];
  let thu = 0;
  while (tre.length < SO_DO_TRE && thu < SO_DO_TRE * 2) {
    thu++;
    const r = await lenhKy(server, { lenh: "mo" });
    if (r.ketLuan === "xong" && typeof r.tre === "number") tre.push(r.tre);
    else
      console.log(
        `         (bo mot lan do: ${r.ketLuan} - nhip 60 s doi nonce giua chung)`,
      );
    await choTrangThai(8000, (x) => x.cua === "khoa");
  }
  tre.sort((a, b) => a - b);
  const trungVi = tre.length ? tre[Math.floor((tre.length - 1) / 2)] : NaN;
  const p95 = tre.length
    ? tre[Math.min(tre.length - 1, Math.ceil(0.95 * tre.length) - 1)]
    : NaN;
  ghi(
    tre.length >= SO_DO_TRE - 1,
    `do tre "lenh mo -> phanhoi" n=${SO_DO_TRE}`,
    `nhan ${tre.length}, min ${tre[0]?.toFixed(0)} trung vi ${trungVi?.toFixed(0)} p95 ${p95?.toFixed(0)} max ${tre[tre.length - 1]?.toFixed(0)} ms`,
  );

  console.log(`\n===== ${soDat} DAT / ${soHong} HONG =====`);
  console.log(
    `Do tre n=${tre.length}: trung vi ${trungVi?.toFixed(1)} ms, p95 ${p95?.toFixed(1)} ms, min ${tre[0]?.toFixed(1)}, max ${tre[tre.length - 1]?.toFixed(1)} ms`,
  );
  if (FILE_RA)
    writeFileSync(
      FILE_RA,
      JSON.stringify(
        {
          cua: CUA,
          so_dat: soDat,
          so_hong: soHong,
          ket,
          do_tre: {
            n: tre.length,
            trung_vi_ms: trungVi,
            p95_ms: p95,
            min_ms: tre[0],
            max_ms: tre[tre.length - 1],
            mau_ms: tre.map((x) => Math.round(x)),
          },
        },
        null,
        2,
      ),
    );
  server.end(true);
  keTanCong.end(true);
  process.exit(soHong === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("LOI:", e);
  process.exit(2);
});
