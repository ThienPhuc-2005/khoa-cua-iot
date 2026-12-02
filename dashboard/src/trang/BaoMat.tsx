// Trang Bảo mật phong cách Home Assistant: 6 thẻ Tile kiểm chứng với đĩa tròn icon MDI + thẻ nhật ký sự cố.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  mdiAccountKey,
  mdiKeyVariant,
  mdiLock,
  mdiLockClock,
  mdiRefresh,
  mdiSecurity,
  mdiServerNetwork,
  mdiShieldAlert,
  mdiShieldCheck,
} from "@mdi/js";
import {
  Bang,
  BieuTuongTron,
  Chip,
  KHUNG,
  Led,
  MdiIcon,
  NUT_PHU,
  THE_HA,
  TieuDeMuc,
} from "../components/ui";
import { useBayGio } from "../lib/dung-mqtt";
import { nhanQuyenKy } from "../lib/he-thong";
import { NHAN_LENH, nhanLyDo, type TenLenhV2 } from "../lib/hop-dong";
import { baoLau, dinhDangGio } from "../lib/hien-thi";
import { useApp, useGoiApi } from "../lib/ngu-canh";

type CanhBaoBm = {
  cua: string;
  loai: string;
  muc: string;
  nhan: string;
  chiTiet: Record<string, unknown>;
  luc: number;
};
type PhanHoiHang = {
  cua: string;
  id_lenh: string | null;
  ok: number | null;
  lydo: string | null;
  kiem: string;
  nhan_luc: number;
};
type LenhHang = {
  id: string;
  cua: string;
  lenh: string;
  nguoiGui: string;
  guiLuc: number;
  trangThai: string;
  lydo: string | null;
  nhan: string | null;
};

const NHAN_KIEM: Record<string, string> = {
  hop_le: "Phản hồi hợp lệ",
  ky_sai: "Chữ ký sai",
  sai_dinh_dang: "Sai định dạng",
  v1: "Phản hồi v1",
  loi_khoa: "Thiếu khóa",
};

const NHAN_LOAI_BAO_MAT: Record<string, string> = {
  tin_di_len_thieu_ky: "Tin đi lên thiếu chữ ký",
  tin_di_len_ky_sai: "Tin đi lên sai chữ ký",
  tin_di_len_loi_khoa: "Thiếu khóa HMAC",
  tin_di_len_phat_lai: "Phát lại tin đi lên",
  trangthai_phat_lai: "Phát lại trạng thái cũ",
  nonce_qua_tuoi: "Nonce quá tuổi",
  phanhoi_sai_dinh_dang: "Phản hồi sai dạng",
  phanhoi_ky_sai: "Phản hồi sai chữ ký",
  nghi_gia: "Nghi phản hồi giả",
  lenh_chet: "Lệnh chết (đổi nonce)",
  lenh_tre: "Lệnh bị trễ",
  phat_lai_bi_chan: "Phát lại bị chặn",
  phanhoi_id_la: "Phản hồi ID lạ",
  lenh_la: "Lệnh lạ trên broker",
  lenh_lap_lai: "Lệnh lặp lại",
  thu_hoi_thiet_bi: "Thu hồi thiết bị",
  khoi_phuc_thiet_bi: "Khôi phục thiết bị",
  tin_thiet_bi_thu_hoi: "Tin từ thiết bị đã thu hồi",
  xoa_lich_su: "Xóa lịch sử",
  bat_totp: "Bật 2FA",
  tat_totp: "Tắt 2FA",
  dang_nhap_sai: "Đăng nhập sai",
  dang_nhap_bi_khoa: "Khóa do đoán mật khẩu",
  dang_nhap_sai_totp: "Sai mã 2FA",
  doi_mat_khau: "Đổi mật khẩu",
  doi_mat_khau_sai: "Đổi mật khẩu sai",
  doi_tai_khoan_xem: "Đổi tài khoản chỉ xem",
};

const NHAN_TRANG_THAI_LENH: Record<string, string> = {
  het_gio: "Hết giờ chờ",
  khong_lam: "Thiết bị từ chối",
  chet: "Nonce đã đổi",
  loi_gui: "Lỗi gửi broker",
  xong: "Thành công",
  dang_cho: "Đang chờ",
};

type TabSuKien = "canh_bao" | "tu_choi" | "lenh_loi" | "tin_sai";

export default function BaoMat() {
  const { ht, kc, tenCua } = useApp();
  const nhanCua = (cua: string) =>
    cua === "*" ? "Hệ thống" : tenCua(cua);
  const goi = useGoiApi();
  const bayGio = useBayGio(5000);
  const [canhBao, datCanhBao] = useState<CanhBaoBm[]>([]);
  const [phanHoi, datPhanHoi] = useState<PhanHoiHang[]>([]);
  const [lenh, datLenh] = useState<LenhHang[]>([]);
  const [loi, datLoi] = useState<string | null>(null);
  const [daTai, datDaTai] = useState(false);
  const [tab, datTab] = useState<TabSuKien>("canh_bao");
  const [chiCanhBao, datChiCanhBao] = useState(false);

  const dangTai = useRef(false);
  const canTaiBu = useRef(false);
  const conSong = useRef(false);
  useEffect(() => {
    conSong.current = true;
    return () => {
      conSong.current = false;
    };
  }, []);

  const tai = useCallback(async () => {
    if (dangTai.current) {
      canTaiBu.current = true;
      return;
    }
    dangTai.current = true;
    try {
      do {
        canTaiBu.current = false;
        try {
          const [a, b, c] = await Promise.all([
            goi<{ canhBao: CanhBaoBm[] }>("/api/bao-mat?gioi_han=200"),
            goi<{ phanHoi: PhanHoiHang[] }>("/api/phan-hoi?gioi_han=300"),
            goi<{ daGui: LenhHang[] }>("/api/lenh?gioi_han=200"),
          ]);
          if (!conSong.current) return;
          datCanhBao(a.canhBao);
          datPhanHoi(b.phanHoi);
          datLenh(c.daGui);
          datDaTai(true);
          datLoi(null);
        } catch (e) {
          if (!conSong.current) return;
          datLoi((e as Error).message);
        }
      } while (canTaiBu.current);
    } finally {
      dangTai.current = false;
    }
  }, [goi]);

  const canhBaoMoiNhat = kc.canhBao[0];
  const canhBaoLucMo = useRef(canhBaoMoiNhat);
  useEffect(() => {
    void tai();
    const t = setInterval(() => void tai(), 15_000);
    return () => clearInterval(t);
  }, [tai]);
  useEffect(() => {
    if (!canhBaoMoiNhat || canhBaoMoiNhat === canhBaoLucMo.current) return;
    const hen = setTimeout(() => void tai(), 1500);
    return () => clearTimeout(hen);
  }, [canhBaoMoiNhat, tai]);

  const canhBaoLoc = useMemo(
    () => (chiCanhBao ? canhBao.filter((c) => c.muc === "canh_bao") : canhBao),
    [canhBao, chiCanhBao],
  );
  const phanHoiTuChoi = useMemo(
    () => phanHoi.filter((p) => p.ok === 0 || p.kiem !== "hop_le"),
    [phanHoi],
  );
  const lenhHong = useMemo(
    () =>
      lenh.filter(
        (l) => l.trangThai !== "xong" && l.trangThai !== "dang_cho",
      ),
    [lenh],
  );

  const rieng = ht?.cheDo === "rieng";
  const tls = rieng && (ht?.broker.moTa ?? "").startsWith("mqtts://");

  const dsLop: {
    ten: string;
    icon: string;
    muc: "xam" | "xanh" | "vang" | "do";
    chip: string;
    nhan: string;
  }[] = [
    {
      ten: "Mã hóa TLS",
      icon: mdiLock,
      muc: !ht ? "xam" : tls && ht.broker.dangNoi ? "xanh" : "do",
      chip: !ht ? "…" : tls && ht.broker.dangNoi ? "Đạt" : "Lỗi",
      nhan: rieng
        ? ht?.broker.dangNoi
          ? "TLS 1.2+"
          : "Mất kết nối"
        : "Tắt (công cộng)",
    },
    {
      ten: "Broker ACL",
      icon: mdiAccountKey,
      muc: !ht ? "xam" : rieng && ht.biMat.taiKhoan ? "xanh" : "do",
      chip: !ht ? "…" : rieng && ht.biMat.taiKhoan ? "Đạt" : "Lỗi",
      nhan: rieng ? "Cấm ẩn danh · ACL" : "Công cộng",
    },
    {
      ten: "Ký hai chiều",
      icon: mdiKeyVariant,
      muc: !ht
        ? "xam"
        : ht.lenh.quyenKy === "duoc" && ht.biMat.kGoc
          ? "xanh"
          : "do",
      chip: !ht
        ? "…"
        : ht.lenh.quyenKy === "duoc" && ht.biMat.kGoc
          ? "Đạt"
          : "Lỗi",
      nhan: !ht
        ? "…"
        : !ht.biMat.kGoc
          ? "Thiếu khóa HMAC"
          : ht.lenh.quyenKy === "duoc"
            ? "HMAC-SHA256 hai chiều"
            : nhanQuyenKy(ht.lenh.quyenKy),
    },
    {
      ten: "Phiên web",
      icon: mdiShieldCheck,
      muc: !ht ? "xam" : ht.coTotp ? "xanh" : "vang",
      chip: !ht ? "…" : ht.coTotp ? "Đạt" : "Cơ bản",
      nhan: [
        "scrypt",
        ht?.coTotp ? "2FA" : "chưa bật 2FA",
        ht?.originTuXa ? "HTTPS" : "12h",
      ].join(" · "),
    },
    {
      ten: "Khóa tiến trình",
      icon: mdiServerNetwork,
      muc: !ht
        ? "xam"
        : ht.lenh.quyenKy === "duoc" && !ht.ghiNhatKy.chiDoc
          ? "xanh"
          : "do",
      chip: !ht
        ? "…"
        : ht.lenh.quyenKy === "duoc" && !ht.ghiNhatKy.chiDoc
          ? "Đạt"
          : "Lỗi",
      nhan: ht?.ghiNhatKy.chiDoc ? "Chỉ đọc" : "Độc quyền",
    },
    {
      ten: "Chống dò mật mã",
      icon: mdiLockClock,
      muc: !ht ? "xam" : "xanh",
      chip: !ht ? "…" : "Đạt",
      nhan: ht?.originTuXa ? "5 lần / IP → khóa 5p" : "5 lần → khóa 5p",
    },
  ];

  const dem = (n: number) => (daTai ? n : "…");

  return (
    <div className={`${KHUNG} space-y-6`}>
      {loi && <Bang mau="do">{loi}</Bang>}

      <div>
        <TieuDeMuc
          icon={mdiSecurity}
          tieuDe="Trạng thái 6 lớp bảo vệ"
          phu={
            <button
              type="button"
              onClick={() => void tai()}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
            >
              <MdiIcon path={mdiRefresh} size={15} />
              <span>Làm mới</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dsLop.map((l) => (
            <div
              key={l.ten}
              className={`${THE_HA} flex min-h-[78px] items-center gap-3.5 px-4 py-3.5`}
            >
              <BieuTuongTron path={l.icon} mau={l.muc} co="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-medium text-[var(--ink)]">
                  {l.ten}
                </div>
                <div className="truncate text-[13px] text-[var(--ink-2)]">
                  {l.nhan}
                </div>
              </div>
              <Chip mau={l.muc}>{l.chip}</Chip>
            </div>
          ))}
        </div>
      </div>

      <div>
        <TieuDeMuc icon={mdiShieldAlert} tieuDe="Sự kiện bị chặn & Cảnh báo" />
        <section className={`${THE_HA} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] p-3.5">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ["canh_bao", `Cảnh báo (${dem(canhBao.length)})`],
                  ["tu_choi", `Từ chối (${dem(phanHoiTuChoi.length)})`],
                  ["lenh_loi", `Lệnh lỗi (${dem(lenhHong.length)})`],
                  ["tin_sai", `Gói sai (${kc.kho.tinSai.length})`],
                ] as const
              ).map(([k, n]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => datTab(k)}
                  className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition-colors ${
                    tab === k
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            {tab === "canh_bao" && (
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-[var(--ink-2)]">
                <input
                  type="checkbox"
                  checked={chiCanhBao}
                  onChange={(e) => datChiCanhBao(e.target.checked)}
                  className="h-3.5 w-3.5"
                />
                Chỉ mức cảnh báo
              </label>
            )}
          </div>

          <div className="max-h-[460px] overflow-y-auto">
            {tab === "canh_bao" &&
              (canhBaoLoc.length === 0 ? (
                <Trong text={daTai ? "Chưa có cảnh báo" : "Đang tải…"} />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {canhBaoLoc.map((c, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 px-4 py-3 text-[13.5px]"
                    >
                      <span className="mt-[7px]">
                        <Led mau={c.muc === "canh_bao" ? "do" : "xam"} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[var(--ink)]">
                            {c.nhan}
                          </span>
                          <Chip mau={c.muc === "canh_bao" ? "do" : "xam"}>
                            {Object.hasOwn(NHAN_LOAI_BAO_MAT, c.loai)
                              ? NHAN_LOAI_BAO_MAT[c.loai]
                              : c.loai}
                          </Chip>
                        </div>
                        <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
                          <span>{nhanCua(c.cua)}</span>
                          {c.cua !== "*" && (
                            <span className="ml-1.5 font-mono">({c.cua})</span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[12px] text-[var(--ink-3)] tabular-nums">
                        {dinhDangGio(c.luc / 1000, bayGio)}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === "tu_choi" &&
              (phanHoiTuChoi.length === 0 ? (
                <Trong
                  text={daTai ? "Chưa có phản hồi từ chối" : "Đang tải…"}
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {phanHoiTuChoi.map((p, i) => (
                    <li
                      key={i}
                      className="flex flex-wrap items-center gap-2.5 px-4 py-3 text-[13.5px]"
                    >
                      <Chip mau={p.kiem === "hop_le" ? "vang" : "do"}>
                        {Object.hasOwn(NHAN_KIEM, p.kiem)
                          ? NHAN_KIEM[p.kiem]
                          : p.kiem}
                      </Chip>
                      <span className="font-medium text-[var(--ink)]">
                        {p.lydo ? nhanLyDo(p.lydo) : "?"}
                      </span>
                      <span className="font-mono text-[12.5px] text-[var(--ink-2)]">
                        {nhanCua(p.cua)}
                      </span>
                      <span className="ml-auto font-mono text-[12px] text-[var(--ink-3)] tabular-nums">
                        {dinhDangGio(p.nhan_luc / 1000, bayGio)}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === "lenh_loi" &&
              (lenhHong.length === 0 ? (
                <Trong text={daTai ? "Không có lệnh lỗi" : "Đang tải…"} />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {lenhHong.map((l) => (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-center gap-2.5 px-4 py-3 text-[13.5px]"
                    >
                      <Chip mau="vang">
                        {Object.hasOwn(NHAN_TRANG_THAI_LENH, l.trangThai)
                          ? NHAN_TRANG_THAI_LENH[l.trangThai]
                          : l.trangThai}
                      </Chip>
                      <span className="font-medium text-[var(--ink)]">
                        {NHAN_LENH[l.lenh as TenLenhV2] ?? l.lenh}
                      </span>
                      <span className="text-[var(--ink-2)]">
                        {l.nhan ?? (l.lydo ? nhanLyDo(l.lydo) : "")}
                      </span>
                      <span className="ml-auto font-mono text-[12px] text-[var(--ink-3)]">
                        {nhanCua(l.cua)} · {dinhDangGio(l.guiLuc / 1000, bayGio)}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === "tin_sai" &&
              (kc.kho.tinSai.length === 0 ? (
                <Trong text="Không có gói tin sai" />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {kc.kho.tinSai.map((t, i) => (
                    <li key={i} className="px-4 py-3 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[var(--ink)]">
                          {t.topic}
                        </span>
                        <span className="font-mono text-[12px] text-[var(--ink-3)]">
                          {baoLau(t.nhanLuc, bayGio)} trước
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--err)]">{t.loi}</p>
                    </li>
                  ))}
                </ul>
              ))}
          </div>
        </section>
      </div>

      <details className="text-[13px] text-[var(--ink-2)]">
        <summary className="cursor-pointer select-none font-medium hover:text-[var(--ink)]">
          Lệnh kiểm thử bảo mật (CLI)
        </summary>
        <div className={`${THE_HA} mt-2.5 grid gap-3 p-4`}>
          <LenhCli
            nhan="Broker (TLS + ACL)"
            lenh="cd khoa-cua/broker && bash kiem-tra-broker.sh"
          />
          {!ht?.originTuXa && (
            <LenhCli
              nhan="Kiểm thử TLS trên máy cục bộ"
              lenh="python khoa-cua/broker/kiem-tra-windows.py"
            />
          )}
          <LenhCli
            nhan="Đầu-cuối (HMAC / phát lại)"
            lenh="cd khoa-cua/dashboard && npx tsx ../firmware-ban-nop/thu-dau-cuoi.ts --dieu-khien http://127.0.0.1:8799 --do-tre 20"
          />
        </div>
      </details>
    </div>
  );
}

function Trong({ text }: { text: string }) {
  return (
    <div className="py-12 text-center text-[13.5px] text-[var(--ink-3)]">
      {text}
    </div>
  );
}

function LenhCli({ nhan, lenh }: { nhan: string; lenh: string }) {
  const [daChep, datDaChep] = useState(false);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-medium text-[var(--ink)]">{nhan}</span>
        <button
          type="button"
          className={NUT_PHU}
          onClick={() =>
            navigator.clipboard?.writeText(lenh).then(
              () => {
                datDaChep(true);
                setTimeout(() => datDaChep(false), 1500);
              },
              () => {},
            )
          }
        >
          {daChep ? "Đã chép" : "Chép"}
        </button>
      </div>
      <pre className="overflow-x-auto rounded-[8px] bg-[#1c1c1c] px-3 py-2 font-mono text-[12px] text-[#f1f2f0]">
        {lenh}
      </pre>
    </div>
  );
}
