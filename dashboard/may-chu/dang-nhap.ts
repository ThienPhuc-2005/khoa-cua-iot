// Đăng nhập web (OWASP IoT I1: giao diện web không được để trống mật khẩu, phải khóa khi đoán liên tục).
//
// - Một tài khoản quản trị ("quan_tri"), tùy chọn thêm tài khoản "xem" (chỉ đọc: chỉ GET).
// - Lần chạy đầu chưa có mật khẩu → giao diện hiện "Tạo mật khẩu quản trị" (≥ 10 ký tự). Không có mật
//   khẩu mặc định nào cả.
// - Mật khẩu băm scrypt (N=2^15, r=8, p=1, muối 16 byte ngẫu nhiên), lưu du-lieu/tai-khoan-web.json
//   (gitignore). File hỏng → ném lỗi, KHÔNG coi như "chưa có mật khẩu" (không thì ai cũng tạo lại được).
// - Phiên: id ngẫu nhiên 32 byte (base64url) trong cookie HttpOnly; SameSite=Strict; Path=/; hết hạn
//   tuyệt đối sau 12 h. Server chỉ giữ SHA-256 của id, trong RAM (khởi động lại = đăng nhập lại).
// - Sai 5 lần → khóa 5 phút, đếm theo từng IP VÀ toàn cục (server chỉ nghe loopback nên IP gần như
//   luôn là 127.0.0.1 / ::1 — đếm toàn cục để đổi qua lại giữa hai địa chỉ không lách được). Đang khóa
//   thì không kiểm mật khẩu. Các lần kiểm mật khẩu chạy LẦN LƯỢT (`lanLuot`) nên gửi song song cũng không
//   vượt được 5 lần. So băm bằng timingSafeEqual; tài khoản không có vẫn băm thử một lần cho đều thời gian.
import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import {
  MAU_BI_MAT_TOTP,
  kiemTotp,
  taoBiMatTotp,
  taoUriTotp,
} from "./totp.ts";

export const TEN_COOKIE = "khoacua_phien";
export const MAT_KHAU_TOI_THIEU = 10;
export const MAT_KHAU_TOI_DA = 200;
export const SAI_TOI_DA = 5;
export const KHOA_MS = 5 * 60_000;
export const PHIEN_MS = 12 * 3600_000;
const MAU_ID_PHIEN = /^[A-Za-z0-9_-]{43}$/; // 32 byte base64url

export type VaiTroWeb = "quan_tri" | "xem";
export type Phien = {
  vaiTro: VaiTroWeb;
  taoLuc: number;
  hetHan: number;
  ip: string;
  /** SHA-256 của id phiên (hex) — để đóng SSE của đúng phiên khi đăng xuất. */
  khoa: string;
};

const BamSchema = z
  .object({
    thuat_toan: z.literal("scrypt"),
    N: z.number().int().min(1024),
    r: z.number().int().min(1),
    p: z.number().int().min(1),
    muoi: z.string().regex(/^[0-9a-f]{32}$/),
    bam: z.string().regex(/^[0-9a-f]{128}$/),
    cap_nhat: z.number(),
  })
  .strict();
type Bam = z.infer<typeof BamSchema>;

const TotpSchema = z
  .object({
    bi_mat: z.string().regex(MAU_BI_MAT_TOTP),
    bat_luc: z.number(),
    buoc_cuoi: z.number().int().optional(),
  })
  .strict();

const TepSchema = z
  .object({
    phien_ban: z.literal(1),
    tai_khoan: z
      .object({ quan_tri: BamSchema.optional(), xem: BamSchema.optional() })
      .strict(),
    totp: TotpSchema.optional(),
  })
  .strict();
type Tep = z.infer<typeof TepSchema>;

const CHO_TOTP_MS = 10 * 60_000;

export type ThamSoScrypt = { N: number; r: number; p: number };
const SCRYPT_MAC_DINH: ThamSoScrypt = { N: 2 ** 15, r: 8, p: 1 };

function bamScrypt(
  matKhau: string,
  muoi: Buffer,
  t: ThamSoScrypt,
): Promise<Buffer> {
  const tuyChon: ScryptOptions = {
    N: t.N,
    r: t.r,
    p: t.p,
    maxmem: 256 * t.N * t.r + 1024 * 1024,
  };
  return new Promise((ok, loi) =>
    scrypt(matKhau.normalize("NFC"), muoi, 64, tuyChon, (e, kq) =>
      e ? loi(e) : ok(kq),
    ),
  );
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export type KetQuaDangNhap =
  | { ok: true; id: string; phien: Phien }
  | {
      ok: false;
      ma: "sai" | "bi_khoa" | "chua_co_mat_khau" | "can_totp" | "sai_totp";
      conLaiGiay?: number;
    };

export type KetQuaDoiMatKhau =
  { ok: true } | { ok: false; loi: string; conLaiGiay?: number };

export type DangNhap = ReturnType<typeof taoDangNhap>;

export function taoDangNhap({
  duongDan,
  bayGio = Date.now,
  thamSo = SCRYPT_MAC_DINH,
  khoaToanCuc = true,
}: {
  duongDan: string;
  bayGio?: () => number;
  thamSo?: ThamSoScrypt;
  /**
   * true (mặc định loopback): khóa toàn cục theo từng vai trò sau 5 lần sai (chống lách giữa 127.0.0.1 và ::1).
   * false (sau reverse proxy VPS): chỉ khóa theo từng IP + vai trò sau 5 lần sai — KHÔNG khóa toàn cục để
   * bot quét từ IP khác không bao giờ khóa oan chủ nhà.
   */
  khoaToanCuc?: boolean;
}) {
  let tep: Tep = { phien_ban: 1, tai_khoan: {} };
  if (existsSync(duongDan)) {
    let tho: unknown;
    try {
      tho = JSON.parse(readFileSync(duongDan, "utf8"));
    } catch {
      throw new Error(
        `${duongDan} hỏng (không phải JSON). Không tự tạo lại vì sẽ mở cửa cho người tạo mật khẩu mới — sửa hoặc xóa file bằng tay.`,
      );
    }
    const kq = TepSchema.safeParse(tho);
    if (!kq.success)
      throw new Error(
        `${duongDan} sai định dạng. Không tự tạo lại — sửa hoặc xóa file bằng tay.`,
      );
    tep = kq.data;
  }

  const phien = new Map<string, Phien>(); // sha256(id) -> phiên
  const sai = new Map<string, { lan: number; khoaDen: number }>(); // ip / "*" -> đếm sai
  const choTotp = new Map<string, { biMat: string; hetHan: number }>(); // khóa phiên -> bí mật tạm chờ xác nhận
  const ngheHet = new Set<(khoa: string) => void>();
  let bamGia: Promise<Bam> | null = null; // băm thử cho tài khoản không có (đều thời gian)

  // Mọi lần KIỂM MẬT KHẨU (đăng nhập, đổi mật khẩu) chạy LẦN LƯỢT, và kiểm khóa ngay trong phần lần lượt
  // đó. scrypt chạy bất đồng bộ: nếu kiểm khóa trước `await` rồi mới ghi sai sau khi băm xong, N request
  // gửi cùng lúc đều qua bước kiểm khóa và đều được băm + so thật — đoán được N mật khẩu mỗi 5 phút, bất
  // kể giới hạn 5 lần. Một người dùng, scrypt ~50–100 ms: chạy lần lượt không ai thấy chậm.
  let hang: Promise<unknown> = Promise.resolve();
  const lanLuot = <T>(f: () => Promise<T>): Promise<T> => {
    const p = hang.then(f, f);
    hang = p.catch(() => {});
    return p;
  };

  function ghiTep() {
    mkdirSync(dirname(duongDan), { recursive: true });
    const tam = `${duongDan}.${process.pid}.tmp`;
    writeFileSync(tam, JSON.stringify(tep, null, 2) + "\n", {
      encoding: "utf8",
      mode: 0o600,
    });
    renameSync(tam, duongDan);
  }

  async function taoBam(matKhau: string): Promise<Bam> {
    const muoi = randomBytes(16);
    const bam = await bamScrypt(matKhau, muoi, thamSo);
    return {
      thuat_toan: "scrypt",
      ...thamSo,
      muoi: muoi.toString("hex"),
      bam: bam.toString("hex"),
      cap_nhat: bayGio(),
    };
  }

  async function dungMatKhau(b: Bam | undefined, matKhau: string) {
    const dich =
      b ?? (await (bamGia ??= taoBam(randomBytes(24).toString("hex"))));
    const thu = await bamScrypt(matKhau, Buffer.from(dich.muoi, "hex"), dich);
    return (
      timingSafeEqual(thu, Buffer.from(dich.bam, "hex")) && b !== undefined
    );
  }

  function kiemMatKhauMoi(matKhau: unknown): string | null {
    if (typeof matKhau !== "string") return "mật khẩu phải là chuỗi";
    if (matKhau.trim().length === 0)
      return "mật khẩu không được chỉ gồm khoảng trắng";
    if ([...matKhau].length < MAT_KHAU_TOI_THIEU)
      return `mật khẩu phải có ít nhất ${MAT_KHAU_TOI_THIEU} ký tự`;
    if (matKhau.length > MAT_KHAU_TOI_DA) return "mật khẩu quá dài";
    return null;
  }

  // ------------------------------------------------------------ khóa khi sai nhiều (tách riêng theo vai trò)
  const cacKhoaSai = (ip: string, ten: VaiTroWeb) =>
    khoaToanCuc ? [`${ip}|${ten}`, `*|${ten}`] : [`${ip}|${ten}`];
  function conKhoa(ip: string, ten: VaiTroWeb): number {
    const t = bayGio();
    let den = 0;
    for (const k of cacKhoaSai(ip, ten))
      den = Math.max(den, sai.get(k)?.khoaDen ?? 0);
    return den > t ? Math.ceil((den - t) / 1000) : 0;
  }
  function ghiSai(ip: string, ten: VaiTroWeb) {
    for (const k of cacKhoaSai(ip, ten)) {
      const x = sai.get(k) ?? { lan: 0, khoaDen: 0 };
      x.lan += 1;
      if (x.lan >= SAI_TOI_DA) {
        x.lan = 0;
        x.khoaDen = bayGio() + KHOA_MS;
      }
      sai.set(k, x);
    }
    if (sai.size > 1000) {
      for (const [k, v] of sai)
        if (!k.startsWith("*|") && v.khoaDen < bayGio()) sai.delete(k);
    }
  }
  function xoaSai(ip: string, ten: VaiTroWeb) {
    for (const k of cacKhoaSai(ip, ten)) {
      const x = sai.get(k);
      if (x) x.lan = 0;
    }
  }

  // ------------------------------------------------------------ phiên
  function moPhien(
    vaiTro: VaiTroWeb,
    ip: string,
  ): { id: string; phien: Phien } {
    const id = randomBytes(32).toString("base64url");
    const khoa = sha256(id);
    const p: Phien = {
      vaiTro,
      taoLuc: bayGio(),
      hetHan: bayGio() + PHIEN_MS,
      ip,
      khoa,
    };
    phien.set(khoa, p);
    return { id, phien: p };
  }
  function dongPhien(khoa: string) {
    choTotp.delete(khoa);
    if (!phien.delete(khoa)) return;
    for (const f of ngheHet) f(khoa);
  }
  function donPhienHetHan() {
    const t = bayGio();
    for (const [k, p] of phien) if (p.hetHan <= t) dongPhien(k);
  }
  const hen = setInterval(donPhienHetHan, 60_000);
  hen.unref();

  return {
    daCoMatKhau: () => tep.tai_khoan.quan_tri !== undefined,
    coTaiKhoanXem: () => tep.tai_khoan.xem !== undefined,
    coTotp: () => tep.totp !== undefined,
    thongTinTotp: () => ({
      bat: tep.totp !== undefined,
      batLuc: tep.totp?.bat_luc ?? null,
    }),
    kiemMatKhauMoi,

    /** Lần chạy đầu: tạo mật khẩu quản trị và mở phiên luôn. Đã có mật khẩu → từ chối. */
    taoMatKhauDau(
      matKhau: unknown,
      ip: string,
    ): Promise<
      { ok: true; id: string; phien: Phien } | { ok: false; loi: string }
    > {
      return lanLuot(async () => {
        if (tep.tai_khoan.quan_tri)
          return { ok: false, loi: "đã có mật khẩu quản trị — hãy đăng nhập" };
        const loi = kiemMatKhauMoi(matKhau);
        if (loi) return { ok: false, loi };
        const b = await taoBam(matKhau as string);
        if (tep.tai_khoan.quan_tri)
          return { ok: false, loi: "đã có mật khẩu quản trị — hãy đăng nhập" };
        tep = { ...tep, tai_khoan: { ...tep.tai_khoan, quan_tri: b } };
        ghiTep();
        return { ok: true, ...moPhien("quan_tri", ip) };
      });
    },

    dangNhap(
      ten: VaiTroWeb,
      matKhau: unknown,
      ip: string,
      maTotp?: unknown,
    ): Promise<KetQuaDangNhap> {
      return lanLuot(async (): Promise<KetQuaDangNhap> => {
        if (!tep.tai_khoan.quan_tri)
          return { ok: false, ma: "chua_co_mat_khau" };
        const khoa = conKhoa(ip, ten); // trong phần lần lượt: thấy đủ kết quả của mọi lần thử trước
        if (khoa > 0) return { ok: false, ma: "bi_khoa", conLaiGiay: khoa };
        const dung =
          typeof matKhau === "string" &&
          matKhau.length <= MAT_KHAU_TOI_DA &&
          (await dungMatKhau(tep.tai_khoan[ten], matKhau));
        if (!dung) {
          ghiSai(ip, ten);
          const k = conKhoa(ip, ten);
          return k > 0
            ? { ok: false, ma: "bi_khoa", conLaiGiay: k }
            : { ok: false, ma: "sai" };
        }
        // Xác thực 2 bước (TOTP) cho tài khoản quản trị — chỉ hỏi SAU khi mật khẩu đã đúng (không lộ trạng thái 2FA)
        if (ten === "quan_tri" && tep.totp) {
          if (
            maTotp === undefined ||
            maTotp === null ||
            (typeof maTotp === "string" && maTotp.trim() === "")
          )
            return { ok: false, ma: "can_totp" };
          const kq = kiemTotp(
            tep.totp.bi_mat,
            maTotp,
            bayGio(),
            tep.totp.buoc_cuoi ?? -1,
          );
          if (!kq.ok) {
            ghiSai(ip, ten);
            const k = conKhoa(ip, ten);
            return k > 0
              ? { ok: false, ma: "bi_khoa", conLaiGiay: k }
              : { ok: false, ma: "sai_totp" };
          }
          tep = { ...tep, totp: { ...tep.totp, buoc_cuoi: kq.buoc } };
          ghiTep();
        }
        xoaSai(ip, ten);
        return { ok: true, ...moPhien(ten, ip) };
      });
    },

    /** id từ cookie → phiên còn hạn, hoặc null. */
    kiemPhien(id: string | null): Phien | null {
      if (!id || !MAU_ID_PHIEN.test(id)) return null;
      const khoa = sha256(id);
      const p = phien.get(khoa);
      if (!p) return null;
      if (p.hetHan <= bayGio()) {
        dongPhien(khoa);
        return null;
      }
      return p;
    },
    /** Phiên (theo khóa SHA-256) còn sống không — SSE hỏi mỗi nhịp keep-alive. */
    conSong(khoa: string): boolean {
      const p = phien.get(khoa);
      return p !== undefined && p.hetHan > bayGio();
    },

    dangXuat(id: string | null) {
      if (id && MAU_ID_PHIEN.test(id)) dongPhien(sha256(id));
    },

    /** Đổi mật khẩu quản trị: cần mật khẩu cũ (sai cũng tính vào khóa). Đóng mọi phiên khác. */
    doiMatKhau(
      p: Phien,
      cu: unknown,
      moi: unknown,
      ip: string,
    ): Promise<KetQuaDoiMatKhau> {
      return lanLuot(async (): Promise<KetQuaDoiMatKhau> => {
        if (p.vaiTro !== "quan_tri") return { ok: false, loi: "chỉ quản trị" };
        const khoa = conKhoa(ip, "quan_tri");
        if (khoa > 0)
          return { ok: false, loi: "đang bị khóa", conLaiGiay: khoa };
        const loi = kiemMatKhauMoi(moi);
        if (loi) return { ok: false, loi };
        const dung =
          typeof cu === "string" &&
          cu.length <= MAT_KHAU_TOI_DA &&
          (await dungMatKhau(tep.tai_khoan.quan_tri, cu));
        if (!dung) {
          ghiSai(ip, "quan_tri");
          return { ok: false, loi: "mật khẩu cũ không đúng" };
        }
        xoaSai(ip, "quan_tri");
        const b = await taoBam(moi as string);
        tep = { ...tep, tai_khoan: { ...tep.tai_khoan, quan_tri: b } };
        ghiTep();
        for (const k of [...phien.keys()]) if (k !== p.khoa) dongPhien(k);
        return { ok: true };
      });
    },

    /** Đặt (chuỗi) hoặc bỏ (null) tài khoản "xem". Đổi thì đóng mọi phiên "xem". */
    datMatKhauXem(
      p: Phien,
      matKhau: unknown,
    ): Promise<{ ok: true } | { ok: false; loi: string }> {
      return lanLuot(async () => {
        if (p.vaiTro !== "quan_tri") return { ok: false, loi: "chỉ quản trị" };
        let xem: Bam | undefined;
        if (matKhau !== null) {
          const loi = kiemMatKhauMoi(matKhau);
          if (loi) return { ok: false, loi };
          xem = await taoBam(matKhau as string);
        }
        tep = { ...tep, tai_khoan: { quan_tri: tep.tai_khoan.quan_tri, xem } };
        if (!xem) delete tep.tai_khoan.xem;
        ghiTep();
        for (const [k, x] of [...phien]) if (x.vaiTro === "xem") dongPhien(k);
        return { ok: true };
      });
    },

    /** Bước 1 bật 2FA: kiểm mật khẩu hiện tại → sinh bí mật TOTP tạm (hiệu lực 10 phút, chưa lưu đĩa). */
    khoiTaoTotp(
      p: Phien,
      matKhau: unknown,
      ip: string,
      nhaPhatHanh = "KhoaCua",
    ): Promise<
      | { ok: true; biMat: string; uri: string }
      | { ok: false; loi: string; conLaiGiay?: number }
    > {
      return lanLuot(async () => {
        if (p.vaiTro !== "quan_tri") return { ok: false, loi: "chỉ quản trị" };
        if (tep.totp)
          return { ok: false, loi: "xác thực 2 bước đã bật sẵn rồi" };
        const khoa = conKhoa(ip, "quan_tri");
        if (khoa > 0)
          return { ok: false, loi: "đang bị khóa", conLaiGiay: khoa };
        const dung =
          typeof matKhau === "string" &&
          matKhau.length <= MAT_KHAU_TOI_DA &&
          (await dungMatKhau(tep.tai_khoan.quan_tri, matKhau));
        if (!dung) {
          ghiSai(ip, "quan_tri");
          return { ok: false, loi: "mật khẩu hiện tại không đúng" };
        }
        xoaSai(ip, "quan_tri");
        const biMat = taoBiMatTotp();
        choTotp.set(p.khoa, { biMat, hetHan: bayGio() + CHO_TOTP_MS });
        return { ok: true, biMat, uri: taoUriTotp(biMat, "quan_tri", nhaPhatHanh) };
      });
    },

    /** Bước 2 bật 2FA: kiểm mã 6 số từ ứng dụng Authenticator → lưu đĩa và đóng mọi phiên khác. */
    xacNhanTotp(
      p: Phien,
      ma: unknown,
      ip: string,
    ): Promise<{ ok: true } | { ok: false; loi: string; conLaiGiay?: number }> {
      return lanLuot(async () => {
        if (p.vaiTro !== "quan_tri") return { ok: false, loi: "chỉ quản trị" };
        const khoa = conKhoa(ip, "quan_tri");
        if (khoa > 0)
          return { ok: false, loi: "đang bị khóa", conLaiGiay: khoa };
        const cho = choTotp.get(p.khoa);
        if (!cho || cho.hetHan <= bayGio()) {
          choTotp.delete(p.khoa);
          return {
            ok: false,
            loi: "mã thiết lập đã hết hạn — hãy tạo lại mã QR",
          };
        }
        const kq = kiemTotp(cho.biMat, ma, bayGio());
        if (!kq.ok) {
          ghiSai(ip, "quan_tri");
          return { ok: false, loi: "mã 6 chữ số không đúng" };
        }
        xoaSai(ip, "quan_tri");
        choTotp.delete(p.khoa);
        tep = {
          ...tep,
          totp: { bi_mat: cho.biMat, bat_luc: bayGio(), buoc_cuoi: kq.buoc },
        };
        ghiTep();
        for (const k of [...phien.keys()]) if (k !== p.khoa) dongPhien(k);
        return { ok: true };
      });
    },

    /** Tắt 2FA: đòi cả mật khẩu quản trị lẫn mã 6 số hiện tại. Đóng các phiên khác. */
    tatTotp(
      p: Phien,
      matKhau: unknown,
      ma: unknown,
      ip: string,
    ): Promise<{ ok: true } | { ok: false; loi: string; conLaiGiay?: number }> {
      return lanLuot(async () => {
        if (p.vaiTro !== "quan_tri") return { ok: false, loi: "chỉ quản trị" };
        if (!tep.totp) return { ok: false, loi: "xác thực 2 bước đang tắt" };
        const khoa = conKhoa(ip, "quan_tri");
        if (khoa > 0)
          return { ok: false, loi: "đang bị khóa", conLaiGiay: khoa };
        const dung =
          typeof matKhau === "string" &&
          matKhau.length <= MAT_KHAU_TOI_DA &&
          (await dungMatKhau(tep.tai_khoan.quan_tri, matKhau));
        if (!dung) {
          ghiSai(ip, "quan_tri");
          return { ok: false, loi: "mật khẩu hiện tại không đúng" };
        }
        const kq = kiemTotp(
          tep.totp.bi_mat,
          ma,
          bayGio(),
          tep.totp.buoc_cuoi ?? -1,
        );
        if (!kq.ok) {
          ghiSai(ip, "quan_tri");
          return { ok: false, loi: "mã 6 chữ số không đúng" };
        }
        xoaSai(ip, "quan_tri");
        const { totp: _bo, ...conLai } = tep;
        tep = conLai;
        ghiTep();
        for (const k of [...phien.keys()]) if (k !== p.khoa) dongPhien(k);
        return { ok: true };
      });
    },

    /** Báo khi một phiên kết thúc (đăng xuất / hết hạn / đổi mật khẩu) — để đóng SSE của phiên đó. */
    ngheHetPhien(f: (khoa: string) => void) {
      ngheHet.add(f);
      return () => ngheHet.delete(f);
    },

    soPhien: () => phien.size,

    dong() {
      clearInterval(hen);
    },
  };
}

export const cookiePhien = (id: string, anToan = false) =>
  `${TEN_COOKIE}=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${PHIEN_MS / 1000}${anToan ? "; Secure" : ""}`;
export const cookieXoa = (anToan = false) =>
  `${TEN_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${anToan ? "; Secure" : ""}`;
/** Xóa cookie cùng tên do trang khác cài với Path=/api (xem docCookieTatCa trong http.ts). */
export const cookieXoaChen = () =>
  `${TEN_COOKIE}=; SameSite=Strict; Path=/api; Max-Age=0`;
