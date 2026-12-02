// Cổng MQTT phía server (may-chu/cong-mqtt.ts) với client mqtt.js giả: lọc theo danh sách cửa, tin sai
// hợp đồng không làm sập, gửi QoS 1 KHÔNG retain, không nối thì không gửi (không xếp hàng gửi bù).
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import type { MqttClient } from "mqtt";
import { taoCongMqtt, type TinHopLe } from "../may-chu/cong-mqtt.ts";

class ClientGia extends EventEmitter {
  connected = false;
  daSub: { topic: string; qos: number }[] = [];
  daGui: {
    topic: string;
    noiDung: string;
    tuyChon: { qos: number; retain: boolean };
  }[] = [];
  daDong = false;
  tuyChonNoi: Record<string, unknown> = {};
  subscribe(topic: string, tc: { qos: number }, cb?: (e?: Error) => void) {
    this.daSub.push({ topic, qos: tc.qos });
    cb?.();
  }
  publish(
    topic: string,
    noiDung: string,
    tuyChon: { qos: number; retain: boolean },
    cb: (e?: Error) => void,
  ) {
    this.daGui.push({ topic, noiDung, tuyChon });
    cb();
  }
  end() {
    this.daDong = true;
  }
}

function dung() {
  const gia = new ClientGia();
  const cong = taoCongMqtt({
    ketNoi: {
      url: "mqtts://127.0.0.1:8883",
      moTa: "thu",
      tuyChon: { username: "may-chu", password: "x" },
    },
    nha: "nha1",
    coCua: (id) => id === "cua-chinh" || id === "cua-gia",
    bao: () => {},
    taoClient: (_url, tc) => {
      gia.tuyChonNoi = tc as Record<string, unknown>;
      return gia as unknown as MqttClient;
    },
  });
  const tin: TinHopLe[] = [];
  cong.nghe((t) => tin.push(t));
  return { gia, cong, tin };
}

test("nối: connectTimeout ≥ 30 s, phiên sạch, client id riêng; subscribe khoacua/<nha>/+/# QoS 1", () => {
  const { gia, cong } = dung();
  assert.ok(Number(gia.tuyChonNoi.connectTimeout) >= 30_000);
  assert.equal(gia.tuyChonNoi.clean, true);
  assert.match(String(gia.tuyChonNoi.clientId), /^may-chu-[0-9a-f]+$/);
  gia.connected = true;
  gia.emit("connect");
  assert.deepEqual(gia.daSub, [{ topic: "khoacua/nha1/+/#", qos: 1 }]);
  assert.equal(cong.trangThai().dangNoi, true);
  cong.dong();
  assert.equal(gia.daDong, true);
});

test("chỉ nhận cửa trong cấu hình; tin sai hợp đồng thành 'tin sai', không làm sập; lệnh trên broker được chuyển riêng", () => {
  const { gia, cong, tin } = dung();
  const den = (topic: string, noiDung: string, retain = false) =>
    gia.emit("message", topic, Buffer.from(noiDung), { retain });
  den("khoacua/nha1/cua-la/nhatky", '{"boot":1}'); // cửa lạ: bỏ qua im lặng
  den("khoacua/nha1/cua-chinh/ketnoi", "online", true);
  den("khoacua/nha1/cua-chinh/trangthai", "{khong phai json");
  den("khoacua/nha1/cua-chinh/nhatky", '{"boot":1,"stt":1}'); // thiếu trường
  den("khoacua/nha1/cua-chinh/rac", "x");
  den("khoacua/nha1/cua-chinh/trangthai", ""); // xóa tin giữ lại: không phải tin
  den(
    "khoacua/nha1/cua-chinh/nhatky",
    '{"boot":1,"stt":2,"t":null,"su_kien":"mo","cach":"nut","sai":0}',
  );
  den("khoacua/nha1/cua-gia/lenh", '{"id":"a","lenh":"mo"}');
  assert.deepEqual(
    tin.map((t) => [t.cua, t.kenh, t.giuLai]),
    [
      ["cua-chinh", "ketnoi", true],
      ["cua-chinh", "nhatky", false],
      ["cua-gia", "lenh", false],
    ],
  );
  assert.equal(cong.tinSai().length, 3);
  assert.equal(cong.soTinBoQua(), 1);
  assert.deepEqual(cong.anhCua()["cua-chinh"].ketNoi?.gt, "online");
});

test("gửi: QoS 1, retain FALSE; chưa nối thì từ chối ngay (không để mqtt.js xếp hàng gửi bù)", async () => {
  const { gia, cong } = dung();
  await assert.rejects(cong.gui("khoacua/nha1/cua-gia/lenh", "{}"), /chưa nối/);
  assert.equal(gia.daGui.length, 0);
  gia.connected = true;
  await cong.gui("khoacua/nha1/cua-gia/lenh", '{"id":"x"}');
  assert.deepEqual(gia.daGui[0].tuyChon, { qos: 1, retain: false });
});

test("cấu hình hỏng (thiếu CA / tài khoản): không mở client, báo lỗi cố định, server vẫn chạy", async () => {
  let goi = 0;
  const cong = taoCongMqtt({
    ketNoi: { url: "", moTa: "x", tuyChon: {} },
    nha: "nha1",
    coCua: () => true,
    bao: () => {},
    loiCoDinh: "Thiếu ca.crt",
    taoClient: () => {
      goi++;
      return new ClientGia() as unknown as MqttClient;
    },
  });
  assert.equal(goi, 0);
  assert.equal(cong.trangThai().loi, "Thiếu ca.crt");
  assert.equal(cong.dangNoi(), false);
  await assert.rejects(cong.gui("t", "x"));
  cong.dong();
});

/**
 * Broker MQTT 3.1.1 tí hon (tự đọc gói bằng tay — không cần thư viện broker) để thử với mqtt.js THẬT:
 * CONNECT → CONNACK, SUBSCRIBE → SUBACK, PINGREQ → PINGRESP; PUBLISH QoS 1 thì ghi lại (số thứ tự kết nối,
 * message id, cờ dup) và chỉ PUBACK khi `traPubAck` bật.
 */
async function brokerTiHon() {
  const tinNhan: { ketNoi: number; id: number; dup: boolean }[] = [];
  const socket: Socket[] = [];
  const bk = { traPubAck: false, soKetNoi: 0 };
  const sv = createServer((so) => {
    const thu = ++bk.soKetNoi;
    socket.push(so);
    let dem = Buffer.alloc(0);
    so.on("error", () => {});
    so.on("data", (m: Buffer) => {
      dem = Buffer.concat([dem, m]);
      for (;;) {
        if (dem.length < 2) return;
        let dai = 0;
        let nhan = 1;
        let i = 1;
        for (;;) {
          if (i >= dem.length) return;
          const b = dem[i++];
          dai += (b & 0x7f) * nhan;
          nhan *= 128;
          if (!(b & 0x80)) break;
        }
        if (dem.length < i + dai) return;
        const loai = dem[0] >> 4;
        const than = dem.subarray(i, i + dai);
        const co = dem[0] & 0x0f;
        dem = dem.subarray(i + dai);
        if (loai === 1) so.write(Buffer.from([0x20, 2, 0, 0]));
        else if (loai === 8)
          so.write(Buffer.from([0x90, 3, than[0], than[1], 1]));
        else if (loai === 12) so.write(Buffer.from([0xd0, 0]));
        else if (loai === 3 && ((co >> 1) & 3) === 1) {
          const dt = than.readUInt16BE(0);
          const id = than.readUInt16BE(2 + dt);
          tinNhan.push({ ketNoi: thu, id, dup: (co & 8) !== 0 });
          if (bk.traPubAck)
            so.write(Buffer.from([0x40, 2, id >> 8, id & 0xff]));
        }
      }
    });
  });
  await new Promise<void>((r) => sv.listen(0, "127.0.0.1", r));
  return {
    bk,
    tinNhan,
    url: `mqtt://127.0.0.1:${(sv.address() as AddressInfo).port}`,
    /** Rớt kết nối đột ngột (như chặng Windows→WSL bị cắt). */
    catKetNoi: () => socket.splice(0).forEach((so) => so.destroy()),
    dong: () => {
      socket.splice(0).forEach((so) => so.destroy());
      sv.close();
    },
  };
}

const choDen = async (dk: () => boolean, ms: number) => {
  const het = Date.now() + ms;
  while (!dk()) {
    if (Date.now() > het) throw new Error("hết giờ chờ");
    await new Promise((r) => setTimeout(r, 20));
  }
};

test("mqtt.js thật: rớt kết nối trước PUBACK → gui() báo lỗi ngay và lệnh KHÔNG được gửi lại khi nối lại", async () => {
  const bk = await brokerTiHon();
  const cong = taoCongMqtt({
    ketNoi: { url: bk.url, moTa: "thu", tuyChon: {} },
    nha: "nha1",
    coCua: () => true,
    bao: () => {},
  });
  try {
    await choDen(() => cong.dangNoi(), 5000);
    const p = cong.gui("khoacua/nha1/cua-gia/lenh", '{"id":"a"}');
    await choDen(() => bk.tinNhan.length === 1, 2000);
    bk.catKetNoi();
    await assert.rejects(p, /removed/i);
    await choDen(() => bk.bk.soKetNoi === 2 && cong.dangNoi(), 8000); // reconnectPeriod 3 s
    await new Promise((r) => setTimeout(r, 400));
    assert.deepEqual(
      bk.tinNhan.map((t) => t.ketNoi),
      [1],
      "mqtt.js gửi lại lệnh cũ sau khi nối lại",
    );
  } finally {
    cong.dong();
    bk.dong();
  }
});

test("mqtt.js thật: broker im lặng (kết nối chết lặng) → quá hạn gui() bỏ tin khỏi hàng; nối lại không gửi lại", async () => {
  const bk = await brokerTiHon();
  const cong = taoCongMqtt({
    ketNoi: { url: bk.url, moTa: "thu", tuyChon: {} },
    nha: "nha1",
    coCua: () => true,
    bao: () => {},
    hanGuiMs: 300,
  });
  try {
    await choDen(() => cong.dangNoi(), 5000);
    const dau = Date.now();
    await assert.rejects(
      cong.gui("khoacua/nha1/cua-gia/lenh", '{"id":"b"}'),
      /không xác nhận/,
    );
    assert.ok(Date.now() - dau < 2000);
    bk.catKetNoi();
    await choDen(() => bk.bk.soKetNoi === 2 && cong.dangNoi(), 8000);
    await new Promise((r) => setTimeout(r, 400));
    assert.deepEqual(
      bk.tinNhan.map((t) => t.ketNoi),
      [1],
    );
    // gửi bình thường vẫn chạy
    bk.bk.traPubAck = true;
    await cong.gui("khoacua/nha1/cua-gia/lenh", '{"id":"c"}');
    assert.equal(bk.tinNhan.length, 2);
  } finally {
    cong.dong();
    bk.dong();
  }
});

// Sửa HT18: firmware nop-2.3 gửi lại các nhatky/canhbao của khoảng mù kèm "gui_lai": true
test("bản gửi lại trùng tin đã nhận bị bỏ trước máy ghi + SSE; bản gửi lại của tin đã mất thì qua", () => {
  const { cong, tin } = dung();
  const T = "khoacua/nha1/cua-chinh";
  const sk = (stt: number, them: Record<string, unknown> = {}) =>
    JSON.stringify({
      boot: 3,
      stt,
      t: 1790000000 + stt,
      su_kien: "mo",
      cach: "nut",
      lydo: "Nut Exit ben trong",
      sai: 0,
      ...them,
    });
  cong.nhan(`${T}/nhatky`, sk(10), 1_000);
  cong.nhan(`${T}/nhatky`, sk(10, { gui_lai: true }), 61_000); // tin gốc đã tới -> bỏ
  cong.nhan(`${T}/canhbao`, sk(10, { gui_lai: true }), 61_010); // khác kênh, chưa từng tới -> qua
  cong.nhan(`${T}/nhatky`, sk(11, { gui_lai: true }), 61_020); // tin gốc mất -> qua
  cong.nhan(`${T}/nhatky`, sk(11, { gui_lai: true }), 62_000); // gửi lại lần hai (kết nối lại chết) -> bỏ
  cong.nhan(`${T}/nhatky`, sk(10), 63_000); // tin THƯỜNG không bao giờ bị bỏ ở cổng
  const sukien = tin.filter((t) => t.kenh === "nhatky" || t.kenh === "canhbao");
  assert.deepEqual(
    sukien.map((t) => [
      t.kenh,
      t.kenh === "nhatky" || t.kenh === "canhbao" ? t.gt.stt : 0,
    ]),
    [
      ["nhatky", 10],
      ["canhbao", 10],
      ["nhatky", 11],
      ["nhatky", 10],
    ],
  );
  assert.deepEqual(cong.soBanGuiLai(), { trung: 2, moi: 2 });
});

test("chống phát lại tin đi lên v2.4 đã ký: nhatky phát lại bỏ gui_lai bị chặn; trangthai lùi thời gian bị chặn", () => {
  const phatLai: { cua: string; kenh: string }[] = [];
  const tin: TinHopLe[] = [];
  const cong = taoCongMqtt({
    ketNoi: { url: "", moTa: "thu", tuyChon: {} },
    loiCoDinh: "khong noi",
    nha: "nha1",
    coCua: (id) => id === "cua-chinh",
    bao: () => {},
    khiPhatLaiDiLen: (cua, kenh) => phatLai.push({ cua, kenh }),
  });
  cong.nghe((t) => tin.push(t));
  const T = "khoacua/nha1/cua-chinh";
  const kyGia = "a".repeat(64);
  const skKy = JSON.stringify({
    boot: 2,
    stt: 7,
    t: 1_800_000_050,
    su_kien: "mo",
    cach: "the",
    ma: "DE:AD:BE:EF",
    lydo: "The hop le",
    sai: 0,
    ky: kyGia,
  });
  cong.nhan(`${T}/nhatky`, skKy, 1_000);
  cong.nhan(`${T}/nhatky`, skKy, 5_000); // phát lại không có gui_lai -> bị chặn
  assert.equal(tin.filter((t) => t.kenh === "nhatky").length, 1);
  assert.deepEqual(phatLai, [{ cua: "cua-chinh", kenh: "nhatky" }]);

  const tt = (t: number, uptime: number, nonce: string) =>
    JSON.stringify({
      t,
      boot: 2,
      cua: "khoa",
      che_do: "thuong",
      sai: 0,
      so_the: 1,
      van_tay: true,
      so_van_tay: 1,
      fw: "nop-2.4",
      nonce,
      uptime,
      con_lai: 0,
      muc_khoa: 0,
      hai_lop: false,
      ky: kyGia,
    });
  cong.nhan(`${T}/trangthai`, tt(1_800_000_100, 100, "1111111111111111"), 10_000);
  cong.nhan(`${T}/trangthai`, tt(1_800_000_050, 50, "0000000000000000"), 11_000); // lùi thời gian -> chặn
  assert.equal(
    cong.anhCua()["cua-chinh"]?.trangThai?.gt.nonce,
    "1111111111111111",
    "trangthai lùi thời gian không được ghi đè ảnh cửa",
  );
  assert.deepEqual(phatLai, [
    { cua: "cua-chinh", kenh: "nhatky" },
    { cua: "cua-chinh", kenh: "trangthai" },
  ]);
});

test("bản gửi lại: khác nội dung (đời bộ đếm khác) thì không bỏ; t = null chỉ gộp trong 15 phút", () => {
  const { cong, tin } = dung();
  const T = "khoacua/nha1/cua-chinh";
  const kd = (them: Record<string, unknown> = {}) =>
    JSON.stringify({
      boot: 1,
      stt: 1,
      t: null,
      su_kien: "khoi_dong",
      cach: "he_thong",
      lydo: "Bat dien",
      sai: 0,
      ...them,
    });
  cong.nhan(`${T}/nhatky`, kd(), 0);
  cong.nhan(`${T}/nhatky`, kd({ gui_lai: true, lydo: "Nut reset" }), 1_000); // khác nội dung -> qua
  cong.nhan(
    `${T}/nhatky`,
    kd({ gui_lai: true, lydo: "Nut reset" }),
    16 * 60_000 + 2_000,
  ); // t null, > 15 phút -> qua
  assert.equal(tin.filter((t) => t.kenh === "nhatky").length, 3);
});

test("bản gửi lại: server vừa khởi động lại thì hỏi sổ ghi (daGhiTruoc)", () => {
  const hoi: unknown[] = [];
  const cong = taoCongMqtt({
    ketNoi: { url: "", moTa: "thu", tuyChon: {} },
    loiCoDinh: "khong noi",
    nha: "nha1",
    coCua: () => true,
    bao: () => {},
    daGhiTruoc: (c, kenh, gt, tuLuc) => {
      hoi.push([c, kenh, gt.stt, tuLuc]);
      return gt.stt === 5;
    },
  });
  const tin: TinHopLe[] = [];
  cong.nghe((t) => tin.push(t));
  const T = "khoacua/nha1/cua-chinh/nhatky";
  const sk = (stt: number) =>
    JSON.stringify({
      boot: 2,
      stt,
      t: 1790000000,
      su_kien: "mo",
      cach: "nut",
      sai: 0,
      gui_lai: true,
    });
  cong.nhan(T, sk(5), 100_000_000);
  cong.nhan(T, sk(6), 100_000_000);
  assert.equal(tin.length, 1);
  assert.deepEqual(hoi[0], [
    "cua-chinh",
    "nhatky",
    5,
    100_000_000 - 24 * 3600_000,
  ]);
});
