// Chạy: npm test — kiểm sổ ghi SQLite, đường HTTP của máy ghi, và việc phát lại lịch sử vào kho.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { batMayGhi, thanhCsv } from "../may-chu/may-ghi.ts";
import { moSoGhi } from "../may-chu/so-ghi.ts";
import { khoRong, xuLy } from "../src/lib/kho.ts";

const GOC = "khoacua/nhom3-a7f2/cua-chinh";

function suKien(stt: number, them: Record<string, unknown> = {}) {
  return JSON.stringify({
    boot: 1,
    stt,
    t: 1790000000 + stt,
    su_kien: "mo",
    cach: "the",
    ma: "DE:AD:BE:EF",
    lydo: "The hop le",
    sai: 0,
    ...them,
  });
}

test("sổ ghi chỉ cất nhatky/canhbao đúng hợp đồng", () => {
  const so = moSoGhi(":memory:");
  assert.equal(so.ghi(`${GOC}/nhatky`, suKien(1), 1000), true);
  assert.equal(
    so.ghi(`${GOC}/canhbao`, suKien(1, { su_kien: "khoa_tam" }), 1001),
    true,
  );
  assert.equal(so.ghi(`${GOC}/trangthai`, "{}", 1002), false); // không phải sự kiện
  assert.equal(so.ghi(`${GOC}/nhatky`, "khong phai json", 1003), false);
  assert.equal(so.ghi(`${GOC}/nhatky`, '{"boot":1}', 1004), false); // sai hợp đồng
  assert.equal(so.ghi("rac/topic", suKien(2), 1005), false);
  assert.equal(so.doc("nhom3-a7f2", 100).length, 2);
  so.dong();
});

test("coSuKien: nhận ra sự kiện đã cất (so nội dung trừ gui_lai, từ mốc thời gian)", () => {
  const so = moSoGhi(":memory:");
  so.ghi(`${GOC}/nhatky`, suKien(7), 10_000);
  const gt = {
    ...(JSON.parse(suKien(7)) as Record<string, unknown>),
    gui_lai: true,
  };
  const s = gt as unknown as Parameters<typeof so.coSuKien>[3];
  assert.equal(so.coSuKien("nhom3-a7f2", "cua-chinh", "nhatky", s, 0), true);
  assert.equal(
    so.coSuKien("nhom3-a7f2", "cua-chinh", "nhatky", s, 20_000),
    false,
  ); // cất trước mốc
  assert.equal(so.coSuKien("nhom3-a7f2", "cua-chinh", "canhbao", s, 0), false); // khác kênh
  assert.equal(
    so.coSuKien("nhom3-a7f2", "cua-chinh", "nhatky", { ...s, lydo: "khac" }, 0),
    false,
  ); // khác nội dung
  so.dong();
});

test("đọc trả N tin MỚI NHẤT theo thứ tự cũ → mới, tách theo nhà", () => {
  const so = moSoGhi(":memory:");
  for (let i = 1; i <= 5; i++) so.ghi(`${GOC}/nhatky`, suKien(i), 1000 + i);
  so.ghi(`khoacua/nha-khac/cua-chinh/nhatky`, suKien(1), 2000);
  const ra = so.doc("nhom3-a7f2", 3);
  assert.deepEqual(
    ra.map((x) => x.nhanLuc),
    [1003, 1004, 1005],
  );
  assert.equal(ra[0].topic, `${GOC}/nhatky`);
  assert.equal(so.doc("nha-khac", 10).length, 1);
  so.dong();
});

test("xóa một nhà không đụng nhà khác, mốc 'ghi từ' dời về lúc xóa", () => {
  const so = moSoGhi(":memory:");
  so.themNha("nhom3-a7f2", 100);
  assert.equal(so.themNha("nhom3-a7f2", 200), false); // đã có -> giữ mốc cũ
  so.ghi(`${GOC}/nhatky`, suKien(1), 1000);
  so.ghi(`khoacua/nha-khac/c/nhatky`, suKien(1), 1000);
  assert.equal(so.xoa("nhom3-a7f2", 5000), 1);
  assert.equal(so.doc("nhom3-a7f2", 10).length, 0);
  assert.equal(so.doc("nha-khac", 10).length, 1);
  assert.equal(so.dsNha().find((n) => n.nha === "nhom3-a7f2")?.tuLuc, 5000);
  so.dong();
});

test("phát lại lịch sử: gộp canhbao, phát hiện thiếu tin như tin sống", () => {
  const tin = [
    { topic: `${GOC}/nhatky`, noiDung: suKien(1), nhanLuc: 1_000 },
    {
      topic: `${GOC}/nhatky`,
      noiDung: suKien(2, { su_kien: "khoa_tam" }),
      nhanLuc: 2_000,
    },
    {
      topic: `${GOC}/canhbao`,
      noiDung: suKien(2, { su_kien: "khoa_tam" }),
      nhanLuc: 2_010,
    },
    { topic: `${GOC}/nhatky`, noiDung: suKien(5), nhanLuc: 3_000 }, // mất 3, 4
  ];
  const k = xuLy(khoRong(), { loai: "nap_lich_su", tin });
  assert.equal(k.nhatKy.filter((d) => d.loai === "su_kien").length, 3);
  const thieu = k.nhatKy.find((d) => d.loai === "thieu");
  assert.ok(
    thieu && thieu.loai === "thieu" && thieu.tu === 3 && thieu.den === 4,
  );
  const khoaTam = k.nhatKy.find((d) => d.loai === "su_kien" && d.tin.stt === 2);
  assert.ok(khoaTam?.loai === "su_kien" && khoaTam.canhBao);
  assert.deepEqual(k.cua["cua-chinh"].sttCuoi, { boot: 1, stt: 5 });
});

test("nạp lịch sử thay bản trình duyệt; tin sống trùng tới ngay sau không thành 2 dòng", () => {
  let k = xuLy(khoRong(), {
    loai: "tin",
    topic: `${GOC}/nhatky`,
    noiDung: suKien(9),
    nhanLuc: 1,
  });
  k = xuLy(k, {
    loai: "nap_lich_su",
    tin: [{ topic: `${GOC}/nhatky`, noiDung: suKien(1), nhanLuc: 10_000 }],
  });
  assert.equal(k.nhatKy.length, 1); // dòng stt 9 cũ của trình duyệt bị thay
  // tin sống đã giữ lại trong lúc chờ máy ghi, và máy ghi cũng đã cất nó
  k = xuLy(k, {
    loai: "tin",
    topic: `${GOC}/nhatky`,
    noiDung: suKien(1),
    nhanLuc: 10_050,
  });
  k = xuLy(k, {
    loai: "tin",
    topic: `${GOC}/nhatky`,
    noiDung: suKien(2),
    nhanLuc: 11_000,
  });
  assert.equal(k.nhatKy.length, 2);
  assert.equal(
    k.nhatKy.some((d) => d.loai === "thieu"),
    false,
  );
});

test("CSV: có BOM, giờ ISO, bọc ô có dấu phẩy", () => {
  const csv = thanhCsv([
    {
      topic: `${GOC}/nhatky`,
      noiDung: suKien(1, { lydo: "a, b" }),
      nhanLuc: 0,
    },
  ]);
  assert.ok(csv.startsWith("﻿nhan_luc,cua,kenh"));
  assert.match(csv, /1970-01-01T00:00:00\.000Z,cua-chinh,nhatky,1,1,2026-/);
  assert.match(csv, /"a, b"/);
});

test("HTTP: đọc / xóa / CSV / từ chối mã nhà lạ (broker không nối được vẫn trả lời)", async () => {
  const may = batMayGhi({
    duongDan: ":memory:",
    broker: "mqtt://127.0.0.1:1", // không có gì ở đây -> máy ghi tự thử lại, HTTP vẫn chạy
    bao: () => {},
  });
  const sv = createServer((req, res) => may.xuLyHttp(req, res));
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  const goc = `http://127.0.0.1:${(sv.address() as AddressInfo).port}`;
  try {
    const r1 = await fetch(`${goc}/api/lich-su?nha=nhom3-a7f2`);
    assert.equal(r1.status, 200);
    const du = await r1.json();
    assert.deepEqual(du.tin, []);
    assert.equal(du.noiBroker, false);
    assert.equal(typeof du.tuLuc, "number");

    assert.equal((await fetch(`${goc}/api/lich-su?nha=a/b`)).status, 400);
    assert.equal((await fetch(`${goc}/api/khac`)).status, 404);
    const r2 = await fetch(`${goc}/api/lich-su?nha=nhom3-a7f2`, {
      method: "DELETE",
    });
    assert.deepEqual(await r2.json(), { daXoa: 0 });
    const r3 = await fetch(`${goc}/api/lich-su.csv?nha=nhom3-a7f2`);
    assert.match(r3.headers.get("content-type") ?? "", /text\/csv/);
  } finally {
    sv.close();
    may.dong();
  }
});
