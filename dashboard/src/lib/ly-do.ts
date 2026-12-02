// Câu `lydo` trong tin nhatky / canhbao: hợp đồng (mqtt/README.md) quy định KHÔNG dấu (firmware gửi chuỗi
// ASCII). Giao diện đổi các câu cố định của firmware bản nộp (firmware-ban-nop/sketch.ino), thiết bị giả
// (may-chu/thiet-bi-gia/luat-cua.ts, mqtt/thiet-bi-gia.py) và dữ liệu mẫu ra câu có dấu. Câu lạ giữ nguyên
// (giao diện hiện câu gốc trong title= để tra cứu).

const CAU_CO_DINH: Record<string, string> = {
  "The hop le": "Thẻ hợp lệ",
  "The khong co trong danh sach": "Thẻ không có trong danh sách",
  "Van tay hop le": "Vân tay hợp lệ",
  "Van tay khong co trong kho": "Vân tay không có trong kho",
  "Dang khoa tam": "Đang khóa tạm",
  "Vao che do quan tri": "Vào chế độ quản trị",
  "Xoa the bang the master": "Xóa thẻ bằng thẻ master",
  "Them the bang the master": "Thêm thẻ bằng thẻ master",
  "Nut Exit ben trong": "Nút Exit bên trong",
  "Mo tu xa": "Mở từ xa",
  "Mo tu xa (lenh ky)": "Mở từ xa (lệnh ký)",
  "Mo tu xa (MQTT)": "Mở từ xa (MQTT)",
  "Huy khoa tam tu xa": "Hủy khóa tạm từ xa",
  "Huy khoa tam tu xa (lenh ky)": "Hủy khóa tạm từ xa (lệnh ký)",
  "Them the tu xa": "Thêm thẻ từ xa",
  "Them the tu xa (lenh ky)": "Thêm thẻ từ xa (lệnh ký)",
  "Xoa the tu xa": "Xóa thẻ từ xa",
  "Xoa the tu xa (lenh ky)": "Xóa thẻ từ xa (lệnh ký)",
  "Xoa het the": "Xóa hết thẻ",
  "Dang ky van tay": "Đăng ký vân tay",
  "Dang ky van tay (lenh ky)": "Đăng ký vân tay (lệnh ký)",
  "Dang ky van tay xong": "Đăng ký vân tay xong",
  "Xoa van tay": "Xóa vân tay",
  "Xoa van tay (lenh ky)": "Xóa vân tay (lệnh ký)",
  "Xoa van tay tu xa": "Xóa vân tay từ xa",
  "Het thoi gian khoa tam": "Hết thời gian khóa tạm",
  "Hai lop: qua 10 s khong dat van tay": "Hai lớp: quá 10 s không đặt vân tay",
  "Hai lop: quet the truoc": "Hai lớp: quẹt thẻ trước",
  "Hai lop: can quet the truoc": "Hai lớp: cần quẹt thẻ trước",
  "Hai lop: van tay khong co trong kho": "Hai lớp: vân tay không có trong kho",
  "Hai lop: mat cam bien van tay, the khong du":
    "Hai lớp: mất cảm biến vân tay, thẻ không đủ",
  "Bat dien": "Bật điện",
  "Khoi dong lai bang phan mem": "Khởi động lại bằng phần mềm",
  "Loi chuong trinh (panic)": "Lỗi chương trình (panic)",
  "Sut ap nguon": "Sụt áp nguồn",
  "Watchdog (treo)": "Watchdog (treo)",
  "Nut reset": "Nút reset",
  Khac: "Khác",
  "Lenh qua han": "Lệnh quá hạn",
  "Lenh qua han, khong lam": "Lệnh quá hạn, không làm",
};

/** Câu có số / mã bên trong (snprintf của firmware, template của thiết bị giả). */
const MAU_CAU: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^Sai (\d+) lan lien tiep, khoa (\d+) giay(?: \(muc (\d+)\))?$/,
    (m) =>
      `Sai ${m[1]} lần liên tiếp, khóa ${m[2]} giây${m[3] ? ` (bậc ${m[3]})` : ""}`,
  ],
  [
    /^Khoi dong lai luc khoa tam: khoa lai (\d+) giay \(muc (\d+)\)$/,
    (m) => `Khởi động lại lúc khóa tạm: khóa lại ${m[1]} giây (bậc ${m[2]})`,
  ],
  [
    /^Het khoa tam (\d+) giay \(muc (\d+)\)$/,
    (m) => `Hết khóa tạm ${m[1]} giây (bậc ${m[2]})`,
  ],
  [
    /^Hai lop: the (\S+) \+ van tay(?: (\d+))?$/,
    (m) => `Hai lớp: thẻ ${m[1]} + vân tay${m[2] ? ` ${m[2]}` : ""}`,
  ],
  [
    /^Co lai cam bien van tay \((\d+) mau\)$/,
    (m) => `Có lại cảm biến vân tay (${m[1]} mẫu)`,
  ],
  [
    /^Mat cam bien van tay\s*(\(khong tra loi\)|luc khoi dong)?\s*(- 2 lop: the khong mo duoc)?$/,
    (m) =>
      `Mất cảm biến vân tay${
        m[1] === "(khong tra loi)"
          ? " (không trả lời)"
          : m[1] === "luc khoi dong"
            ? " lúc khởi động"
            : ""
      }${m[2] ? " — 2 lớp: thẻ không mở được" : ""}`,
  ],
  [/^Quet the (\S+)$/, (m) => `Quẹt thẻ ${m[1]}`],
  [/^Van tay ID (\d+)$/, (m) => `Vân tay ID ${m[1]}`],
  [
    /^Dang ky van tay ID (\d+) that bai: (.+)$/,
    (m) => {
      const viSao: Record<string, string> = {
        "qua 30 giay": "quá 30 giây",
        "mat cam bien van tay": "mất cảm biến vân tay",
        "anh lan 1 hong": "ảnh lần 1 hỏng",
        "anh lan 2 hong": "ảnh lần 2 hỏng",
        "2 lan quet khong khop": "2 lần quét không khớp",
        "loi luu": "lỗi lưu mẫu",
      };
      const goc = m[2].trim();
      const dich = Object.hasOwn(viSao, goc) ? viSao[goc] : goc;
      return `Đăng ký vân tay ID ${m[1]} thất bại: ${dich}`;
    },
  ],
];

/** `lydo` không dấu của thiết bị → câu có dấu cho người đọc; câu không nhận ra thì trả nguyên. */
export function lyDoCoDau(lydo: string): string {
  const s = lydo.trim();
  // Object.hasOwn: `lydo` do thiết bị gửi — "__proto__" / "constructor" / "toString" không được lọt ra thành
  // object / hàm của prototype (React ném lỗi khi render một object → sập trắng app). Giống nhanLyDo ở hop-dong.ts.
  const coDinh = Object.hasOwn(CAU_CO_DINH, s) ? CAU_CO_DINH[s] : undefined;
  if (coDinh) return coDinh;
  for (const [mau, doi] of MAU_CAU) {
    const m = mau.exec(s);
    if (m) return doi(m);
  }
  return lydo;
}
