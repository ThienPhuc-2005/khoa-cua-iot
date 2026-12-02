// Server ghép đủ (may-chu/may-chu.ts) qua HTTP thật, thư mục dữ liệu + bí mật tạm, KHÔNG có broker:
// gác → phiên → các đường /api; bí mật không bao giờ ra HTTP.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { batMayChu } from "../may-chu/may-chu.ts";
import { kySuKien, kyTrangThai } from "../may-chu/ky-lenh.ts";
import type { SuKien, TrangThai } from "../src/lib/hop-dong.ts";
import {
  K_GOC_THU,
  goi,
  headerGhi,
  thuMucTam,
  type TraLoi,
} from "./tien-ich.ts";

const MK = "mat-khau-quan-tri-thu";

test("server ghép đủ: tạo mật khẩu → phiên → các đường /api; gác chặn CSRF; không lộ bí mật", async () => {
  const tm = thuMucTam("khoacua-mc-");
  const may = batMayChu({
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
    bao: () => {},
    velxioHealth: "http://127.0.0.1:1/health",
  });
  const sv = createServer((req, res) =>
    may.xuLyHttp(req, res, () => {
      res.writeHead(404);
      res.end("khong phai api");
    }),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  const hg = headerGhi(cong);
  let cookie = "";
  const get = (duong: string, them: Record<string, string> = {}) =>
    goi(cong, { duong, headers: { cookie, ...them } });
  const post = (
    duong: string,
    du: unknown,
    method = "POST",
    them: Record<string, string> = {},
  ) =>
    goi(cong, {
      method,
      duong,
      headers: { ...hg, cookie, ...them },
      body: JSON.stringify(du),
    });
  const khongLoBiMat = (r: TraLoi) =>
    assert.ok(!r.body.includes(K_GOC_THU), "K_goc lọt ra HTTP");

  try {
    assert.ok(
      existsSync(join(tm.duLieu, "cau-hinh.json")),
      "tạo cấu hình mặc định",
    );
    assert.ok(
      existsSync(join(tm.biMat, "may-ky.lock")),
      "giữ khóa ký (luật 10)",
    );

    let r = await get("/api/trang-thai-dang-nhap");
    assert.equal(r.status, 200);
    assert.equal(r.json().daCoMatKhau, false);
    assert.equal((await get("/api/he-thong")).status, 401);
    assert.equal((await get("/api/khong-co")).status, 401);
    assert.equal((await get("/index.html")).body, "khong phai api");

    // CSRF: thiếu header riêng / Origin lạ → 403, kể cả đường công khai
    r = await goi(cong, {
      method: "POST",
      duong: "/api/tao-mat-khau",
      headers: { "content-type": "application/json", origin: hg.origin },
      body: JSON.stringify({ mat_khau: MK }),
    });
    assert.equal(r.status, 403);
    r = await post("/api/tao-mat-khau", { mat_khau: MK }, "POST", {
      origin: "http://evil.example",
    });
    assert.equal(r.status, 403);
    r = await get("/api/trang-thai-dang-nhap", { host: "evil.example" });
    assert.equal(r.status, 403);
    r = await post("/api/tao-mat-khau", { mat_khau: "ngan" });
    assert.equal(r.status, 400);

    r = await post("/api/tao-mat-khau", { mat_khau: MK });
    assert.equal(r.status, 200);
    const sc = String(r.headers["set-cookie"]);
    assert.match(sc, /HttpOnly/);
    assert.match(sc, /SameSite=Strict/);
    cookie = sc.split(";")[0];
    assert.equal(
      (await post("/api/tao-mat-khau", { mat_khau: "mat-khau-khac-123" }))
        .status,
      409,
    );

    r = await get("/api/he-thong");
    assert.equal(r.status, 200);
    khongLoBiMat(r);
    const ht = r.json();
    assert.equal(ht.broker.dangNoi, false);
    assert.match(ht.broker.loi, /ca\.crt/);
    assert.equal(ht.velxio.song, false);
    assert.deepEqual(ht.biMat, { ca: false, taiKhoan: false, kGoc: true });
    assert.equal(ht.lenh.quyenKy, "duoc");

    r = await get("/api/cau-hinh");
    khongLoBiMat(r);
    assert.equal(r.json().cauHinh.che_do, "rieng");

    // /api/lenh: không nối broker → 503, không gửi gì; thân sai → 400
    r = await post("/api/lenh", { cua: "cua-gia", lenh: "mo" });
    assert.equal(r.status, 503);
    assert.equal(r.json().ma, "mat_broker");
    assert.equal(
      (await post("/api/lenh", { cua: "cua-gia", lenh: "mo", ky: "x" })).status,
      400,
    );
    assert.equal(
      (await post("/api/lenh", { cua: "cua-gia", lenh: "dat_ten" })).status,
      400,
    );

    r = await get("/api/thong-ke?cua=cua-gia");
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.json().nhanXet));
    assert.equal((await get("/api/thong-ke?tu=hom-qua")).status, 400);

    // thẻ / người: thêm, sửa, xóa
    assert.equal(
      (await post("/api/the", { loai: "the", ma: "de:ad:be:ef", ten: "Lan" }))
        .status,
      200,
    );
    assert.equal(
      (await post("/api/the", { loai: "the", ma: "xx", ten: "Lan" })).status,
      400,
    );
    r = await get("/api/the");
    assert.deepEqual(
      r.json().the.map((t: { ma: string; ten: string }) => [t.ma, t.ten]),
      [["DE:AD:BE:EF", "Lan"]],
    );
    r = await post("/api/the", { loai: "the", ma: "DE:AD:BE:EF" }, "DELETE");
    assert.equal(r.status, 200, r.body);

    assert.equal((await get("/api/lich-su")).status, 200);
    assert.equal((await get("/api/lich-su.csv")).status, 200);
    assert.equal(
      (
        await goi(cong, {
          method: "DELETE",
          duong: "/api/lich-su",
          headers: { cookie },
        })
      ).status,
      403,
      "DELETE thiếu header bị gác chặn",
    );
    assert.equal((await post("/api/lich-su", {}, "DELETE")).status, 200);
    assert.equal((await get("/api/thiet-bi-gia")).json().tinhTrang, "tat");
    assert.equal(
      (await post("/api/thiet-bi-gia", { hanh_dong: "quet" })).status,
      409,
      "chưa bật",
    );
    assert.equal(
      (await post("/api/thiet-bi-gia", { hanh_dong: "no" })).status,
      400,
    );
    assert.equal((await get("/api/khong-co")).status, 404);
    assert.equal((await post("/api/he-thong", {})).status, 405);

    // tài khoản xem: chỉ GET
    assert.equal(
      (await post("/api/mat-khau-xem", { mat_khau: "mat-khau-xem-thu" }))
        .status,
      200,
    );
    const cookieQt = cookie;
    r = await post("/api/dang-nhap", {
      ten: "xem",
      mat_khau: "mat-khau-xem-thu",
    });
    assert.equal(r.status, 200);
    cookie = String(r.headers["set-cookie"]).split(";")[0];
    assert.equal((await get("/api/the")).status, 200);
    assert.equal(
      (await post("/api/the", { loai: "the", ma: "DE:AD:BE:EF", ten: "X" }))
        .status,
      403,
    );
    assert.equal(
      (await post("/api/lenh", { cua: "cua-gia", lenh: "mo" })).status,
      403,
    );
    cookie = cookieQt;

    // đăng xuất → hết phiên
    assert.equal((await post("/api/dang-xuat", {})).status, 200);
    assert.equal((await get("/api/he-thong")).status, 401);
    // sai 5 lần → 429
    for (let i = 0; i < 4; i++)
      assert.equal(
        (await post("/api/dang-nhap", { mat_khau: "sai-sai-sai" })).status,
        401,
      );
    r = await post("/api/dang-nhap", { mat_khau: "sai-sai-sai" });
    assert.equal(r.status, 429);
    assert.ok(Number(r.headers["retry-after"]) > 0);
    assert.equal(
      (await post("/api/dang-nhap", { mat_khau: MK })).status,
      429,
      "đang khóa: đúng mật khẩu cũng không vào",
    );
  } finally {
    sv.close();
    may.dong();
    assert.ok(
      !existsSync(join(tm.biMat, "may-ky.lock")),
      "tắt server thì nhả khóa ký",
    );
    tm.don();
  }
});

test("SSE qua server ghép: cần phiên; sự kiện đầu là ảnh chụp 'anh' (không có bí mật)", async () => {
  const tm = thuMucTam("khoacua-mc-");
  const may = batMayChu({
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
    bao: () => {},
    velxioHealth: "http://127.0.0.1:1/",
  });
  const sv = createServer((req, res) =>
    may.xuLyHttp(req, res, () => res.end()),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  try {
    assert.equal((await goi(cong, { duong: "/api/su-kien" })).status, 401);
    const r = await goi(cong, {
      method: "POST",
      duong: "/api/tao-mat-khau",
      headers: headerGhi(cong),
      body: JSON.stringify({ mat_khau: MK }),
    });
    const cookie = String(r.headers["set-cookie"]).split(";")[0];
    const { request } = await import("node:http");
    const chu = await new Promise<string>((ok, loi) => {
      const req = request(
        {
          host: "127.0.0.1",
          port: cong,
          path: "/api/su-kien",
          agent: false,
          headers: { host: `127.0.0.1:${cong}`, cookie },
        },
        (res) => {
          let s = "";
          res.setEncoding("utf8");
          res.on("data", (m: string) => {
            s += m;
            if (s.includes("event: anh")) {
              res.destroy();
              ok(s);
            }
          });
        },
      );
      req.on("error", loi);
      req.end();
    });
    assert.ok(!chu.includes(K_GOC_THU));
    const dong = chu.split("\n").find((d) => d.startsWith("data: {"))!;
    const anh = JSON.parse(dong.slice(6));
    assert.equal(anh.nha, "nhom3-a7f2");
    assert.equal(anh.vaiTro, "quan_tri");
    assert.equal(anh.broker.dangNoi, false);
    assert.deepEqual(
      anh.dsCua.map((c: { id: string }) => c.id),
      ["cua-chinh", "cua-gia"],
    );
  } finally {
    sv.close();
    may.dong();
    tm.don();
  }
});

/** Server ghép đủ trên cổng ngẫu nhiên, đã tạo mật khẩu; trả cookie phiên. */
async function batServer(tm: ReturnType<typeof thuMucTam>) {
  const may = batMayChu({
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
    bao: () => {},
    velxioHealth: "http://127.0.0.1:1/",
  });
  const sv = createServer((req, res) =>
    may.xuLyHttp(req, res, () => {
      res.writeHead(404);
      res.end("khong phai api");
    }),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  const dong = () => {
    sv.close();
    may.dong();
  };
  const r = await goi(cong, {
    method: "POST",
    duong: "/api/tao-mat-khau",
    headers: headerGhi(cong),
    body: JSON.stringify({ mat_khau: MK }),
  });
  if (r.status !== 200) {
    dong(); // không để server treo tiến trình test
    assert.fail(`tạo mật khẩu: ${r.status} ${r.body}`);
  }
  const cookie = String(r.headers["set-cookie"]).split(";")[0];
  return { may, cong, cookie, dong };
}

test("khởi động lại trong cùng tiến trình (Vite dựng bản mới TRƯỚC khi đóng bản cũ): bản cũ tắt không xóa khóa ký của bản mới", () => {
  const tm = thuMucTam("khoacua-mc-");
  const khoa = join(tm.biMat, "may-ky.lock");
  const tuyChon = {
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
    bao: () => {},
    velxioHealth: "http://127.0.0.1:1/",
  };
  const cu = batMayChu(tuyChon);
  try {
    const moi = batMayChu(tuyChon);
    try {
      assert.equal(moi.boLenh.trangThai().quyenKy, "duoc");
      cu.dong();
      assert.ok(existsSync(khoa), "file khóa ký phải còn");
      assert.equal(moi.boLenh.trangThai().quyenKy, "duoc");
    } finally {
      moi.dong();
    }
    assert.ok(!existsSync(khoa), "bản mới tắt thì nhả khóa");
  } finally {
    cu.dong();
    tm.don();
  }
});

test("cookie phiên trùng tên do trang ở cổng localhost khác cài (Path=/api, đứng trước) không đá được người quản trị ra; có lệnh xóa cookie chen", async () => {
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  try {
    const gia = `khoacua_phien=${"A".repeat(43)}`;
    for (const cookie of [`${gia}; ${s.cookie}`, `${s.cookie}; ${gia}`]) {
      const r = await goi(s.cong, {
        duong: "/api/he-thong",
        headers: { cookie },
      });
      assert.equal(r.status, 200, cookie);
      assert.match(
        String(r.headers["set-cookie"]),
        /khoacua_phien=; .*Path=\/api; Max-Age=0/,
      );
      const tt = await goi(s.cong, {
        duong: "/api/trang-thai-dang-nhap",
        headers: { cookie },
      });
      assert.equal(tt.json().dangNhap, true);
    }
    const mot = await goi(s.cong, {
      duong: "/api/he-thong",
      headers: { cookie: s.cookie },
    });
    assert.equal(
      mot.headers["set-cookie"],
      undefined,
      "một cookie: không gửi gì thêm",
    );
    // đăng xuất với cookie chen đứng trước vẫn hủy đúng phiên thật
    const dx = await goi(s.cong, {
      method: "POST",
      duong: "/api/dang-xuat",
      headers: { ...headerGhi(s.cong), cookie: `${gia}; ${s.cookie}` },
      body: "{}",
    });
    assert.equal(dx.status, 200);
    assert.equal(
      (
        await goi(s.cong, {
          duong: "/api/he-thong",
          headers: { cookie: s.cookie },
        })
      ).status,
      401,
    );
  } finally {
    s.dong();
    tm.don();
  }
});

test("đường dẫn chưa chuẩn hóa (/x/../api, /./api, %2e, dạng tuyệt đối) không lách được lớp gác /api", async () => {
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  try {
    for (const duong of [
      "/x/../api/trang-thai-dang-nhap",
      "/./api/trang-thai-dang-nhap",
      "/%2e/api/trang-thai-dang-nhap",
      "/api/x/../trang-thai-dang-nhap",
      `http://evil.example/api/trang-thai-dang-nhap`,
    ]) {
      const r = await goi(s.cong, {
        duong,
        headers: { host: `evil.example:${s.cong}` },
      });
      assert.ok(r.status === 400 || r.status === 403, `${duong} → ${r.status}`);
      assert.equal(r.json().ma, "bi_chan", duong);
    }
    // POST đi đường vòng với Host / Origin lạ, text/plain: bị chặn trước khi tới handler
    const r = await goi(s.cong, {
      method: "POST",
      duong: "/x/../api/tao-mat-khau",
      headers: {
        host: `evil.example:${s.cong}`,
        origin: "http://evil.example",
        "content-type": "text/plain",
      },
      body: JSON.stringify({ mat_khau: 1 }),
    });
    assert.equal(r.json().ma, "bi_chan");
    // đường bình thường (kèm query) vẫn chạy
    assert.equal(
      (
        await goi(s.cong, {
          duong: "/api/thong-ke?cua=cua-gia",
          headers: { cookie: s.cookie },
        })
      ).status,
      200,
    );
  } finally {
    s.dong();
    tm.don();
  }
});

test("thiết bị giả: không bật khi cua-gia đang online từ tiến trình khác, hoặc khi server khác giữ quyền ký", async () => {
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  const bat = (cong: number, cookie: string) =>
    goi(cong, {
      method: "POST",
      duong: "/api/thiet-bi-gia",
      headers: { ...headerGhi(cong), cookie },
      body: JSON.stringify({ hanh_dong: "bat" }),
    });
  try {
    s.may.cong.nhan("khoacua/nhom3-a7f2/cua-gia/ketnoi", "online", Date.now());
    const r = await bat(s.cong, s.cookie);
    assert.equal(r.status, 409);
    assert.match(r.json().loi, /đang online từ một tiến trình khác/);
    assert.equal(s.may.giamSat.dangChay(), false);
  } finally {
    s.dong();
    tm.don();
  }
  // server khi file khóa ký thuộc một tiến trình khác còn sống (tiến trình cha của test)
  const tm2 = thuMucTam("khoacua-mc-");
  writeFileSync(join(tm2.biMat, "may-ky.lock"), String(process.ppid));
  const s2 = await batServer(tm2);
  try {
    assert.match(s2.may.boLenh.trangThai().quyenKy, /may_khac_dang_ky/);
    const r = await bat(s2.cong, s2.cookie);
    assert.equal(r.status, 409);
    assert.match(r.json().loi, /giữ quyền ký/);
  } finally {
    s2.dong();
    tm2.don();
  }
});

test("hai server dùng chung du-lieu/: chỉ bản giữ quyền ký ghi tin MQTT + cảnh báo bảo mật; bản kia chỉ đọc (chiDoc), không nhân đôi, không báo động giả; bên ký tắt thì bản kia ghi lại", async () => {
  const NHA = "nhom3-a7f2";
  const tin = (s: Awaited<ReturnType<typeof batServer>>, stt: number) => {
    const luc = Date.now();
    const sk: SuKien = {
      boot: 1,
      stt,
      t: 1_800_000_000 + stt,
      su_kien: "mo",
      cach: "nut",
      lydo: "Nut Exit ben trong",
      sai: 0,
    };
    sk.ky = kySuKien(s.may.cauHinh.kCua("cua-gia"), NHA, "cua-gia", sk);
    s.may.cong.nhan(
      `khoacua/${NHA}/cua-gia/nhatky`,
      JSON.stringify(sk),
      luc,
    );
    s.may.cong.nhan(
      `khoacua/${NHA}/cua-gia/ketnoi`,
      stt % 2 ? "online" : "offline",
      luc,
    );
    // lệnh không do server này gửi (vd server KHÁC đang ký) → bộ lệnh coi là "lệnh lạ"
    s.may.cong.nhan(
      `khoacua/${NHA}/cua-gia/lenh`,
      JSON.stringify({ id: `abcdef012345678${stt}`, lenh: "mo" }),
      luc,
    );
  };
  const dem = (s: Awaited<ReturnType<typeof batServer>>) => ({
    nhatKy: s.may.so.doc(NHA, 100).length,
    ketNoi: s.may.so.docKetNoi(NHA, null).length,
    baoMat: s.may.so.docBaoMat(NHA).length,
  });
  const heThong = async (s: Awaited<ReturnType<typeof batServer>>) =>
    (
      await goi(s.cong, {
        duong: "/api/he-thong",
        headers: { cookie: s.cookie },
      })
    ).json();

  // đối chứng: server giữ quyền ký ghi đủ
  const tm1 = thuMucTam("khoacua-mc-");
  const s1 = await batServer(tm1);
  try {
    assert.equal((await heThong(s1)).chiDoc, false);
    tin(s1, 1);
    assert.deepEqual(dem(s1), { nhatKy: 1, ketNoi: 1, baoMat: 1 });
  } finally {
    s1.dong();
    tm1.don();
  }

  // file khóa ký thuộc tiến trình khác còn sống (tiến trình cha của test) = server khác đang ký và ghi
  const tm2 = thuMucTam("khoacua-mc-");
  const khoa = join(tm2.biMat, "may-ky.lock");
  writeFileSync(khoa, String(process.ppid));
  const s2 = await batServer(tm2);
  try {
    const ht = await heThong(s2);
    assert.equal(ht.chiDoc, true);
    assert.equal(ht.ghiNhatKy.pidBenGhi, process.ppid);
    assert.match(ht.ghiNhatKy.nhan, /chỉ đọc/);
    tin(s2, 1);
    assert.deepEqual(
      dem(s2),
      { nhatKy: 0, ketNoi: 0, baoMat: 0 },
      "bản chỉ đọc không ghi gì",
    );
    // vẫn đọc được: trạng thái cửa từ tin vừa nhận vẫn có trong ảnh chụp
    const anh = (
      await goi(s2.cong, {
        duong: "/api/trang-thai",
        headers: { cookie: s2.cookie },
      })
    ).json();
    assert.equal(anh.cua["cua-gia"].ketNoi.gt, "online");
    assert.equal(anh.ghiNhatKy.chiDoc, true);

    // server kia tắt (pid trong file đã chết): sau ≤ 2 s bản này ghi lại — máy ghi không im hẳn
    writeFileSync(khoa, "999999");
    await new Promise((r) => setTimeout(r, 2100));
    tin(s2, 2);
    assert.deepEqual(dem(s2), { nhatKy: 1, ketNoi: 1, baoMat: 1 });
    assert.equal((await heThong(s2)).chiDoc, false);
  } finally {
    s2.dong();
    tm2.don();
  }
});

test("HT27: SSE báo trangthai nào là bản broker cất (giuLai) — ảnh lúc mở và tin sống", async () => {
  const NHA = "nhom3-a7f2";
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  const topic = `khoacua/${NHA}/cua-gia/trangthai`;
  const tt = (t: number) => {
    const du: TrangThai = {
      t,
      boot: 1,
      cua: "khoa",
      che_do: "thuong",
      sai: 0,
      so_the: 1,
      van_tay: true,
      so_van_tay: 1,
      fw: "nop-2.4",
      nonce: "0123456789abcdef",
      con_lai: 0,
      muc_khoa: 0,
      hai_lop: false,
    };
    du.ky = kyTrangThai(s.may.cauHinh.kCua("cua-gia"), NHA, "cua-gia", du);
    return JSON.stringify(du);
  };
  const { request } = await import("node:http");
  let res: import("node:http").IncomingMessage | undefined;
  try {
    // Bản cất từ hôm qua, server nhận lúc vừa đăng ký
    s.may.cong.nhan(topic, tt(1_800_000_000), 1_800_086_400_000, true);
    const su: { ten: string; du: Record<string, unknown> }[] = [];
    let chu = "";
    let bao: (() => void) | null = null;
    const cho = (n: number) =>
      new Promise<void>((ok, loi) => {
        if (su.length >= n) return ok();
        const hen = setTimeout(() => loi(new Error(`chờ ${n} sự kiện`)), 5000);
        bao = () => {
          if (su.length >= n) {
            clearTimeout(hen);
            bao = null;
            ok();
          }
        };
      });
    await new Promise<void>((ok, loi) => {
      const req = request(
        {
          host: "127.0.0.1",
          port: s.cong,
          path: "/api/su-kien",
          agent: false,
          headers: { host: `127.0.0.1:${s.cong}`, cookie: s.cookie },
        },
        (r) => {
          res = r;
          r.setEncoding("utf8");
          r.on("data", (m: string) => {
            chu += m;
            let i: number;
            while ((i = chu.indexOf("\n\n")) >= 0) {
              const khoi = chu.slice(0, i);
              chu = chu.slice(i + 2);
              const ten = /^event: (.+)$/m.exec(khoi)?.[1];
              const du = /^data: (.+)$/m.exec(khoi)?.[1];
              if (ten && du) su.push({ ten, du: JSON.parse(du) });
            }
            bao?.();
          });
          ok();
        },
      );
      req.on("error", loi);
      req.end();
    });
    await cho(1);
    const anh = su.find((x) => x.ten === "anh")!.du as {
      cua: Record<string, { trangThai: { luc: number; giuLai: boolean } }>;
    };
    assert.equal(anh.cua["cua-gia"].trangThai.giuLai, true);
    assert.equal(anh.cua["cua-gia"].trangThai.luc, 1_800_086_400_000);
    // Tin sống (thiết bị vừa gửi) rồi một bản cất (vd server đăng ký lại)
    s.may.cong.nhan(topic, tt(1_800_086_430), 1_800_086_430_100);
    s.may.cong.nhan(topic, tt(1_800_086_431), 1_800_086_431_100, true);
    await cho(su.findIndex((x) => x.ten === "anh") + 3);
    const tin = su.filter((x) => x.ten === "tin").map((x) => x.du);
    assert.deepEqual(
      tin.map((x) => [x.nhanLuc, x.giuLai ?? false]),
      [
        [1_800_086_430_100, false],
        [1_800_086_431_100, true],
      ],
    );
    assert.equal(s.may.cong.anhCua()["cua-gia"].trangThai?.giuLai, true);
  } finally {
    res?.destroy();
    s.dong();
    tm.don();
  }
});

test("thiết bị: bảng thiet_bi đồng bộ từ cấu hình; thu hồi -> tin của cửa bị bỏ (1 cảnh báo bao_mat), lệnh bị từ chối; khôi phục", async () => {
  const NHA = "nhom3-a7f2";
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  try {
    const hg = { ...headerGhi(s.cong), cookie: s.cookie };
    let r = await goi(s.cong, {
      duong: "/api/thiet-bi",
      headers: { cookie: s.cookie },
    });
    assert.equal(r.status, 200);
    const ds = r.json().thietBi as {
      cua: string;
      trangThai: string;
      trongCauHinh: boolean;
    }[];
    assert.ok(
      ds.length >= 1 &&
        ds.every((t) => t.trangThai === "hoat_dong" && t.trongCauHinh),
    );
    const cua = ds[0].cua;
    r = await goi(s.cong, {
      method: "POST",
      duong: "/api/thiet-bi",
      headers: hg,
      body: JSON.stringify({
        cua,
        hanh_dong: "thu_hoi",
        ly_do: "mất thiết bị",
      }),
    });
    assert.equal(r.status, 200);
    const sauThuHoi = s.may.so.docBaoMat(NHA).length; // 1 dòng "thu_hoi_thiet_bi"
    // tin của cửa đã thu hồi: không vào sổ ghi, chỉ 1 cảnh báo dù tới 2 tin liền
    const sk = (stt: number) => {
      const du: SuKien = {
        boot: 1,
        stt,
        t: 1_800_000_000 + stt,
        su_kien: "mo",
        cach: "nut",
        sai: 0,
      };
      du.ky = kySuKien(s.may.cauHinh.kCua(cua), NHA, cua, du);
      return JSON.stringify(du);
    };
    s.may.cong.nhan(`khoacua/${NHA}/${cua}/nhatky`, sk(1), Date.now());
    s.may.cong.nhan(`khoacua/${NHA}/${cua}/nhatky`, sk(2), Date.now());
    assert.equal(s.may.so.doc(NHA, 100).length, 0);
    const bm = s.may.so.docBaoMat(NHA);
    assert.equal(bm.length, sauThuHoi + 1);
    assert.ok(JSON.stringify(bm).includes("tin_thiet_bi_thu_hoi"));
    // lệnh cho cửa đã thu hồi bị từ chối trước khi tới bộ ký
    r = await goi(s.cong, {
      method: "POST",
      duong: "/api/lenh",
      headers: hg,
      body: JSON.stringify({ cua, lenh: "mo" }),
    });
    assert.equal(r.status, 409);
    assert.equal(r.json().ma, "da_thu_hoi");
    // khôi phục -> tin lại được ghi
    r = await goi(s.cong, {
      method: "POST",
      duong: "/api/thiet-bi",
      headers: hg,
      body: JSON.stringify({ cua, hanh_dong: "khoi_phuc" }),
    });
    assert.equal(r.status, 200);
    s.may.cong.nhan(`khoacua/${NHA}/${cua}/nhatky`, sk(3), Date.now());
    assert.equal(s.may.so.doc(NHA, 100).length, 1);
    // cửa không có trong bảng / yêu cầu sai dạng
    r = await goi(s.cong, {
      method: "POST",
      duong: "/api/thiet-bi",
      headers: hg,
      body: JSON.stringify({ cua: "khong-co", hanh_dong: "thu_hoi" }),
    });
    assert.equal(r.status, 404);
    r = await goi(s.cong, {
      method: "POST",
      duong: "/api/thiet-bi",
      headers: hg,
      body: JSON.stringify({ cua, hanh_dong: "xoa" }),
    });
    assert.equal(r.status, 400);
  } finally {
    s.dong();
    tm.don();
  }
});

test("vòng sửa bảo mật & API: xóa lịch sử ghi bao_mat + khóa theo nhà; ID vân tay 1..299; gioi_han số thực không 500; cau-hinh giữ bản trên đĩa", async () => {
  const NHA = "nhom3-a7f2";
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  const hg = { ...headerGhi(s.cong), cookie: s.cookie };
  try {
    // 1. Fingerprint ID: 1..299 hợp lệ, 300 bị từ chối (400)
    assert.equal(
      (
        await goi(s.cong, {
          method: "POST",
          duong: "/api/the",
          headers: hg,
          body: JSON.stringify({ loai: "van_tay", ma: "299", ten: "Max" }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await goi(s.cong, {
          method: "POST",
          duong: "/api/the",
          headers: hg,
          body: JSON.stringify({ loai: "van_tay", ma: "300", ten: "Qua" }),
        })
      ).status,
      400,
    );

    // 2. gioi_han dạng số thực không gây ERR_SQLITE_ERROR 500
    assert.equal(
      (
        await goi(s.cong, {
          duong: "/api/lich-su?gioi_han=1.5",
          headers: { cookie: s.cookie },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await goi(s.cong, {
          duong: "/api/bao-mat?gioi_han=2.7",
          headers: { cookie: s.cookie },
        })
      ).status,
      200,
    );

    // 3. DELETE /api/lich-su (Rủi ro 20): chặn xóa nhà khác + để lại dấu vết xoa_lich_su trong bao_mat
    assert.equal(
      (
        await goi(s.cong, {
          method: "DELETE",
          duong: "/api/lich-su?nha=nha-khac",
          headers: hg,
          body: "{}",
        })
      ).status,
      400,
    );
    const xoa = await goi(s.cong, {
      method: "DELETE",
      duong: "/api/lich-su",
      headers: hg,
      body: "{}",
    });
    assert.equal(xoa.status, 200);
    const bm = s.may.so.docBaoMat(NHA);
    assert.ok(
      bm.some((b) => b.loai === "xoa_lich_su" && b.muc === "canh_bao"),
      "xóa lịch sử phải ghi dấu vết cảnh báo trong bao_mat",
    );

    // 4. POST /api/cau-hinh đổi trường cần khởi động lại → GET /api/cau-hinh vẫn hiện bản trên đĩa + canKhoiDongLai: true
    const chCu = (
      await goi(s.cong, { duong: "/api/cau-hinh", headers: { cookie: s.cookie } })
    ).json();
    assert.equal(chCu.canKhoiDongLai, false);
    const luu = await goi(s.cong, {
      method: "POST",
      duong: "/api/cau-hinh",
      headers: hg,
      body: JSON.stringify({
        ...chCu.cauHinh,
        broker_rieng: { host: "127.0.0.1", cong: 8884 },
      }),
    });
    assert.equal(luu.status, 200);
    assert.equal(luu.json().canKhoiDongLai, true);
    const chMoi = (
      await goi(s.cong, { duong: "/api/cau-hinh", headers: { cookie: s.cookie } })
    ).json();
    assert.equal(chMoi.canKhoiDongLai, true);
    assert.equal(chMoi.cauHinh.broker_rieng.cong, 8884);
  } finally {
    s.dong();
    tm.don();
  }
});

test("rủi ro #1 / OWASP I4: tin đi lên (nhatky, trangthai) thiếu hoặc sai chữ ký bị chặn trước SQLite & ảnh cửa và ghi vào bao_mat", async () => {
  const NHA = "nhom3-a7f2";
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  try {
    const cua = "cua-chinh";
    const kCua = s.may.cauHinh.kCua(cua);
    const luc = Date.now();

    // 1. Nhật ký giả KHÔNG có chữ ký -> bị bỏ, ghi cảnh báo tin_di_len_thieu_ky
    const skGia: SuKien = {
      boot: 1,
      stt: 1,
      t: 1_800_000_001,
      su_kien: "mo",
      cach: "the",
      ma: "DE:AD:BE:EF",
      lydo: "Gia mao",
      sai: 0,
    };
    s.may.cong.nhan(`khoacua/${NHA}/${cua}/nhatky`, JSON.stringify(skGia), luc);
    assert.equal(s.may.so.doc(NHA, 100).length, 0);

    // 2. Nhật ký ký sai (sửa 1 trường sau khi ký) -> bị bỏ, ghi cảnh báo tin_di_len_ky_sai
    const ky = kySuKien(kCua, NHA, cua, skGia);
    s.may.cong.nhan(
      `khoacua/${NHA}/${cua}/nhatky`,
      JSON.stringify({ ...skGia, stt: 2, ky }),
      luc + 100,
    );
    assert.equal(s.may.so.doc(NHA, 100).length, 0);

    // 3. Trangthai giả (bơm nonce giả, sai chữ ký) -> KHÔNG lọt vào anhCua
    const ttGia: TrangThai = {
      t: 1_800_000_002,
      boot: 1,
      cua: "mo",
      che_do: "thuong",
      sai: 0,
      so_the: 1,
      van_tay: true,
      so_van_tay: 1,
      fw: "nop-2.4",
      nonce: "aaaaaaaaaaaaaaaa",
      con_lai: 0,
      muc_khoa: 0,
      hai_lop: false,
      ky: "0".repeat(64),
    };
    s.may.cong.nhan(
      `khoacua/${NHA}/${cua}/trangthai`,
      JSON.stringify(ttGia),
      luc + 200,
    );
    assert.equal(s.may.cong.anhCua()[cua]?.trangThai ?? null, null);

    // 4. Kiểm đủ 2 loại cảnh báo trong bao_mat
    const bm = s.may.so.docBaoMat(NHA);
    assert.ok(bm.some((b) => b.loai === "tin_di_len_thieu_ky"));
    assert.ok(bm.some((b) => b.loai === "tin_di_len_ky_sai"));

    // 5. Tin có chữ ký đúng (kể cả bản gửi lại gui_lai: true) -> được ghi và vào anhCua
    s.may.cong.nhan(
      `khoacua/${NHA}/${cua}/nhatky`,
      JSON.stringify({ ...skGia, ky, gui_lai: true }),
      luc + 300,
    );
    assert.equal(s.may.so.doc(NHA, 100).length, 1);
    const ttThat: TrangThai = { ...ttGia, ky: undefined };
    ttThat.ky = kyTrangThai(kCua, NHA, cua, ttThat);
    s.may.cong.nhan(
      `khoacua/${NHA}/${cua}/trangthai`,
      JSON.stringify(ttThat),
      luc + 400,
    );
    assert.equal(s.may.cong.anhCua()[cua]?.trangThai?.gt.nonce, "aaaaaaaaaaaaaaaa");
  } finally {
    s.dong();
    tm.don();
  }
});

test("audit log đăng nhập/đổi mật khẩu, khóa nhà trên /api/lich-su + lọc CSV không nhân đôi canhbao, nhaDangChay tách bản trên đĩa và fail-closed khi thiếu K_goc", async () => {
  const NHA = "nhom3-a7f2";
  const tm = thuMucTam("khoacua-mc-");
  const s = await batServer(tm);
  const hg = { ...headerGhi(s.cong), cookie: s.cookie };
  try {
    // 1. GET /api/lich-su và /api/lich-su.csv chặn ?nha= khác nhà đang chạy
    assert.equal(
      (
        await goi(s.cong, {
          duong: "/api/lich-su?nha=nha-khac",
          headers: { cookie: s.cookie },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await goi(s.cong, {
          duong: "/api/lich-su.csv?nha=nha-khac",
          headers: { cookie: s.cookie },
        })
      ).status,
      400,
    );

    // 2. CSV mặc định bỏ kênh canhbao (không nhân đôi) và lọc đúng theo cua/tu/den
    const kCua = s.may.cauHinh.kCua("cua-chinh");
    const sk1: SuKien = {
      boot: 1,
      stt: 1,
      t: Date.UTC(2026, 9, 10, 1, 0, 0) / 1000, // 2026-10-10 08:00 VN
      su_kien: "khoa_tam",
      cach: "the",
      ma: "AA:BB:CC:DD",
      lydo: "Sai 5 lan",
      sai: 5,
    };
    sk1.ky = kySuKien(kCua, NHA, "cua-chinh", sk1);
    s.may.cong.nhan(
      `khoacua/${NHA}/cua-chinh/nhatky`,
      JSON.stringify(sk1),
      Date.now(),
    );
    s.may.cong.nhan(
      `khoacua/${NHA}/cua-chinh/canhbao`,
      JSON.stringify(sk1),
      Date.now() + 10,
    );
    const csvMacDinh = await goi(s.cong, {
      duong: `/api/lich-su.csv?nha=${NHA}&cua=cua-chinh&tu=2026-10-10&den=2026-10-10`,
      headers: { cookie: s.cookie },
    });
    assert.equal(csvMacDinh.status, 200);
    const dongCsv = csvMacDinh.body.trim().split(/\r?\n/);
    assert.equal(dongCsv.length, 2, "1 dòng tiêu đề + 1 dòng nhatky (không nhân đôi canhbao)");
    assert.match(dongCsv[1], /,cua-chinh,nhatky,/);

    // 3. GET /api/cau-hinh trả nhaDangChay riêng với cauHinh.nha sau khi lưu đổi nhà
    const chCu = (
      await goi(s.cong, { duong: "/api/cau-hinh", headers: { cookie: s.cookie } })
    ).json();
    assert.equal(chCu.nhaDangChay, NHA);
    await goi(s.cong, {
      method: "POST",
      duong: "/api/cau-hinh",
      headers: hg,
      body: JSON.stringify({ ...chCu.cauHinh, nha: "nha-moi-sau-khoi-dong" }),
    });
    const chMoi = (
      await goi(s.cong, { duong: "/api/cau-hinh", headers: { cookie: s.cookie } })
    ).json();
    assert.equal(chMoi.nhaDangChay, NHA);
    assert.equal(chMoi.cauHinh.nha, "nha-moi-sau-khoi-dong");

    // 4. Đổi mật khẩu sai 5 lần -> lần 6 trả HTTP 429 + Retry-After + ghi bao_mat
    for (let i = 0; i < 5; i++) {
      const r = await goi(s.cong, {
        method: "POST",
        duong: "/api/doi-mat-khau",
        headers: hg,
        body: JSON.stringify({
          mat_khau_cu: `sai-mat-khau-${i}`,
          mat_khau_moi: "mat-khau-moi-9999",
        }),
      });
      assert.equal(r.status, 400);
    }
    const r429 = await goi(s.cong, {
      method: "POST",
      duong: "/api/doi-mat-khau",
      headers: hg,
      body: JSON.stringify({
        mat_khau_cu: MK,
        mat_khau_moi: "mat-khau-moi-9999",
      }),
    });
    assert.equal(r429.status, 429);
    assert.ok(Number(r429.headers["retry-after"]) > 0);
    const bm = s.may.so.docBaoMat(NHA);
    assert.ok(bm.some((b) => b.loai === "doi_mat_khau_sai"));
  } finally {
    s.dong();
    tm.don();
  }

  // 5. Fail-closed khi thiếu khoa-hmac.txt: không bỏ qua kiểm chữ ký dữ liệu đi lên
  const tm2 = thuMucTam("khoacua-fc-");
  const { unlinkSync } = await import("node:fs");
  unlinkSync(join(tm2.biMat, "khoa-hmac.txt"));
  const s2 = await batServer(tm2);
  try {
    s2.may.cong.nhan(
      `khoacua/${NHA}/cua-chinh/nhatky`,
      JSON.stringify({
        boot: 1,
        stt: 1,
        t: 1_800_000_001,
        su_kien: "mo",
        cach: "nut",
        lydo: "Khong co khoa",
        sai: 0,
      }),
      Date.now(),
    );
    assert.equal(s2.may.so.doc(NHA, 100).length, 0, "thiếu K_goc vẫn phải chặn tin đi lên (fail-closed)");
    assert.ok(
      s2.may.so.docBaoMat(NHA).some((b) => b.loai === "tin_di_len_loi_khoa"),
    );
  } finally {
    s2.dong();
    tm2.don();
  }
});
