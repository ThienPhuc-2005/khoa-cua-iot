// PT8 với FIRMWARE BẢN NỘP: broker giả chiếm đúng địa chỉ broker thật (10.89.0.10) — broker/broker-gia.sh.
// Hai biến thể: CA lạ (kẻ tấn công tự ký, chép y tên) và CA thật nhưng sai tên (SAN không có 10.89.0.10).
// Kỳ vọng: firmware từ chối bắt tay TLS (mbedtls -0x2700), KHÔNG gửi CONNECT (broker giả không thấy tài khoản),
// broker thật bật lại thì firmware tự nối lại.
// Cần: broker thật + Velxio chạy firmware-ban-nop (--dieu-khien 8799) + server :5320.
// Chạy: node kiem-thu/thu-broker-gia.mjs   -> bao-mat/bang-chung/broker-gia-firmware.txt
import { writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  GOC,
  dangNhapQuanTri,
  gio,
  laTin,
  nghi,
  ngheSuKien,
  velxio,
} from "./api.mjs";

const CUA = "cua-chinh";
const t0 = Date.now();
const nk = [];
function log(s) {
  const d = `[${gio()} +${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s] ${s}`;
  console.log(d);
  nk.push(d);
}
function gia(...doiSo) {
  const r = spawnSync(
    "wsl",
    [
      "-d",
      "Ubuntu",
      "--cd",
      resolve(GOC, "broker"),
      "--",
      "bash",
      "broker-gia.sh",
      ...doiSo,
    ],
    {
      encoding: "utf8",
      timeout: 300000,
      env: { ...process.env, MSYS_NO_PATHCONV: "1" },
    },
  );
  return { ma: r.status, ra: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

const qt = await dangNhapQuanTri();
const sse = ngheSuKien(qt);
await sse.daMo;
const vx = velxio();
await vx.napMach();
const locSerial = (chu) =>
  chu
    .split(/\r?\n/)
    .filter(
      (d) =>
        /\[MQTT\]|\[WIFI\]/.test(d) &&
        !/-> (trangthai|nhatky|canhbao|phanhoi)/.test(d),
    );

const ketQua = [];
try {
  for (const bt of ["ca-la", "sai-ten"]) {
    const viTri = (await vx.trangThai()).den;
    log(`=== bien the ${bt}: dung broker that, bat broker gia o 10.89.0.10`);
    const r = gia("bat", bt);
    log(
      r.ra
        .split("\n")
        .map((x) => "  " + x)
        .join("\n")
        .trimStart(),
    );
    if (r.ma !== 0) throw new Error(`broker-gia.sh bat ${bt}: ma ${r.ma}`);
    // chờ 3 lần bắt tay hỏng (nối lại giãn dần 2 s, 4 s, 8 s ... + bắt tay ~16-22 s trên Velxio)
    let vt = viTri;
    let soHong = 0;
    const hanCuoi = Date.now() + 240000; // nối lại giãn dần tới 60 s + bắt tay ~16 s: 240 s đủ cho >= 3 lần
    while (soHong < 3 && Date.now() < hanCuoi) {
      const k = await vx.choSerial(
        "TLS that bai",
        vt,
        Math.max(5, (hanCuoi - Date.now()) / 1000),
      );
      if (!k) break;
      soHong++;
      vt = k.vi_tri + 1;
    }
    const serial = locSerial((await vx.docSerial(viTri)).chu);
    const daNoi = serial.some((d) => /Da noi TLS/.test(d));
    const logGia = gia("log", "60").ra.split("\n");
    const coConnect = logGia.some((d) =>
      /New client connected|CONNECT from|u'cua-chinh'|cua-chinh/.test(d),
    );
    const tuVelxio = logGia.filter((d) => /10\.89\.0\.20/.test(d)).length;
    const dat = soHong >= 2 && !daNoi && !coConnect; // mọi lần thử đều bị từ chối, không lần nào gửi CONNECT
    ketQua.push({
      bt,
      dat,
      soHong,
      daNoi,
      coConnect,
      tuVelxio,
      serial,
      logGia,
    });
    log(
      `  ${dat ? "DAT" : "HONG"}: ${soHong} lan bat tay that bai, firmware noi duoc: ${daNoi}, broker gia thay CONNECT/tai khoan: ${coConnect}, ${tuVelxio} dong log broker gia tu 10.89.0.20`,
    );
  }
} finally {
  log("=== go broker gia, bat lai broker that");
  const pOn = sse.cho(
    laTin(CUA, "ketnoi", (_j, t) => t.tho === "online"),
    180000,
  );
  const viTri = (await vx.trangThai()).den;
  log("  " + gia("tat").ra);
  const k = await vx.choSerial("Da noi TLS", viTri, 170);
  const on = await pOn;
  log(
    `  firmware noi lai broker that: ${!!k}${k ? " — " + k.chu?.trim().slice(0, 160) : ""}; web thay online: ${!!on}`,
  );
  ketQua.push({ bt: "khoi-phuc", dat: !!k && !!on });
}
sse.dung();

const tom = ketQua
  .map((k) =>
    k.bt === "khoi-phuc"
      ? `khoi phuc: ${k.dat ? "DAT" : "HONG"}`
      : `${k.bt}: ${k.dat ? "DAT" : "HONG"} (${k.soHong} lan tu choi)`,
  )
  .join("; ");
const chiTiet = ketQua
  .filter((k) => k.serial)
  .map(
    (
      k,
    ) => `----------------------------------------------------------------------------------------------------------------
Biến thể ${k.bt}: ${k.dat ? "ĐẠT" : "KHÔNG ĐẠT"} — ${k.soHong} lần bắt tay hỏng, firmware nối được: ${k.daNoi}, broker giả thấy CONNECT/tài khoản: ${k.coConnect}
Serial firmware (dòng [MQTT]/[WIFI], nguyên văn):
${k.serial.map((d) => "  " + d).join("\n")}
Log broker giả (60 dòng cuối, nguyên văn):
${k.logGia.map((d) => "  " + d).join("\n")}
`,
  )
  .join("");
writeFileSync(
  resolve(GOC, "bao-mat", "bang-chung", "broker-gia-firmware.txt"),
  `BẰNG CHỨNG — BROKER GIẢ VỚI FIRMWARE BẢN NỘP (PT8, kiểu tấn công 1 "Fake Control Server", bao-mat/README.md mục 5)
Sinh bằng: kiem-thu/thu-broker-gia.mjs + broker/broker-gia.sh. Chạy ${new Date(t0).toLocaleString("vi-VN")} (+07).
Firmware: nop-2.3 trên Velxio (wokwi/chay-velxio.py ../firmware-ban-nop --dieu-khien 8799), KHÔNG phải sketch thử thu-tls.
Cách làm: dừng broker thật, chạy broker giả ở ĐÚNG địa chỉ 10.89.0.10 (giả lập kẻ tấn công chiếm địa chỉ bằng ARP/DNS/Wi-Fi
giả). Broker giả nhận mọi client và ghi log đầy đủ — nếu firmware lỡ tin nó, log sẽ có gói CONNECT kèm tên tài khoản.
Không có mật khẩu / khóa trong file này (chứng chỉ giả sinh mới mỗi lần, xóa khi gỡ).
Tóm tắt: ${tom}
Diễn biến:
${nk.map((d) => "  " + d).join("\n")}
${chiTiet}`,
);
console.log(tom);
setTimeout(() => process.exit(ketQua.every((k) => k.dat) ? 0 : 1), 200);
