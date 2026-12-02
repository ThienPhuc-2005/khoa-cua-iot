// Cổng đăng nhập phong cách Home Assistant: thẻ 12px gọn trên nền #FAFAFA, đĩa tròn MDI, nút pill xanh cyan.
import { useState, type FormEvent, type ReactNode } from "react";
import {
  mdiDoor,
  mdiEyeOffOutline,
  mdiEyeOutline,
  mdiShieldKeyOutline,
} from "@mdi/js";
import { LoiApi, goiApi } from "../lib/dung-mqtt";
import {
  Bang,
  BieuTuongTron,
  MdiIcon,
  NUT_CHINH,
  NUT_PHU,
  O_NHAP,
  THE_HA,
} from "./ui";

export const MAT_KHAU_TOI_THIEU = 10;

export function KhungGiua({
  tieuDe,
  children,
}: {
  tieuDe?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className={`${THE_HA} w-full max-w-[400px] p-7`}>
        {tieuDe && (
          <div className="mb-6 flex items-center gap-3.5">
            <BieuTuongTron path={mdiDoor} mau="lam" co="lg" />
            <div>
              <div className="text-[13px] text-[var(--ink-3)]">
                Khóa cửa thông minh
              </div>
              <h1 className="text-[20.5px] font-medium tracking-[-0.015em] text-[var(--ink)]">
                {tieuDe}
              </h1>
            </div>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function FormTaoMatKhau({ xong }: { xong: () => void }) {
  const [mk, datMk] = useState("");
  const [mk2, datMk2] = useState("");
  const [hien, datHien] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const [dangGui, datDangGui] = useState(false);

  const duDai = [...mk].length >= MAT_KHAU_TOI_THIEU;
  const khop = mk === mk2;
  const hopLe = duDai && khop && !dangGui;

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (!hopLe) return;
    datDangGui(true);
    datLoi(null);
    try {
      await goiApi("/api/tao-mat-khau", "POST", { mat_khau: mk });
      xong();
    } catch (er) {
      datLoi((er as Error).message);
    } finally {
      datDangGui(false);
    }
  };

  return (
    <KhungGiua tieuDe="Tạo mật khẩu quản trị">
      <form onSubmit={gui} className="grid gap-3.5">
        <div className="relative">
          <input
            type={hien ? "text" : "password"}
            autoFocus
            autoComplete="new-password"
            value={mk}
            onChange={(e) => datMk(e.target.value)}
            placeholder={`Mật khẩu (tối thiểu ${MAT_KHAU_TOI_THIEU} ký tự)`}
            className={`${O_NHAP} h-10 w-full pr-10 text-[14px]`}
            aria-label="Mật khẩu mới"
          />
          <button
            type="button"
            onClick={() => datHien((v) => !v)}
            aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
          >
            <MdiIcon
              path={hien ? mdiEyeOffOutline : mdiEyeOutline}
              size={18}
            />
          </button>
        </div>

        <input
          type={hien ? "text" : "password"}
          autoComplete="new-password"
          value={mk2}
          onChange={(e) => datMk2(e.target.value)}
          placeholder="Nhập lại mật khẩu"
          className={`${O_NHAP} h-10 w-full text-[14px]`}
          aria-label="Nhập lại mật khẩu"
        />

        {mk && !duDai && (
          <p className="text-[12.5px] text-[var(--warn)]">
            {[...mk].length}/{MAT_KHAU_TOI_THIEU} ký tự
          </p>
        )}
        {mk2 && !khop && (
          <p className="text-[12.5px] text-[var(--err)]">
            Mật khẩu chưa khớp
          </p>
        )}
        {loi && <Bang mau="do">{loi}</Bang>}

        <button
          type="submit"
          disabled={!hopLe}
          className={`${NUT_CHINH} mt-1 h-10 w-full text-[14px]`}
        >
          {dangGui ? "Đang tạo…" : "Hoàn tất"}
        </button>
      </form>
    </KhungGiua>
  );
}

export function FormDangNhap({
  coTaiKhoanXem,
  xong,
}: {
  coTaiKhoanXem: boolean;
  xong: () => void;
}) {
  const [ten, datTen] = useState<"quan_tri" | "xem">("quan_tri");
  const [mk, datMk] = useState("");
  const [canTotp, datCanTotp] = useState(false);
  const [maTotp, datMaTotp] = useState("");
  const [hien, datHien] = useState(false);
  const [loi, datLoi] = useState<string | null>(null);
  const [dangGui, datDangGui] = useState(false);

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (!mk || dangGui) return;
    if (canTotp && maTotp.replace(/\s+/g, "").length !== 6) return;
    datDangGui(true);
    datLoi(null);
    try {
      await goiApi("/api/dang-nhap", "POST", {
        ten,
        mat_khau: mk,
        ...(canTotp ? { ma_totp: maTotp.replace(/\s+/g, "") } : {}),
      });
      xong();
    } catch (er) {
      if (er instanceof LoiApi && er.du.ma === "can_totp") {
        datCanTotp(true);
        datLoi(null);
      } else if (er instanceof LoiApi && er.du.ma === "sai_totp") {
        datCanTotp(true);
        datMaTotp("");
        datLoi(er.message);
      } else {
        datCanTotp(false);
        datMaTotp("");
        datLoi((er as Error).message);
        datMk("");
      }
    } finally {
      datDangGui(false);
    }
  };

  return (
    <KhungGiua tieuDe={canTotp ? "Xác thực 2 bước" : "Đăng nhập"}>
      <form onSubmit={gui} className="grid gap-3.5">
        {coTaiKhoanXem && !canTotp && (
          <div className="grid grid-cols-2 rounded-[8px] bg-[var(--surface-2)] p-1 text-[13px]">
            {(
              [
                ["quan_tri", "Quản trị"],
                ["xem", "Chỉ xem"],
              ] as const
            ).map(([gt, nhan]) => (
              <button
                key={gt}
                type="button"
                onClick={() => datTen(gt)}
                className={`rounded-[6px] py-1.5 font-medium transition-colors ${
                  ten === gt
                    ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {nhan}
              </button>
            ))}
          </div>
        )}

        {!canTotp ? (
          <div className="relative">
            <input
              type={hien ? "text" : "password"}
              autoFocus
              autoComplete="current-password"
              value={mk}
              onChange={(e) => datMk(e.target.value)}
              placeholder="Mật khẩu"
              className={`${O_NHAP} h-10 w-full pr-10 text-[14px]`}
              aria-label="Mật khẩu"
            />
            <button
              type="button"
              onClick={() => datHien((v) => !v)}
              aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
            >
              <MdiIcon
                path={hien ? mdiEyeOffOutline : mdiEyeOutline}
                size={18}
              />
            </button>
          </div>
        ) : (
          <div className="grid gap-2.5">
            <div className="flex items-center gap-2 text-[13px] text-[var(--ink-2)]">
              <MdiIcon
                path={mdiShieldKeyOutline}
                size={18}
                className="shrink-0 text-[var(--accent)]"
              />
              <span>Nhập mã 6 chữ số từ ứng dụng Authenticator</span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              autoComplete="one-time-code"
              maxLength={6}
              value={maTotp}
              onChange={(e) =>
                datMaTotp(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="000000"
              className={`${O_NHAP} h-11 w-full text-center font-mono text-[20px] tracking-[0.35em]`}
              aria-label="Mã xác thực 2 bước"
            />
          </div>
        )}

        {loi && <Bang mau="do">{loi}</Bang>}

        <button
          type="submit"
          disabled={
            !mk ||
            dangGui ||
            (canTotp && maTotp.replace(/\s+/g, "").length !== 6)
          }
          className={`${NUT_CHINH} mt-1 h-10 w-full text-[14px]`}
        >
          {dangGui
            ? "Đang xác thực…"
            : canTotp
              ? "Xác nhận mã"
              : "Đăng nhập"}
        </button>

        {canTotp && (
          <button
            type="button"
            onClick={() => {
              datCanTotp(false);
              datMaTotp("");
              datLoi(null);
            }}
            className={`${NUT_PHU} h-9 w-full justify-center`}
          >
            Quay lại nhập mật khẩu
          </button>
        )}
      </form>
    </KhungGiua>
  );
}

export function ManLoi({
  loi,
  thuLai,
}: {
  loi: string;
  thuLai: () => void;
}) {
  return (
    <KhungGiua tieuDe="Mất kết nối">
      <div className="grid gap-3.5">
        <Bang mau="do">{loi}</Bang>
        <button
          type="button"
          onClick={thuLai}
          className={`${NUT_PHU} h-10 w-full justify-center`}
        >
          Thử lại
        </button>
      </div>
    </KhungGiua>
  );
}
