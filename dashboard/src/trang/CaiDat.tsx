// Trang Cài đặt phong cách Home Assistant: 4 mục bên trái kèm đĩa tròn MDI + thẻ cài đặt 12px bên phải.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import {
  mdiAccessPointNetwork,
  mdiAccountKey,
  mdiChip,
  mdiDoor,
  mdiServerNetwork,
} from "@mdi/js";
import { MAT_KHAU_TOI_THIEU } from "../components/DangNhap";
import {
  Bang,
  BieuTuongTron,
  Chip,
  CongTac,
  KHUNG,
  MdiIcon,
  Muc,
  NUT_CHINH,
  NUT_NGUY_HIEM,
  NUT_PHU,
  O_NHAP,
  THE_HA,
} from "../components/ui";
import { goiApi } from "../lib/dung-mqtt";
import { nhanQuyenKy } from "../lib/he-thong";
import { baoLau } from "../lib/hien-thi";
import { useApp, useGoiApi } from "../lib/ngu-canh";

type CauHinhTep = {
  che_do: "rieng" | "cong_cong";
  nha: string;
  cua: { id: string; ten: string }[];
  broker_rieng: { host: string; cong: number };
  broker_cong_cong: { url: string };
  origin_tu_xa?: string;
};
type CauHinhTraVe = {
  cauHinh: CauHinhTep;
  canKhoiDongLai?: boolean;
  biMat: { ca: boolean; taiKhoan: boolean; kGoc: boolean };
  tep: string;
};

type MucCaiDat = "ket_noi" | "thiet_bi" | "tai_khoan" | "he_thong";
const MUC: { id: MucCaiDat; nhan: string; icon: string }[] = [
  { id: "ket_noi", nhan: "Kết nối & Cửa", icon: mdiAccessPointNetwork },
  { id: "thiet_bi", nhan: "Thiết bị đăng ký", icon: mdiChip },
  { id: "tai_khoan", nhan: "Mật khẩu & Quyền", icon: mdiAccountKey },
  { id: "he_thong", nhan: "Hệ thống", icon: mdiServerNetwork },
];

const MAU_TEN = /^[A-Za-z0-9-]{1,40}$/;

export default function CaiDat() {
  const { laQuanTri, ht, thongBao } = useApp();
  const goi = useGoiApi();
  const [muc, datMuc] = useState<MucCaiDat>("ket_noi");
  const [goc, datGoc] = useState<CauHinhTraVe | null>(null);
  const [nhap, datNhap] = useState<CauHinhTep | null>(null);
  const [congNhap, datCongNhap] = useState("8883");
  const [bao, datBao] = useState<{ ok: boolean; nhan: string } | null>(null);
  const [dangLuu, datDangLuu] = useState(false);

  const tai = useCallback(async () => {
    try {
      const r = await goi<CauHinhTraVe>("/api/cau-hinh");
      datGoc(r);
      datNhap(structuredClone(r.cauHinh));
      datCongNhap(String(r.cauHinh.broker_rieng.cong));
    } catch (e) {
      datBao({ ok: false, nhan: (e as Error).message });
    }
  }, [goi]);

  useEffect(() => {
    void tai();
  }, [tai]);

  const congHopLe =
    /^\d{1,5}$/.test(congNhap.trim()) &&
    Number(congNhap) >= 1 &&
    Number(congNhap) <= 65535;
  const nhapChuan = nhap
    ? {
        ...nhap,
        broker_rieng: {
          ...nhap.broker_rieng,
          cong: congHopLe ? Number(congNhap) : nhap.broker_rieng.cong,
        },
      }
    : null;
  const doi =
    JSON.stringify(nhapChuan) !== JSON.stringify(goc?.cauHinh) ||
    (goc !== null && congNhap.trim() !== String(goc.cauHinh.broker_rieng.cong));
  const originTrim = (nhap?.origin_tu_xa ?? "").trim();
  const originHopLe =
    originTrim === "" ||
    (() => {
      try {
        const u = new URL(originTrim);
        return u.protocol === "https:" && u.pathname === "/" && !u.search && !u.hash;
      } catch {
        return false;
      }
    })();
  const urlCongCongHopLe =
    !nhap ||
    nhap.che_do !== "cong_cong" ||
    /^(mqtts?|wss?):\/\/\S+$/i.test(nhap.broker_cong_cong.url.trim());
  const loiNhap = !nhap
    ? null
    : nhap.che_do === "rieng" && !nhap.broker_rieng.host.trim()
      ? "Địa chỉ broker không được trống"
      : nhap.che_do === "rieng" && !congHopLe
        ? "Cổng broker phải từ 1 đến 65535"
        : !urlCongCongHopLe
          ? "URL broker công cộng phải bắt đầu bằng mqtt://, mqtts://, ws:// hoặc wss://"
          : !MAU_TEN.test(nhap.nha)
            ? "Mã nhà chỉ gồm chữ, số, dấu gạch ngang (1–40 ký tự)"
            : !originHopLe
              ? "Origin từ xa phải có dạng https://ten-mien (không kèm đường dẫn)"
              : nhap.cua.length === 0
                ? "Cần ít nhất một cửa"
                : nhap.cua.some((c) => !MAU_TEN.test(c.id))
                  ? "ID cửa chỉ gồm chữ, số, dấu gạch ngang (1–40 ký tự)"
                  : nhap.cua.some((c) => !c.ten.trim())
                    ? "Tên cửa không được trống"
                    : new Set(nhap.cua.map((c) => c.id)).size !== nhap.cua.length
                      ? "ID cửa bị trùng"
                      : null;

  const luu = async (e: FormEvent) => {
    e.preventDefault();
    if (!nhapChuan || loiNhap) return;
    if (
      nhapChuan.che_do === "cong_cong" &&
      goc?.cauHinh.che_do !== "cong_cong" &&
      !confirm("Chuyển sang broker công cộng (không TLS)?")
    )
      return;
    datDangLuu(true);
    try {
      const r = await goi<{ canKhoiDongLai: boolean; cauHinh: CauHinhTep }>(
        "/api/cau-hinh",
        "POST",
        {
          ...nhapChuan,
          origin_tu_xa: originTrim,
          cua: nhapChuan.cua.map((c) => ({
            id: c.id.trim(),
            ten: c.ten.trim(),
          })),
        },
      );
      datBao({
        ok: true,
        nhan: r.canKhoiDongLai
          ? "Đã lưu. Khởi động lại server để áp dụng thay đổi broker / mã nhà."
          : "Đã lưu.",
      });
      await tai();
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
    } finally {
      datDangLuu(false);
    }
  };

  return (
    <div className={`${KHUNG} space-y-5`}>
      {!laQuanTri && <Bang mau="lam">Tài khoản chỉ xem.</Bang>}

      <div className="grid items-start gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav className={`${THE_HA} flex gap-1 overflow-x-auto p-1.5 md:flex-col`}>
          {MUC.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => datMuc(m.id)}
              className={`flex items-center gap-2.5 whitespace-nowrap rounded-[8px] px-3.5 py-2.5 text-left text-[14.5px] font-medium transition-colors ${
                muc === m.id
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
              }`}
            >
              <MdiIcon path={m.icon} size={20} />
              <span>{m.nhan}</span>
            </button>
          ))}
        </nav>

        <div className={`${THE_HA} max-w-[740px] p-5`}>
          {muc === "ket_noi" && (
            <form onSubmit={luu} className="grid gap-4">
              {goc?.canKhoiDongLai && (
                <Bang mau="vang">
                  Thay đổi broker / mã nhà đang chờ khởi động lại server.
                </Bang>
              )}

              {!nhap ? (
                <p className="text-[13.5px] text-[var(--ink-3)]">Đang tải…</p>
              ) : (
                <fieldset
                  disabled={!laQuanTri || dangLuu}
                  className="grid gap-4"
                >
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        ["rieng", "Broker riêng (TLS)", "Mosquitto · 8883"],
                        ["cong_cong", "Broker công cộng", "Không TLS"],
                      ] as const
                    ).map(([gt, nhan, moTa]) => {
                      const chon = nhap.che_do === gt;
                      return (
                        <label
                          key={gt}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-[10px] border p-3 text-[13.5px] transition-colors ${
                            chon
                              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                              : "border-[var(--border)] hover:bg-[var(--surface-hover)]"
                          }`}
                        >
                          <input
                            type="radio"
                            name="che-do"
                            checked={chon}
                            onChange={() => datNhap({ ...nhap, che_do: gt })}
                            className="mt-0.5 h-3.5 w-3.5"
                          />
                          <span>
                            <b className="block font-medium text-[var(--ink)]">
                              {nhan}
                            </b>
                            <span className="font-mono text-[12px] text-[var(--ink-2)]">
                              {moTa}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {nhap.che_do === "rieng" ? (
                    <div className="grid gap-3 sm:grid-cols-[1fr_7.5rem]">
                      <label className="grid gap-1 text-[13px]">
                        <span className="font-medium text-[var(--ink-2)]">
                          Địa chỉ broker riêng
                        </span>
                        <input
                          value={nhap.broker_rieng.host}
                          onChange={(e) =>
                            datNhap({
                              ...nhap,
                              broker_rieng: {
                                ...nhap.broker_rieng,
                                host: e.target.value,
                              },
                            })
                          }
                          className={`${O_NHAP} font-mono`}
                        />
                      </label>
                      <label className="grid gap-1 text-[13px]">
                        <span className="font-medium text-[var(--ink-2)]">
                          Cổng TLS
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={congNhap}
                          onChange={(e) =>
                            datCongNhap(e.target.value.replace(/\D/g, "").slice(0, 5))
                          }
                          placeholder="8883"
                          className={`${O_NHAP} font-mono`}
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="grid gap-1 text-[13px]">
                      <span className="font-medium text-[var(--ink-2)]">
                        URL broker công cộng
                      </span>
                      <input
                        value={nhap.broker_cong_cong.url}
                        onChange={(e) =>
                          datNhap({
                            ...nhap,
                            broker_cong_cong: { url: e.target.value },
                          })
                        }
                        className={`${O_NHAP} font-mono`}
                      />
                    </label>
                  )}

                  <label className="grid gap-1 text-[13px]">
                    <span className="font-medium text-[var(--ink-2)]">
                      Mã nhà
                    </span>
                    <input
                      value={nhap.nha}
                      onChange={(e) =>
                        datNhap({ ...nhap, nha: e.target.value })
                      }
                      className={`${O_NHAP} font-mono`}
                    />
                  </label>

                  <label className="grid gap-1 text-[13px]">
                    <span className="font-medium text-[var(--ink-2)]">
                      Origin từ xa HTTPS (tùy chọn, khi chạy sau Nginx VPS)
                    </span>
                    <input
                      value={nhap.origin_tu_xa ?? ""}
                      onChange={(e) =>
                        datNhap({ ...nhap, origin_tu_xa: e.target.value })
                      }
                      placeholder="Để trống = chỉ localhost (vd https://khoa.thienphuc.tech)"
                      className={`${O_NHAP} font-mono`}
                    />
                  </label>

                  <div className="grid gap-2.5 border-t border-[var(--border)] pt-4">
                    <span className="text-[13.5px] font-medium text-[var(--ink)]">
                      Danh sách cửa ({nhap.cua.length})
                    </span>
                    {nhap.cua.map((c, i) => (
                      <div key={i} className="flex flex-wrap gap-2">
                        <input
                          value={c.id}
                          onChange={(e) =>
                            datNhap({
                              ...nhap,
                              cua: nhap.cua.map((x, j) =>
                                j === i ? { ...x, id: e.target.value } : x,
                              ),
                            })
                          }
                          placeholder="cua-chinh"
                          className={`${O_NHAP} w-36 font-mono text-[13px]`}
                        />
                        <input
                          value={c.ten}
                          onChange={(e) =>
                            datNhap({
                              ...nhap,
                              cua: nhap.cua.map((x, j) =>
                                j === i ? { ...x, ten: e.target.value } : x,
                              ),
                            })
                          }
                          placeholder="Tên cửa"
                          maxLength={60}
                          className={`${O_NHAP} min-w-[150px] flex-1`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            datNhap({
                              ...nhap,
                              cua: nhap.cua.filter((_, j) => j !== i),
                            })
                          }
                          className={NUT_NGUY_HIEM}
                          disabled={nhap.cua.length <= 1}
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        datNhap({
                          ...nhap,
                          cua: [...nhap.cua, { id: "", ten: "" }],
                        })
                      }
                      className={`${NUT_PHU} justify-self-start`}
                      disabled={nhap.cua.length >= 20}
                    >
                      + Thêm cửa
                    </button>
                  </div>

                  {loiNhap && (
                    <p className="text-[12.5px] text-[var(--warn)]">
                      {loiNhap}
                    </p>
                  )}

                  <div className="flex gap-2 border-t border-[var(--border)] pt-4">
                    <button
                      type="submit"
                      disabled={!doi || !!loiNhap}
                      className={NUT_CHINH}
                    >
                      {dangLuu ? "Đang lưu…" : "Lưu thay đổi"}
                    </button>
                    <button
                      type="button"
                      disabled={!doi}
                      onClick={() => {
                        if (!goc) return;
                        datNhap(structuredClone(goc.cauHinh));
                        datCongNhap(String(goc.cauHinh.broker_rieng.cong));
                      }}
                      className={NUT_PHU}
                    >
                      Hoàn tác
                    </button>
                  </div>
                </fieldset>
              )}
              {bao && (
                <p
                  className={`text-[13px] font-medium ${
                    bao.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
                  }`}
                >
                  {bao.nhan}
                </p>
              )}
            </form>
          )}

          {muc === "thiet_bi" && <ThietBiDaDangKy />}

          {muc === "tai_khoan" && (
            <div className="grid gap-6">
              <XacThucHaiBuoc />
              <div className="border-t border-[var(--border)] pt-5">
                <DoiMatKhau />
              </div>
              <div className="border-t border-[var(--border)] pt-5">
                <TaiKhoanXem />
              </div>
              <div className="border-t border-[var(--border)] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[14px] font-medium text-[var(--ink)]">
                      Thông báo trình duyệt
                    </div>
                    <div className="text-[12.5px] text-[var(--ink-3)]">
                      {thongBao.quyen === "granted"
                        ? "Đã cấp quyền"
                        : thongBao.quyen === "denied"
                          ? "Đang bị chặn"
                          : "Chưa bật"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {thongBao.quyen === "default" && (
                      <button
                        type="button"
                        onClick={() => void thongBao.xinQuyen()}
                        className={NUT_PHU}
                      >
                        Cho phép
                      </button>
                    )}
                    {thongBao.quyen === "granted" && (
                      <CongTac
                        bat={thongBao.bat}
                        nhan="Thông báo trình duyệt"
                        onChange={(v) => thongBao.datBat(v)}
                      />
                    )}
                    <button
                      type="button"
                      className={NUT_PHU}
                      onClick={() =>
                        thongBao.gui({
                          loai: "canh_bao_cua",
                          cua: "thu",
                          tieuDe: "Thử thông báo",
                          noiDung: "Thông báo hoạt động bình thường.",
                        })
                      }
                    >
                      Gửi thử
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {muc === "he_thong" && (
            <div className="grid gap-4">
              {!ht ? (
                <p className="text-[13.5px] text-[var(--ink-3)]">Đang tải…</p>
              ) : (
                <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                  <Muc nhan="Node" giaTri={ht.node} />
                  <Muc nhan="PID" giaTri={String(ht.pid)} />
                  <Muc nhan="Hoạt động" giaTri={baoLau(ht.chayTu)} />
                  <Muc nhan="Phiên trực tiếp" giaTri={String(ht.soKhachSse)} />
                  <Muc
                    nhan="Quyền ký"
                    giaTri={nhanQuyenKy(ht.lenh.quyenKy)}
                    canhBao={ht.lenh.quyenKy !== "duoc"}
                  />
                  <Muc
                    nhan="Nhật ký"
                    giaTri={ht.ghiNhatKy.chiDoc ? "Chỉ đọc" : "Đang ghi"}
                    canhBao={ht.ghiNhatKy.chiDoc}
                  />
                  <Muc
                    nhan="Truy cập từ xa"
                    giaTri={ht.originTuXa ?? "Chỉ localhost"}
                  />
                  <Muc
                    nhan="Xác thực 2 bước"
                    giaTri={ht.coTotp ? "Đang bật (TOTP)" : "Đang tắt"}
                  />
                  <Muc
                    nhan="Tệp bí mật"
                    giaTri={`CA: ${ht.biMat.ca ? "Có" : "Thiếu"} · TK: ${ht.biMat.taiKhoan ? "Có" : "Thiếu"} · HMAC: ${ht.biMat.kGoc ? "Có" : "Thiếu"}`}
                    canhBao={!ht.biMat.ca || !ht.biMat.taiKhoan || !ht.biMat.kGoc}
                  />
                  <Muc
                    nhan="Tin cửa lạ bỏ qua"
                    giaTri={String(ht.soTinBoQua)}
                    canhBao={ht.soTinBoQua > 0}
                  />
                </dl>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function XacThucHaiBuoc() {
  const { laQuanTri, lamMoiHeThong } = useApp();
  const goi = useGoiApi();
  const [bat, datBat] = useState<boolean | null>(null);
  const [mk, datMk] = useState("");
  const [ma, datMa] = useState("");
  const [cho, datCho] = useState<{ biMat: string; qr: string } | null>(null);
  const [bao, datBao] = useState<{ ok: boolean; nhan: string } | null>(null);
  const [dangGui, datDangGui] = useState(false);

  const kiem = useCallback(() => {
    goi<{ bat: boolean }>("/api/totp")
      .then((r) => datBat(r.bat))
      .catch(() => datBat(null));
  }, [goi]);
  useEffect(kiem, [kiem]);

  const khoiTao = async (e: FormEvent) => {
    e.preventDefault();
    if (!mk || dangGui) return;
    datDangGui(true);
    datBao(null);
    try {
      const r = await goi<{ biMat: string; uri: string }>(
        "/api/totp/khoi-tao",
        "POST",
        { mat_khau: mk },
      );
      const qr = await QRCode.toDataURL(r.uri, { width: 180, margin: 1 });
      datCho({ biMat: r.biMat, qr });
      datMk("");
      datMa("");
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
    } finally {
      datDangGui(false);
    }
  };

  const xacNhan = async (e: FormEvent) => {
    e.preventDefault();
    if (ma.length !== 6 || dangGui) return;
    datDangGui(true);
    datBao(null);
    try {
      await goi("/api/totp/xac-nhan", "POST", { ma });
      datCho(null);
      datMa("");
      datBao({
        ok: true,
        nhan: "Đã bật xác thực 2 bước (TOTP). Các phiên khác đã đăng xuất.",
      });
      kiem();
      void lamMoiHeThong();
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
      datMa("");
    } finally {
      datDangGui(false);
    }
  };

  const tat = async (e: FormEvent) => {
    e.preventDefault();
    if (!mk || ma.length !== 6 || dangGui) return;
    datDangGui(true);
    datBao(null);
    try {
      await goi("/api/totp/tat", "POST", { mat_khau: mk, ma });
      datMk("");
      datMa("");
      datBao({ ok: true, nhan: "Đã tắt xác thực 2 bước." });
      kiem();
      void lamMoiHeThong();
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
    } finally {
      datDangGui(false);
    }
  };

  return (
    <div className="grid max-w-md gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[14px] font-medium text-[var(--ink)]">
            Xác thực 2 bước (2FA — TOTP)
          </div>
          <div className="text-[12.5px] text-[var(--ink-3)]">
            Dùng Google Authenticator, Aegis hoặc Bitwarden khi đăng nhập quản trị. Nếu mất điện thoại, chỉ tắt lại được bằng quyền máy chủ/SSH tại tệp{" "}
            <code className="font-mono">tai-khoan-web.json</code>.
          </div>
        </div>
        {bat !== null && (
          <Chip mau={bat ? "xanh" : "xam"}>{bat ? "Bật" : "Tắt"}</Chip>
        )}
      </div>

      {bat === false && !cho && (
        <form onSubmit={khoiTao} className="grid gap-2.5">
          <fieldset disabled={!laQuanTri || dangGui} className="flex flex-wrap gap-2">
            <input
              type="password"
              autoComplete="current-password"
              value={mk}
              onChange={(e) => datMk(e.target.value)}
              placeholder="Nhập mật khẩu quản trị để bật 2FA"
              className={`${O_NHAP} min-w-0 flex-1`}
            />
            <button type="submit" disabled={!mk} className={NUT_CHINH}>
              Tạo mã QR
            </button>
          </fieldset>
        </form>
      )}

      {bat === false && cho && (
        <form onSubmit={xacNhan} className="grid gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5">
          <div className="flex flex-wrap items-center gap-4">
            <img
              src={cho.qr}
              alt="Mã QR TOTP"
              width={148}
              height={148}
              className="rounded-[8px] border border-[var(--border)] bg-white p-1.5"
            />
            <div className="min-w-0 flex-1 space-y-1.5 text-[12.5px] text-[var(--ink-2)]">
              <p>Quét mã QR bằng ứng dụng Authenticator hoặc nhập tay khóa:</p>
              <code className="block break-all rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-[12px] text-[var(--ink)] select-all">
                {cho.biMat}
              </code>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={ma}
              onChange={(e) => datMa(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="Mã 6 chữ số"
              className={`${O_NHAP} w-36 font-mono tracking-widest`}
            />
            <button type="submit" disabled={ma.length !== 6 || dangGui} className={NUT_CHINH}>
              Xác nhận bật
            </button>
            <button
              type="button"
              onClick={() => {
                datCho(null);
                datMa("");
              }}
              className={NUT_PHU}
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {bat === true && (
        <form onSubmit={tat} className="grid gap-2">
          <fieldset disabled={!laQuanTri || dangGui} className="grid gap-2">
            <input
              type="password"
              autoComplete="current-password"
              value={mk}
              onChange={(e) => datMk(e.target.value)}
              placeholder="Mật khẩu quản trị"
              className={O_NHAP}
            />
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={ma}
                onChange={(e) =>
                  datMa(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Mã 6 chữ số hiện tại"
                className={`${O_NHAP} min-w-0 flex-1 font-mono tracking-widest`}
              />
              <button
                type="submit"
                disabled={!mk || ma.length !== 6}
                className={NUT_NGUY_HIEM}
              >
                Tắt 2FA
              </button>
            </div>
          </fieldset>
        </form>
      )}

      {bao && (
        <p
          className={`text-[12.5px] font-medium ${
            bao.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
          }`}
        >
          {bao.nhan}
        </p>
      )}
    </div>
  );
}

function DoiMatKhau() {
  const { laQuanTri } = useApp();
  const goi = useGoiApi();
  const [cu, datCu] = useState("");
  const [moi, datMoi] = useState("");
  const [moi2, datMoi2] = useState("");
  const [bao, datBao] = useState<{ ok: boolean; nhan: string } | null>(null);
  const loiForm =
    !cu && !moi && !moi2
      ? null
      : moi.length > 0 && moi.trim().length === 0
        ? "Mật khẩu không được chỉ gồm khoảng trắng"
        : moi.length > 0 && [...moi].length < MAT_KHAU_TOI_THIEU
          ? `Mật khẩu mới cần ít nhất ${MAT_KHAU_TOI_THIEU} ký tự (hiện có ${[...moi].length})`
          : moi.length > 0 && moi === cu
            ? "Mật khẩu mới phải khác mật khẩu hiện tại"
            : moi2.length > 0 && moi !== moi2
              ? "Hai lần nhập mật khẩu mới chưa khớp"
              : null;
  const hopLe =
    cu.length > 0 &&
    moi.trim().length > 0 &&
    [...moi].length >= MAT_KHAU_TOI_THIEU &&
    moi === moi2 &&
    moi !== cu;
  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (!hopLe) return;
    try {
      await goi("/api/doi-mat-khau", "POST", {
        mat_khau_cu: cu,
        mat_khau_moi: moi,
      });
      datBao({ ok: true, nhan: "Đã đổi mật khẩu." });
      datCu("");
      datMoi("");
      datMoi2("");
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
    }
  };
  return (
    <form onSubmit={gui} className="grid max-w-sm gap-2.5">
      <div className="text-[14px] font-medium text-[var(--ink)]">
        Đổi mật khẩu quản trị
      </div>
      <fieldset disabled={!laQuanTri} className="grid gap-2.5">
        <input
          type="password"
          autoComplete="current-password"
          value={cu}
          onChange={(e) => datCu(e.target.value)}
          placeholder="Mật khẩu hiện tại"
          className={O_NHAP}
        />
        <input
          type="password"
          autoComplete="new-password"
          value={moi}
          onChange={(e) => datMoi(e.target.value)}
          placeholder={`Mật khẩu mới (≥ ${MAT_KHAU_TOI_THIEU} ký tự)`}
          className={O_NHAP}
        />
        <input
          type="password"
          autoComplete="new-password"
          value={moi2}
          onChange={(e) => datMoi2(e.target.value)}
          placeholder="Nhập lại mật khẩu mới"
          className={O_NHAP}
        />
        {loiForm && (
          <p className="text-[12px] text-[var(--warn)]">{loiForm}</p>
        )}
        <button
          type="submit"
          disabled={!hopLe}
          className={`${NUT_CHINH} justify-self-start`}
        >
          Cập nhật
        </button>
      </fieldset>
      {bao && (
        <p
          className={`text-[12.5px] font-medium ${
            bao.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
          }`}
        >
          {bao.nhan}
        </p>
      )}
    </form>
  );
}

function TaiKhoanXem() {
  const { laQuanTri } = useApp();
  const goi = useGoiApi();
  const [co, datCo] = useState<boolean | null>(null);
  const [mk, datMk] = useState("");
  const [bao, datBao] = useState<{ ok: boolean; nhan: string } | null>(null);
  const kiem = useCallback(() => {
    goiApi<{ coTaiKhoanXem: boolean }>("/api/trang-thai-dang-nhap")
      .then((r) => datCo(r.coTaiKhoanXem))
      .catch(() => datCo(null));
  }, []);
  useEffect(kiem, [kiem]);
  const dat = async (matKhau: string | null) => {
    try {
      await goi("/api/mat-khau-xem", "POST", { mat_khau: matKhau });
      datBao({
        ok: true,
        nhan: matKhau === null ? "Đã tắt." : "Đã lưu.",
      });
      datMk("");
      kiem();
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
    }
  };
  return (
    <div className="grid max-w-md gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-medium text-[var(--ink)]">
          Tài khoản chỉ xem
        </span>
        {co !== null && (
          <Chip mau={co ? "xanh" : "xam"}>{co ? "Bật" : "Tắt"}</Chip>
        )}
      </div>
      <fieldset disabled={!laQuanTri} className="flex flex-wrap gap-2">
        <input
          type="password"
          autoComplete="new-password"
          value={mk}
          onChange={(e) => datMk(e.target.value)}
          placeholder={`Mật khẩu (≥ ${MAT_KHAU_TOI_THIEU} ký tự)`}
          className={`${O_NHAP} min-w-0 flex-1`}
        />
        <button
          type="button"
          disabled={mk.trim().length === 0 || [...mk].length < MAT_KHAU_TOI_THIEU}
          onClick={() => void dat(mk)}
          className={NUT_PHU}
        >
          {co ? "Đổi" : "Bật"}
        </button>
        {co && (
          <button
            type="button"
            onClick={() => void dat(null)}
            className={NUT_NGUY_HIEM}
          >
            Tắt
          </button>
        )}
      </fieldset>
      {mk.length > 0 && (mk.trim().length === 0 || [...mk].length < MAT_KHAU_TOI_THIEU) && (
        <p className="text-[12px] text-[var(--warn)]">
          {mk.trim().length === 0
            ? "Mật khẩu không được chỉ gồm khoảng trắng"
            : `Cần ít nhất ${MAT_KHAU_TOI_THIEU} ký tự (hiện có ${[...mk].length})`}
        </p>
      )}
      {bao && (
        <p
          className={`text-[12.5px] font-medium ${
            bao.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
          }`}
        >
          {bao.nhan}
        </p>
      )}
    </div>
  );
}

type HangThietBi = {
  cua: string;
  ten: string;
  trangThai: "hoat_dong" | "thu_hoi";
  dangKyLuc: number;
  thuHoiLuc: number | null;
  lyDo: string | null;
  trongCauHinh: boolean;
};

function ThietBiDaDangKy() {
  const { laQuanTri } = useApp();
  const goi = useGoiApi();
  const [ds, datDs] = useState<HangThietBi[] | null>(null);
  const [bao, datBao] = useState<{ ok: boolean; nhan: string } | null>(null);
  const [dangThuHoi, datDangThuHoi] = useState<string | null>(null);
  const [lyDoThuHoi, datLyDoThuHoi] = useState("");
  const tai = useCallback(() => {
    goi<{ thietBi: HangThietBi[] }>("/api/thiet-bi")
      .then((r) => datDs(r.thietBi))
      .catch((e: Error) => datBao({ ok: false, nhan: e.message }));
  }, [goi]);
  useEffect(tai, [tai]);

  const doi = async (
    t: HangThietBi,
    hanhDong: "thu_hoi" | "khoi_phuc",
    lyDo?: string,
  ) => {
    try {
      await goi("/api/thiet-bi", "POST", {
        cua: t.cua,
        hanh_dong: hanhDong,
        ...(lyDo?.trim() ? { ly_do: lyDo.trim().slice(0, 200) } : {}),
      });
      datDangThuHoi(null);
      datLyDoThuHoi("");
      datBao({
        ok: true,
        nhan:
          hanhDong === "thu_hoi"
            ? `Đã thu hồi ${t.cua} trên server. Nhớ gỡ thêm tài khoản MQTT của thiết bị trên broker.`
            : `Đã khôi phục ${t.cua}.`,
      });
      tai();
    } catch (er) {
      datBao({ ok: false, nhan: (er as Error).message });
    }
  };

  if (!ds)
    return <p className="text-[13.5px] text-[var(--ink-3)]">Đang tải…</p>;

  return (
    <div className="space-y-3">
      <p className="text-[12.5px] text-[var(--ink-2)]">
        Thu hồi sẽ chặn tin MQTT và ngừng ký lệnh cho thiết bị ngay phía server. Để cắt kết nối hoàn toàn ở tầng broker, cần gỡ thêm tài khoản Mosquitto tương ứng.
      </p>
      <ul className="divide-y divide-[var(--border)]">
        {ds.map((t) => (
          <li key={t.cua} className="py-3 text-[13.5px]">
            <div className="flex flex-wrap items-center gap-3">
              <BieuTuongTron
                path={mdiDoor}
                mau={t.trangThai === "thu_hoi" ? "do" : "xanh"}
                co="sm"
              />
              <span className="min-w-0 flex-1">
                <span className="font-medium text-[var(--ink)]">
                  {t.ten || t.cua}
                </span>{" "}
                <span className="font-mono text-[12px] text-[var(--ink-3)]">
                  {t.cua}
                </span>
                {!t.trongCauHinh && (
                  <span className="ml-2">
                    <Chip mau="xam">Ngoài cấu hình</Chip>
                  </span>
                )}
                {t.trangThai === "thu_hoi" && (
                  <span className="block text-[12px] text-[var(--err)]">
                    Đã thu hồi
                    {t.thuHoiLuc ? ` (${baoLau(t.thuHoiLuc)} trước)` : ""}
                    {t.lyDo ? `: ${t.lyDo}` : ""}
                  </span>
                )}
              </span>
              {laQuanTri &&
                (t.trangThai === "thu_hoi" ? (
                  <button
                    type="button"
                    onClick={() => void doi(t, "khoi_phuc")}
                    className={NUT_PHU}
                  >
                    Khôi phục
                  </button>
                ) : dangThuHoi === t.cua ? (
                  <button
                    type="button"
                    onClick={() => {
                      datDangThuHoi(null);
                      datLyDoThuHoi("");
                    }}
                    className={NUT_PHU}
                  >
                    Hủy
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      datDangThuHoi(t.cua);
                      datLyDoThuHoi("");
                    }}
                    className={NUT_NGUY_HIEM}
                  >
                    Thu hồi
                  </button>
                ))}
            </div>
            {laQuanTri && dangThuHoi === t.cua && (
              <form
                className="mt-2.5 flex flex-wrap gap-2 pl-11"
                onSubmit={(e) => {
                  e.preventDefault();
                  void doi(t, "thu_hoi", lyDoThuHoi);
                }}
              >
                <input
                  value={lyDoThuHoi}
                  onChange={(e) => datLyDoThuHoi(e.target.value)}
                  maxLength={200}
                  placeholder="Lý do thu hồi (tùy chọn, vd mất thiết bị / thay mạch)"
                  className={`${O_NHAP} min-w-[200px] flex-1 text-[13px]`}
                />
                <button type="submit" className={NUT_NGUY_HIEM}>
                  Xác nhận thu hồi
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {bao && (
        <p
          className={`text-[12.5px] font-medium ${
            bao.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
          }`}
        >
          {bao.nhan}
        </p>
      )}
    </div>
  );
}
