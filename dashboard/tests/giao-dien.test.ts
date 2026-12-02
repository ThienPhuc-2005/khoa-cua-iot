// Phần thuần của giao diện một app (giai đoạn D): đếm ngược khóa tạm v2, giờ của trangthai "giữ lại", đọc
// location.hash của thanh tab, tách tiêu đề cho mục lục tài liệu, chọn ô cửa cho bố cục Demo.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  conLaiKhoaTam,
  khoRong,
  lucTrangThai,
  xuLy,
  type Kho,
} from "../src/lib/kho.ts";
import { docHash } from "../src/lib/dinh-tuyen.ts";
import { chonCuaDemo, cuaChinhCua } from "../src/lib/cua-demo.ts";

const GOC = "khoacua/nhom3-a7f2/cua-gia";

function trangThai(them: Record<string, unknown>) {
  return JSON.stringify({
    t: null,
    boot: 3,
    cua: "khoa",
    che_do: "khoa_tam",
    sai: 5,
    so_the: 2,
    van_tay: true,
    so_van_tay: 2,
    fw: "gia-ts-2.0",
    nonce: "0123456789abcdef",
    uptime: 100,
    heap: 180000,
    con_lai: 60,
    muc_khoa: 2,
    hai_lop: false,
    ...them,
  });
}
const nhan = (noiDung: string, nhanLuc: number): Kho =>
  xuLy(khoRong(), { loai: "tin", topic: `${GOC}/trangthai`, noiDung, nhanLuc });

test("conLaiKhoaTam v2: con_lai trừ thời gian đã trôi từ lúc nhận; không âm", () => {
  const k = nhan(trangThai({}), 1_000_000);
  assert.equal(conLaiKhoaTam(k, "cua-gia", 1_000_000), 60);
  assert.equal(conLaiKhoaTam(k, "cua-gia", 1_010_400), 50); // 10,4 s trôi → làm tròn lên 50
  assert.equal(conLaiKhoaTam(k, "cua-gia", 1_100_000), 0);
  // Đồng hồ giao diện (nhích mỗi 1 s) cũ hơn lúc nhận vài trăm ms: không được thành 61
  assert.equal(conLaiKhoaTam(k, "cua-gia", 999_700), 60);
});

test("conLaiKhoaTam: tin GIỮ LẠI có giờ NTP thì tính theo giờ trong tin, không theo lúc server nhận", () => {
  // Thiết bị gửi lúc t = 1000 s (còn 60 s); server mới nhận lại bản giữ lại (retained) ở 1050 s
  const k = xuLy(khoRong(), {
    loai: "tin",
    topic: `${GOC}/trangthai`,
    noiDung: trangThai({ t: 1000 }),
    nhanLuc: 1_050_000,
    giuLai: true,
  });
  assert.equal(lucTrangThai(k.cua["cua-gia"]), 1_000_000);
  assert.equal(conLaiKhoaTam(k, "cua-gia", 1_050_000), 10);
});

test("conLaiKhoaTam: tin SỐNG có giờ NTP vẫn tính theo lúc server nhận (đồng hồ thiết bị lệch không làm sai, HT27)", () => {
  // Cùng tin như trên nhưng thiết bị vừa gửi: t lệch 50 s so với giờ máy (Velxio chạy chậm) không được trừ vào
  const k = nhan(trangThai({ t: 1000 }), 1_050_000);
  assert.equal(lucTrangThai(k.cua["cua-gia"]), 1_050_000);
  assert.equal(conLaiKhoaTam(k, "cua-gia", 1_050_000), 60);
});

test("conLaiKhoaTam: không khóa tạm → null; thiết bị v1 không có con_lai → tính từ sự kiện khoa_tam + 30 s", () => {
  assert.equal(
    conLaiKhoaTam(
      nhan(trangThai({ che_do: "thuong", con_lai: 0 }), 1),
      "cua-gia",
      1,
    ),
    null,
  );
  let k = nhan(trangThai({ con_lai: undefined, nonce: undefined }), 1_000_000);
  k = xuLy(k, {
    loai: "tin",
    topic: `${GOC}/nhatky`,
    noiDung: JSON.stringify({
      boot: 3,
      stt: 9,
      t: 1000,
      su_kien: "khoa_tam",
      sai: 5,
    }),
    nhanLuc: 1_000_000,
  });
  assert.equal(conLaiKhoaTam(k, "cua-gia", 1_012_000), 18);
});

test("docHash: tab + phần phụ; tab lạ / phần phụ lạ không lọt", () => {
  assert.deepEqual(docHash("#thong-ke"), { tab: "thong-ke", phu: "" });
  assert.deepEqual(docHash("#tai-lieu/mqtt"), { tab: "tai-lieu", phu: "mqtt" });
  assert.deepEqual(docHash("#mo-phong/demo"), { tab: "mo-phong", phu: "demo" });
  assert.deepEqual(docHash(""), { tab: "dieu-khien", phu: "" });
  assert.deepEqual(docHash("#khong-co"), { tab: "dieu-khien", phu: "" });
  assert.deepEqual(docHash("#tai-lieu/../../bi-mat"), {
    tab: "tai-lieu",
    phu: "",
  });
  assert.deepEqual(docHash("#tai-lieu/<img src=x>"), {
    tab: "tai-lieu",
    phu: "",
  });
});

// ----------------------------------------------------------------- vòng sửa 1 của giao diện
import { lyDoCoDau } from "../src/lib/ly-do.ts";
import { nhanQuyenKy } from "../src/lib/he-thong.ts";
import { trucTron } from "../src/components/BieuDo.tsx";

test("lyDoCoDau: câu cố định và câu có số của firmware / thiết bị giả ra có dấu; câu lạ giữ nguyên", () => {
  assert.equal(lyDoCoDau("The hop le"), "Thẻ hợp lệ");
  assert.equal(lyDoCoDau("Bat dien"), "Bật điện");
  assert.equal(lyDoCoDau("Mo tu xa (lenh ky)"), "Mở từ xa (lệnh ký)");
  assert.equal(
    lyDoCoDau("Sai 5 lan lien tiep, khoa 60 giay (muc 2)"),
    "Sai 5 lần liên tiếp, khóa 60 giây (bậc 2)",
  );
  assert.equal(
    lyDoCoDau("Hai lop: the DE:AD:BE:EF + van tay"),
    "Hai lớp: thẻ DE:AD:BE:EF + vân tay",
  );
  // snprintf "Mat cam bien van tay %s%s" với chuỗi rỗng để lại khoảng trắng thừa
  assert.equal(
    lyDoCoDau("Mat cam bien van tay  - 2 lop: the khong mo duoc"),
    "Mất cảm biến vân tay — 2 lớp: thẻ không mở được",
  );
  assert.equal(
    lyDoCoDau("Dang ky van tay ID 5 that bai: 2 lan quet khong khop"),
    "Đăng ký vân tay ID 5 thất bại: 2 lần quét không khớp",
  );
  assert.equal(lyDoCoDau("cau la chua co"), "cau la chua co");
});

test("nhanQuyenKy: mã quyền ký của server → câu dễ đọc", () => {
  assert.equal(nhanQuyenKy("duoc"), "được ký");
  assert.equal(nhanQuyenKy("mat_quyen_ky"), "mất quyền ký");
  assert.equal(
    nhanQuyenKy("may_khac_dang_ky (pid 4242)"),
    "máy khác đang ký (pid 4242)",
  );
  assert.equal(nhanQuyenKy("la"), "la");
});

test("trucTron: đỉnh trục sát giá trị lớn nhất (cột cao nhất > 2/3 vùng vẽ khi ≥ 4; trước đây chỉ ~51%), vạch là số nguyên", () => {
  assert.deepEqual(trucTron(27), { dinh: 30, buoc: 10 });
  assert.deepEqual(trucTron(51), { dinh: 60, buoc: 20 });
  assert.deepEqual(trucTron(0), { dinh: 1, buoc: 1 });
  assert.deepEqual(trucTron(1), { dinh: 1, buoc: 1 });
  assert.deepEqual(trucTron(3), { dinh: 3, buoc: 1 });
  for (let v = 1; v <= 2000; v++) {
    const { dinh, buoc } = trucTron(v);
    assert.ok(dinh >= v && v / dinh >= 0.5, `${v} → ${dinh}`);
    assert.ok(Number.isInteger(buoc) && dinh % buoc === 0, `${v} bước ${buoc}`);
    assert.ok(dinh / buoc <= 6, `${v}: ${dinh / buoc} khoảng lưới`);
    if (v >= 4) assert.ok(v / dinh > 2 / 3, `${v} → ${dinh}`);
  }
});

// ----------------------------------------------------------------- vòng sửa 2 của giao diện
import {
  THE_LA_UNG_VIEN,
  THE_MASTER,
  theLaChuaCo,
} from "../src/lib/the-gia.ts";
import {
  THE_LA,
  khoiDong,
  layHang,
  quetThe,
  vuaNoi,
  type MoiTruong,
} from "../may-chu/thiet-bi-gia/luat-cua.ts";
import { khoaCua, nonceMoi } from "../may-chu/ky-lenh.ts";
import { K_GOC_THU } from "./tien-ich.ts";

test("lyDoCoDau: lydo trùng tên khóa của prototype (__proto__, constructor…) trả về CHUỖI, không lọt object / hàm", () => {
  for (const s of [
    "__proto__",
    "constructor",
    "toString",
    "hasOwnProperty",
    "valueOf",
    " __proto__ ",
  ]) {
    const kq = lyDoCoDau(s);
    assert.equal(typeof kq, "string", s);
    assert.equal(kq, s);
  }
});

test("theLaChuaCo: UID không có trong danh sách thẻ, khác thẻ master; hết ứng viên thì sinh tiếp", () => {
  assert.equal(THE_LA, THE_LA_UNG_VIEN[0]); // luat-cua.ts dùng chung hằng, không viết cứng bản riêng
  assert.equal(theLaChuaCo([]), "12:34:56:78");
  assert.equal(theLaChuaCo(["12:34:56:78"]), "87:65:43:21");
  assert.equal(theLaChuaCo(["12:34:56:78".toLowerCase()]), "87:65:43:21");
  const day = [...THE_LA_UNG_VIEN];
  const u = theLaChuaCo(day);
  assert.ok(!day.includes(u as never) && u !== THE_MASTER, u);
  assert.match(u, /^[0-9A-F]{2}(:[0-9A-F]{2}){3}$/);
  // 20 thẻ (tối đa của cửa) gồm cả các UID sinh tiếp: vẫn ra UID mới
  const ds: string[] = [];
  for (let i = 0; i < 20; i++) ds.push(theLaChuaCo(ds));
  assert.equal(new Set(ds).size, 20);
  assert.ok(!ds.includes(theLaChuaCo(ds)));
});

test("thẻ lạ vẫn lạ sau khi thẻ lạ cũ được thêm bằng master: lần quẹt kế tiếp bị TỪ CHỐI, không mở cửa", () => {
  const kCua = khoaCua(K_GOC_THU, "nhom3-a7f2", "cua-gia");
  const e = (bayGio: number): MoiTruong => ({
    bayGio,
    gioThat: 1_800_000_000 + Math.floor(bayGio / 1000),
    nonceMoi,
    kCua,
  });
  let m = khoiDong("nhom3-a7f2", "cua-gia", null, e(0));
  m = layHang(vuaNoi(m, e(0))).may;
  // Quẹt master rồi quẹt "thẻ lạ" = thêm thẻ đó (đúng luật). Bản cũ viết cứng 12:34:56:78 nên từ đây nút
  // "Thẻ lạ" mở cửa.
  m = quetThe(m, THE_MASTER, e(1000));
  m = quetThe(m, theLaChuaCo(m.the), e(2000));
  assert.ok(m.the.includes("12:34:56:78"));
  m = layHang(m).may;
  const la = theLaChuaCo(m.the);
  assert.notEqual(la, "12:34:56:78");
  m = quetThe(m, la, e(10_000));
  assert.equal(m.cuaMo, false);
  assert.equal(m.sai, 1);
  const nhatKy = m.hang
    .filter((t) => t.kenh === "nhatky")
    .map((t) => JSON.parse(t.noiDung) as { su_kien: string; ma?: string });
  assert.deepEqual(
    nhatKy.map((s) => [s.su_kien, s.ma]),
    [["tu_choi", la]],
  );
});

// Bố cục Demo (tab Mô phỏng) ở 1024×768: chỉ ô Cửa chính để nhật ký nằm ngay bên dưới; cua-gia tắt thì ẩn
test("chonCuaDemo: mặc định cửa chính; Mọi cửa chỉ thêm cửa đang online", () => {
  const ds = ["cua-chinh", "cua-gia"];
  const ketNoi = (k: Kho, cua: string, gt: string) =>
    xuLy(k, {
      loai: "tin",
      topic: `khoacua/nhom3-a7f2/${cua}/ketnoi`,
      noiDung: gt,
      nhanLuc: 1,
    });
  let k = khoRong();
  assert.equal(cuaChinhCua(ds), "cua-chinh");
  assert.equal(cuaChinhCua([]), "");
  assert.deepEqual(chonCuaDemo(ds, k, "cua-chinh"), {
    hien: ["cua-chinh"],
    an: [],
  });
  // Mọi cửa, cua-gia chưa từng báo (chưa rõ) / offline → ẩn, ghi vào `an`
  assert.deepEqual(chonCuaDemo(ds, k, ""), {
    hien: ["cua-chinh"],
    an: ["cua-gia"],
  });
  k = ketNoi(k, "cua-gia", "offline");
  assert.deepEqual(chonCuaDemo(ds, k, ""), {
    hien: ["cua-chinh"],
    an: ["cua-gia"],
  });
  k = ketNoi(k, "cua-gia", "online");
  assert.deepEqual(chonCuaDemo(ds, k, ""), {
    hien: ["cua-chinh", "cua-gia"],
    an: [],
  });
  // Chọn đích danh cua-gia thì hiện dù offline; cửa không có trong danh sách → như Mọi cửa
  k = ketNoi(k, "cua-gia", "offline");
  assert.deepEqual(chonCuaDemo(ds, k, "cua-gia"), {
    hien: ["cua-gia"],
    an: [],
  });
  assert.deepEqual(chonCuaDemo(ds, k, "cua-la"), {
    hien: ["cua-chinh"],
    an: ["cua-gia"],
  });
});
