// Bắt gói LƯU LƯỢNG THẬT của firmware bản nộp (Velxio) với broker, trong network namespace của broker thật
// (kiểu tấn công 6 "Sniff data on private network"). Khác broker/bat-goi.sh (luồng dựng sẵn trên broker thử):
// ở đây ESP32 thật sự quẹt thẻ, đặt vân tay, nhận lệnh mở từ web, và nối lại (bắt tay TLS mới) trong lúc bắt.
//
// Cần: broker thật + Velxio chạy firmware-ban-nop với cổng điều khiển 8799 + server dashboard :5320 (đã qua 100 s).
// Chạy:  node kiem-thu/bat-goi-esp32.mjs
// Ra:    bao-mat/bang-chung/bat-goi-esp32.pcap (mở bằng Wireshark được) + bat-goi-esp32.txt (bảng giải mã, kiểm lộ)
// Không cần tcpdump: bắt bằng kiem-thu/bat-goi.py (socket AF_PACKET) trong một container dùng chung mạng với broker,
// image là image Velxio có sẵn trên máy (có python3) — không tải gì thêm.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  GOC,
  dangNhapQuanTri,
  gio,
  laTin,
  nghi,
  ngheSuKien,
  tinMqtt,
  velxio,
} from "./api.mjs";

const CUA = "cua-chinh";
const THU = join(tmpdir(), "khoacua-batgoi-esp32");
mkdirSync(THU, { recursive: true });
copyFileSync(resolve(GOC, "kiem-thu", "bat-goi.py"), join(THU, "bat-goi.py"));
const thuWsl = `/mnt/${THU[0].toLowerCase()}${THU.slice(2).replace(/\\/g, "/")}`;
const BC = resolve(GOC, "bao-mat", "bang-chung");
const CAP = "khoacua-batgoi-esp32";
const IMG = "ghcr.io/davidmonterocrespo24/velxio:master";

const nhatKy = [];
const t0 = Date.now();
function log(s) {
  const d = `[${gio()} +${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s] ${s}`;
  console.log(d);
  nhatKy.push(d);
}
function docker(lenh) {
  const r = spawnSync(
    "wsl",
    [
      "-d",
      "Ubuntu",
      "--",
      "bash",
      "-c",
      `export PATH=/usr/sbin:/usr/bin:/sbin:/bin; ${lenh}`,
    ],
    { encoding: "utf8", timeout: 120000 },
  );
  return { ma: r.status, ra: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
await sse.daMo;
const vx = velxio();
await vx.napMach();
const choNk = (dk, han = 15000) =>
  sse.cho(
    laTin(CUA, "nhatky", (j) => !!j && dk(j)),
    han,
  );
const choKn = (gt, han) =>
  sse.cho(
    laTin(CUA, "ketnoi", (_j, t) => t.tho === gt),
    han,
  );

async function moTuWeb() {
  for (let lan = 0; lan < 3; lan++) {
    const r = await qt.lenh(CUA, "mo");
    const tr = r.kq?.trangThai;
    log(
      `  lenh mo tu web: ${tr ?? `HTTP ${r.ma} ${r.maLoi}`}/${r.kq?.lydo ?? ""} id ${r.kq?.id ?? "-"}`,
    );
    if (tr === "xong" || tr === "khong_lam") return r.kq;
    await nghi(3000);
  }
  return null;
}
async function thaoTac(nhan) {
  log(`${nhan}: quet the DAT THE 2, dat van tay NGON 1, mo tu web`);
  const p1 = choNk((j) => j.cach === "the");
  await vx.nhan("DAT THE 2");
  const a = await p1;
  log(
    `  the -> ${a ? `${tinMqtt(a).json.su_kien} "${tinMqtt(a).json.lydo}" stt ${tinMqtt(a).json.stt}` : "khong thay"}`,
  );
  await nghi(2500);
  const p2 = choNk((j) => j.cach === "van_tay");
  await vx.nhan("NGON 1");
  const b = await p2;
  log(
    `  van tay -> ${b ? `${tinMqtt(b).json.su_kien} stt ${tinMqtt(b).json.stt}` : "khong thay"}`,
  );
  await nghi(5000); // cửa tự khóa lại sau 4 s
  return moTuWeb();
}

docker(`docker rm -f ${CAP} >/dev/null 2>&1`);
const bat = docker(
  `docker run -d --name ${CAP} --network container:khoacua-broker --cap-add NET_RAW -v ${thuWsl}:/ra --entrypoint python3 ${IMG} /ra/bat-goi.py /ra/esp32.pcap 400`,
);
log(
  `bat dau bat goi trong namespace cua khoacua-broker: ma ${bat.ma} ${bat.ra.slice(0, 20)}`,
);
if (bat.ma !== 0) process.exit(1);
await nghi(3000);

// A. kết nối TLS đang có
const kqA = await thaoTac("A (ket noi TLS dang co)");

// B. ngắt mạng Velxio đủ lâu để broker bỏ phiên (1,5 x keepalive = 45 s), nối lại -> firmware bắt tay TLS MỚI
const pOff = choKn("offline", 90000);
log(
  "B: ngat mang docker cua Velxio (firmware se phai noi lai, bat tay TLS moi)",
);
docker("docker network disconnect khoacua velxio");
const off = await pOff;
log(`  web bao offline: ${!!off}`);
await nghi(5000);
const pOn = choKn("online", 180000);
docker("docker network connect --ip 10.89.0.20 khoacua velxio");
log("  noi mang lai");
const on = await pOn;
log(`  firmware online lai: ${!!on}`);
await sse.cho(
  laTin(CUA, "trangthai", (j) => !!j?.nonce),
  30000,
);
await nghi(5000);
const kqB = await thaoTac("C (sau khi noi lai)");
await nghi(3000);

writeFileSync(join(THU, "dung"), "");
docker(
  `timeout 30 docker wait ${CAP} >/dev/null 2>&1; docker logs ${CAP} 2>&1 | tail -2; docker rm -f ${CAP} >/dev/null 2>&1`,
);
sse.dung();
const pcap = join(THU, "esp32.pcap");
if (!existsSync(pcap)) {
  log("KHONG co pcap");
  process.exit(1);
}
copyFileSync(pcap, join(BC, "bat-goi-esp32.pcap"));
const giai = spawnSync(
  "python",
  [
    "-I",
    resolve(GOC, "kiem-thu", "giai-pcap.py"),
    join(BC, "bat-goi-esp32.pcap"),
    "--bi-mat",
    resolve(GOC, "bi-mat", "tai-khoan.json"),
    "--json",
    join(THU, "giai.json"),
  ],
  { encoding: "utf8" },
);
const dau = `BẰNG CHỨNG — BẮT GÓI LƯU LƯỢNG THẬT CỦA FIRMWARE BẢN NỘP (kiểu tấn công 6 "Sniff data on private network")
Sinh bằng: kiem-thu/bat-goi-esp32.mjs (bắt bằng kiem-thu/bat-goi.py trong network namespace của broker THẬT
khoacua-broker, giải bằng kiem-thu/giai-pcap.py). Chạy ${new Date(t0).toLocaleString("vi-VN")} (+07).
Tệp pcap đi kèm: bat-goi-esp32.pcap (Ethernet, chỉ cổng 8883) — mở bằng Wireshark được. File này KHÔNG chứa mật khẩu.

Khác bat-goi-truoc-sau.txt (luồng dựng sẵn bằng mosquitto_pub trên broker thử, chữ ký toàn số 0): ở đây là firmware
nop-2.3 chạy trên Velxio (ESP32 ảo trong container velxio) và server dashboard thật. Lệnh mở do server ký thật
(HMAC + nonce), đi qua broker. Nhìn từ namespace của broker, CẢ HAI phía đều mang địa chỉ nguồn 10.89.0.1 (cổng của
mạng docker khoacua: server đi vào qua docker-proxy; lưu lượng của QEMU trong container velxio cũng hiện ra ở địa
chỉ này). Phân biệt bằng hành vi: luồng của ESP32 là luồng gửi nhật ký lên rồi nhận lệnh xuống
(trước khi ngắt: xem bảng; broker đóng nó lúc ~58 s vì quá 1,5 x keepalive) và luồng BẮT TAY LẠI TLS 1.2
ECDHE-ECDSA-AES128-GCM sau khi nối mạng (xem bảng — server Node dùng TLS 1.3, mbedTLS của Velxio chỉ có TLS 1.2);
luồng của server (xem bảng) chỉ nhận bản chuyển tiếp + gửi lệnh / nhận phản hồi.
Việc làm trong lúc bắt (giờ máy):
${nhatKy.map((d) => "  " + d).join("\n")}
Kết quả lệnh mở: A ${kqA?.trangThai ?? "?"}/${kqA?.lydo ?? "?"}, C ${kqB?.trangThai ?? "?"}/${kqB?.lydo ?? "?"}.
Giới hạn: bắt trong mạng docker trên laptop (giữa container Velxio và broker), KHÔNG phải sóng Wi-Fi của ESP32 thật;
Velxio chỉ có TLS 1.2. Chưa có ảnh chụp màn hình Wireshark (máy đang dùng, không mở cửa sổ): mở pcap bằng Wireshark
sẽ thấy đúng các cột như bảng dưới.
================================================================================================================
`;
writeFileSync(
  join(BC, "bat-goi-esp32.txt"),
  dau + giai.stdout + (giai.stderr ? `\n[loi giai] ${giai.stderr}` : ""),
);
console.log(giai.stdout.slice(0, 3000));
log(`ghi ${join(BC, "bat-goi-esp32.txt")}`);
setTimeout(() => process.exit(0), 200);
