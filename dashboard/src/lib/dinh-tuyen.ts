// Tab đang mở nằm trong location.hash (#thong-ke, #tai-lieu/mqtt, #mo-phong/demo) — F5 vẫn giữ tab, nút
// Back của trình duyệt quay lại tab trước. Không dùng thư viện định tuyến: chỉ một cấp tab + một phần phụ.
import { useCallback, useEffect, useState } from "react";

export const TAB = [
  { id: "dieu-khien", nhan: "Điều khiển" },
  { id: "mo-phong", nhan: "Mô phỏng" },
  { id: "thiet-bi-gia", nhan: "Thiết bị giả" },
  { id: "thong-ke", nhan: "Thống kê & Phân tích" },
  { id: "nguoi-dung", nhan: "Người dùng & Thẻ" },
  { id: "bao-mat", nhan: "Bảo mật" },
  { id: "tai-lieu", nhan: "Tài liệu" },
  { id: "cai-dat", nhan: "Cài đặt" },
] as const;
export type TenTab = (typeof TAB)[number]["id"];

const laTab = (s: string): s is TenTab => TAB.some((t) => t.id === s);

/** "#tai-lieu/mqtt" → { tab: "tai-lieu", phu: "mqtt" }. Tab lạ → Điều khiển. */
export function docHash(hash: string): { tab: TenTab; phu: string } {
  const h = hash.replace(/^#/, "");
  const i = h.indexOf("/");
  const tab = i < 0 ? h : h.slice(0, i);
  const phu = i < 0 ? "" : h.slice(i + 1);
  return laTab(tab)
    ? { tab, phu: /^[a-z0-9-]{0,40}$/.test(phu) ? phu : "" }
    : { tab: "dieu-khien", phu: "" };
}

export function useDinhTuyen() {
  const [vt, datVt] = useState(() => docHash(location.hash));
  useEffect(() => {
    const doi = () => datVt(docHash(location.hash));
    window.addEventListener("hashchange", doi);
    return () => window.removeEventListener("hashchange", doi);
  }, []);
  const di = useCallback((tab: TenTab, phu = "") => {
    const moi = `#${tab}${phu ? `/${phu}` : ""}`;
    if (location.hash !== moi) location.hash = moi; // hashchange cập nhật state
  }, []);
  return { ...vt, di };
}
