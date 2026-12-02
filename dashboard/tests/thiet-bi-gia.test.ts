// Giám sát tiến trình thiết bị giả (may-chu/thiet-bi-gia/giam-sat.ts): bật bằng fork + tsx, tắt = kill,
// chết bất ngờ thì báo lỗi chứ không làm sập server; thiết bị chỉ nhận K_cua của chính nó.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { napCauHinh } from "../may-chu/cau-hinh.ts";
import { khoaCua } from "../may-chu/ky-lenh.ts";
import { taoGiamSat, type GiamSat } from "../may-chu/thiet-bi-gia/giam-sat.ts";
import { K_GOC_THU, ngu, thuMucTam } from "./tien-ich.ts";

function dung(duongDanChay?: string) {
  const tm = thuMucTam("khoacua-tbg-");
  // Chế độ công cộng trỏ vào cổng không có gì: không cần CA / tài khoản, thiết bị cứ thử nối lại
  writeFileSync(
    join(tm.duLieu, "cau-hinh.json"),
    JSON.stringify({
      che_do: "cong_cong",
      broker_cong_cong: { url: "mqtt://127.0.0.1:1" },
    }),
  );
  const cauHinh = napCauHinh({
    thuMucDuLieu: tm.duLieu,
    thuMucBiMat: tm.biMat,
  });
  const doi: ReturnType<GiamSat["trangThai"]>[] = [];
  const gs = taoGiamSat({
    cauHinh,
    thuMucDuLieu: tm.duLieu,
    bao: () => {},
    khiDoi: (t) => doi.push(t),
    ...(duongDanChay ? { duongDanChay } : {}),
  });
  return { tm, gs, doi };
}

async function cho(dk: () => boolean, ms = 15_000) {
  const den = Date.now() + ms;
  while (!dk()) {
    if (Date.now() > den) throw new Error("hết giờ chờ");
    await ngu(50);
  }
}

test("tiến trình chết bất ngờ (exit 3) → trạng thái 'loi' kèm mã thoát; server (tiến trình test) vẫn chạy", async () => {
  const { tm, gs } = dung();
  const conChet = join(tm.goc, "con-chet.mjs");
  writeFileSync(
    conChet,
    `process.on("message", (v) => {
      if (v.loai !== "khoi_tao") return;
      process.send({ loai: "nhat_ky", dong: "nhan " + Object.keys(v.cauHinh).sort().join(",") + " k=" + v.cauHinh.kCuaHex });
      process.send({ loai: "trang_thai", dangNoi: false, matMangDen: null, tuDong: false, ban: false, hangCho: 0, boVi: 0, may: {} });
      setTimeout(() => process.exit(3), 150);
    });`,
  );
  const gs2 = taoGiamSat({
    cauHinh: napCauHinh({ thuMucDuLieu: tm.duLieu, thuMucBiMat: tm.biMat }),
    thuMucDuLieu: tm.duLieu,
    bao: () => {},
    duongDanChay: conChet,
  });
  try {
    assert.deepEqual(gs2.hanhDong({ hanh_dong: "bat" }), { ok: true });
    await cho(() => gs2.trangThai().tinhTrang === "loi");
    const tt = gs2.trangThai();
    assert.match(tt.loi!, /thoát bất ngờ \(mã 3/);
    assert.equal(gs2.dangChay(), false);
    const dong = tt.nhatKy
      .map((x) => x.dong)
      .find((d) => d.startsWith("nhan "))!;
    // thiết bị nhận K_cua của RIÊNG cửa mình, không bao giờ K_goc
    assert.ok(!dong.includes(K_GOC_THU));
    assert.ok(
      dong.endsWith(
        `k=${khoaCua(K_GOC_THU, "nhom3-a7f2", "cua-gia").toString("hex")}`,
      ),
    );
    assert.match(dong, /nhan cua,duongDanLuu,kCuaHex,nha,tuDong,tuyChon,url/);
    assert.deepEqual(gs2.hanhDong({ hanh_dong: "exit" }), {
      ok: false,
      loi: "thiết bị giả chưa bật",
    });
  } finally {
    gs2.dong();
    gs.dong();
    tm.don();
  }
});

test("chay.ts thật (fork + tsx): bật → báo trạng thái định kỳ, nhận thao tác (quét thẻ); tắt = kill → 'tat'", async () => {
  const { tm, gs, doi } = dung();
  try {
    assert.deepEqual(gs.hanhDong({ hanh_dong: "bat" }), { ok: true });
    assert.deepEqual(
      gs.hanhDong({ hanh_dong: "bat" }),
      { ok: true },
      "bật lần hai: không mở tiến trình thứ hai",
    );
    await cho(
      () =>
        gs.trangThai().tinhTrang === "dang_chay" &&
        gs.trangThai().thietBi !== null,
    );
    const truoc = gs.trangThai().thietBi!;
    assert.equal(truoc.dangNoi, false, "không có broker ở cổng 1");
    assert.equal(truoc.may.fw, "gia-ts-2.4");
    assert.equal(truoc.may.boot, 1);
    // quét thẻ master rồi một thẻ mới → thêm thẻ (luật cửa chạy trong tiến trình con)
    assert.deepEqual(gs.hanhDong({ hanh_dong: "quet", uid: "master" }), {
      ok: true,
    });
    await ngu(200);
    gs.hanhDong({ hanh_dong: "quet", uid: "aa:bb:cc:dd" });
    await cho(() =>
      (gs.trangThai().thietBi?.may.the ?? []).includes("AA:BB:CC:DD"),
    );
    assert.equal(gs.trangThai().thietBi!.may.so_the, 3);
    gs.hanhDong({ hanh_dong: "ban", giay: 2 });
    await cho(() => gs.trangThai().thietBi?.ban === true, 3000);
    const pid = gs.trangThai().pid!;
    gs.hanhDong({ hanh_dong: "tat" });
    // bật ngay khi exit chưa về: không được trả ok giả (không có gì được bật)
    const batNgay = gs.hanhDong({ hanh_dong: "bat" });
    assert.equal(batNgay.ok, false);
    assert.match(!batNgay.ok ? batNgay.loi : "", /đang tắt/);
    await cho(() => gs.trangThai().tinhTrang === "tat");
    assert.equal(gs.trangThai().pid, null);
    assert.equal(gs.trangThai().loi, null, "tắt chủ động không phải lỗi");
    assert.throws(() => process.kill(pid, 0), "tiến trình con đã chết");
    assert.ok(doi.some((t) => t.tinhTrang === "dang_chay"));
    // bật lại: boot tăng (file "NVS" giả còn giữ thẻ đã thêm)
    gs.hanhDong({ hanh_dong: "bat" });
    await cho(() => gs.trangThai().thietBi?.may.boot === 2);
    assert.ok(gs.trangThai().thietBi!.may.the.includes("AA:BB:CC:DD"));
  } finally {
    gs.dong();
    await ngu(200);
    tm.don();
  }
});

test("chay.ts thật: reset giữa lúc khóa tạm KHÔNG gỡ được khóa (file NVS giả lưu sai + dangKhoa); thẻ đúng vẫn bị từ chối; file NVS bị đọc liên tục (Windows: rename EPERM) không làm chết thiết bị", async () => {
  const { tm, gs } = dung();
  const fileLuu = join(tm.duLieu, "thiet-bi-gia.cua-gia.json");
  const docLuu = () => {
    try {
      return JSON.parse(readFileSync(fileLuu, "utf8")) as {
        dangKhoa?: boolean;
        sai?: number;
      };
    } catch {
      return null;
    }
  };
  // Một "antivirus / trình soạn thảo" mở đọc file NVS liên tục: trên Windows renameSync ném EPERM
  const docLienTuc = setInterval(docLuu, 1);
  try {
    assert.deepEqual(gs.hanhDong({ hanh_dong: "bat" }), { ok: true });
    await cho(() => gs.trangThai().thietBi !== null);
    for (let i = 0; i < 5; i++) {
      gs.hanhDong({ hanh_dong: "quet", uid: "la" });
      await ngu(60);
    }
    await cho(() => gs.trangThai().thietBi?.may.che_do === "khoa_tam", 5000);
    await cho(() => docLuu()?.dangKhoa === true, 5000);
    assert.equal(docLuu()?.sai, 5);
    gs.hanhDong({ hanh_dong: "reset" });
    await cho(() => gs.trangThai().thietBi?.may.boot === 2, 5000);
    const sau = gs.trangThai().thietBi!.may;
    assert.equal(sau.che_do, "khoa_tam", "khởi động lại vẫn khóa");
    assert.equal(sau.muc_khoa, 1, "không lên bậc");
    assert.ok(sau.con_lai > 25 && sau.con_lai <= 30, `con_lai ${sau.con_lai}`);
    assert.equal(sau.sai, 5);
    gs.hanhDong({ hanh_dong: "quet", uid: "DE:AD:BE:EF" });
    await ngu(300);
    assert.equal(
      gs.trangThai().thietBi!.may.cua,
      "khoa",
      "thẻ đúng bị từ chối lúc đang khóa",
    );
    assert.ok(
      gs
        .trangThai()
        .nhatKy.some((x) => x.dong.includes("quet the DE:AD:BE:EF")),
    );
    assert.equal(
      gs.trangThai().tinhTrang,
      "dang_chay",
      "thiết bị giả không chết vì EPERM",
    );
    assert.equal(gs.trangThai().loi, null);
  } finally {
    clearInterval(docLienTuc);
    gs.dong();
    await ngu(200);
    tm.don();
  }
});
