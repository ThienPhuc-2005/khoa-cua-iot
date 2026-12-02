// Trang Mô phỏng mạch Velxio — nút chuyển chế độ nằm gọn trên header chính.
import { useCallback, useContext, useEffect, useState } from "react";
import { mdiChip, mdiOpenInNew, mdiRefresh } from "@mdi/js";
import { DatChoVelxio, TaiLaiVelxio } from "../components/KhungVelxio";
import {
  BieuTuongTron,
  Chip,
  MdiIcon,
  NUT_CHINH,
  NUT_PHU,
  THE_HA,
} from "../components/ui";
import { VELXIO_URL, urlVelxioCua } from "../lib/he-thong";
import { useApp } from "../lib/ngu-canh";
import { DieuKhienGon } from "./DieuKhien";

export default function MoPhong({ demo }: { demo: boolean }) {
  const { ht, laQuanTri, di, lamMoiHeThong } = useApp();
  const velxioUrl = laQuanTri ? urlVelxioCua(ht) : null;
  const coVelxio = velxioUrl !== null;
  const datCho = useContext(DatChoVelxio);
  const taiLai = useContext(TaiLaiVelxio);
  const [daThayNhung, datDaThayNhung] = useState(false);
  const refCho = useCallback(
    (el: HTMLElement | null) => {
      datCho(el);
    },
    [datCho],
  );

  const nhung = ht?.velxioNhung;
  const song = ht?.velxio.song ?? null;
  useEffect(() => {
    if (coVelxio && nhung?.duoc === true) datDaThayNhung(true);
  }, [coVelxio, nhung?.duoc]);
  const hienIframe =
    coVelxio && (nhung?.duoc === true || (daThayNhung && nhung?.duoc !== false));

  useEffect(() => () => datCho(null), [datCho]);

  const moCuaSoRieng = () =>
    window.open(velxioUrl ?? VELXIO_URL, "velxio", "noopener,noreferrer");

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-5 py-2 lg:px-7">
        {!coVelxio ? (
          <Chip mau="lam">
            {laQuanTri
              ? "Chưa cấu hình Velxio — dùng Thiết bị giả"
              : "Velxio chỉ dành cho tài khoản quản trị"}
          </Chip>
        ) : (
          <Chip
            tron
            mau={song === null ? "xam" : song ? "xanh" : "do"}
            nhapNhay={song === null}
          >
            Velxio: {song === null ? "đang kiểm" : song ? "đang chạy" : "tắt"}
          </Chip>
        )}

        <div className="flex items-center gap-2">
          {coVelxio && (
            <button type="button" onClick={moCuaSoRieng} className={NUT_PHU}>
              <MdiIcon path={mdiOpenInNew} size={16} />
              <span>Cửa sổ riêng</span>
            </button>
          )}
          {hienIframe && (
            <button
              type="button"
              onClick={() => confirm("Tải lại khung Velxio?") && taiLai()}
              className={NUT_PHU}
            >
              <MdiIcon path={mdiRefresh} size={16} />
              <span>Tải lại</span>
            </button>
          )}
        </div>
      </div>

      <div
        className={`grid min-h-0 flex-1 ${demo ? "grid-cols-1 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:divide-x lg:divide-[var(--border)]" : "grid-cols-1"}`}
      >
        {hienIframe ? (
          <div ref={refCho} className="min-h-0 bg-[var(--bg)]" />
        ) : (
          <div className="p-6">
            <div className={`${THE_HA} max-w-xl p-5`}>
              <div className="flex items-start gap-3.5">
                <BieuTuongTron path={mdiChip} mau="tim" co="lg" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-[16px] font-medium text-[var(--ink)]">
                    {!coVelxio
                      ? laQuanTri
                        ? "Velxio chưa bật cho chế độ từ xa"
                        : "Mô phỏng mạch Velxio chỉ dành cho quản trị"
                      : !ht
                        ? "Đang kiểm tra Velxio…"
                        : !ht.velxio.song
                          ? "Velxio chưa chạy"
                          : "Velxio đang chặn nhúng"}
                  </h3>
                  <p className="mt-1 text-[13.5px] text-[var(--ink-2)]">
                    {!coVelxio
                      ? "Bạn vẫn có thể dùng Thiết bị giả để kiểm thử quẹt thẻ, vân tay, khóa tạm và lệnh ký HMAC v2.4."
                      : !ht
                        ? ""
                        : !ht.velxio.song
                          ? "Kiểm tra dịch vụ Velxio trên máy chủ, hoặc dùng Thiết bị giả để kiểm thử ngay."
                          : (nhung?.lyDo ?? "")}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => di("thiet-bi-gia")}
                      className={NUT_CHINH}
                    >
                      Mở Thiết bị giả
                    </button>
                    {coVelxio && (
                      <>
                        <button
                          type="button"
                          onClick={moCuaSoRieng}
                          className={NUT_PHU}
                        >
                          Cửa sổ riêng
                        </button>
                        <button
                          type="button"
                          onClick={() => void lamMoiHeThong()}
                          className={NUT_PHU}
                        >
                          Kiểm lại
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {demo && (
          <div className="min-h-0 overflow-y-auto bg-[var(--bg)]">
            <DieuKhienGon />
          </div>
        )}
      </div>
    </div>
  );
}
