// Trang Thẻ & Người phong cách Home Assistant Sections: 2 nhóm rõ ràng (Danh bạ định danh + Ghi xuống thiết bị).
import { useMemo, useState, type FormEvent } from "react";
import {
  mdiCardAccountDetails,
  mdiChip,
  mdiCreditCardWireless,
  mdiDeleteOutline,
  mdiFingerprint,
  mdiPencilOutline,
  mdiSend,
  mdiShieldLock,
} from "@mdi/js";
import { DongKetQua } from "../components/TheCua";
import {
  Bang,
  BieuTuongTron,
  ChonMenu,
  CongTac,
  KHUNG,
  MdiIcon,
  NUT_CHINH,
  NUT_NGUY_HIEM,
  O_NHAP,
  THE_HA,
  TieuDeMuc,
} from "../components/ui";
import { useBayGio } from "../lib/dung-mqtt";
import {
  MAU_UID,
  VT_LON_NHAT,
  VT_NHO_NHAT,
  laThietBiV2,
  type TenLenhV2,
} from "../lib/hop-dong";
import { baoLau } from "../lib/hien-thi";
import { useApp, useGoiApi } from "../lib/ngu-canh";
import { useDsThe, type HangThe } from "../lib/ten-the";

const chuanUid = (s: string) => s.trim().toUpperCase();
const vtHopLe = (s: string) =>
  /^\d{1,3}$/.test(s) && +s >= VT_NHO_NHAT && +s <= VT_LON_NHAT;

export default function NguoiDung() {
  const { kc, dsCua, tenCua, laQuanTri, lyDoKhongGui } = useApp();
  const goi = useGoiApi();
  const bayGio = useBayGio();
  const { ds, datDs, loi: loiDs, daTai: daTaiDs, taiLai } = useDsThe();

  const macDinh =
    dsCua.find((c) => {
      const k = kc.kho.cua[c];
      return k?.ketNoi === "online" && k.trangThai && laThietBiV2(k.trangThai);
    }) ??
    dsCua[0] ??
    "";
  const [cuaChon, datCuaChon] = useState<string>("");
  const cua = cuaChon || macDinh;
  const k = kc.kho.cua[cua];
  const tt = k?.trangThai ?? null;
  const dangCho = Object.values(kc.kho.lenhCho).some((l) => l.cua === cua);
  const guiDuoc =
    lyDoKhongGui === null &&
    k?.ketNoi === "online" &&
    !!tt &&
    laThietBiV2(tt) &&
    !dangCho;

  const [loai, datLoai] = useState<"the" | "van_tay">("the");
  const [ma, datMa] = useState("");
  const [ten, datTen] = useState("");
  const [ghiChu, datGhiChu] = useState("");
  const [baoTen, datBaoTen] = useState<{ ok: boolean; nhan: string } | null>(
    null,
  );

  const [uid, datUid] = useState("");
  const [vt, datVt] = useState("");

  const maHopLe = loai === "the" ? MAU_UID.test(chuanUid(ma)) : vtHopLe(ma);

  const luuTen = async (e: FormEvent) => {
    e.preventDefault();
    if (!maHopLe || !ten.trim()) return;
    try {
      const r = await goi<{ the: HangThe[] }>("/api/the", "POST", {
        loai,
        ma: loai === "the" ? chuanUid(ma) : String(+ma),
        ten: ten.trim(),
        ghi_chu: ghiChu.trim(),
      });
      datDs(r.the);
      datBaoTen({ ok: true, nhan: `Đã lưu “${ten.trim()}”` });
      datMa("");
      datTen("");
      datGhiChu("");
    } catch (er) {
      datBaoTen({ ok: false, nhan: (er as Error).message });
    }
  };

  const xoaTen = async (h: HangThe) => {
    if (!confirm(`Xóa “${h.ten}” (${h.ma})?`)) return;
    try {
      const r = await goi<{ the: HangThe[] }>("/api/the", "DELETE", {
        loai: h.loai,
        ma: h.ma,
      });
      datDs(r.the);
    } catch (er) {
      datBaoTen({ ok: false, nhan: (er as Error).message });
      void taiLai();
    }
  };

  const lenh = (l: TenLenhV2, thamso?: Record<string, unknown>) =>
    void kc.guiLenh(cua, l, thamso);

  const theLaGanDay = useMemo(() => {
    const daCo = new Set(ds.filter((h) => h.loai === "the").map((h) => h.ma));
    const daQua = new Set<string>();
    const ra: { ma: string; cua: string; luc: number }[] = [];
    for (const d of kc.kho.nhatKy) {
      if (d.loai !== "su_kien" || d.cua !== cua || !d.tin.ma) continue;
      const sk = d.tin.su_kien;
      if (sk === "mo" || sk === "them_the") {
        daQua.add(d.tin.ma);
        continue;
      }
      if (sk !== "tu_choi" || d.tin.cach !== "the") continue;
      const m = d.tin.ma;
      if (daCo.has(m) || daQua.has(m) || ra.some((x) => x.ma === m)) continue;
      ra.push({ ma: m, cua: d.cua, luc: d.nhanLuc });
      if (ra.length >= 6) break;
    }
    return ra;
  }, [kc.kho.nhatKy, ds, cua]);

  return (
    <div className={`${KHUNG} space-y-5`}>
      {!laQuanTri && <Bang mau="lam">Tài khoản chỉ xem.</Bang>}

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.85fr)]">
        <div>
          <TieuDeMuc
            icon={mdiCardAccountDetails}
            tieuDe="Danh bạ định danh"
            phu={
              <span className="tabular-nums">
                {daTaiDs ? `${ds.length} mục` : "…"}
              </span>
            }
          />
          <section className={`${THE_HA} overflow-hidden`}>
            <p className="border-b border-[var(--border)] bg-[var(--surface-2)]/40 px-4 py-2 text-[12px] text-[var(--ink-2)]">
              Danh bạ chỉ lưu tên hiển thị trên server — xóa ở đây không thu hồi quyền mở cửa trong bộ nhớ ESP32 (hãy dùng cột “Ghi xuống thiết bị” bên phải để cấp hoặc xóa thật trên cửa).
            </p>
            {laQuanTri && (
              <form
                onSubmit={luuTen}
                className="grid gap-2.5 border-b border-[var(--border)] bg-[var(--bg)] p-4"
              >
                <div className="flex flex-wrap gap-2">
                  <ChonMenu
                    value={loai}
                    onChange={(v) => datLoai(v as "the" | "van_tay")}
                    ariaLabel="Loại"
                    options={[
                      { value: "the", label: "Thẻ RFID" },
                      { value: "van_tay", label: "Vân tay" },
                    ]}
                  />
                  <input
                    value={ma}
                    onChange={(e) => datMa(e.target.value)}
                    placeholder={
                      loai === "the"
                        ? "AA:BB:CC:DD"
                        : `ID ${VT_NHO_NHAT}–${VT_LON_NHAT}`
                    }
                    className={`${O_NHAP} w-36 font-mono text-[13px]`}
                    aria-label="Mã"
                  />
                  <input
                    value={ten}
                    onChange={(e) => datTen(e.target.value)}
                    placeholder="Tên người dùng"
                    maxLength={60}
                    className={`${O_NHAP} min-w-[140px] flex-1`}
                    aria-label="Tên"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={ghiChu}
                    onChange={(e) => datGhiChu(e.target.value)}
                    placeholder="Ghi chú"
                    maxLength={200}
                    className={`${O_NHAP} min-w-0 flex-1`}
                    aria-label="Ghi chú"
                  />
                  <button
                    type="submit"
                    disabled={!maHopLe || !ten.trim()}
                    className={NUT_CHINH}
                  >
                    Lưu tên
                  </button>
                </div>
                {baoTen && (
                  <p
                    className={`text-[12.5px] font-medium ${
                      baoTen.ok ? "text-[var(--ok)]" : "text-[var(--err)]"
                    }`}
                  >
                    {baoTen.nhan}
                  </p>
                )}
              </form>
            )}

            {loiDs && (
              <p className="border-b border-[var(--border)] px-4 py-2.5 text-[13px] text-[var(--err)]">
                {loiDs}
              </p>
            )}

            {ds.length === 0 ? (
              <p className="px-4 py-12 text-center text-[13.5px] text-[var(--ink-3)]">
                {daTaiDs ? "Chưa có thẻ hoặc vân tay" : "Đang tải…"}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {ds.map((h) => (
                  <li
                    key={`${h.loai}:${h.ma}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--surface-hover)]"
                  >
                    <BieuTuongTron
                      path={
                        h.loai === "the"
                          ? mdiCreditCardWireless
                          : mdiFingerprint
                      }
                      mau={h.loai === "the" ? "lam" : "tim"}
                      co="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-medium text-[var(--ink)]">
                        {h.ten}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-[var(--ink-2)]">
                        <span className="font-mono">
                          {h.loai === "the" ? h.ma : `VT #${h.ma}`}
                        </span>
                        {h.ghiChu && <span>· {h.ghiChu}</span>}
                      </div>
                    </div>
                    {laQuanTri && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title="Nạp mã vào ô gửi thiết bị"
                          aria-label={`Nạp mã ${h.ten} sang thiết bị`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-2)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                          onClick={() => {
                            if (h.loai === "the") datUid(h.ma);
                            else datVt(h.ma);
                          }}
                        >
                          <MdiIcon path={mdiSend} size={16} />
                        </button>
                        <button
                          type="button"
                          title="Sửa"
                          aria-label={`Sửa ${h.ten}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                          onClick={() => {
                            datLoai(h.loai);
                            datMa(h.ma);
                            datTen(h.ten);
                            datGhiChu(h.ghiChu);
                          }}
                        >
                          <MdiIcon path={mdiPencilOutline} size={17} />
                        </button>
                        <button
                          type="button"
                          title="Xóa"
                          aria-label={`Xóa ${h.ten}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-2)] hover:bg-[var(--err-soft)] hover:text-[var(--err)]"
                          onClick={() => void xoaTen(h)}
                        >
                          <MdiIcon path={mdiDeleteOutline} size={17} />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div>
          <TieuDeMuc
            icon={mdiChip}
            tieuDe="Ghi xuống thiết bị"
            phu={
              <ChonMenu
                value={cua}
                onChange={datCuaChon}
                ariaLabel="Chọn cửa"
                canhPhai
                options={dsCua.map((c) => ({
                  value: c,
                  label: `${tenCua(c)}${kc.kho.cua[c]?.ketNoi === "online" ? "" : " (ngoại tuyến)"}`,
                }))}
              />
            }
          />

          <div className="grid gap-3">
            <fieldset
              disabled={!guiDuoc}
              className={`${THE_HA} grid gap-2.5 p-4 disabled:opacity-50`}
            >
              <div className="flex items-center gap-2.5">
                <BieuTuongTron path={mdiCreditCardWireless} mau="lam" co="sm" />
                <div>
                  <div className="text-[14px] font-medium text-[var(--ink)]">
                    Thẻ RFID
                  </div>
                  <div className="text-[12px] text-[var(--ink-2)]">
                    {tt ? `${tt.so_the}/20 thẻ đã lưu` : "Chưa có dữ liệu"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={uid}
                  onChange={(e) => datUid(e.target.value)}
                  placeholder="AA:BB:CC:DD"
                  className={`${O_NHAP} min-w-0 flex-1 font-mono text-[13px]`}
                  aria-label="UID thẻ"
                />
                <button
                  type="button"
                  disabled={!MAU_UID.test(chuanUid(uid))}
                  onClick={() => lenh("them_the", { uid: chuanUid(uid) })}
                  className={NUT_CHINH}
                >
                  Thêm
                </button>
                <button
                  type="button"
                  disabled={!MAU_UID.test(chuanUid(uid))}
                  onClick={() =>
                    confirm(`Xóa thẻ ${chuanUid(uid)}?`) &&
                    lenh("xoa_the", { uid: chuanUid(uid) })
                  }
                  className={NUT_NGUY_HIEM}
                >
                  Xóa
                </button>
              </div>
              {theLaGanDay.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--ink-2)]">
                  <span>Thẻ lạ vừa quẹt:</span>
                  {theLaGanDay.map((t) => (
                    <button
                      key={t.ma}
                      type="button"
                      onClick={() => datUid(t.ma)}
                      title={`${baoLau(t.luc, bayGio)} trước`}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11.5px] text-[var(--ink)]"
                    >
                      {t.ma}
                    </button>
                  ))}
                </div>
              )}
            </fieldset>

            <fieldset
              disabled={!guiDuoc}
              className={`${THE_HA} grid gap-2.5 p-4 disabled:opacity-50`}
            >
              <div className="flex items-center gap-2.5">
                <BieuTuongTron path={mdiFingerprint} mau="tim" co="sm" />
                <div>
                  <div className="text-[14px] font-medium text-[var(--ink)]">
                    Vân tay
                  </div>
                  <div className="text-[12px] text-[var(--ink-2)]">
                    {tt?.van_tay ? `${tt.so_van_tay} mẫu vân tay` : "—"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={vt}
                  onChange={(e) => datVt(e.target.value)}
                  placeholder={`ID ${VT_NHO_NHAT}–${VT_LON_NHAT}`}
                  inputMode="numeric"
                  className={`${O_NHAP} w-28 font-mono text-[13px]`}
                  aria-label="ID vân tay"
                />
                <button
                  type="button"
                  disabled={!vtHopLe(vt)}
                  onClick={() => lenh("dk_van_tay", { vt: +vt })}
                  className={NUT_CHINH}
                >
                  Đăng ký
                </button>
                <button
                  type="button"
                  disabled={!vtHopLe(vt)}
                  onClick={() =>
                    confirm(`Xóa vân tay #${+vt}?`) &&
                    lenh("xoa_van_tay", { vt: +vt })
                  }
                  className={NUT_NGUY_HIEM}
                >
                  Xóa
                </button>
              </div>
            </fieldset>

            <div className={`${THE_HA} flex items-center justify-between gap-3 p-4`}>
              <div className="flex items-center gap-2.5">
                <BieuTuongTron
                  path={mdiShieldLock}
                  mau={tt?.hai_lop ? "xanh" : "xam"}
                  co="sm"
                />
                <div>
                  <div className="text-[14px] font-medium text-[var(--ink)]">
                    Xác thực 2 lớp
                  </div>
                  <div className="text-[12px] text-[var(--ink-2)]">
                    Yêu cầu thẻ RFID + vân tay
                  </div>
                </div>
              </div>
              <CongTac
                bat={!!tt?.hai_lop}
                disabled={!guiDuoc || typeof tt?.hai_lop !== "boolean"}
                nhan="Chế độ 2 lớp"
                onChange={(bat) => lenh("che_do_2_lop", { bat })}
              />
            </div>

            <DongKetQua
              ten={cua}
              kho={kc.kho}
              bayGio={bayGio}
              lyDoChan={
                lyDoKhongGui !== null
                  ? lyDoKhongGui
                  : k?.ketNoi !== "online"
                    ? "Thiết bị ngoại tuyến"
                    : tt && !laThietBiV2(tt)
                      ? "Firmware không hỗ trợ"
                      : null
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
