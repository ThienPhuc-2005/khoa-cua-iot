// Mô hình của mạch relay khóa cửa: MỌI con số và chuyển động trên hình đều lấy từ đây.
// Nguồn số liệu: firmware-ban-nop/sketch.ino (chân 26, mở 4 s, jumper H = mức cao là hút),
// bao-cao/phan-cung.md (12 V → LM2596 → 5 V cho VIN ESP32 và cuộn relay; cuộn ~70 mA; chốt G51 0,6 A;
// tiếp điểm 10 A / 30 VDC; diode 1N5406 dập xung). Số ghi "uoc" là ước tính, chưa đo trên mạch thật.
// File này được chép nguyên (bỏ chữ export) vào trang, nên chỉ dùng JS thuần, không import.

export const SO = {
  vNguon: 12, // adapter 12 V 2 A
  vHaAp: 5, // LM2596 hạ 12 V xuống 5 V
  vChan: 3.3, // chân GPIO ESP32 khi bật
  iChanMA: 2, // uoc: dòng vào LED opto trên module, cỡ vài mA
  iCuonMA: 70, // cuộn relay 5 V ~0,36 W (phan-cung.md, chưa đo)
  iChotA: 0.6, // chốt G51 loại 0,6 A
  moGiay: 4, // firmware: cửa mở 4 s rồi tự khóa
  hutMs: 10, // uoc: relay loại thường hút trong ≤ 10 ms
};

// Các bước. dur = số giây chiếu trên hình; real = số giây thật (null = không so được).
export const BUOC = [
  { ten: "Cắm adapter", dur: 1.0, real: null },
  { ten: "Quẹt thẻ đúng", dur: 0.9, real: null },
  { ten: "Cuộn dây có điện", dur: 1.0, real: null },
  { ten: "Nam châm hút cần gạt", dur: 1.0, real: SO.hutMs / 1000 },
  { ten: "12 V chạy qua chốt", dur: 1.3, real: null },
  { ten: "4 giây sau: tắt chân 26", dur: 3.4, real: null },
];

const em = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const doan = (u, a, b) => em((u - a) / (b - a));

// Trạng thái sau khi đã làm xong `xong` bước (0..6), đang chạy bước kế tiếp được `u` (0..1).
// cam: adapter đã cắm · chan: chân 26 (0..1) · cuon: dòng cuộn (0..1) · gat: cần gạt (0 nghỉ, 1 bị hút)
// dong: dòng qua chốt (0..1) · luoi: lưỡi chốt (0 thò ra = khóa, 1 thụt vào = mở) · dem: giây còn lại trước khi khóa
export function trangThai(xong, u = 0) {
  const s = { cam: 0, chan: 0, cuon: 0, gat: 0, dong: 0, luoi: 0, dem: null };
  if (xong >= 1) s.cam = 1;
  if (xong >= 2) s.chan = 1;
  if (xong >= 3) s.cuon = 1;
  if (xong >= 4) s.gat = 1;
  if (xong >= 5) {
    s.dong = 1;
    s.luoi = 1;
    s.dem = SO.moGiay;
  }
  if (xong >= 6) {
    s.chan = 0;
    s.cuon = 0;
    s.gat = 0;
    s.dong = 0;
    s.luoi = 0;
    s.dem = null;
  }
  if (xong === 0) s.cam = em(u) > 0.5 ? 1 : 0;
  if (xong === 1) s.chan = doan(u, 0.3, 0.6);
  if (xong === 2) s.cuon = doan(u, 0.15, 0.85);
  if (xong === 3) s.gat = doan(u, 0.2, 0.75);
  if (xong === 4) {
    s.dong = doan(u, 0, 0.15);
    s.luoi = doan(u, 0.1, 0.7);
    s.dem = s.dong > 0 ? SO.moGiay : null;
  }
  if (xong === 5) {
    s.chan = 1;
    s.cuon = 1;
    s.gat = 1;
    s.dong = 1;
    s.luoi = 1;
    s.dem = Math.max(0, SO.moGiay * (1 - u / 0.45));
    if (u > 0.45) s.dem = 0;
    s.chan = 1 - doan(u, 0.45, 0.5);
    s.cuon = 1 - doan(u, 0.5, 0.6);
    s.gat = 1 - doan(u, 0.58, 0.72);
    s.dong = 1 - doan(u, 0.68, 0.72);
    s.luoi = 1 - doan(u, 0.72, 0.95);
    if (u >= 0.99) s.dem = null;
  }
  return s;
}

// Số đo đọc ra từ trạng thái
export function soDo(s) {
  const noi = s.gat > 0.95;
  return {
    vChan: s.chan > 0.5 ? SO.vChan : 0,
    iCuonMA: s.cam ? Math.round(SO.iCuonMA * s.cuon) : 0,
    tiepDiem: noi ? "NỐI" : "HỞ",
    iChotA: noi && s.cam ? SO.iChotA * s.dong : 0,
    cua: s.luoi > 0.5 ? "MỞ" : "KHÓA",
    vCOM: s.cam ? SO.vNguon : 0,
  };
}

// Tốc độ chiếu so với thật, vd "×1/100" (chậm lại) hoặc "×3" (nhanh lên)
export function tocDo(i) {
  const b = BUOC[i];
  let real = b.real;
  if (i === 5) real = SO.moGiay; // phần đếm ngược 4 s chiếu trong 45% bước
  if (!real) return null;
  const chieu = i === 5 ? b.dur * 0.45 : b.dur * 0.55;
  const r = real / chieu;
  return r >= 1 ? `×${Math.round(r)}` : `×1/${Math.round(1 / r)}`;
}
