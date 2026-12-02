// Dựng báo cáo đồ án khóa cửa (docx) từ các tệp nội dung noi-dung/*.txt (cú pháp gọn, xem phân tích ở dưới).
// Chạy (trong bao-cao/word/): npm install; node svg-png.mjs; node build.js [tệp ra .docx]; rồi word-cap-nhat.ps1 (README.md)
const fs = require("fs");
const path = require("path");
const D = require("docx");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  ImageRun,
  Footer,
  PageNumber,
  NumberFormat,
  PageOrientation,
  TableOfContents,
  StyleLevel,
  LevelFormat,
  VerticalAlign,
  TabStopType,
  PageBorderDisplay,
  PageBorderOffsetFrom,
  HeadingLevel,
  TableLayoutType,
  LineRuleType,
} = D;

const SP = __dirname;
const KC = path.resolve(__dirname, "..", ".."); // thư mục khoa-cua/
const RA = process.argv[2] || path.join(SP, "tho.docx");

// ---------------------------------------------------------------- thông tin nhóm, số liệu tự động, mã bằng chứng
// Họ tên, MSSV, lớp, % đóng góp: một nơi duy nhất là bao-cao/thong-tin-nhom.json (tao-slide.cjs đọc cùng tệp).
const TT = JSON.parse(
  fs.readFileSync(path.join(KC, "bao-cao", "thong-tin-nhom.json"), "utf8"),
);
// Số test: so-lieu-test.json do dem-test.mjs ghi sau khi chạy thật từng tệp test (không gõ tay).
const SL = JSON.parse(
  fs.readFileSync(path.join(SP, "so-lieu-test.json"), "utf8"),
);
const CANH_BAO = [];
const THU_MUC_BC = path.join(KC, "bao-mat", "bang-chung");
// Mã bằng chứng [BCn] dùng trong thân bài thay cho tên tệp; bảng tra sinh tự động ở phụ lục (dòng BANG_MA_BANG_CHUNG).
const BANG_CHUNG = [
  [
    "BC1",
    "broker-kiem-tra.txt",
    "Kiểm thử broker: 36 ca trong WSL / mạng docker / container Velxio + 9 ca từ Windows",
  ],
  [
    "BC2",
    "thu-tls-velxio.txt",
    "TLS trên ESP32 mô phỏng (sketch thử): 22/22 lần nối, thử âm 15/15, khứ hồi n = 60",
  ],
  [
    "BC3",
    "server-kiem-tra.txt",
    "Server với broker thật và thiết bị giả: đăng nhập, lớp gác, SSE, lệnh ký, tấn công bằng `ke-tan-cong`, di chúc",
  ],
  [
    "BC4",
    "firmware-velxio.txt",
    "Firmware bản nộp trên Velxio: `tukiem` 52/52, đầu-cuối 18/18, ngâm 32 phút, panic sau `reset`, watchdog",
  ],
  [
    "BC5",
    "firmware-velxio-do-tre.json",
    "Trễ lệnh mở → phản hồi của firmware, đo trực tiếp qua broker (không qua server), n = 20",
  ],
  [
    "BC6",
    "go-ke-tan-cong.txt",
    "Bật / gỡ tài khoản `ke-tan-cong` bằng cờ `DEMO_TAN_CONG` trên broker thật và bản sao (PT9)",
  ],
  [
    "BC7",
    "bat-goi-truoc-sau.txt",
    "Bắt gói trước / sau TLS trên broker thử, luồng dựng sẵn (PT1, PT2); kèm hai tệp pcap BC8, BC9",
  ],
  [
    "BC8",
    "bat-goi-truoc.pcap",
    "Tệp pcap cổng 1883 không TLS (mở bằng Wireshark)",
  ],
  ["BC9", "bat-goi-sau.pcap", "Tệp pcap cổng 8883 có TLS"],
  [
    "BC10",
    "bat-goi-esp32.txt",
    "Bắt gói lưu lượng thật của firmware trên Velxio qua broker thật (8883, TLS 1.2): không đọc được chuỗi nào; kèm pcap BC11",
  ],
  ["BC11", "bat-goi-esp32.pcap", "Tệp pcap lưu lượng firmware, chỉ cổng 8883"],
  [
    "BC12",
    "quet-cong.txt",
    "Kiểm cổng laptop: cổng đang nghe; laptop tự nối tới IP LAN của chính nó (PT3, PT4)",
  ],
  [
    "BC13",
    "mo-hinh-b-kiem-lai.txt",
    "Chạy lại mô hình B trên broker thử: ký sai, phát lại, không mật khẩu (PT5–PT7)",
  ],
  [
    "BC14",
    "he-thong-kiem-thu.json",
    "Kiểm thử hệ thống HT01–HT28: kết quả theo mã ca",
  ],
  [
    "BC15",
    "he-thong-kiem-thu.txt",
    "Kiểm thử hệ thống HT01–HT28: nhật ký mọi lần chạy",
  ],
  [
    "BC16",
    "do-tre-he-thong.json",
    "Trễ “bấm Mở → phản hồi ký đúng” qua server, n = 20 mỗi thiết bị",
  ],
  [
    "BC17",
    "tap-kich-ban.json",
    "Tập dượt kịch bản demo lần 1, lái ESP32 ảo bằng runner (≈ 99 s phần máy)",
  ],
  [
    "BC18",
    "tap-duot-12-10-lan-2.txt",
    "Tập dượt lần 2 bằng runner: khoảng mù khi rớt mạng, bắt tay TLS lúc nối lại",
  ],
  [
    "BC19",
    "tap-duot-12-10-lan-3.txt",
    "Tập dượt lần 3 trên Velxio trong trình duyệt: nút NGON không ăn, SPICE sập, cảnh 5 online sau 13,8 s",
  ],
  [
    "BC20",
    "cong-dieu-khien-velxio.txt",
    "Cổng điều khiển của runner Velxio chặn yêu cầu từ trang web lạ",
  ],
  [
    "BC21",
    "broker-gia-firmware.txt",
    "Broker giả ở đúng địa chỉ broker với firmware bản nộp trên Velxio: CA lạ, sai tên SAN đều bị từ chối, broker giả không thấy CONNECT (PT8)",
  ],
  [
    "BC22",
    "bien-dich-mach-that.txt",
    "Biên dịch nhánh mạch thật của firmware (không Velxio): 0 lỗi; chạy ảnh đó trên QEMU tới hết setup() ở 80 MHz, phần WiFi chưa chạy",
  ],
  [
    "BC23",
    "anh-kiem-thu/",
    "Ảnh kiểm thử: nhật ký báo thiếu tin trước / sau khi sửa HT18, HT28; đếm ngược trước / sau khi sửa HT27",
  ],
  [
    "BC24",
    "velxio-trinh-duyet.txt",
    "Firmware bản nộp trên Velxio trong trình duyệt (13/10): sửa nút vân tay, mô phỏng mạch sập, bố cục Demo 1024 × 768; chạy lại không lần nào sập",
  ],
  [
    "BC25",
    "ky-tin-di-len-v24.txt",
    "Ký HMAC-SHA256 cho dữ liệu đi lên (giao thức v2.4, firmware nop-2.4): tukiem 56/56 đạt trên Velxio, biên dịch nhánh mạch thật 0 lỗi, server chặn tin thiếu/sai chữ ký (PT15)",
  ],
  [
    "BC26",
    "trien-khai-vps.txt",
    "Triển khai chế độ điều khiển từ xa trên Oracle Cloud VPS (https://khoa.thienphuc.tech): Nginx + Let's Encrypt HTTPS/HSTS, Mosquitto TLS-only 8883, server độc lập 127.0.0.1:5320 (PT17)",
  ],
];

function oTrong(s, thay) {
  return s && String(s).trim() ? String(s).trim() : thay;
}
function taoSoLieu() {
  const tk = {
    lop: oTrong(TT.lop, "[ ... ]"),
    gvhd: TT.gvhd,
    nhom: TT.nhom,
    "so-test": String(SL.tong),
    "so-test-dat": String(SL.dat),
    "ngay-test": SL.ngay,
  };
  if (!oTrong(TT.lop, ""))
    CANH_BAO.push("CÒN TRỐNG: lớp (thong-tin-nhom.json)");
  TT.thanh_vien.forEach((tv, i) => {
    const k = "tv" + (i + 1);
    tk[k + "-ho-ten"] = oTrong(tv.ho_ten, "[ Họ tên ]");
    tk[k + "-mssv"] = oTrong(tv.mssv, "[ MSSV ]");
    tk[k + "-dong-gop"] = oTrong(tv.dong_gop, "")
      ? String(tv.dong_gop).trim() + " %"
      : "___";
    for (const [o, ten] of [
      ["ho_ten", "họ tên"],
      ["mssv", "MSSV"],
      ["dong_gop", "% đóng góp"],
    ])
      if (!oTrong(tv[o], ""))
        CANH_BAO.push(`CÒN TRỐNG: ${ten} của ${tv.vai} (thong-tin-nhom.json)`);
  });
  const tong = TT.thanh_vien.reduce(
    (a, tv) => a + (Number(tv.dong_gop) || 0),
    0,
  );
  if (TT.thanh_vien.every((tv) => oTrong(tv.dong_gop, "")) && tong !== 100)
    CANH_BAO.push(`% đóng góp cộng lại ${tong}, không phải 100`);
  for (const [f, v] of Object.entries(SL.theo_tep))
    tk["test:" + f] = String(v.test);
  // tệp bằng chứng: đếm thật trong thư mục, không gõ tay
  const ds = fs.readdirSync(THU_MUC_BC, { withFileTypes: true });
  tk["so-tep-bang-chung"] = String(ds.filter((d) => d.isFile()).length);
  tk["so-anh-kiem-thu"] = String(
    fs.readdirSync(path.join(THU_MUC_BC, "anh-kiem-thu")).length,
  );
  tk["so-ma-bang-chung"] = String(bangChungDayDu().length);
  return tk;
}
// Mã bằng chứng đầy đủ: bảng cố định ở trên + tệp mới có trong thư mục mà chưa có mã (tự đánh mã tiếp, cảnh báo).
let _bcDayDu = null;
function bangChungDayDu() {
  if (_bcDayDu) return _bcDayDu;
  const co = new Set(BANG_CHUNG.map((b) => b[1]));
  const ds = BANG_CHUNG.slice();
  for (const b of BANG_CHUNG)
    if (!fs.existsSync(path.join(THU_MUC_BC, b[1])))
      throw new Error("thiếu tệp bằng chứng " + b[1]);
  for (const d of fs.readdirSync(THU_MUC_BC, { withFileTypes: true })) {
    const ten = d.isDirectory() ? d.name + "/" : d.name;
    if (co.has(ten)) continue;
    let mo = "(chưa có mô tả trong build.js)";
    if (/\.txt$/.test(ten))
      mo = fs
        .readFileSync(path.join(THU_MUC_BC, ten), "utf8")
        .split(/\r?\n/)[0]
        .slice(0, 110);
    ds.push(["BC" + (ds.length + 1), ten, mo]);
    CANH_BAO.push(
      `tệp bằng chứng mới chưa có mã cố định: ${ten} -> tạm đánh BC${ds.length} (thêm vào BANG_CHUNG trong build.js)`,
    );
  }
  return (_bcDayDu = ds);
}
function tienXuLy(text, tk) {
  const ma = new Set(bangChungDayDu().map((b) => b[0]));
  for (const m of text.matchAll(/\[(BC\d+)\]/g))
    if (!ma.has(m[1])) throw new Error("mã bằng chứng không có: " + m[1]);
  text = text.replace(/\{=([\w:.-]+)\}/g, (_, k) => {
    if (!(k in tk)) throw new Error("thiếu số liệu cho {=" + k + "}");
    return tk[k];
  });
  return text.replace(/^BANG_MA_BANG_CHUNG$/m, () =>
    [
      "TABLE: Bảng tra mã bằng chứng (thư mục `bao-mat/bang-chung/` của mã nguồn) | 1.1c,4.2,8.6 | #ma-bang-chung | nho",
      "| Mã | Tệp | Nội dung |",
      ...bangChungDayDu().map((b) => `| [${b[0]}] | \`${b[1]}\` | ${b[2]} |`),
    ].join("\n"),
  );
}

// ---------------------------------------------------------------- kích thước (DXA: 1 cm = 567)
// Theo "Qui định thể thức trình bày" trong mẫu báo cáo của khoa (Mau bao cao_Do an_Khoa luan_2025.docx):
// lề trái 3,5 cm, phải / trên / dưới 2,5 cm; chữ 13; nội dung bảng chữ 12; giãn dòng 1,3.
const CM = 567;
const A4_W = 11906,
  A4_H = 16838;
const LE = {
  top: 1418,
  bottom: 1418,
  left: 1985,
  right: 1418,
  header: 720,
  footer: 720,
};
const RONG_DOC = A4_W - LE.left - LE.right; // 8503 (15 cm)
const RONG_NGANG = A4_H - LE.left - LE.right;
const CO_CHU = 26; // 13 pt
const CO_BANG = 24; // 12 pt
const CO_BANG_NHO = 22; // 11 pt: chỉ bảng 4–5 cột rộng (cờ "nho")
const DONG_13 = 312; // giãn dòng Multiple 1,3

// ---------------------------------------------------------------- ảnh
function coAnh(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0x89 && b[1] === 0x50)
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: "png", b };
  // JPEG: tìm SOFn
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return {
        h: b.readUInt16BE(i + 5),
        w: b.readUInt16BE(i + 7),
        type: "jpg",
        b,
      };
    i += 2 + len;
  }
  throw new Error("không đọc được cỡ ảnh " + file);
}
function duongDanAnh(p) {
  if (p.startsWith("@hinh/")) return path.join(SP, "hinh-png", p.slice(6));
  if (p.startsWith("@anh/")) return path.join(KC, "bao-cao/anh", p.slice(5));
  if (p.startsWith("@kt/"))
    return path.join(KC, "bao-mat/bang-chung/anh-kiem-thu", p.slice(4));
  // ảnh giao diện bản in: đã cắt vùng + đảo độ sáng (anh-in.py sinh từ bao-cao/anh/ và anh-kiem-thu/)
  if (p.startsWith("@in/")) return path.join(SP, "anh-in", p.slice(4));
  return p;
}
const PX_CM = 96 / 2.54;
function anhRun(file, rongCm, caoToiDaCm, rongToiDaCm) {
  const a = coAnh(duongDanAnh(file));
  let w = Math.min(rongCm, rongToiDaCm || rongCm) * PX_CM;
  let h = (w * a.h) / a.w;
  if (caoToiDaCm && h > caoToiDaCm * PX_CM) {
    h = caoToiDaCm * PX_CM;
    w = (h * a.w) / a.h;
  }
  return new ImageRun({
    type: a.type,
    data: a.b,
    transformation: { width: Math.round(w), height: Math.round(h) },
  });
}

// ---------------------------------------------------------------- chữ trong dòng: **đậm**, *nghiêng*, `mã`
function runs(text, opt = {}) {
  const co = opt.size || CO_CHU;
  const out = [];
  const re = /(\*\*[^*]+?\*\*|`[^`]+?`|\*[^*\s][^*]*?\*)/g;
  let last = 0,
    m;
  const them = (t, f = {}) => {
    if (!t) return;
    out.push(
      new TextRun({
        text: t,
        size: f.code ? co - 3 : co,
        bold: f.bold || opt.bold,
        italics: f.italics || opt.italics,
        font: f.code ? "Consolas" : undefined,
        color: opt.color,
      }),
    );
  };
  while ((m = re.exec(text))) {
    them(text.slice(last, m.index));
    const s = m[0];
    if (s.startsWith("**"))
      out.push(...runs(s.slice(2, -2), { ...opt, bold: true }));
    else if (s.startsWith("`")) them(s.slice(1, -1), { code: true });
    else out.push(...runs(s.slice(1, -1), { ...opt, italics: true }));
    last = m.index + s.length;
  }
  them(text.slice(last));
  return out;
}

// ---------------------------------------------------------------- phân tích nội dung
// # H1 / ## H2 / ### H3 ; "- " gạch đầu dòng, "  - " cấp 2 ; "1. " đánh số ; ``` mã ```
// TABLE: chú thích | 3,5c,10 | #nhan | nho   rồi các dòng | a | b |   (dùng \| cho dấu | trong ô, <br> xuống dòng)
// IMG: @anh/x.png | 16 | chú thích | #nhan     IMGL: như IMG nhưng đặt trên trang ngang
// NGUON: ghi chú nguồn ; PAGEBREAK ; {#nhan} trong chữ -> "Hình 2.1" / "Bảng 2.3"
function phanTich(text) {
  const dong = text.replace(/\r/g, "").split("\n");
  const khoi = [];
  let doan = [];
  const xongDoan = () => {
    if (doan.length) {
      khoi.push({ k: "p", t: doan.join(" ") });
      doan = [];
    }
  };
  for (let i = 0; i < dong.length; i++) {
    const l = dong[i];
    if (l.startsWith("```")) {
      xongDoan();
      const ma = [];
      i++;
      while (i < dong.length && !dong[i].startsWith("```")) ma.push(dong[i++]);
      khoi.push({ k: "code", t: ma });
      continue;
    }
    if (/^\s*$/.test(l)) {
      xongDoan();
      continue;
    }
    if (l.startsWith("%")) continue; // chú thích của người viết
    let m;
    if ((m = l.match(/^(#{1,3}) (.*)$/))) {
      xongDoan();
      khoi.push({ k: "h" + m[1].length, t: m[2] });
      continue;
    }
    if (l.startsWith("TABLE:")) {
      xongDoan();
      const phan = l
        .slice(6)
        .split("|")
        .map((s) => s.trim());
      const b = {
        k: "table",
        cap: phan[0],
        w: null,
        nhan: null,
        nho: false,
        rows: [],
      };
      for (const p of phan.slice(1)) {
        if (p.startsWith("#")) b.nhan = p.slice(1);
        else if (p === "nho") b.nho = true;
        else if (/^[\d.,crCR]+$/.test(p)) b.w = p.split(",");
      }
      while (i + 1 < dong.length && dong[i + 1].trim().startsWith("|")) {
        const r = dong[++i].trim();
        if (/^\|[\s:|-]+\|$/.test(r)) continue;
        const o = r
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split(/(?<!\\)\|/)
          .map((s) => s.trim().replace(/\\\|/g, "|"));
        b.rows.push(o);
      }
      khoi.push(b);
      continue;
    }
    if ((m = l.match(/^(IMGL?):(.*)$/))) {
      xongDoan();
      const phan = m[2].split("|").map((s) => s.trim());
      const b = {
        k: m[1] === "IMGL" ? "imgl" : "img",
        f: phan[0],
        w: Number(phan[1]),
        cap: phan[2],
        nhan: null,
      };
      for (const p of phan.slice(3)) if (p.startsWith("#")) b.nhan = p.slice(1);
      khoi.push(b);
      continue;
    }
    if (l.startsWith("NGUON:")) {
      xongDoan();
      khoi.push({ k: "nguon", t: l.slice(6).trim() });
      continue;
    }
    if (l.trim() === "PAGEBREAK") {
      xongDoan();
      khoi.push({ k: "pb" });
      continue;
    }
    if (l.trim() === "NGANG_BAT" || l.trim() === "NGANG_TAT") {
      xongDoan();
      khoi.push({ k: l.trim() === "NGANG_BAT" ? "ngang_bat" : "ngang_tat" });
      continue;
    }
    if ((m = l.match(/^(\s*)- (.*)$/))) {
      xongDoan();
      khoi.push({ k: "li", cap: m[1].length >= 2 ? 1 : 0, t: m[2] });
      continue;
    }
    if ((m = l.match(/^\d+\. (.*)$/))) {
      xongDoan();
      khoi.push({ k: "ol", t: m[1] });
      continue;
    }
    // dòng tiếp của gạch đầu dòng (thụt 2+ dấu cách) gộp vào mục trước
    if (
      /^\s{2,}\S/.test(l) &&
      !doan.length &&
      khoi.length &&
      (khoi[khoi.length - 1].k === "li" || khoi[khoi.length - 1].k === "ol")
    ) {
      khoi[khoi.length - 1].t += " " + l.trim();
      continue;
    }
    doan.push(l.trim());
  }
  xongDoan();
  return khoi;
}

// ---------------------------------------------------------------- đánh số hình / bảng theo chương
function danhSo(khoi) {
  let chuong = "0",
    nh = 0,
    nb = 0;
  const nhan = {};
  for (const b of khoi) {
    if (b.k === "h1") {
      // MỞ ĐẦU, KẾT LUẬN, TÀI LIỆU THAM KHẢO không phải chương: không được có hình / bảng đánh số
      const m = b.t.match(/^CHƯƠNG (\d+)/);
      chuong = m ? m[1] : null;
      nh = 0;
      nb = 0;
    }
    if ((b.k === "img" || b.k === "imgl" || b.k === "table") && !chuong)
      throw new Error("hình / bảng nằm ngoài chương: " + (b.cap || b.f));
    if (b.k === "h2") {
      const m = b.t.match(/^Phụ lục ([A-Z])/);
      if (m) {
        chuong = m[1];
        nh = 0;
        nb = 0;
      }
    }
    if (b.k === "img" || b.k === "imgl") {
      b.so = `${chuong}.${++nh}`;
      if (b.nhan) nhan[b.nhan] = "Hình " + b.so;
    }
    if (b.k === "table") {
      b.so = `${chuong}.${++nb}`;
      if (b.nhan) nhan[b.nhan] = "Bảng " + b.so;
    }
  }
  const thay = (s) =>
    s.replace(/\{#([\w-]+)\}/g, (_, k) => {
      if (!nhan[k]) throw new Error("thiếu nhãn " + k);
      return nhan[k];
    });
  for (const b of khoi) {
    if (typeof b.t === "string") b.t = thay(b.t);
    if (b.cap) b.cap = thay(b.cap);
    if (b.rows) b.rows = b.rows.map((r) => r.map(thay));
  }
  return khoi;
}

// ---------------------------------------------------------------- dựng phần tử
const VIEN = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
function oBang(text, rong, opt) {
  const co = opt.nho ? CO_BANG_NHO : CO_BANG;
  const dongs = String(text).split(/<br\s*\/?>/);
  return new TableCell({
    width: { size: rong, type: WidthType.DXA },
    margins: { top: 20, bottom: 20, left: 70, right: 70 },
    verticalAlign: opt.dau ? VerticalAlign.CENTER : VerticalAlign.TOP,
    shading: opt.dau
      ? { type: ShadingType.CLEAR, color: "auto", fill: "DCE6F1" }
      : undefined,
    borders: { top: VIEN, bottom: VIEN, left: VIEN, right: VIEN },
    children: dongs.map(
      (d) =>
        new Paragraph({
          alignment:
            opt.dau || opt.giua
              ? AlignmentType.CENTER
              : opt.phai
                ? AlignmentType.RIGHT
                : AlignmentType.LEFT,
          spacing: {
            before: 0,
            after: 0,
            line: DONG_13,
            lineRule: LineRuleType.AUTO,
          },
          keepNext: !!opt.giuLien,
          children: runs(d, { size: co, bold: opt.dau }),
        }),
    ),
  });
}
function bang(b, rongToiDa = RONG_DOC) {
  const soCot = Math.max(...b.rows.map((r) => r.length));
  const spec = b.w || Array(soCot).fill("1");
  const so = spec.map((s) => parseFloat(s));
  const tong = so.reduce((a, c) => a + c, 0);
  const rong = so.map((x) => Math.floor((x / tong) * rongToiDa));
  rong[rong.length - 1] += rongToiDa - rong.reduce((a, c) => a + c, 0);
  const canh = spec.map((s) =>
    /c$/i.test(s) ? "giua" : /r$/i.test(s) ? "phai" : "",
  );
  // ước lượng chiều cao bảng (chữ 12 pt, giãn 1,3): chỉ giữ liền một trang khi bảng ngắn hơn ~2/3 trang,
  // không thì Word đẩy cả bảng sang trang sau và để trống gần hết trang trước
  const co = b.nho ? CO_BANG_NHO : CO_BANG;
  const soDong = (text, w) =>
    String(text)
      .split(/<br\s*\/?>/)
      .reduce(
        (n, d) => n + Math.max(1, Math.ceil((d.length * co * 5) / (w - 140))),
        0,
      );
  const cao = b.rows.reduce(
    (t, r) =>
      t + co * 15 * Math.max(1, ...rong.map((w, ci) => soDong(r[ci] ?? "", w))),
    0,
  );
  const giuCaBang = b.rows.length <= 12 && cao < 9000;
  const hang = b.rows.map(
    (r, ri) =>
      new TableRow({
        tableHeader: ri === 0,
        cantSplit: true,
        children: rong.map((w, ci) =>
          oBang(r[ci] ?? "", w, {
            // bảng ngắn: giữ cả bảng trên một trang (keepNext cho mọi hàng trừ hàng cuối)
            giuLien: giuCaBang && ri < b.rows.length - 1,
            dau: ri === 0,
            nho: b.nho,
            giua: ri > 0 && canh[ci] === "giua",
            phai: ri > 0 && canh[ci] === "phai",
          }),
        ),
      }),
  );
  return new Table({
    width: { size: rongToiDa, type: WidthType.DXA },
    columnWidths: rong,
    layout: TableLayoutType.FIXED,
    rows: hang,
  });
}
function chuThich(loai, so, text) {
  return new Paragraph({
    style: loai === "Hình" ? "ChuThichHinh" : "ChuThichBang",
    children: [new TextRun({ text: `${loai} ${so}: ` }), ...runs(text)],
  });
}

function dungKhoi(khoi) {
  const sections = [];
  let hienTai = [];
  let soDS = 0; // instance danh sách đánh số
  let truocLaOl = false;
  let ngang = false; // đang trong khối trang ngang (NGANG_BAT ... NGANG_TAT)
  let trongTLTK = false;
  const dongSection = (laNgang) => {
    if (hienTai.length) sections.push({ ngang: laNgang, children: hienTai });
    hienTai = [];
  };
  for (const b of khoi) {
    if (b.k !== "ol") truocLaOl = false;
    switch (b.k) {
      case "h1":
        trongTLTK = b.t === "TÀI LIỆU THAM KHẢO";
        hienTai.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            // đầu section đã sang trang mới (Heading 1 không tự ngắt trang để khỏi sinh trang trắng)
            pageBreakBefore: hienTai.length > 0,
            children: [new TextRun(b.t)],
          }),
        );
        break;
      case "h2":
        hienTai.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun(b.t.toUpperCase())],
          }),
        );
        break;
      case "h3":
        hienTai.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            children: [new TextRun(b.t)],
          }),
        );
        break;
      case "p":
        hienTai.push(new Paragraph({ style: "ThanBai", children: runs(b.t) }));
        break;
      case "li":
        hienTai.push(
          new Paragraph({
            style: "ThanDanhSach",
            numbering: { reference: "cham", level: b.cap },
            children: runs(b.t),
          }),
        );
        break;
      case "ol":
        if (!truocLaOl) soDS++;
        truocLaOl = true;
        hienTai.push(
          new Paragraph({
            style: "ThanDanhSach",
            numbering: trongTLTK
              ? { reference: "tltk", level: 0 }
              : { reference: "so", level: 0, instance: soDS },
            children: runs(b.t),
          }),
        );
        break;
      case "code":
        b.t.forEach((d, i) =>
          hienTai.push(
            new Paragraph({
              style: "Ma",
              keepNext: i < b.t.length - 1,
              children: [
                new TextRun({
                  text: d.length ? d : " ",
                  font: "Consolas",
                  size: 16,
                }),
              ],
            }),
          ),
        );
        hienTai.push(new Paragraph({ style: "SauMa", children: [] }));
        break;
      case "table":
        hienTai.push(chuThich("Bảng", b.so, b.cap));
        hienTai.push(bang(b, ngang ? RONG_NGANG : RONG_DOC));
        hienTai.push(new Paragraph({ style: "SauBang", children: [] }));
        break;
      case "nguon": {
        // ghi chú nguồn ngay dưới bảng: bỏ đoạn trống vừa thêm sau bảng
        const cuoi = hienTai[hienTai.length - 1];
        if (cuoi && cuoi.__sauBang) hienTai.pop();
        hienTai.push(
          new Paragraph({
            style: "Nguon",
            children: runs(b.t, { size: 24, italics: true }),
          }),
        );
        break;
      }
      case "img":
        hienTai.push(
          new Paragraph({
            style: "Anh",
            keepNext: true,
            children: [
              anhRun(b.f, b.w, 22, (ngang ? RONG_NGANG : RONG_DOC) / CM),
            ],
          }),
        );
        hienTai.push(chuThich("Hình", b.so, b.cap));
        break;
      case "imgl":
        dongSection(false);
        hienTai.push(
          new Paragraph({
            style: "Anh",
            keepNext: true,
            children: [anhRun(b.f, b.w, 14.2, RONG_NGANG / CM)],
          }),
        );
        hienTai.push(chuThich("Hình", b.so, b.cap));
        dongSection(true);
        break;
      case "pb":
        hienTai.push(new Paragraph({ pageBreakBefore: true, children: [] }));
        break;
      case "ngang_bat":
        dongSection(false);
        ngang = true;
        break;
      case "ngang_tat":
        dongSection(true);
        ngang = false;
        break;
    }
    if (b.k === "table") hienTai[hienTai.length - 1].__sauBang = true;
  }
  dongSection(ngang);
  return sections;
}

// ---------------------------------------------------------------- phần đầu: bìa, cảm ơn, nhận xét, mục lục, danh mục
function giua(text, opt = {}) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    pageBreakBefore: !!opt.trangMoi,
    spacing: {
      before: opt.truoc || 0,
      after: opt.sau ?? 60,
      line: opt.line || 276,
      lineRule: LineRuleType.AUTO,
    },
    children: [
      new TextRun({
        text,
        bold: opt.bold,
        size: opt.size || CO_CHU,
        italics: opt.italics,
        allCaps: opt.caps,
      }),
    ],
  });
}
// Bìa theo mẫu của khoa: bìa chính (có viền, không có GVHD) rồi bìa phụ (thêm GVHD). Mẫu viết cho
// "đồ án chuyên ngành / khóa luận tốt nghiệp"; đây là đồ án môn học nên dòng loại đồ án ghi "BÁO CÁO ĐỒ ÁN MÔN HỌC"
// và dòng "Ngành:" thay bằng "Môn học:".
const TEN_DE_TAI =
  "HỆ THỐNG KHÓA CỬA THÔNG MINH DÙNG VÂN TAY VÀ THẺ RFID TRÊN ESP32, GIÁM SÁT VÀ ĐIỀU KHIỂN TỪ XA QUA MQTT CÓ BẢO MẬT";
function bia(coGvhd) {
  const sv = TT.thanh_vien.map(
    (x, i) =>
      new Paragraph({
        indent: { left: 1418 },
        spacing: { after: 60, line: DONG_13, lineRule: LineRuleType.AUTO },
        children: [
          new TextRun({
            text: `${i + 1}. ${oTrong(x.mssv, "[ ... ]")} – ${oTrong(x.ho_ten, "[ ... ]")} – ${oTrong(TT.lop, "[ ... ]")}`,
            size: 28,
          }),
        ],
      }),
  );
  const logo = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 0 },
    children: [
      new ImageRun({
        type: "png",
        data: fs.readFileSync(path.join(SP, "logo-huit.png")),
        transformation: { width: 132, height: 132 }, // 3,5 cm như mẫu
      }),
    ],
  });
  return [
    giua("BỘ CÔNG THƯƠNG", { trangMoi: coGvhd }),
    giua(TT.truong, { bold: true }),
    giua(TT.khoa, { bold: true }),
    giua("------", { size: 32, sau: 0 }),
    logo,
    giua("BÁO CÁO ĐỒ ÁN MÔN HỌC", {
      bold: true,
      size: 32,
      truoc: coGvhd ? 600 : 900,
      sau: 480,
    }),
    giua(TEN_DE_TAI, { bold: true, size: 40, line: 312, sau: 480 }),
    giua(`Môn học: ${TT.mon}`, { size: 32, sau: coGvhd ? 480 : 900 }),
    ...(coGvhd
      ? [
          giua("GIẢNG VIÊN HƯỚNG DẪN:", { bold: true, size: 28 }),
          giua(TT.gvhd, { bold: true, size: 28, sau: 360 }),
        ]
      : []),
    giua(`SINH VIÊN THỰC HIỆN (${TT.nhom.toUpperCase()}):`, {
      bold: true,
      size: 28,
      sau: 120,
    }),
    ...sv,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: coGvhd ? 1300 : 1900, after: 0 },
      children: [
        new TextRun({
          text: TT.noi_thang_nam.replace("TP. Hồ Chí Minh", "TP. HỒ CHÍ MINH"),
          size: 28,
        }),
      ],
    }),
  ];
}
function tieuDeDau(t, trangMoi = true) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: trangMoi,
    children: [new TextRun(t)],
  });
}
function phanDau() {
  const camOn = [
    "Trước hết, nhóm xin gửi lời cảm ơn chân thành tới giảng viên hướng dẫn, TS. Vũ Đức Thịnh, đã truyền đạt kiến thức môn Internet of Things (IT4735), đặc biệt là phần An toàn và Bảo mật IoT, và đã góp ý cho nhóm trong suốt quá trình thực hiện đồ án. Khuôn thiết kế ba phần (thiết bị, dịch vụ MQTT có xác thực, ứng dụng web) cùng quy trình thực hiện trong bài giảng là bộ khung để nhóm tổ chức toàn bộ công việc.",
    "Nhóm cũng cảm ơn Khoa Công nghệ Thông tin, Trường Đại học Công Thương TP. Hồ Chí Minh đã tạo điều kiện học tập, và cảm ơn cộng đồng mã nguồn mở đã xây dựng những công cụ mà đồ án sử dụng: Eclipse Mosquitto, ESP-IDF và arduino-esp32, Velxio, Node.js, SQLite, React.",
    "Báo cáo chắc chắn còn thiếu sót, nhóm rất mong nhận được ý kiến đóng góp của thầy cô để hoàn thiện hơn.",
  ];
  const dongCham = () =>
    new Paragraph({
      spacing: { after: 0, line: 420, lineRule: LineRuleType.AUTO },
      tabStops: [
        { type: TabStopType.RIGHT, position: RONG_DOC, leader: "dot" },
      ],
      children: [new TextRun({ text: "\t", size: CO_CHU })],
    });
  const vietTat = [
    ["Viết tắt", "Tiếng Anh", "Tiếng Việt"],
    ["ACL", "Access Control List", "Danh sách kiểm soát truy cập (của broker)"],
    [
      "AEAD",
      "Authenticated Encryption with Associated Data",
      "Mã hóa có xác thực",
    ],
    [
      "AES",
      "Advanced Encryption Standard",
      "Chuẩn mã hóa khối (dùng trong TLS, thẻ DESFire)",
    ],
    [
      "API",
      "Application Programming Interface",
      "Giao diện lập trình ứng dụng",
    ],
    ["BOM", "Bill of Materials", "Danh sách linh kiện kèm số lượng, giá"],
    ["CA", "Certificate Authority", "Tổ chức (ở đây: khóa) cấp chứng chỉ"],
    [
      "CIA",
      "Confidentiality, Integrity, Availability",
      "Bí mật, toàn vẹn, sẵn sàng",
    ],
    ["CSDL", "—", "Cơ sở dữ liệu"],
    [
      "CSP",
      "Content Security Policy",
      "Chính sách nội dung của trang web (chống nhúng khung, chống chèn mã)",
    ],
    ["CSRF", "Cross-Site Request Forgery", "Giả mạo yêu cầu từ trang khác"],
    [
      "CTE",
      "Common Table Expression",
      "Bảng tạm đặt tên trong câu SQL (mệnh đề WITH)",
    ],
    [
      "DTIM",
      "Delivery Traffic Indication Message",
      "Mốc beacon Wi-Fi báo có dữ liệu chờ (modem sleep thức theo mốc này)",
    ],
    [
      "ECDHE",
      "Elliptic Curve Diffie–Hellman Ephemeral",
      "Trao đổi khóa tạm trên đường cong elliptic",
    ],
    [
      "ECDSA",
      "Elliptic Curve Digital Signature Algorithm",
      "Chữ ký số trên đường cong elliptic",
    ],
    ["ERD", "Entity–Relationship Diagram", "Sơ đồ thực thể – quan hệ của CSDL"],
    ["GCM", "Galois/Counter Mode", "Chế độ mã hóa có xác thực của AES"],
    ["GPIO", "General-Purpose Input/Output", "Chân vào/ra đa dụng"],
    [
      "HMAC",
      "Hash-based Message Authentication Code",
      "Mã xác thực thông điệp dựa trên hàm băm",
    ],
    ["IoT", "Internet of Things", "Internet vạn vật"],
    [
      "LWT",
      "Last Will and Testament",
      "Di chúc MQTT (broker phát thay khi client mất kết nối)",
    ],
    [
      "MQTT",
      "Message Queuing Telemetry Transport",
      "Giao thức nhắn tin publish/subscribe",
    ],
    ["mTLS", "Mutual TLS", "TLS hai chiều: client cũng trình chứng chỉ"],
    ["NTP", "Network Time Protocol", "Giao thức đồng bộ giờ qua mạng"],
    [
      "NVS",
      "Non-Volatile Storage",
      "Vùng lưu trữ không mất khi tắt điện của ESP32",
    ],
    ["OTA", "Over-The-Air", "Cập nhật firmware qua mạng"],
    [
      "OWASP",
      "Open Worldwide Application Security Project",
      "Dự án mở về an ninh ứng dụng",
    ],
    [
      "PBKDF2",
      "Password-Based Key Derivation Function 2",
      "Hàm băm mật khẩu có lặp nhiều vòng",
    ],
    ["PCB", "Printed Circuit Board", "Mạch in"],
    [
      "PMF",
      "Protected Management Frames",
      "Khung quản lý Wi-Fi có bảo vệ (chống gói deauth giả)",
    ],
    [
      "QEMU",
      "Quick Emulator",
      "Trình giả lập máy (Velxio dùng để chạy ESP32 ảo)",
    ],
    ["QoS", "Quality of Service", "Mức bảo đảm giao tin của MQTT"],
    ["RFID", "Radio-Frequency Identification", "Nhận dạng bằng sóng vô tuyến"],
    ["RNG", "Random Number Generator", "Bộ sinh số ngẫu nhiên"],
    [
      "SAN",
      "Subject Alternative Name",
      "Tên thay thế trong chứng chỉ (IP, tên miền)",
    ],
    ["SPI", "Serial Peripheral Interface", "Giao tiếp nối tiếp ngoại vi"],
    ["SQL", "Structured Query Language", "Ngôn ngữ truy vấn có cấu trúc"],
    ["SSE", "Server-Sent Events", "Dòng sự kiện server đẩy xuống trình duyệt"],
    ["TLS", "Transport Layer Security", "Bảo mật tầng giao vận"],
    [
      "TOTP",
      "Time-based One-Time Password",
      "Mật khẩu một lần theo thời gian (yếu tố thứ hai khi đăng nhập)",
    ],
    ["TWDT", "Task Watchdog Timer", "Bộ giám sát treo tác vụ của ESP-IDF"],
    [
      "UART",
      "Universal Asynchronous Receiver-Transmitter",
      "Giao tiếp nối tiếp bất đồng bộ",
    ],
    ["UID", "Unique Identifier", "Mã định danh của thẻ RFID"],
    ["WSL", "Windows Subsystem for Linux", "Hệ con Linux trên Windows"],
    ["XSS", "Cross-Site Scripting", "Chèn mã script vào trang web"],
  ];
  return [
    tieuDeDau("LỜI CẢM ƠN", false),
    ...camOn.map((t) => new Paragraph({ style: "ThanBai", children: runs(t) })),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 240 },
      children: [
        new TextRun({
          text: "TP. Hồ Chí Minh, tháng 10 năm 2026",
          italics: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      indent: { right: 1000 },
      children: [new TextRun({ text: "Nhóm 3", bold: true })],
    }),

    // thứ tự theo mẫu: cảm ơn, nhận xét GVHD, mục lục, ký hiệu và chữ viết tắt, danh mục hình, danh mục bảng
    new Paragraph({
      style: "TieuDeDau",
      children: [new TextRun("NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN")],
    }),
    ...Array.from({ length: 18 }, dongCham),
    new Paragraph({
      spacing: { before: 240 },
      children: [
        new TextRun({
          text: "Điểm: ................ (bằng chữ: ..............................................)",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 240, after: 0 },
      children: [
        new TextRun({
          text: "TP. Hồ Chí Minh, ngày ...... tháng ...... năm 2026",
          italics: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      indent: { right: 700 },
      spacing: { after: 0 },
      children: [new TextRun({ text: "GIẢNG VIÊN HƯỚNG DẪN", bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      indent: { right: 900 },
      children: [new TextRun({ text: "(Ký và ghi rõ họ tên)", bold: true })],
    }),

    tieuDeDau("MỤC LỤC"),
    new TableOfContents("Mục lục", {
      hyperlink: true,
      headingStyleRange: "1-3",
    }),

    tieuDeDau("DANH MỤC CÁC KÝ HIỆU VÀ CHỮ VIẾT TẮT"),
    bang({ rows: vietTat, w: ["2.2", "7", "8"], nho: false }),

    tieuDeDau("DANH MỤC HÌNH"),
    new TableOfContents("Danh mục hình", {
      hyperlink: true,
      stylesWithLevels: [new StyleLevel("ChuThichHinh", 1)],
    }),

    tieuDeDau("DANH MỤC BẢNG"),
    new TableOfContents("Danh mục bảng", {
      hyperlink: true,
      stylesWithLevels: [new StyleLevel("ChuThichBang", 1)],
    }),
  ];
}

// ---------------------------------------------------------------- tài liệu
function taiLieu(sectionsThan) {
  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0 },
        children: [new TextRun({ children: [PageNumber.CURRENT], size: 24 })],
      }),
    ],
  });
  const trangDoc = { size: { width: A4_W, height: A4_H }, margin: LE };
  const trangNgang = {
    size: { width: A4_W, height: A4_H, orientation: PageOrientation.LANDSCAPE },
    margin: LE,
  };
  // viền bìa chính giống mẫu: kiểu viền tranh "cornerTriangles" (docx không có hằng số, ghi thẳng tên kiểu)
  const vienBia = (space) => ({
    style: "cornerTriangles",
    size: 15,
    color: "auto",
    space,
  });
  const footerLaMa = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0 },
        children: [new TextRun({ children: [PageNumber.CURRENT], size: 24 })],
      }),
    ],
  });

  const sections = [
    {
      properties: {
        page: {
          ...trangDoc,
          borders: {
            pageBorders: {
              display: PageBorderDisplay.FIRST_PAGE,
              offsetFrom: PageBorderOffsetFrom.TEXT,
            },
            pageBorderTop: vienBia(1),
            pageBorderBottom: vienBia(1),
            pageBorderLeft: vienBia(4),
            pageBorderRight: vienBia(4),
          },
        },
      },
      // bìa chính + bìa phụ cùng một section, không đánh số trang
      children: [...bia(false), ...bia(true)],
    },
    {
      properties: {
        page: {
          ...trangDoc,
          pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN },
        },
      },
      footers: { default: footerLaMa },
      children: phanDau(),
    },
  ];
  sectionsThan.forEach((s, i) => {
    sections.push({
      properties: {
        page: {
          ...(s.ngang ? trangNgang : trangDoc),
          pageNumbers:
            i === 0
              ? { start: 1, formatType: NumberFormat.DECIMAL }
              : { formatType: NumberFormat.DECIMAL },
        },
      },
      footers: { default: footer },
      children: s.children,
    });
  });

  return new Document({
    creator: "Nhóm 3 — IT4735",
    title: "Báo cáo đồ án: Hệ thống khóa cửa thông minh vân tay + RFID",
    description: "Báo cáo đồ án môn Internet of Things (IT4735)",
    features: { updateFields: false },
    styles: {
      default: {
        document: {
          run: { font: "Times New Roman", size: CO_CHU },
          paragraph: {
            spacing: { line: DONG_13, lineRule: LineRuleType.AUTO, after: 120 },
          },
        },
      },
      paragraphStyles: [
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: {
            font: "Times New Roman",
            size: 36,
            bold: true,
            allCaps: true,
            color: "000000",
          },
          paragraph: {
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: {
              before: 0,
              after: 360,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
            outlineLevel: 0,
          },
        },
        {
          id: "Heading2",
          name: "Heading 2",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: {
            font: "Times New Roman",
            size: 28,
            bold: true,
            color: "000000",
          },
          paragraph: {
            keepNext: true,
            keepLines: true,
            spacing: {
              before: 240,
              after: 120,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
            outlineLevel: 1,
          },
        },
        {
          id: "Heading3",
          name: "Heading 3",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: {
            font: "Times New Roman",
            size: 26,
            bold: true,
            color: "000000",
          },
          paragraph: {
            keepNext: true,
            keepLines: true,
            spacing: {
              before: 120,
              after: 120,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
            outlineLevel: 2,
          },
        },
        {
          id: "ThanBai",
          name: "ThanBai",
          basedOn: "Normal",
          run: { size: CO_CHU },
          paragraph: {
            alignment: AlignmentType.JUSTIFIED,
            indent: { firstLine: CM },
            spacing: {
              before: 120,
              after: 120,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "ThanDanhSach",
          name: "ThanDanhSach",
          basedOn: "Normal",
          run: { size: CO_CHU },
          paragraph: {
            alignment: AlignmentType.JUSTIFIED,
            spacing: {
              before: 120,
              after: 120,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "ChuThichHinh",
          name: "ChuThichHinh",
          basedOn: "Normal",
          run: { size: CO_CHU },
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: {
              before: 60,
              after: 240,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "ChuThichBang",
          name: "ChuThichBang",
          basedOn: "Normal",
          run: { size: CO_CHU },
          paragraph: {
            alignment: AlignmentType.CENTER,
            keepNext: true,
            keepLines: true,
            spacing: {
              before: 160,
              after: 60,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "Nguon",
          name: "Nguon",
          basedOn: "Normal",
          run: { size: 24, italics: true },
          paragraph: {
            alignment: AlignmentType.LEFT,
            spacing: {
              before: 30,
              after: 160,
              line: DONG_13,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "SauBang",
          name: "SauBang",
          basedOn: "Normal",
          run: { size: 12 },
          paragraph: {
            spacing: {
              before: 0,
              after: 120,
              line: 240,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "Ma",
          name: "Ma",
          basedOn: "Normal",
          run: { font: "Consolas", size: 16 },
          paragraph: {
            spacing: {
              before: 0,
              after: 0,
              line: 240,
              lineRule: LineRuleType.AUTO,
            },
            indent: { left: 284 },
            shading: { type: ShadingType.CLEAR, color: "auto", fill: "F2F2F2" },
          },
        },
        {
          id: "SauMa",
          name: "SauMa",
          basedOn: "Normal",
          run: { size: 12 },
          paragraph: {
            spacing: {
              before: 0,
              after: 120,
              line: 240,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "Anh",
          name: "Anh",
          basedOn: "Normal",
          paragraph: {
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: {
              before: 120,
              after: 0,
              line: 240,
              lineRule: LineRuleType.AUTO,
            },
          },
        },
        {
          id: "TieuDeDau",
          name: "TieuDeDau",
          basedOn: "Normal",
          run: { size: 36, bold: true },
          paragraph: {
            alignment: AlignmentType.CENTER,
            pageBreakBefore: true,
            spacing: { before: 0, after: 360 },
          },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: "cham",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "-",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 454, hanging: 284 } } },
            },
            {
              level: 1,
              format: LevelFormat.BULLET,
              text: "+",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 737, hanging: 284 } } },
            },
          ],
        },
        {
          reference: "so",
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "%1)",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 567, hanging: 397 } } },
            },
          ],
        },
        {
          reference: "tltk",
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "[%1]",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 567, hanging: 567 } } },
            },
          ],
        },
      ],
    },
    sections,
  });
}

// ---------------------------------------------------------------- chạy
const thuMuc = path.join(SP, "noi-dung");
const tep = fs
  .readdirSync(thuMuc)
  .filter((f) => f.endsWith(".txt"))
  .sort();
const BIEN = taoSoLieu();
let khoi = [];
const tepTestDaDung = new Set();
for (const f of tep) {
  const tho = fs.readFileSync(path.join(thuMuc, f), "utf8");
  for (const m of tho.matchAll(/\{=test:([\w.-]+)\}/g)) tepTestDaDung.add(m[1]);
  khoi = khoi.concat(phanTich(tienXuLy(tho, BIEN)));
}
// bảng số test theo tệp phải phủ mọi tệp test, không thì tổng trong bảng lệch tổng thật
for (const f of Object.keys(SL.theo_tep))
  if (!tepTestDaDung.has(f))
    CANH_BAO.push(
      `tệp test ${f} chưa có trong bảng số test theo tệp (09-phu-luc.txt)`,
    );
danhSo(khoi);
const soHinh = khoi.filter((b) => b.k === "img" || b.k === "imgl").length;
const soBang = khoi.filter((b) => b.k === "table").length;
const doc = taiLieu(dungKhoi(khoi));
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(RA, buf);
  const chu = khoi
    .map((b) => (typeof b.t === "string" ? b.t : ""))
    .join(" ")
    .split(/\s+/).length;
  console.log(
    `ghi ${RA}: ${buf.length} byte, ${tep.length} tệp nội dung, ${soHinh} hình, ${soBang} bảng, ~${chu} từ chữ thường`,
  );
  console.log(
    `số liệu tự động: ${SL.dat}/${SL.tong} test (${SL.ngay}), ${BIEN["so-tep-bang-chung"]} tệp bằng chứng, ${BIEN["so-ma-bang-chung"]} mã [BC]`,
  );
  for (const c of CANH_BAO) console.log("CẢNH BÁO: " + c);
});
