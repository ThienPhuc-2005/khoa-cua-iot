// Hệ thống thành phần chuẩn Home Assistant Lovelace Sections dùng bộ icon Material Design (@mdi/js).
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  mdiAlertCircle,
  mdiCheck,
  mdiCheckCircle,
  mdiChevronDown,
  mdiInformationOutline,
} from "@mdi/js";

export const NUT_CHINH =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--btn-bg)] px-5 text-[14.5px] font-medium text-[var(--btn-ink)] transition-colors hover:bg-[var(--btn-bg-hover)] disabled:bg-[var(--surface-2)] disabled:text-[var(--ink-3)]";

export const NUT_PHU =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-2)] disabled:text-[var(--ink-3)] disabled:opacity-55";

export const NUT_NGUY_HIEM =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--err-border)] bg-[var(--err-soft)] px-4 text-[14px] font-medium text-[var(--err)] transition-colors hover:brightness-95 disabled:opacity-45";

export const O_NHAP =
  "h-10 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-[14.5px] text-[var(--ink)] placeholder:text-[var(--ink-3)] transition-colors focus:border-[var(--accent)] focus:outline-none disabled:opacity-45";

export const THE_HA =
  "rounded-[12px] border border-[var(--border)] bg-[var(--surface)]";

export const KHUNG = "mx-auto w-full max-w-[1320px] px-5 py-5 lg:px-7";

export type MauChip = "xanh" | "do" | "vang" | "lam" | "tim" | "xam";

/** Hiển thị icon chuẩn Material Design (cùng bộ icon của Home Assistant). */
export function MdiIcon({
  path,
  size = 20,
  className = "",
}: {
  path: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`shrink-0 fill-current ${className}`}
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
}

const MAU_TRON: Record<MauChip, string> = {
  xanh: "bg-[var(--ok-soft)] text-[var(--ok)]",
  do: "bg-[var(--err-soft)] text-[var(--err)]",
  vang: "bg-[var(--warn-soft)] text-[var(--warn)]",
  lam: "bg-[var(--accent-soft)] text-[var(--accent)]",
  tim: "bg-[var(--purple-soft)] text-[var(--purple)]",
  xam: "bg-[var(--surface-2)] text-[var(--ink-3)]",
};

/** Đĩa tròn chứa icon MDI — chi tiết đặc trưng của thẻ Tile trong Home Assistant. */
export function BieuTuongTron({
  path,
  mau = "xam",
  co = "md",
}: {
  path: string;
  mau?: MauChip;
  co?: "sm" | "md" | "lg";
}) {
  const kich =
    co === "sm"
      ? "h-9 w-9"
      : co === "lg"
        ? "h-11 w-11"
        : "h-10 w-10";
  const iconSize = co === "sm" ? 18 : co === "lg" ? 24 : 22;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${kich} ${MAU_TRON[mau]}`}
      aria-hidden
    >
      <MdiIcon path={path} size={iconSize} />
    </span>
  );
}

const MAU_LED: Record<MauChip, string> = {
  xanh: "bg-[var(--ok)]",
  do: "bg-[var(--err)]",
  vang: "bg-[var(--warn)]",
  lam: "bg-[var(--accent)]",
  tim: "bg-[var(--purple)]",
  xam: "bg-[var(--ink-3)]",
};

const MAU_CHIP: Record<MauChip, string> = {
  xanh: "border-[var(--ok-border)] bg-[var(--ok-soft)] text-[var(--ok)]",
  do: "border-[var(--err-border)] bg-[var(--err-soft)] text-[var(--err)]",
  vang: "border-[var(--warn-border)] bg-[var(--warn-soft)] text-[var(--warn)]",
  lam: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  tim: "border-[var(--border)] bg-[var(--purple-soft)] text-[var(--purple)]",
  xam: "border-[var(--border)] bg-[var(--surface-2)] text-[var(--ink-2)]",
};

export function Led({
  mau,
  nhapNhay = false,
}: {
  mau: MauChip;
  nhapNhay?: boolean;
}) {
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${MAU_LED[mau]} ${nhapNhay ? "animate-pulse" : ""}`}
      aria-hidden
    />
  );
}

export function Chip({
  mau,
  children,
  title,
  nhapNhay = false,
  tron = false,
}: {
  mau: MauChip;
  children: ReactNode;
  title?: string;
  nhapNhay?: boolean;
  tron?: boolean;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium leading-tight ${MAU_CHIP[mau]}`}
    >
      {(tron || nhapNhay) && <Led mau={mau} nhapNhay={nhapNhay} />}
      {children}
    </span>
  );
}

/** Tiêu đề nhóm trên nền #FAFAFA (giống "Living room", "Kitchen", "Energy" của Home Assistant). */
export function TieuDeMuc({
  icon,
  tieuDe,
  phu,
}: {
  icon: string;
  tieuDe: string;
  phu?: ReactNode;
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
      <div className="flex items-center gap-2 text-[var(--ink)]">
        <MdiIcon path={icon} size={19} className="text-[var(--ink-2)]" />
        <h3 className="text-[15.5px] font-medium tracking-[-0.01em]">
          {tieuDe}
        </h3>
      </div>
      {phu && (
        <div className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
          {phu}
        </div>
      )}
    </div>
  );
}

const MAU_BANG: Record<Exclude<MauChip, "xam" | "tim">, string> = {
  do: "border-[var(--err-border)] bg-[var(--err-soft)] text-[var(--err)]",
  vang: "border-[var(--warn-border)] bg-[var(--warn-soft)] text-[var(--warn)]",
  lam: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  xanh: "border-[var(--ok-border)] bg-[var(--ok-soft)] text-[var(--ok)]",
};

export function Bang({
  mau,
  children,
}: {
  mau: Exclude<MauChip, "xam" | "tim">;
  children: ReactNode;
}) {
  const icon =
    mau === "xanh"
      ? mdiCheckCircle
      : mau === "lam"
        ? mdiInformationOutline
        : mdiAlertCircle;
  return (
    <div
      className={`flex items-center gap-2.5 rounded-[12px] border px-4 py-3 text-[14.5px] font-medium ${MAU_BANG[mau]}`}
    >
      <MdiIcon path={icon} size={20} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Muc({
  nhan,
  giaTri,
  title,
  rong = false,
  canhBao = false,
}: {
  nhan: string;
  giaTri: string;
  title?: string;
  rong?: boolean;
  canhBao?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 border-b border-[var(--border)] py-2.5 last:border-b-0 ${rong ? "col-span-2" : ""}`}
      title={title}
    >
      <dt className="text-[14px] text-[var(--ink-2)]">{nhan}</dt>
      <dd
        className={`truncate text-right font-mono text-[14px] font-medium tabular-nums ${
          canhBao ? "text-[var(--err)]" : "text-[var(--ink)]"
        }`}
      >
        {giaTri}
      </dd>
    </div>
  );
}

export function CongTac({
  bat,
  disabled = false,
  onChange,
  nhan,
}: {
  bat: boolean;
  disabled?: boolean;
  onChange: (moi: boolean) => void;
  nhan: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={bat}
      aria-label={nhan}
      disabled={disabled}
      onClick={() => onChange(!bat)}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors disabled:opacity-40 ${
        bat ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
      }`}
    >
      <span
        className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-xs transition-transform ${
          bat ? "translate-x-[19px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

/** Ô chọn gọn kiểu menu nổi: dấu mũi tên nằm sát ngay sau chữ, không bị kéo dãn bởi mục dài trong danh sách. */
export function ChonMenu({
  value,
  onChange,
  options,
  ariaLabel,
  className = "",
  canhPhai = false,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
  className?: string;
  canhPhai?: boolean;
}) {
  const [mo, datMo] = useState(false);
  const hop = useRef<HTMLDivElement>(null);
  const dangChon = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!mo) return;
    const bamNgoai = (e: MouseEvent) => {
      if (hop.current && !hop.current.contains(e.target as Node)) datMo(false);
    };
    const phim = (e: KeyboardEvent) => {
      if (e.key === "Escape") datMo(false);
    };
    document.addEventListener("mousedown", bamNgoai);
    document.addEventListener("keydown", phim);
    return () => {
      document.removeEventListener("mousedown", bamNgoai);
      document.removeEventListener("keydown", phim);
    };
  }, [mo]);

  return (
    <div ref={hop} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={mo}
        onClick={() => datMo((v) => !v)}
        className="inline-flex h-10 max-w-[200px] items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] transition-colors hover:bg-[var(--surface-hover)] focus:border-[var(--accent)] focus:outline-none"
      >
        <span className="truncate">{dangChon?.label ?? ""}</span>
        <MdiIcon
          path={mdiChevronDown}
          size={18}
          className={`text-[var(--ink-2)] transition-transform ${mo ? "rotate-180" : ""}`}
        />
      </button>

      {mo && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${canhPhai ? "right-0" : "left-0"} z-30 mt-1.5 min-w-[190px] max-w-[300px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg`}
        >
          {options.map((o) => {
            const chon = o.value === value;
            return (
              <li key={o.value} role="option" aria-selected={chon}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    datMo(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left text-[13.5px] transition-colors ${
                    chon
                      ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                      : "text-[var(--ink)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <span className="truncate">{o.label}</span>
                  {chon && <MdiIcon path={mdiCheck} size={16} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
