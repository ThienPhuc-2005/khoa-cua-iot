// Thiết bị giả lập (chế độ thứ 3 trong tab Mô phỏng) — phong cách thẻ Home Assistant + bộ icon MDI.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  mdiChip,
  mdiCreditCardWireless,
  mdiDoor,
  mdiDoorOpen,
  mdiExitRun,
  mdiFingerprint,
  mdiHistory,
  mdiLockAlert,
  mdiPlay,
  mdiRestart,
  mdiStop,
  mdiWifiOff,
} from "@mdi/js";
import { dinhDangGiay } from "../components/TheCua";
import {
  Bang,
  BieuTuongTron,
  Chip,
  KHUNG,
  MdiIcon,
  Muc,
  NUT_CHINH,
  NUT_NGUY_HIEM,
  NUT_PHU,
  O_NHAP,
  THE_HA,
  TieuDeMuc,
} from "../components/ui";
import { LoiApi, useBayGio } from "../lib/dung-mqtt";
import { NHAN_CHE_DO, SAI_TOI_DA } from "../lib/hop-dong";
import { baoLau } from "../lib/hien-thi";
import type { TrangThaiTbg } from "../lib/he-thong";
import { useApp, useGoiApi } from "../lib/ngu-canh";
import { THE_MASTER, theLaChuaCo } from "../lib/the-gia";

const MAU_UID = /^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){3}$/;

type HanhDong =
  | { hanh_dong: "bat"; tu_dong?: boolean }
  | { hanh_dong: "tat" }
  | { hanh_dong: "quet"; uid?: string }
  | { hanh_dong: "ngon"; vt?: number | "la" }
  | { hanh_dong: "exit" }
  | { hanh_dong: "mat_mang"; giay: number }
  | { hanh_dong: "reset" }
  | { hanh_dong: "tu_dong"; bat: boolean }
  | { hanh_dong: "ban"; giay: number };

export default function ThietBiGia() {
  const { laQuanTri, kc } = useApp();
  const goi = useGoiApi();
  const bayGio = useBayGio();
  const [tt, datTt] = useState<TrangThaiTbg | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [baoCuoi, datBaoCuoi] = useState<{
    nhan: string;
    ok: boolean;
    luc: number;
  } | null>(null);
  const [dangGui, datDangGui] = useState(false);
  const [giayMatMang, datGiayMatMang] = useState("20");
  const [uidTuNhap, datUidTuNhap] = useState("");
  const nhatKyRef = useRef<HTMLOListElement>(null);

  const hoi = useCallback(async () => {
    try {
      datTt(await goi<TrangThaiTbg>("/api/thiet-bi-gia"));
      datLoi(null);
    } catch (e) {
      datLoi((e as Error).message);
    }
  }, [goi]);

  const dangChayHoacBat =
    tt?.tinhTrang === "dang_chay" || tt?.tinhTrang === "dang_bat";
  useEffect(() => {
    void hoi();
    const t = setInterval(() => void hoi(), dangChayHoacBat ? 1500 : 5000);
    return () => clearInterval(t);
  }, [hoi, dangChayHoacBat]);

  // Đồng bộ tức thì khi SSE đẩy sự kiện đổi trạng thái thiết bị giả
  useEffect(() => {
    if (kc.thietBiGia) void hoi();
  }, [kc.thietBiGia, hoi]);

  const lam = async (hd: HanhDong, nhan: string) => {
    datDangGui(true);
    try {
      const r = await goi<{ trangThai: TrangThaiTbg }>(
        "/api/thiet-bi-gia",
        "POST",
        hd,
      );
      datTt(r.trangThai);
      datBaoCuoi({ nhan: `${nhan}: đã gửi`, ok: true, luc: Date.now() });
    } catch (e) {
      datBaoCuoi({
        nhan: `${nhan}: ${e instanceof LoiApi ? e.message : (e as Error).message}`,
        ok: false,
        luc: Date.now(),
      });
    } finally {
      datDangGui(false);
      setTimeout(() => void hoi(), 400);
    }
  };

  const soDong = tt?.nhatKy.length ?? 0;
  useEffect(() => {
    const el = nhatKyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [soDong]);

  const chay = tt?.tinhTrang === "dang_chay";
  const may = chay ? tt?.thietBi?.may : undefined;
  const tb = chay ? tt?.thietBi : null;
  const choThaoTac = laQuanTri && chay && !dangGui;
  const theLa = theLaChuaCo(may?.the ?? []);

  return (
    <div className={`${KHUNG} space-y-6`}>
      {/* Dải điều khiển tiến trình */}
      <div className={`${THE_HA} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex items-center gap-3">
          <BieuTuongTron
            path={mdiChip}
            mau={chay ? "xanh" : tt?.tinhTrang === "loi" ? "do" : "xam"}
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-medium text-[var(--ink)]">
                Thiết bị giả (cua-gia)
              </span>
              <Chip
                tron
                mau={
                  !tt
                    ? "xam"
                    : tt.tinhTrang === "dang_chay"
                      ? "xanh"
                      : tt.tinhTrang === "loi"
                        ? "do"
                        : "xam"
                }
              >
                {!tt
                  ? "Đang tải"
                  : tt.tinhTrang === "dang_chay"
                    ? "Đang chạy"
                    : tt.tinhTrang === "loi"
                      ? "Lỗi"
                      : "Đã tắt"}
              </Chip>
            </div>
            <div className="mt-0.5 text-[12.5px] text-[var(--ink-2)]">
              Giả lập ESP32 qua MQTT TLS ngay trên server
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={
              !laQuanTri || dangGui || chay || tt?.tinhTrang === "dang_bat"
            }
            onClick={() => lam({ hanh_dong: "bat" }, "Bật")}
            className={NUT_CHINH}
          >
            <MdiIcon path={mdiPlay} size={17} />
            <span>Bật</span>
          </button>
          <button
            type="button"
            disabled={
              !laQuanTri || dangGui || chay || tt?.tinhTrang === "dang_bat"
            }
            onClick={() => lam({ hanh_dong: "bat", tu_dong: true }, "Tự động")}
            className={NUT_PHU}
          >
            Bật + Tự động
          </button>
          {chay && tb && (
            <button
              type="button"
              disabled={!laQuanTri || dangGui}
              onClick={() =>
                lam(
                  { hanh_dong: "tu_dong", bat: !tb.tuDong },
                  tb.tuDong ? "Tắt tự động" : "Bật tự động",
                )
              }
              className={NUT_PHU}
            >
              {tb.tuDong ? "Tắt tự động" : "Bật tự động"}
            </button>
          )}
          <button
            type="button"
            disabled={
              !laQuanTri ||
              dangGui ||
              !tt ||
              tt.tinhTrang === "tat" ||
              tt.tinhTrang === "loi"
            }
            onClick={() => lam({ hanh_dong: "tat" }, "Tắt")}
            className={NUT_NGUY_HIEM}
          >
            <MdiIcon path={mdiStop} size={17} />
            <span>Tắt</span>
          </button>
        </div>
      </div>

      {loi && <Bang mau="do">{loi}</Bang>}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className={`${THE_HA} p-4`}>
          <TieuDeMuc icon={mdiChip} tieuDe="Tiến trình" />
          <dl className="grid grid-cols-2 gap-x-6">
            <Muc nhan="PID" giaTri={tt?.pid ? String(tt.pid) : "—"} />
            <Muc
              nhan="Hoạt động"
              giaTri={chay && tt?.batLuc ? baoLau(tt.batLuc, bayGio) : "—"}
            />
            <Muc
              nhan="MQTT"
              giaTri={!tb ? "—" : tb.dangNoi ? "Trực tuyến" : "Mất nối"}
              canhBao={!!tb && !tb.dangNoi}
            />
            <Muc
              nhan="Hàng chờ"
              giaTri={tb ? `${tb.hangCho} tin` : "—"}
              canhBao={!!tb && tb.hangCho > 0}
            />
          </dl>
          {tt?.loi && (
            <p className="mt-2.5 text-[13px] text-[var(--err)]">{tt.loi}</p>
          )}
          {baoCuoi && bayGio - baoCuoi.luc < 15_000 && (
            <p
              className={`mt-2 text-[13px] font-medium ${
                baoCuoi.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
              }`}
            >
              {baoCuoi.nhan}
            </p>
          )}
        </section>

        <section className={`${THE_HA} p-4`}>
          <div className="mb-3 flex items-center gap-3">
            <BieuTuongTron
              path={
                !may
                  ? mdiDoor
                  : may.cua === "mo"
                    ? mdiDoorOpen
                    : may.che_do === "khoa_tam"
                      ? mdiLockAlert
                      : mdiDoor
              }
              mau={
                !may
                  ? "xam"
                  : may.cua === "mo"
                    ? "xanh"
                    : may.che_do === "khoa_tam"
                      ? "do"
                      : "lam"
              }
            />
            <div>
              <div className="text-[15px] font-medium text-[var(--ink)]">
                {!may
                  ? "Đang tắt"
                  : may.cua === "mo"
                    ? "Đang mở"
                    : may.che_do === "khoa_tam"
                      ? "Khóa tạm"
                      : "Đã khóa"}
              </div>
              <div className="text-[12.5px] text-[var(--ink-2)]">
                {may ? NHAN_CHE_DO[may.che_do] : "Bấm Bật để khởi chạy"}
              </div>
            </div>
          </div>
          {may && (
            <dl className="grid grid-cols-2 gap-x-6">
              <Muc
                nhan="Sai liên tiếp"
                giaTri={`${may.sai}/${SAI_TOI_DA}`}
                canhBao={may.sai > 0}
              />
              <Muc
                nhan="Khóa tạm"
                giaTri={may.con_lai > 0 ? dinhDangGiay(may.con_lai) : "—"}
                canhBao={may.con_lai > 0}
              />
              <Muc nhan="2 lớp" giaTri={may.hai_lop ? "Bật" : "Tắt"} />
            </dl>
          )}
        </section>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className={`${THE_HA} p-4`}>
          <TieuDeMuc icon={mdiCreditCardWireless} tieuDe="Quẹt thẻ RFID" />
          <div className="flex flex-wrap gap-2">
            {(may?.the ?? []).map((u) => (
              <button
                key={u}
                type="button"
                disabled={!choThaoTac}
                onClick={() => lam({ hanh_dong: "quet", uid: u }, u)}
                className={`${NUT_PHU} font-mono text-[12.5px]`}
              >
                {u}
              </button>
            ))}
            <button
              type="button"
              disabled={!choThaoTac}
              onClick={() =>
                lam({ hanh_dong: "quet", uid: "master" }, "Master")
              }
              className={NUT_PHU}
            >
              Master ({THE_MASTER})
            </button>
            <button
              type="button"
              disabled={!choThaoTac}
              onClick={() => lam({ hanh_dong: "quet", uid: "la" }, "Thẻ lạ")}
              className={NUT_NGUY_HIEM}
            >
              Thẻ lạ ({theLa})
            </button>
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (MAU_UID.test(uidTuNhap))
                  void lam(
                    { hanh_dong: "quet", uid: uidTuNhap.toUpperCase() },
                    uidTuNhap.toUpperCase(),
                  );
              }}
            >
              <input
                value={uidTuNhap}
                onChange={(e) => datUidTuNhap(e.target.value)}
                placeholder="AA:BB:CC:DD"
                className={`${O_NHAP} w-32 font-mono text-[12.5px]`}
              />
              <button
                type="submit"
                disabled={!choThaoTac || !MAU_UID.test(uidTuNhap)}
                className={NUT_PHU}
              >
                Quẹt
              </button>
            </form>
          </div>
        </div>

        <div className={`${THE_HA} p-4`}>
          <TieuDeMuc icon={mdiFingerprint} tieuDe="Vân tay & Sự cố" />
          <div className="flex flex-wrap items-center gap-2">
            {(may?.vanTay ?? []).map((v) => (
              <button
                key={v}
                type="button"
                disabled={!choThaoTac}
                onClick={() => lam({ hanh_dong: "ngon", vt: v }, `#${v}`)}
                className={NUT_PHU}
              >
                Ngón #{v}
              </button>
            ))}
            <button
              type="button"
              disabled={!choThaoTac}
              onClick={() => lam({ hanh_dong: "ngon", vt: "la" }, "Ngón lạ")}
              className={NUT_NGUY_HIEM}
            >
              Ngón lạ
            </button>
            <button
              type="button"
              disabled={!choThaoTac}
              onClick={() => lam({ hanh_dong: "exit" }, "Exit")}
              className={NUT_PHU}
            >
              <MdiIcon path={mdiExitRun} size={16} />
              <span>Exit</span>
            </button>
            <button
              type="button"
              disabled={!choThaoTac}
              onClick={() => lam({ hanh_dong: "reset" }, "Reset")}
              className={NUT_PHU}
            >
              <MdiIcon path={mdiRestart} size={16} />
              <span>Reset</span>
            </button>
            <form
              className="flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const giay = Math.min(
                  600,
                  Math.max(1, Math.trunc(Number(giayMatMang)) || 20),
                );
                datGiayMatMang(String(giay));
                void lam(
                  { hanh_dong: "mat_mang", giay },
                  `Mất mạng ${giay}s`,
                );
              }}
            >
              <button type="submit" disabled={!choThaoTac} className={NUT_PHU}>
                <MdiIcon path={mdiWifiOff} size={16} />
                <span>Mất mạng</span>
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={giayMatMang}
                onChange={(e) =>
                  datGiayMatMang(e.target.value.replace(/\D/g, "").slice(0, 3))
                }
                placeholder="20"
                aria-label="Số giây mất mạng (1–600)"
                className={`${O_NHAP} w-16 font-mono text-[12.5px]`}
              />
            </form>
          </div>
        </div>
      </div>

      <div>
        <TieuDeMuc icon={mdiHistory} tieuDe="Đầu ra thiết bị" />
        <ol
          ref={nhatKyRef}
          className={`${THE_HA} max-h-64 overflow-y-auto p-3.5 font-mono text-[12.5px] text-[var(--ink-2)]`}
        >
          {(tt?.nhatKy ?? []).length === 0 ? (
            <li className="text-[var(--ink-3)]">(trống)</li>
          ) : (
            tt!.nhatKy.map((d, i) => (
              <li key={i} className="whitespace-pre-wrap break-all py-0.5">
                <span className="mr-2.5 text-[var(--ink-3)]">
                  {new Date(d.luc).toLocaleTimeString("vi-VN", {
                    hour12: false,
                  })}
                </span>
                <span className="text-[var(--ink)]">{d.dong}</span>
              </li>
            ))
          )}
        </ol>
      </div>
    </div>
  );
}
