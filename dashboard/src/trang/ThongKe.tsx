// Trang Thống kê & Bất thường (sub-view trong Bảo mật) — thẻ 12px + đĩa tròn MDI chuẩn Home Assistant.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  mdiAccessPointNetwork,
  mdiCancel,
  mdiChartBar,
  mdiClockOutline,
  mdiDownload,
  mdiLockAlert,
  mdiLockOpenVariant,
  mdiRefresh,
  mdiShieldAlert,
} from "@mdi/js";
import {
  BangSoLieu,
  CotDoc,
  DongHoTyLe,
  HangNhoTheoNgay,
  MAU,
  OSo,
  ThanhNgang,
  phanTramVN,
  soVN,
} from "../components/BieuDo";
import {
  Bang,
  Chip,
  ChonMenu,
  KHUNG,
  MdiIcon,
  NUT_PHU,
  O_NHAP,
  THE_HA,
  TieuDeMuc,
} from "../components/ui";
import { useApp, useGoiApi } from "../lib/ngu-canh";

type ThongKeDu = {
  nha: string;
  cua: string | null;
  cuaCoDuLieu: { cua: string; moPhong: boolean; soTin: number }[];
  gomMoPhong: boolean;
  moPhongDaBo: number;
  tu: string;
  den: string;
  moPhong: number;
  tong: {
    suKien: number;
    mo: number;
    moBangTheVanTay: number;
    tuChoi: number;
    khoaTam: number;
    tyLeTuChoi: number | null;
  };
  theoGio: number[];
  theoNgay: { ngay: string; mo: number; tuChoi: number; khoaTam: number }[];
  theoCach: { cach: string; soLuot: number }[];
  topThe: {
    loai: string;
    ma: string;
    ten: string | null;
    soLuot: number;
    lanCuoi: number;
  }[];
  theLa: { ma: string; soLan: number; dau: number; cuoi: number }[];
  ngoaiGio: {
    soLuot: number;
    ganNhat: {
      ts: number;
      cua: string;
      cach: string | null;
      ma: string | null;
    }[];
  };
  online: {
    cua: string;
    tyLe: number | null;
    onlineGiay: number;
    quanSatGiay: number;
  }[];
  batThuong: {
    ngay: string;
    gio: number;
    chiSo: "mo" | "tu_choi";
    soLuot: number;
    trungBinh: number;
    doLechChuan: number;
    z: number;
  }[];
  nhanXet: {
    muc: "thong_tin" | "chu_y" | "canh_bao";
    tieuDe: string;
    chiTiet: string;
  }[];
  sql: Record<string, string>;
};

const NHAN_CACH: Record<string, string> = {
  the: "Thẻ RFID",
  van_tay: "Vân tay",
  hai_lop: "2 lớp",
  exit: "Nút Exit",
  web: "Từ xa",
  serial: "Serial",
  he_thong: "Hệ thống",
  khac: "Khác",
};

const MOC = [7, 28, 90] as const;

const ngayVN = (ms: number) =>
  new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
const gioPhut = (giay: number) =>
  new Date((giay + 7 * 3600) * 1000)
    .toISOString()
    .slice(5, 16)
    .replace("T", " ")
    .replace(/^(\d\d)-(\d\d)/, "$2/$1");
const khoangGio = (giay: number) => {
  const h = Math.round(giay / 360) / 10;
  return h >= 48 ? `${Math.round(h / 24)} ngày` : `${soVN.format(h)} giờ`;
};

export default function ThongKe() {
  const { nha, tenCua } = useApp();
  const goi = useGoiApi();
  const [cua, datCua] = useState("");
  const [moc, datMoc] = useState<number | "tuy_chon">(28);
  const [tuTuyChon, datTuTuyChon] = useState(() =>
    ngayVN(Date.now() - 27 * 86400_000),
  );
  const [denTuyChon, datDenTuyChon] = useState(() => ngayVN(Date.now()));
  const [gomMoPhong, datGomMoPhong] = useState(false);
  const [du, datDu] = useState<ThongKeDu | null>(null);
  const [dangTai, datDangTai] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const lanTaiRef = useRef(0);

  const [tu, den] =
    moc === "tuy_chon"
      ? [tuTuyChon, denTuyChon]
      : [ngayVN(Date.now() - (moc - 1) * 86400_000), ngayVN(Date.now())];

  const tai = useCallback(async () => {
    const lan = ++lanTaiRef.current;
    datDangTai(true);
    const q = new URLSearchParams({ tu, den });
    if (cua) q.set("cua", cua);
    if (gomMoPhong) q.set("mo_phong", "1");
    try {
      const kq = await goi<ThongKeDu>(`/api/thong-ke?${q}`);
      if (lan !== lanTaiRef.current) return;
      datDu(kq);
      datLoi(null);
    } catch (e) {
      if (lan !== lanTaiRef.current) return;
      datLoi((e as Error).message);
    } finally {
      if (lan === lanTaiRef.current) datDangTai(false);
    }
  }, [goi, tu, den, cua, gomMoPhong]);

  useEffect(() => {
    void tai();
    return () => {
      lanTaiRef.current++;
    };
  }, [tai]);

  const urlCsv = useMemo(() => {
    const q = new URLSearchParams({ nha, tu, den });
    if (cua) q.set("cua", cua);
    if (gomMoPhong || du?.gomMoPhong) q.set("mo_phong", "1");
    return `/api/lich-su.csv?${q}`;
  }, [nha, tu, den, cua, gomMoPhong, du?.gomMoPhong]);

  const laMoPhong = !!du && du.gomMoPhong && du.moPhong > 0;
  const cuaMoPhong = useMemo(
    () =>
      new Set(
        (du?.cuaCoDuLieu ?? []).filter((c) => c.moPhong).map((c) => c.cua),
      ),
    [du?.cuaCoDuLieu],
  );
  const tongCach = du ? du.theoCach.reduce((s, c) => s + c.soLuot, 0) : 0;
  const chim = laMoPhong ? "MÔ PHỎNG" : undefined;

  const onlineTB = useMemo(() => {
    const ds = (du?.online ?? []).filter(
      (o) => o.tyLe !== null && o.quanSatGiay > 0,
    );
    if (ds.length === 0) return null;
    const tong = ds.reduce((s, o) => s + o.quanSatGiay, 0);
    return (
      ds.reduce((s, o) => s + (o.tyLe as number) * o.quanSatGiay, 0) / tong
    );
  }, [du?.online]);

  return (
    <div className={`${KHUNG} space-y-6`}>
      {/* Thanh lọc dữ liệu */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {laMoPhong && (
            <Chip mau="vang">Mô phỏng · {soVN.format(du!.moPhong)} lượt</Chip>
          )}
          {du && !du.gomMoPhong && du.moPhongDaBo > 0 && (
            <button
              type="button"
              onClick={() => {
                const dau = [...cuaMoPhong][0];
                if (dau) datCua(dau);
                else datGomMoPhong(true);
              }}
              className={NUT_PHU}
            >
              Xem dữ liệu mẫu ({soVN.format(du.moPhongDaBo)})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ChonMenu
            value={cua}
            onChange={datCua}
            ariaLabel="Chọn cửa"
            canhPhai
            options={[
              { value: "", label: "Tất cả cửa" },
              ...(du?.cuaCoDuLieu ?? []).map((c) => ({
                value: c.cua,
                label: `${tenCua(c.cua)}${c.moPhong ? " (mẫu)" : ""}`,
              })),
            ]}
          />

          <div
            className="flex rounded-full bg-[var(--surface-2)] p-0.5 text-[12.5px]"
            role="group"
            aria-label="Khoảng thời gian"
          >
            {MOC.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => datMoc(n)}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  moc === n
                    ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {n}d
              </button>
            ))}
            <button
              type="button"
              onClick={() => datMoc("tuy_chon")}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                moc === "tuy_chon"
                  ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                  : "text-[var(--ink-2)] hover:text-[var(--ink)]"
              }`}
            >
              Tùy chọn
            </button>
          </div>

          {moc === "tuy_chon" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={tuTuyChon}
                max={denTuyChon}
                onChange={(e) => e.target.value && datTuTuyChon(e.target.value)}
                className={`${O_NHAP} font-mono text-[12.5px]`}
                aria-label="Từ ngày"
              />
              <span>–</span>
              <input
                type="date"
                value={denTuyChon}
                min={tuTuyChon}
                onChange={(e) =>
                  e.target.value && datDenTuyChon(e.target.value)
                }
                className={`${O_NHAP} font-mono text-[12.5px]`}
                aria-label="Đến ngày"
              />
            </div>
          )}

          <a href={urlCsv} className={NUT_PHU}>
            <MdiIcon path={mdiDownload} size={16} />
            <span>Xuất CSV</span>
          </a>

          <button
            type="button"
            onClick={() => void tai()}
            className={NUT_PHU}
            disabled={dangTai}
          >
            <MdiIcon path={mdiRefresh} size={16} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {loi && <Bang mau="do">{loi}</Bang>}

      {du && (
        <div
          className={`space-y-6 transition-opacity ${dangTai ? "opacity-60" : ""}`}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <OSo
              icon={mdiLockOpenVariant}
              mau="xanh"
              nhan="Lượt mở"
              giaTri={soVN.format(du.tong.mo)}
              phu={`${du.theoNgay.length} ngày`}
            />
            <OSo
              icon={mdiCancel}
              mau="do"
              nhan="Từ chối"
              giaTri={soVN.format(du.tong.tuChoi)}
              phu={
                du.tong.tyLeTuChoi === null
                  ? "—"
                  : `${phanTramVN(du.tong.tyLeTuChoi)} lượt quẹt`
              }
            />
            <OSo
              icon={mdiLockAlert}
              mau="vang"
              nhan="Khóa tạm"
              giaTri={soVN.format(du.tong.khoaTam)}
              phu="sai 5 lần"
            />
            <OSo
              icon={mdiClockOutline}
              mau="tim"
              nhan="Ngoài giờ (23–5h)"
              giaTri={soVN.format(du.ngoaiGio.soLuot)}
              phu={
                du.tong.mo > 0
                  ? phanTramVN(du.ngoaiGio.soLuot / du.tong.mo)
                  : "0%"
              }
            />
            <OSo
              icon={mdiAccessPointNetwork}
              mau="lam"
              nhan="Trực tuyến"
              giaTri={onlineTB === null ? "—" : phanTramVN(onlineTB)}
              phu={du.online.length > 0 ? `${du.online.length} cửa` : "—"}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <TieuDeMuc icon={mdiChartBar} tieuDe="Lượt mở theo giờ" />
              <section className={`${THE_HA} p-4`}>
                <CotDoc
                  tenChuoi="Lượt mở theo giờ"
                  mau={MAU.mo}
                  moiNhan={3}
                  chuChim={chim}
                  du={du.theoGio.map((n, gio) => ({
                    nhan: `${gio}h`,
                    nhanDai: `${gio}h–${gio + 1}h`,
                    giaTri: n,
                  }))}
                />
                <BangSoLieu
                  cot={["Giờ", "Lượt mở"]}
                  hang={du.theoGio.map((n, g) => [`${g}h–${g + 1}h`, n])}
                />
              </section>
            </div>

            <div>
              <TieuDeMuc icon={mdiLockOpenVariant} tieuDe="Phương thức mở" />
              <section className={`${THE_HA} p-4`}>
                {du.theoCach.length === 0 ? (
                  <p className="py-10 text-center text-[13.5px] text-[var(--ink-3)]">
                    Chưa có dữ liệu
                  </p>
                ) : (
                  <ThanhNgang
                    mau={MAU.mo}
                    tong={tongCach}
                    du={du.theoCach.map((c) => ({
                      nhan: NHAN_CACH[c.cach] ?? c.cach,
                      giaTri: c.soLuot,
                    }))}
                  />
                )}
              </section>
            </div>
          </div>

          <div>
            <TieuDeMuc icon={mdiChartBar} tieuDe="Diễn biến theo ngày" />
            <section className={`${THE_HA} p-4`}>
              <HangNhoTheoNgay
                chuChim={chim}
                ngay={du.theoNgay.map((d) => d.ngay)}
                hang={[
                  {
                    khoa: "mo",
                    nhan: "Mở cửa",
                    mau: MAU.mo,
                    gt: du.theoNgay.map((d) => d.mo),
                  },
                  {
                    khoa: "tc",
                    nhan: "Từ chối",
                    mau: MAU.tuChoi,
                    gt: du.theoNgay.map((d) => d.tuChoi),
                  },
                  {
                    khoa: "kt",
                    nhan: "Khóa tạm",
                    mau: MAU.khoaTam,
                    gt: du.theoNgay.map((d) => d.khoaTam),
                  },
                ]}
              />
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <TieuDeMuc icon={mdiShieldAlert} tieuDe="Bất thường & Điểm chú ý" />
              <section className={`${THE_HA} p-4`}>
                <ul className="grid gap-2.5">
                  {du.nhanXet
                    .filter(
                      (n) =>
                        n.tieuDe !== "Có dữ liệu mô phỏng" &&
                        n.tieuDe !== "Đã bỏ dữ liệu mô phỏng",
                    )
                    .map((n, i) => (
                      <li
                        key={i}
                        className={`rounded-[8px] border px-3.5 py-2.5 text-[13px] ${
                          n.muc === "canh_bao"
                            ? "border-[var(--err-border)] bg-[var(--err-soft)] text-[var(--err)]"
                            : n.muc === "chu_y"
                              ? "border-[var(--warn-border)] bg-[var(--warn-soft)] text-[var(--warn)]"
                              : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
                        }`}
                      >
                        <div className="font-medium">{n.tieuDe}</div>
                        <p className="mt-0.5 text-[12.5px] text-[var(--ink-2)]">
                          {n.chiTiet}
                        </p>
                      </li>
                    ))}
                </ul>
                {du.batThuong && du.batThuong.length > 0 && (
                  <div className="mt-3.5 border-t border-[var(--border)] pt-3">
                    <div className="mb-2 text-[12.5px] font-medium text-[var(--ink-2)]">
                      Chi tiết khung giờ bất thường (leave-one-out z ≥ 3)
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[12.5px]">
                        <thead className="border-b border-[var(--border)] text-[11.5px] text-[var(--ink-3)]">
                          <tr>
                            <th className="py-1.5 pr-2 font-medium">Ngày · Giờ</th>
                            <th className="py-1.5 pr-2 font-medium">Loại</th>
                            <th className="py-1.5 pr-2 text-right font-medium">Lượt</th>
                            <th className="py-1.5 pr-2 text-right font-medium">Thường (μ ± σ)</th>
                            <th className="py-1.5 text-right font-medium">Điểm z</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)] font-mono tabular-nums">
                          {du.batThuong.map((b, i) => (
                            <tr key={`${b.ngay}-${b.gio}-${b.chiSo}-${i}`}>
                              <td className="py-1.5 pr-2 text-[var(--ink)]">
                                {b.ngay.slice(8, 10)}/{b.ngay.slice(5, 7)} · {b.gio}h–{b.gio + 1}h
                              </td>
                              <td className="py-1.5 pr-2 font-sans">
                                <Chip mau={b.chiSo === "tu_choi" ? "do" : "vang"}>
                                  {b.chiSo === "tu_choi" ? "Từ chối" : "Mở cửa"}
                                </Chip>
                              </td>
                              <td className="py-1.5 pr-2 text-right font-semibold text-[var(--ink)]">
                                {soVN.format(b.soLuot)}
                              </td>
                              <td className="py-1.5 pr-2 text-right text-[var(--ink-2)]">
                                {new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(b.trungBinh)} ±{" "}
                                {new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(b.doLechChuan)}
                              </td>
                              <td className="py-1.5 text-right font-semibold text-[var(--err)]">
                                {new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(b.z)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            </div>

            <div className="grid content-start gap-6">
              {du.online.length > 0 && (
                <div>
                  <TieuDeMuc
                    icon={mdiAccessPointNetwork}
                    tieuDe="Tỷ lệ trực tuyến"
                  />
                  <section className={`${THE_HA} grid gap-3 p-4`}>
                    {du.online.map((o) => (
                      <DongHoTyLe
                        key={o.cua}
                        nhan={tenCua(o.cua)}
                        tyLe={o.tyLe}
                        chiTiet={`${o.cua} · ${khoangGio(o.onlineGiay)} / ${khoangGio(o.quanSatGiay)}`}
                      />
                    ))}
                  </section>
                </div>
              )}

              <div>
                <TieuDeMuc icon={mdiLockOpenVariant} tieuDe="Dùng nhiều nhất" />
                <section className={`${THE_HA} p-4`}>
                  {du.topThe.length === 0 ? (
                    <p className="text-[13px] text-[var(--ink-3)]">
                      Chưa có dữ liệu
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[13.5px]">
                        <thead className="border-b border-[var(--border)] text-[12px] text-[var(--ink-3)]">
                          <tr>
                            <th className="py-1.5 font-medium">Người dùng</th>
                            <th className="py-1.5 font-medium">Mã</th>
                            <th className="py-1.5 text-right font-medium">
                              Lượt
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)] tabular-nums">
                          {du.topThe.map((t) => (
                            <tr key={`${t.loai}:${t.ma}`}>
                              <td className="py-2 font-medium text-[var(--ink)]">
                                {t.ten ?? (
                                  <span className="font-normal text-[var(--ink-3)]">
                                    Chưa đặt tên
                                  </span>
                                )}
                              </td>
                              <td className="py-2 font-mono text-[12.5px] text-[var(--ink-2)]">
                                {t.loai === "van_tay" ? `VT #${t.ma}` : t.ma}
                              </td>
                              <td className="py-2 text-right font-mono font-semibold text-[var(--ink)]">
                                {soVN.format(t.soLuot)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>

          {(du.theLa.length > 0 || du.ngoaiGio.ganNhat.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className={`${THE_HA} p-4`}>
                <h4 className="mb-3 text-[14.5px] font-medium text-[var(--ink)]">
                  Thẻ lạ bị từ chối
                </h4>
                {du.theLa.length === 0 ? (
                  <p className="text-[13px] text-[var(--ink-3)]">Không có</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13.5px]">
                      <thead className="border-b border-[var(--border)] text-[12px] text-[var(--ink-3)]">
                        <tr>
                          <th className="py-1.5 font-medium">UID</th>
                          <th className="py-1.5 text-right font-medium">
                            Số lần
                          </th>
                          <th className="py-1.5 text-right font-medium">
                            Gần nhất
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)] font-mono tabular-nums">
                        {du.theLa.map((t) => (
                          <tr key={t.ma}>
                            <td className="py-2 font-medium text-[var(--err)]">
                              {t.ma}
                            </td>
                            <td className="py-2 text-right font-semibold">
                              {soVN.format(t.soLan)}
                            </td>
                            <td className="py-2 text-right text-[12.5px] text-[var(--ink-2)]">
                              {gioPhut(t.cuoi)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className={`${THE_HA} p-4`}>
                <h4 className="mb-3 text-[14.5px] font-medium text-[var(--ink)]">
                  Mở cửa ngoài giờ (23h–5h)
                </h4>
                {du.ngoaiGio.ganNhat.length === 0 ? (
                  <p className="text-[13px] text-[var(--ink-3)]">Không có</p>
                ) : (
                  <ul className="divide-y divide-[var(--border)] text-[13.5px]">
                    {du.ngoaiGio.ganNhat.slice(0, 8).map((g, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className="font-mono text-[12.5px] text-[var(--ink-2)]">
                          {gioPhut(g.ts)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[var(--ink)]">
                          {NHAN_CACH[
                            g.cach === "nut"
                              ? "exit"
                              : g.cach === "tu_xa"
                                ? "web"
                                : (g.cach ?? "khac")
                          ] ?? g.cach}
                          {g.ma && (
                            <span className="ml-2 font-mono text-[12.5px] text-[var(--ink-2)]">
                              {g.ma}
                            </span>
                          )}
                        </span>
                        <span className="text-[12.5px] text-[var(--ink-3)]">
                          {tenCua(g.cua)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--ink-2)]">
            <label className="flex cursor-pointer items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={gomMoPhong || du.gomMoPhong}
                disabled={!gomMoPhong && du.gomMoPhong}
                onChange={(e) => datGomMoPhong(e.target.checked)}
                className="h-3.5 w-3.5"
              />
              {!gomMoPhong && du.gomMoPhong
                ? "Đang xem dữ liệu mô phỏng (cửa mẫu)"
                : "Gộp dữ liệu mô phỏng"}
            </label>
            <details className="w-full">
              <summary className="cursor-pointer select-none font-medium text-[var(--ink-3)] hover:text-[var(--ink)]">
                Xem truy vấn SQL
              </summary>
              <div className="mt-2.5 grid gap-2.5">
                {Object.entries(du.sql).map(([ten, cau]) => (
                  <div key={ten}>
                    <div className="mb-1 font-mono text-[12px] font-semibold text-[var(--ink-2)]">
                      {ten}
                    </div>
                    <pre className="overflow-x-auto rounded-[8px] bg-[#1c1c1c] p-3 font-mono text-[12px] text-[#f1f2f0]">
                      {cau.trim()}
                    </pre>
                  </div>
                ))}
              </div>
            </details>
          </div>
        </div>
      )}
    </div>
  );
}
