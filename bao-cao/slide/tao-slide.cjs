// Sinh bao-cao/Slide-bao-ve.pptx (16:9, 22 slide, có ghi chú người nói) bằng pptxgenjs.
// Chạy: npm install && node chuan-bi-anh.mjs && node tao-slide.cjs   (hoặc: npm run tat-ca)
// Nguồn số liệu: bao-cao/*.md, bao-mat/README.md, bao-mat/bang-chung/ (giai đoạn F, 12/10/2026).
// Font Arial cho mọi chữ (bản xem thử LibreOffice thay bằng Liberation Sans cùng bề rộng, có đủ dấu tiếng Việt).
"use strict";
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const JSZip = require("jszip");

const THU_MUC = __dirname;
const ANH_CAT = path.join(THU_MUC, "anh-cat");
const ANH = path.join(THU_MUC, "..", "anh");
const RA = path.join(THU_MUC, "..", "Slide-bao-ve.pptx");
// Họ tên, MSSV, GVHD: một nơi duy nhất là bao-cao/thong-tin-nhom.json (build.js của báo cáo Word đọc cùng tệp).
const TT_NHOM = JSON.parse(fs.readFileSync(path.join(THU_MUC, "..", "thong-tin-nhom.json"), "utf8"));
// Số test: bao-cao/word/so-lieu-test.json do dem-test.mjs ghi sau khi chạy thật từng tệp test.
const SO_TEST = JSON.parse(fs.readFileSync(path.join(THU_MUC, "..", "word", "so-lieu-test.json"), "utf8"));
const oTrong = (s, thay) => (s && String(s).trim() ? String(s).trim() : thay);
const SO_TEST_CHU = `${SO_TEST.dat}/${SO_TEST.tong}`;

// ---------- Theme: mực tối + đồng thau (màu broker trong hình), mỗi Part một màu đúng như hình kien-truc.svg ----------
const THEME = {
  name: "Khoa cua IT4735",
  headFontFace: "Arial",
  bodyFontFace: "Arial",
  colors: {
    dk1: "17202E", // mực: chữ chính, nền slide tối
    lt1: "FFFFFF",
    dk2: "5B6573", // chữ phụ, chú thích
    lt2: "F1F3F6", // nền thẻ
    accent1: "A65A0E", // đồng thau: số nổi bật, broker
    accent2: "2B5C9E", // Phần 1 — thiết bị (xanh dương như hình)
    accent3: "2E7D46", // Phần 2 — MQTT + bảo mật (xanh lá như hình); cũng là "đạt"
    accent4: "6B3FA0", // Phần 3 — web app (tím như hình)
    accent5: "C0392B", // đỏ: tấn công, từ chối, hạn chế
    accent6: "E0A060", // đồng thau sáng: điểm nhấn trên nền tối
    hlink: "2B5C9E",
    folHlink: "6B3FA0",
  },
};
const HEX = THEME.colors; // cho các tùy chọn chỉ nhận mã hex (bóng, biểu đồ)

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 × 5,625 in
pres.author = "Nhóm 3 — IT4735";
pres.title = "Khóa cửa thông minh vân tay + RFID — bảo vệ đồ án";
pres.subject = "Slide bảo vệ đồ án IoT IT4735";
pres.theme = {
  headFontFace: THEME.headFontFace,
  bodyFontFace: THEME.bodyFontFace,
};
const C = pres.SchemeColor;
const S = pres.shapes;
const VI = "vi-VN";
const MONO = "Courier New";

// ---------- Layout (khung) ----------
pres.defineSlideMaster({
  title: "TOI",
  background: { color: C.text1 },
  objects: [
    {
      placeholder: {
        options: {
          name: "tieu-de",
          type: "title",
          x: 0.6,
          y: 0.9,
          w: 5.6,
          h: 1.5,
          fontSize: 38,
          bold: true,
          color: C.background1,
          align: "left",
          valign: "top",
          margin: 0,
          lang: VI,
        },
        text: "",
      },
    },
  ],
});
pres.defineSlideMaster({
  title: "KET",
  background: { color: C.text1 },
  objects: [
    {
      placeholder: {
        options: {
          name: "tieu-de",
          type: "title",
          x: 0.6,
          y: 0.85,
          w: 8.8,
          h: 0.8,
          fontSize: 36,
          bold: true,
          color: C.background1,
          align: "left",
          valign: "middle",
          margin: 0,
          lang: VI,
        },
        text: "",
      },
    },
  ],
});
pres.defineSlideMaster({
  title: "NOI_DUNG",
  background: { color: C.background1 },
  margin: [0.5, 0.5, 0.5, 0.5],
  objects: [
    {
      placeholder: {
        options: {
          name: "tieu-de",
          type: "title",
          x: 0.5,
          y: 0.62,
          w: 9.0,
          h: 0.62,
          fontSize: 28,
          bold: true,
          color: C.text1,
          align: "left",
          valign: "middle",
          margin: 0,
          lang: VI,
        },
        text: "",
      },
    },
    {
      text: {
        text: "IT4735 · Nhóm 3 · Khóa cửa vân tay + RFID",
        options: {
          x: 0.5,
          y: 5.27,
          w: 6,
          h: 0.24,
          fontSize: 12,
          color: C.text2,
          margin: 0,
          lang: VI,
        },
      },
    },
  ],
  slideNumber: {
    x: 8.9,
    y: 5.27,
    w: 0.6,
    h: 0.24,
    fontSize: 12,
    color: C.text2,
    align: "right",
    margin: 0,
  },
});

// ---------- Tiện ích ----------
function chu(s, text, o = {}) {
  s.addText(text, {
    isTextBox: true,
    lang: VI,
    margin: 0.04,
    valign: "top",
    fontSize: 14,
    color: C.text1,
    ...o,
  });
}
// một đoạn chữ trong mảng nhiều đoạn
const r = (text, o = {}) => ({ text, options: { lang: VI, ...o } });
const bong = () => ({
  type: "outer",
  color: HEX.dk1,
  opacity: 0.16,
  blur: 5,
  offset: 1.5,
  angle: 90,
});

function kichThuocPng(file) {
  const b = fs.readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
// Đặt ảnh vừa khít trong ô (giữ tỉ lệ), căn giữa; khung = "toi" (ảnh giao diện nền tối) hoặc "sang" (hình nền trắng).
function anh(s, file, { x, y, w, h, khung, alt, canh = "giua" }) {
  const [pw, ph] = kichThuocPng(file);
  let ww = w;
  let hh = (w * ph) / pw;
  if (hh > h) {
    hh = h;
    ww = (h * pw) / ph;
  }
  const xx = canh === "trai" ? x : x + (w - ww) / 2;
  const yy = y;
  const dem = 0.05;
  if (khung === "toi") {
    s.addShape(S.ROUNDED_RECTANGLE, {
      x: xx - dem,
      y: yy - dem,
      w: ww + 2 * dem,
      h: hh + 2 * dem,
      rectRadius: 0.06,
      fill: { color: C.text1 },
      line: { color: C.text1, width: 0.75 },
      shadow: bong(),
      objectName: "khung-anh",
    });
  } else if (khung === "sang") {
    s.addShape(S.ROUNDED_RECTANGLE, {
      x: xx - dem,
      y: yy - dem,
      w: ww + 2 * dem,
      h: hh + 2 * dem,
      rectRadius: 0.06,
      fill: { color: C.background1 },
      line: { color: C.text2, width: 0.75, transparency: 65 },
      objectName: "khung-hinh",
    });
  }
  s.addImage({
    path: file,
    x: xx,
    y: yy,
    w: ww,
    h: hh,
    altText: alt || path.basename(file),
  });
  return { x: xx, y: yy, w: ww, h: hh };
}
// Nhãn phần ở góc trên trái (mô-típ chung): viên thuốc màu của Part + người trình bày
function nhan(s, text, mau, nguoi) {
  const w = 0.4 + text.length * 0.112;
  s.addText(text, {
    shape: S.ROUNDED_RECTANGLE,
    rectRadius: 0.135,
    x: 0.5,
    y: 0.28,
    w,
    h: 0.27,
    fill: { color: mau },
    line: { color: mau, width: 0.5 },
    fontSize: 12,
    bold: true,
    color: C.background1,
    align: "center",
    valign: "middle",
    margin: 0,
    charSpacing: 1,
    lang: VI,
    objectName: "nhan-phan",
  });
  if (nguoi)
    chu(s, nguoi, {
      x: 0.5 + w + 0.12,
      y: 0.28,
      w: 4,
      h: 0.27,
      fontSize: 12,
      color: C.text2,
      valign: "middle",
      margin: 0,
    });
}
function tron(s, x, y, d, so, mau, co = 13) {
  s.addText(String(so), {
    shape: S.OVAL,
    x,
    y,
    w: d,
    h: d,
    fill: { color: mau },
    line: { color: mau, width: 0.5 },
    fontSize: co,
    bold: true,
    color: C.background1,
    align: "center",
    valign: "middle",
    margin: 0,
    lang: VI,
    objectName: "so-tron",
  });
}
function the(s, x, y, w, h, o = {}) {
  s.addShape(S.ROUNDED_RECTANGLE, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: o.fill || { color: C.background2 },
    line: o.line || { color: C.background2, width: 0.5 },
    shadow: o.bong ? bong() : undefined,
    objectName: o.ten || "the",
  });
}
function tieuDe(s, text) {
  s.addText(text, { placeholder: "tieu-de", lang: VI });
}
function trangMoi(tenLayout, phan) {
  return pres.addSlide({ masterName: tenLayout, sectionTitle: phan });
}

const P1 = C.accent2;
const P2 = C.accent3;
const P3 = C.accent4;
const DO = C.accent5;
const DONG = C.accent1;

const PHAN = {
  mo: "Mở đầu",
  p1: "Phần 1 · Thiết bị",
  p2: "Phần 2 · MQTT và bảo mật",
  p3: "Phần 3 · Web app",
  kt: "Kiểm thử và demo",
  ket: "Kết luận",
};

// =====================================================================================
// 1. Bìa
// =====================================================================================
pres.addSection({ title: PHAN.mo });
{
  const s = trangMoi("TOI", PHAN.mo);
  chu(s, "IT4735 · INTERNET OF THINGS · ĐỒ ÁN NHÓM 3", {
    x: 0.6,
    y: 0.45,
    w: 5.6,
    h: 0.3,
    fontSize: 12,
    bold: true,
    color: C.accent6,
    charSpacing: 1,
    margin: 0,
  });
  tieuDe(s, "Khóa cửa thông minh vân tay + RFID");
  chu(
    s,
    "ESP32 · MQTT có xác thực (TLS + HMAC)\nWeb giám sát và điều khiển từ xa",
    {
      x: 0.6,
      y: 2.45,
      w: 5.5,
      h: 0.62,
      fontSize: 16,
      color: C.background1,
      transparency: 20,
      margin: 0,
    },
  );
  chu(
    s,
    "Thiết bị mới kiểm chứng trên mô phỏng — chưa có mạch thật",
    {
      x: 0.6,
      y: 3.1,
      w: 5.6,
      h: 0.3,
      fontSize: 12,
      italic: true,
      bold: true,
      color: C.accent6,
      margin: 0,
    },
  );
  const tv = [
    ["P1", "Thiết bị: phần cứng, firmware", P1],
    ["P2", "MQTT và bảo mật", P2],
    ["P3", "Web app, CSDL, kiểm thử", P3],
  ];
  // họ tên – MSSV lấy từ thong-tin-nhom.json; còn trống thì hiện chỗ để điền
  const tenTv = TT_NHOM.thanh_vien.map((x) => {
    const ten = oTrong(x.ho_ten, "");
    const ms = oTrong(x.mssv, "");
    return ten || ms ? `${ten || "[ Họ tên ]"} – ${ms || "[ MSSV ]"}` : "[ Họ tên – MSSV ]";
  });
  tv.forEach(([ma, viec, mau], i) => {
    const y = 3.55 + i * 0.4;
    s.addText(ma, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.1,
      x: 0.6,
      y,
      w: 0.5,
      h: 0.32,
      fill: { color: mau },
      line: { color: mau, width: 0.5 },
      fontSize: 12,
      bold: true,
      color: C.background1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
    });
    chu(
      s,
      [
        r(tenTv[i], { bold: true }),
        r(`   ${viec}`, { transparency: 25 }),
      ],
      {
        x: 1.22,
        y,
        w: 4.9,
        h: 0.32,
        fontSize: 14,
        color: C.background1,
        valign: "middle",
        margin: 0,
      },
    );
  });
  chu(s, `GVHD: ${TT_NHOM.gvhd}   ·   Tháng 10/2026`, {
    x: 0.6,
    y: 4.85,
    w: 5.5,
    h: 0.3,
    fontSize: 12,
    color: C.background1,
    transparency: 35,
    margin: 0,
  });
  anh(s, path.join(ANH_CAT, "bia-mach.png"), {
    x: 6.45,
    y: 0.95,
    w: 3.05,
    h: 3.05,
    khung: "toi",
    alt: "Mạch ESP32, RC522, AS608, relay và màn TFT chạy firmware bản nộp trong Velxio, màn hiện DANG MO",
  });
  chu(
    s,
    "Firmware bản nộp trên ESP32 ảo (Velxio): màn TFT báo “DANG MO”",
    {
      x: 6.4,
      y: 4.12,
      w: 3.15,
      h: 0.45,
      fontSize: 12,
      color: C.background1,
      transparency: 35,
      margin: 0,
    },
  );
  s.addNotes("[TV1 — 15 giây]\nNói: Chào thầy và các bạn. Nhóm 3 trình bày đồ án khóa cửa thông minh mở bằng vân tay và thẻ RFID trên ESP32, điều khiển từ xa qua MQTT có bảo mật. Ba người chia việc đúng theo khuôn ba phần ở chương 5; khoảng 13 phút trình bày và 7 phút demo. Nói thẳng ngay từ đầu: linh kiện chưa về nên phần thiết bị mới kiểm chứng trên mô phỏng Velxio, chưa có mạch thật, chưa có PCB và hộp.\nẢnh bên phải: mạch của đồ án dựng trong trình mô phỏng Velxio, chạy đúng firmware bản nộp; màn TFT đang báo DANG MO vì vừa có lệnh mở từ web.");
}

// =====================================================================================
// 2. Vấn đề và mục tiêu
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.mo);
  nhan(s, "MỞ ĐẦU", C.text1, "TV1");
  tieuDe(s, "Vấn đề và mục tiêu");
  the(s, 0.5, 1.42, 4.0, 3.66, { ten: "the-van-de" });
  chu(s, "Vấn đề", {
    x: 0.75,
    y: 1.58,
    w: 3.5,
    h: 0.4,
    fontSize: 18,
    bold: true,
    color: DO,
    margin: 0,
  });
  const vanDe = [
    "Chìa cơ dễ mất, dễ sao; không biết ai vào nhà, vào lúc nào.",
    "Khóa IoT rẻ gửi lệnh trần qua broker công cộng: biết tên topic là mở được cửa.",
    "Bài 5 của nhóm (giao thức v1) mắc đúng lỗi đó, nên bản nộp làm lại phần bảo mật.",
  ];
  // dòng 1 dài 2 dòng chữ, dòng 2–3 dài 3 dòng: đặt theo chiều cao thật để khoảng trống đều nhau
  const yVanDe = [2.15, 2.95, 3.98];
  vanDe.forEach((t, i) => {
    const y = yVanDe[i];
    tron(s, 0.75, y + 0.02, 0.36, i + 1, DO, 12);
    chu(s, t, { x: 1.27, y, w: 3.05, h: 0.85, fontSize: 14, margin: 0 });
  });
  chu(s, "Mục tiêu", {
    x: 4.8,
    y: 1.42,
    w: 4.7,
    h: 0.4,
    fontSize: 18,
    bold: true,
    margin: 0,
  });
  const mucTieu = [
    ["4 cách mở", "thẻ RFID, vân tay, nút Exit, lệnh từ web"],
    ["Giám sát", "nhật ký, cảnh báo, thống kê, quản lý thẻ"],
    ["Bảo mật", "TLS, ACL, lệnh ký HMAC + nonce"],
    ["Bền khi sự cố", "mất mạng vẫn mở; mất điện vẫn khóa"],
  ];
  mucTieu.forEach(([ten, mo], i) => {
    const x = 4.8 + (i % 2) * 2.4;
    const y = 1.95 + Math.floor(i / 2) * 1.6;
    the(s, x, y, 2.3, 1.48, {
      fill: { color: C.background1 },
      line: { color: C.text2, width: 0.75, transparency: 70 },
      bong: true,
    });
    tron(s, x + 0.18, y + 0.18, 0.42, i + 1, DONG, 14);
    chu(s, ten, {
      x: x + 0.7,
      y: y + 0.18,
      w: 1.5,
      h: 0.42,
      fontSize: 15,
      bold: true,
      valign: "middle",
      margin: 0,
    });
    chu(s, mo, {
      x: x + 0.18,
      y: y + 0.7,
      w: 2.0,
      h: 0.72,
      fontSize: 14,
      color: C.text2,
      margin: 0,
    });
  });
  s.addNotes("[TV1 — 30 giây]\nNói: Chìa cơ dễ mất, dễ sao, và chủ nhà không biết ai đã vào lúc nào. Khóa IoT rẻ tiền chưa chắc an toàn hơn: nhiều loại gửi lệnh trần qua broker công cộng, ai biết tên topic là mở được cửa — chính Bài 5 của nhóm cũng mắc lỗi này, nên bản nộp làm lại phần bảo mật từ đầu. Mục tiêu có bốn ý: mở bằng 4 cách, có giám sát, bảo mật theo chương 4, và mất mạng vẫn mở, mất điện vẫn khóa.");
}

// =====================================================================================
// 3. Kiến trúc 3 phần
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.mo);
  nhan(s, "MỞ ĐẦU", C.text1, "TV1");
  tieuDe(s, "Kiến trúc 3 phần theo khuôn chương 5");
  // Sơ đồ rút gọn vẽ bằng hình của PowerPoint (chữ ≥ 14 pt), thay cho Hình 2.2 khổ A4 của báo cáo
  const khoi = [
    [0.5, "PHẦN 1 · THIẾT BỊ", "TV1", ["ESP32 + RC522, AS608,", "relay, chốt, TFT", "firmware 2 luồng (nop-2.4)"], P1],
    [3.75, "PHẦN 2 · MQTT", "TV2", ["Mosquitto TLS 8883", "tài khoản + ACL", "ký 2 chiều v2.4, SQLite"], P2],
    [7.0, "PHẦN 3 · WEB APP", "TV3", ["Home Assistant, 2FA TOTP", "SSE + thống kê SQL", "offline hoặc VPS HTTPS"], P3],
  ];
  khoi.forEach(([x, tieu, nguoi, dong, mau]) => {
    the(s, x, 1.45, 2.5, 2.05, {
      fill: { color: mau, transparency: 90 },
      line: { color: mau, width: 1.25 },
      ten: "khoi-kien-truc",
    });
    s.addText([r(tieu, { bold: true }), r("  " + nguoi, { transparency: 25 })], {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.08,
      x,
      y: 1.45,
      w: 2.5,
      h: 0.46,
      fill: { color: mau },
      line: { color: mau, width: 0.5 },
      fontSize: 14,
      color: C.background1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
      objectName: "dau-khoi",
    });
    chu(s, dong.join("\n"), {
      x: x + 0.15,
      y: 2.0,
      w: 2.25,
      h: 1.42,
      fontSize: 15,
      color: C.text1,
      valign: "middle",
      margin: 0,
    });
  });
  const muiNgang = (x, y, w, sangPhai, mau) =>
    s.addShape(S.LINE, {
      x,
      y,
      w,
      h: 0,
      line: {
        color: mau,
        width: 2.25,
        endArrowType: sangPhai ? "triangle" : undefined,
        beginArrowType: sangPhai ? undefined : "triangle",
      },
    });
  muiNgang(3.03, 2.3, 0.69, true, DO);
  muiNgang(3.03, 2.75, 0.69, false, C.accent2);
  chu(s, "TLS", { x: 3.0, y: 2.4, w: 0.75, h: 0.3, fontSize: 13, bold: true, align: "center", margin: 0, color: C.text1 });
  muiNgang(6.28, 2.5, 0.69, true, C.text2);
  muiNgang(6.28, 2.75, 0.69, false, C.text2);
  chu(s, "SSE", { x: 6.25, y: 2.13, w: 0.75, h: 0.3, fontSize: 13, bold: true, align: "center", margin: 0, color: C.text1 });
  const dichVu = [
    ["(1) Xác thực", "tài khoản trong TLS, CONNACK 0 / 5"],
    ["(2) Thu thập", "nhatky, canhbao → SQLite"],
    ["(3) Điều khiển", "lệnh ký HMAC + nonce"],
    ["(4) Keep_alive", "di chúc LWT, nhịp 60 s"],
  ];
  dichVu.forEach(([ten, mo], i) => {
    const x = 0.5 + i * 2.28;
    the(s, x, 3.7, 2.18, 0.95, {
      fill: { color: C.background2 },
      line: { color: P2, width: 0.75, transparency: 50 },
      ten: "dich-vu",
    });
    chu(s, [r(ten + "\n", { bold: true, color: P2, fontSize: 14 }), r(mo, { fontSize: 13, color: C.text1 })], {
      x: x + 0.1,
      y: 3.74,
      w: 1.98,
      h: 0.87,
      valign: "middle",
      margin: 0,
    });
  });
  chu(s, "Bốn dịch vụ MQTT của khuôn · đề tài thuộc P2 Smart Home — Door Locks (ch.5 tr.9) · trình duyệt không cầm mật khẩu MQTT hay khóa HMAC", {
    x: 0.5,
    y: 4.72,
    w: 9.0,
    h: 0.42,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  s.addNotes("[TV1 — 45 giây]\nNói: Đề tài thuộc nhóm P2 Smart Home, hạng mục Door Locks, dựng đúng khuôn ba phần ở chương 5 trang 7. Bên trái là thiết bị ESP32. Ở giữa là broker Mosquitto riêng có TLS và ACL, cùng server làm bốn dịch vụ của khuôn: xác thực, thu thập, điều khiển, keep_alive. Bên phải là web app. Mũi tên đỏ là tin gửi lên qua TLS, xanh là lệnh có ký đi xuống; giữa server và trình duyệt là HTTP + SSE. Sơ đồ đầy đủ ở Hình 2.2 của báo cáo. Khác khuôn quan trọng nhất: trình duyệt không nối thẳng broker, không cầm mật khẩu MQTT hay khóa ký lệnh — mọi thứ đi qua server.\nNếu bị hỏi vì sao MQTT mà không HTTP: phan-cong.md câu 1.");
}

// =====================================================================================
// 4. Phần cứng
// =====================================================================================
pres.addSection({ title: PHAN.p1 });
{
  const s = trangMoi("NOI_DUNG", PHAN.p1);
  nhan(s, "PHẦN 1 · THIẾT BỊ", P1, "TV1");
  tieuDe(s, "Phần cứng: ESP32 + RC522 + AS608");
  anh(s, path.join(ANH_CAT, "so-do-khoi.png"), {
    x: 0.5,
    y: 1.42,
    w: 6.6,
    h: 3.62,
    khung: "sang",
    canh: "trai",
    alt: "Sơ đồ khối phần cứng: adapter 12 V, LM2596, ESP32, RC522, AS608, nút Exit, TFT, còi, relay, chốt G51",
  });
  const so = [
    [
      "0,76–0,90",
      "triệu ₫ cho 8 linh kiện chính (giá Shopee 01/10/2026)",
      DONG,
      24,
    ],
    [
      "SPI + UART2",
      "RC522 và TFT chung SPI; AS608 57600 baud trên chân 16/17",
      P1,
      20,
    ],
    [
      "Velxio",
      "linh kiện chưa về: firmware chạy trên ESP32 ảo (QEMU), chip RC522 / AS608 tự viết",
      P1,
      20,
    ],
  ];
  so.forEach(([lon, nho, mau, co], i) => {
    const y = 1.42 + i * 1.22;
    chu(s, lon, {
      x: 7.35,
      y,
      w: 2.15,
      h: 0.45,
      fontSize: co,
      bold: true,
      color: mau,
      margin: 0,
      valign: "middle",
    });
    chu(s, nho, {
      x: 7.35,
      y: y + 0.47,
      w: 2.15,
      h: 0.72,
      fontSize: 12,
      color: C.text2,
      margin: 0,
    });
  });
  s.addNotes("[TV1 — 40 giây]\nNói: Đầu vào gồm RC522 đọc thẻ 13,56 MHz qua SPI, AS608 vân tay qua UART2 ở 57600 baud, nút Exit ở GPIO32 bắt bằng ngắt. Đầu ra: relay đóng nguồn 12 V cho chốt G51, còi, và màn TFT dùng chung bus SPI với RC522. Tám linh kiện chính khoảng 0,76 đến 0,90 triệu đồng. Linh kiện chưa về, nên mọi phép thử hiện tại chạy đúng firmware này trên ESP32 ảo của Velxio, với chip RC522 và AS608 nhóm tự viết.\nNếu bị hỏi: giá Shopee ngày 1/10 cho 8 món chính, chưa gồm phí vận chuyển và 9 món nhỏ chưa chụp giá (diode, nút, hộp…), nên chưa phải tổng chi phí; core 3.x của ESP32 mặc định Serial2 ở chân khác nên firmware khai báo rõ 16/17; sơ đồ nối dây, sơ đồ nguyên lý và layout PCB 2 lớp sơ bộ ở cuối Chương 3 báo cáo (vẽ bằng script, chưa nhập KiCad, chưa gia công); bản vẽ hộp hai khối có hình 3D, kích thước dự kiến, chưa đo trên module thật.");
}

// =====================================================================================
// 5. Nguồn
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p1);
  nhan(s, "PHẦN 1 · THIẾT BỊ", P1, "TV1");
  tieuDe(s, "Nguồn: dư 2,3 lần, mất điện vẫn khóa");
  anh(s, path.join(ANH_CAT, "so-do-nguon.png"), {
    x: 0.5,
    y: 1.42,
    w: 6.75,
    h: 3.62,
    khung: "sang",
    canh: "trai",
    alt: "Cây nguồn và ngân sách dòng: adapter 12 V 2 A, LM2596, AMS1117, các tải",
  });
  const so = [
    ["0,88 A", "tổng nhánh 12 V (điển hình); adapter 2 A dư 2,3 lần", DONG, 28],
    [
      "1,05 A",
      "xấu nhất (ESP32 500 mA, RC522 100 mA): vẫn dư 1,9 lần",
      C.text1,
      24,
    ],
    [
      "Fail-secure",
      "chốt G51 cấp điện mới mở: cắt điện cửa vẫn khóa; cửa thật cần lẫy cơ khí mặt trong",
      DO,
      20,
    ],
  ];
  so.forEach(([lon, nho, mau, co], i) => {
    const y = 1.42 + i * 1.22;
    chu(s, lon, {
      x: 7.5,
      y,
      w: 2.0,
      h: 0.48,
      fontSize: co,
      bold: true,
      color: mau,
      margin: 0,
      valign: "middle",
    });
    chu(s, nho, {
      x: 7.5,
      y: y + 0.5,
      w: 2.0,
      h: 0.72,
      fontSize: 12,
      color: C.text2,
      margin: 0,
    });
  });
  s.addNotes("[TV1 — 40 giây]\nNói: Adapter 12 V 2 A chia hai nhánh: qua tiếp điểm relay tới chốt 0,6 A, và qua LM2596 hạ xuống 5 V, rồi ổn áp AMS1117 trên board ra 3,3 V. Cộng như thể mọi tải cùng lớn một lúc được 0,88 A — adapter dư 2,3 lần; tính xấu nhất 1,05 A, vẫn dư 1,9 lần. Chốt loại cấp điện mới mở, nên cắt điện cửa vẫn khóa; lắp cửa thật phải có lẫy cơ khí ở mặt trong.\nNếu bị hỏi: chỗ sát nhất là AMS1117 (47 % điển hình, 80 % xấu nhất); LM2596 hạ áp xung chỉ tỏa ≈ 0,7 W, ổn áp tuyến tính từ 12 V sẽ tỏa gần 4 W; diode 1N5406 dập điện áp cảm ứng khi chốt nhả (phan-cong.md câu 12).");
}

// =====================================================================================
// 6. Firmware 5 tác vụ
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p1);
  nhan(s, "PHẦN 1 · THIẾT BỊ", P1, "TV1");
  tieuDe(s, "Firmware: 5 tác vụ trên 2 luồng FreeRTOS");
  const hop = (x, tieu) => {
    the(s, x, 1.42, 3.75, 3.05, {
      fill: { color: P1, transparency: 91 },
      line: { color: P1, width: 1 },
      ten: "luong",
    });
    chu(s, tieu, {
      x: x + 0.15,
      y: 1.5,
      w: 3.45,
      h: 0.34,
      fontSize: 14,
      bold: true,
      color: P1,
      margin: 0,
      valign: "middle",
    });
  };
  hop(0.5, "loop() — luồng cửa");
  hop(5.75, "tacVuMang — luồng mạng");
  const tacVu = (x, y, h, so, ten, mo) => {
    the(s, x, y, 3.45, h, {
      fill: { color: C.background1 },
      line: { color: P1, width: 0.75, transparency: 40 },
      ten: "tac-vu",
    });
    tron(s, x + 0.12, y + 0.19, 0.4, so, P1, 14);
    chu(s, ten, {
      x: x + 0.65,
      y: y + 0.07,
      w: 2.75,
      h: 0.32,
      fontSize: 15,
      bold: true,
      margin: 0,
      valign: "middle",
    });
    chu(s, mo, {
      x: x + 0.65,
      y: y + 0.39,
      w: 2.75,
      h: h - 0.42,
      fontSize: 14,
      color: C.text2,
      margin: 0,
    });
  };
  tacVu(0.65, 1.9, 0.78, 1, "collect — thu thập", "thẻ, vân tay, Exit (ngắt)");
  tacVu(
    0.65,
    2.76,
    0.78,
    2,
    "control — điều khiển",
    "kiểm lệnh 10 bước, mở chốt",
  );
  tacVu(0.65, 3.62, 0.78, 5, "heartbeat — nhịp sống", "nhịp 60 s, đổi nonce");
  tacVu(
    5.9,
    1.9,
    1.2,
    3,
    "network — mạng",
    "WiFi + TLS 1.2 + MQTT;\nnối lại giãn dần 2 → 60 s",
  );
  the(s, 5.9, 3.2, 3.45, 1.2, {
    fill: { color: C.background1 },
    line: { color: P1, width: 0.75, transparency: 40 },
  });
  chu(
    s,
    [
      r("keepalive 30 s + di chúc LWT\n", { bold: true, color: C.text1 }),
      r("cửa chết thì broker tự báo offline thay cửa", { color: C.text2 }),
    ],
    {
      x: 6.05,
      y: 3.3,
      w: 3.2,
      h: 1.0,
      fontSize: 14,
      margin: 0,
      valign: "middle",
    },
  );
  // ④ buffer: hai hàng đợi nối hai luồng
  tron(s, 4.82, 1.5, 0.36, 4, DONG, 13);
  chu(s, "buffer —\nhàng đợi", {
    x: 4.3,
    y: 1.9,
    w: 1.4,
    h: 0.55,
    fontSize: 13,
    bold: true,
    align: "center",
    margin: 0,
  });
  s.addShape(S.RIGHT_ARROW, {
    x: 4.33,
    y: 2.6,
    w: 1.34,
    h: 0.42,
    fill: { color: DONG },
    line: { color: DONG, width: 0.5 },
    objectName: "hang-gui",
  });
  chu(s, "hangGui · 30 tin", {
    x: 4.2,
    y: 3.04,
    w: 1.6,
    h: 0.28,
    fontSize: 12,
    align: "center",
    color: C.text2,
    margin: 0,
  });
  s.addShape(S.LEFT_ARROW, {
    x: 4.33,
    y: 3.45,
    w: 1.34,
    h: 0.42,
    fill: { color: DONG, transparency: 35 },
    line: { color: DONG, width: 0.5 },
    objectName: "hang-lenh",
  });
  chu(s, "hangLenh · 6 tin", {
    x: 4.2,
    y: 3.89,
    w: 1.6,
    h: 0.28,
    fontSize: 12,
    align: "center",
    color: C.text2,
    margin: 0,
  });
  s.addText(
    "loop() không bao giờ chờ mạng → mất mạng vẫn mở cửa; watchdog 10 s canh loop()",
    {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.08,
      x: 0.5,
      y: 4.6,
      w: 9.0,
      h: 0.48,
      fill: { color: C.text1 },
      line: { color: C.text1, width: 0.5 },
      fontSize: 14,
      bold: true,
      color: C.background1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
      objectName: "thong-diep",
    },
  );
  s.addNotes("[TV1 — 45 giây]\nNói: Firmware làm đủ 5 tác vụ của slide chương 3 trên 2 luồng FreeRTOS. Luồng cửa loop() lo thu thập, điều khiển — kiểm lệnh đúng 10 bước rồi mới mở — và nhịp 60 giây đổi nonce. Luồng mạng lo WiFi, TLS, MQTT, tự nối lại với thời gian chờ giãn dần từ 2 tới 60 giây. Hai luồng nối bằng hai hàng đợi: gửi 30 tin, lệnh 6 tin. Ý chính: loop() không bao giờ chờ mạng, nên lúc broker không trả lời người trong nhà vẫn bấm Exit ra được.\nNếu bị hỏi: watchdog 10 s canh loop(); trên mô phỏng, lệnh thử treo làm ESP32 tự khởi động lại sau 10,5 s; việc relay nhả sau đó mới suy ra từ thiết kế (jumper H), chưa quan sát trên mạch thật (rủi ro 18). Keepalive 30 s + di chúc LWT: cửa chết thì broker báo offline thay (phan-cong.md câu 22).");
}

// =====================================================================================
// 7. Máy trạng thái cửa
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p1);
  nhan(s, "PHẦN 1 · THIẾT BỊ", P1, "TV1");
  tieuDe(s, "Tại cửa: sai 5 lần thì khóa, Exit luôn mở");
  anh(s, path.join(ANH_CAT, "may-trang-thai.png"), {
    x: 0.45,
    y: 1.75,
    w: 6.35,
    h: 3.0,
    khung: "sang",
    alt: "Máy trạng thái cửa: Thường, Quản trị, Khóa tạm; nút Exit; chế độ 2 lớp",
  });
  anh(s, path.join(ANH_CAT, "khoa-tam.png"), {
    x: 7.05,
    y: 1.42,
    w: 2.5,
    h: 3.42,
    khung: "sang",
    alt: "Thẻ cửa trên web lúc vừa khóa tạm: Khóa tạm 30 s, nút Hủy khóa",
  });
  chu(s, [r("Web lúc vừa khóa: Khóa tạm · 30s", { fontSize: 12, color: C.text2 })], {
    x: 7.0,
    y: 4.92,
    w: 2.6,
    h: 0.3,
    margin: 0,
    align: "center",
  });
  s.addNotes("[TV1 — 35 giây]\nNói: Cửa có ba chế độ. Thường: thẻ hoặc vân tay đúng thì mở 4 giây. Quản trị: quẹt thẻ master để thêm hay xóa thẻ trong 10 giây. Khóa tạm: sai 5 lần liên tiếp thì khóa 30 giây, rồi 60 giây, rồi 5 phút; bậc khóa lưu NVS nên reset cũng không xóa được. Bên phải là ô cửa trên web lúc vừa khóa: đếm ngược khớp đồng hồ máy dù đồng hồ ESP32 ảo của Velxio chậm 30 giây. Nút Exit mở ở mọi chế độ, không nhốt người trong nhà. Chế độ 2 lớp: quẹt thẻ rồi đặt vân tay trong 10 giây.\nNếu bị hỏi: đã thử trên mô phỏng reset giữa lúc khóa → khởi động xong vẫn khóa đủ 60 s (HT10); hủy khóa từ web trong lúc còn khóa thì bậc về 0 (để khóa tự hết thì bậc giữ nguyên); mất cảm biến vân tay thì đóng an toàn — 2 lớp vẫn bật, thẻ không mở, còn Exit và lệnh ký từ xa; ca mất cảm biến này mới thử trên một bản thử của firmware chạy trong Velxio, bản nộp chưa chạy lại.");
}

// =====================================================================================
// 8. Tiết kiệm năng lượng
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p1);
  nhan(s, "PHẦN 1 · THIẾT BỊ", P1, "TV1");
  tieuDe(s, "Tiết kiệm năng lượng mà vẫn mở ngay");
  s.addChart(
    pres.charts.BAR,
    [
      {
        name: "Dòng ESP32 (mA)",
        labels: ["Phát WiFi 240", "Thu WiFi 100", "Modem sleep 68", "Light sleep 0,8"],
        values: [240, 100, 68, 0.8],
      },
    ],
    {
      x: 0.5,
      y: 1.42,
      w: 4.6,
      h: 3.25,
      barDir: "bar",
      catAxisOrientation: "maxMin",
      chartColors: [HEX.accent2],
      showTitle: true,
      title: "Dòng ESP32 theo chế độ (mA, datasheet, thang log)",
      titleFontSize: 13,
      titleColor: HEX.dk1,
      titleFontFace: "Arial",
      showValue: false,
      dataLabelPosition: "outEnd",
      dataLabelFontSize: 12,
      dataLabelColor: HEX.dk1,
      dataLabelFontFace: "Arial",
      dataLabelFormatCode: "General",
      catAxisLabelFontSize: 12,
      catAxisLabelColor: HEX.dk1,
      catAxisLabelFontFace: "Arial",
      valAxisHidden: true,
      valAxisLogScaleBase: 10,
      valAxisMinVal: 0.1,
      valAxisMaxVal: 2000,
      valGridLine: { style: "none" },
      catGridLine: { style: "none" },
      showLegend: false,
      barGapWidthPct: 60,
    },
  );
  chu(s, "Số datasheet; thu WiFi 95–100 mA, modem sleep 20–68 mA tùy tần số CPU · chưa có số đo dòng nào", {
    x: 0.5,
    y: 4.68,
    w: 4.6,
    h: 0.44,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  const bienPhap = [
    [1, "Modem sleep", "WiFi ngủ giữa các beacon, vẫn giữ kết nối MQTT", P2],
    [
      2,
      "CPU 80 MHz",
      "mức thấp nhất WiFi còn chạy; số đo làm trên mạch thật",
      P2,
    ],
    [3, "Tắt đèn nền TFT", "sau 30 s không dùng (chân LED nối GPIO21)", P2],
    [
      "×",
      "Chưa dùng light sleep",
      "automatic light sleep (giữ WiFi theo DTIM) chưa thử; cần đo trên mạch thật",
      DO,
    ],
  ];
  bienPhap.forEach(([so, ten, mo, mau], i) => {
    const y = 1.42 + i * 0.92;
    tron(s, 5.4, y + 0.04, 0.42, so, mau, so === "×" ? 18 : 14);
    chu(s, ten, {
      x: 5.98,
      y,
      w: 3.52,
      h: 0.32,
      fontSize: 15,
      bold: true,
      margin: 0,
      valign: "middle",
    });
    chu(s, mo, {
      x: 5.98,
      y: y + 0.33,
      w: 3.52,
      h: 0.52,
      fontSize: 14,
      color: C.text2,
      margin: 0,
    });
  });
  s.addNotes("[TV1 — 30 giây]\nNói: Khuôn gợi ý light sleep. Nhóm mới làm mức power save: thiết bị dùng điện lưới, phải phản hồi ngay khi quẹt thẻ và giữ kết nối nhận lệnh. Firmware có ba việc: modem sleep — WiFi ngủ giữa các beacon mà vẫn giữ kết nối; hạ CPU xuống 80 MHz; tắt đèn nền màn sau 30 giây không dùng. Số đo ở 80 MHz phải làm trên ESP32 thật, vì Velxio không mô phỏng tần số CPU. Nói thật: automatic light sleep của ESP-IDF (chip tự ngủ khi rảnh, vẫn giữ WiFi theo DTIM, thức theo hẹn giờ để hỏi đầu đọc thẻ) nhóm chưa thử, và chưa có số đo dòng nào — việc này làm khi có mạch. Hết phần thiết bị, em mời TV2.\nBiểu đồ lấy từ datasheet ESP32, trục thang log để thấy cả cột 0,8 mA: phát WiFi ≈ 240 mA, thu 95–100 mA, modem sleep 20–68 mA tùy tần số CPU, light sleep ≈ 0,8 mA.");
}

// =====================================================================================
// 9. MQTT: broker + cây topic
// =====================================================================================
pres.addSection({ title: PHAN.p2 });
{
  const s = trangMoi("NOI_DUNG", PHAN.p2);
  nhan(s, "PHẦN 2 · MQTT + BẢO MẬT", P2, "TV2");
  tieuDe(s, "MQTT: broker riêng, mỗi bên một tài khoản");
  s.addText("khoacua/nhom3-a7f2/cua-chinh/", {
    shape: S.ROUNDED_RECTANGLE,
    rectRadius: 0.06,
    x: 0.5,
    y: 1.42,
    w: 5.0,
    h: 0.46,
    fill: { color: C.text1 },
    line: { color: C.text1, width: 0.5 },
    fontFace: MONO,
    fontSize: 14,
    bold: true,
    color: C.background1,
    valign: "middle",
    margin: [10, 0, 0, 0], // điểm (pt), thứ tự [trái, phải, dưới, trên]
    lang: VI,
    objectName: "goc-topic",
  });
  const topic = [
    ["ketnoi", "online / offline · di chúc LWT tĩnh", false],
    ["trangthai", "trạng thái + nonce · ký HMAC v2.4", true],
    ["nhatky", "sự kiện mở, từ chối · ký HMAC v2.4", true],
    ["canhbao", "bản sao báo động · ký HMAC v2.4", true],
    ["lenh", "server → cửa · QoS 1 · ký + nonce", true],
    ["phanhoi", "cửa → server · có chữ ký HMAC", true],
  ];
  const yDau = 2.02;
  const buoc = 0.5;
  s.addShape(S.LINE, {
    x: 0.75,
    y: 1.88,
    w: 0,
    h: yDau + 5 * buoc + 0.2 - 1.88,
    line: { color: C.text2, width: 1.25 },
  });
  topic.forEach(([ten, mo, ky], i) => {
    const y = yDau + i * buoc;
    s.addShape(S.LINE, {
      x: 0.75,
      y: y + 0.2,
      w: 0.25,
      h: 0,
      line: { color: C.text2, width: 1.25 },
    });
    s.addText(ten, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: 1.0,
      y,
      w: 1.35,
      h: 0.4,
      fill: { color: ky ? DO : P2, transparency: ky ? 0 : 85 },
      line: { color: ky ? DO : P2, width: 0.75 },
      fontFace: MONO,
      fontSize: 13,
      bold: true,
      color: ky ? C.background1 : C.text1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
    });
    chu(s, mo, {
      x: 2.45,
      y,
      w: 3.1,
      h: 0.4,
      fontSize: 14,
      color: ky ? C.text1 : C.text2,
      bold: ky,
      valign: "middle",
      margin: 0,
    });
  });
  the(s, 5.8, 1.42, 3.7, 3.66, { ten: "the-broker" });
  chu(s, "Mosquitto 2.0.22 riêng", {
    x: 6.0,
    y: 1.55,
    w: 3.4,
    h: 0.36,
    fontSize: 16,
    bold: true,
    color: DONG,
    margin: 0,
    valign: "middle",
  });
  chu(s, "Docker trong WSL, chạy trên laptop", {
    x: 6.0,
    y: 1.9,
    w: 3.4,
    h: 0.28,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  chu(
    s,
    [
      "TLS 1.2/1.3 cổng 8883, CA riêng",
      "Cấm ẩn danh: CONNACK 5 / 135",
      "Mật khẩu 32 ký tự, băm PBKDF2",
      "ACL %u: cửa chỉ ghi nhánh mình",
      "Không WebSocket, không $SYS",
    ].map((t, i, a) =>
      r(t, { bullet: true, breakLine: i < a.length - 1, paraSpaceAfter: 4 }),
    ),
    { x: 6.0, y: 2.25, w: 3.4, h: 2.0, fontSize: 14, margin: 0 },
  );
  chu(
    s,
    [
      r("45/45", { fontSize: 22, bold: true, color: P2, breakLine: true }),
      r("ca kiểm broker đạt (36 WSL + 9 Windows)", {
        fontSize: 12,
        color: C.text2,
      }),
    ],
    {
      x: 6.0,
      y: 4.32,
      w: 3.4,
      h: 0.65,
      margin: 0,
      valign: "middle",
    },
  );
  s.addNotes("[TV2 — 45 giây]\nNói: Nhóm chạy broker Mosquitto riêng trong Docker trên laptop, nên demo không cần Internet. Cây topic: khoacua, mã nhà, tên cửa, sáu nhánh; bốn nhánh cửa gửi lên, còn lenh và phanhoi — tô đỏ — là hai nhánh có chữ ký. Broker chỉ mở TLS cổng 8883 với CA riêng, cấm ẩn danh, mỗi bên một tài khoản; ACL %u nghĩa là tên tài khoản chính là tên cửa, nên cửa chỉ ghi được nhánh của mình. Kiểm 45 trên 45 ca.\nNếu bị hỏi: xác thực làm ngay ở gói CONNECT — CONNACK 0 là PASS, 5 (MQTT 3.1.1) hay 135 (MQTT 5) là FAIL — thay cho việc gửi mật khẩu lên một topic như khuôn (phan-cong.md câu 6, 7). 45 ca = 36 trong WSL và mạng docker + 9 từ phía Windows; cổng 1883 không TLS đã tắt, Velxio chỉ nghe 127.0.0.1.");
}

// =====================================================================================
// 10. Mô hình kẻ tấn công + hai lớp
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p2);
  nhan(s, "PHẦN 2 · MQTT + BẢO MẬT", P2, "TV2");
  tieuDe(s, "Hai lớp độc lập: mất một lớp, cửa vẫn giữ");
  anh(s, path.join(ANH_CAT, "mo-hinh-tan-cong.png"), {
    x: 0.5,
    y: 1.42,
    w: 9.0,
    h: 3.66,
    khung: "sang",
    alt: "Mô hình kẻ tấn công A, B, C và hai lớp bảo vệ: lớp A broker, lớp B lệnh ký",
  });
  s.addNotes("[TV2 — 45 giây]\nNói: Nhóm đặt ba loại kẻ tấn công. Kẻ A ở ngoài, không có mật khẩu: lớp A — TLS, cấm ẩn danh, ACL — chặn, nối vào chỉ nhận CONNACK 5. Kẻ B đã vào được broker, lớp A hết tác dụng; lớp B chặn: mọi lệnh ký HMAC-SHA256 bằng khóa riêng từng cửa, kèm nonce dùng một lần, nên tự chế, sửa, phát lại đều bị từ chối. Kẻ C đứng tại cửa: khóa tạm, 2 lớp, khối ngoài không có relay. Hai lớp độc lập — mất một lớp, lớp kia vẫn giữ cửa.\nKẻ B được thử bằng tài khoản ke-tan-cong cố ý được đọc trạng thái và ghi lệnh; cấu hình bản nộp không có nó, chỉ bật khi demo bằng DEMO_TAN_CONG=1 và gỡ ngay sau đó bằng DEMO_TAN_CONG=0 (bao-mat/README.md mục 2). Phần còn hở của kẻ C (chép UID, vân tay giả, đọc flash) ở rủi ro 4–6 (phan-cong.md câu 10, 24).");
}

// =====================================================================================
// 11. Lệnh có ký HMAC + nonce
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p2);
  nhan(s, "PHẦN 2 · MQTT + BẢO MẬT", P2, "TV2");
  tieuDe(s, "Lệnh có ký: HMAC-SHA256 + nonce một lần");
  const xS = 1.45;
  const xE = 5.15;
  const dau = (x, ten, mau) =>
    s.addText(ten, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: x - 0.95,
      y: 1.42,
      w: 1.9,
      h: 0.46,
      fill: { color: mau },
      line: { color: mau, width: 0.5 },
      fontSize: 13,
      bold: true,
      color: C.background1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
    });
  dau(xS, "Server (giữ K_goc)", P2);
  dau(xE, "ESP32 (chỉ K_cua)", P1);
  [xS, xE].forEach((x) =>
    s.addShape(S.LINE, {
      x,
      y: 1.88,
      w: 0,
      h: 3.2,
      line: { color: C.text2, width: 1, dashType: "dash" },
    }),
  );
  const muiTen = (y, sangPhai, mau) =>
    s.addShape(S.LINE, {
      x: xS,
      y,
      w: xE - xS,
      h: 0,
      line: {
        color: mau,
        width: 2,
        endArrowType: sangPhai ? "triangle" : undefined,
        beginArrowType: sangPhai ? undefined : "triangle",
      },
    });
  // ① trangthai mang nonce
  chu(s, "① trangthai {nonce: N}", {
    x: xS + 0.1,
    y: 1.98,
    w: xE - xS - 0.2,
    h: 0.3,
    fontSize: 14,
    bold: true,
    align: "center",
    margin: 0,
  });
  muiTen(2.32, false, P1);
  chu(s, "mỗi 60 s, sau mỗi lệnh, mỗi lần nối", {
    x: xS + 0.1,
    y: 2.36,
    w: xE - xS - 0.2,
    h: 0.26,
    fontSize: 12,
    color: C.text2,
    align: "center",
    margin: 0,
  });
  // ② lenh có ký
  chu(s, "② lenh {id, mo, N, ky}", {
    x: xS + 0.1,
    y: 2.7,
    w: xE - xS - 0.2,
    h: 0.3,
    fontSize: 14,
    bold: true,
    align: "center",
    margin: 0,
  });
  muiTen(3.04, true, DO);
  s.addText('ky = HMAC-SHA256(K_cua, "v1|nhà|cửa|id|mo|N|")', {
    shape: S.ROUNDED_RECTANGLE,
    rectRadius: 0.05,
    x: 0.55,
    y: 3.12,
    w: 5.5,
    h: 0.34,
    fill: { color: C.background2 },
    line: { color: C.background2, width: 0.5 },
    fontFace: MONO,
    fontSize: 12,
    color: C.text1,
    align: "center",
    valign: "middle",
    margin: 0,
    lang: VI,
  });
  // ③ kiểm 10 bước tại thiết bị
  s.addText(
    [
      r("③ kiểm 10 bước", { bold: true, breakLine: true }),
      r("dạng → chữ ký → nonce", { fontSize: 12 }),
    ],
    {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: xE - 1.05,
      y: 3.56,
      w: 2.1,
      h: 0.62,
      fill: { color: C.background2 }, // nền đặc để đường đứt của trục ESP32 không chạy xuyên chữ
      line: { color: P1, width: 0.75 },
      fontSize: 14,
      color: C.text1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
    },
  );
  // ④ phanhoi có ký
  chu(s, "④ phanhoi {da_mo, nonce_moi, ky}", {
    x: xS + 0.05,
    y: 4.3,
    w: xE - xS - 0.1,
    h: 0.3,
    fontSize: 13,
    bold: true,
    align: "center",
    margin: 0,
  });
  muiTen(4.64, false, P1);
  chu(s, "đổi nonce ngay, rồi mở chốt 4 s", {
    x: xS + 0.05,
    y: 4.7,
    w: xE - xS - 0.1,
    h: 0.26,
    fontSize: 12,
    color: C.text2,
    align: "center",
    margin: 0,
  });
  // cột phải
  the(s, 6.35, 1.42, 3.15, 1.55, { ten: "the-nonce" });
  chu(s, "Nonce đổi ở 3 lúc", {
    x: 6.5,
    y: 1.52,
    w: 2.9,
    h: 0.32,
    fontSize: 15,
    bold: true,
    color: P2,
    margin: 0,
    valign: "middle",
  });
  chu(
    s,
    ["mỗi lần nối MQTT", "nonce đủ 60 s tuổi", "ngay sau lệnh hợp lệ"].map(
      (t, i, a) =>
        r(t, {
          bullet: { type: "number" },
          breakLine: i < a.length - 1,
          paraSpaceAfter: 2,
        }),
    ),
    { x: 6.5, y: 1.9, w: 2.9, h: 1.0, fontSize: 14, margin: 0 },
  );
  the(s, 6.35, 3.07, 3.15, 0.92, { ten: "the-k-cua" });
  chu(
    s,
    [
      r("K_cua = HMAC(K_goc, nhà|cửa)\n", {
        fontFace: MONO,
        fontSize: 12,
        bold: true,
      }),
      r("lộ một cửa không lộ cửa khác", { fontSize: 13 }),
    ],
    {
      x: 6.45,
      y: 3.12,
      w: 3.02,
      h: 0.82,
      margin: 0,
      valign: "middle",
    },
  );
  the(s, 6.35, 4.09, 3.15, 0.99, { ten: "the-luat" });
  chu(
    s,
    "Server: mỗi nonce ký đúng 1 lệnh, không tự ký lại, chỉ 1 tiến trình được ký",
    {
      x: 6.5,
      y: 4.14,
      w: 2.9,
      h: 0.9,
      fontSize: 13,
      margin: 0,
      valign: "middle",
    },
  );
  s.addNotes("[TV2 — 50 giây]\nNói: Cửa tự sinh nonce 64 bit ngẫu nhiên, gửi trong trangthai. Server ký lệnh bằng HMAC-SHA256 với khóa của đúng cửa đó, trên chuỗi gồm nhà, cửa, id, lệnh, nonce. Cửa kiểm 10 bước — định dạng, chữ ký so bằng hàm thời gian hằng định, rồi nonce — hợp lệ thì đổi nonce ngay rồi mới mở, và trả phanhoi cũng có chữ ký. Nonce đổi ở 3 lúc, nên lệnh cũ đem phát lại luôn ra nonce_cu.\nNếu bị hỏi: không dùng dấu thời gian vì lúc demo có thể không có NTP và Velxio xóa flash mỗi lần chạy; K_cua dẫn xuất từ K_goc theo nhà và cửa, lấy trộm một ESP32 chỉ ký được cho đúng cửa đó; server gặp nonce_cu không bao giờ tự ký lại, mỗi nonce ký một lệnh, chỉ một tiến trình ký (phan-cong.md câu 3–5, 9, 21, 23).");
}

// =====================================================================================
// 12. Bắt gói trước / sau TLS
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p2);
  nhan(s, "PHẦN 2 · MQTT + BẢO MẬT", P2, "TV2");
  tieuDe(s, "Bắt gói trước và sau khi bật TLS");
  const cot = (x, tieu, mau, dong, chuThich) => {
    chu(s, tieu, {
      x,
      y: 1.42,
      w: 4.4,
      h: 0.36,
      fontSize: 16,
      bold: true,
      color: mau,
      margin: 0,
      valign: "middle",
    });
    s.addShape(S.ROUNDED_RECTANGLE, {
      x,
      y: 1.86,
      w: 4.4,
      h: 2.08,
      rectRadius: 0.06,
      fill: { color: C.text1 },
      line: { color: C.text1, width: 0.5 },
      objectName: "man-hinh-goi",
    });
    chu(s, dong, {
      x: x + 0.15,
      y: 1.95,
      w: 4.15,
      h: 1.92,
      fontFace: MONO,
      fontSize: 12,
      color: C.background1,
      margin: 0,
      lang: VI,
    });
    chu(s, chuThich, { x, y: 4.0, w: 4.4, h: 0.56, fontSize: 14, margin: 0 });
  };
  const sang = { color: C.accent6, bold: true };
  cot(
    0.5,
    "TRƯỚC · cổng 1883, không TLS",
    DO,
    [
      r("CONNECT ", { breakLine: false }),
      r("user=may-chu", { ...sang, breakLine: true }),
      r("        ", {}),
      r("pass=***(đã che)***", { ...sang, breakLine: true }),
      r("PUBLISH .../cua-gia/lenh", { breakLine: true }),
      r('{"lenh":"mo","nonce":"0f1e…",', { ...sang, breakLine: true }),
      r(' "ky":"0000…"}', { ...sang, breakLine: true }),
      r("PUBLISH .../cua-gia/nhatky", { breakLine: true }),
      r('{"su_kien":"mo",', { ...sang, breakLine: true }),
      r(' "ma":"DE:AD:BE:EF"}', sang),
    ],
    "26 gói: đọc rõ tài khoản, mật khẩu, topic, lệnh, UID thẻ",
  );
  cot(
    5.1,
    "SAU · cổng 8883, TLS 1.3",
    P2,
    [
      r("Handshake          4 bản ghi", { breakLine: true }),
      r("Application Data  20 bản ghi", { breakLine: true }),
      r("ChangeCipherSpec   2 bản ghi", { breakLine: true }),
      r(" ", { breakLine: true }),
      r("tìm may-chu, lenh, DE:AD…", { breakLine: true }),
      r("→ 0 dòng đọc được", { ...sang, breakLine: true }),
      r(" ", { breakLine: true }),
      r('Y.H.Z"...a.........', { breakLine: true }),
      r("(toàn byte đã mã hóa)", {}),
    ],
    "40 gói: chỉ còn bản ghi TLS (TLS_AES_256_GCM_SHA384)",
  );
  chu(
    s,
    "tcpdump trên broker thử, luồng dựng sẵn bằng script · lưu lượng thật của firmware trên Velxio bắt sau đó: cũng chỉ thấy TLS 1.2, không đọc được chuỗi nào (PT13)",
    {
      x: 0.5,
      y: 4.62,
      w: 9.0,
      h: 0.46,
      fontSize: 12,
      color: C.text2,
      margin: 0,
    },
  );
  s.addNotes("[TV2 — 35 giây]\nNói: Đây là kiểu tấn công số 6 của chương 4, nghe lén mạng nội bộ. Nhóm bắt gói ngay trên broker. Cổng 1883 không TLS: đọc thẳng tài khoản, mật khẩu, lệnh mở cửa và UID thẻ. Cùng việc đó qua cổng 8883 có TLS: chỉ còn bản ghi TLS, tìm các chữ đó được 0 dòng. Vì vậy mọi chặng MQTT đều đi 8883.\nPhải nói rõ giới hạn: đây là luồng dựng sẵn bằng script trên broker thử (lệnh mẫu chữ ký toàn số 0, tin nhật ký do may-chu thử ghi), ESP32 không tham gia; client thử là mosquitto_pub nên bắt tay ra TLS 1.3, còn ESP32 dùng TLS 1.2. Sau đó nhóm bắt gói lưu lượng thật của firmware trên Velxio, ngay trên broker thật, lúc quẹt thẻ, đặt vân tay, mở từ web và nối lại mạng: chỉ thấy TLS 1.2, tìm topic, JSON, nonce, mật khẩu đều không thấy (PT13). Giới hạn: vẫn là mạng docker trên laptop, chưa phải sóng Wi-Fi của ESP32 thật.\nThêm: bắt trên broker thử cùng cấu hình, tài khoản dùng một lần, nên không lộ mật khẩu thật; chính kết quả này là lý do bản nộp đã tắt hẳn cổng 1883 — broker chỉ còn 8883 (rủi ro 19, đã xử lý; broker thử tự thêm 1883 để có đối chứng); hai file pcap trong bao-mat/bang-chung/ mở lại bằng Wireshark (phan-cong.md câu 16).");
}

// =====================================================================================
// 13. OWASP IoT Top 10
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p2);
  nhan(s, "PHẦN 2 · MQTT + BẢO MẬT", P2, "TV2");
  tieuDe(s, "OWASP Top 10: 4 đã thử, 1 một phần");
  const TT = {
    thu: { mau: P2, chu: "đã thử" },
    mp: { mau: DO, chu: "một phần" },
    tk: { mau: DONG, chu: "thiết kế" },
    na: { mau: C.text2, chu: "không dùng" },
  };
  const muc = [
    ["I1", "Giao diện web", "scrypt, 2FA, khóa 5 sai, chặn CSRF", "thu"],
    [
      "I2",
      "Xác thực, phân quyền",
      "ACL; vai trò xem; 2FA TOTP; 2 lớp",
      "thu",
    ],
    [
      "I3",
      "Dịch vụ mạng",
      "chỉ 8883 / 443; chưa nmap máy khác",
      "mp",
    ],
    [
      "I4",
      "Mã hóa, toàn vẹn",
      "TLS + HTTPS; ký HMAC 2 chiều v2.4",
      "thu",
    ],
    [
      "I5",
      "Quyền riêng tư",
      "mẫu vân tay không rời AS608",
      "tk",
    ],
    ["I6", "Giao diện cloud", "hệ thống không dùng cloud", "na"],
    ["I7", "App di động", "không có app di động", "na"],
    [
      "I8",
      "Cấu hình bảo mật",
      "log broker, tab Bảo mật",
      "thu",
    ],
    [
      "I9",
      "Phần mềm, firmware",
      "không OTA, không máy chủ cập nhật",
      "tk",
    ],
    [
      "I10",
      "Bảo vệ vật lý",
      "ESP32, relay ở mặt trong cửa",
      "tk",
    ],
  ];
  muc.forEach(([ma, ten, mo, tt], i) => {
    const x = 0.5 + (i % 5) * 1.83;
    const y = 1.42 + Math.floor(i / 5) * 1.7;
    const m = TT[tt].mau;
    the(s, x, y, 1.68, 1.58, {
      fill: { color: m, transparency: tt === "na" ? 90 : 87 },
      line: { color: m, width: 1 },
      ten: "o-owasp",
    });
    chu(s, ma, {
      x: x + 0.1,
      y: y + 0.07,
      w: 0.7,
      h: 0.36,
      fontSize: 20,
      bold: true,
      color: m,
      margin: 0,
      valign: "middle",
    });
    chu(s, TT[tt].chu, {
      x: x + 0.62,
      y: y + 0.09,
      w: 0.98,
      h: 0.3,
      fontSize: 12,
      bold: true,
      color: m,
      align: "right",
      margin: 0,
      valign: "middle",
    });
    chu(s, ten, {
      x: x + 0.1,
      y: y + 0.44,
      w: 1.5,
      h: 0.48,
      fontSize: 13,
      bold: true,
      margin: 0,
    });
    chu(s, mo, {
      x: x + 0.1,
      y: y + 0.9,
      w: 1.52,
      h: 0.66,
      fontSize: 12,
      color: C.text2,
      margin: 0,
    });
  });
  ["thu", "mp", "tk", "na"].forEach((k, i) => {
    const x = 0.5 + i * 2.25;
    s.addShape(S.ROUNDED_RECTANGLE, {
      x,
      y: 4.88,
      w: 0.22,
      h: 0.18,
      rectRadius: 0.03,
      fill: { color: TT[k].mau },
      line: { color: TT[k].mau, width: 0.5 },
    });
    chu(
      s,
      ["Đã thử (có bằng chứng)", "Một phần", "Thiết kế (có trong mã)", "Không áp dụng"][i],
      {
        x: x + 0.3,
        y: 4.83,
        w: 1.95,
        h: 0.28,
        fontSize: 12,
        color: C.text2,
        margin: 0,
        valign: "middle",
      },
    );
  });
  s.addNotes("[TV2 — 45 giây]\nNói: Đối chiếu OWASP IoT Top 10 bản 2014 trong chương 4. Bốn mục đã thử, có bằng chứng: I1 giao diện web có đăng nhập scrypt, khóa sau 5 lần sai, chặn CSRF; I2 xác thực và phân quyền bằng tài khoản riêng, ACL, vai trò chỉ xem và 2FA TOTP chuẩn RFC 6238; I4 mã hóa TLS + HTTPS và toàn vẹn ký HMAC-SHA256 hai chiều (gồm cả lệnh/phản hồi lẫn nhatky/canhbao/trangthai từ bản v2.4, tukiem 56/56); I8 nhật ký và cảnh báo bảo mật. Một mục đạt một phần: I3 dịch vụ mạng — broker chỉ cổng 8883, 1883 đã tắt, nhưng quét nmap mới làm từ WSL2 trên chính laptop, chưa quét từ máy khác cùng Wi-Fi. Ba mục ở mức thiết kế: riêng tư, firmware không OTA, bảo vệ vật lý. Cloud và app di động không áp dụng.\nCòn hở, đã ghi: editor của Velxio chỉ mở loopback và tắt khi không demo (rủi ro 21); không OTA thì vá lỗi phải nạp USB (rủi ro 22); di chúc ketnoi là chuỗi LWT tĩnh của broker.");
}

// =====================================================================================
// 14. Kết quả thử tấn công
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p2);
  nhan(s, "PHẦN 2 · MQTT + BẢO MẬT", P2, "TV2");
  tieuDe(s, "Thử tấn công thật: cửa từ chối cả ba lệnh");
  chu(
    s,
    "Tài khoản ke-tan-cong (chỉ bật khi demo) đọc được trạng thái, ghi được lệnh, nhưng không có khóa K_cua.",
    {
      x: 0.5,
      y: 1.42,
      w: 4.3,
      h: 0.55,
      fontSize: 14,
      color: C.text2,
      margin: 0,
    },
  );
  const ca = [
    ["(c1) Lệnh tự chế kiểu v1", "sai_dinh_dang"],
    ["(b) Phát lại lệnh mở thật", "nonce_cu"],
    ["(c2) Sửa 1 ký tự chữ ký", "ky_sai"],
    ["(a) Nối broker không mật khẩu", "CONNACK 5"],
  ];
  ca.forEach(([ten, kq], i) => {
    const y = 2.08 + i * 0.66;
    chu(s, ten, {
      x: 0.5,
      y,
      w: 2.6,
      h: 0.56,
      fontSize: 14,
      bold: true,
      margin: 0,
      valign: "middle",
    });
    s.addText(kq, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: 3.15,
      y: y + 0.08,
      w: 1.65,
      h: 0.4,
      fill: { color: DO },
      line: { color: DO, width: 0.5 },
      fontFace: MONO,
      fontSize: 13,
      bold: true,
      color: C.background1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
    });
  });
  chu(s, "Cửa vẫn khóa · server ghi 6 cảnh báo", {
    x: 0.5,
    y: 4.76,
    w: 4.3,
    h: 0.32,
    fontSize: 14,
    bold: true,
    color: P2,
    margin: 0,
    valign: "middle",
  });
  anh(s, path.join(ANH_CAT, "bao-mat-tu-choi.png"), {
    x: 5.1,
    y: 1.47,
    w: 4.4,
    h: 2.2,
    khung: "sang",
    alt: "Trang Bảo mật: phản hồi từ chối của thiết bị gồm ky_sai, nonce_cu, sai_dinh_dang",
  });
  chu(
    s,
    "Trang Bảo mật: các phản hồi từ chối có chữ ký đúng của thiết bị trước lệnh giả",
    {
      x: 5.05,
      y: 3.72,
      w: 4.45,
      h: 0.46,
      fontSize: 12,
      color: C.text2,
      margin: 0,
    },
  );
  chu(
    s,
    [
      r("PT1–PT17", { fontSize: 20, bold: true, color: P2, breakLine: true }),
      r("17 phép thử bảo mật chạy thật (gồm ký v2.4, 2FA, VPS HTTPS); PT3 một phần", {
        fontSize: 13,
        color: C.text1,
      }),
    ],
    {
      x: 5.05,
      y: 4.3,
      w: 4.45,
      h: 0.78,
      margin: 0,
      valign: "middle",
    },
  );
  s.addNotes("[TV2 — 40 giây]\nNói: Đây là kết quả chạy thật trên firmware bản nộp, dùng tài khoản ke-tan-cong. Lệnh tự chế bị sai_dinh_dang, phát lại lệnh mở thật bị nonce_cu, sửa một ký tự chữ ký bị ky_sai; nối broker không mật khẩu bị CONNACK 5. Cửa không mở lần nào, server ghi 6 cảnh báo. Mười bốn phép thử bảo mật chạy thật, kể cả thu hồi thiết bị trên web, broker giả với chính firmware bản nộp (bị từ chối, không lộ mật khẩu) và bắt gói lưu lượng thật của firmware (chỉ thấy TLS); riêng PT3 mới quét nmap từ máy ảo WSL2 trên chính laptop, chưa từ máy khác cùng Wi-Fi, nên chỉ tính một phần. Phần demo sẽ chạy lại đúng cảnh này. Em mời TV3.\nẢnh: tab Bảo mật lúc đó; chữ ký của chính các phản hồi từ chối đều đúng, chứng tỏ là cửa thật trả lời.");
}

// =====================================================================================
// 15. Web app
// =====================================================================================
pres.addSection({ title: PHAN.p3 });
{
  const s = trangMoi("NOI_DUNG", PHAN.p3);
  nhan(s, "PHẦN 3 · WEB APP", P3, "TV3");
  tieuDe(s, "Web app chuẩn Home Assistant, không giữ khóa");
  // Hai vùng phóng to của trang Cửa (thẻ Cửa chính, đầu Hoạt động gần đây) để chữ rõ khi chiếu
  anh(s, path.join(ANH_CAT, "o-cua-chinh.png"), {
    x: 0.55,
    y: 1.47,
    w: 2.95,
    h: 2.95,
    khung: "sang",
    canh: "trai",
    alt: "Thẻ Cửa chính: trực tuyến, đã khóa, nút Mở cửa, firmware nop-2.4, công tắc 2 lớp",
  });
  anh(s, path.join(ANH_CAT, "nhat-ky-dau.png"), {
    x: 3.62,
    y: 1.47,
    w: 3.45,
    h: 2.95,
    khung: "sang",
    canh: "trai",
    alt: "Khung Hoạt động gần đây: bộ lọc, tìm kiếm, các lần mở từ xa và quẹt thẻ",
  });
  chu(s, "Rail 4 mục + Cài đặt (8 route)", {
    x: 7.25,
    y: 1.42,
    w: 2.25,
    h: 0.32,
    fontSize: 13.5,
    bold: true,
    color: P3,
    margin: 0,
    valign: "middle",
  });
  [
    ["Cửa", "điều khiển, nhật ký trực tiếp"],
    ["Mô phỏng", "Velxio chia đôi & thiết bị giả"],
    ["Thẻ & Người", "danh bạ, ghi thẻ / vân tay"],
    ["Bảo mật", "6 lớp bảo vệ & thống kê SQL"],
    ["Cài đặt", "2FA TOTP, VPS HTTPS, thu hồi"],
  ].forEach(([ten, mo], i) => {
    const y = 1.84 + i * 0.52;
    tron(s, 7.25, y + 0.04, 0.28, i + 1, P3, 12);
    chu(s, [r(ten + "\n", { bold: true, fontSize: 13.5 }), r(mo, { fontSize: 11.5, color: C.text2 })], {
      x: 7.6,
      y,
      w: 1.92,
      h: 0.48,
      margin: 0,
      valign: "middle",
    });
  });
  s.addText(
    "Trình duyệt chỉ nói với server (POST /api/lenh + SSE) · demo 1 máy offline hoặc VPS https://khoa.thienphuc.tech",
    {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.08,
      x: 0.5,
      y: 4.58,
      w: 9.0,
      h: 0.5,
      fill: { color: P3, transparency: 88 },
      line: { color: P3, width: 0.75 },
      fontSize: 13,
      bold: true,
      color: C.text1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
      objectName: "thong-diep-web",
    },
  );
  s.addNotes("[TV3 — 30 giây]\nNói: Giao diện dựng lại theo phong cách Home Assistant Lovelace Sections, gọn vào 4 mục chính cộng Cài đặt ở chân rail nhưng vẫn giữ đủ 8 đường trang. Ảnh là hai vùng của trang Cửa: thẻ Cửa chính chạy nop-2.4 và khung Hoạt động gần đây. Điểm chính: trình duyệt chỉ nói với server — lệnh qua POST /api/lenh để server ký, dữ liệu về bằng SSE; trình duyệt không cầm mật khẩu MQTT hay khóa HMAC. Chạy demo tại lớp thì 1 máy offline, còn khi đi xa mở được trên VPS riêng https://khoa.thienphuc.tech.\nNếu bị hỏi: SSE thay WebSocket vì dòng dữ liệu chỉ một chiều server → trình duyệt; chế độ VPS dùng cùng mã chạy độc lập sau Nginx HTTPS (phan-cong.md câu 13, 25).");
}

// =====================================================================================
// 16. Đăng nhập và lớp gác
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p3);
  nhan(s, "PHẦN 3 · WEB APP", P3, "TV3");
  tieuDe(s, "Đăng nhập 2FA TOTP và lớp gác API");
  anh(s, path.join(ANH_CAT, "dang-nhap.png"), {
    x: 0.55,
    y: 1.47,
    w: 3.3,
    h: 3.56,
    khung: "sang",
    alt: "Màn đăng nhập Home Assistant: tài khoản Quản trị hoặc Chỉ xem, ô mật khẩu trống",
  });
  const luat = [
    [
      "Mật khẩu scrypt + 2FA TOTP",
      "tạo lần đầu (≥ 10 ký tự), hỗ trợ 2FA RFC 6238 (QR nội bộ, chống dùng lại mã)",
    ],
    [
      "Sai 5 lần → khóa 5 phút",
      "trả 429; sau Nginx VPS khóa theo từng IP nguồn (HT21, PT17)",
    ],
    [
      "Lớp gác /api + HTTPS VPS",
      "kiểm Host, Origin (loopback hoặc origin_tu_xa HTTPS), X-Khoa-Cua, cookie Secure",
    ],
    ["Hai vai trò + nhật ký xóa", "tài khoản xem gửi lệnh → 403; xóa lịch sử ghi vết bao_mat (HT22)"],
  ];
  luat.forEach(([ten, mo], i) => {
    const y = 1.42 + i * 0.92;
    tron(s, 4.2, y + 0.02, 0.42, i + 1, P3, 14);
    chu(s, ten, {
      x: 4.78,
      y,
      w: 4.72,
      h: 0.32,
      fontSize: 15,
      bold: true,
      margin: 0,
      valign: "middle",
    });
    chu(s, mo, {
      x: 4.78,
      y: y + 0.33,
      w: 4.72,
      h: 0.52,
      fontSize: 14,
      color: C.text2,
      margin: 0,
    });
  });
  s.addNotes("[TV3 — 30 giây]\nNói: Đăng nhập không có mật khẩu mặc định: tạo ở lần chạy đầu, lưu băm scrypt. Sai 5 lần thì khóa 5 phút — đã thử, mật khẩu đúng cũng bị chặn. Lớp gác trước mọi API kiểm Host, Origin và một header riêng, chặn CSRF. Có hai vai trò; tài khoản chỉ xem gửi lệnh bị 403.\nThêm: cookie HttpOnly, SameSite=Strict; server chỉ nghe localhost; SQL tham số hóa chống SQLi; 5 kiểu gọi sai đều 401/403 (phan-cong.md câu 15).");
}

// =====================================================================================
// 17. Thống kê và phân tích
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p3);
  nhan(s, "PHẦN 3 · WEB APP", P3, "TV3");
  tieuDe(s, "Thống kê và phân tích bằng SQL thật");
  // Phóng to riêng biểu đồ lượt mở theo giờ (thay cho cả tab), câu SQL viết đủ dòng ở cỡ 12
  const o = anh(s, path.join(ANH_CAT, "thong-ke-gio.png"), {
    x: 0.55,
    y: 1.47,
    w: 5.6,
    h: 2.2,
    khung: "sang",
    canh: "trai",
    alt: "Biểu đồ lượt mở theo giờ trong ngày của cửa mẫu cua-mau, dữ liệu mô phỏng",
  });
  chu(s, "Dữ liệu MÔ PHỎNG của cửa mẫu cua-mau; xem cả nhà thì bị bỏ", {
    x: 0.5,
    y: o.y + o.h + 0.08,
    w: 5.7,
    h: 0.3,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  chu(s, "Phân tích tự động (luật cố định)", {
    x: 6.45,
    y: 1.42,
    w: 3.05,
    h: 0.34,
    fontSize: 14,
    bold: true,
    color: P3,
    margin: 0,
    valign: "middle",
  });
  chu(
    s,
    ["giờ cao điểm", "tỉ lệ từ chối", "thẻ lạ thử nhiều lần", "mở ngoài giờ 23 h – 5 h", "thời gian online từng cửa", "xuất CSV (có BOM)"].map(
      (t, i, a) => r(t, { bullet: true, breakLine: i < a.length - 1, paraSpaceAfter: 3 }),
    ),
    { x: 6.45, y: 1.82, w: 3.05, h: 2.1, fontSize: 14, color: C.text1, margin: 0 },
  );
  s.addShape(S.ROUNDED_RECTANGLE, {
    x: 0.5,
    y: 4.08,
    w: 9.0,
    h: 1.0,
    rectRadius: 0.06,
    fill: { color: C.text1 },
    line: { color: C.text1, width: 0.5 },
    objectName: "khung-sql",
  });
  chu(
    s,
    [
      r("WITH su AS (SELECT *, COALESCE(t, nhan_luc/1000) AS ts FROM tin", { breakLine: true }),
      r("  WHERE nha = :nha AND kenh = 'nhatky' AND (mo_phong = 0 OR :mo_phong = 1))", { breakLine: true }),
      r("SELECT strftime('%H', ts, 'unixepoch', '+7 hours') AS gio, COUNT(*)", { breakLine: true }),
      r("FROM su WHERE su_kien = 'mo' GROUP BY gio;", {}),
    ],
    {
      x: 0.65,
      y: 4.13,
      w: 8.75,
      h: 0.9,
      fontFace: MONO,
      fontSize: 12,
      color: C.background1,
      margin: 0,
      valign: "middle",
    },
  );
  s.addNotes("[TV3 — 35 giây]\nNói: Mọi con số tính bằng câu SQL thật trên SQLite; ở dưới là biểu thức CTE của server (rút gọn, bỏ điều kiện khoảng ngày): chỉ đếm kênh nhatky, lấy giờ thiết bị t nếu có, và chỉ tính dữ liệu mô phỏng khi tham số :mo_phong = 1 — như khi xem riêng cửa mẫu trên ảnh; xem cả nhà thì dữ liệu mô phỏng bị bỏ. Phần phân tích là luật cố định: giờ cao điểm, tỉ lệ từ chối, thẻ lạ thử nhiều lần, mở ngoài giờ, thời gian online. Xuất được CSV mở bằng Excel. Ảnh trên slide là dữ liệu mô phỏng, app gắn nhãn và không trộn với dữ liệu thật.\nThêm: cửa mẫu cua-mau có 295 sự kiện do script sinh; CSV của buổi kiểm thử 890 dòng, có BOM (phan-cong.md câu 14, 20).");
}

// =====================================================================================
// 18. Quản lý thẻ và vân tay
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.p3);
  nhan(s, "PHẦN 3 · WEB APP", P3, "TV3");
  tieuDe(s, "Quản lý thẻ, vân tay bằng lệnh có ký");
  const o = anh(s, path.join(ANH_CAT, "nguoi-dung.png"), {
    x: 0.55,
    y: 1.47,
    w: 4.6,
    h: 2.75,
    khung: "sang",
    canh: "trai",
    alt: "Trang Thẻ và Người dùng: quản lý thẻ RFID, vân tay, chế độ 2 lớp trên thiết bị",
  });
  const lenh = [
    "them_the",
    "xoa_the",
    "dk_van_tay",
    "xoa_van_tay",
    "che_do_2_lop",
  ];
  let x = 0.5;
  let y = o.y + o.h + 0.17;
  lenh.forEach((t) => {
    const w = 0.24 + t.length * 0.1;
    if (x + w > 5.2) {
      x = 0.5;
      y += 0.42;
    }
    s.addText(t, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.05,
      x,
      y,
      w,
      h: 0.32,
      fill: { color: P3, transparency: 85 },
      line: { color: P3, width: 0.75 },
      fontFace: MONO,
      fontSize: 12,
      bold: true,
      color: C.text1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
    });
    x += w + 0.1;
  });
  chu(s, "Thêm thẻ từ xa", {
    x: 5.55,
    y: 1.42,
    w: 3.95,
    h: 0.34,
    fontSize: 15,
    bold: true,
    color: P3,
    margin: 0,
    valign: "middle",
  });
  const buoc = [
    "Quản trị bấm Thêm thẻ trên web",
    "Server ký lệnh them_the (HMAC + nonce)",
    "ESP32 kiểm 10 bước, lưu NVS, trả da_them_the",
    "Tên người lưu ở server, không xuống thiết bị",
  ];
  s.addShape(S.LINE, {
    x: 5.76,
    y: 2.05,
    w: 0,
    h: 3 * 0.68,
    line: { color: P3, width: 1.5, transparency: 50 },
  });
  buoc.forEach((t, i) => {
    const yy = 1.85 + i * 0.68;
    tron(s, 5.55, yy, 0.42, i + 1, P3, 14);
    chu(s, t, {
      x: 6.1,
      y: yy - 0.07,
      w: 3.4,
      h: 0.58,
      fontSize: 14,
      margin: 0,
      valign: "middle",
    });
  });
  chu(s, "Đã thử (HT14): xóa thẻ → bị từ chối; thêm lại → mở được", {
    x: 5.55,
    y: 4.6,
    w: 3.95,
    h: 0.48,
    fontSize: 13,
    bold: true,
    color: P2,
    margin: 0,
    valign: "middle",
  });
  s.addNotes("[TV3 — 30 giây]\nNói: Quản lý thẻ và vân tay trên thiết bị đều là lệnh có ký: thêm, xóa thẻ; đăng ký, xóa vân tay; bật tắt 2 lớp. Ví dụ thêm thẻ: server ký them_the, ESP32 kiểm 10 bước rồi lưu NVS. Tên người chỉ lưu ở server, không xuống thiết bị. Đã thử: xóa thẻ thì quẹt bị từ chối, thêm lại thì mở được.\nThêm: đăng ký vân tay từ xa không chặn vòng lặp cửa, người cần đặt ngón 2 lần trong 30 s; thất bại thì nhật ký báo tu_choi cách tu_xa.");
}

// =====================================================================================
// 19. Kiểm thử và đo trễ
// =====================================================================================
pres.addSection({ title: PHAN.kt });
{
  const s = trangMoi("NOI_DUNG", PHAN.kt);
  nhan(s, "KIỂM THỬ", C.text1, "TV3");
  tieuDe(s, "Kiểm thử: 44/44 ca hệ thống đạt sau khi sửa");
  const o = [
    [SO_TEST_CHU, "test tự động (npm test)", P2],
    ["45/45", "ca kiểm broker (WSL + Windows)", P2],
    ["56/56", "vector kiểm trong firmware (nop-2.4)", P2],
    ["18/18", "ca đầu-cuối firmware trên Velxio", P2],
    ["22/22", "lần nối TLS từ ESP32 trên Velxio", P2],
    ["44/44", "ca hệ thống HT01–HT28 qua server thật", P2],
  ];
  o.forEach(([so, mo, mau], i) => {
    const x = 0.5 + (i % 3) * 1.58;
    const y = 1.42 + Math.floor(i / 3) * 1.4;
    the(s, x, y, 1.48, 1.28, { ten: "o-so" });
    chu(s, so, {
      x: x + 0.06,
      y: y + 0.1,
      w: 1.36,
      h: 0.45,
      fontSize: 22,
      bold: true,
      color: mau,
      margin: 0,
      align: "center",
      valign: "middle",
    });
    chu(s, mo, {
      x: x + 0.1,
      y: y + 0.58,
      w: 1.32,
      h: 0.66,
      fontSize: 12,
      color: C.text2,
      margin: 0,
      align: "center",
    });
  });
  chu(
    s,
    [
      r("2 lỗi thật ở lần chạy đầu, đã sửa: ", { bold: true, color: C.text1 }),
      r(
        "HT18 mất tin khi rớt mạng ngắn (firmware nay gửi lại tin của khoảng mù); HT27 đếm ngược sai vì đồng hồ Velxio chậm",
        { color: C.text2 },
      ),
    ],
    { x: 0.5, y: 4.3, w: 4.65, h: 0.78, fontSize: 13, margin: 0 },
  );
  s.addChart(
    pres.charts.BAR,
    [
      {
        name: "Trung vị",
        labels: ["Firmware trên Velxio", "Thiết bị giả TS"],
        values: [152.5, 99.2],
      },
      {
        name: "p95",
        labels: ["Firmware trên Velxio", "Thiết bị giả TS"],
        values: [188.4, 112.1],
      },
    ],
    {
      x: 5.35,
      y: 1.42,
      w: 4.15,
      h: 3.1,
      barDir: "bar",
      barGrouping: "clustered",
      catAxisOrientation: "maxMin",
      chartColors: [HEX.accent4, HEX.accent1],
      showTitle: true,
      title: "Bấm Mở → phản hồi có ký (ms, n = 20)",
      titleFontSize: 13,
      titleColor: HEX.dk1,
      titleFontFace: "Arial",
      showValue: true,
      dataLabelPosition: "outEnd",
      dataLabelFontSize: 12,
      dataLabelColor: HEX.dk1,
      dataLabelFontFace: "Arial",
      dataLabelFormatCode: "0.0",
      catAxisLabelFontSize: 12,
      catAxisLabelColor: HEX.dk1,
      catAxisLabelFontFace: "Arial",
      valAxisHidden: true,
      valAxisMinVal: 0,
      valAxisMaxVal: 240,
      valGridLine: { style: "none" },
      catGridLine: { style: "none" },
      showLegend: true,
      legendPos: "b",
      legendFontSize: 12,
      legendFontFace: "Arial",
      legendColor: HEX.dk1,
      barGapWidthPct: 50,
    },
  );
  chu(s, "Velxio không mô phỏng tần số CPU: số trên mạch thật sẽ đo lại", {
    x: 5.35,
    y: 4.6,
    w: 4.15,
    h: 0.46,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  s.addNotes(`[TV3 — 45 giây]\nNói: Kiểm thử nhiều tầng: ${SO_TEST.tong} test tự động, 45 ca broker, 56 vector (gồm ký dữ liệu đi lên v2.4 trên nop-2.4) và 18 ca đầu-cuối trên firmware, 22 lần nối TLS. Cả hệ thống 44 ca đi qua server thật, đạt cả 44 sau khi sửa. Lần chạy đầu có hai lỗi thật: mất tin khi rớt mạng ngắn — firmware nay giữ bản sao các tin vừa gửi và gửi lại sau khi nối lại, chạy lại 3/3 lần không mất tin; và đếm ngược sai do đồng hồ Velxio chậm — giao diện nay tính theo lúc server nhận. Bấm Mở tới lúc có phản hồi ký đúng: trung vị 152,5 ms trên Velxio, 99,2 ms với thiết bị giả. Sau đây là phần demo.\nNếu bị hỏi: HT18 — trước khi sửa, sự kiện xảy ra lúc firmware chưa biết mình rớt mạng (tới ≈ 60 s, khoảng 2 lần keepalive) thì mất vì PubSubClient chỉ gửi QoS 0; sau khi sửa, quá 16 tin trong khoảng mù thì tin cũ nhất vẫn mất và server báo đúng chỗ thiếu nhờ stt (HT28); số đo trên Velxio không đại diện mạch thật; trình duyệt → server chỉ 5–8 ms (phan-cong.md câu 17–19).`);
}

// =====================================================================================
// 20. Demo
// =====================================================================================
{
  const s = trangMoi("NOI_DUNG", PHAN.kt);
  nhan(s, "DEMO", C.text1, "cả nhóm");
  tieuDe(s, "Demo 7 phút: 6 cảnh, đã tập bằng máy");
  const o = anh(s, path.join(ANH_CAT, "o-cua-dang-mo.png"), {
    x: 0.55,
    y: 1.47,
    w: 4.4,
    h: 2.48,
    khung: "sang",
    canh: "trai",
    alt: "Thẻ Cửa chính trên web ngay sau lệnh mở có ký: Đang mở, Mở cửa: Đã mở cửa",
  });
  chu(s, "Thẻ Cửa chính ngay sau lệnh mở có ký (02/12, nop-2.4)", {
    x: 0.5,
    y: o.y + o.h + 0.1,
    w: 4.5,
    h: 0.28,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  s.addText(
    [
      r("Dự phòng: ", { bold: true }),
      r(
        "thiết bị giả cua-gia; slide 14 → 17 → 19, ảnh bao-cao/anh/ (chưa có video)",
      ),
    ],
    {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: 0.5,
      y: 4.42,
      w: 4.5,
      h: 0.66,
      fill: { color: C.background2 },
      line: { color: C.background2, width: 0.5 },
      fontSize: 13,
      color: C.text1,
      valign: "middle",
      margin: [9, 9, 0, 0],
      lang: VI,
    },
  );
  const canh = [
    ["0:00", "Giới thiệu màn hình", "online, đang khóa, 1 thẻ đã lưu"],
    ["0:20", "1 · Mở tại chỗ", "thẻ, vân tay, Exit; web < 0,2 s"],
    ["1:10", "2 · Sai 5 lần → khóa tạm", "Exit vẫn mở; hủy khóa từ web"],
    ["2:00", "3 · Mở từ web", "phản hồi có ký sau 156–178 ms"],
    ["2:40", "4 · Tấn công mô hình B", "sai_dinh_dang · nonce_cu · ky_sai"],
    ["3:40", "5 · Rớt mạng → gửi bù", "offline 30–47 s; online lại 6–14 s"],
    ["5:40", "6 · Thống kê, xuất CSV", "SQL thật trên SQLite; hết 6:40"],
  ];
  const yDau = 1.42;
  const buoc = 0.52;
  s.addShape(S.LINE, {
    x: 5.98,
    y: yDau + 0.12,
    w: 0,
    h: buoc * 6,
    line: { color: DONG, width: 1.5, transparency: 40 },
  });
  canh.forEach(([gio, ten, mo], i) => {
    const y = yDau + i * buoc;
    chu(s, gio, {
      x: 5.2,
      y,
      w: 0.6,
      h: 0.26,
      fontFace: MONO,
      fontSize: 13,
      bold: true,
      color: DONG,
      margin: 0,
      valign: "middle",
    });
    s.addShape(S.OVAL, {
      x: 5.91,
      y: y + 0.06,
      w: 0.14,
      h: 0.14,
      fill: { color: DONG },
      line: { color: C.background1, width: 1 },
    });
    chu(s, ten, {
      x: 6.18,
      y: y - 0.01,
      w: 3.32,
      h: 0.26,
      fontSize: 13.5,
      bold: true,
      margin: 0,
      valign: "middle",
    });
    chu(s, mo, {
      x: 6.18,
      y: y + 0.24,
      w: 3.32,
      h: 0.25,
      fontSize: 12,
      color: C.text2,
      margin: 0,
      valign: "middle",
    });
  });
  s.addNotes("[Cả nhóm — 7 phút. Để slide này trên màn hình trong lúc chuyển sang cửa sổ app (Alt+Tab).]\nTV1 — cảnh 0, 1: giới thiệu màn hình chia đôi; bấm DAT THE 2 (thẻ đúng), NGON 1 (vân tay đúng), EXIT; web thấy sự kiện chưa tới 0,2 s.\nTV1 + TV3 — cảnh 2: NGON 2 năm lần → khóa tạm 30 s; đếm ngược trên web và trên màn TFT khớp nhau (HT27 đã sửa); thẻ đúng bị từ chối, Exit vẫn mở; TV3 bấm Hủy khóa tạm trong 30 s (lỡ hạn thì khóa tự hết, bậc khóa giữ 1).\nTV3 + TV2 — cảnh 3: TV2 đã chạy sẵn script kẻ tấn công với --sau 25 (để tấn công rơi vào cảnh 4); TV3 bấm Mở, dừng nửa giây, bấm lần nữa; phản hồi có ký sau ≈ 150–180 ms.\nTV2 — cảnh 4: TV2 bấm tab Bảo mật (3 dòng từ chối mới nhất nằm trên cùng); script tự gửi lệnh tự chế, phát lại, sửa chữ ký → sai_dinh_dang, nonce_cu, ky_sai; nối broker không mật khẩu bị từ chối; cuối cảnh ngắt mạng Velxio.\nTV2 + TV1 — cảnh 5: quay lại Mô phỏng → Demo chia đôi; chờ web báo offline (30–47 s); TFT đổi MQTT → WIFI muộn hơn web tới ≈ 15 s (45–61 s), chỉ quẹt thẻ khi TFT đã đổi; TV2 nối mạng lại ngay sau khi TV1 quẹt, đừng để quá 1,5 phút; cửa online lại sau 6–14 s (lâu khi lần bắt tay TLS bắt đầu lúc mạng còn đứt: phải chờ nó hỏng rồi thử lại) và gửi bù với giờ gốc.\nTV3 — cảnh 6: tab Thống kê, mở câu SQL hoặc xuất CSV.\nTrước giờ demo (kich-ban-demo.md T−10): tạo zip Velxio mới (từ 13/10; zip cũ làm NGON 1, NGON 2 không ăn và SPICE sập — đã sửa ở vòng sửa 3) và bấm thử đủ 5 nút, mỗi nút phải ra một dòng nhật ký; bấm chuột, nhấn rõ khoảng 0,1 s. Ở 1024×768 Velxio có hai thẻ: thẻ Code → Stop → Run → thẻ Circuit để bấm nút; ô code để ở đầu tệp. Run lại sát giờ (slide 19 hoặc đầu cảnh 0) cho giờ nhật ký khớp đồng hồ: chờ online 13–18 s, kiểm nhãn SPICE 28 nets, thêm lại thẻ DAT THE 1 → DAT THE 2. Bố cục Demo: nhật ký cua-chinh nằm ngay dưới ô cửa, đã lọc sẵn. SPICE sập (nhãn SPICE 0 nets, mọi nút chết): Stop → Run không cứu được; trước demo thì Tải lại Velxio → Import lại zip → Run → thêm lại thẻ, khoảng 1 phút. Sập hay hỏng giữa demo thì chuyển ngay sang thiết bị giả cua-gia (bấm cua-gia ở hàng Cửa), hoặc chiếu slide 14 → 17 → 19 và ảnh bao-cao/anh/ (chưa có video quay sẵn). Chi tiết: bao-cao/kich-ban-demo.md.");
}

// =====================================================================================
// 21. Hạn chế và hướng phát triển
// =====================================================================================
pres.addSection({ title: PHAN.ket });
{
  const s = trangMoi("NOI_DUNG", PHAN.ket);
  nhan(s, "KẾT LUẬN", C.text1, "TV3");
  tieuDe(s, "Hạn chế và hướng phát triển");
  chu(s, "Còn hạn chế (đã ghi, có bằng chứng)", {
    x: 0.5,
    y: 1.42,
    w: 4.25,
    h: 0.34,
    fontSize: 15,
    bold: true,
    color: DO,
    margin: 0,
    valign: "middle",
  });
  chu(s, "Hướng phát triển", {
    x: 5.25,
    y: 1.42,
    w: 4.25,
    h: 0.34,
    fontSize: 15,
    bold: true,
    color: P2,
    margin: 0,
    valign: "middle",
  });
  const hang = [
    [
      "Chưa có mạch thật; PCB, hộp mới là bản vẽ",
      "Lắp mạch, đo; vẽ lại trong KiCad, gia công",
    ],
    [
      "Quét cổng mới từ WSL2 (OWASP I3 một phần)",
      "Quét nmap từ máy khác cùng Wi-Fi; mở 8883 VPS",
    ],
    [
      "Editor Velxio không xác thực (chỉ loopback)",
      "Tắt Velxio khi không demo",
    ],
    ["UID thẻ Mifare chép được", "Thẻ DESFire EV2/EV3 có xác thực AES"],
    [
      "Flash không mã hóa, không có OTA",
      "Flash encryption + Secure Boot; OTA có ký",
    ],
    [
      "Demo chưa tập với người thật, chưa có video",
      "Tập 2 lần, quay video dự phòng 6 cảnh",
    ],
  ];
  hang.forEach(([a, b], i) => {
    const y = 1.88 + i * 0.535;
    s.addText(a, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: 0.5,
      y,
      w: 4.25,
      h: 0.47,
      fill: { color: DO, transparency: 90 },
      line: { color: DO, width: 0.5, transparency: 50 },
      fontSize: 14,
      color: C.text1,
      valign: "middle",
      margin: [9, 6, 0, 0],
      lang: VI,
    });
    s.addShape(S.RIGHT_ARROW, {
      x: 4.84,
      y: y + 0.12,
      w: 0.32,
      h: 0.23,
      fill: { color: C.text2 },
      line: { color: C.text2, width: 0.5 },
    });
    s.addText(b, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.06,
      x: 5.25,
      y,
      w: 4.25,
      h: 0.47,
      fill: { color: P2, transparency: 90 },
      line: { color: P2, width: 0.5, transparency: 50 },
      fontSize: 14,
      color: C.text1,
      valign: "middle",
      margin: [9, 6, 0, 0],
      lang: VI,
    });
  });
  s.addNotes("[TV3 — 45 giây]\nNói: Nhóm nói thẳng những gì chưa làm: chưa nạp mạch thật vì linh kiện chưa về — sơ đồ nguyên lý, PCB và hộp mới là bản vẽ sơ bộ; quét cổng laptop mới làm từ WSL2 (OWASP I3 một phần), còn trên VPS cần mở cổng 8883 ở tường lửa cloud khi gắn ESP32 thật; rủi ro phần cứng — UID thẻ Mifare chép được, flash chưa mã hóa; và demo chưa tập với cả nhóm, chưa có video. Các nhược điểm phần mềm trước đây đã được đóng gọn: tin đi lên nay đã ký HMAC-SHA256 hai chiều (v2.4, OWASP I4 đạt), thêm 2FA TOTP, ghi vết xóa lịch sử, và đã triển khai bản từ xa HTTPS trên VPS riêng khoa.thienphuc.tech.\nĐủ 23 rủi ro (6 rủi ro đã đóng): bao-mat/README.md mục 8.");
}

// =====================================================================================
// 22. Cảm ơn — hỏi đáp
// =====================================================================================
{
  const s = trangMoi("KET", PHAN.ket);
  tieuDe(s, "Cảm ơn thầy và các bạn");
  chu(s, "Mời hội đồng đặt câu hỏi", {
    x: 0.6,
    y: 1.75,
    w: 8.8,
    h: 0.5,
    fontSize: 20,
    color: C.accent6,
    margin: 0,
  });
  const o = [
    ["2 lớp · v2.4", "TLS + ACL, ký HMAC hai chiều + nonce, 2FA TOTP"],
    ["44/44 · 56/56", "ca hệ thống và vector tukiem đạt; chạy offline & VPS HTTPS"],
    ["152,5 ms", "trung vị bấm Mở → phản hồi có ký (n = 20, Velxio)"],
  ];
  o.forEach(([lon, nho], i) => {
    const x = 0.6 + i * 3.0;
    s.addShape(S.ROUNDED_RECTANGLE, {
      x,
      y: 2.55,
      w: 2.8,
      h: 1.6,
      rectRadius: 0.08,
      fill: { color: C.background1, transparency: 92 },
      line: { color: C.accent6, width: 0.75, transparency: 40 },
    });
    chu(s, lon, {
      x: x + 0.15,
      y: 2.68,
      w: 2.5,
      h: 0.6,
      fontSize: 30,
      bold: true,
      color: C.accent6,
      margin: 0,
      valign: "middle",
    });
    chu(s, nho, {
      x: x + 0.15,
      y: 3.32,
      w: 2.5,
      h: 0.75,
      fontSize: 13,
      color: C.background1,
      transparency: 15,
      margin: 0,
    });
  });
  chu(
    s,
    "Bằng chứng: khoa-cua/bao-mat/bang-chung/   ·   Tài liệu và kịch bản demo: khoa-cua/bao-cao/",
    {
      x: 0.6,
      y: 4.65,
      w: 8.8,
      h: 0.3,
      fontSize: 12,
      color: C.background1,
      transparency: 40,
      margin: 0,
    },
  );
  s.addNotes("[TV3 — 10 giây, rồi cả nhóm trả lời]\nNói: Em xin cảm ơn thầy và các bạn đã lắng nghe. Nhóm mời hội đồng đặt câu hỏi.\nChia câu: thiết bị, phần cứng, nguồn, firmware → TV1; MQTT, TLS, HMAC, nonce, tấn công, OWASP → TV2; web, đăng nhập, SQL, thống kê, kiểm thử → TV3. Gợi ý trả lời: bao-cao/phan-cong.md mục 4. Không biết thì nói thẳng phần đó nhóm chưa làm và nêu hướng làm.");
}

// ---------- Ghi file + đặt màu theme ----------
async function datTheme(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const ten = "ppt/theme/theme1.xml";
  const xml = await zip.file(ten).async("string");
  const O = [
    "dk1",
    "lt1",
    "dk2",
    "lt2",
    "accent1",
    "accent2",
    "accent3",
    "accent4",
    "accent5",
    "accent6",
    "hlink",
    "folHlink",
  ];
  const bang =
    `<a:clrScheme name="${THEME.name}">` +
    O.map((k) => `<a:${k}><a:srgbClr val="${THEME.colors[k]}"/></a:${k}>`).join(
      "",
    ) +
    "</a:clrScheme>";
  const moi = xml
    .replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, () => bang)
    .replace(
      /(<a:(?:theme|fontScheme)\b[^>]*?\bname=")[^"]*"/g,
      (_, dau) => `${dau}${THEME.name}"`,
    );
  if (!moi.includes(bang))
    throw new Error("Không tìm thấy <a:clrScheme> trong theme1.xml");
  zip.file(ten, moi);
  for (const n of Object.keys(zip.files)) {
    if (!n.endsWith(".xml")) continue;
    const sai = (await zip.file(n).async("string")).match(
      /<a:srgbClr val="((?![0-9A-Fa-f]{6}")[^"]*)"/,
    );
    if (sai)
      throw new Error(
        `${n}: <a:srgbClr val="${sai[1]}"> không phải mã hex — màu theme đưa vào tùy chọn chỉ nhận hex`,
      );
  }
  fs.writeFileSync(
    file,
    await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }),
  );
}

(async () => {
  await pres.writeFile({ fileName: RA });
  await datTheme(RA);
  console.log("Đã ghi", RA);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
