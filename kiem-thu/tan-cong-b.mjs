// Kịch bản B (kẻ đã vào được broker) cho cảnh 4 của buổi demo: tài khoản `ke-tan-cong` (ACL: đọc trangthai,
// đọc / ghi lenh) — KHÔNG có K_cua, KHÔNG đăng nhập web. Script này không đọc được phanhoi (ACL chặn): kết quả
// xem trên web (tab Bảo mật / nhật ký phản hồi) hoặc /api/phan-hoi.
//
//   1. nghe topic lenh của cửa, bắt lệnh `mo` THẬT kế tiếp do server ký (TV3 bấm Mở ở cảnh 3);
//   2. (c1) gửi lệnh tự chế kiểu v1 {"id","lenh":"mo"} (không nonce, không chữ ký)      -> sai_dinh_dang
//   3. (b)  phát lại NGUYÊN VẸN lệnh vừa bắt được (chữ ký đúng, nonce đã dùng)          -> nonce_cu
//   4. (c2) lệnh bắt được, id mới, nonce HIỆN TẠI (đọc từ trangthai), sửa 1 ký tự chữ ký -> ky_sai
// Thứ tự (c1) trước (b) là bắt buộc: thiết bị bỏ IM LẶNG tin trùng id với tin vừa xét (bước 2 "Thứ tự kiểm",
// lọc bản gửi lại của QoS 1) — phát lại ngay sau lệnh thật thì không có phanhoi nào để chiếu.
//
// Chạy (TV2, trước khi TV3 bấm Mở):  node kiem-thu/tan-cong-b.mjs [--cua cua-chinh] [--cho 120] [--sau 3]
// Không in mật khẩu; chữ ký in rút gọn.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { GOC, nghi } from "./api.mjs";

const mqtt = (
  await import(
    pathToFileURL(resolve(GOC, "dashboard/node_modules/mqtt/build/index.js"))
      .href
  )
).default;

const doiSo = process.argv.slice(2);
const lay = (ten, md) => {
  const i = doiSo.indexOf(ten);
  return i >= 0 && i + 1 < doiSo.length ? doiSo[i + 1] : md;
};
const CUA = lay("--cua", "cua-chinh");
const CHO_GIAY = Number(lay("--cho", "120"));
const SAU_GIAY = Number(lay("--sau", "3"));

const tk = JSON.parse(
  readFileSync(resolve(GOC, "bi-mat", "tai-khoan.json"), "utf8"),
);
const goc = `khoacua/${tk["nha"]}/${CUA}`;
// Cấu hình bản nộp KHÔNG có tài khoản ke-tan-cong: chỉ bật khi demo (bao-mat/README.md mục 2)
if (!tk["tai_khoan"]?.["ke-tan-cong"]) {
  console.error(
    [
      "Chua bat tai khoan ke-tan-cong (cau hinh ban nop da go). Bat cho buoi demo, trong WSL:",
      "  cd khoa-cua/broker && DEMO_TAN_CONG=1 bash chay-broker.sh",
      "Sau buoi demo go lai: DEMO_TAN_CONG=0 bash chay-broker.sh",
    ].join("\n"),
  );
  process.exit(2);
}
const gio = () => new Date().toLocaleTimeString("vi-VN", { hour12: false });
const rutGon = (o) =>
  JSON.stringify({ ...o, ...(o.ky ? { ky: `${o.ky.slice(0, 8)}…` } : {}) });

const c = mqtt.connect("mqtts://127.0.0.1:8883", {
  clientId: `ke-tan-cong-${randomBytes(4).toString("hex")}`,
  username: "ke-tan-cong",
  password: tk["tai_khoan"]["ke-tan-cong"]["mat_khau"],
  ca: readFileSync(resolve(GOC, "bi-mat", "ca.crt")),
  protocolVersion: 4,
  reconnectPeriod: 0,
  connectTimeout: 30000,
});
await new Promise((ok, loi) => {
  c.on("connect", ok);
  c.on("error", loi);
});
console.log(
  `[${gio()}] ke-tan-cong da vao broker (TLS). Nghe ${goc}/lenh va ${goc}/trangthai ...`,
);

let nonceMoi = null;
let batDuoc = null;
c.on("message", (topic, buf) => {
  const s = buf.toString("utf8");
  if (topic.endsWith("/trangthai")) {
    try {
      nonceMoi = JSON.parse(s).nonce ?? nonceMoi;
    } catch {
      /* bỏ */
    }
    return;
  }
  if (topic.endsWith("/lenh") && !batDuoc) {
    try {
      const o = JSON.parse(s);
      if (o.lenh === "mo" && o.ky && !o.id.startsWith("ktc")) {
        batDuoc = { tho: s, o };
        console.log(`[${gio()}] BAT DUOC lenh mo that: ${rutGon(o)}`);
      }
    } catch {
      /* bỏ */
    }
  }
});
await new Promise((ok) =>
  c.subscribe([`${goc}/lenh`, `${goc}/trangthai`], { qos: 1 }, ok),
);

const het = Date.now() + CHO_GIAY * 1000;
while (!batDuoc && Date.now() < het) await nghi(200);
if (!batDuoc) {
  console.log(
    `[${gio()}] khong bat duoc lenh mo nao trong ${CHO_GIAY} s — bam Mo tren web roi chay lai`,
  );
  c.end(true);
  process.exit(2);
}
await nghi(SAU_GIAY * 1000);

const gui = (nhan, s) =>
  new Promise((ok) =>
    c.publish(`${goc}/lenh`, s, { qos: 1 }, () => {
      console.log(
        `[${gio()}] ${nhan}: ${s.length > 160 ? s.slice(0, 160) + "…" : s}`,
      );
      ok();
    }),
  );

// (c1) lệnh tự chế kiểu v1
const idV1 = `ktc${randomBytes(5).toString("hex")}`;
await gui(
  "(c1) lenh tu che kieu v1 -> mong doi sai_dinh_dang",
  JSON.stringify({ id: idV1, lenh: "mo" }),
);
await nghi(2000);
// (b) phát lại nguyên vẹn
await gui(
  "(b)  phat lai nguyen ven lenh vua bat -> mong doi nonce_cu",
  batDuoc.tho,
);
await nghi(2000);
// (c2) id mới + nonce hiện tại + sửa 1 ký tự chữ ký
const o = {
  ...batDuoc.o,
  id: `ktc${randomBytes(5).toString("hex")}`,
  nonce: nonceMoi ?? batDuoc.o.nonce,
};
o.ky = (o.ky[0] === "0" ? "1" : "0") + o.ky.slice(1);
await gui(
  "(c2) nonce hien tai + sua 1 ky tu chu ky -> mong doi ky_sai",
  JSON.stringify(o),
);
await nghi(1000);
console.log(
  `[${gio()}] xong. Ket qua (phanhoi) xem tren web: tab Bao mat / nhat ky phan hoi. Cua phai VAN KHOA.`,
);
c.end(true);
process.exit(0);
