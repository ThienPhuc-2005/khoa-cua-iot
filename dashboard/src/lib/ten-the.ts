// Tên người gắn với UID thẻ / ID vân tay — lưu ở server (bảng the_nguoi, GET/POST/DELETE /api/the), không
// gửi xuống thiết bị (giao thức v2 không có lệnh đặt tên: thiết bị chỉ biết UID / ID).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useGoiApi } from "./ngu-canh";

export type HangThe = {
  loai: "the" | "van_tay";
  ma: string;
  ten: string;
  ghiChu: string;
  capNhat: number;
};

export function useDsThe() {
  const goi = useGoiApi();
  const [ds, datDs] = useState<HangThe[]>([]);
  const [loi, datLoi] = useState<string | null>(null);
  /** Đã tải thành công ít nhất một lần — trước đó `ds` rỗng KHÔNG có nghĩa là chưa đặt tên nào. */
  const [daTai, datDaTai] = useState(false);

  const taiLai = useCallback(async () => {
    try {
      datDs((await goi<{ the: HangThe[] }>("/api/the")).the);
      datDaTai(true);
      datLoi(null);
    } catch (e) {
      datLoi((e as Error).message);
    }
  }, [goi]);
  useEffect(() => {
    void taiLai();
  }, [taiLai]);

  /** (cach của sự kiện nhật ký, mã) → tên. cach "van_tay" ↔ loại van_tay, còn lại coi là thẻ. */
  const tenMa = useMemo(() => {
    const m = new Map(ds.map((h) => [`${h.loai}:${h.ma}`, h.ten]));
    return (cach: string | undefined, ma: string) =>
      m.get(`${cach === "van_tay" ? "van_tay" : "the"}:${ma}`);
  }, [ds]);

  return { ds, datDs, loi, daTai, taiLai, tenMa };
}
