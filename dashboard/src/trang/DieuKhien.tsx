// Trang Cửa chuẩn Home Assistant Sections: dải badge tóm tắt căn giữa phía trên + 2 cột nhóm (Thiết bị khóa + Truy cập nhanh | Nhật ký).
import { useCallback, useMemo, useState } from "react";
import {
  mdiAccessPointNetwork,
  mdiAccessPointNetworkOff,
  mdiChip,
  mdiDoor,
  mdiDownload,
  mdiFingerprint,
  mdiHistory,
  mdiLockOpenVariant,
  mdiShieldAlert,
  mdiShieldCheck,
  mdiTuneVariant,
} from "@mdi/js";
import { NhatKy } from "../components/NhatKy";
import { TheCua } from "../components/TheCua";
import {
  Bang,
  BieuTuongTron,
  ChonMenu,
  MdiIcon,
  THE_HA,
  TieuDeMuc,
  type MauChip,
} from "../components/ui";
import { chonCuaDemo, cuaChinhCua } from "../lib/cua-demo";
import { useBayGio } from "../lib/dung-mqtt";
import { urlVelxioCua } from "../lib/he-thong";
import { thoiDiem } from "../lib/kho";
import { laHomNay } from "../lib/hien-thi";
import { useApp } from "../lib/ngu-canh";
import { type TenLenhV2 } from "../lib/hop-dong";
import { useDsThe, type HangThe } from "../lib/ten-the";

function taoTenMa(dsThe: HangThe[]) {
  return (
    cach: string | undefined,
    ma: string | undefined,
    suKien?: string,
  ) => {
    if (!ma) return null;
    const loai =
      cach === "the" || suKien === "them_the" || suKien === "xoa_the"
        ? "the"
        : cach === "van_tay" ||
            suKien === "dk_van_tay" ||
            suKien === "xoa_van_tay"
          ? "van_tay"
          : null;
    if (!loai) return null;
    return (
      dsThe.find(
        (t) =>
          t.loai === loai &&
          (loai === "the"
            ? t.ma.toUpperCase() === ma.toUpperCase()
            : t.ma === ma),
      )?.ten ?? null
    );
  };
}

export default function DieuKhien() {
  const {
    nha,
    laQuanTri,
    kc,
    ht,
    htLuc,
    broker,
    lyDoKhongGui,
    tenCua,
    dsCua,
    di,
  } = useApp();
  const bayGio = useBayGio(1000);
  const { ds: dsThe } = useDsThe();

  const tenMa = useCallback(taoTenMa(dsThe), [dsThe]);

  const gui =
    (cua: string) => (lenh: TenLenhV2, thamso?: Record<string, unknown>) =>
      kc.guiLenh(cua, lenh, thamso);

  const xoaLichSu = async () => {
    if (!confirm("Xóa toàn bộ lịch sử ra vào?")) return;
    await kc.xoaLichSu();
  };

  const homNay = useMemo(() => {
    let mo = 0,
      tuChoi = 0,
      canhBao = 0;
    for (const d of kc.kho.nhatKy) {
      if (d.loai !== "su_kien" || !laHomNay(thoiDiem(d), bayGio)) continue;
      const sk = d.tin.su_kien;
      if (sk === "mo") mo++;
      else if (sk === "tu_choi") tuChoi++;
      else if (sk === "khoa_tam" || sk === "quan_tri") canhBao++;
    }
    return { mo, tuChoi, canhBao };
  }, [kc.kho.nhatKy, bayGio]);

  const cuaOnline = dsCua.filter(
    (c) => kc.kho.cua[c]?.ketNoi === "online",
  ).length;
  const choKhoiDong = ht
    ? Math.max(
        0,
        ht.lenh.conLaiKhoiDongGiay - Math.floor((bayGio - htLuc) / 1000),
      )
    : 0;

  const brokerOk = broker.tinhTrang === "da_noi";
  const brokerMat = broker.tinhTrang === "mat_noi";

  return (
    <div className="mx-auto w-full max-w-[1160px] px-5 py-5 lg:px-7">
      {/* Dải badge tóm tắt căn giữa phía trên (đặc trưng Home Assistant) */}
      <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => di("cai-dat")}
          title={broker.loi ?? ht?.broker.moTa ?? undefined}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-hover)]"
        >
          <MdiIcon
            path={brokerMat ? mdiAccessPointNetworkOff : mdiAccessPointNetwork}
            size={17}
            className={
              brokerOk
                ? "text-[var(--ok)]"
                : brokerMat
                  ? "text-[var(--err)]"
                  : "text-[var(--ink-3)]"
            }
          />
          <span>
            {brokerOk
              ? "Broker trực tuyến"
              : brokerMat
                ? "Broker mất nối"
                : "Đang nối…"}
          </span>
        </button>

        <span className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13.5px] font-medium text-[var(--ink)] tabular-nums">
          <MdiIcon
            path={mdiDoor}
            size={17}
            className={
              cuaOnline > 0 ? "text-[var(--accent)]" : "text-[var(--ink-3)]"
            }
          />
          <span>
            {cuaOnline}/{dsCua.length} cửa trực tuyến
          </span>
        </span>

        <span className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13.5px] font-medium text-[var(--ink)] tabular-nums">
          <MdiIcon
            path={mdiLockOpenVariant}
            size={17}
            className="text-[var(--ok)]"
          />
          <span>{homNay.mo} mở hôm nay</span>
        </span>

        <button
          type="button"
          onClick={() => di("bao-mat")}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13.5px] font-medium text-[var(--ink)] tabular-nums transition-colors hover:bg-[var(--surface-hover)]"
        >
          <MdiIcon
            path={mdiShieldAlert}
            size={17}
            className={
              homNay.tuChoi + homNay.canhBao > 0
                ? "text-[var(--err)]"
                : "text-[var(--ink-3)]"
            }
          />
          <span>
            {homNay.tuChoi} từ chối · {homNay.canhBao} cảnh báo
          </span>
        </button>
      </div>

      {(brokerMat || choKhoiDong > 0 || ht?.ghiNhatKy.chiDoc) && (
        <div className="mb-5 grid gap-2.5">
          {brokerMat && (
            <Bang mau="do">
              Mất kết nối broker{broker.loi ? ` (${broker.loi})` : ""}.
            </Bang>
          )}
          {choKhoiDong > 0 && (
            <Bang mau="vang">
              Đang khởi tạo phiên ký lệnh — sẵn sàng sau{" "}
              <b className="font-mono tabular-nums">{choKhoiDong} giây</b>.
            </Bang>
          )}
          {ht?.ghiNhatKy.chiDoc && (
            <Bang mau="vang">Server đang ở chế độ chỉ đọc.</Bang>
          )}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_368px] lg:items-stretch">
        {/* Cột trái: nhóm Thiết bị khóa + nhóm Truy cập nhanh dạng mini-tile 2 cột */}
        <div className="flex flex-col gap-6">
          <div>
            <TieuDeMuc
              icon={mdiDoor}
              tieuDe="Thiết bị khóa"
              phu={
                <span className="tabular-nums">
                  {cuaOnline}/{dsCua.length} trực tuyến
                </span>
              }
            />
            <div className="grid items-start gap-3.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {dsCua.map((c) => (
                <TheCua
                  key={c}
                  cua={c}
                  ten={tenCua(c)}
                  kho={kc.kho}
                  bayGio={bayGio}
                  guiLenh={gui(c)}
                  duocGui={!lyDoKhongGui}
                  lyDoKhoa={lyDoKhongGui}
                  laV2={ht?.lenh.cua[c]?.laV2 ?? null}
                />
              ))}
            </div>
          </div>

          <div>
            <TieuDeMuc icon={mdiTuneVariant} tieuDe="Truy cập nhanh" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MiniTile
                icon={mdiChip}
                mau="tim"
                tieuDe={laQuanTri && urlVelxioCua(ht) !== null ? "Mô phỏng mạch" : "Thiết bị giả lập"}
                moTa={laQuanTri && urlVelxioCua(ht) !== null ? "Velxio chia đôi · Thiết bị giả" : "Giả lập ESP32 ngay trên server"}
                onClick={() => (laQuanTri && urlVelxioCua(ht) !== null ? di("mo-phong", "demo") : di("thiet-bi-gia"))}
              />
              <MiniTile
                icon={mdiFingerprint}
                mau="lam"
                tieuDe="Thẻ & Vân tay"
                moTa={`${dsThe.length} định danh đã lưu`}
                onClick={() => di("nguoi-dung")}
              />
              <MiniTile
                icon={mdiShieldCheck}
                mau="xanh"
                tieuDe="Kiểm chứng bảo mật"
                moTa="TLS · ACL · HMAC-SHA256"
                onClick={() => di("bao-mat")}
              />
              <a
                href={`/api/lich-su.csv?nha=${encodeURIComponent(nha)}`}
                className={`${THE_HA} flex min-h-[72px] items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-hover)]`}
              >
                <BieuTuongTron path={mdiDownload} mau="vang" co="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-medium text-[var(--ink)]">
                    Xuất nhật ký CSV
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-[var(--ink-2)]">
                    Tải toàn bộ lịch sử ra vào
                  </span>
                </span>
              </a>
            </div>
          </div>
        </div>

        {/* Cột phải: nhóm Hoạt động gần đây */}
        <div className="flex flex-col">
          <TieuDeMuc
            icon={mdiHistory}
            tieuDe="Hoạt động gần đây"
            phu={
              <span className="tabular-nums">{kc.kho.nhatKy.length} dòng</span>
            }
          />
          <NhatKy
            ds={kc.kho.nhatKy}
            dsCua={dsCua}
            tenCua={tenCua}
            bayGio={bayGio}
            tenMa={tenMa}
            xoa={laQuanTri ? () => void xoaLichSu() : undefined}
            className="flex-1"
          />
        </div>
      </div>
    </div>
  );
}

function MiniTile({
  icon,
  mau,
  tieuDe,
  moTa,
  onClick,
}: {
  icon: string;
  mau: MauChip;
  tieuDe: string;
  moTa: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${THE_HA} flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-hover)]`}
    >
      <BieuTuongTron path={icon} mau={mau} co="md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-medium text-[var(--ink)]">
          {tieuDe}
        </span>
        <span className="mt-0.5 block truncate text-[12.5px] text-[var(--ink-2)]">
          {moTa}
        </span>
      </span>
    </button>
  );
}

/** Bản gọn dùng trong chế độ chia đôi Velxio. */
export function DieuKhienGon() {
  const { kc, ht, lyDoKhongGui, anhCu, tenCua, dsCua, di } = useApp();
  const bayGio = useBayGio(1000);
  const { ds: dsThe } = useDsThe();
  const tenMa = useCallback(taoTenMa(dsThe), [dsThe]);
  // null = chưa tự chọn tay → bám theo cửa chính khi danh sách cửa nạp xong từ SSE
  const [cuaChon, datCuaChon] = useState<string | null>(null);
  const giaTriChon = cuaChon ?? cuaChinhCua(dsCua);
  const { hien, an } = chonCuaDemo(dsCua, kc.kho, giaTriChon);
  const nhatKyCua = useMemo(
    () => kc.kho.nhatKy.filter((d) => hien.includes(d.cua)),
    [kc.kho.nhatKy, hien],
  );
  const gui =
    (cua: string) => (lenh: TenLenhV2, thamso?: Record<string, unknown>) =>
      kc.guiLenh(cua, lenh, thamso);

  return (
    <div className="grid gap-3 p-3.5">
      {dsCua.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-[var(--ink-2)]">
            Cửa hiển thị
          </span>
          <ChonMenu
            value={giaTriChon}
            onChange={datCuaChon}
            ariaLabel="Cửa hiển thị"
            canhPhai
            options={[
              { value: "", label: "Tất cả cửa online" },
              ...dsCua.map((c) => ({ value: c, label: tenCua(c) })),
            ]}
          />
        </div>
      )}
      {hien.map((c) => (
        <TheCua
          key={c}
          cua={c}
          ten={tenCua(c)}
          kho={kc.kho}
          bayGio={bayGio}
          guiLenh={gui(c)}
          duocGui={!lyDoKhongGui}
          lyDoKhoa={lyDoKhongGui}
          laV2={ht?.lenh.cua[c]?.laV2 ?? null}
          anhCu={anhCu}
          compact
        />
      ))}
      {an.length > 0 && (
        <p className="text-[12.5px] text-[var(--ink-2)]">
          Đang ẩn: {an.map(tenCua).join(", ")} ·{" "}
          <button
            type="button"
            onClick={() => di("thiet-bi-gia")}
            className="font-medium text-[var(--accent)] hover:underline"
          >
            Chuyển sang Thiết bị giả
          </button>
        </p>
      )}
      <NhatKy
        ds={nhatKyCua}
        dsCua={hien}
        tenCua={tenCua}
        bayGio={bayGio}
        tenMa={tenMa}
        compact
      />
    </div>
  );
}
