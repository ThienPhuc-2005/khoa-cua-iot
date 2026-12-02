// Nhật ký chuẩn Logbook của Home Assistant: thẻ 12px, mỗi dòng có đĩa tròn MDI 32px theo loại sự kiện.
import { useMemo, useState, type ReactNode } from "react";
import {
  mdiCancel,
  mdiCreditCardWireless,
  mdiDeleteOutline,
  mdiExitRun,
  mdiFingerprint,
  mdiInformationOutline,
  mdiLockAlert,
  mdiLockOpenVariant,
} from "@mdi/js";
import { thoiDiem, type DongNhatKy, type DongSuKien } from "../lib/kho";
import { gioTrongNgay, nhanNgay } from "../lib/hien-thi";
import { NHAN_CACH, NHAN_SU_KIEN } from "../lib/hop-dong";
import { lyDoCoDau } from "../lib/ly-do";
import {
  BieuTuongTron,
  Chip,
  ChonMenu,
  MdiIcon,
  O_NHAP,
  THE_HA,
  type MauChip,
} from "./ui";

type BoLoc = "tat_ca" | "mo" | "tu_choi" | "canh_bao";

const LOC: { id: BoLoc; nhan: string }[] = [
  { id: "tat_ca", nhan: "Tất cả" },
  { id: "mo", nhan: "Mở" },
  { id: "tu_choi", nhan: "Từ chối" },
  { id: "canh_bao", nhan: "Cảnh báo" },
];

function mauCua(d: DongSuKien): MauChip {
  const sk = d.tin.su_kien;
  if (sk === "mo" || sk === "het_khoa_tam") return "xanh";
  if (sk === "tu_choi" || sk === "khoa_tam") return "do";
  if (d.canhBao || sk === "khoi_dong") return "vang";
  return "lam";
}

function iconCua(d: DongSuKien): string {
  const sk = d.tin.su_kien;
  if (sk === "khoa_tam" || d.canhBao) return mdiLockAlert;
  if (sk === "tu_choi") return mdiCancel;
  if (sk === "mo") {
    if (d.tin.cach === "van_tay") return mdiFingerprint;
    if (d.tin.cach === "the") return mdiCreditCardWireless;
    if (d.tin.cach === "nut") return mdiExitRun;
    return mdiLockOpenVariant;
  }
  return mdiInformationOutline;
}

export function NhatKy({
  ds,
  dsCua,
  tenCua,
  bayGio,
  tenMa,
  xoa,
  compact = false,
  className = "",
}: {
  ds: DongNhatKy[];
  dsCua: string[];
  tenCua: (id: string) => string;
  bayGio: number;
  tenMa: (
    cach: string | undefined,
    ma: string | undefined,
    suKien?: string,
  ) => string | null;
  xoa?: () => void;
  compact?: boolean;
  className?: string;
}) {
  const [loc, datLoc] = useState<BoLoc>("tat_ca");
  const [cuaLoc, datCuaLoc] = useState("");
  const [tim, datTim] = useState("");

  const hien = useMemo(() => {
    const tu = tim.trim().toLowerCase();
    return ds.filter((d) => {
      if (cuaLoc && d.cua !== cuaLoc) return false;
      if (d.loai === "thieu") return loc === "tat_ca" && !tu;
      const sk = d.tin.su_kien;
      if (loc === "mo" && sk !== "mo") return false;
      if (loc === "tu_choi" && sk !== "tu_choi") return false;
      if (loc === "canh_bao" && !d.canhBao && sk !== "khoa_tam") return false;
      if (tu) {
        const nguoi =
          tenMa(d.tin.cach, d.tin.ma, d.tin.su_kien)?.toLowerCase() ?? "";
        const lydoDich = d.tin.lydo ? lyDoCoDau(d.tin.lydo).toLowerCase() : "";
        const khop =
          (d.tin.ma ?? "").toLowerCase().includes(tu) ||
          (d.tin.lydo ?? "").toLowerCase().includes(tu) ||
          lydoDich.includes(tu) ||
          nguoi.includes(tu) ||
          d.cua.toLowerCase().includes(tu) ||
          tenCua(d.cua).toLowerCase().includes(tu);
        if (!khop) return false;
      }
      return true;
    });
  }, [ds, loc, cuaLoc, tim, tenMa, tenCua]);

  return (
    <section
      className={`${THE_HA} flex flex-col overflow-hidden ${compact ? "" : "min-h-[320px]"} ${className}`}
    >
      <div className="space-y-2.5 border-b border-[var(--border)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {LOC.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => datLoc(b.id)}
                className={`rounded-full px-3 py-1.5 text-[13.5px] font-medium transition-colors ${
                  loc === b.id
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                }`}
              >
                {b.nhan}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {compact && dsCua.length > 1 && (
              <ChonMenu
                value={cuaLoc}
                onChange={datCuaLoc}
                ariaLabel="Lọc cửa"
                options={[
                  { value: "", label: "Tất cả cửa" },
                  ...dsCua.map((c) => ({ value: c, label: tenCua(c) })),
                ]}
              />
            )}
            {xoa && ds.length > 0 && (
              <button
                type="button"
                onClick={xoa}
                title="Xóa lịch sử"
                aria-label="Xóa lịch sử"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-3)] hover:bg-[var(--err-soft)] hover:text-[var(--err)]"
              >
                <MdiIcon path={mdiDeleteOutline} size={19} />
              </button>
            )}
          </div>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-2">
            {dsCua.length > 1 && (
              <ChonMenu
                value={cuaLoc}
                onChange={datCuaLoc}
                ariaLabel="Lọc cửa"
                options={[
                  { value: "", label: "Tất cả cửa" },
                  ...dsCua.map((c) => ({ value: c, label: tenCua(c) })),
                ]}
              />
            )}
            <input
              value={tim}
              onChange={(e) => datTim(e.target.value)}
              placeholder="Tìm người, mã thẻ, lý do…"
              className={`${O_NHAP} h-10 min-w-[120px] flex-1`}
            />
          </div>
        )}
      </div>

      <div
        className={`flex-1 overflow-y-auto ${compact ? "max-h-[320px]" : "max-h-[420px]"}`}
      >
        {hien.length === 0 ? (
          <div className="flex h-full min-h-[200px] items-center justify-center px-4 text-center text-[14px] text-[var(--ink-3)]">
            {ds.length === 0 ? "Chưa có hoạt động nào" : "Không có bản ghi khớp"}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {hien.map((d, i) => {
              const giay = thoiDiem(d);
              const ngay = nhanNgay(giay, bayGio);
              const hienNgay =
                i === 0 || ngay !== nhanNgay(thoiDiem(hien[i - 1]), bayGio);

              if (d.loai === "thieu") {
                return (
                  <li key={d.khoa}>
                    {hienNgay && <ThanhNgay nhan={ngay} />}
                    <div className="bg-[var(--warn-soft)] px-4 py-2.5 text-[13px] text-[var(--warn)]">
                      Thiếu {d.den - d.tu + 1} bản ghi ({tenCua(d.cua)} · boot #
                      {d.boot}, stt {d.tu}–{d.den} — mất gói QoS 0 / tràn vòng đệm)
                    </div>
                  </li>
                );
              }

              const nguoi = tenMa(d.tin.cach, d.tin.ma, d.tin.su_kien);
              const mau = mauCua(d);
              const nhanSk = NHAN_SU_KIEN[d.tin.su_kien];
              const lyDo = d.tin.lydo ? lyDoCoDau(d.tin.lydo) : null;

              const phu: ReactNode[] = [];
              if (nguoi) phu.push(<span key="sk">{nhanSk}</span>);
              if (d.tin.ma)
                phu.push(
                  <span key="ma" className="font-mono">
                    {d.tin.ma}
                  </span>,
                );
              if (d.tin.cach)
                phu.push(<span key="cach">{NHAN_CACH[d.tin.cach]}</span>);
              if (dsCua.length > 1)
                phu.push(<span key="cua">{tenCua(d.cua)}</span>);

              return (
                <li key={d.khoa}>
                  {hienNgay && <ThanhNgay nhan={ngay} />}
                  <div className="flex items-start gap-3 px-4 py-3 hover:bg-[var(--surface-hover)]">
                    <BieuTuongTron path={iconCua(d)} mau={mau} co="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14.5px] font-medium text-[var(--ink)]">
                          {nguoi ?? nhanSk}
                        </span>
                        <span className="shrink-0 font-mono text-[12.5px] text-[var(--ink-3)] tabular-nums">
                          {gioTrongNgay(giay)}
                        </span>
                      </div>
                      {(phu.length > 0 || d.tin.gui_lai) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--ink-2)]">
                          {phu.map((muc, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1.5"
                            >
                              {idx > 0 && <span aria-hidden>·</span>}
                              {muc}
                            </span>
                          ))}
                          {d.tin.gui_lai && <Chip mau="xam">Gửi bù</Chip>}
                        </div>
                      )}
                      {lyDo && lyDo !== nhanSk && (
                        <p className="mt-0.5 truncate text-[13px] text-[var(--ink-3)]">
                          {lyDo}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function ThanhNgay({ nhan }: { nhan: string }) {
  return (
    <div className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--bg)] px-3.5 py-1 text-[11.5px] font-medium text-[var(--ink-3)]">
      {nhan}
    </div>
  );
}
