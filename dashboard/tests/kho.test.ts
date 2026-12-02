// Chạy: npm test   — kiểm luật của kho dữ liệu, không cần broker.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  conLaiKhoaTam,
  khoRong,
  lucBatDauKhoaTam,
  lucTrangThai,
  thoiDiem,
  xuLy,
  type Kho,
} from "../src/lib/kho.ts";

const GOC = "khoacua/nhom3-a7f2/cua-chinh";

function suKien(stt: number, them: Record<string, unknown> = {}) {
  return JSON.stringify({
    boot: 1,
    stt,
    t: 1790000000 + stt,
    su_kien: "mo",
    cach: "the",
    ma: "DE:AD:BE:EF",
    lydo: "x",
    sai: 0,
    ...them,
  });
}
function nhan(
  kho: Kho,
  kenh: string,
  noiDung: string,
  nhanLuc = 1790000100_000,
): Kho {
  return xuLy(kho, { loai: "tin", topic: `${GOC}/${kenh}`, noiDung, nhanLuc });
}

test("canhbao là bản sao: không thêm dòng, chỉ bật cờ cảnh báo", () => {
  let k = nhan(khoRong(), "nhatky", suKien(1, { su_kien: "khoa_tam" }));
  k = nhan(k, "canhbao", suKien(1, { su_kien: "khoa_tam" }));
  assert.equal(k.nhatKy.length, 1);
  assert.equal(k.nhatKy[0].loai === "su_kien" && k.nhatKy[0].canhBao, true);
});

test("stt nhảy cóc cùng boot -> thêm một dòng 'thiếu' đúng khoảng", () => {
  let k = nhan(khoRong(), "nhatky", suKien(7));
  k = nhan(k, "nhatky", suKien(10));
  const thieu = k.nhatKy.filter((d) => d.loai === "thieu");
  assert.equal(thieu.length, 1);
  assert.deepEqual(
    thieu[0].loai === "thieu" && [thieu[0].tu, thieu[0].den],
    [8, 9],
  );
  assert.equal(k.nhatKy[0].loai, "su_kien"); // sự kiện mới đứng trên chỗ thiếu
});

test("đổi boot hoặc lần đầu thấy cửa giữa chừng thì KHÔNG báo thiếu", () => {
  let k = nhan(khoRong(), "nhatky", suKien(5)); // dashboard mở muộn
  k = nhan(
    k,
    "nhatky",
    JSON.stringify({ boot: 2, stt: 3, t: null, su_kien: "khoi_dong", sai: 0 }),
  );
  assert.equal(k.nhatKy.filter((d) => d.loai === "thieu").length, 0);
});

test("tin trùng (broker gửi lại) không nhân đôi", () => {
  let k = nhan(khoRong(), "nhatky", suKien(1));
  k = nhan(k, "nhatky", suKien(1));
  assert.equal(k.nhatKy.length, 1);
});

test("tin gửi bù sau khi rớt mạng xếp theo giờ xảy ra, không theo giờ nhận", () => {
  let k = nhan(khoRong(), "nhatky", suKien(1, { t: 1790000050 }));
  k = nhan(k, "nhatky", suKien(2, { t: 1790000010 })); // tới sau nhưng xảy ra trước
  assert.deepEqual(k.nhatKy.map(thoiDiem), [1790000050, 1790000010]);
});

test("t = null thì dùng giờ nhận", () => {
  const k = nhan(khoRong(), "nhatky", suKien(1, { t: null }), 1790000123_000);
  assert.equal(thoiDiem(k.nhatKy[0]), 1790000123);
});

test("tin sai hợp đồng vào danh sách tin sai, không vào nhật ký", () => {
  let k = nhan(khoRong(), "nhatky", suKien(1, { su_kien: "bay_mau" }));
  k = nhan(k, "trangthai", "{khong phai json");
  k = nhan(k, "ketnoi", "song");
  assert.equal(k.nhatKy.length, 0);
  assert.equal(k.tinSai.length, 3);
  assert.match(k.tinSai[2].loi, /su_kien/);
});

test("lệnh: có phản hồi đúng id -> ghi kết quả; quá giờ -> báo không trả lời", () => {
  let k = xuLy(khoRong(), {
    loai: "gui_lenh",
    id: "a1",
    cua: "cua-chinh",
    lenh: "mo",
    luc: 0,
  });
  k = nhan(
    k,
    "phanhoi",
    JSON.stringify({ id: "a1", ok: true, lydo: "Da mo cua", t: 1 }),
  );
  assert.equal(k.ketQua["cua-chinh"].ok, true);
  assert.deepEqual(k.lenhCho, {});
  k = xuLy(k, { loai: "het_gio", id: "a1", luc: 1 }); // đã trả lời rồi -> bỏ qua
  assert.equal(k.ketQua["cua-chinh"].ok, true);

  k = xuLy(k, {
    loai: "gui_lenh",
    id: "b2",
    cua: "cua-chinh",
    lenh: "huy_khoa_tam",
    luc: 2,
  });
  k = nhan(
    k,
    "phanhoi",
    JSON.stringify({ id: "nguoi-khac", ok: true, lydo: "x", t: 1 }),
  );
  assert.ok(k.lenhCho.b2);
  k = xuLy(k, { loai: "het_gio", id: "b2", luc: 3 });
  assert.equal(k.ketQua["cua-chinh"].ok, false);
});

test("đếm ngược khóa tạm lấy từ sự kiện khoa_tam cùng boot", () => {
  let k = nhan(
    khoRong(),
    "nhatky",
    suKien(4, { su_kien: "khoa_tam", t: 1790000444 }),
  );
  const tt = {
    t: 1790000444,
    boot: 1,
    cua: "khoa",
    che_do: "khoa_tam",
    sai: 5,
    so_the: 1,
    van_tay: true,
    so_van_tay: 1,
    fw: "x",
  };
  k = nhan(k, "trangthai", JSON.stringify(tt));
  assert.equal(lucBatDauKhoaTam(k, "cua-chinh"), 1790000444);
  k = nhan(k, "trangthai", JSON.stringify({ ...tt, che_do: "thuong" }));
  assert.equal(lucBatDauKhoaTam(k, "cua-chinh"), null);
});

test("xóa lịch sử không làm báo thiếu oan ở tin kế tiếp", () => {
  let k = nhan(khoRong(), "nhatky", suKien(3));
  k = xuLy(k, { loai: "xoa_lich_su" });
  k = nhan(k, "nhatky", suKien(9));
  assert.equal(k.nhatKy.length, 1);
});

test("bộ đếm bị xóa (Velxio Run xóa flash): boot 1 lại từ đầu vẫn hiện đủ, không báo thiếu", () => {
  let k = khoRong();
  for (let i = 1; i <= 5; i++)
    k = nhan(k, "nhatky", suKien(i), 1790000000_000 + i);
  const SAU = 1790007200_000; // 2 giờ sau, chạy lại
  const khoiDong = JSON.stringify({
    boot: 1,
    stt: 1,
    t: null,
    su_kien: "khoi_dong",
    cach: "he_thong",
    lydo: "Bat dien",
    sai: 0,
  });
  k = nhan(k, "nhatky", khoiDong, SAU);
  k = nhan(k, "nhatky", suKien(2, { t: 1790007205 }), SAU + 5000);
  k = nhan(k, "nhatky", suKien(3, { t: 1790007206 }), SAU + 6000);
  assert.equal(k.nhatKy.filter((d) => d.loai === "su_kien").length, 8);
  assert.equal(k.nhatKy.filter((d) => d.loai === "thieu").length, 0);
});

test("cùng nội dung nhưng cách xa nhau (hai lần Run, khoi_dong chưa có giờ) là hai sự kiện", () => {
  const khoiDong = JSON.stringify({
    boot: 1,
    stt: 1,
    t: null,
    su_kien: "khoi_dong",
    cach: "he_thong",
    lydo: "Bat dien",
    sai: 0,
  });
  let k = nhan(khoRong(), "nhatky", khoiDong, 1790000000_000);
  k = nhan(k, "canhbao", khoiDong, 1790000000_050); // bản sao -> gộp
  k = nhan(k, "nhatky", khoiDong, 1790003600_000); // chạy lại 1 giờ sau -> dòng mới
  assert.equal(k.nhatKy.length, 2);
  assert.equal(new Set(k.nhatKy.map((d) => d.khoa)).size, 2);
});

// Sửa HT18 (firmware nop-2.3): bản gửi lại mang "gui_lai": true, có thể tới lâu sau tin gốc.
test("bản gửi lại trùng tin gốc (tới sau 5 phút) không thêm dòng; nội dung so trừ cờ gui_lai", () => {
  let k = nhan(khoRong(), "nhatky", suKien(4), 1790000100_000);
  k = nhan(k, "nhatky", suKien(4, { gui_lai: true }), 1790000400_000);
  assert.equal(k.nhatKy.length, 1);
  assert.equal(k.nhatKy.filter((d) => d.loai === "thieu").length, 0);
});

test("bản gửi lại của tin đã mất: thêm sự kiện, stt nối tiếp, không báo thiếu", () => {
  let k = nhan(khoRong(), "nhatky", suKien(4), 1790000100_000);
  k = nhan(k, "nhatky", suKien(5, { gui_lai: true }), 1790000170_000);
  k = nhan(k, "nhatky", suKien(6, { gui_lai: true }), 1790000170_010);
  k = nhan(k, "nhatky", suKien(7), 1790000170_020);
  assert.equal(k.nhatKy.filter((d) => d.loai === "su_kien").length, 4);
  assert.equal(k.nhatKy.filter((d) => d.loai === "thieu").length, 0);
  const dong5 = k.nhatKy.find((d) => d.loai === "su_kien" && d.tin.stt === 5);
  assert.equal(dong5?.loai === "su_kien" && dong5.tin.gui_lai, true);
});

test("bản gửi lại tới SAU tin mới hơn: lấp đúng chỗ thiếu, mốc stt không lùi", () => {
  let k = nhan(khoRong(), "nhatky", suKien(4));
  k = nhan(k, "nhatky", suKien(8)); // thiếu 5..7
  k = nhan(k, "nhatky", suKien(6, { gui_lai: true })); // lấp giữa -> còn 5 và 7
  let thieu = k.nhatKy.filter((d) => d.loai === "thieu");
  assert.deepEqual(
    thieu.map((d) => d.loai === "thieu" && [d.tu, d.den]).sort(),
    [
      [5, 5],
      [7, 7],
    ],
  );
  k = nhan(k, "nhatky", suKien(5, { gui_lai: true }));
  k = nhan(k, "nhatky", suKien(7, { gui_lai: true }));
  thieu = k.nhatKy.filter((d) => d.loai === "thieu");
  assert.equal(thieu.length, 0);
  k = nhan(k, "nhatky", suKien(9)); // mốc vẫn là 8 -> 9 liền, không báo thiếu
  assert.equal(k.nhatKy.filter((d) => d.loai === "thieu").length, 0);
  assert.equal(k.nhatKy.filter((d) => d.loai === "su_kien").length, 6);
});

test("bản gửi lại không giờ (t = null) chỉ gộp trong 15 phút: lần Run khác của Velxio vẫn là dòng mới", () => {
  const kd = {
    t: null,
    su_kien: "khoi_dong",
    cach: "he_thong",
    ma: undefined,
    lydo: "Bat dien",
  };
  let k = nhan(khoRong(), "nhatky", suKien(1, kd), 1790000000_000);
  k = nhan(k, "nhatky", suKien(1, { ...kd, gui_lai: true }), 1790000600_000); // 10 phút: trùng
  assert.equal(k.nhatKy.length, 1);
  k = nhan(k, "nhatky", suKien(1, { ...kd, gui_lai: true }), 1790003600_000); // 1 giờ: dòng mới
  assert.equal(k.nhatKy.length, 2);
});

// HT27: đồng hồ ESP32 ảo của Velxio chạy chậm ≈ 5 % -> sau 30 phút `t` của thiết bị trễ ~100 s so với giờ máy.
const TT_KHOA_TAM = {
  boot: 1,
  cua: "khoa",
  che_do: "khoa_tam",
  sai: 5,
  so_the: 1,
  van_tay: true,
  so_van_tay: 1,
  fw: "nop-2.3",
  nonce: "a1b2c3d4e5f60718",
  con_lai: 30,
  muc_khoa: 1,
};
const NHAN = 1790001000_000; // lúc server nhận (ms, giờ máy)

test("HT27: tin trangthai SỐNG tính tuổi + đếm ngược theo lúc server nhận, không theo t lệch 100 s", () => {
  const t = NHAN / 1000 - 100; // đồng hồ thiết bị chậm 100 s
  const k = nhan(
    khoRong(),
    "trangthai",
    JSON.stringify({ ...TT_KHOA_TAM, t }),
    NHAN,
  );
  assert.equal(lucTrangThai(k.cua["cua-chinh"]), NHAN);
  // Vừa khóa: còn đủ 30 s (bản cũ tính theo t: 30 - 100 -> "còn 0 s")
  assert.equal(conLaiKhoaTam(k, "cua-chinh", NHAN), 30);
  assert.equal(conLaiKhoaTam(k, "cua-chinh", NHAN + 1000), 29);
  assert.equal(conLaiKhoaTam(k, "cua-chinh", NHAN + 12_400), 18);
  assert.equal(conLaiKhoaTam(k, "cua-chinh", NHAN + 31_000), 0);
  // Tuổi nhịp sống ngay sau khi nhận = 0 s (bản cũ: 100 s > 75 s -> "quá nhịp, thiết bị treo?")
  assert.equal(NHAN + 2000 - lucTrangThai(k.cua["cua-chinh"])!, 2000);
  // Đồng hồ thiết bị NHANH 100 s cũng không đổi kết quả
  const k2 = nhan(
    khoRong(),
    "trangthai",
    JSON.stringify({ ...TT_KHOA_TAM, t: NHAN / 1000 + 100 }),
    NHAN,
  );
  assert.equal(conLaiKhoaTam(k2, "cua-chinh", NHAN + 1000), 29);
});

test("tin trangthai GIỮ LẠI (broker cất) tính tuổi theo t của tin, không muộn hơn lúc nhận", () => {
  const cu = NHAN / 1000 - 86_400; // cất từ hôm qua, server vừa khởi động mới nhận
  let k = xuLy(khoRong(), {
    loai: "tin",
    topic: `${GOC}/trangthai`,
    noiDung: JSON.stringify({ ...TT_KHOA_TAM, t: cu }),
    nhanLuc: NHAN,
    giuLai: true,
  });
  assert.equal(k.cua["cua-chinh"].trangThaiGiuLai, true);
  assert.equal(lucTrangThai(k.cua["cua-chinh"]), cu * 1000);
  assert.equal(conLaiKhoaTam(k, "cua-chinh", NHAN), 0); // khóa tạm từ hôm qua đã hết
  // t sau lúc nhận (đồng hồ thiết bị nhanh): kẹp về lúc nhận
  k = xuLy(khoRong(), {
    loai: "tin",
    topic: `${GOC}/trangthai`,
    noiDung: JSON.stringify({ ...TT_KHOA_TAM, t: NHAN / 1000 + 50 }),
    nhanLuc: NHAN,
    giuLai: true,
  });
  assert.equal(lucTrangThai(k.cua["cua-chinh"]), NHAN);
  // Không có t: dùng lúc nhận
  k = xuLy(khoRong(), {
    loai: "tin",
    topic: `${GOC}/trangthai`,
    noiDung: JSON.stringify({ ...TT_KHOA_TAM, t: null }),
    nhanLuc: NHAN,
    giuLai: true,
  });
  assert.equal(lucTrangThai(k.cua["cua-chinh"]), NHAN);
});

test("tin sống tới sau bản giữ lại thì bỏ cờ giữ lại, về tính theo lúc nhận", () => {
  let k = xuLy(khoRong(), {
    loai: "tin",
    topic: `${GOC}/trangthai`,
    noiDung: JSON.stringify({ ...TT_KHOA_TAM, t: NHAN / 1000 - 500 }),
    nhanLuc: NHAN,
    giuLai: true,
  });
  k = nhan(
    k,
    "trangthai",
    JSON.stringify({ ...TT_KHOA_TAM, t: NHAN / 1000 - 40, con_lai: 25 }),
    NHAN + 60_000,
  );
  assert.equal(k.cua["cua-chinh"].trangThaiGiuLai, false);
  assert.equal(lucTrangThai(k.cua["cua-chinh"]), NHAN + 60_000);
  assert.equal(conLaiKhoaTam(k, "cua-chinh", NHAN + 65_000), 20);
});
