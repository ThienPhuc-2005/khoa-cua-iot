// Thư viện chung cho các script kiểm thử hệ thống (giai đoạn F): nói chuyện với server dashboard ĐANG CHẠY
// qua đúng các đường /api mà trình duyệt dùng (lớp gác: Origin + X-Khoa-Cua + JSON, cookie phiên), nghe SSE
// /api/su-kien, và lái firmware trên Velxio qua cổng điều khiển của wokwi/chay-velxio.py (--dieu-khien).
//
// Script KHÔNG giữ khóa, KHÔNG nối broker, KHÔNG tự ký: mọi lệnh đi qua POST /api/lenh của server (luật 10:
// chỉ một tiến trình ký). Vì vậy chạy được cùng lúc với server mà không phá luật nào.
//
// Mật khẩu web dùng cho kiểm thử: khoa-cua/bi-mat/mat-khau-web-thu.txt (gitignore). Dòng 1 = quản trị,
// dòng 2 = tài khoản "xem". Chưa có mật khẩu quản trị trên server thì tạo ngẫu nhiên, ghi file rồi mới gửi.
// Không bao giờ in mật khẩu.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

export const GOC = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const TEP_MAT_KHAU = resolve(GOC, "bi-mat", "mat-khau-web-thu.txt");
export const MAY = process.env.KHOA_CUA_URL ?? "http://localhost:5320";
export const NHA = JSON.parse(
  readFileSync(resolve(GOC, "dashboard", "du-lieu", "cau-hinh.json"), "utf8"),
).nha;

export const nghi = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ mật khẩu thử
export function docMatKhau() {
  if (!existsSync(TEP_MAT_KHAU)) return { quanTri: null, xem: null };
  const dong = readFileSync(TEP_MAT_KHAU, "utf8").split(/\r?\n/);
  return { quanTri: dong[0] || null, xem: dong[1] || null };
}
function ghiMatKhau(m) {
  writeFileSync(TEP_MAT_KHAU, `${m.quanTri ?? ""}\n${m.xem ?? ""}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}
export const matKhauNgauNhien = () => randomBytes(18).toString("base64url"); // 24 ký tự

// ------------------------------------------------------------------ phiên HTTP
export class PhienWeb {
  constructor(url = MAY) {
    this.url = url;
    this.cookie = null;
  }
  async goi(phuongThuc, duong, than) {
    const h = { Origin: this.url, "X-Khoa-Cua": "1" };
    if (phuongThuc !== "GET") h["Content-Type"] = "application/json";
    if (this.cookie) h.Cookie = this.cookie;
    const r = await fetch(this.url + duong, {
      method: phuongThuc,
      headers: h,
      body: than === undefined ? undefined : JSON.stringify(than),
    });
    for (const c of r.headers.getSetCookie?.() ?? []) {
      const m = /^khoacua_phien=([^;]*)/.exec(c);
      if (m && /Path=\/(;|$)/i.test(c))
        this.cookie = m[1] ? `khoacua_phien=${m[1]}` : null;
    }
    const chu = await r.text();
    let json = null;
    try {
      json = JSON.parse(chu);
    } catch {
      /* CSV / trang HTML */
    }
    return { ma: r.status, json, chu, headers: r.headers };
  }
  get(d) {
    return this.goi("GET", d);
  }
  post(d, b = {}) {
    return this.goi("POST", d, b);
  }
  del(d, b = {}) {
    return this.goi("DELETE", d, b);
  }
  /** Gửi lệnh ký qua server, chờ kết luận. Trả {ma, kq, msClient}. */
  async lenh(cua, lenh, thamso) {
    const dau = performance.now();
    const r = await this.post("/api/lenh", {
      cua,
      lenh,
      ...(thamso ? { thamso } : {}),
      cho: true,
    });
    return {
      ma: r.ma,
      kq: r.json?.ketQua ?? null,
      loi: r.json?.loi ?? null,
      maLoi: r.json?.ma ?? null,
      msClient: performance.now() - dau,
    };
  }
  /** Thao tác lên thiết bị giả TS. */
  tbg(hanhDong) {
    return this.post("/api/thiet-bi-gia", hanhDong);
  }
}

/** Đăng nhập quản trị (tạo mật khẩu lần đầu nếu server chưa có). */
export async function dangNhapQuanTri(url = MAY) {
  const p = new PhienWeb(url);
  const tt = (await p.get("/api/trang-thai-dang-nhap")).json;
  const mk = docMatKhau();
  if (!tt.daCoMatKhau) {
    if (!mk.quanTri) {
      mk.quanTri = matKhauNgauNhien();
      ghiMatKhau(mk); // ghi TRƯỚC khi gửi: không bao giờ có mật khẩu trên server mà không ai biết
    }
    const r = await p.post("/api/tao-mat-khau", { mat_khau: mk.quanTri });
    if (r.ma !== 200)
      throw new Error(`tao mat khau loi ${r.ma}: ${r.json?.loi}`);
    return p;
  }
  if (!mk.quanTri)
    throw new Error(
      `server da co mat khau quan tri nhung ${TEP_MAT_KHAU} khong co — khong doan`,
    );
  const r = await p.post("/api/dang-nhap", {
    ten: "quan_tri",
    mat_khau: mk.quanTri,
  });
  if (r.ma !== 200) throw new Error(`dang nhap loi ${r.ma}: ${r.json?.loi}`);
  return p;
}

/** Bảo đảm có tài khoản "xem" (mật khẩu dòng 2 của file) và đăng nhập bằng nó. */
export async function dangNhapXem(quanTri, url = MAY) {
  const mk = docMatKhau();
  if (!mk.xem) {
    mk.xem = matKhauNgauNhien();
    ghiMatKhau(mk);
  }
  const p = new PhienWeb(url);
  let r = await p.post("/api/dang-nhap", { ten: "xem", mat_khau: mk.xem });
  if (r.ma === 200) return p;
  const dat = await quanTri.post("/api/mat-khau-xem", { mat_khau: mk.xem });
  if (dat.ma !== 200) throw new Error(`dat mat khau xem loi ${dat.ma}`);
  r = await p.post("/api/dang-nhap", { ten: "xem", mat_khau: mk.xem });
  if (r.ma !== 200)
    throw new Error(`dang nhap xem loi ${r.ma}: ${r.json?.loi}`);
  return p;
}

// ------------------------------------------------------------------ SSE
/**
 * Nghe /api/su-kien. Mỗi sự kiện: {ten, du, luc (ms giờ thật lúc script nhận)}. Giữ toàn bộ trong `ds`.
 * `cho(dk, han)` trả sự kiện ĐẦU TIÊN thỏa dk tới SAU lúc gọi (đăng ký trước khi gây ra sự kiện).
 */
export function ngheSuKien(phien) {
  const ds = [];
  const cho = [];
  const benNghe = []; // gọi với MỌI sự kiện, trước các bộ chờ (cập nhật trạng thái đồng bộ)
  const ac = new AbortController();
  let moXong;
  const daMo = new Promise((r) => (moXong = r));
  (async () => {
    const r = await fetch(`${phien.url}/api/su-kien`, {
      headers: { Cookie: phien.cookie ?? "" },
      signal: ac.signal,
    });
    moXong(r.status);
    const doc = r.body.getReader();
    const giai = new TextDecoder();
    let dem = "";
    for (;;) {
      const { value, done } = await doc.read();
      if (done) break;
      dem += giai.decode(value, { stream: true });
      let i;
      while ((i = dem.indexOf("\n\n")) >= 0) {
        const khoi = dem.slice(0, i);
        dem = dem.slice(i + 2);
        let ten = "message";
        let du = "";
        for (const d of khoi.split("\n")) {
          if (d.startsWith("event: ")) ten = d.slice(7);
          else if (d.startsWith("data: ")) du += d.slice(6);
        }
        if (!du) continue;
        let gt;
        try {
          gt = JSON.parse(du);
        } catch {
          continue;
        }
        const sk = { ten, du: gt, luc: Date.now(), t: performance.now() };
        ds.push(sk);
        for (const f of benNghe) f(sk);
        for (const c of [...cho])
          if (c.dk(sk)) {
            cho.splice(cho.indexOf(c), 1);
            clearTimeout(c.hen);
            c.ok(sk);
          }
      }
    }
  })().catch((e) => {
    if (e.name !== "AbortError") console.error("SSE loi:", e.message);
  });
  return {
    ds,
    daMo,
    /** Gọi f với mọi sự kiện; trả hàm gỡ bộ nghe. */
    nghe: (f) => {
      benNghe.push(f);
      return () => {
        const i = benNghe.indexOf(f);
        if (i >= 0) benNghe.splice(i, 1);
      };
    },
    cho(dk, han = 15000) {
      return new Promise((ok) => {
        const c = {
          dk,
          ok,
          hen: setTimeout(() => {
            cho.splice(cho.indexOf(c), 1);
            ok(null);
          }, han),
        };
        cho.push(c);
      });
    },
    dung: () => ac.abort(),
  };
}

/** Đọc tin MQTT trong sự kiện SSE "tin": {cua, kenh, json, nhanLuc} hoặc null. */
export function tinMqtt(sk) {
  if (sk.ten !== "tin") return null;
  const [, , cua, kenh] = sk.du.topic.split("/");
  let json = null;
  try {
    json = JSON.parse(sk.du.noiDung);
  } catch {
    /* ketnoi = "online"/"offline" */
  }
  return { cua, kenh, json, tho: sk.du.noiDung, nhanLuc: sk.du.nhanLuc };
}
export const laTin =
  (cua, kenh, dk = () => true) =>
  (sk) => {
    const t = tinMqtt(sk);
    return !!t && t.cua === cua && t.kenh === kenh && dk(t.json ?? t.tho, t);
  };

// ------------------------------------------------------------------ Velxio (chay-velxio.py --dieu-khien)
export function velxio(url = process.env.VELXIO_DK ?? "http://127.0.0.1:8799") {
  const nut = {};
  const get = (d) => fetch(url + d).then((r) => r.json());
  const post = (d, b) =>
    fetch(url + d, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    }).then((r) => r.json());
  return {
    url,
    async napMach() {
      for (const n of (await get("/mach")).nut) nut[n.nhan] = n.gpio;
      return { ...nut };
    },
    async nhan(nhan, giu = 250) {
      if (nut[nhan] === undefined) throw new Error(`khong co nut ${nhan}`);
      return post("/buoc", { nut: nut[nhan], giu_ms: giu });
    },
    serial: (chu) => post("/buoc", { serial: chu }),
    trangThai: () => get("/trang-thai"),
    async choSerial(mau, tu, han = 20) {
      const r = await post("/buoc", { cho: mau, tu, han });
      const k = r.ket_qua?.[0];
      return k?.khop ? k : null;
    },
    docSerial: (tu) => get(`/serial?tu=${tu}`),
  };
}

// ------------------------------------------------------------------ số liệu
export function thongKeTre(ms) {
  const a = [...ms].sort((x, y) => x - y);
  const n = a.length;
  if (!n) return null;
  const trungVi = n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
  const p95 = a[Math.min(n - 1, Math.ceil(0.95 * n) - 1)]; // hạng gần nhất
  const tb = a.reduce((s, x) => s + x, 0) / n;
  return {
    n,
    trung_vi: +trungVi.toFixed(1),
    p95: +p95.toFixed(1),
    min: +a[0].toFixed(1),
    max: +a[n - 1].toFixed(1),
    trung_binh: +tb.toFixed(1),
  };
}

export const gio = (ms = Date.now()) =>
  new Date(ms).toLocaleTimeString("vi-VN", { hour12: false });
