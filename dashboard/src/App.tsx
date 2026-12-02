// Gốc của app: cổng đăng nhập (tạo mật khẩu lần đầu / đăng nhập) → vỏ app có thanh tab (VoApp).
// Iframe Velxio gắn ở ĐÂY, ngoài cổng đăng nhập và ngoài vỏ app: đổi tab, hết phiên, đăng nhập lại đều không
// gỡ nó — gỡ iframe là đóng WebSocket, ESP32 trong Velxio dừng (xem components/KhungVelxio.tsx).
import { useCallback, useEffect, useState } from "react";
import {
  FormDangNhap,
  FormTaoMatKhau,
  KhungGiua,
  ManLoi,
} from "./components/DangNhap";
import {
  DatChoVelxio,
  DatUrlVelxio,
  KhungVelxio,
  TaiLaiVelxio,
} from "./components/KhungVelxio";
import VoApp from "./components/VoApp";
import { goiApi } from "./lib/dung-mqtt";
import { VELXIO_URL, laChayTuXa } from "./lib/he-thong";

type TrangThaiDangNhap = {
  daCoMatKhau: boolean;
  coTaiKhoanXem: boolean;
  dangNhap: boolean;
  vaiTro: "quan_tri" | "xem" | null;
};
type CauHinhCongKhai = { nha: string };

export default function App() {
  const [tt, datTt] = useState<TrangThaiDangNhap | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const [nha, datNha] = useState<string | null>(null);
  // Velxio: ô giữ chỗ hiện tại (do tab Mô phỏng / bố cục Demo đăng ký), đã gắn iframe chưa, khóa tải lại
  const [choVelxio, datChoVelxio] = useState<HTMLElement | null>(null);
  const [urlVelxio, datUrlVelxio] = useState<string | null>(() =>
    laChayTuXa() ? null : VELXIO_URL,
  );
  const [daGanVelxio, datDaGanVelxio] = useState(false);
  const [khoaVelxio, datKhoaVelxio] = useState(0);
  useEffect(() => {
    if (choVelxio) datDaGanVelxio(true);
  }, [choVelxio]);
  const taiLaiVelxio = useCallback(() => datKhoaVelxio((k) => k + 1), []);

  const kiem = useCallback(() => {
    goiApi<TrangThaiDangNhap>("/api/trang-thai-dang-nhap")
      .then((t) => {
        datTt(t);
        datLoi(null);
        if (!t.dangNhap) datNha(null);
      })
      .catch((e: Error) => datLoi(e.message));
  }, []);
  useEffect(kiem, [kiem]);

  // Mã nhà (gốc topic) lấy sau khi đăng nhập; ưu tiên nhaDangChay (đang chạy trên server) thay vì bản trên đĩa chưa khởi động lại
  useEffect(() => {
    if (!tt?.dangNhap) return;
    let bo = false;
    goiApi<{ cauHinh: CauHinhCongKhai; nhaDangChay?: string }>("/api/cau-hinh")
      .then((r) => !bo && datNha(r.nhaDangChay ?? r.cauHinh.nha))
      .catch(() => !bo && kiem());
    return () => {
      bo = true;
    };
  }, [tt?.dangNhap, kiem]);

  let noiDung;
  if (loi) noiDung = <ManLoi loi={loi} thuLai={kiem} />;
  else if (!tt)
    noiDung = (
      <KhungGiua>
        <p className="text-sm text-zinc-600">Đang tải…</p>
      </KhungGiua>
    );
  else if (!tt.daCoMatKhau) noiDung = <FormTaoMatKhau xong={kiem} />;
  else if (!tt.dangNhap)
    noiDung = <FormDangNhap xong={kiem} coTaiKhoanXem={tt.coTaiKhoanXem} />;
  else if (!nha)
    noiDung = (
      <KhungGiua>
        <p className="text-sm text-zinc-600">Đang tải cấu hình…</p>
      </KhungGiua>
    );
  else
    noiDung = (
      <VoApp key={nha} nha={nha} vaiTro={tt.vaiTro ?? "xem"} hetPhien={kiem} />
    );

  const daVaoApp = !loi && !!tt?.dangNhap && !!nha;
  // Giữ iframe Velxio sống qua lúc hết phiên/đăng nhập lại (ẩn qua cho={null}); chỉ gỡ hẳn khi đăng nhập tài khoản "xem"
  const urlHoatDong = tt?.vaiTro === "xem" ? null : urlVelxio;
  return (
    <DatChoVelxio.Provider value={datChoVelxio}>
      <DatUrlVelxio.Provider value={datUrlVelxio}>
        <TaiLaiVelxio.Provider value={taiLaiVelxio}>
          {noiDung}
          {daGanVelxio && urlHoatDong && (
            <KhungVelxio
              cho={daVaoApp ? choVelxio : null}
              khoa={khoaVelxio}
              url={urlHoatDong}
            />
          )}
        </TaiLaiVelxio.Provider>
      </DatUrlVelxio.Provider>
    </DatChoVelxio.Provider>
  );
}
