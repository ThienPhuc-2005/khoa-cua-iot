// Đăng nhập web (may-chu/dang-nhap.ts): tạo mật khẩu lần đầu, đúng / sai, khóa sau 5 lần (theo IP + toàn
// cục), hết hạn 12 h, đăng xuất, file hỏng không bị coi là "chưa có mật khẩu".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  KHOA_MS,
  PHIEN_MS,
  cookiePhien,
  cookieXoa,
  taoDangNhap,
} from "../may-chu/dang-nhap.ts";
import { tinhTotp } from "../may-chu/totp.ts";
import { thuMucTam } from "./tien-ich.ts";

const NHANH = { N: 1024, r: 8, p: 1 }; // scrypt nhẹ cho test (thật: N = 2^15)
const MK = "mat-khau-thu-123";

function dung() {
  const tm = thuMucTam("khoacua-dn-");
  const dongHo = { t: 1_800_000_000_000 };
  const duongDan = join(tm.duLieu, "tai-khoan-web.json");
  const dn = taoDangNhap({ duongDan, bayGio: () => dongHo.t, thamSo: NHANH });
  return { tm, dongHo, duongDan, dn };
}

test("lần đầu: chưa có mật khẩu; mật khẩu < 10 ký tự bị từ chối; tạo xong có phiên; tạo lần hai bị từ chối", async () => {
  const { tm, dn, duongDan } = dung();
  try {
    assert.equal(dn.daCoMatKhau(), false);
    assert.equal((await dn.dangNhap("quan_tri", MK, "127.0.0.1")).ok, false);
    const ngan = await dn.taoMatKhauDau("123456789", "127.0.0.1");
    assert.equal(ngan.ok, false);
    const kq = await dn.taoMatKhauDau(MK, "127.0.0.1");
    assert.ok(kq.ok);
    assert.equal(kq.phien.vaiTro, "quan_tri");
    assert.match(kq.id, /^[A-Za-z0-9_-]{43}$/); // 32 byte base64url
    assert.ok(dn.kiemPhien(kq.id));
    assert.equal(
      (await dn.taoMatKhauDau("mat-khau-khac-456", "127.0.0.1")).ok,
      false,
    );
    // File chỉ có băm scrypt + muối, không có mật khẩu
    const tep = readFileSync(duongDan, "utf8");
    assert.ok(!tep.includes(MK));
    const j = JSON.parse(tep);
    assert.equal(j.tai_khoan.quan_tri.thuat_toan, "scrypt");
    assert.match(j.tai_khoan.quan_tri.muoi, /^[0-9a-f]{32}$/);
  } finally {
    dn.dong();
    tm.don();
  }
});

test("đúng / sai mật khẩu; id phiên lạ hay sai dạng đều không qua; đăng xuất là hết phiên", async () => {
  const { tm, dn } = dung();
  try {
    await dn.taoMatKhauDau(MK, "127.0.0.1");
    const sai = await dn.dangNhap("quan_tri", "khong-dung-dau", "127.0.0.1");
    assert.deepEqual(sai, { ok: false, ma: "sai" });
    const dung = await dn.dangNhap("quan_tri", MK, "127.0.0.1");
    assert.ok(dung.ok);
    assert.equal(dn.kiemPhien("x".repeat(43)), null);
    assert.equal(dn.kiemPhien("abc"), null);
    assert.equal(dn.kiemPhien(null), null);
    const het: string[] = [];
    dn.ngheHetPhien((k) => het.push(k));
    dn.dangXuat(dung.id);
    assert.equal(dn.kiemPhien(dung.id), null);
    assert.deepEqual(het, [dung.phien.khoa]);
    // tài khoản "xem" chưa có: sai, không lộ là "không có tài khoản"
    assert.deepEqual(await dn.dangNhap("xem", MK, "127.0.0.1"), {
      ok: false,
      ma: "sai",
    });
  } finally {
    dn.dong();
    tm.don();
  }
});

test("sai 5 lần → khóa 5 phút; đang khóa thì mật khẩu đúng cũng không vào; hết 5 phút vào được", async () => {
  const { tm, dn, dongHo } = dung();
  try {
    await dn.taoMatKhauDau(MK, "127.0.0.1");
    for (let i = 1; i <= 4; i++)
      assert.equal(
        (await dn.dangNhap("quan_tri", `sai-lan-${i}-xx`, "127.0.0.1")).ok,
        false,
      );
    const lan5 = await dn.dangNhap("quan_tri", "sai-lan-5-xx", "127.0.0.1");
    assert.equal(lan5.ok, false);
    assert.equal(!lan5.ok && lan5.ma, "bi_khoa");
    assert.equal(!lan5.ok && lan5.conLaiGiay, KHOA_MS / 1000);
    const dungMaKhoa = await dn.dangNhap("quan_tri", MK, "127.0.0.1");
    assert.equal(!dungMaKhoa.ok && dungMaKhoa.ma, "bi_khoa");
    dongHo.t += KHOA_MS - 1000;
    assert.equal((await dn.dangNhap("quan_tri", MK, "127.0.0.1")).ok, false);
    dongHo.t += 1000;
    assert.equal((await dn.dangNhap("quan_tri", MK, "127.0.0.1")).ok, true);
  } finally {
    dn.dong();
    tm.don();
  }
});

test("khóa toàn cục: đổi qua lại 127.0.0.1 / ::1 không lách được giới hạn 5 lần", async () => {
  const { tm, dn } = dung();
  try {
    await dn.taoMatKhauDau(MK, "127.0.0.1");
    for (const ip of ["127.0.0.1", "::1", "127.0.0.1", "::1"])
      await dn.dangNhap("quan_tri", "sai-sai-sai", ip);
    const lan5 = await dn.dangNhap("quan_tri", "sai-sai-sai", "::1");
    assert.equal(!lan5.ok && lan5.ma, "bi_khoa");
    const ipKhac = await dn.dangNhap("quan_tri", MK, "10.0.0.9");
    assert.equal(
      !ipKhac.ok && ipKhac.ma,
      "bi_khoa",
      "IP chưa sai lần nào cũng bị khóa toàn cục",
    );
  } finally {
    dn.dong();
    tm.don();
  }
});

test("gửi SONG SONG không vượt được giới hạn 5 lần: 10 lần sai + mật khẩu đúng đứng cuối → vẫn bị khóa", async () => {
  const { tm, dn } = dung();
  try {
    await dn.taoMatKhauDau(MK, "127.0.0.1");
    const kq = await Promise.all([
      ...Array.from({ length: 10 }, (_, i) =>
        dn.dangNhap("quan_tri", `doan-song-song-${i}`, "127.0.0.1"),
      ),
      dn.dangNhap("quan_tri", MK, "127.0.0.1"),
    ]);
    const ma = kq.map((k) => (k.ok ? "ok" : k.ma));
    // Lần lượt: 4 lần sai được kiểm thật, lần 5 khóa, mọi lần sau (kể cả mật khẩu đúng) không được kiểm
    assert.deepEqual(ma, [
      "sai",
      "sai",
      "sai",
      "sai",
      ...Array<string>(7).fill("bi_khoa"),
    ]);
  } finally {
    dn.dong();
    tm.don();
  }
});

test("đổi mật khẩu gửi song song: lần đoán mật khẩu cũ thứ 6 trở đi không được kiểm", async () => {
  const { tm, dn } = dung();
  try {
    const dau = await dn.taoMatKhauDau(MK, "127.0.0.1");
    assert.ok(dau.ok);
    const kq = await Promise.all([
      ...Array.from({ length: 6 }, (_, i) =>
        dn.doiMatKhau(dau.phien, `doan-cu-${i}`, "mat-khau-moi-123", "::1"),
      ),
      dn.doiMatKhau(dau.phien, MK, "mat-khau-moi-123", "::1"),
    ]);
    assert.equal(
      kq.filter((k) => !k.ok && k.loi === "mật khẩu cũ không đúng").length,
      5,
    );
    const cuoi = kq[kq.length - 1];
    assert.equal(
      !cuoi.ok && cuoi.loi,
      "đang bị khóa",
      "mật khẩu cũ đúng đứng cuối vẫn bị chặn",
    );
  } finally {
    dn.dong();
    tm.don();
  }
});

test("phiên hết hạn tuyệt đối sau 12 h (dù đang dùng)", async () => {
  const { tm, dn, dongHo } = dung();
  try {
    const kq = await dn.taoMatKhauDau(MK, "127.0.0.1");
    assert.ok(kq.ok);
    dongHo.t += PHIEN_MS - 1;
    assert.ok(dn.kiemPhien(kq.id));
    assert.ok(dn.conSong(kq.phien.khoa));
    dongHo.t += 1;
    assert.equal(dn.kiemPhien(kq.id), null);
    assert.equal(dn.conSong(kq.phien.khoa), false);
  } finally {
    dn.dong();
    tm.don();
  }
});

test("đổi mật khẩu: cần mật khẩu cũ, đóng các phiên khác; tài khoản xem chỉ quản trị đặt được", async () => {
  const { tm, dn } = dung();
  try {
    const a = await dn.taoMatKhauDau(MK, "127.0.0.1");
    assert.ok(a.ok);
    const b = await dn.dangNhap("quan_tri", MK, "127.0.0.1");
    assert.ok(b.ok);
    assert.equal(
      (
        await dn.doiMatKhau(
          a.phien,
          "sai-roi-sai-roi",
          "mat-khau-moi-789",
          "127.0.0.1",
        )
      ).ok,
      false,
    );
    assert.equal(
      (await dn.doiMatKhau(a.phien, MK, "ngan", "127.0.0.1")).ok,
      false,
    );
    assert.equal(
      (await dn.doiMatKhau(a.phien, MK, "mat-khau-moi-789", "127.0.0.1")).ok,
      true,
    );
    assert.ok(dn.kiemPhien(a.id), "phiên đang đổi giữ nguyên");
    assert.equal(dn.kiemPhien(b.id), null, "phiên khác bị đóng");
    assert.equal((await dn.dangNhap("quan_tri", MK, "127.0.0.1")).ok, false);
    assert.equal(
      (await dn.dangNhap("quan_tri", "mat-khau-moi-789", "127.0.0.1")).ok,
      true,
    );

    assert.equal(
      (await dn.datMatKhauXem(a.phien, "mat-khau-xem-000")).ok,
      true,
    );
    const x = await dn.dangNhap("xem", "mat-khau-xem-000", "127.0.0.1");
    assert.ok(x.ok);
    assert.equal(x.phien.vaiTro, "xem");
    assert.equal(
      (await dn.datMatKhauXem(x.phien, null)).ok,
      false,
      "xem không tự đổi được",
    );
    assert.equal((await dn.datMatKhauXem(a.phien, null)).ok, true);
    assert.equal(
      dn.kiemPhien(x.id),
      null,
      "bỏ tài khoản xem → phiên xem bị đóng",
    );
    assert.equal(dn.coTaiKhoanXem(), false);
  } finally {
    dn.dong();
    tm.don();
  }
});

test("mật khẩu lưu bền qua lần khởi động; file hỏng thì ném lỗi chứ không mở màn tạo mật khẩu", async () => {
  const { tm, dn, duongDan } = dung();
  try {
    await dn.taoMatKhauDau(MK, "127.0.0.1");
    dn.dong();
    const dn2 = taoDangNhap({ duongDan, thamSo: NHANH });
    assert.equal(dn2.daCoMatKhau(), true);
    assert.equal((await dn2.dangNhap("quan_tri", MK, "127.0.0.1")).ok, true);
    dn2.dong();
    writeFileSync(duongDan, "{hong");
    assert.throws(() => taoDangNhap({ duongDan, thamSo: NHANH }), /hỏng/);
    writeFileSync(
      duongDan,
      JSON.stringify({ phien_ban: 1, tai_khoan: { quan_tri: { la: 1 } } }),
    );
    assert.throws(
      () => taoDangNhap({ duongDan, thamSo: NHANH }),
      /sai định dạng/,
    );
  } finally {
    tm.don();
  }
});

test("cookie phiên: HttpOnly, SameSite=Strict, Path=/, 12 h; anToan=true gắn Secure", () => {
  const c = cookiePhien("A".repeat(43));
  assert.match(c, /^khoacua_phien=A{43}; /);
  for (const p of ["HttpOnly", "SameSite=Strict", "Path=/", "Max-Age=43200"])
    assert.ok(c.includes(p), p);
  assert.ok(!c.includes("Secure"));
  assert.ok(cookiePhien("A".repeat(43), true).includes("; Secure"));
  assert.ok(cookieXoa(true).includes("; Secure"));
});

test("2FA TOTP: bật → đăng nhập cần mã 6 số → chống phát lại bước → tắt đòi mật khẩu + mã", async () => {
  const { tm, dn, dongHo, duongDan } = dung();
  try {
    const a = await dn.taoMatKhauDau(MK, "127.0.0.1");
    assert.ok(a.ok);
    const b = await dn.dangNhap("quan_tri", MK, "127.0.0.1");
    assert.ok(b.ok);

    // Khởi tạo 2FA cần đúng mật khẩu
    assert.equal(
      (await dn.khoiTaoTotp(a.phien, "sai-mat-khau", "127.0.0.1")).ok,
      false,
    );
    const kt = await dn.khoiTaoTotp(a.phien, MK, "127.0.0.1");
    assert.ok(kt.ok);
    const buoc1 = Math.floor(dongHo.t / 30_000);
    const ma1 = tinhTotp(kt.biMat, buoc1);

    // Xác nhận bằng mã sai → không bật
    assert.equal((await dn.xacNhanTotp(a.phien, "000000", "127.0.0.1")).ok, false);
    assert.equal(dn.coTotp(), false);

    // Xác nhận bằng mã đúng → bật và đóng phiên khác
    assert.equal((await dn.xacNhanTotp(a.phien, ma1, "127.0.0.1")).ok, true);
    assert.equal(dn.coTotp(), true);
    assert.equal(dn.kiemPhien(b.id), null, "phiên khác bị đóng khi bật 2FA");

    // Đăng nhập thiếu mã → can_totp (chưa bị khóa)
    const can = await dn.dangNhap("quan_tri", MK, "127.0.0.1");
    assert.deepEqual(can, { ok: false, ma: "can_totp" });

    // Phát lại đúng mã vừa dùng ở bước xác nhận → sai_totp
    const phatLai = await dn.dangNhap("quan_tri", MK, "127.0.0.1", ma1);
    assert.deepEqual(phatLai, { ok: false, ma: "sai_totp" });

    // Sang bước 30 s kế tiếp → mã mới đăng nhập thành công
    dongHo.t += 30_000;
    const ma2 = tinhTotp(kt.biMat, buoc1 + 1);
    const ok2 = await dn.dangNhap("quan_tri", MK, "127.0.0.1", ma2);
    assert.ok(ok2.ok);

    // Bền qua lần khởi động lại server
    dn.dong();
    const dn2 = taoDangNhap({
      duongDan,
      bayGio: () => dongHo.t,
      thamSo: NHANH,
    });
    assert.equal(dn2.coTotp(), true);
    assert.deepEqual(await dn2.dangNhap("quan_tri", MK, "127.0.0.1"), {
      ok: false,
      ma: "can_totp",
    });

    // Tắt 2FA đòi cả mật khẩu lẫn mã mới
    dongHo.t += 30_000;
    const ma3 = tinhTotp(kt.biMat, buoc1 + 2);
    const dn3 = await dn2.dangNhap("quan_tri", MK, "127.0.0.1", ma3);
    assert.ok(dn3.ok);
    dongHo.t += 30_000;
    const ma4 = tinhTotp(kt.biMat, buoc1 + 3);
    assert.equal(
      (await dn2.tatTotp(dn3.phien, MK, ma4, "127.0.0.1")).ok,
      true,
    );
    assert.equal(dn2.coTotp(), false);
    dn2.dong();
  } finally {
    dn.dong();
    tm.don();
  }
});

test("chế độ proxy VPS (khoaToanCuc=false): IP lạ sai 5 lần chỉ khóa IP đó, không khóa chủ nhà", async () => {
  const tm = thuMucTam("khoacua-vps-");
  const dn = taoDangNhap({
    duongDan: join(tm.duLieu, "tai-khoan-web.json"),
    thamSo: NHANH,
    khoaToanCuc: false,
  });
  try {
    await dn.taoMatKhauDau(MK, "1.1.1.1");
    for (let i = 0; i < 5; i++)
      await dn.dangNhap("quan_tri", "sai-mat-khau", "9.9.9.9");
    const biKhoa = await dn.dangNhap("quan_tri", MK, "9.9.9.9");
    assert.equal(!biKhoa.ok && biKhoa.ma, "bi_khoa");
    const chuNha = await dn.dangNhap("quan_tri", MK, "1.1.1.1");
    assert.equal(chuNha.ok, true);
    // 6 IP tấn công khác nhau thử tổng 30 lần vẫn KHÔNG khóa toàn cục chủ nhà
    for (let ip = 10; ip < 16; ip++) {
      for (let i = 0; i < 5; i++)
        await dn.dangNhap("quan_tri", "sai-mat-khau", `10.0.0.${ip}`);
    }
    assert.equal(
      (await dn.dangNhap("quan_tri", MK, "1.1.1.1")).ok,
      true,
      "bot từ nhiều IP không thể khóa oan IP chủ nhà trên VPS",
    );
  } finally {
    dn.dong();
    tm.don();
  }
});

test("đăng nhập tài khoản xem KHÔNG xóa bộ đếm sai của quan_tri; từ chối mật khẩu toàn khoảng trắng", async () => {
  const { tm, dn } = dung();
  try {
    assert.equal((await dn.taoMatKhauDau("          ", "127.0.0.1")).ok, false);
    const dau = await dn.taoMatKhauDau(MK, "127.0.0.1");
    assert.ok(dau.ok);
    assert.equal(
      (await dn.datMatKhauXem(dau.phien, "mat-khau-xem-123")).ok,
      true,
    );
    // Sai quan_tri 4 lần, rồi đăng nhập thành công bằng "xem" → lần sai quan_tri thứ 5 vẫn khóa ngay
    for (let i = 0; i < 4; i++) {
      const r = await dn.dangNhap("quan_tri", `doan-${i}`, "127.0.0.1");
      assert.equal(!r.ok && r.ma, "sai");
    }
    const xemOk = await dn.dangNhap("xem", "mat-khau-xem-123", "127.0.0.1");
    assert.equal(xemOk.ok, true);
    const lan5 = await dn.dangNhap("quan_tri", "doan-5", "127.0.0.1");
    assert.equal(!lan5.ok && lan5.ma, "bi_khoa");
  } finally {
    dn.dong();
    tm.don();
  }
});
