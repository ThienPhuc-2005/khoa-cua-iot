// Vỏ app chuẩn Home Assistant: thanh rail 56px bên trái (bấm ≡ để bung chữ 210px) + thanh tiêu đề 56px trên cùng.
// 4 mục chính (Cửa · Mô phỏng · Thẻ & Người · Bảo mật) + 4 mục chân rail (Cài đặt · Thông báo · Sáng/Tối · Thoát).
import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  mdiBell,
  mdiBellOff,
  mdiBookOpenPageVariant,
  mdiCardAccountDetails,
  mdiChip,
  mdiCog,
  mdiLogout,
  mdiMenu,
  mdiShieldCheck,
  mdiViewDashboard,
  mdiWeatherNight,
  mdiWhiteBalanceSunny,
} from "@mdi/js";
import {
  goiApi,
  useBayGio,
  useKhoaCua,
  type ThongBao,
  type TinhTrangBroker,
} from "../lib/dung-mqtt";
import { useDinhTuyen, type TenTab } from "../lib/dinh-tuyen";
import { urlVelxioCua, useHeThong } from "../lib/he-thong";
import { DatUrlVelxio } from "./KhungVelxio";
import { NguCanh, type NguCanhApp } from "../lib/ngu-canh";
import { useThongBao, type ThongBaoApp } from "../lib/thong-bao";
import { Bang, MdiIcon, NUT_PHU } from "./ui";
import DieuKhien from "../trang/DieuKhien";
import MoPhong from "../trang/MoPhong";
import ThietBiGia from "../trang/ThietBiGia";
import NguoiDung from "../trang/NguoiDung";
import BaoMat from "../trang/BaoMat";
import CaiDat from "../trang/CaiDat";

const ThongKe = lazy(() => import("../trang/ThongKe"));
const TaiLieu = lazy(() => import("../trang/TaiLieu"));

const MENU: {
  id: TenTab;
  href: string;
  nhan: string;
  icon: string;
  khop: (t: TenTab) => boolean;
}[] = [
  {
    id: "dieu-khien",
    href: "#dieu-khien",
    nhan: "Cửa",
    icon: mdiViewDashboard,
    khop: (t) => t === "dieu-khien",
  },
  {
    id: "mo-phong",
    href: "#mo-phong/demo",
    nhan: "Mô phỏng",
    icon: mdiChip,
    khop: (t) => t === "mo-phong" || t === "thiet-bi-gia",
  },
  {
    id: "nguoi-dung",
    href: "#nguoi-dung",
    nhan: "Thẻ & Người",
    icon: mdiCardAccountDetails,
    khop: (t) => t === "nguoi-dung",
  },
  {
    id: "bao-mat",
    href: "#bao-mat",
    nhan: "Bảo mật",
    icon: mdiShieldCheck,
    khop: (t) => t === "bao-mat" || t === "thong-ke",
  },
];

const TIEU_DE: Record<TenTab, string> = {
  "dieu-khien": "Tổng quan khóa cửa",
  "mo-phong": "Mô phỏng mạch",
  "thiet-bi-gia": "Mô phỏng — Thiết bị giả",
  "nguoi-dung": "Thẻ & Người dùng",
  "bao-mat": "Bảo mật",
  "thong-ke": "Bảo mật — Thống kê",
  "cai-dat": "Cài đặt",
  "tai-lieu": "Tài liệu kỹ thuật",
};

function useTheme() {
  const [toi, datToi] = useState(() => {
    try {
      return localStorage.getItem("khoacua_theme_v2") === "dark";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (toi) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("khoacua_theme_v2", toi ? "dark" : "light");
    } catch {
      /* bỏ qua */
    }
  }, [toi]);
  return [toi, () => datToi((v) => !v)] as const;
}

export default function VoApp({
  nha,
  vaiTro,
  hetPhien,
}: {
  nha: string;
  vaiTro: "quan_tri" | "xem";
  hetPhien: () => void;
}) {
  const [toi, doiTheme] = useTheme();
  const [moRail, datMoRail] = useState(false);
  const thongBao = useThongBao();
  const tenCuaRef = useRef<(id: string) => string>((id) => id);
  const guiThongBao = useCallback(
    (tb: ThongBao) => {
      const nhanCua = tb.cua === "*" ? "Hệ thống" : tenCuaRef.current(tb.cua);
      const tieuDe =
        tb.cua && tb.cua !== "*" && tb.tieuDe.endsWith(`— ${tb.cua}`)
          ? `${tb.tieuDe.slice(0, -tb.cua.length)}${nhanCua}`
          : tb.tieuDe;
      thongBao.gui({ ...tb, tieuDe });
    },
    [thongBao.gui],
  );
  const kc = useKhoaCua(nha, hetPhien, guiThongBao);
  const { ht, loi: loiHt, lamMoi, hoiLuc, matServer } = useHeThong(hetPhien);
  const bayGio = useBayGio(1000);
  const velxioUrl = vaiTro === "quan_tri" ? urlVelxioCua(ht) : null;
  const coVelxio = velxioUrl !== null;
  const datUrlVelxio = useContext(DatUrlVelxio);
  useEffect(() => {
    datUrlVelxio(velxioUrl);
  }, [datUrlVelxio, velxioUrl]);
  const { tab, phu, di } = useDinhTuyen();
  const vungChinh = useRef<HTMLElement>(null);
  useEffect(() => {
    vungChinh.current?.scrollTo({ top: 0 });
  }, [tab]);

  const tenCua = useCallback(
    (id: string) => kc.dsCuaCauHinh.find((c) => c.id === id)?.ten ?? id,
    [kc.dsCuaCauHinh],
  );
  tenCuaRef.current = tenCua;
  const dsCua = useMemo(() => {
    const ds = kc.dsCuaCauHinh.map((c) => c.id);
    for (const c of Object.keys(kc.kho.cua).sort())
      if (!ds.includes(c)) ds.push(c);
    return ds;
  }, [kc.dsCuaCauHinh, kc.kho.cua]);

  const dongMo = kc.dong.tinhTrang === "mo";
  const broker: NguCanhApp["broker"] = matServer
    ? { tinhTrang: "khong_ro", loi: null }
    : dongMo
      ? { tinhTrang: kc.tinhTrang, loi: kc.loi }
      : ht
        ? {
            tinhTrang: (ht.broker.dangNoi
              ? "da_noi"
              : "mat_noi") satisfies TinhTrangBroker,
            loi: ht.broker.loi,
          }
        : { tinhTrang: "dang_noi", loi: null };

  const choKhoiDong = ht
    ? Math.max(
        0,
        ht.lenh.conLaiKhoiDongGiay - Math.floor((bayGio - hoiLuc) / 1000),
      )
    : 0;

  const lyDoKhongGui =
    vaiTro !== "quan_tri"
      ? "Chỉ xem"
      : matServer
        ? "Mất kết nối server"
        : kc.dong.tinhTrang === "nhuong_tab"
          ? "Tab đã nhường kết nối"
          : !dongMo
            ? "Đang nối lại…"
            : kc.tinhTrang !== "da_noi"
              ? "Broker ngoại tuyến"
              : ht && ht.lenh.quyenKy !== "duoc"
                ? "Server khác đang giữ quyền ký lệnh"
                : choKhoiDong > 0
                  ? `Chờ khởi động an toàn (${choKhoiDong}s)`
                  : null;

  const anhCu =
    matServer ||
    kc.dong.tinhTrang === "nhuong_tab" ||
    kc.dong.tinhTrang === "loi";

  const nc: NguCanhApp = {
    nha,
    vaiTro,
    laQuanTri: vaiTro === "quan_tri",
    hetPhien,
    kc,
    ht,
    htLuc: hoiLuc,
    matServer,
    broker,
    lyDoKhongGui,
    anhCu,
    lamMoiHeThong: lamMoi,
    thongBao,
    tenCua,
    dsCua,
    di,
  };

  const dangXuat = () => {
    goiApi("/api/dang-xuat", "POST").finally(hetPhien);
  };

  const [mocXemBaoMat, datMocXemBaoMat] = useState(0);
  useEffect(() => {
    if (tab === "bao-mat") {
      const moiNhat = kc.canhBao.reduce((m, c) => Math.max(m, c.luc), Date.now());
      datMocXemBaoMat((cu) => Math.max(cu, moiNhat));
    }
  }, [tab, kc.canhBao]);
  const soCanhBaoChuaXem = kc.canhBao.filter(
    (c) => c.luc > mocXemBaoMat,
  ).length;
  const coCanhBao = soCanhBaoChuaXem > 0;

  let trang: ReactNode;
  switch (tab) {
    case "dieu-khien":
      trang = <DieuKhien />;
      break;
    case "mo-phong":
      trang = <MoPhong demo={phu === "demo"} />;
      break;
    case "thiet-bi-gia":
      trang = <ThietBiGia />;
      break;
    case "thong-ke":
      trang = <ThongKe />;
      break;
    case "nguoi-dung":
      trang = <NguoiDung />;
      break;
    case "bao-mat":
      trang = <BaoMat />;
      break;
    case "tai-lieu":
      trang = <TaiLieu id={phu} />;
      break;
    case "cai-dat":
      trang = <CaiDat />;
      break;
  }

  return (
    <NguCanh.Provider value={nc}>
      <div className="flex h-dvh overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
        {/* Thanh rail trái chuẩn Home Assistant (64px thu gọn / 224px bung chữ) */}
        <aside
          className={`flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--rail)] transition-[width] duration-150 ${
            moRail ? "w-[224px]" : "w-[64px]"
          }`}
        >
          <div className="flex h-[60px] shrink-0 items-center border-b border-[var(--border)] px-2.5">
            <button
              type="button"
              onClick={() => datMoRail((v) => !v)}
              title={moRail ? "Thu gọn thanh bên" : "Mở rộng thanh bên"}
              aria-label={moRail ? "Thu gọn thanh bên" : "Mở rộng thanh bên"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
            >
              <MdiIcon path={mdiMenu} size={23} />
            </button>
            {moRail && (
              <span className="ml-2 truncate text-[16px] font-medium text-[var(--ink)]">
                Khóa cửa
              </span>
            )}
          </div>

          <nav
            className="flex flex-1 flex-col gap-1.5 p-2"
            aria-label="Điều hướng"
          >
            {MENU.map((m) => {
              const chon = m.khop(tab);
              const href = !coVelxio && m.id === "mo-phong" ? "#thiet-bi-gia" : m.href;
              return (
                <a
                  key={m.id}
                  href={href}
                  title={moRail ? undefined : m.nhan}
                  aria-label={m.nhan}
                  aria-current={chon ? "page" : undefined}
                  className={`relative flex h-11 items-center rounded-[10px] px-2.5 transition-colors ${
                    moRail ? "gap-3" : "justify-center"
                  } ${
                    chon
                      ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                      : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                  }`}
                >
                  <MdiIcon path={m.icon} size={23} />
                  {moRail && (
                    <span className="truncate text-[14.5px]">{m.nhan}</span>
                  )}
                  {m.id === "bao-mat" && coCanhBao && (
                    <span
                      className={`${
                        moRail ? "ml-auto" : "absolute right-1 top-1"
                      } flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--warn)] px-1 text-[11px] font-semibold text-white tabular-nums`}
                    >
                      {soCanhBaoChuaXem}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>

          {/* Chân rail chuẩn Home Assistant: Tài liệu · Cài đặt · Thông báo · Giao diện · Tài khoản/Thoát */}
          <div className="flex flex-col gap-1.5 border-t border-[var(--border)] p-2">
            <a
              href="#tai-lieu"
              title={moRail ? undefined : "Tài liệu kỹ thuật"}
              aria-label="Tài liệu kỹ thuật"
              aria-current={tab === "tai-lieu" ? "page" : undefined}
              className={`flex h-11 items-center rounded-[10px] px-2.5 transition-colors ${
                moRail ? "gap-3" : "justify-center"
              } ${
                tab === "tai-lieu"
                  ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                  : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
              }`}
            >
              <MdiIcon path={mdiBookOpenPageVariant} size={22} />
              {moRail && (
                <span className="truncate text-[14.5px]">Tài liệu</span>
              )}
            </a>

            <a
              href="#cai-dat"
              title={moRail ? undefined : "Cài đặt"}
              aria-label="Cài đặt"
              aria-current={tab === "cai-dat" ? "page" : undefined}
              className={`flex h-11 items-center rounded-[10px] px-2.5 transition-colors ${
                moRail ? "gap-3" : "justify-center"
              } ${
                tab === "cai-dat"
                  ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                  : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
              }`}
            >
              <MdiIcon path={mdiCog} size={23} />
              {moRail && (
                <span className="truncate text-[14.5px]">Cài đặt</span>
              )}
            </a>

            <NutThongBao tb={thongBao} moRail={moRail} />

            <button
              type="button"
              onClick={doiTheme}
              title={moRail ? undefined : toi ? "Nền sáng" : "Nền tối"}
              aria-label={toi ? "Nền sáng" : "Nền tối"}
              className={`flex h-11 items-center rounded-[10px] px-2.5 text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)] ${
                moRail ? "gap-3" : "justify-center"
              }`}
            >
              <MdiIcon
                path={toi ? mdiWhiteBalanceSunny : mdiWeatherNight}
                size={23}
              />
              {moRail && (
                <span className="truncate text-[14.5px]">
                  {toi ? "Nền sáng" : "Nền tối"}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={dangXuat}
              title={
                moRail
                  ? undefined
                  : `Đăng xuất (${vaiTro === "quan_tri" ? "Quản trị" : "Chỉ xem"})`
              }
              aria-label="Đăng xuất"
              className={`flex h-11 items-center rounded-[10px] px-2.5 text-[var(--ink-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--err)] ${
                moRail ? "gap-3" : "justify-center"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent)]">
                {vaiTro === "quan_tri" ? "QT" : "XM"}
              </span>
              {moRail && (
                <span className="flex min-w-0 flex-1 items-center justify-between text-[14.5px]">
                  <span className="truncate">Đăng xuất</span>
                  <MdiIcon path={mdiLogout} size={18} />
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* Phần chính: header tối thiểu 60px (tự xuống dòng gọn trên màn nhỏ) + nội dung */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 sm:px-5 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="truncate text-[20.5px] font-medium tracking-[-0.015em] text-[var(--ink)]">
                {TIEU_DE[tab]}
              </h1>
              <span className="hidden rounded-full bg-[var(--surface-2)] px-3 py-0.5 font-mono text-[12.5px] text-[var(--ink-3)] sm:inline">
                {nha}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {tab === "dieu-khien" && (
                <button
                  type="button"
                  onClick={() => (coVelxio ? di("mo-phong", "demo") : di("thiet-bi-gia"))}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-[14px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <MdiIcon path={mdiChip} size={18} />
                  <span>{coVelxio ? "Mô phỏng" : "Thiết bị giả"}</span>
                </button>
              )}
              {(tab === "mo-phong" || tab === "thiet-bi-gia") && coVelxio && (
                <div
                  className="flex rounded-full bg-[var(--surface-2)] p-1 text-[13.5px]"
                  role="tablist"
                  aria-label="Chế độ mô phỏng"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "mo-phong" && phu === "demo"}
                    onClick={() => di("mo-phong", "demo")}
                    className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                      tab === "mo-phong" && phu === "demo"
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    Velxio chia đôi
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "mo-phong" && phu !== "demo"}
                    onClick={() => di("mo-phong")}
                    className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                      tab === "mo-phong" && phu !== "demo"
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    Velxio đầy đủ
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "thiet-bi-gia"}
                    onClick={() => di("thiet-bi-gia")}
                    className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                      tab === "thiet-bi-gia"
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    Thiết bị giả
                  </button>
                </div>
              )}
              {(tab === "bao-mat" || tab === "thong-ke") && (
                <div
                  className="flex rounded-full bg-[var(--surface-2)] p-1 text-[13.5px]"
                  role="tablist"
                  aria-label="Chế độ bảo mật"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "bao-mat"}
                    onClick={() => di("bao-mat")}
                    className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                      tab === "bao-mat"
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    Kiểm chứng & Sự cố
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "thong-ke"}
                    onClick={() => di("thong-ke")}
                    className={`rounded-full px-3.5 py-1 font-medium transition-colors ${
                      tab === "thong-ke"
                        ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    Thống kê & Bất thường
                  </button>
                </div>
              )}
            </div>
          </header>

          <BangKetNoi matServer={matServer} loiHt={loiHt} dong={kc.dong} />

          <main
            ref={vungChinh}
            className={`min-h-0 flex-1 ${tab === "mo-phong" ? "overflow-hidden" : "overflow-y-auto"}`}
          >
            <RanhGioiLoi khoa={`${tab}/${phu}`}>
              <Suspense
                fallback={
                  <p className="p-6 text-[13.5px] text-[var(--ink-2)]">
                    Đang tải…
                  </p>
                }
              >
                {trang}
              </Suspense>
            </RanhGioiLoi>
          </main>
        </div>
      </div>
      <KhungNoi tb={thongBao} di={di} />
    </NguCanh.Provider>
  );
}

class RanhGioiLoi extends Component<
  { khoa: string; children: ReactNode },
  { loi: Error | null }
> {
  state: { loi: Error | null } = { loi: null };
  static getDerivedStateFromError(loi: unknown) {
    return { loi: loi instanceof Error ? loi : new Error(String(loi)) };
  }
  componentDidCatch(loi: unknown) {
    console.error("Trang lỗi:", loi);
  }
  componentDidUpdate(truoc: { khoa: string }) {
    if (truoc.khoa !== this.props.khoa && this.state.loi)
      this.setState({ loi: null });
  }
  render() {
    if (!this.state.loi) return this.props.children;
    return (
      <div className="p-6">
        <Bang mau="do">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{this.state.loi.message}</span>
            <button
              type="button"
              className={NUT_PHU}
              onClick={() => this.setState({ loi: null })}
            >
              Thử lại
            </button>
          </div>
        </Bang>
      </div>
    );
  }
}

function BangKetNoi({
  matServer,
  loiHt,
  dong,
}: {
  matServer: boolean;
  loiHt: string | null;
  dong: NguCanhApp["kc"]["dong"];
}) {
  if (!matServer && dong.tinhTrang !== "nhuong_tab" && dong.tinhTrang !== "loi")
    return null;
  return (
    <div className="shrink-0 border-b border-[var(--err-border)] bg-[var(--err-soft)] px-5 py-2 text-[13px] font-medium text-[var(--err)] lg:px-7">
      <div className="flex items-center justify-between gap-3">
        <span>
          {matServer
            ? `Mất kết nối máy chủ${loiHt ? ` (${loiHt})` : ""} — đang tự nối lại…`
            : dong.tinhTrang === "nhuong_tab"
              ? "Phiên trực tiếp đã chuyển sang tab khác."
              : dong.loi}
        </span>
        {dong.tinhTrang === "nhuong_tab" && (
          <button
            type="button"
            onClick={() => location.reload()}
            className="font-semibold underline"
          >
            Tải lại
          </button>
        )}
      </div>
    </div>
  );
}

function NutThongBao({
  tb,
  moRail,
}: {
  tb: ThongBaoApp;
  moRail: boolean;
}) {
  const bat = tb.quyen === "granted" && tb.bat;
  return (
    <button
      type="button"
      disabled={tb.quyen === "khong_ho_tro"}
      onClick={async () => {
        if (tb.quyen === "default") {
          await tb.xinQuyen();
          tb.datBat(true);
        } else if (tb.quyen === "granted") tb.datBat(!tb.bat);
        else
          tb.gui({
            loai: "canh_bao_cua",
            cua: "*",
            tieuDe: "Thông báo trình duyệt đang bị chặn",
            noiDung:
              "Bấm biểu tượng cài đặt trang trên thanh địa chỉ để cho phép thông báo.",
          });
      }}
      title={moRail ? undefined : bat ? "Tắt thông báo" : "Bật thông báo"}
      aria-label={bat ? "Tắt thông báo" : "Bật thông báo"}
      aria-pressed={bat}
      className={`flex h-11 items-center rounded-[10px] px-2.5 transition-colors disabled:opacity-35 ${
        moRail ? "gap-3" : "justify-center"
      } ${
        bat
          ? "text-[var(--accent)] hover:bg-[var(--surface-2)]"
          : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
      }`}
    >
      <MdiIcon path={bat ? mdiBell : mdiBellOff} size={23} />
      {moRail && (
        <span className="truncate text-[14.5px]">
          {bat ? "Đang bật thông báo" : "Bật thông báo"}
        </span>
      )}
    </button>
  );
}

function KhungNoi({ tb, di }: { tb: ThongBaoApp; di: (t: TenTab) => void }) {
  if (tb.dsNoi.length === 0) return null;
  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex w-88 max-w-[calc(100vw-2rem)] flex-col gap-2"
      aria-live="polite"
    >
      {tb.dsNoi.map((m) => (
        <div
          key={m.khoa}
          className={`rounded-[12px] border bg-[var(--surface)] px-4 py-3 text-[13.5px] shadow-md ${
            m.loai === "canh_bao_cua"
              ? "border-[var(--warn-border)] text-[var(--warn)]"
              : "border-[var(--err-border)] text-[var(--err)]"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              className="text-left font-medium hover:underline"
              onClick={() =>
                di(m.loai === "bao_mat" ? "bao-mat" : "dieu-khien")
              }
            >
              {m.tieuDe}
            </button>
            <button
              type="button"
              onClick={() => tb.boNoi(m.khoa)}
              className="px-1 text-xs opacity-60 hover:opacity-100"
              aria-label="Đóng"
            >
              ✕
            </button>
          </div>
          {m.noiDung && (
            <p className="mt-0.5 text-[12.5px] text-[var(--ink-2)]">
              {m.noiDung}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
