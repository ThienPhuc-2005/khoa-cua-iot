// TOTP (may-chu/totp.ts): kiểm vector chuẩn RFC 6238 (SHA-1), Base32, cửa sổ ±1 bước, chống dùng lại mã.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  giaiMaBase32,
  kiemTotp,
  maHoaBase32,
  taoBiMatTotp,
  taoUriTotp,
  tinhTotp,
} from "../may-chu/totp.ts";

test("Base32 mã hóa / giải mã tròn vòng và xử lý khoảng trắng / chữ thường", () => {
  const goc = Buffer.from("12345678901234567890", "ascii");
  const b32 = maHoaBase32(goc);
  assert.equal(b32, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.deepEqual(giaiMaBase32(b32.toLowerCase()), goc);
  assert.deepEqual(giaiMaBase32("GEZD GNBV-GY3T QOJQ GEZD GNBV GY3T QOJQ"), goc);
  assert.throws(() => giaiMaBase32("INVALID0189!"));
});

test("TOTP khớp vector chuẩn RFC 6238 (SHA-1, 6 chữ số cuối)", () => {
  // Khóa thử RFC 6238 Appendix B: "12345678901234567890"
  const b32 = maHoaBase32(Buffer.from("12345678901234567890", "ascii"));
  // RFC 6238 8-digit vectors: t=59 -> 94287082, t=1111111109 -> 07081804, t=1234567890 -> 89005924
  assert.equal(tinhTotp(b32, Math.floor(59 / 30)), "287082");
  assert.equal(tinhTotp(b32, Math.floor(1111111109 / 30)), "081804");
  assert.equal(tinhTotp(b32, Math.floor(1234567890 / 30)), "005924");
});

test("kiemTotp: chấp nhận ±1 bước, chống phát lại cùng bước, từ chối mã sai định dạng", () => {
  const biMat = taoBiMatTotp();
  assert.match(biMat, /^[A-Z2-7]{32}$/);
  assert.match(
    taoUriTotp(biMat, "quan_tri", "KhoaCua"),
    /^otpauth:\/\/totp\/KhoaCua:quan_tri\?secret=[A-Z2-7]{32}&issuer=KhoaCua&algorithm=SHA1&digits=6&period=30$/,
  );

  const tMs = 1_800_000_000_000;
  const buoc = Math.floor(tMs / 30_000);
  const maHienTai = tinhTotp(biMat, buoc);
  const maTruoc = tinhTotp(biMat, buoc - 1);
  const maQuaXa = tinhTotp(biMat, buoc - 2);

  const kq1 = kiemTotp(biMat, maHienTai, tMs);
  assert.deepEqual(kq1, { ok: true, buoc });
  // Chống dùng lại mã trong cùng bước thời gian
  assert.deepEqual(kiemTotp(biMat, maHienTai, tMs, buoc), { ok: false });
  assert.deepEqual(kiemTotp(biMat, maTruoc, tMs, buoc), { ok: false });
  // Chưa dùng bước nào thì bước -1 trong cửa sổ ±1 vẫn hợp lệ; bước -2 bị từ chối
  assert.deepEqual(kiemTotp(biMat, maTruoc, tMs, -1), {
    ok: true,
    buoc: buoc - 1,
  });
  assert.deepEqual(kiemTotp(biMat, maQuaXa, tMs, -1), { ok: false });
  assert.deepEqual(kiemTotp(biMat, "12345", tMs), { ok: false });
  assert.deepEqual(kiemTotp(biMat, "abcdef", tMs), { ok: false });
});
