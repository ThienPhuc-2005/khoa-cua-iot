// Định dạng giờ / khoảng thời gian cho giao diện (giờ máy người xem, firmware gửi UTC).

const gioPhutGiay = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});
const ngayThang = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
});

/** "14:05:09", thêm "28/09" phía trước nếu không phải hôm nay. */
export function dinhDangGio(giay: number, bayGioMs = Date.now()): string {
  const d = new Date(giay * 1000);
  const homNay = new Date(bayGioMs).toDateString() === d.toDateString();
  return homNay
    ? gioPhutGiay.format(d)
    : `${ngayThang.format(d)} ${gioPhutGiay.format(d)}`;
}

/** "14:05:09" — chỉ giờ, dùng khi dòng đã nằm dưới nhãn ngày. */
export const gioTrongNgay = (giay: number) =>
  gioPhutGiay.format(new Date(giay * 1000));

const THU = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Nhãn nhóm ngày của nhật ký: "Hôm nay", "Hôm qua", "T6 · 24/10". */
export function nhanNgay(giay: number, bayGioMs = Date.now()): string {
  const d = new Date(giay * 1000);
  const hom = new Date(bayGioMs);
  if (hom.toDateString() === d.toDateString()) return "Hôm nay";
  hom.setDate(hom.getDate() - 1);
  if (hom.toDateString() === d.toDateString()) return "Hôm qua";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${THU[d.getDay()]} · ${dd}/${mm}/${d.getFullYear()}`;
}

/** "5 giây", "3 phút", "2 giờ", "4 ngày" trước. */
export function baoLau(tuMs: number, bayGioMs = Date.now()): string {
  const s = Math.max(0, Math.round((bayGioMs - tuMs) / 1000));
  if (s < 60) return `${s} giây`;
  if (s < 3600) return `${Math.floor(s / 60)} phút`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ`;
  return `${Math.floor(s / 86400)} ngày`;
}

export const laHomNay = (giay: number, bayGioMs = Date.now()) =>
  new Date(giay * 1000).toDateString() === new Date(bayGioMs).toDateString();
