// SSE (may-chu/su-kien.ts): text/event-stream không nén, gửi ảnh chụp đầu tiên, phát sự kiện, giữ kết nối
// bằng ": ping", đóng khi phiên hết / đăng xuất.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, request, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { taoHubSuKien } from "../may-chu/su-kien.ts";
import { ngu } from "./tien-ich.ts";

async function moHub(conSong: (k: string) => boolean, nhipMs = 40) {
  const hub = taoHubSuKien({ conSong, nhipMs, toiDa: 2 });
  const sv = createServer((req, res) =>
    hub.mo(req, res, "phien-1", [{ ten: "anh", du: { xin: "chao" } }]),
  );
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  return { hub, sv, cong: (sv.address() as AddressInfo).port };
}

/** Mở SSE, gom chữ nhận được; `xong` resolve khi server đóng dòng. */
function nghe(cong: number) {
  let chu = "";
  let res: IncomingMessage | null = null;
  const moRa = new Promise<IncomingMessage>((ok) => {
    const req = request(
      { host: "127.0.0.1", port: cong, path: "/", agent: false },
      (r) => {
        res = r;
        r.setEncoding("utf8");
        r.on("data", (m: string) => (chu += m));
        ok(r);
      },
    );
    req.end();
  });
  const xong = moRa.then(
    (r) => new Promise<void>((ok) => r.on("close", () => ok())),
  );
  return { moRa, xong, chu: () => chu, huy: () => res?.destroy() };
}

test("SSE: header đúng, không nén, ảnh chụp đầu tiên rồi sự kiện phát sau, ping giữ kết nối", async () => {
  const { hub, sv, cong } = await moHub(() => true);
  const n = nghe(cong);
  try {
    const r = await n.moRa;
    assert.equal(r.statusCode, 200);
    assert.match(String(r.headers["content-type"]), /^text\/event-stream/);
    assert.equal(r.headers["content-encoding"], undefined);
    assert.match(String(r.headers["cache-control"]), /no-cache/);
    assert.equal(r.headers["x-accel-buffering"], "no");
    await ngu(20);
    hub.phat("tin", { topic: "khoacua/n/c/ketnoi", noiDung: "online" });
    await ngu(100);
    const chu = n.chu();
    assert.ok(chu.startsWith("retry: 3000\n\n"));
    assert.ok(chu.includes('event: anh\ndata: {"xin":"chao"}\n\n'));
    assert.ok(
      chu.includes(
        'event: tin\ndata: {"topic":"khoacua/n/c/ketnoi","noiDung":"online"}\n\n',
      ),
    );
    assert.ok(chu.indexOf("event: anh") < chu.indexOf("event: tin"));
    assert.ok(chu.includes(": ping\n\n"), "có dòng giữ kết nối");
    assert.equal(hub.soKhach(), 1);
  } finally {
    n.huy();
    await ngu(20);
    assert.equal(hub.soKhach(), 0, "trình duyệt đóng thì bỏ khỏi danh sách");
    hub.dong();
    sv.close();
  }
});

test("SSE: phiên hết hạn (hỏi ở nhịp giữ kết nối) → gửi het_phien rồi đóng; đăng xuất → đóng ngay", async () => {
  const song = { v: true };
  const { hub, sv, cong } = await moHub(() => song.v);
  try {
    const a = nghe(cong);
    await a.moRa;
    song.v = false;
    await a.xong;
    assert.ok(a.chu().includes("event: het_phien"));
    song.v = true;
    const b = nghe(cong);
    await b.moRa;
    await ngu(10);
    hub.dongPhien("phien-1");
    await b.xong;
    assert.ok(b.chu().includes("event: het_phien"));
  } finally {
    hub.dong();
    sv.close();
  }
});

test("SSE: giới hạn số dòng mở cùng lúc (503 khi vượt)", async () => {
  const { hub, sv, cong } = await moHub(() => true, 10_000);
  const ds = [nghe(cong), nghe(cong)];
  try {
    await Promise.all(ds.map((d) => d.moRa));
    const thu3 = nghe(cong);
    const r = await thu3.moRa;
    assert.equal(r.statusCode, 503);
  } finally {
    ds.forEach((d) => d.huy());
    hub.dong();
    sv.close();
  }
});

/** Hub với server HTTP: đường /<khoa>/<vaiTro> mở một dòng cho phiên đó. */
async function moHubNhieuPhien(tuyChon: Parameters<typeof taoHubSuKien>[0]) {
  const hub = taoHubSuKien({ conSong: () => true, nhipMs: 10_000, ...tuyChon });
  const sv = createServer((req, res) => {
    const [, khoa, vaiTro] = (req.url ?? "/").split("/");
    hub.mo(req, res, khoa, [], vaiTro === "xem" ? "xem" : "quan_tri");
  });
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const cong = (sv.address() as AddressInfo).port;
  const mo = (duong: string) => {
    let chu = "";
    const moRa = new Promise<IncomingMessage>((ok) => {
      request(
        { host: "127.0.0.1", port: cong, path: duong, agent: false },
        (r) => {
          r.setEncoding("utf8");
          r.on("data", (m: string) => (chu += m));
          ok(r);
        },
      ).end();
    });
    const xong = moRa.then(
      (r) => new Promise<void>((ok) => r.on("close", () => ok())),
    );
    let huy = () => {};
    void moRa.then((r) => (huy = () => r.destroy()));
    return { moRa, xong, chu: () => chu, huy: () => huy() };
  };
  return { hub, sv, mo };
}

test("SSE: một phiên tối đa 3 dòng — mở dòng thứ 4 thì dòng CŨ NHẤT của chính phiên đó nhận thay_the và bị đóng, dòng mới vẫn mở", async () => {
  const { hub, sv, mo } = await moHubNhieuPhien({ toiDa: 20 });
  const ds = [mo("/A/quan_tri"), mo("/A/quan_tri"), mo("/A/quan_tri")];
  try {
    for (const d of ds) {
      assert.equal((await d.moRa).statusCode, 200);
      await ngu(10); // giữ thứ tự mở
    }
    const thu4 = mo("/A/quan_tri");
    assert.equal((await thu4.moRa).statusCode, 200);
    await ds[0].xong;
    assert.ok(
      ds[0].chu().includes("event: thay_the"),
      "dòng cũ nhất được báo thay_the",
    );
    await ngu(30);
    assert.equal(hub.soKhach(), 3);
    assert.ok(!ds[1].chu().includes("thay_the"));
    assert.ok(!ds[2].chu().includes("thay_the"));
    ds.push(thu4);
  } finally {
    ds.forEach((d) => d.huy());
    hub.dong();
    sv.close();
  }
});

test("SSE: phiên xem (đăng nhập nhiều lần) không chiếm được các chỗ dành cho quản trị; 20 dòng của phiên A không chặn phiên B", async () => {
  const { hub, sv, mo } = await moHubNhieuPhien({
    toiDa: 8,
    danhChoQuanTri: 3,
  });
  const ds: ReturnType<typeof mo>[] = [];
  try {
    // phiên xem X1..X4 mỗi phiên mở 3 dòng: chỉ 5 chỗ (8 - 3) cho vai xem
    const tl: number[] = [];
    for (const k of ["X1", "X2", "X3", "X4"])
      for (let i = 0; i < 3; i++) {
        const d = mo(`/${k}/xem`);
        ds.push(d);
        tl.push((await d.moRa).statusCode ?? 0);
      }
    assert.equal(tl.filter((s) => s === 200).length, 5);
    assert.equal(tl.filter((s) => s === 503).length, 7);
    await ngu(20);
    assert.equal(hub.soKhach(), 5);
    // quản trị vẫn mở được (chỗ dành riêng)
    const qt = mo("/Q/quan_tri");
    ds.push(qt);
    assert.equal((await qt.moRa).statusCode, 200);
    assert.equal(hub.soKhach(), 6);
  } finally {
    ds.forEach((d) => d.huy());
    hub.dong();
    sv.close();
  }

  // một phiên mở 20 dòng liên tiếp (toiDa mặc định 20): chỉ giữ 3 chỗ, phiên khác vẫn vào được
  const h2 = await moHubNhieuPhien({});
  const ds2: ReturnType<typeof h2.mo>[] = [];
  try {
    for (let i = 0; i < 20; i++) {
      const d = h2.mo("/A/xem");
      ds2.push(d);
      assert.equal((await d.moRa).statusCode, 200);
    }
    await ngu(30);
    assert.equal(h2.hub.soKhach(), 3);
    const b = h2.mo("/B/quan_tri");
    ds2.push(b);
    assert.equal(
      (await b.moRa).statusCode,
      200,
      "phiên B không bị 503 vì phiên A",
    );
    assert.equal(h2.hub.soKhach(), 4);
  } finally {
    ds2.forEach((d) => d.huy());
    h2.hub.dong();
    h2.sv.close();
  }
});

test("SSE: toiDaMoiPhien = 4 không cắt nhầm dòng đang mở khi mới có 2–3 dòng (lỗi slice âm)", async () => {
  const { hub, sv, mo } = await moHubNhieuPhien({
    toiDa: 20,
    toiDaMoiPhien: 4,
  });
  const ds = [mo("/A/quan_tri"), mo("/A/quan_tri"), mo("/A/quan_tri")];
  try {
    for (const d of ds) {
      assert.equal((await d.moRa).statusCode, 200);
      await ngu(10);
    }
    assert.equal(hub.soKhach(), 3);
    assert.ok(!ds[0].chu().includes("thay_the"));
    assert.ok(!ds[1].chu().includes("thay_the"));
  } finally {
    ds.forEach((d) => d.huy());
    hub.dong();
    sv.close();
  }
});
