// Sinh docx từ tệp chữ: node tao-ban-viet-lai.cjs [tệp vào] [tệp ra] (tương đối với thư mục này).
// Mặc định: ban-viet-lai-2.txt -> Ket-qua-va-dinh-huong-giai-doan-2.docx.
// Cú pháp: "# " đầu đề 1, "## " đầu đề 2, "### " đầu đề 3, "BANG: tên" rồi các dòng "| ... |" (dòng đầu là tiêu đề),
// "NGUON: ..." dòng nguồn dưới bảng, "HINH: đường dẫn | chú thích | rộng px (không bắt buộc)", còn lại là đoạn văn.
// Định dạng giống Ket-qua-dat-duoc.docx: A4, lề 3/2/2/2 cm, Times New Roman 13, giãn dòng 1,3.
const fs = require("fs");
const path = require("path");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  HeadingLevel,
  AlignmentType,
  WidthType,
  BorderStyle,
  Footer,
  PageNumber,
} = require("../word/node_modules/docx");

const DIR = __dirname;
const VAO = path.join(DIR, process.argv[2] || "ban-viet-lai-2.txt");
const RA = path.join(
  DIR,
  process.argv[3] || "Ket-qua-va-dinh-huong-giai-doan-2.docx",
);
const FONT = "Times New Roman";
const RONG = 11906 - 1701 - 1134; // bề rộng vùng chữ, twip

const kichThuocPng = (buf) => ({
  w: buf.readUInt32BE(16),
  h: buf.readUInt32BE(20),
});

function oBang(chu, dau) {
  return new TableCell({
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    shading: dau ? { fill: "E7E6E6" } : undefined,
    children: [
      new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { firstLine: 0 },
        spacing: { before: 0, after: 0, line: 264 },
        children: [new TextRun({ text: chu, size: 22, bold: dau })],
      }),
    ],
  });
}

function bang(dong) {
  const hang = dong.map((d) =>
    d
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((o) => o.trim()),
  );
  const soCot = hang[0].length;
  // Cột nhiều chữ thì rộng hơn
  const nang = Array.from({ length: soCot }, (_, c) =>
    Math.min(
      60,
      Math.max(
        6,
        hang.reduce((t, h) => t + (h[c] || "").length, 0) / hang.length,
      ),
    ),
  );
  // Cột nào cũng đủ chỗ cho từ dài nhất, kẻo Word bẻ chữ theo chiều dọc; phần dư chia theo độ nặng
  const toiThieu = Array.from({ length: soCot }, (_, c) => {
    const tuDai = Math.max(
      ...hang.flatMap((h) => (h[c] || "").split(/\s+/).map((t) => t.length)),
    );
    return Math.min(1600, tuDai * 130 + 240);
  });
  const tong = nang.reduce((a, b) => a + b, 0);
  const du = RONG - toiThieu.reduce((a, b) => a + b, 0);
  const rong = nang.map((n, c) => toiThieu[c] + Math.round((du * n) / tong));
  const vien = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
  return new Table({
    width: { size: RONG, type: WidthType.DXA },
    columnWidths: rong,
    borders: {
      top: vien,
      bottom: vien,
      left: vien,
      right: vien,
      insideHorizontal: vien,
      insideVertical: vien,
    },
    rows: hang.map(
      (h, i) =>
        new TableRow({
          tableHeader: i === 0,
          cantSplit: true,
          children: h.map((o) => oBang(o, i === 0)),
        }),
    ),
  });
}

const dongs = fs.readFileSync(VAO, "utf8").replace(/\r/g, "").split("\n");
const con = [];
let soBang = 0;
let soHinh = 0;

for (let i = 0; i < dongs.length; i++) {
  const d = dongs[i].trim();
  if (!d) continue;
  if (d.startsWith("### "))
    con.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_3,
        children: [new TextRun(d.slice(4))],
      }),
    );
  else if (d.startsWith("## "))
    con.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun(d.slice(3))],
      }),
    );
  else if (d.startsWith("# "))
    con.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun(d.slice(2))],
      }),
    );
  else if (d.startsWith("BANG: ")) {
    soBang++;
    con.push(
      new Paragraph({
        keepNext: true,
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        spacing: { before: 160, after: 80 },
        children: [
          new TextRun({
            text: `Bảng ${soBang}. ${d.slice(6)}`,
            bold: true,
            size: 24,
          }),
        ],
      }),
    );
    const dongBang = [];
    while (i + 1 < dongs.length && dongs[i + 1].trim().startsWith("|"))
      dongBang.push(dongs[++i]);
    con.push(bang(dongBang));
    if (!(i + 1 < dongs.length && dongs[i + 1].trim().startsWith("NGUON: "))) {
      con.push(
        new Paragraph({ spacing: { before: 0, after: 120 }, children: [] }),
      );
    }
  } else if (d.startsWith("NGUON: ")) {
    con.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { firstLine: 0 },
        spacing: { before: 60, after: 200, line: 264 },
        children: [new TextRun({ text: d.slice(7), italics: true, size: 22 })],
      }),
    );
  } else if (d.startsWith("HINH: ")) {
    soHinh++;
    const [tep, chuThich, rongDat] = d
      .slice(6)
      .split("|")
      .map((s) => s.trim());
    const buf = fs.readFileSync(path.join(DIR, tep));
    const { w, h } = kichThuocPng(buf);
    const rongPx = Math.min(Number(rongDat) || 600, w);
    con.push(
      new Paragraph({
        keepNext: true,
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        spacing: { before: 120, after: 60, line: 240, lineRule: "auto" },
        children: [
          new ImageRun({
            type: "png",
            data: buf,
            transformation: {
              width: rongPx,
              height: Math.round((h * rongPx) / w),
            },
          }),
        ],
      }),
    );
    con.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        indent: { firstLine: 0 },
        spacing: { before: 0, after: 200, line: 276 },
        children: [
          new TextRun({
            text: `Hình ${soHinh}. ${chuThich}`,
            italics: true,
            size: 24,
          }),
        ],
      }),
    );
  } else {
    con.push(new Paragraph({ children: [new TextRun(d)] }));
  }
}

const dauDe = (
  id,
  ten,
  size,
  { bold = true, italics = false, align, before },
) => ({
  id,
  name: ten,
  basedOn: "Normal",
  next: "Normal",
  quickFormat: true,
  run: { font: FONT, size, bold, italics, color: "000000" },
  paragraph: {
    alignment: align,
    keepNext: true,
    indent: { firstLine: 0 },
    spacing: { before, after: 120 },
  },
});

const doc = new Document({
  creator: "Nguyễn Văn Thiên Phúc",
  title: "Các kết quả đã đạt được và định hướng giai đoạn 2",
  styles: {
    paragraphStyles: [
      {
        id: "Normal",
        name: "Normal",
        quickFormat: true,
        run: { font: FONT, size: 26 },
        paragraph: {
          alignment: AlignmentType.JUSTIFIED,
          indent: { firstLine: 567 },
          spacing: { before: 0, after: 120, line: 312 },
        },
      },
      dauDe("Heading1", "Heading 1", 30, {
        align: AlignmentType.CENTER,
        before: 0,
      }),
      dauDe("Heading2", "Heading 2", 26, {
        align: AlignmentType.LEFT,
        before: 240,
      }),
      dauDe("Heading3", "Heading 3", 26, {
        italics: true,
        align: AlignmentType.LEFT,
        before: 240,
      }),
    ],
  },
  sections: [
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1134, right: 1134, bottom: 1134, left: 1701 },
        },
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              indent: { firstLine: 0 },
              children: [
                new TextRun({ children: [PageNumber.CURRENT], size: 24 }),
              ],
            }),
          ],
        }),
      },
      children: con,
    },
  ],
});

Packer.toBuffer(doc).then((b) => {
  fs.writeFileSync(RA, b);
  console.log(
    `Đã ghi ${RA}: ${soBang} bảng, ${soHinh} hình, ${con.length} khối`,
  );
});
