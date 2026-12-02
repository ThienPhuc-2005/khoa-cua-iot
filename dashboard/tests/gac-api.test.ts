// Lớp gác /api (may-chu/gac-api.ts): Host lạ, thiếu / sai Origin, sai Content-Type, thiếu X-Khoa-Cua → 403;
// không bao giờ có Access-Control-Allow-*; đường không phải /api đi tiếp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { chuanOriginTuXa, gacApi } from "../may-chu/gac-api.ts";
import { ipCua } from "../may-chu/http.ts";
import { goi, headerGhi } from "./tien-ich.ts";

async function moServer() {
  const sv = createServer((req, res) =>
    gacApi(req, res, () => {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("qua");
    }),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  return { sv, cong: (sv.address() as AddressInfo).port };
}

test("GET /api với Host hợp lệ (localhost / 127.0.0.1 / [::1] đúng cổng) thì qua", async () => {
  const { sv, cong } = await moServer();
  try {
    for (const host of [
      `localhost:${cong}`,
      `127.0.0.1:${cong}`,
      `[::1]:${cong}`,
    ]) {
      const r = await goi(cong, { duong: "/api/he-thong", headers: { host } });
      assert.equal(r.status, 200, host);
      assert.equal(r.headers["cache-control"], "no-store");
    }
  } finally {
    sv.close();
  }
});

test("Host lạ (DNS rebinding), Host sai cổng, Host không có cổng → 403 kể cả GET", async () => {
  const { sv, cong } = await moServer();
  try {
    for (const host of [
      `evil.example:${cong}`,
      `localhost.evil.example:${cong}`,
      `127.0.0.1:${cong + 1}`,
      "localhost",
      "127.0.0.1",
    ]) {
      const r = await goi(cong, { duong: "/api/su-kien", headers: { host } });
      assert.equal(r.status, 403, `Host "${host}"`);
      assert.equal(r.json().ma, "bi_chan");
    }
  } finally {
    sv.close();
  }
});

test("POST: thiếu Origin / Origin lạ / thiếu X-Khoa-Cua / sai Content-Type → 403; đủ cả ba → qua", async () => {
  const { sv, cong } = await moServer();
  const dung = headerGhi(cong);
  try {
    const ca: [string, Record<string, string>][] = [
      [
        "thiếu Origin",
        { "x-khoa-cua": "1", "content-type": "application/json" },
      ],
      ["Origin lạ", { ...dung, origin: "http://evil.example" }],
      ["Origin https", { ...dung, origin: `https://127.0.0.1:${cong}` }],
      ["Origin sai cổng", { ...dung, origin: `http://127.0.0.1:${cong + 1}` }],
      ["Origin null (iframe sandbox)", { ...dung, origin: "null" }],
      [
        "thiếu X-Khoa-Cua",
        { origin: dung.origin, "content-type": "application/json" },
      ],
      ["X-Khoa-Cua sai", { ...dung, "x-khoa-cua": "0" }],
      [
        "form urlencoded",
        { ...dung, "content-type": "application/x-www-form-urlencoded" },
      ],
      ["text/plain", { ...dung, "content-type": "text/plain" }],
      [
        "multipart",
        { ...dung, "content-type": "multipart/form-data; boundary=x" },
      ],
      ["thiếu Content-Type", { origin: dung.origin, "x-khoa-cua": "1" }],
    ];
    for (const [ten, headers] of ca) {
      const r = await goi(cong, {
        method: "POST",
        duong: "/api/lenh",
        headers,
        body: "{}",
      });
      assert.equal(r.status, 403, ten);
    }
    for (const method of ["POST", "DELETE", "PUT", "PATCH"]) {
      const r = await goi(cong, {
        method,
        duong: "/api/lenh",
        headers: dung,
        body: "{}",
      });
      assert.equal(r.status, 200, method);
    }
    const r = await goi(cong, {
      method: "POST",
      duong: "/api/lenh",
      headers: {
        ...dung,
        "content-type": "application/json; charset=utf-8",
        origin: `http://localhost:${cong}`,
        host: `localhost:${cong}`,
      },
      body: "{}",
    });
    assert.equal(r.status, 200, "charset + localhost");
  } finally {
    sv.close();
  }
});

test("preflight OPTIONS từ trang lạ bị chặn, không bao giờ có Access-Control-Allow-*", async () => {
  const { sv, cong } = await moServer();
  try {
    const r = await goi(cong, {
      method: "OPTIONS",
      duong: "/api/lenh",
      headers: {
        origin: "http://evil.example",
        "access-control-request-method": "POST",
        "access-control-request-headers": "x-khoa-cua, content-type",
      },
    });
    assert.equal(r.status, 403);
    for (const k of Object.keys(r.headers))
      assert.ok(!k.startsWith("access-control-"), k);
  } finally {
    sv.close();
  }
});

test("Sec-Fetch-Site: cross-site và same-site (cổng localhost khác) bị chặn kể cả GET; same-origin / none qua; đường không phải /api đi tiếp không bị gác", async () => {
  const { sv, cong } = await moServer();
  try {
    const r = await goi(cong, {
      duong: "/api/lich-su.csv",
      headers: { "sec-fetch-site": "cross-site" },
    });
    assert.equal(r.status, 403);
    // same-site = trang ở cổng localhost KHÁC (cookie SameSite=Strict vẫn đi theo) → chặn, kể cả GET SSE
    for (const duong of ["/api/lich-su.csv", "/api/su-kien"]) {
      const rs = await goi(cong, {
        duong,
        headers: { "sec-fetch-site": "same-site" },
      });
      assert.equal(rs.status, 403, duong);
      assert.match(rs.json().loi, /same-site/);
    }
    assert.equal(
      (
        await goi(cong, {
          method: "POST",
          duong: "/api/lenh",
          headers: headerGhi(cong, { "sec-fetch-site": "same-site" }),
          body: "{}",
        })
      ).status,
      403,
      "POST same-site bị chặn dù Origin / X-Khoa-Cua / JSON đều đúng",
    );
    const r2 = await goi(cong, {
      duong: "/api/lich-su.csv",
      headers: { "sec-fetch-site": "same-origin" },
    });
    assert.equal(r2.status, 200);
    const rNone = await goi(cong, {
      duong: "/api/lich-su.csv",
      headers: { "sec-fetch-site": "none" }, // gõ thẳng vào thanh địa chỉ
    });
    assert.equal(rNone.status, 200);
    const r3 = await goi(cong, {
      duong: "/index.html",
      headers: { host: "evil.example" },
    });
    assert.equal(r3.status, 200); // file tĩnh: việc của host-check của Vite, không phải của gác /api
    assert.equal(r3.headers["cache-control"], undefined);
  } finally {
    sv.close();
  }
});

test("đường dẫn chưa chuẩn hóa (/x/../api, /./api, /%2e/api, dạng tuyệt đối) không lọt qua gác: 400, không tới handler", async () => {
  const { sv, cong } = await moServer();
  try {
    for (const duong of [
      "/x/../api/he-thong",
      "/./api/he-thong",
      "/%2e/api/he-thong",
      "/api/lenh/../he-thong",
      "http://evil.example/api/he-thong",
    ]) {
      const r = await goi(cong, {
        duong,
        headers: { host: `evil.example:${cong}` },
      });
      assert.equal(r.status, 400, duong);
      assert.equal(r.json().ma, "bi_chan", duong);
    }
    // gác đọc đường đã chuẩn hóa: Host lạ trên đường vòng vẫn bị chặn như đường thẳng
    const r = await goi(cong, {
      duong: "/api/../api/he-thong",
      headers: { host: `127.0.0.1:${cong}` },
    });
    assert.equal(r.status, 400);
    // đường thô bắt đầu bằng /api nhưng chuẩn hóa ra file tĩnh: không phải việc của gác
    const r2 = await goi(cong, { duong: "/api/../index.html" });
    assert.equal(r2.status, 200);
    assert.equal(r2.headers["cache-control"], undefined);
  } finally {
    sv.close();
  }
});

test("origin_tu_xa HTTPS (chế độ VPS sau reverse proxy): chỉ cho đúng 1 domain https://, từ chối http:// và domain khác", async () => {
  assert.throws(() => chuanOriginTuXa("http://khoa.thienphuc.tech"), /https/);
  assert.throws(
    () => chuanOriginTuXa("https://khoa.thienphuc.tech/app"),
    /scheme \+ host/,
  );
  const originTuXa = "https://khoa.thienphuc.tech";
  let ipNhan = "";
  const sv = createServer((req, res) =>
    gacApi(
      req,
      res,
      () => {
        ipNhan = ipCua(req, true);
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.end("qua");
      },
      undefined,
      { originTuXa },
    ),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  try {
    // GET qua Host hợp lệ + X-Real-IP từ Nginx loopback
    const rGet = await goi(cong, {
      duong: "/api/he-thong",
      headers: { host: "khoa.thienphuc.tech", "x-real-ip": "203.0.113.42" },
    });
    assert.equal(rGet.status, 200);
    assert.equal(ipNhan, "203.0.113.42");

    // POST đúng Origin https:// → qua
    const rOk = await goi(cong, {
      method: "POST",
      duong: "/api/lenh",
      headers: {
        host: "khoa.thienphuc.tech",
        origin: "https://khoa.thienphuc.tech",
        "x-khoa-cua": "1",
        "content-type": "application/json",
      },
      body: "{}",
    });
    assert.equal(rOk.status, 200);

    // POST dùng http:// cho domain từ xa → 403
    const rHttp = await goi(cong, {
      method: "POST",
      duong: "/api/lenh",
      headers: {
        host: "khoa.thienphuc.tech",
        origin: "http://khoa.thienphuc.tech",
        "x-khoa-cua": "1",
        "content-type": "application/json",
      },
      body: "{}",
    });
    assert.equal(rHttp.status, 403);

    // Domain khác → 403
    const rLa = await goi(cong, {
      duong: "/api/he-thong",
      headers: { host: "evil.thienphuc.tech" },
    });
    assert.equal(rLa.status, 403);
  } finally {
    sv.close();
  }
});
