// Bố cục Demo của tab Mô phỏng (Velxio | điều khiển + nhật ký): chọn ô cửa nào hiện cạnh Velxio.
// Màn 1024×768 chỉ đủ chỗ cho MỘT ô cửa mà vẫn thấy nhật ký ngay bên dưới, nên mặc định chỉ cửa chính
// (firmware trên Velxio = cua-chinh) và nhật ký lọc theo cửa đó — không trộn tin của thiết bị giả cua-gia.
import type { Kho } from "./kho";

/** Cửa chính = cửa đầu tiên trong cấu hình server (cua-chinh); chưa có cấu hình thì cửa đầu tiên thấy được. */
export function cuaChinhCua(dsCua: string[]): string {
  return dsCua[0] ?? "";
}

/**
 * `loc`: id một cửa, hoặc "" = mọi cửa. Một cửa (có trong danh sách) → chỉ ô cửa đó. Mọi cửa → cửa chính
 * luôn hiện, cửa khác chỉ hiện khi đang online; cửa bị ẩn (cua-gia tắt: offline / chưa rõ) trả về trong `an`
 * để giao diện ghi rõ là đang ẩn.
 */
export function chonCuaDemo(
  dsCua: string[],
  kho: Kho,
  loc: string,
): { hien: string[]; an: string[] } {
  if (loc && dsCua.includes(loc)) return { hien: [loc], an: [] };
  const chinh = cuaChinhCua(dsCua);
  const hien = dsCua.filter(
    (c) => c === chinh || kho.cua[c]?.ketNoi === "online",
  );
  return { hien, an: dsCua.filter((c) => !hien.includes(c)) };
}
