// UID cố định của thiết bị giả TS — dùng chung cho tiến trình thiết bị giả (may-chu/thiet-bi-gia/) và tab
// Thiết bị giả, để hai bên không viết cứng mỗi nơi một bản. Hàm thuần, không import gì (trình duyệt và Node
// đều nạp được).

/** Thẻ master của thiết bị giả: quẹt vào → 10 s quản trị (quẹt thẻ thường để thêm / xóa). */
export const THE_MASTER = "A1:B2:C3:D4";

/** Các UID dùng làm "thẻ lạ", theo thứ tự ưu tiên. Ứng viên đầu cũng là THE_LA của luat-cua.ts. */
export const THE_LA_UNG_VIEN = [
  "12:34:56:78",
  "87:65:43:21",
  "0A:0B:0C:0D",
  "DE:AD:00:99",
] as const;

/**
 * Một UID chắc chắn KHÔNG có trong danh sách thẻ hiện tại của cửa (và khác thẻ master). Thẻ "lạ" viết cứng
 * sẽ thành thẻ hợp lệ sau khi ai đó thêm nó (quẹt master rồi quẹt thẻ lạ, hoặc thêm từ tab Người dùng & Thẻ)
 * — từ đó nút "Thẻ lạ" lại mở cửa, demo "sai 5 lần → khóa tạm" hỏng mà không báo gì. Nên chọn theo danh
 * sách: hết 4 ứng viên (cửa giữ tối đa 20 thẻ) thì sinh tiếp FA:CE:00:01, FA:CE:00:02…
 */
export function theLaChuaCo(dsThe: readonly string[]): string {
  const co = new Set(dsThe.map((u) => u.trim().toUpperCase()));
  co.add(THE_MASTER);
  for (const u of THE_LA_UNG_VIEN) if (!co.has(u)) return u;
  for (let i = 1; ; i++) {
    const hex = i.toString(16).toUpperCase().padStart(4, "0");
    const u = `FA:CE:${hex.slice(-4, -2)}:${hex.slice(-2)}`;
    if (!co.has(u)) return u;
  }
}
