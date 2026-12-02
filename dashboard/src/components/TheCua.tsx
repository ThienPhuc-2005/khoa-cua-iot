// Thẻ Tile cửa chuẩn Home Assistant: bo 12px viền mảnh, đĩa tròn icon MDI trạng thái, thanh nút lồng 8px ở đáy thẻ.
import { useEffect, useRef, useState } from "react";
import {
  mdiCheck,
  mdiClose,
  mdiDoor,
  mdiDoorOpen,
  mdiLockAlert,
  mdiLockOpenVariant,
  mdiRefresh,
  mdiShieldLock,
} from "@mdi/js";
import { conLaiKhoaTam, lucTrangThai, type Kho } from "../lib/kho";
import { baoLau } from "../lib/hien-thi";
import { NHAN_CHE_DO, NHAN_LENH, type TenLenhV2 } from "../lib/hop-dong";
import {
  BieuTuongTron,
  CongTac,
  MdiIcon,
  THE_HA,
  type MauChip,
} from "./ui";

const QUA_HAN_TT_MS = 180_000;

function dinhDangUptime(giay: number): string {
  const s = Math.max(0, Math.floor(giay));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}p`;
  const h = Math.floor(s / 3600);
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

export function TheCua({
  cua,
  ten,
  kho,
  bayGio,
  guiLenh,
  duocGui,
  lyDoKhoa,
  laV2,
  compact = false,
}: {
  cua: string;
  ten?: string;
  kho: Kho;
  bayGio: number;
  guiLenh: (
    lenh: TenLenhV2,
    thamso?: Record<string, unknown>,
  ) => Promise<unknown>;
  duocGui: boolean;
  lyDoKhoa?: string | null;
  laV2?: boolean | null;
  anhCu?: boolean;
  compact?: boolean;
}) {
  const du = kho.cua[cua];
  const tt = du?.trangThai;
  const ketNoi = du?.ketNoi;
  const conKhoa = conLaiKhoaTam(kho, cua, bayGio);
  const lucTt = lucTrangThai(du);
  const quaHan =
    ketNoi === "online" && lucTt !== null && bayGio - lucTt > QUA_HAN_TT_MS;
  const offline = ketNoi === "offline";
  const chuaRo = !ketNoi;

  const [xacNhanMo, datXacNhanMo] = useState(false);
  const [dangGuiLenh, datDangGuiLenh] = useState<TenLenhV2 | null>(null);
  const henHuy = useRef<ReturnType<typeof setTimeout> | null>(null);
  const xacNhanLucRef = useRef(0);
  const huyXacNhan = () => {
    if (henHuy.current) clearTimeout(henHuy.current);
    henHuy.current = null;
    xacNhanLucRef.current = 0;
    datXacNhanMo(false);
  };
  useEffect(() => huyXacNhan, []);

  const dangKhoaTam = tt?.che_do === "khoa_tam" || conKhoa !== null;
  const dangMo = tt?.cua === "mo";
  const dangCho = Object.values(kho.lenhCho).find((l) => l.cua === cua);
  const daKhoaNut =
    !duocGui ||
    dangGuiLenh !== null ||
    !!dangCho ||
    offline ||
    chuaRo ||
    laV2 === false;

  const lyDoNut =
    lyDoKhoa ??
    (offline
      ? "Thiết bị ngoại tuyến"
      : chuaRo
        ? "Chưa kết nối thiết bị"
        : laV2 === false
          ? "Firmware không hỗ trợ"
          : dangCho
            ? `Đang chờ phản hồi lệnh ${NHAN_LENH[dangCho.lenh]}…`
            : null);

  const thucHien = async (
    lenh: TenLenhV2,
    thamso?: Record<string, unknown>,
  ) => {
    datDangGuiLenh(lenh);
    try {
      await guiLenh(lenh, thamso);
    } finally {
      datDangGuiLenh(null);
    }
  };

  const bamMo = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (daKhoaNut) return;
    if (!xacNhanMo) {
      if (e.detail > 1) return; // chặn nhấp đúp vô ý mở ngay ở lần bấm đầu
      xacNhanLucRef.current = Date.now();
      datXacNhanMo(true);
      henHuy.current = setTimeout(() => {
        xacNhanLucRef.current = 0;
        datXacNhanMo(false);
      }, 5000);
      return;
    }
    if (Date.now() - xacNhanLucRef.current < 400) return; // chống bấm đúp nhanh < 400ms
    huyXacNhan();
    await thucHien("mo");
  };

  const mauIcon: MauChip =
    offline || chuaRo
      ? "xam"
      : dangKhoaTam
        ? "do"
        : dangMo
          ? "xanh"
          : "lam";

  const iconCua =
    offline || chuaRo
      ? mdiDoor
      : dangKhoaTam
        ? mdiLockAlert
        : dangMo
          ? mdiDoorOpen
          : mdiDoor;

  const nhanTrangThai = offline
    ? "Ngoại tuyến"
    : chuaRo
      ? "Chưa kết nối"
      : !tt
        ? "Trực tuyến"
        : dangKhoaTam
          ? `Khóa tạm${conKhoa !== null ? ` · ${dinhDangGiay(conKhoa)}` : ""}`
          : dangMo
            ? "Đang mở"
            : "Đã khóa";

  return (
    <section
      className={`${THE_HA} flex flex-col ${compact ? "p-3.5" : "p-4"} transition-colors`}
    >
      {/* Hàng đầu Tile: đĩa tròn icon MDI + Tên + Trạng thái phụ */}
      <div className="flex items-center gap-3">
        <BieuTuongTron path={iconCua} mau={mauIcon} co={compact ? "sm" : "md"} />

        <div className="min-w-0 flex-1">
          <h4
            title={ten ?? cua}
            className="truncate text-[15px] font-medium leading-snug text-[var(--ink)]"
          >
            {ten ?? cua}
          </h4>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12.5px] leading-snug text-[var(--ink-2)]">
            <span
              className={
                dangKhoaTam
                  ? "font-medium text-[var(--err)]"
                  : dangMo
                    ? "font-medium text-[var(--ok)]"
                    : ""
              }
            >
              {nhanTrangThai}
            </span>
            <span>·</span>
            <span className="font-mono text-[12px] text-[var(--ink-3)]">
              {cua}
            </span>
            {tt && (
              <>
                <span>·</span>
                <span>{tt.so_the} thẻ</span>
                <span>·</span>
                <span>{tt.van_tay ? `${tt.so_van_tay} vân tay` : "lỗi VT"}</span>
              </>
            )}
            {quaHan && (
              <span className="font-medium text-[var(--warn)]">
                · Treo {baoLau(lucTt, bayGio)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Thanh điều khiển lồng đáy thẻ (giống feature bar bo 8px của Home Assistant) */}
      <div className="mt-3.5 flex items-center gap-2">
        {xacNhanMo ? (
          <>
            <button
              type="button"
              disabled={daKhoaNut}
              onClick={bamMo}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[var(--ok)] px-3.5 text-[14px] font-medium text-white transition-colors hover:brightness-105"
            >
              <MdiIcon path={mdiCheck} size={18} />
              <span>Nhấn lại để mở</span>
            </button>
            <button
              type="button"
              onClick={huyXacNhan}
              title="Hủy"
              aria-label="Hủy"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[var(--surface-2)] text-[var(--ink-2)] hover:text-[var(--ink)]"
            >
              <MdiIcon path={mdiClose} size={19} />
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={daKhoaNut}
            onClick={bamMo}
            title={lyDoNut ?? "Mở khóa từ xa"}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-[8px] bg-[var(--accent-soft)] px-3.5 text-[14px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white disabled:bg-[var(--surface-2)] disabled:text-[var(--ink-3)]"
          >
            <MdiIcon path={mdiLockOpenVariant} size={18} />
            <span>
              {dangGuiLenh === "mo" || dangCho?.lenh === "mo"
                ? "Đang mở…"
                : "Mở cửa"}
            </span>
          </button>
        )}

        {dangKhoaTam && (
          <button
            type="button"
            disabled={daKhoaNut}
            onClick={() => void thucHien("huy_khoa_tam")}
            className="flex h-10 items-center justify-center gap-1 rounded-[8px] bg-[var(--err-soft)] px-3 text-[13.5px] font-medium text-[var(--err)] hover:brightness-95"
          >
            Hủy khóa
          </button>
        )}

        <button
          type="button"
          disabled={daKhoaNut}
          onClick={() => void thucHien("trang_thai")}
          title="Làm mới trạng thái"
          aria-label="Làm mới trạng thái"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[var(--surface-2)] text-[var(--ink-2)] transition-colors hover:text-[var(--ink)] disabled:opacity-45"
        >
          <MdiIcon path={mdiRefresh} size={19} />
        </button>
      </div>

      {/* Hàng thông số phụ, telemetry IoT (nonce / nhịp tim / RSSI / heap) & công tắc 2 lớp khi trực tuyến */}
      {!compact && tt && (
        <div className="mt-3 space-y-1.5 border-t border-[var(--border)] pt-2.5 text-[12.5px] text-[var(--ink-2)]">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-[12px]">
              <span>{NHAN_CHE_DO[tt.che_do]}</span>
              <span className="text-[var(--ink-3)]">·</span>
              <span className="truncate">{tt.fw}</span>
              {tt.uptime !== undefined && (
                <>
                  <span className="text-[var(--ink-3)]">·</span>
                  <span className="tabular-nums" title="Thời gian chạy liên tục">
                    {dinhDangUptime(tt.uptime)}
                  </span>
                </>
              )}
              {lucTt !== null && (
                <>
                  <span className="text-[var(--ink-3)]">·</span>
                  <span
                    className={quaHan ? "font-medium text-[var(--warn)]" : "text-[var(--ink-3)]"}
                    title="Lần nhận trangthai gần nhất"
                  >
                    {baoLau(lucTt, bayGio)}
                  </span>
                </>
              )}
            </div>
            {typeof tt.hai_lop === "boolean" && (
              <div className="flex shrink-0 items-center gap-1.5">
                <MdiIcon
                  path={mdiShieldLock}
                  size={15}
                  className="text-[var(--ink-3)]"
                />
                <span>2 lớp</span>
                <CongTac
                  bat={tt.hai_lop}
                  disabled={daKhoaNut}
                  nhan="Xác thực 2 lớp"
                  onChange={(bat) => void thucHien("che_do_2_lop", { bat })}
                />
              </div>
            )}
          </div>
          {(tt.nonce || tt.rssi !== undefined || tt.heap !== undefined || (tt.muc_khoa ?? 0) > 0) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11.5px] text-[var(--ink-3)] tabular-nums">
              {tt.nonce && (
                <span title={`Nonce phiên v2: ${tt.nonce}`}>
                  nonce <span className="text-[var(--ink-2)]">{tt.nonce.slice(0, 8)}</span>
                </span>
              )}
              {tt.rssi !== undefined && (
                <span title="Cường độ tín hiệu WiFi (RSSI)">
                  WiFi <span className="text-[var(--ink-2)]">{tt.rssi} dBm</span>
                </span>
              )}
              {tt.heap !== undefined && (
                <span title="RAM trống trên ESP32">
                  RAM <span className="text-[var(--ink-2)]">{Math.round(tt.heap / 1024)} KB</span>
                </span>
              )}
              {(tt.muc_khoa ?? 0) > 0 && (
                <span className="font-medium text-[var(--warn)]">
                  khóa bậc {tt.muc_khoa}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {!dangKhoaTam && tt && tt.sai > 0 && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[8px] bg-[var(--warn-soft)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--warn)]">
          <span>Sai liên tiếp {tt.sai}/5</span>
          <div className="flex gap-1" aria-hidden>
            {[1, 2, 3, 4, 5].map((n) => (
              <span
                key={n}
                className={`h-1.5 w-3.5 rounded-full ${
                  n <= tt.sai ? "bg-[var(--warn)]" : "bg-[var(--border)]"
                }`}
              />
            ))}
          </div>
        </div>
      )}

      <DongKetQua ten={cua} kho={kho} bayGio={bayGio} lyDoChan={lyDoNut} />
    </section>
  );
}

export function DongKetQua({
  ten,
  kho,
  bayGio,
  lyDoChan,
}: {
  ten: string;
  kho: Kho;
  bayGio: number;
  lyDoChan?: string | null;
}) {
  const dangCho = Object.values(kho.lenhCho).find((l) => l.cua === ten);
  if (dangCho)
    return (
      <p className="mt-2 text-[12.5px] font-medium text-[var(--accent)]">
        Đang gửi {NHAN_LENH[dangCho.lenh]}…
      </p>
    );
  const kq = kho.ketQua[ten];
  if (kq && bayGio - kq.luc < 30_000) {
    return (
      <p
        className={`mt-2 text-[12.5px] font-medium ${
          kq.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
        }`}
      >
        {NHAN_LENH[kq.lenh]}: {kq.lydo}
      </p>
    );
  }
  if (lyDoChan)
    return (
      <p className="mt-2 text-[12px] text-[var(--ink-3)]">{lyDoChan}</p>
    );
  return null;
}

export function dinhDangGiay(giay: number): string {
  const s = Math.max(0, Math.round(giay));
  return s < 60
    ? `${s}s`
    : `${Math.floor(s / 60)}p ${String(s % 60).padStart(2, "0")}s`;
}
