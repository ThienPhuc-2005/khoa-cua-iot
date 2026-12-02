// Plugin Vite (may-chu/plugin-vite.ts) với server Vite THẬT: `server.restart()` — đúng cách Vite khởi động lại
// khi sửa vite.config.ts / may-chu/*.ts / bấm `r` (dựng server mới TRƯỚC, đóng server cũ SAU) — không được
// làm server mới mất quyền ký, và không để hai bản server chạy chồng nhau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { createServer, preview } from "vite";
import { mayChuDangChay, mayChuKhoaCua } from "../may-chu/plugin-vite.ts";
import { goi, thuMucTam, type TraLoi } from "./tien-ich.ts";

test("Vite restart(): bản mới giữ khóa ký (quyenKy = duoc), bản cũ đã đóng; tắt hẳn thì nhả khóa", async () => {
  const tm = thuMucTam("khoacua-vite-");
  const khoa = join(tm.biMat, "may-ky.lock");
  const nhatKy: string[] = [];
  const server = await createServer({
    configFile: false,
    root: tm.goc,
    logLevel: "silent",
    clearScreen: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { port: 0, host: "127.0.0.1", strictPort: false, watch: null },
    plugins: [
      mayChuKhoaCua({
        thuMucDuLieu: tm.duLieu,
        thuMucBiMat: tm.biMat,
        bao: (d) => nhatKy.push(d),
        velxioHealth: "http://127.0.0.1:1/",
      }),
    ],
  });
  try {
    await server.listen();
    const dau = mayChuDangChay();
    assert.ok(dau);
    assert.equal(dau.boLenh.trangThai().quyenKy, "duoc");
    assert.equal(readFileSync(khoa, "utf8").trim(), String(process.pid));

    await server.restart();
    const moi = mayChuDangChay();
    assert.ok(moi && moi !== dau, "có bản server mới");
    assert.ok(existsSync(khoa), "file khóa ký còn sau restart");
    assert.equal(moi.boLenh.trangThai().quyenKy, "duoc");
    assert.equal(
      nhatKy.filter((d) => d === "da dong").length,
      1,
      "bản cũ đã đóng đúng một lần",
    );
    assert.throws(
      () => dau.so.db.prepare("SELECT 1").get(),
      "SQLite của bản cũ đã đóng",
    );
  } finally {
    await server.close();
  }
  try {
    assert.equal(mayChuDangChay(), undefined);
    assert.ok(!existsSync(khoa), "tắt server thì nhả khóa ký");
  } finally {
    tm.don();
  }
});

/** Mọi response (trang, file tĩnh, /api, 404) phải cấm nhúng khung. */
function camNhung(r: TraLoi, duong: string) {
  assert.equal(
    r.headers["x-frame-options"],
    "DENY",
    `${duong}: X-Frame-Options`,
  );
  assert.match(
    String(r.headers["content-security-policy"]),
    /frame-ancestors 'none'/,
    `${duong}: CSP frame-ancestors`,
  );
}

test("chống nhúng khung (clickjacking): `vite` lẫn `vite preview` — trang, file tĩnh, /api, 404 đều có X-Frame-Options DENY + frame-ancestors 'none'", async () => {
  const tm = thuMucTam("khoacua-vite-");
  const HTML =
    "<!doctype html><title>khoa cua thu</title><p>bang dieu khien</p>";
  writeFileSync(join(tm.goc, "index.html"), HTML);
  mkdirSync(join(tm.goc, "dist", "assets"), { recursive: true });
  writeFileSync(join(tm.goc, "dist", "index.html"), HTML);
  writeFileSync(join(tm.goc, "dist", "assets", "a.js"), "console.log(1)");
  const plugin = () =>
    mayChuKhoaCua({
      thuMucDuLieu: tm.duLieu,
      thuMucBiMat: tm.biMat,
      bao: () => {},
      velxioHealth: "http://127.0.0.1:1/",
    });
  const kiem = async (cong: number, duongTinh: string[]) => {
    for (const duong of [
      "/",
      ...duongTinh,
      "/api/trang-thai-dang-nhap",
      "/api/he-thong",
    ]) {
      const r = await goi(cong, { duong });
      camNhung(r, duong);
      if (duong === "/") assert.match(r.body, /bang dieu khien/);
      if (duong === "/api/trang-thai-dang-nhap") assert.equal(r.status, 200);
      if (duong === "/api/he-thong") assert.equal(r.status, 401);
    }
  };

  const dev = await createServer({
    configFile: false,
    root: tm.goc,
    logLevel: "silent",
    clearScreen: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { port: 0, host: "127.0.0.1", strictPort: false, watch: null },
    plugins: [plugin()],
  });
  try {
    await dev.listen();
    const cong = (dev.httpServer!.address() as AddressInfo).port;
    await kiem(cong, ["/index.html"]);
  } finally {
    await dev.close();
  }

  const pv = await preview({
    configFile: false,
    root: tm.goc,
    logLevel: "silent",
    clearScreen: false,
    build: { outDir: "dist" },
    preview: { port: 0, host: "127.0.0.1", strictPort: false },
    plugins: [plugin()],
  });
  try {
    const cong = (pv.httpServer.address() as AddressInfo).port;
    await kiem(cong, ["/assets/a.js", "/khong-co.png"]);
  } finally {
    await pv.close();
    tm.don();
  }
});
