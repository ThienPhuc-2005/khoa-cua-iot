// Biểu đồ SVG phong cách Home Assistant (cột bo nhẹ 3px ở đỉnh, bảng số liệu 12px, màu Material rõ nét).
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { BieuTuongTron, THE_HA, type MauChip } from "./ui";

export const MAU = {
  mo: "var(--ok)",
  tuChoi: "var(--err)",
  khoaTam: "var(--warn)",
  luoi: "var(--border)",
  goc: "var(--border-strong)",
  chuPhu: "var(--ink-2)",
  chim: "var(--warn)",
} as const;

export const soVN = new Intl.NumberFormat("vi-VN");
export const phanTramVN = (x: number) =>
  `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(x * 100)}%`;

export function trucTron(
  lonNhat: number,
  soKhoang = 4,
): { dinh: number; buoc: number } {
  if (!(lonNhat > 0)) return { dinh: 1, buoc: 1 };
  const tho = lonNhat / soKhoang;
  const mu = 10 ** Math.floor(Math.log10(tho));
  const f = tho / mu;
  const buoc = Math.max(
    1,
    (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 && mu >= 10 ? 2.5 : f <= 5 ? 5 : 10) *
      mu,
  );
  return { dinh: Math.ceil(lonNhat / buoc) * buoc, buoc };
}

function ChuChim({ x, chu }: { x: number; chu: string }) {
  return (
    <text
      x={x}
      y={12}
      textAnchor="end"
      fontSize={11}
      fontWeight={600}
      fill={MAU.chim}
      className="font-mono"
    >
      {chu}
    </text>
  );
}

function useRong<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [rong, datRong] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => datRong(Math.floor(el.clientWidth)));
    ro.observe(el);
    datRong(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return [ref, rong] as const;
}

function duongCot(x: number, yTren: number, w: number, yGoc: number): string {
  const h = yGoc - yTren;
  if (h <= 0) return "";
  const r = Math.min(3, h, w / 2);
  return `M${x},${yGoc}V${yTren + r}Q${x},${yTren} ${x + r},${yTren}H${x + w - r}Q${x + w},${yTren} ${x + w},${yTren + r}V${yGoc}Z`;
}

function useChon(n: number) {
  const [chon, datChon] = useState<number | null>(null);
  const phim = (e: KeyboardEvent) => {
    if (n === 0) return;
    const cu = chon ?? -1;
    let moi: number | null = null;
    if (e.key === "ArrowRight") moi = Math.min(n - 1, cu + 1);
    else if (e.key === "ArrowLeft") moi = Math.max(0, cu < 0 ? 0 : cu - 1);
    else if (e.key === "Home") moi = 0;
    else if (e.key === "End") moi = n - 1;
    else if (e.key === "Escape") return datChon(null);
    if (moi !== null) {
      e.preventDefault();
      datChon(moi);
    }
  };
  return { chon, datChon, phim };
}

function GoiY({
  x,
  y,
  rong,
  children,
}: {
  x: number;
  y: number;
  rong: number;
  children: ReactNode;
}) {
  const neo = x < 90 ? "0%" : x > rong - 90 ? "-100%" : "-50%";
  return (
    <div
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-[8px] bg-[var(--ink)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--surface)] shadow-md"
      style={{
        left: x,
        top: Math.max(24, y),
        transform: `translate(${neo}, -100%)`,
      }}
      role="tooltip"
    >
      {children}
    </div>
  );
}

export type DiemCot = { nhan: string; nhanDai?: string; giaTri: number };

export function CotDoc({
  du,
  mau,
  cao = 200,
  donVi = "lượt",
  moiNhan = 1,
  tenChuoi,
  chuChim,
}: {
  du: DiemCot[];
  mau: string;
  cao?: number;
  donVi?: string;
  moiNhan?: number;
  tenChuoi: string;
  chuChim?: string;
}) {
  const [ref, rong] = useRong<HTMLDivElement>();
  const { chon, datChon, phim } = useChon(du.length);
  const tren = chuChim ? 28 : 20;
  const duoi = 24;
  const trai = 36;
  const phai = 16;
  const W = Math.max(rong, 160);
  const vungW = W - trai - phai;
  const vungH = cao - tren - duoi;
  const lonNhat = Math.max(0, ...du.map((d) => d.giaTri));
  const { dinh, buoc } = trucTron(lonNhat);
  const band = vungW / Math.max(1, du.length);
  const bw = Math.max(4, Math.min(20, band * 0.62));
  const y = (v: number) => tren + vungH - (v / dinh) * vungH;
  const yGoc = tren + vungH;
  const vach = Array.from(
    { length: Math.round(dinh / buoc) + 1 },
    (_, i) => i * buoc,
  );
  const iDinh = lonNhat > 0 ? du.findIndex((d) => d.giaTri === lonNhat) : -1;
  const xGiua = (i: number) => trai + band * i + band / 2;

  return (
    <div ref={ref} className="relative">
      {rong > 0 && (
        <svg
          width={W}
          height={cao}
          role="img"
          aria-label={tenChuoi}
          tabIndex={0}
          onKeyDown={phim}
          onBlur={() => datChon(null)}
          onPointerLeave={() => datChon(null)}
          className="block focus:outline-none"
        >
          {chuChim && <ChuChim x={W - phai} chu={chuChim} />}
          {chon !== null && (
            <rect
              x={trai + band * chon}
              y={tren}
              width={band}
              height={vungH}
              fill="var(--surface-2)"
              rx={4}
            />
          )}
          {vach.map((v) => (
            <g key={v}>
              <line
                x1={trai}
                x2={W - phai}
                y1={y(v)}
                y2={y(v)}
                stroke={v === 0 ? MAU.goc : MAU.luoi}
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <text
                x={trai - 6}
                y={y(v)}
                dy="0.32em"
                textAnchor="end"
                fontSize={11.5}
                fill={MAU.chuPhu}
                className="font-mono tabular-nums"
              >
                {soVN.format(v)}
              </text>
            </g>
          ))}
          {du.map((d, i) => (
            <path
              key={i}
              d={duongCot(xGiua(i) - bw / 2, y(d.giaTri), bw, yGoc)}
              fill={mau}
              opacity={chon === null || chon === i ? 0.92 : 0.3}
            />
          ))}
          {iDinh >= 0 && (
            <text
              x={xGiua(iDinh)}
              y={y(lonNhat) - 6}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              fill="var(--ink)"
              className="font-mono tabular-nums"
            >
              {soVN.format(lonNhat)}
            </text>
          )}
          {du.map((d, i) =>
            i % moiNhan === 0 ? (
              <text
                key={i}
                x={xGiua(i)}
                y={cao - 5}
                textAnchor="middle"
                fontSize={11.5}
                fill={chon === i ? "var(--ink)" : MAU.chuPhu}
                fontWeight={chon === i ? 600 : 400}
                className="font-mono"
              >
                {d.nhan}
              </text>
            ) : null,
          )}
          {du.map((_, i) => (
            <rect
              key={i}
              x={trai + band * i}
              y={tren}
              width={band}
              height={vungH}
              fill="transparent"
              onPointerEnter={() => datChon(i)}
              onPointerDown={() => datChon(i)}
            />
          ))}
        </svg>
      )}
      {chon !== null && du[chon] && (
        <GoiY x={xGiua(chon)} y={y(du[chon].giaTri) - 6} rong={W}>
          <b className="font-mono">{soVN.format(du[chon].giaTri)}</b> {donVi} ·{" "}
          {du[chon].nhanDai ?? du[chon].nhan}
        </GoiY>
      )}
    </div>
  );
}

export type HangNho = { khoa: string; nhan: string; mau: string; gt: number[] };

export function HangNhoTheoNgay({
  ngay,
  hang,
  caoHang = 50,
  chuChim,
}: {
  ngay: string[];
  hang: HangNho[];
  caoHang?: number;
  chuChim?: string;
}) {
  const [ref, rong] = useRong<HTMLDivElement>();
  const { chon, datChon, phim } = useChon(ngay.length);
  const trai = 96;
  const phai = 24;
  const duoi = 24;
  const dau = chuChim ? 20 : 4;
  const W = Math.max(rong, 240);
  const vungW = W - trai - phai;
  const cao = dau + hang.length * (caoHang + 12) + duoi;
  const band = vungW / Math.max(1, ngay.length);
  const bw = Math.max(3, Math.min(18, band - 2));
  const moiNhan = Math.max(
    1,
    Math.ceil(ngay.length / Math.max(1, Math.floor(vungW / 58))),
  );
  const xGiua = (i: number) => trai + band * i + band / 2;
  const nhanNgay = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

  return (
    <div ref={ref} className="relative">
      {rong > 0 && (
        <svg
          width={W}
          height={cao}
          role="img"
          aria-label="Diễn biến theo ngày"
          tabIndex={0}
          onKeyDown={phim}
          onBlur={() => datChon(null)}
          onPointerLeave={() => datChon(null)}
          className="block focus:outline-none"
        >
          {chuChim && <ChuChim x={W - phai} chu={chuChim} />}
          {chon !== null && (
            <rect
              x={trai + band * chon}
              y={dau}
              width={band}
              height={cao - duoi - dau}
              fill="var(--surface-2)"
              rx={4}
            />
          )}
          {hang.map((h, r) => {
            const lonNhat = Math.max(0, ...h.gt);
            const dinh = Math.max(1, lonNhat);
            const top = dau + r * (caoHang + 12) + 4;
            const yGoc = top + caoHang;
            return (
              <g key={h.khoa}>
                <circle
                  cx={6}
                  cy={top + caoHang / 2 - 4}
                  r={4}
                  fill={h.mau}
                />
                <text
                  x={16}
                  y={top + caoHang / 2 - 4}
                  dy="0.32em"
                  fontSize={13}
                  fontWeight={500}
                  fill="var(--ink)"
                >
                  {h.nhan}
                </text>
                <text
                  x={16}
                  y={top + caoHang / 2 + 12}
                  dy="0.32em"
                  fontSize={11.5}
                  fill={MAU.chuPhu}
                  className="font-mono tabular-nums"
                >
                  {lonNhat > 0 ? `đỉnh ${soVN.format(lonNhat)}` : "0"}
                </text>
                <line
                  x1={trai}
                  x2={W - phai}
                  y1={yGoc}
                  y2={yGoc}
                  stroke={MAU.goc}
                  strokeWidth={1}
                  shapeRendering="crispEdges"
                />
                {h.gt.map((v, i) =>
                  v > 0 ? (
                    <path
                      key={i}
                      d={duongCot(
                        xGiua(i) - bw / 2,
                        yGoc - (v / dinh) * (caoHang - 6),
                        bw,
                        yGoc,
                      )}
                      fill={h.mau}
                      opacity={chon === null || chon === i ? 0.92 : 0.3}
                    />
                  ) : null,
                )}
              </g>
            );
          })}
          {ngay.map((d, i) =>
            (ngay.length - 1 - i) % moiNhan === 0 ? (
              <text
                key={d}
                x={xGiua(i)}
                y={cao - 5}
                textAnchor="middle"
                fontSize={11.5}
                fill={chon === i ? "var(--ink)" : MAU.chuPhu}
                fontWeight={chon === i ? 600 : 400}
                className="font-mono"
              >
                {nhanNgay(d)}
              </text>
            ) : null,
          )}
          {ngay.map((d, i) => (
            <rect
              key={d}
              x={trai + band * i}
              y={dau}
              width={band}
              height={cao - duoi - dau}
              fill="transparent"
              onPointerEnter={() => datChon(i)}
              onPointerDown={() => datChon(i)}
            />
          ))}
        </svg>
      )}
      {chon !== null && ngay[chon] && (
        <GoiY x={xGiua(chon)} y={dau + 4} rong={W}>
          <div className="mb-1 font-mono text-[11px] opacity-80">
            {nhanNgay(ngay[chon])}/{ngay[chon].slice(0, 4)}
          </div>
          {hang.map((h) => (
            <div key={h.khoa} className="flex items-center gap-2">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: h.mau }}
              />
              <b className="font-mono">{soVN.format(h.gt[chon] ?? 0)}</b>
              <span>{h.nhan}</span>
            </div>
          ))}
        </GoiY>
      )}
    </div>
  );
}

export function ThanhNgang({
  du,
  mau,
  tong,
}: {
  du: { nhan: string; giaTri: number }[];
  mau: string;
  tong: number;
}) {
  const lonNhat = Math.max(1, ...du.map((d) => d.giaTri));
  return (
    <ul className="grid gap-3">
      {du.map((d) => (
        <li
          key={d.nhan}
          className="grid grid-cols-[6.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-[13.5px]"
        >
          <span className="truncate font-medium text-[var(--ink)]">
            {d.nhan}
          </span>
          <span className="block h-3 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(4, (d.giaTri / lonNhat) * 100)}%`,
                background: mau,
              }}
            />
          </span>
          <span className="whitespace-nowrap text-right font-mono text-[13px] tabular-nums text-[var(--ink)]">
            <b>{soVN.format(d.giaTri)}</b>
            {tong > 0 && (
              <span className="ml-1.5 text-[var(--ink-3)]">
                {phanTramVN(d.giaTri / tong)}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function DongHoTyLe({
  nhan,
  tyLe,
  chiTiet,
}: {
  nhan: string;
  tyLe: number | null;
  chiTiet?: string;
}) {
  const to =
    tyLe === null
      ? "bg-[var(--ink-3)]"
      : tyLe >= 0.95
        ? "bg-[var(--ok)]"
        : tyLe >= 0.8
          ? "bg-[var(--warn)]"
          : "bg-[var(--err)]";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13.5px]">
        <span className="truncate font-mono font-medium text-[var(--ink)]">
          {nhan}
        </span>
        <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--ink)]">
          {tyLe === null ? "—" : phanTramVN(tyLe)}
        </span>
      </div>
      <div
        className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={tyLe === null ? undefined : Math.round(tyLe * 100)}
      >
        <div
          className={`h-full rounded-full ${to}`}
          style={{ width: `${(tyLe ?? 0) * 100}%` }}
        />
      </div>
      {chiTiet && (
        <p className="mt-1 text-[12px] text-[var(--ink-3)]">{chiTiet}</p>
      )}
    </div>
  );
}

export function OSo({
  nhan,
  giaTri,
  phu,
  icon,
  mau = "xam",
}: {
  nhan: string;
  giaTri: string;
  phu?: ReactNode;
  icon?: string;
  mau?: MauChip;
}) {
  return (
    <div className={`${THE_HA} flex min-h-[82px] items-center gap-3.5 px-4 py-3.5`}>
      {icon && <BieuTuongTron path={icon} mau={mau} co="md" />}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] text-[var(--ink-2)]">{nhan}</div>
        <div className="font-mono text-[23px] leading-tight font-semibold text-[var(--ink)] tabular-nums">
          {giaTri}
        </div>
        {phu && (
          <div className="truncate text-[12.5px] text-[var(--ink-3)]">
            {phu}
          </div>
        )}
      </div>
    </div>
  );
}

export function BangSoLieu({
  cot,
  hang,
}: {
  cot: string[];
  hang: (string | number)[][];
}) {
  return (
    <details className="mt-3 text-[13px]">
      <summary className="cursor-pointer select-none font-medium text-[var(--ink-2)] hover:text-[var(--ink)]">
        Xem bảng số liệu
      </summary>
      <div className="mt-2 max-h-52 overflow-auto rounded-[8px] border border-[var(--border)]">
        <table className="w-full text-left">
          <thead className="sticky top-0 border-b border-[var(--border)] bg-[var(--bg)] text-[12px] text-[var(--ink-2)]">
            <tr>
              {cot.map((c) => (
                <th key={c} className="px-3 py-1.5 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] font-mono text-[12.5px] tabular-nums text-[var(--ink)]">
            {hang.map((h, i) => (
              <tr key={i}>
                {h.map((o, j) => (
                  <td key={j} className="px-3 py-1">
                    {typeof o === "number" ? soVN.format(o) : o}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
