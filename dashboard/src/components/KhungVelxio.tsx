// Iframe Velxio gắn một lần ở cấp App để đổi tab không làm dừng mô phỏng ESP32.
import {
  createContext,
  useLayoutEffect,
  useState,
  type CSSProperties,
} from "react";

export const DatChoVelxio = createContext<(el: HTMLElement | null) => void>(
  () => {},
);
export const TaiLaiVelxio = createContext<() => void>(() => {});
export const DatUrlVelxio = createContext<(u: string | null) => void>(() => {});

type Hop = { left: number; top: number; width: number; height: number };

const giongNhau = (a: Hop | null, b: Hop | null) =>
  a !== null &&
  b !== null &&
  a.left === b.left &&
  a.top === b.top &&
  a.width === b.width &&
  a.height === b.height;

const AN: CSSProperties = {
  position: "fixed",
  left: -10000,
  top: 0,
  width: 1280,
  height: 800,
  visibility: "hidden",
  pointerEvents: "none",
};

export function KhungVelxio({
  cho,
  khoa,
  url,
}: {
  cho: HTMLElement | null;
  khoa: number;
  url: string | null;
}) {
  const [hop, datHop] = useState<Hop | null>(null);

  useLayoutEffect(() => {
    if (!url || !cho) {
      datHop(null);
      return;
    }
    const do_ = () => {
      const r = cho.getBoundingClientRect();
      const moi = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
      datHop((cu) => (giongNhau(cu, moi) ? cu : moi));
    };
    do_();
    const ro = new ResizeObserver(do_);
    ro.observe(cho);
    ro.observe(document.body);
    window.addEventListener("resize", do_);
    window.addEventListener("scroll", do_, true);
    const t = setInterval(do_, 300);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", do_);
      window.removeEventListener("scroll", do_, true);
      clearInterval(t);
    };
  }, [url, cho]);

  if (!url) return null;

  const hien = cho !== null && hop !== null && hop.width > 0;
  const kieu: CSSProperties = hien
    ? {
        position: "fixed",
        left: hop.left,
        top: hop.top,
        width: hop.width,
        height: hop.height,
        zIndex: 20,
      }
    : AN;
  return (
    <div style={kieu} aria-hidden={!hien} data-velxio={hien ? "hien" : "an"}>
      <iframe
        key={`${khoa}:${url}`}
        src={url}
        title="Velxio"
        allow="clipboard-write"
        className="h-full w-full border-0 bg-[var(--bg)]"
      />
    </div>
  );
}
