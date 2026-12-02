// Đo trễ "bấm Mở trên web -> có phanhoi ký đúng" n lần cho một cửa, qua ĐÚNG đường của nút Mở trên giao diện:
//   POST /api/lenh {cua, lenh: "mo", cho: true}  ->  server ký HMAC + nonce  ->  broker TLS  ->  thiết bị kiểm
//   10 bước, mở, ký phanhoi  ->  broker  ->  server kiểm chữ ký phanhoi, kết luận "xong"  ->  trả HTTP.
// Hai con số mỗi lần:
//   - ms_client: từ lúc script gửi POST tới lúc nhận trả lời HTTP (người dùng thấy);
//   - ms_server: xongLuc - guiLuc trong kết quả lệnh (server: từ lúc ký/gửi MQTT tới lúc kiểm xong phanhoi).
// Lần nào không "xong" (vd nhịp 60 s đổi nonce đúng lúc lệnh đang bay -> nonce_cu -> "chet": đúng giao thức)
// thì ghi lại, không tính vào số đo, chờ trạng thái mới rồi đo tiếp (tối đa 2n lần thử).
// Giữa hai lần: chờ cửa tự khóa lại (trangthai cua=khoa, ~4 s) như người bấm thật, rồi nghỉ thêm 0,5 s.
//
// Chạy (server dashboard + thiết bị đang chạy):  node kiem-thu/do-tre.mjs --cua cua-chinh --n 20
// Ghi / gộp vào bao-mat/bang-chung/do-tre-he-thong.json (mỗi cửa một mục).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  GOC,
  dangNhapQuanTri,
  laTin,
  nghi,
  ngheSuKien,
  thongKeTre,
  tinMqtt,
} from "./api.mjs";

const doiSo = process.argv.slice(2);
const lay = (ten, md) => {
  const i = doiSo.indexOf(ten);
  return i >= 0 && i + 1 < doiSo.length ? doiSo[i + 1] : md;
};
const CUA = lay("--cua", "cua-gia");
const N = parseInt(lay("--n", "20"), 10);
const TEP = resolve(GOC, "bao-mat", "bang-chung", "do-tre-he-thong.json");

const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
await sse.daMo;
await nghi(300);
let tt = null;
const anh = sse.ds.find((s) => s.ten === "anh");
if (anh?.du.cua[CUA]?.trangThai?.tho)
  tt = JSON.parse(anh.du.cua[CUA].trangThai.tho);
sse.nghe((sk) => {
  const t = tinMqtt(sk);
  if (t && t.cua === CUA && t.kenh === "trangthai" && t.json) tt = t.json;
});

const ht = (await qt.get("/api/he-thong")).json;
const cuaHt = ht.lenh.cua[CUA];
if (!cuaHt || cuaHt.ketNoi !== "online") {
  console.error(`${CUA} khong online (${cuaHt?.ketNoi}) — bat thiet bi truoc`);
  process.exit(2);
}
console.log(
  `${CUA}: fw ${tt?.fw}, boot ${tt?.boot}; server pid ${ht.pid}, node ${ht.node}`,
);

const mau = [];
const hong = [];
let thu = 0;
const batDau = new Date().toISOString();
while (mau.length < N && thu < 2 * N) {
  thu++;
  if (tt?.cua !== "khoa")
    await sse.cho(
      laTin(CUA, "trangthai", (j) => j?.cua === "khoa"),
      10000,
    );
  await nghi(500);
  const r = await qt.lenh(CUA, "mo");
  const kq = r.kq;
  if (kq?.trangThai === "xong" && kq.lydo === "da_mo") {
    const s = {
      lan: thu,
      ms_client: +r.msClient.toFixed(1),
      ms_server: kq.xongLuc - kq.guiLuc,
      id: kq.id,
    };
    mau.push(s);
    console.log(
      `  lan ${thu}: client ${s.ms_client} ms, server ${s.ms_server} ms`,
    );
  } else {
    const ly = kq ? `${kq.trangThai}/${kq.lydo}` : `HTTP ${r.ma} ${r.maLoi}`;
    hong.push({ lan: thu, ket_qua: ly });
    console.log(`  lan ${thu}: KHONG TINH (${ly})`);
    await nghi(r.maLoi === "da_ky" || kq?.trangThai === "chet" ? 3000 : 1500);
  }
}
sse.dung();

const ketQua = {
  cua: CUA,
  thiet_bi: tt?.fw?.startsWith("gia")
    ? "thiet bi gia TS trong server (tien trinh con, cung may)"
    : `firmware ${tt?.fw} tren Velxio (QEMU ESP32, WiFi ao slirp, container docker)`,
  duong_di:
    "POST /api/lenh (cho=true) -> server ky HMAC-SHA256 + nonce -> Mosquitto TLS 127.0.0.1:8883 -> thiet bi kiem 10 buoc, mo, ky phanhoi -> broker -> server kiem chu ky phanhoi -> tra HTTP",
  bat_dau: batDau,
  ket_thuc: new Date().toISOString(),
  so_lan_thu: thu,
  khong_tinh: hong,
  client_ms: thongKeTre(mau.map((m) => m.ms_client)),
  server_ms: thongKeTre(mau.map((m) => m.ms_server)),
  mau,
};
let cu = {};
if (existsSync(TEP)) {
  try {
    cu = JSON.parse(readFileSync(TEP, "utf8"));
  } catch {
    cu = {};
  }
}
cu.mo_ta =
  "Do tre bam Mo tren web -> phanhoi ky dung (kiem-thu/do-tre.mjs). p95 = hang gan nhat (ceil(0.95 n)). ms_client: script gui POST -> nhan HTTP; ms_server: xongLuc - guiLuc cua ket qua lenh.";
cu.may = { node: ht.node, server_pid: ht.pid };
cu.cua = { ...(cu.cua ?? {}), [CUA]: ketQua };
writeFileSync(TEP, JSON.stringify(cu, null, 2) + "\n");
console.log(
  `${CUA}: n=${mau.length}/${thu} lan thu; client ${JSON.stringify(ketQua.client_ms)}; server ${JSON.stringify(ketQua.server_ms)}`,
);
process.exit(mau.length === N ? 0 : 1);
