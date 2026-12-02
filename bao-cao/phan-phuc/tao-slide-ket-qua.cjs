// Sinh phan-phuc/Ket-qua-dat-duoc.pptx: 5 slide phần "Kết quả đạt được" (khoảng 3 phút), có ghi chú người nói.
// Theme, khung và font giống hệt slide/tao-slide.cjs để ghép vào bộ slide chung không lệch màu.
// Chạy: node khoa-cua/bao-cao/phan-phuc/tao-slide-ket-qua.cjs   (dùng node_modules của bao-cao/slide)
// Số liệu lấy từ phan-phuc/Ket-qua-dat-duoc.md (nguồn gốc: bao-cao/bang-test.md, do-tre.md, bao-mat/bang-chung/).
"use strict";
const fs = require("fs");
const path = require("path");
const NM = path.join(__dirname, "..", "slide", "node_modules");
const pptxgen = require(path.join(NM, "pptxgenjs"));
const JSZip = require(path.join(NM, "jszip"));

const RA = path.join(__dirname, "Ket-qua-dat-duoc.pptx");
const ANH_VELXIO = path.join(__dirname, "..", "anh", "03-mo-phong.png");
const ANH_TU_CHOI = path.join(
  __dirname,
  "..",
  "slide",
  "anh-cat",
  "bao-mat-tu-choi.png",
);
const SO_TEST = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "..", "word", "so-lieu-test.json"),
    "utf8",
  ),
);

// ---------- Theme: chép nguyên từ slide/tao-slide.cjs ----------
const THEME = {
  name: "Khoa cua IT4735",
  headFontFace: "Arial",
  bodyFontFace: "Arial",
  colors: {
    dk1: "17202E",
    lt1: "FFFFFF",
    dk2: "5B6573",
    lt2: "F1F3F6",
    accent1: "A65A0E", // đồng thau
    accent2: "2B5C9E", // Phần 1 — thiết bị
    accent3: "2E7D46", // Phần 2 — MQTT; cũng là "đạt"
    accent4: "6B3FA0", // Phần 3 — web
    accent5: "C0392B", // đỏ: tấn công, chưa làm
    accent6: "E0A060",
    hlink: "2B5C9E",
    folHlink: "6B3FA0",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 × 5,625 in
pres.author = "Nhóm 3 — IT4735";
pres.title = "Khóa cửa vân tay + RFID — Kết quả đạt được";
pres.theme = {
  headFontFace: THEME.headFontFace,
  bodyFontFace: THEME.bodyFontFace,
};
const C = pres.SchemeColor;
const S = pres.shapes;
const VI = "vi-VN";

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

// ---------- Tiện ích (cùng kiểu slide/tao-slide.cjs) ----------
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
// Ảnh giao diện nền tối: vừa khít ô, giữ tỉ lệ, khung tối có bóng
function anh(s, file, { x, y, w, h, alt }) {
  const [pw, ph] = kichThuocPng(file);
  let ww = w;
  let hh = (w * ph) / pw;
  if (hh > h) {
    hh = h;
    ww = (h * pw) / ph;
  }
  const xx = x + (w - ww) / 2;
  const dem = 0.05;
  s.addShape(S.ROUNDED_RECTANGLE, {
    x: xx - dem,
    y: y - dem,
    w: ww + 2 * dem,
    h: hh + 2 * dem,
    rectRadius: 0.06,
    fill: { color: C.text1 },
    line: { color: C.text1, width: 0.75 },
    shadow: bong(),
    objectName: "khung-anh",
  });
  s.addImage({ path: file, x: xx, y, w: ww, h: hh, altText: alt });
  return { x: xx, y, w: ww, h: hh };
}
function nhan(s) {
  const text = "KẾT QUẢ ĐẠT ĐƯỢC";
  const w = 0.4 + text.length * 0.112;
  s.addText(text, {
    shape: S.ROUNDED_RECTANGLE,
    rectRadius: 0.135,
    x: 0.5,
    y: 0.28,
    w,
    h: 0.27,
    fill: { color: C.accent1 },
    line: { color: C.accent1, width: 0.5 },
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
  chu(s, "Nguyễn Văn Thiên Phúc", {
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
function tron(s, x, y, d, so, mau, co = 16) {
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
function trangMoi(tieuDe) {
  const s = pres.addSlide({
    masterName: "NOI_DUNG",
    sectionTitle: "Kết quả đạt được",
  });
  s.addText(tieuDe, { placeholder: "tieu-de", lang: VI });
  nhan(s);
  return s;
}

const P1 = C.accent2;
const P2 = C.accent3;
const P3 = C.accent4;
const DO = C.accent5;
const DONG = C.accent1;

pres.addSection({ title: "Kết quả đạt được" });

// =====================================================================================
// 1. Phạm vi
// =====================================================================================
{
  const s = trangMoi("Phạm vi: chạy thật và mô phỏng");
  const hang = [
    {
      so: "✓",
      mau: P2,
      dau: "Chạy thật trên laptop",
      noi: "Broker Mosquitto có TLS và ACL (Docker) · Server Node.js + SQLite · Giao diện web React",
    },
    {
      so: "~",
      mau: P1,
      dau: "Chạy trên mô phỏng Velxio",
      noi: "Firmware ESP32 bản nộp nop-2.3 · RC522 và AS608 là chip mô phỏng nhóm tự viết · Thiết bị giả làm cửa thứ hai",
    },
    {
      so: "✗",
      mau: DO,
      dau: "Mới có bản thiết kế",
      noi: "Mạch hàn, PCB, hộp: linh kiện chưa về đủ · Firmware cho mạch thật biên dịch được, chưa nạp lên ESP32",
    },
  ];
  hang.forEach((h, i) => {
    const y = 1.55 + i * 1.18;
    the(s, 0.5, y, 9.0, 1.0, { ten: "hang-pham-vi" });
    tron(s, 0.75, y + 0.22, 0.56, h.so, h.mau, 20);
    chu(s, h.dau, {
      x: 1.55,
      y,
      w: 2.6,
      h: 1.0,
      fontSize: 18,
      bold: true,
      color: h.mau,
      valign: "middle",
    });
    chu(s, h.noi, {
      x: 4.3,
      y,
      w: 5.0,
      h: 1.0,
      fontSize: 14,
      valign: "middle",
    });
  });
  s.addNotes(
    "[Phúc — khoảng 25 giây]\n" +
      "Nói: Em xin trình bày phần kết quả. Trước hết em nói rõ phạm vi. Broker MQTT, server và web chạy thật trên laptop của nhóm. " +
      "Phần thiết bị chạy trên mô phỏng Velxio, trong đó đầu đọc thẻ RC522 và cảm biến vân tay AS608 là chip mô phỏng nhóm tự viết, " +
      "vì linh kiện chưa về đủ. Mạch thật, PCB và hộp hiện mới có bản thiết kế.\n" +
      'Mục đích: nói câu này trước để hội đồng không phải hỏi "có mạch thật chưa".',
  );
}

// =====================================================================================
// 2. Sản phẩm
// =====================================================================================
{
  const s = trangMoi("Sản phẩm: đủ 3 phần, chạy cùng nhau");
  const phan = [
    {
      so: 1,
      mau: P1,
      dau: "Thiết bị ESP32",
      noi: "Mở bằng thẻ, vân tay, nút Exit, lệnh từ xa; sai 5 lần thì khóa tạm",
    },
    {
      so: 2,
      mau: P2,
      dau: "Dịch vụ MQTT",
      noi: "Broker riêng, chỉ mở cổng TLS 8883, mỗi cửa một tài khoản và ACL",
    },
    {
      so: 3,
      mau: P3,
      dau: "Ứng dụng web",
      noi: "8 tab; server ký lệnh thay trình duyệt; nhật ký lưu SQLite",
    },
  ];
  phan.forEach((p, i) => {
    const y = 1.55 + i * 1.2;
    tron(s, 0.5, y + 0.02, 0.44, p.so, p.mau, 16);
    chu(s, p.dau, {
      x: 1.08,
      y,
      w: 2.75,
      h: 0.48,
      fontSize: 16,
      bold: true,
      color: p.mau,
      valign: "middle",
      margin: 0,
    });
    chu(s, p.noi, {
      x: 1.08,
      y: y + 0.46,
      w: 2.75,
      h: 0.7,
      fontSize: 14,
      margin: 0,
    });
  });
  const o = anh(s, ANH_VELXIO, {
    x: 4.15,
    y: 1.6,
    w: 5.35,
    h: 3.1,
    alt: "Firmware bản nộp chạy trên Velxio trong tab Mô phỏng: mạch ESP32 với RC522, AS608, relay, màn TFT hiện DANG MO",
  });
  chu(
    s,
    "Firmware trên Velxio: màn TFT hiện “DANG MO” sau lệnh mở từ xa",
    {
      x: o.x,
      y: o.y + o.h + 0.1,
      w: o.w,
      h: 0.3,
      fontSize: 11,
      color: C.text2,
      margin: 0,
    },
  );
  s.addNotes(
    "[Phúc — khoảng 30 giây]\n" +
      "Nói: Về sản phẩm, nhóm làm đủ ba phần mà môn yêu cầu. Thiết bị mở cửa được bằng thẻ, vân tay, nút Exit bên trong và lệnh từ xa qua web; " +
      "sai 5 lần liên tiếp thì cửa khóa tạm. Broker do nhóm tự dựng, chỉ mở cổng 8883 có TLS, mỗi cửa có tài khoản riêng và bị ACL giới hạn topic. " +
      "Web có 8 tab, trình duyệt không giữ khóa nào, server ký lệnh rồi mới gửi. " +
      "Hình bên phải là firmware đang chạy trên Velxio, màn hình hiện ĐANG MỞ sau một lệnh mở từ xa.\n" +
      "Không giải thích lại vì sao chọn TLS hay HMAC: phần Mô hình và công nghệ đã nói.",
  );
}

// =====================================================================================
// 3. Kiểm thử + lỗi HT18
// =====================================================================================
{
  const s = trangMoi("Kiểm thử: lần chạy cuối đạt hết");
  const so = [
    { gt: "44/44", nhan: "ca đầu-cuối HT01–HT28", mau: P3 },
    { gt: "45/45", nhan: "ca kiểm broker", mau: P2 },
    { gt: `${SO_TEST.dat}/${SO_TEST.tong}`, nhan: "test tự động", mau: DONG },
    { gt: "52/52", nhan: "ca firmware tự kiểm", mau: P1 },
  ];
  so.forEach((v, i) => {
    const x = 0.5 + i * 2.3;
    the(s, x, 1.5, 2.05, 1.2, { ten: "o-so" });
    chu(s, v.gt, {
      x,
      y: 1.58,
      w: 2.05,
      h: 0.62,
      fontSize: 32,
      bold: true,
      color: v.mau,
      align: "center",
      valign: "middle",
      margin: 0,
    });
    chu(s, v.nhan, {
      x,
      y: 2.2,
      w: 2.05,
      h: 0.36,
      fontSize: 12,
      color: C.text2,
      align: "center",
      valign: "middle",
      margin: 0,
    });
  });
  chu(
    s,
    [
      r("Lỗi tìm ra khi kiểm thử (HT18): ", { bold: true }),
      r("rớt mạng ngắn thì mất sự kiện", { color: C.text2 }),
    ],
    {
      x: 0.5,
      y: 2.9,
      w: 9.0,
      h: 0.36,
      fontSize: 16,
      margin: 0,
      valign: "middle",
    },
  );
  const buoc = [
    {
      dau: "Hiện tượng",
      noi: "Mở cửa lúc mạng vừa rớt: sự kiện không tới server, 3/3 lần",
      mau: DO,
    },
    {
      dau: "Nguyên nhân",
      noi: "Thư viện báo gửi xong khi tin mới vào bộ đệm TCP",
      mau: DONG,
    },
    {
      dau: "Cách sửa",
      noi: "Giữ 16 tin gần nhất, gửi lại khi có mạng lại",
      mau: P1,
    },
    { dau: "Chạy lại", noi: "3/3 lần không mất tin, không bị trùng", mau: P2 },
  ];
  buoc.forEach((b, i) => {
    const x = 0.5 + i * 2.3;
    the(s, x, 3.38, 2.05, 1.7, { ten: "buoc-ht18" });
    chu(s, b.dau, {
      x: x + 0.15,
      y: 3.48,
      w: 1.75,
      h: 0.34,
      fontSize: 14,
      bold: true,
      color: b.mau,
      margin: 0,
      valign: "middle",
    });
    chu(s, b.noi, {
      x: x + 0.15,
      y: 3.86,
      w: 1.8,
      h: 1.15,
      fontSize: 14,
      margin: 0,
    });
    if (i < buoc.length - 1)
      chu(s, "›", {
        x: x + 2.05,
        y: 3.38,
        w: 0.25,
        h: 1.7,
        fontSize: 22,
        bold: true,
        color: C.text2,
        align: "center",
        valign: "middle",
        margin: 0,
      });
  });
  s.addNotes(
    "[Phúc — khoảng 50 giây]\n" +
      `Nói: Về kiểm thử, ở lần chạy cuối mọi bộ ca đều đạt: 44 ca đầu-cuối chạy trên cả firmware lẫn thiết bị giả, 45 ca kiểm broker, ${SO_TEST.tong} test tự động, ` +
      "và 52 ca firmware tự kiểm bộ ký. " +
      "Lần chạy đầu thì không đạt hết, và đây là lỗi đáng nói nhất. Khi mạng vừa rớt mà có người mở cửa, sự kiện đó không bao giờ tới server, lặp lại 3 trên 3 lần. " +
      "Nguyên nhân là thư viện PubSubClient báo gửi thành công ngay khi tin vào bộ đệm TCP, còn firmware phải chờ keepalive mới biết mạng đã chết. " +
      "Nhóm sửa bằng cách giữ bản sao 16 tin gần nhất, có mạng lại thì gửi lại, server bỏ bản trùng. Chạy lại 3 trên 3 lần không mất tin.\n" +
      "Nếu bị hỏi: quá 16 tin thì sao? Ca HT28 bấm 20 lần: server nhận 16 tin gửi lại và báo đúng 4 tin cũ nhất bị thiếu, không mất âm thầm.",
  );
}

// =====================================================================================
// 4. Độ trễ + bảo mật
// =====================================================================================
{
  const s = trangMoi("Độ trễ và bảo mật");
  // Trái: trễ
  chu(s, "Bấm Mở trên web → phản hồi có ký", {
    x: 0.5,
    y: 1.45,
    w: 4.0,
    h: 0.32,
    fontSize: 14,
    bold: true,
    margin: 0,
    valign: "middle",
  });
  chu(s, [r("152,5", { bold: true }), r(" ms", { fontSize: 22 })], {
    x: 0.5,
    y: 1.8,
    w: 4.0,
    h: 0.8,
    fontSize: 48,
    color: DONG,
    margin: 0,
    valign: "middle",
  });
  chu(s, "trung vị 20 lần đo, firmware trên Velxio", {
    x: 0.5,
    y: 2.6,
    w: 4.0,
    h: 0.28,
    fontSize: 12,
    color: C.text2,
    margin: 0,
  });
  // Thanh tự vẽ: cả thanh = yêu cầu 1000 ms
  const TX = 1.55;
  const TW = 2.95;
  const thanh = [
    { ten: "Trung vị", ms: 152.5, mau: DONG },
    { ten: "p95", ms: 188.4, mau: DONG },
    { ten: "Yêu cầu", ms: 1000, mau: null },
  ];
  thanh.forEach((t, i) => {
    const y = 3.1 + i * 0.42;
    chu(s, t.ten, {
      x: 0.5,
      y,
      w: 1.0,
      h: 0.3,
      fontSize: 12,
      color: C.text2,
      margin: 0,
      valign: "middle",
    });
    if (t.mau) {
      s.addShape(S.RECTANGLE, {
        x: TX,
        y: y + 0.04,
        w: (TW * t.ms) / 1000,
        h: 0.22,
        fill: { color: t.mau },
        line: { color: t.mau, width: 0.5 },
        objectName: "thanh-tre",
      });
      chu(s, `${String(t.ms).replace(".", ",")} ms`, {
        x: TX + (TW * t.ms) / 1000 + 0.08,
        y,
        w: 1.2,
        h: 0.3,
        fontSize: 12,
        margin: 0,
        valign: "middle",
      });
    } else {
      s.addShape(S.RECTANGLE, {
        x: TX,
        y: y + 0.04,
        w: TW,
        h: 0.22,
        fill: { color: C.background2 },
        line: { color: C.text2, width: 0.75, dashType: "dash" },
        objectName: "thanh-yeu-cau",
      });
      chu(s, "dưới 1000 ms", {
        x: TX + 0.08,
        y,
        w: 2,
        h: 0.3,
        fontSize: 12,
        color: C.text2,
        margin: 0,
        valign: "middle",
      });
    }
  });
  chu(s, "Đo trên mô phỏng: có mạch thật phải đo lại", {
    x: 0.5,
    y: 4.45,
    w: 4.0,
    h: 0.3,
    fontSize: 12,
    italic: true,
    color: DO,
    margin: 0,
    valign: "middle",
  });

  // Phải: bảo mật
  const XP = 4.95;
  const WP = 4.55;
  const cap = [
    {
      dau: "Cổng 1883, không TLS",
      noi: "Bắt gói đọc được mật khẩu, topic, lệnh mở",
      mau: DO,
    },
    { dau: "Cổng 8883, có TLS", noi: "Chỉ thấy bản ghi đã mã hóa", mau: P2 },
  ];
  cap.forEach((c, i) => {
    const x = XP + i * 2.35;
    the(s, x, 1.45, 2.2, 1.1, { ten: "the-bat-goi" });
    chu(s, c.dau, {
      x: x + 0.12,
      y: 1.52,
      w: 2.0,
      h: 0.3,
      fontSize: 13,
      bold: true,
      color: c.mau,
      margin: 0,
      valign: "middle",
    });
    chu(s, c.noi, {
      x: x + 0.12,
      y: 1.84,
      w: 2.0,
      h: 0.66,
      fontSize: 13,
      margin: 0,
    });
  });
  chu(s, "Kẻ đã vào broker gửi 3 lệnh giả: thiết bị từ chối cả 3", {
    x: XP,
    y: 2.7,
    w: WP,
    h: 0.3,
    fontSize: 13,
    bold: true,
    margin: 0,
    valign: "middle",
  });
  anh(s, ANH_TU_CHOI, {
    x: XP,
    y: 3.1,
    w: WP,
    h: 1.95,
    alt: "Tab Bảo mật: thiết bị trả ky_sai, nonce_cu, sai_dinh_dang cho các lệnh giả, phản hồi đều có chữ ký đúng",
  });
  s.addNotes(
    "[Phúc — khoảng 45 giây]\n" +
      "Nói: Về độ trễ, từ lúc bấm Mở trên web tới lúc có phản hồi đã kiểm chữ ký, trung vị là 152,5 mili giây qua 20 lần đo, p95 khoảng 188, " +
      "trong khi yêu cầu đặt ra là dưới 1 giây. Số này đo trên mô phỏng, nên khi có mạch thật nhóm phải đo lại. " +
      "Về bảo mật, khi bắt gói ở cổng 1883 không mã hóa thì đọc được cả mật khẩu và lệnh mở; sang cổng 8883 có TLS thì chỉ còn dữ liệu mã hóa. " +
      "Nhóm còn thử trường hợp kẻ tấn công đã vào được broker: gửi lệnh không ký, phát lại một lệnh cũ, sửa chữ ký. " +
      "Cả ba bị thiết bị từ chối, cửa vẫn khóa, như trong hình.\n" +
      "Nếu bị hỏi: vì sao số trên mô phỏng chưa đủ? Velxio không mô phỏng tần số CPU (mạch thật đặt 80 MHz) và Wi-Fi ảo không có trễ sóng.",
  );
}

// =====================================================================================
// 5. Đối chiếu mục tiêu + hạn chế
// =====================================================================================
{
  const s = trangMoi("Đối chiếu mục tiêu");
  const cot = [
    {
      dau: "Đạt (trên mô phỏng)",
      mau: P2,
      muc: [
        "Mở bằng thẻ, vân tay, Exit",
        "Mở từ xa có ký, có phản hồi",
        "Quản lý thẻ, vân tay từ xa",
        "Thống kê bằng SQL thật",
        "Chạy tiếp khi mất mạng",
      ],
    },
    {
      dau: "Một phần",
      mau: DONG,
      muc: [
        "Nhật ký gửi lên chưa có chữ ký",
        "Quét cổng chưa làm từ máy khác",
        "Tiết kiệm điện có trong mã, chưa đo dòng",
      ],
    },
    {
      dau: "Chưa làm",
      mau: DO,
      muc: ["Mạch thật, PCB, hộp", "Khóa khi mất điện mới là thiết kế"],
    },
  ];
  cot.forEach((c, i) => {
    const x = 0.5 + i * 3.075;
    the(s, x, 1.5, 2.85, 2.95, { ten: "cot-doi-chieu" });
    s.addText(c.dau, {
      shape: S.ROUNDED_RECTANGLE,
      rectRadius: 0.08,
      x: x + 0.15,
      y: 1.65,
      w: 2.55,
      h: 0.4,
      fill: { color: c.mau },
      line: { color: c.mau, width: 0.5 },
      fontSize: 15,
      bold: true,
      color: C.background1,
      align: "center",
      valign: "middle",
      margin: 0,
      lang: VI,
      objectName: "dau-cot",
    });
    chu(
      s,
      c.muc.map((m, k) =>
        r(m, { bullet: true, breakLine: k < c.muc.length - 1 }),
      ),
      {
        x: x + 0.12,
        y: 2.2,
        w: 2.62,
        h: 2.15,
        fontSize: 14,
        paraSpaceAfter: 5,
        margin: 0.04,
      },
    );
  });
  the(s, 0.5, 4.6, 9.0, 0.5, {
    ten: "viec-tiep",
    fill: { color: C.text1 },
    line: { color: C.text1, width: 0.5 },
  });
  chu(
    s,
    [
      r("Việc tiếp theo: ", { bold: true, color: C.accent6 }),
      r("lắp mạch thật, nạp firmware, đo lại độ trễ và dòng điện", {
        color: C.background1,
      }),
    ],
    {
      x: 0.7,
      y: 4.6,
      w: 8.6,
      h: 0.5,
      fontSize: 15,
      margin: 0,
      valign: "middle",
    },
  );
  s.addNotes(
    "[Phúc — khoảng 30 giây]\n" +
      "Nói: Đối chiếu với mục tiêu ban đầu, các chức năng chính đều đạt, nhưng là đạt trên mô phỏng. " +
      "Một vài mục mới đạt một phần, chẳng hạn nhật ký từ thiết bị gửi lên mới được TLS bảo vệ, chưa có chữ ký như lệnh. " +
      "Hạn chế lớn nhất là chưa có mạch thật. Việc tiếp theo của nhóm là lắp mạch, nạp firmware rồi đo lại độ trễ và dòng điện. " +
      "Em xin hết phần kết quả.\n" +
      "Nếu bị hỏi: nhật ký chưa ký thì sao? Kẻ đã vào broker có thể chèn nhật ký giả, làm sai thống kê, nhưng không mở được cửa vì lệnh vẫn phải có chữ ký.",
  );
}

// ---------- Ghi file + đặt màu theme (như slide/tao-slide.cjs) ----------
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
