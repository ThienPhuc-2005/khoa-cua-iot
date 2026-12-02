// Luồng /api/lenh ở mức bộ lệnh (may-chu/gui-lenh.ts) với broker giả nối thẳng vào thiết bị giả thuần
// (thiet-bi-gia/luat-cua.ts): đúng "Luật phía server" của mqtt/README.md — nonce ký một lần, 100 s đầu không
// ký, chỉ lấy nonce_moi của lệnh đang chờ, kết luận bằng ketLuanPhanHoi, không tự ký lại, cảnh báo lệnh trễ,
// thiết bị v1 bị từ chối.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHO_PHAN_HOI_MS,
  NHO_LENH_HET_GIO_MS,
  TUOI_NONCE_SERVER_GIAY,
  TrangThaiSchema,
  type LenhV2,
} from "../src/lib/hop-dong.ts";
import type { TinHopLe } from "../may-chu/cong-mqtt.ts";
import {
  taoBoLenh,
  type CanhBaoBaoMat,
  type KetQuaLenh,
} from "../may-chu/gui-lenh.ts";
import { khoaCua, kiemLenh, nonceMoi } from "../may-chu/ky-lenh.ts";
import {
  khoiDong,
  layHang,
  vuaNoi,
  xuLyLenh,
  type May,
  type MoiTruong,
} from "../may-chu/thiet-bi-gia/luat-cua.ts";
import { K_GOC_THU } from "./tien-ich.ts";

const NHA = "nhom3-a7f2";
const CUA = "cua-gia";
const K = khoaCua(K_GOC_THU, NHA, CUA);
const KHOI_DONG_MS = TUOI_NONCE_SERVER_GIAY * 1000;

/**
 * Server (bộ lệnh) + broker giả + thiết bị giả trên CÙNG một đồng hồ ảo. `daChay`: đẩy đồng hồ qua 100 s
 * khởi động trước khi bắt đầu (luật 8). Thiết bị nối lúc bắt đầu.
 */
function heThong({ daChay = true, dangNoi = true } = {}) {
  const dh = { t: 0 };
  const hen: { luc: number; f: () => void; huy: boolean }[] = [];
  const daGui: { topic: string; noiDung: string }[] = [];
  const canhBao: CanhBaoBaoMat[] = [];
  const capNhat: KetQuaLenh[] = [];
  const quyen = { giu: true };
  const mang = { dangNoi, guiLoi: false, matPubAck: false };
  const bo = taoBoLenh({
    nha: NHA,
    coCua: (id) => id === CUA || id === "cua-v1",
    kCua: (c) => khoaCua(K_GOC_THU, NHA, c),
    quyenKy: { loai: "duoc", conGiu: () => quyen.giu, tha: () => {} },
    dangNoi: () => mang.dangNoi,
    gui: async (topic, noiDung) => {
      if (mang.guiLoi) throw new Error("mất kết nối");
      daGui.push({ topic, noiDung });
      // tin ĐÃ tới broker nhưng PUBACK mất (rớt kết nối / quá hạn chờ — cong-mqtt.ts gui())
      if (mang.matPubAck) throw new Error("Message removed");
    },
    dongHo: () => dh.t,
    gioThat: () => 1_800_000_000_000 + dh.t,
    hen: (f, ms) => {
      const h = { luc: dh.t + ms, f, huy: false };
      hen.push(h);
      return () => {
        h.huy = true;
      };
    },
    baoDong: (c) => canhBao.push(c),
    capNhat: (k) => capNhat.push(k),
  });
  const e = (): MoiTruong => ({
    bayGio: dh.t,
    gioThat: 1_800_000_000 + Math.floor(dh.t / 1000),
    nonceMoi,
    kCua: K,
  });
  const chung = (kenh: string, noiDung: string, giuLai = false) => ({
    cua: CUA,
    topic: `khoacua/${NHA}/${CUA}/${kenh}`,
    noiDung,
    nhanLuc: dh.t,
    giuLai,
  });

  const ht = {
    dh,
    bo,
    daGui,
    canhBao,
    capNhat,
    quyen,
    mang,
    may: null as unknown as May,
    /** Thời gian trôi: chạy các hẹn giờ tới hạn của server. */
    troi(ms: number) {
      dh.t += ms;
      for (const h of hen.filter((x) => !x.huy && x.luc <= dh.t)) {
        h.huy = true;
        h.f();
      }
    },
    /** Thiết bị xả hàng gửi: trangthai / phanhoi tới server ngay (broker giả). */
    xa() {
      const { may, tin } = layHang(ht.may);
      ht.may = may;
      for (const t of tin) ht.nhan(t.kenh, t.noiDung);
    },
    nhan(kenh: string, noiDung: string, giuLai = false) {
      const json = JSON.parse(noiDung);
      let t: TinHopLe;
      if (kenh === "trangthai")
        t = {
          ...chung(kenh, noiDung, giuLai),
          kenh: "trangthai",
          gt: TrangThaiSchema.parse(json),
        };
      else if (kenh === "phanhoi")
        t = { ...chung(kenh, noiDung), kenh: "phanhoi", gt: null, json };
      else return;
      return bo.nhanTin(t);
    },
    /** Broker chuyển lệnh thứ i server đã gửi (hoặc payload bất kỳ) tới thiết bị, rồi thiết bị xả hàng. */
    chuyen(i: number | string) {
      const noiDung = typeof i === "number" ? daGui[i].noiDung : i;
      ht.may = xuLyLenh(ht.may, noiDung, dh.t, e()).may;
      ht.xa();
    },
    /** Thiết bị nối lại MQTT (đổi nonce). */
    noiLai() {
      ht.may = vuaNoi(ht.may, e());
      ht.xa();
    },
    lenhGui: (i: number) => JSON.parse(ht.daGui[i].noiDung) as LenhV2,
  };
  ht.bo.nhanTin({ ...chung("ketnoi", "online"), kenh: "ketnoi", gt: "online" });
  if (daChay) ht.troi(KHOI_DONG_MS);
  ht.may = khoiDong(NHA, CUA, null, e());
  ht.noiLai();
  return ht;
}

test("thiết bị v1 (trangthai không có nonce) → từ chối khong_ho_tro_v2, KHÔNG gửi lệnh không ký", async () => {
  const ht = heThong();
  ht.bo.nhanTin({
    cua: "cua-v1",
    topic: `khoacua/${NHA}/cua-v1/trangthai`,
    noiDung: "{}",
    nhanLuc: 0,
    giuLai: false,
    kenh: "trangthai",
    gt: TrangThaiSchema.parse({
      t: null,
      boot: 1,
      cua: "khoa",
      che_do: "thuong",
      sai: 0,
      so_the: 1,
      van_tay: true,
      so_van_tay: 1,
      fw: "bai5-1.0",
    }),
  });
  const kq = await ht.bo.gui({ cua: "cua-v1", lenh: "mo" }, "thu");
  assert.equal(kq.ok, false);
  assert.equal(!kq.ok && kq.ma, "khong_ho_tro_v2");
  assert.equal(ht.daGui.length, 0);
});

test("luật 8: 100 s đầu sau khi server khởi động không ký lệnh nào; hết 100 s thì ký", async () => {
  const ht = heThong({ daChay: false });
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(!kq.ok && kq.ma, "vua_khoi_dong");
  assert.ok(!kq.ok && Number(kq.chiTiet?.conLaiGiay) > 0);
  assert.equal(ht.daGui.length, 0);
  ht.troi(KHOI_DONG_MS);
  ht.noiLai(); // nonce mới (nonce lúc nối đã quá tuổi phía server)
  const kq2 = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(kq2.ok, true);
});

test("luồng chuẩn: ký đúng nonce của trangthai, thiết bị nhận, kết luận xong; lệnh kế tiếp dùng nonce_moi của phanhoi", async () => {
  const ht = heThong();
  const nonceTt = ht.may.nonce!;
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "quan_tri@127.0.0.1");
  assert.ok(kq.ok);
  assert.equal(ht.daGui.length, 1);
  assert.equal(ht.daGui[0].topic, `khoacua/${NHA}/${CUA}/lenh`);
  const X = ht.lenhGui(0);
  assert.equal(X.nonce, nonceTt);
  // chữ ký đúng với K_cua của cửa (thiết bị kiểm được)
  assert.equal(
    kiemLenh(X, { kCua: K, nha: NHA, cua: CUA, nonce: nonceTt }).loai,
    "hop_le",
  );
  ht.chuyen(0);
  const xong = await kq.xong;
  assert.equal(xong.trangThai, "xong");
  assert.equal(xong.lydo, "da_mo");
  assert.equal(ht.may.cuaMo, true);
  assert.deepEqual(
    ht.capNhat.map((k) => k.trangThai),
    ["dang_cho", "xong"],
  );
  // lệnh 2: không cần trangthai mới — nonce_moi của phanhoi (đã kiểm chữ ký, đúng id đang chờ)
  const kq2 = await ht.bo.gui({ cua: CUA, lenh: "trang_thai" }, "thu");
  assert.ok(kq2.ok);
  assert.equal(ht.lenhGui(1).nonce, ht.may.nonce);
});

test("luật 2: hết giờ chờ mà chưa có phanhoi → bấm lại trên CÙNG nonce bị từ chối (da_ky), không tự ký lại; nonce mới thì ký được", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  ht.troi(CHO_PHAN_HOI_MS);
  const ketQua = await kq.xong;
  assert.equal(ketQua.trangThai, "het_gio");
  assert.equal(ht.daGui.length, 1, "không tự gửi lại");
  const lai = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(!lai.ok && lai.ma, "da_ky");
  ht.noiLai(); // thiết bị đổi nonce (nối lại / nhịp 60 s) → trangthai mới
  const lai2 = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(lai2.ok, true);
  assert.notEqual(ht.lenhGui(1).nonce, ht.lenhGui(0).nonce);
});

test("luật 1: một lệnh đang chờ mỗi cửa — bấm thêm khi đang chờ → dang_cho", async () => {
  const ht = heThong();
  assert.ok((await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu")).ok);
  const kq = await ht.bo.gui({ cua: CUA, lenh: "trang_thai" }, "thu");
  assert.equal(!kq.ok && kq.ma, "dang_cho");
});

test("tin rác mang trùng id lệnh đang chờ: phanhoi ky_sai có chữ ký thật nhưng KHÔNG đóng lệnh (nghi_gia); lệnh thật tới sau → xong", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  const X = ht.lenhGui(0);
  ht.chuyen(JSON.stringify({ ...X, ky: "0".repeat(64) })); // kẻ giữ broker gửi tin rác cùng id
  assert.ok(ht.canhBao.some((c) => c.loai === "nghi_gia"));
  assert.equal(ht.bo.dangCho().length, 1, "lệnh vẫn đang chờ");
  // tin rác đã làm idCuoi của thiết bị = id X, nên kẻ đó phải chen một tin id khác trước khi thả X;
  // ở đây thiết bị nhận X thật sau một tin khác
  ht.chuyen('{"id":"khac","lenh":"mo"}');
  ht.chuyen(0);
  const xong = await kq.xong;
  assert.equal(xong.trangThai, "xong");
  assert.equal(xong.nghiGia, 1);
});

test("kết luận chet: thiết bị đổi nonce trước khi lệnh tới → nonce_cu; server đóng, báo 'chưa chắc', KHÔNG tự ký lại", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  // thiết bị nối lại nhưng broker đã chuyển trangthai mới: ở đây phanhoi tới trước — chỉ đổi nonce ở thiết bị
  ht.may = vuaNoi(ht.may, { bayGio: ht.dh.t, gioThat: 1, nonceMoi, kCua: K });
  ht.may = layHang(ht.may).may; // trangthai mới bị rơi
  ht.chuyen(0);
  const xong = await kq.xong;
  assert.equal(xong.trangThai, "chet");
  assert.equal(xong.lydo, "nonce_cu");
  assert.match(xong.nhan, /chưa chắc/);
  assert.equal(ht.daGui.length, 1, "không tự thử lại");
  assert.equal(ht.may.cuaMo, false);
});

test("luật 5: phanhoi tới SAU khi hết giờ chờ (trong 120 s) → cảnh báo 'lệnh bị trễ' một lần; nonce_moi của nó KHÔNG vào sổ", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  ht.troi(CHO_PHAN_HOI_MS);
  assert.equal((await kq.xong).trangThai, "het_gio");
  ht.troi(40_000); // kẻ giữ tin thả lệnh ở giây 50 (thiết bị chưa tới nhịp đổi nonce)
  const truoc = ht.bo.trangThai().cua[CUA];
  ht.may = xuLyLenh(ht.may, ht.daGui[0].noiDung, ht.dh.t, {
    bayGio: ht.dh.t,
    gioThat: 1,
    nonceMoi,
    kCua: K,
  }).may;
  const { may, tin } = layHang(ht.may);
  ht.may = may;
  const ph = tin.find((t) => t.kenh === "phanhoi")!;
  ht.nhan("phanhoi", ph.noiDung); // phanhoi tới trước trangthai
  const tre = ht.canhBao.filter((c) => c.loai === "lenh_tre");
  assert.equal(tre.length, 1);
  assert.equal(tre[0].chiTiet.lydo, "da_mo");
  assert.equal(tre[0].chiTiet.sauGiay, 50);
  assert.equal(ht.capNhat.at(-1)!.tre?.lydo, "da_mo");
  // nonce_moi không được lấy: bộ lệnh vẫn ở nonce cũ (đã ký) → không ký được tới trangthai mới
  assert.equal(truoc.choKy, "da_ky");
  const lai = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(!lai.ok && lai.ma, "da_ky");
  ht.nhan("phanhoi", ph.noiDung); // phát lại phanhoi đó: không cảnh báo lần hai
  assert.equal(ht.canhBao.filter((c) => c.loai === "lenh_tre").length, 1);
  void NHO_LENH_HET_GIO_MS;
});

test("phát lại lệnh đã xong (kẻ có quyền ghi lenh): thiết bị trả nonce_cu, server báo 'phát lại bị chặn'; tin lạ trên broker bị phát hiện", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  ht.bo.nhanTin({
    ...tinLenh(ht.daGui[0].noiDung),
    kenh: "lenh",
    json: ht.lenhGui(0),
  }); // server thấy lệnh của mình dội lại
  ht.chuyen(0);
  assert.equal((await kq.xong).trangThai, "xong");
  assert.equal(
    ht.canhBao.length,
    0,
    "lệnh của chính server dội lại 1 lần: bình thường",
  );
  ht.troi(5000);
  const rac = JSON.stringify({
    id: "tancong1",
    lenh: "mo",
    nonce: ht.may.nonce,
    ky: "f".repeat(64),
  });
  ht.bo.nhanTin({ ...tinLenh(rac), kenh: "lenh", json: JSON.parse(rac) });
  ht.chuyen(rac); // ky_sai cho id lạ
  ht.bo.nhanTin({
    ...tinLenh(ht.daGui[0].noiDung),
    kenh: "lenh",
    json: ht.lenhGui(0),
  });
  ht.chuyen(0); // phát lại X
  const loai = ht.canhBao.map((c) => c.loai);
  assert.deepEqual(loai, [
    "lenh_la",
    "phanhoi_id_la",
    "lenh_lap_lai",
    "phat_lai_bi_chan",
  ]);
  assert.match(ht.canhBao[1].nhan, /Chữ ký sai/);
  assert.equal(
    ht.may.cuaMo,
    true,
    "cửa chỉ mở do lệnh thật lúc đầu (vẫn trong 4 s)",
  );
  ht.troi(4000);
  assert.equal(ht.daGui.length, 1);

  function tinLenh(noiDung: string) {
    return {
      cua: CUA,
      topic: `khoacua/${NHA}/${CUA}/lenh`,
      noiDung,
      nhanLuc: 0,
      giuLai: false,
    };
  }
});

test("phanhoi giả (sai chữ ký) không bao giờ được tin: cảnh báo, lệnh vẫn chờ, không lấy nonce_moi", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  const id = ht.lenhGui(0).id;
  const kiem = ht.nhan(
    "phanhoi",
    JSON.stringify({
      id,
      ok: true,
      lydo: "da_mo",
      t: null,
      nonce_moi: "1111111111111111",
      ky: "a".repeat(64),
    }),
  );
  assert.equal(kiem, "ky_sai");
  assert.ok(ht.canhBao.some((c) => c.loai === "phanhoi_ky_sai"));
  assert.equal(ht.bo.dangCho().length, 1);
  ht.troi(CHO_PHAN_HOI_MS);
  assert.equal((await kq.xong).trangThai, "het_gio");
});

test("các lý do từ chối trước khi ký: offline, mất broker, mất quyền ký, server khác đang ký, tham số sai, cửa / lệnh không có", async () => {
  const ht = heThong();
  const ma = async (vao: {
    cua: string;
    lenh: string;
    thamso?: Record<string, unknown>;
  }) => {
    const kq = await ht.bo.gui(vao, "thu");
    return kq.ok ? "ok" : kq.ma;
  };
  assert.equal(await ma({ cua: "cua-khong-co", lenh: "mo" }), "khong_co_cua");
  assert.equal(await ma({ cua: CUA, lenh: "dat_ten" }), "lenh_khong_co");
  assert.equal(
    await ma({ cua: CUA, lenh: "them_the", thamso: { uid: "zz" } }),
    "sai_tham_so",
  );
  assert.equal(
    await ma({ cua: CUA, lenh: "mo", thamso: { uid: "DE:AD:BE:EF" } }),
    "sai_tham_so",
  );
  assert.equal(
    await ma({ cua: CUA, lenh: "dk_van_tay", thamso: { vt: 7, nonce: "x" } }),
    "sai_tham_so",
  );
  ht.mang.dangNoi = false;
  assert.equal(await ma({ cua: CUA, lenh: "mo" }), "mat_broker");
  ht.mang.dangNoi = true;
  ht.quyen.giu = false;
  assert.equal(await ma({ cua: CUA, lenh: "mo" }), "mat_quyen_ky");
  ht.quyen.giu = true;
  ht.bo.nhanTin({
    cua: CUA,
    topic: "",
    noiDung: "offline",
    nhanLuc: 0,
    giuLai: false,
    kenh: "ketnoi",
    gt: "offline",
  });
  assert.equal(await ma({ cua: CUA, lenh: "mo" }), "cua_offline");
  assert.equal(ht.daGui.length, 0, "không lý do nào ở trên làm gửi lệnh");

  const khac = taoBoLenh({
    nha: NHA,
    coCua: () => true,
    kCua: () => K,
    quyenKy: { loai: "may_khac_dang_ky", pid: 1234 },
    dangNoi: () => true,
    gui: async () => {},
  });
  const kq = await khac.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(!kq.ok && kq.ma, "may_khac_dang_ky");
  assert.equal(!kq.ok && kq.chiTiet?.pid, 1234);
});

test("uid viết thường được chuẩn hóa trước khi ký; tham số lưu theo bản đã ký", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui(
    { cua: CUA, lenh: "them_the", thamso: { uid: " aa:bb:cc:dd " } },
    "thu",
  );
  assert.ok(kq.ok);
  assert.equal((ht.lenhGui(0) as { uid?: string }).uid, "AA:BB:CC:DD");
  assert.deepEqual(kq.ketQua.thamSo, { uid: "AA:BB:CC:DD" });
  ht.chuyen(0);
  assert.equal((await kq.xong).lydo, "da_them_the");
});

test("publish lỗi → loi_gui; nonce đó vẫn tính là đã ký (không ký lại trên nó)", async () => {
  const ht = heThong();
  ht.mang.guiLoi = true;
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  assert.equal((await kq.xong).trangThai, "loi_gui");
  ht.mang.guiLoi = false;
  const lai = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.equal(!lai.ok && lai.ma, "da_ky");
});

test("publish lỗi SAU KHI tin đã tới broker (mất PUBACK): loi_gui báo 'chưa chắc'; phanhoi tới sau được báo kèm kết quả thật (luật 5), không thành 'phanhoi cho lệnh đã đóng'", async () => {
  const ht = heThong();
  ht.mang.matPubAck = true;
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  const xong = await kq.xong;
  assert.equal(xong.trangThai, "loi_gui");
  assert.match(xong.nhan, /chưa chắc/);
  ht.troi(500);
  ht.chuyen(0); // tin thật vẫn tới cửa: cửa mở, trả da_mo
  const tre = ht.canhBao.find((c) => c.loai === "lenh_tre");
  assert.ok(tre, JSON.stringify(ht.canhBao.map((c) => c.loai)));
  assert.equal(tre.chiTiet.lydo, "da_mo");
  assert.equal(ht.canhBao.filter((c) => c.loai === "phanhoi_id_la").length, 0);
  assert.deepEqual(ht.capNhat.at(-1)?.tre, { lydo: "da_mo", sauGiay: 1 });
});

test("luật 9: thiết bị đưa lại một nonce đã thấy ≥ 100 s → cảnh báo một lần; bản giữ lại broker gửi lúc server nối lại thì không", () => {
  const ht = heThong();
  const tt = (giuLai: boolean) =>
    ht.nhan(
      "trangthai",
      JSON.stringify({
        t: null,
        boot: 1,
        cua: "khoa",
        che_do: "thuong",
        sai: 0,
        so_the: 1,
        van_tay: true,
        so_van_tay: 1,
        fw: "x",
        nonce: "abcdefabcdefabcd",
        uptime: 1,
        heap: 1,
        con_lai: 0,
        muc_khoa: 0,
        hai_lop: false,
      }),
      giuLai,
    );
  tt(false);
  ht.troi(KHOI_DONG_MS);
  tt(true);
  assert.equal(ht.canhBao.length, 0);
  tt(false);
  tt(false);
  assert.deepEqual(
    ht.canhBao.map((c) => c.loai),
    ["nonce_qua_tuoi"],
  );
});

test("server tắt khi lệnh đang chờ: dong() kết luận het_gio 'server tắt' (capNhat + xong), hẹn giờ cũ không chạy nữa", async () => {
  const ht = heThong();
  const kq = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq.ok);
  ht.bo.dong();
  const xong = await kq.xong;
  assert.equal(xong.trangThai, "het_gio");
  assert.match(xong.nhan, /Server tắt khi lệnh đang chờ/);
  assert.notEqual(xong.xongLuc, null);
  assert.deepEqual(
    ht.capNhat.map((k) => k.trangThai),
    ["dang_cho", "het_gio"],
  );
  assert.deepEqual(ht.bo.dangCho(), []);
  ht.troi(CHO_PHAN_HOI_MS);
  assert.equal(
    ht.capNhat.length,
    2,
    "hẹn giờ 10 s đã hủy, không kết luận lần hai",
  );
  ht.bo.dong(); // gọi lại: không làm gì
  assert.equal(ht.capNhat.length, 2);
});

test("chống ghi đè nonce khi trangthai cũ mang nonce đã ký bị phát lại: giữ nguyên nonce sạch mới và cảnh báo trangthai_phat_lai", async () => {
  const ht = heThong();
  const nonceCu = ht.may.nonce!;
  const kq1 = await ht.bo.gui({ cua: CUA, lenh: "mo" }, "thu");
  assert.ok(kq1.ok);
  ht.chuyen(0);
  assert.equal((await kq1.xong).trangThai, "xong");
  const nonceMoiThat = ht.may.nonce!;
  assert.notEqual(nonceMoiThat, nonceCu);
  // Kẻ nghe lén phát lại bản trangthai cũ mang nonceCu (đã ký)
  ht.nhan(
    "trangthai",
    JSON.stringify({
      t: null,
      boot: 1,
      cua: "khoa",
      che_do: "thuong",
      sai: 0,
      so_the: 1,
      van_tay: true,
      so_van_tay: 1,
      fw: "nop-2.4",
      nonce: nonceCu,
      uptime: 5,
      heap: 100,
      con_lai: 0,
      muc_khoa: 0,
      hai_lop: false,
    }),
    false,
  );
  assert.ok(
    ht.canhBao.some((c) => c.loai === "trangthai_phat_lai"),
    "phải ghi cảnh báo trangthai_phat_lai",
  );
  // Lệnh kế tiếp vẫn ký bình thường bằng nonceMoiThat (không bị DoS thành da_ky)
  const kq2 = await ht.bo.gui({ cua: CUA, lenh: "trang_thai" }, "thu");
  assert.equal(kq2.ok, true);
  assert.equal(ht.lenhGui(1).nonce, nonceMoiThat);
});
