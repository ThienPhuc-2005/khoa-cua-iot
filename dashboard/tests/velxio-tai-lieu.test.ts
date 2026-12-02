// Hai phần server nhỏ của giai đoạn D (giao diện một app):
// - velxio.ts: đọc header chống nhúng khung của Velxio để giao diện biết iframe có bị chặn không;
// - tai-lieu.ts + đường GET /api/tai-lieu/<id>: chỉ đọc README trong bảng cố định, sau gác + đăng nhập.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { velxioChoNhung } from "../may-chu/velxio.ts";
import { TAI_LIEU, docTaiLieu, dsTaiLieu } from "../may-chu/tai-lieu.ts";
import { batMayChu } from "../may-chu/may-chu.ts";
import { goi, headerGhi, thuMucTam } from "./tien-ich.ts";

const CSP_LAUNCHER =
  "frame-ancestors 'self' http://localhost:5320 http://127.0.0.1:5320";

test("velxioChoNhung: frame-ancestors của launcher chỉ cho 5320; X-Frame-Options bị bỏ qua khi có frame-ancestors", () => {
  const h = { xfo: null, csp: CSP_LAUNCHER };
  assert.equal(velxioChoNhung(h, "http://localhost:5320").duoc, true);
  assert.equal(velxioChoNhung(h, "http://127.0.0.1:5320").duoc, true);
  const k = velxioChoNhung(h, "http://localhost:5332");
  assert.equal(k.duoc, false);
  assert.match(k.lyDo, /5320/);
  assert.equal(velxioChoNhung(h, "http://[::1]:5320").duoc, false); // [::1] không có trong danh sách
  // Có frame-ancestors cho phép thì XFO SAMEORIGIN không còn tác dụng (CSP3)
  assert.equal(
    velxioChoNhung(
      { xfo: "SAMEORIGIN", csp: CSP_LAUNCHER },
      "http://localhost:5320",
    ).duoc,
    true,
  );
  // NHUNG_THEM="http://localhost:5332" của cho-nhung-velxio.sh
  assert.equal(
    velxioChoNhung(
      { xfo: null, csp: `${CSP_LAUNCHER} http://localhost:5332` },
      "http://localhost:5332",
    ).duoc,
    true,
  );
});

test("velxioChoNhung: Velxio gốc (SAMEORIGIN), DENY, 'none', *, cổng *, nhiều chính sách", () => {
  assert.equal(
    velxioChoNhung({ xfo: "SAMEORIGIN", csp: null }, "http://localhost:5320")
      .duoc,
    false,
  );
  assert.equal(
    velxioChoNhung({ xfo: "deny", csp: null }, "http://localhost:5320").duoc,
    false,
  );
  assert.equal(
    velxioChoNhung({ xfo: null, csp: null }, "http://localhost:5320").duoc,
    true,
  );
  assert.equal(
    velxioChoNhung(
      { xfo: null, csp: "frame-ancestors 'none'" },
      "http://localhost:5320",
    ).duoc,
    false,
  );
  assert.equal(
    velxioChoNhung(
      { xfo: null, csp: "frame-ancestors *" },
      "http://localhost:5320",
    ).duoc,
    true,
  );
  assert.equal(
    velxioChoNhung(
      { xfo: null, csp: "frame-ancestors localhost:*" },
      "http://localhost:5999",
    ).duoc,
    true,
  );
  assert.equal(
    velxioChoNhung(
      { xfo: null, csp: "frame-ancestors https://localhost:5320" },
      "http://localhost:5320",
    ).duoc,
    false,
  );
  // header lặp lại → nối bằng ", ": chính sách nào có frame-ancestors cũng phải cho phép
  assert.equal(
    velxioChoNhung(
      {
        xfo: null,
        csp: `default-src 'self'; ${CSP_LAUNCHER}, frame-ancestors 'none'`,
      },
      "http://localhost:5320",
    ).duoc,
    false,
  );
  // Chỉ thị khác không phải frame-ancestors → coi như không có, quay về XFO
  assert.equal(
    velxioChoNhung(
      { xfo: "SAMEORIGIN", csp: "default-src 'self'" },
      "http://localhost:5320",
    ).duoc,
    false,
  );
});

test("tai-lieu: chỉ id trong bảng cố định; mọi file trong bảng đọc được", () => {
  for (const m of TAI_LIEU) {
    const kq = docTaiLieu(m.id);
    assert.equal(kq.ok, true, `${m.id} → ${m.duong}`);
    if (kq.ok)
      assert.ok(kq.noiDung.startsWith("#"), `${m.duong} bắt đầu bằng tiêu đề`);
  }
  assert.ok(dsTaiLieu().every((m) => m.co));
  for (const xau of [
    "../bi-mat/khoa-hmac.txt",
    "..%2fbi-mat",
    "bi-mat",
    "",
    "LAP-MACH",
    "constructor",
    "__proto__",
  ])
    assert.equal(docTaiLieu(xau).ok, false, xau);
});

test("GET /api/tai-lieu/<id>: cần đăng nhập, id lạ 404, đường vòng bị gác chặn, POST 405", async () => {
  const tm = thuMucTam("khoacua-tl-");
  const may = batMayChu({
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
    bao: () => {},
    velxioHealth: "http://127.0.0.1:1/health",
  });
  const sv = createServer((req, res) =>
    may.xuLyHttp(req, res, () => {
      res.writeHead(404);
      res.end();
    }),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  try {
    assert.equal(
      (await goi(cong, { duong: "/api/tai-lieu/mqtt" })).status,
      401,
    );
    const tao = await goi(cong, {
      method: "POST",
      duong: "/api/tao-mat-khau",
      headers: headerGhi(cong),
      body: JSON.stringify({ mat_khau: "mat-khau-thu-tai-lieu" }),
    });
    assert.equal(tao.status, 200);
    const cookie = String(tao.headers["set-cookie"]).split(";")[0];
    const r = await goi(cong, {
      duong: "/api/tai-lieu/mqtt",
      headers: { cookie },
    });
    assert.equal(r.status, 200);
    const j = r.json();
    assert.equal(j.duong, "mqtt/README.md");
    assert.match(j.noiDung, /Giao thức v2/);
    const ds = await goi(cong, { duong: "/api/tai-lieu", headers: { cookie } });
    assert.equal(ds.json().taiLieu.length, TAI_LIEU.length);
    assert.equal(
      (
        await goi(cong, {
          duong: "/api/tai-lieu/khong-co",
          headers: { cookie },
        })
      ).status,
      404,
    );
    assert.notEqual(
      (
        await goi(cong, {
          duong: "/api/tai-lieu/../../bi-mat/khoa-hmac.txt",
          headers: { cookie },
        })
      ).status,
      200,
    );
    const r2 = await goi(cong, {
      duong: "/api/tai-lieu/%2e%2e%2fbi-mat%2fkhoa-hmac.txt",
      headers: { cookie },
    });
    assert.notEqual(r2.status, 200);
    assert.doesNotMatch(r2.body, /[0-9a-f]{64}/);
    const p = await goi(cong, {
      method: "POST",
      duong: "/api/tai-lieu/mqtt",
      headers: { ...headerGhi(cong), cookie },
      body: "{}",
    });
    assert.equal(p.status, 405);
    // /api/he-thong có trường velxioNhung (Velxio giả không trả lời → duoc null, không treo)
    const ht = (
      await goi(cong, { duong: "/api/he-thong", headers: { cookie } })
    ).json();
    assert.equal(ht.velxioNhung.duoc, null);
  } finally {
    sv.close();
    may.dong();
    tm.don();
  }
});

test("GET /api/auth-velxio và velxioUrl cùng origin: 401 khi chưa login, 403 với xem, 204 với quan_tri", async () => {
  const tm = thuMucTam("khoacua-vx-auth-");
  const healthMock = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end('{"status":"ok"}');
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((r) => healthMock.listen(0, "127.0.0.1", r));
  const congVx = (healthMock.address() as AddressInfo).port;
  const may = batMayChu({
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
    bao: () => {},
    velxioHealth: `http://127.0.0.1:${congVx}/health`,
    velxioUrl: "/editor/",
  });
  const sv = createServer((req, res) =>
    may.xuLyHttp(req, res, () => {
      res.writeHead(404);
      res.end();
    }),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  try {
    assert.equal(
      (await goi(cong, { duong: "/api/auth-velxio" })).status,
      401,
    );
    const tao = await goi(cong, {
      method: "POST",
      duong: "/api/tao-mat-khau",
      headers: headerGhi(cong),
      body: JSON.stringify({ mat_khau: "mat-khau-quan-tri-123" }),
    });
    assert.equal(tao.status, 200);
    const cookieQt = String(tao.headers["set-cookie"]).split(";")[0];
    assert.equal(
      (await goi(cong, { duong: "/api/auth-velxio", headers: { cookie: cookieQt } }))
        .status,
      204,
    );
    const htQt = (
      await goi(cong, { duong: "/api/he-thong", headers: { cookie: cookieQt } })
    ).json();
    assert.equal(htQt.velxio.song, true);
    assert.equal(htQt.velxioUrl, "/editor/");
    assert.equal(htQt.velxioNhung.duoc, true);

    const datXem = await goi(cong, {
      method: "POST",
      duong: "/api/mat-khau-xem",
      headers: { ...headerGhi(cong), cookie: cookieQt },
      body: JSON.stringify({ mat_khau: "mat-khau-chi-xem-123" }),
    });
    assert.equal(datXem.status, 200);
    const dnXem = await goi(cong, {
      method: "POST",
      duong: "/api/dang-nhap",
      headers: headerGhi(cong),
      body: JSON.stringify({ ten: "xem", mat_khau: "mat-khau-chi-xem-123" }),
    });
    assert.equal(dnXem.status, 200);
    const cookieXem = String(dnXem.headers["set-cookie"]).split(";")[0];
    assert.equal(
      (await goi(cong, { duong: "/api/auth-velxio", headers: { cookie: cookieXem } }))
        .status,
      403,
    );
    const htXem = (
      await goi(cong, { duong: "/api/he-thong", headers: { cookie: cookieXem } })
    ).json();
    assert.equal(htXem.velxioUrl, null);
  } finally {
    sv.close();
    healthMock.close();
    may.dong();
    tm.don();
  }
});
