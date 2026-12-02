// Hình anatomy: relay mở chốt cửa (đồ án khóa cửa), bản 2: màu thật, tách rời, kéo để xoay, nhãn trên hình.
// Chạy: node build.mjs [--light]. Hình học + màu ở scene.mjs, thứ tự vẽ ở sort.mjs, dựng một góc nhìn ở view.mjs,
// phần chạy trong trang ở live.js. Trang tự vẽ lại hình mỗi khi người dùng kéo xoay.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../../.claude/skills/anatomy/kit/iso-kit.mjs";
import { kitScript } from "../../../.claude/skills/anatomy/scripts/inline-kit.mjs";
import { SO, BUOC, trangThai, soDo, tocDo } from "./model.mjs";
import { paintOrder, viewOf3 } from "./sort.mjs";
import * as sc from "./scene.mjs";
import { expandBox, specOf, projOf, renderView } from "./view.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const AZ0 = 40;

// ---------- màu ----------
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) =>
  "#" +
  c
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
function matVars(base) {
  const W = "#ffffff",
    B = "#000000";
  const v =
    theme === "dark"
      ? {
          top: mix(base, W, 0.14),
          s3: base,
          s2: mix(base, B, 0.12),
          s1: mix(base, B, 0.24),
          s0: mix(base, B, 0.36),
          paper: mix(base, B, 0.18),
          hi: mix(base, W, 0.55),
          mid: mix(base, W, 0.3),
          lo: mix(base, B, 0.42),
          faint: mix(base, B, 0.25),
          dot: mix(base, W, 0.65),
        }
      : {
          top: mix(base, W, 0.2),
          s3: mix(base, W, 0.06),
          s2: base,
          s1: mix(base, B, 0.12),
          s0: mix(base, B, 0.24),
          paper: mix(base, B, 0.1),
          hi: mix(base, B, 0.62),
          mid: mix(base, B, 0.42),
          lo: mix(base, B, 0.28),
          faint: mix(base, B, 0.15),
          dot: mix(base, B, 0.6),
        };
  // vật màu sáng (nhãn giấy): nét và chữ luôn sẫm, kể cả nền tối
  const L = rgb(base);
  if ((0.299 * L[0] + 0.587 * L[1] + 0.114 * L[2]) / 255 > 0.8)
    Object.assign(v, {
      hi: mix(base, B, 0.7),
      mid: mix(base, B, 0.45),
      lo: mix(base, B, 0.25),
      faint: mix(base, B, 0.14),
      dot: mix(base, B, 0.6),
    });
  return v;
}
const varsCss = (v) =>
  `--anatomy-top:${v.top};--anatomy-shade-3:${v.s3};--anatomy-shade-2:${v.s2};--anatomy-shade-1:${v.s1};--anatomy-shade-0:${v.s0};--anatomy-paper:${v.paper};--anatomy-face:${v.paper};--anatomy-lit-top:${v.top};--anatomy-lit-shade:${v.s2};--anatomy-hi:${v.hi};--anatomy-mid:${v.mid};--anatomy-lo:${v.lo};--anatomy-faint:${v.faint};--anatomy-dot:${v.dot};`;
const DIM_TO = theme === "dark" ? "#24262a" : "#e3e3e0";
const dimVars = (v) =>
  Object.fromEntries(
    Object.entries(v).map(([n, c]) => [n, mix(c, DIM_TO, 0.62)]),
  );
const MAT_CSS = Object.entries(sc.MATS)
  .map(([n, base]) => {
    const v = matVars(base);
    return `.m-${n}{${varsCss(v)}}.iso-plate[data-focus] .rk-p:not([data-hot]):not([data-r="wire"]).m-${n},.iso-plate[data-focus] .rk-plate .m-${n}{${varsCss(dimVars(v))}}`;
  })
  .join("\n");
const WC = sc.WIRE_COLORS[theme];
const WIRE_CSS = Object.entries(WC)
  .map(
    ([n, c]) =>
      `.${n}{--wcol:${c};--wcase:${theme === "dark" ? mix(c, "#000000", 0.55) : mix(c, "#000000", 0.45)}}`,
  )
  .join("");

// ---------- khung hình: tỉ lệ đo sẵn theo độ nghiêng, khung đầu vẽ sẵn, các góc khác trang tự vẽ ----------
const K = k;
const SC = sc;
function stageCfg(name, { W, H, pad, head, el0, elMin, elMax }) {
  const spec = specOf(K, SC, name);
  const elStep = 4;
  const P0 = { origin: [0, 0], scale: 1, azimuth: AZ0, elevation: el0 };
  const pts = [
    ...spec.piecesOf(P0, viewOf3(P0)).flatMap((p) => expandBox(p.box)),
    ...spec.extra,
  ];
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
  const pivot = lo.map((v, i) => +((v + hi[i]) / 2).toFixed(2));
  const scales = [];
  for (let el = elMin; el <= elMax + 1e-9; el += elStep) {
    let s = 1e9;
    for (let az = 0; az < 360; az += 10) {
      const P = { origin: [0, 0], scale: 1, azimuth: az, elevation: el };
      const c = K.iso(pivot, P);
      let mx = 0,
        my = 0;
      for (const q of pts) {
        const p = K.iso(q, P);
        mx = Math.max(mx, Math.abs(p[0] - c[0]));
        my = Math.max(my, Math.abs(p[1] - c[1]));
      }
      s = Math.min(s, (W / 2 - pad) / mx, ((H - head) / 2 - pad) / my);
    }
    scales.push(+s.toFixed(4));
  }
  const cfg = { W, H, pad, head, el0, elMin, elMax, elStep, pivot, scales };
  const first = renderView(K, SC, spec, cfg, projOf(K, cfg, AZ0, el0));
  return { cfg, spec, first };
}
const BW = 640,
  BH = 380;
const benchSt = stageCfg("bench", {
  W: BW,
  H: BH,
  pad: 14,
  head: 22,
  el0: 36,
  elMin: 20,
  elMax: 64,
});
const ZW = 640,
  ZH = 270;
const zoomSt = stageCfg("zoom", {
  W: ZW,
  H: ZH,
  pad: 12,
  head: 18,
  el0: 22,
  elMin: 10,
  elMax: 52,
});

const labHtml = (list) =>
  list
    .map(
      (L, i) =>
        `<span class="rk-lab" data-k="${i}" data-a="${L.asm}"${L.role ? ` data-r="${L.role}"` : ""}${L.apart ? " hidden" : ""}><i>${L.n}</i><b>${L.ten}</b></span>`,
    )
    .join("");
const legendHtml = (list) =>
  `<ol class="rk-legend">${list.map((L) => `<li><i>${L.n}</i>${L.ten}${L.tenApart ? " / " + L.tenApart : ""}</li>`).join("")}</ol>`;

const benchSvg = k.figureSvg({
  width: BW,
  height: BH,
  label:
    "Bàn thử mạch khóa cửa, có màu như đồ thật: adapter 12 V màu đen, mạch hạ áp LM2596 xanh dương, bo ESP32 đen, module relay xanh có relay cắt hở thấy cuộn dây đồng, cần gạt và tiếp điểm, cầu đấu xanh lá, chốt điện G51 bạc cài vào khung cửa gỗ. Dây đỏ 12 V, cam 5 V, xanh lá tín hiệu, xám là GND. Có nút tách rời; kéo hình để xoay.",
  body: [`<g class="rk-view">${benchSt.first.html}</g>`],
});
const zoomSvg = k.figureSvg({
  width: ZW,
  height: ZH,
  label:
    "Phóng to bên trong relay: cuộn dây đồng quấn quanh lõi sắt, cần gạt nằm trên lõi, đầu cần gạt mang tiếp điểm giữa (COM) kẹp giữa tiếp điểm trên (NC) và tiếp điểm dưới (NO), lò xo kéo cần gạt lên. Tách rời thì vỏ nhấc lên và các tầng tách ra.",
  body: [`<g class="rk-view">${zoomSt.first.html}</g>`],
});

// ---------- chữ ----------
const HOI = [
  {
    q: "Cắm adapter xong, chốt cửa đã có điện chưa?",
    a: ["Có, chốt có 12 V", "Chưa, 12 V dừng ở ốc COM của relay"],
    dung: 1,
    vi: "Công tắc trong relay đang HỞ, nên 12 V chỉ tới ốc COM rồi dừng.",
  },
  {
    q: "Thẻ đúng thì ESP32 làm gì?",
    a: ["Cấp 12 V cho chốt", "Bật chân 26 lên 3,3 V"],
    dung: 1,
    vi: "ESP32 không cấp điện cho chốt. Code chỉ bật chân 26: moCua() gọi digitalWrite(26, HIGH).",
  },
  {
    q: "Cuộn dây nam châm lấy điện ở đâu?",
    a: ["Từ chân 26 của ESP32", "Từ 5 V của mạch LM2596"],
    dung: 1,
    vi: "Chân 26 chỉ ra lệnh (vài mA vào mạch kích). Cuộn ăn ~70 mA từ đường 5 V.",
  },
  {
    q: "Nam châm có điện thì công tắc trong relay thế nào?",
    a: ["NỐI", "HỞ"],
    dung: 0,
    vi: "Nam châm hút cần gạt xuống, tiếp điểm giữa rời NC và chạm NO: NỐI.",
  },
  {
    q: "Dòng 12 V đi đường nào?",
    a: ["Adapter → ESP32 → chốt", "Adapter → COM → NO → chốt → về adapter"],
    dung: 1,
    vi: "Vòng 12 V không đi qua ESP32. Nó đi qua công tắc của relay.",
  },
  {
    q: "Tắt chân 26 thì cửa thế nào?",
    a: ["Vẫn mở", "Khóa lại"],
    dung: 1,
    vi: "Cuộn mất điện, lò xo kéo cần gạt về, công tắc HỞ, chốt mất điện, lưỡi bật ra.",
  },
];
const GOI_Y = [
  "Cắm adapter: có 12 V nhưng dừng ở ốc COM, vì công tắc trong relay đang hở.",
  "Thẻ đúng: code tìm thấy thẻ trong danh sách nên bật chân 26 lên 3,3 V.",
  "Chân 26 mở mạch kích trên module. Cuộn dây nhận 5 V, thành nam châm.",
  "Nam châm hút cần gạt xuống: tiếp điểm rời NC, chạm NO. Tách!",
  "Công tắc NỐI: 12 V chạy qua chốt, lưỡi chốt thụt vào. Cửa mở.",
  "Hết 4 giây code tắt chân 26: cuộn mất điện, lò xo kéo cần gạt về, cửa khóa.",
];
// tên khi rê chuột: theo vai trò (data-r), không có thì theo cụm (data-a)
const NAMES = {
  adapter: ["Adapter 12 V", "Cắm ổ điện, đưa ra 12 V. Là nguồn sức cho chốt."],
  dcjack: ["Giắc DC ra ốc", "Chỗ bắt dây + và − của adapter."],
  lm: [
    "Mạch hạ áp LM2596",
    "Hạ 12 V xuống 5 V để nuôi ESP32 và cuộn dây relay.",
  ],
  esp: [
    "ESP32",
    "Bộ não chạy code. Hàng chân vàng dọc hai cạnh; chân 26 nối dây xanh lá sang relay.",
  ],
  rmod: [
    "Module relay",
    "Bo xanh mang relay, mạch kích, đèn báo và cầu đấu NC/COM/NO. Vẽ to gấp đôi để thấy ruột.",
  ],
  led: ["Đèn báo", "Sáng đỏ khi cuộn relay có điện."],
  relay: ["Đế relay", "Đáy nhựa của relay."],
  yoke: ["Khung sắt", "Giá sắt đỡ cần gạt, dẫn từ của nam châm."],
  coil: [
    "Cuộn dây (nam châm điện)",
    "Dây đồng quấn quanh lõi sắt. Có 5 V chạy qua thì thành nam châm, hút cần gạt.",
  ],
  no: [
    "Tiếp điểm NO",
    "Thường mở: bình thường không chạm cần gạt. Bị hút thì chạm: công tắc NỐI.",
  ],
  nc: ["Tiếp điểm NC", "Thường đóng: bình thường cần gạt tì vào đây."],
  arm: [
    "Cần gạt + tiếp điểm COM",
    "Cần gạt mang tiếp điểm giữa (COM). Bị hút xuống thì chạm NO.",
  ],
  spring: ["Lò xo", "Kéo cần gạt lên lại khi cuộn dây mất điện."],
  shell: ["Vỏ relay", "Vỏ nhựa xanh, ở đây cắt hở mặt trước để thấy ruột."],
  latchT: [
    "Cầu đấu chốt + diode",
    "Hai ốc nối dây chốt. Diode 1N5406 dập xung điện ngược khi chốt mất điện.",
  ],
  latch: [
    "Chốt điện G51",
    "Có 12 V thì lưỡi chốt thụt vào (mở). Mất điện thì lò xo đẩy lưỡi ra (khóa).",
  ],
  bolt: ["Lưỡi chốt", "Thò ra cài vào khung cửa = khóa. Thụt vào = mở."],
  strike: ["Khung cửa", "Khung gỗ có tấm kim loại đón lưỡi chốt."],
  wire: [
    "Dây nối",
    "Đỏ 12 V · cam 5 V · xanh lá tín hiệu chân 26 · xám GND (dây về).",
  ],
};

const CSS = `
${MAT_CSS}
${WIRE_CSS}
.rk-w path{fill:none;stroke-linecap:round;stroke-linejoin:round}
.rk-wg{stroke:var(--wcol);stroke-width:7;opacity:0;transition:opacity .3s}
.rk-wc{stroke:var(--wcase);stroke-width:3.6}
.rk-wk{stroke:var(--wcol);stroke-width:2.1;opacity:.5;transition:opacity .3s}
.rk-wf{stroke:#fff;stroke-width:1.3;stroke-dasharray:2 7;opacity:0}
.rk-wd{fill:var(--wcol);stroke:var(--wcase);stroke-width:.8}
.cg .rk-wk,.ccab .rk-wk{opacity:.95}
.ccab .rk-wc{stroke-width:5}.ccab .rk-wk{stroke-width:3.4}
.iso-plate[data-cam] :is([data-w="p12"],[data-w="lmin"],[data-w="v5r"],[data-w="v5e"]) .rk-wk,
.iso-plate[data-cam][data-noi] :is([data-w="no"],[data-w="chotp"]) .rk-wk,
.iso-plate[data-chan] [data-w="sig"] .rk-wk{opacity:1}
.iso-plate[data-cam] :is([data-w="p12"],[data-w="lmin"],[data-w="v5r"],[data-w="v5e"]) .rk-wg,
.iso-plate[data-cam][data-noi] :is([data-w="no"],[data-w="chotp"]) .rk-wg,
.iso-plate[data-chan] [data-w="sig"] .rk-wg{opacity:${theme === "dark" ? 0.3 : 0.22}}
.iso-plate[data-dong] :is([data-w="p12"],[data-w="no"],[data-w="chotp"],[data-w="chotm"],[data-w="ret"]) .rk-wf,
.iso-plate[data-cuon] :is([data-w="v5r"],[data-w="gr"]) .rk-wf{opacity:.9}
@media (prefers-reduced-motion:no-preference){.rk-wf{animation:rk-flow 1.1s linear infinite}}
@keyframes rk-flow{to{stroke-dashoffset:-18}}
.rk-p{transition:filter .25s}
.iso-plate[data-focus] .rk-p[data-hot]:not([data-r="wire"]){filter:drop-shadow(0 0 1.3px ${theme === "dark" ? "#ffe066" : "#f0a000"}) drop-shadow(0 0 5px ${theme === "dark" ? "rgba(255,200,40,.6)" : "rgba(240,160,0,.55)"})}
.iso-plate[data-cuon] .rk-p[data-led]{--anatomy-top:#ff6464;--anatomy-shade-0:#c62828;--anatomy-shade-1:#d83434;--anatomy-shade-2:#e84444;--anatomy-shade-3:#f45555;--anatomy-paper:#c62828;filter:drop-shadow(0 0 3px #ff3030)}
.iso-plate[data-cuon] [data-coil] .rk-turns{stroke:${theme === "dark" ? "#ffd27a" : "#7a3a00"};stroke-width:1}
.iso-plate[data-chan] [data-pin26] .iso-top{fill:${WC.csig}}
.iso-plate[data-chan] [data-pin26] .iso-edge{stroke:${WC.csig}}
.iso-plate:not([data-noi]) .rk-p[data-nc],.iso-plate[data-noi] .rk-p[data-no]{--anatomy-top:#fff6c2;--anatomy-hi:${theme === "dark" ? "#fff2a0" : "#8a6a00"}}
.rk-views{position:relative}
.rk-labs{position:absolute;inset:0;pointer-events:none}
.rk-lab{position:absolute;display:flex;align-items:center;gap:4px;padding:1px 7px 1px 1px;border-radius:999px;background:color-mix(in srgb,var(--anatomy-card) 82%,transparent);border:1px solid var(--anatomy-lo);color:var(--anatomy-strong);font-size:11.5px;line-height:16px;white-space:nowrap;transition:border-color .2s,background .2s}
.rk-lab[hidden]{display:none}
.rk-lab i{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;background:var(--anatomy-strong);color:var(--anatomy-card);font-style:normal;font-size:10px;font-weight:600}
.rk-lab b{font-weight:500}
.rk-lab:not([data-ten]):not([data-hot]){padding:1px}.rk-lab:not([data-ten]):not([data-hot]) b{display:none}
.rk-lab[data-lifted]::after{content:"";position:absolute;left:8.5px;top:100%;width:1px;height:var(--stem);background:var(--anatomy-muted)}
.rk-lab[data-hot]{border-color:${theme === "dark" ? "#ffd84a" : "#d08a00"};background:${theme === "dark" ? "#3a3110" : "#fff3cf"}}
.rk-lab[data-hot] i{background:${theme === "dark" ? "#ffd84a" : "#d08a00"};color:#000}
.rk-legend{display:flex;margin:4px 16px 0;padding:0;list-style:none;font-size:12px;color:var(--anatomy-text);gap:2px 12px;flex-wrap:wrap}
.rk-legend i{display:inline-grid;place-items:center;width:15px;height:15px;border-radius:50%;background:var(--anatomy-strong);color:var(--anatomy-card);font-style:normal;font-size:9.5px;font-weight:600;margin-right:4px}
@media (max-width:560px){.rk-lab b{display:none!important}.rk-lab{padding:1px!important}}
.rk-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:0 0 8px}
.rk-goc{font-size:12px;color:var(--anatomy-muted);padding:0 4px;align-self:center}
.rk-tools .rk-seg button{font-size:13px;padding:6px 12px}
.rk-tach[aria-pressed="true"]{background:var(--anatomy-faint);color:var(--anatomy-strong)}
.rk-keys{display:flex;flex-wrap:wrap;gap:6px 16px}
.rk-key{display:inline-flex;align-items:center;gap:7px}
.rk-key svg{width:22px;height:8px;overflow:visible}
.rk-key svg path{fill:none;stroke-linecap:round}
.rk-ui{position:sticky;bottom:0;z-index:4;display:grid;gap:8px;padding:10px 16px 12px;border-top:1px solid var(--anatomy-lo);background:var(--anatomy-card);box-shadow:0 -10px 24px -12px rgba(0,0,0,${theme === "dark" ? ".7" : ".22"})}
.rk-steprow{flex-wrap:nowrap;align-items:flex-start}
.rk-steprow .rk-link{margin-top:6px}
.rk-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rk-hint{color:var(--anatomy-strong);font-size:14.5px;min-height:2.9em;line-height:1.45;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rk-steps{display:flex;flex-wrap:wrap;gap:6px;flex:1}
.rk-step{display:flex;align-items:center;gap:7px;padding:5px;border-radius:999px;border:1px solid var(--anatomy-lo);background:transparent;color:var(--anatomy-text);font:inherit;font-size:13px;text-align:left;cursor:pointer}
.rk-sn{display:none;padding-right:6px}
.rk-step:is([data-ke],[data-chay]) .rk-sn{display:inline}
.rk-step[data-ke]:not([data-chay]){background:var(--anatomy-strong);color:var(--anatomy-card);border-color:var(--anatomy-strong);font-weight:500}
.rk-step:disabled{cursor:default;opacity:.35}
.rk-step[data-xong]{opacity:.55}
.rk-step[data-ke]{border-color:var(--anatomy-hi);color:var(--anatomy-strong)}
.rk-step[data-chay]{border-color:${theme === "dark" ? "#ffd84a" : "#d08a00"};color:var(--anatomy-strong)}
@media (prefers-reduced-motion:no-preference){.rk-step[data-ke]:not([data-chay]){animation:rk-pulse 1.6s ease-in-out infinite}}
@keyframes rk-pulse{50%{box-shadow:0 0 0 4px color-mix(in srgb,var(--anatomy-hi) 18%,transparent)}}
.rk-num{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;border:1px solid currentColor;font-size:11.5px;flex:none}
.rk-seg{display:inline-flex;border:1px solid var(--anatomy-lo);border-radius:999px;overflow:hidden}
.rk-seg button{background:transparent;border:0;color:var(--anatomy-muted);font:inherit;font-size:12px;padding:5px 12px;cursor:pointer}
.rk-seg button[aria-pressed="true"]{background:var(--anatomy-faint);color:var(--anatomy-strong)}
.rk-link{background:none;border:0;color:var(--anatomy-muted);font:inherit;font-size:12px;text-decoration:underline;cursor:pointer;margin-left:auto}
.rk-badge{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid var(--anatomy-lo);color:var(--anatomy-text)}
.rk-chips{display:flex;flex-wrap:wrap;gap:6px}
.rk-chip{font-size:12px;padding:3px 9px;border-radius:6px;background:var(--anatomy-faint);color:var(--anatomy-text);font-variant-numeric:tabular-nums}
.rk-chip b{font-weight:500;color:var(--anatomy-strong)}
.rk-ask{border:1px solid var(--anatomy-lo);border-radius:10px;padding:8px 10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
.rk-ask .rk-row{gap:6px}
.rk-ket:empty{display:none}
.rk-dung{color:var(--anatomy-green)}.rk-sai{color:var(--anatomy-red)}
.rk-ket{flex-basis:100%}
.rk-ui[data-hoi] .rk-hint{display:none}
.rk-ask[hidden]{display:none}
.rk-ask p{margin:0;color:var(--anatomy-strong);font-size:14px}
.rk-ask button{background:transparent;border:1px solid var(--anatomy-lo);border-radius:8px;color:var(--anatomy-text);font:inherit;font-size:13px;padding:6px 10px;cursor:pointer;text-align:left}
.rk-ask button[data-chon]{border-color:var(--anatomy-hi)}
.rk-ask button[data-dung]{border-color:var(--anatomy-green);color:var(--anatomy-strong)}
.rk-ket{font-size:13px;color:var(--anatomy-text)}
.rk-tip{position:absolute;z-index:3;max-width:250px;padding:6px 9px;border-radius:8px;background:var(--anatomy-card);border:1px solid var(--anatomy-lo);color:var(--anatomy-text);font-size:12px;line-height:1.4;pointer-events:none;box-shadow:0 6px 18px -8px rgba(0,0,0,.5)}
.rk-tip[hidden]{display:none}
.rk-tip b{color:var(--anatomy-strong);font-weight:500}
.rk-views{cursor:grab;touch-action:pan-y pinch-zoom;-webkit-user-select:none;user-select:none}
.rk-views[data-grab]{cursor:grabbing}
.rk-views[data-zoomed]{overflow:hidden}
.rk-zbar{position:absolute;z-index:3;top:4px;right:8px;display:flex;border:1px solid var(--anatomy-lo);border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--anatomy-card) 88%,transparent)}
.rk-zbar button{background:transparent;border:0;color:var(--anatomy-text);font:inherit;font-size:13px;line-height:1;padding:6px 10px;cursor:pointer;font-variant-numeric:tabular-nums}
.rk-zbar button:hover{color:var(--anatomy-strong);background:var(--anatomy-faint)}
.rk-zbar [data-zpct]{font-size:11.5px;min-width:46px;padding:6px 4px}
.rk-note{position:absolute;z-index:3;left:50%;top:40%;transform:translateX(-50%);padding:6px 12px;border-radius:999px;background:var(--anatomy-strong);color:var(--anatomy-card);font-size:12.5px;pointer-events:none}
.rk-note[hidden]{display:none}
.rk-views[data-grab] .rk-p{cursor:grabbing}
.iso-stage,.rk-zoom{outline-offset:6px}
.iso-stage:focus-visible,.rk-zoom:focus-visible{outline:1px solid var(--anatomy-muted)}
.rk-zoom{border-top:1px solid var(--anatomy-faint);padding:6px 0 0;margin-top:6px}
.rk-zoom-cap{font-size:12px;color:var(--anatomy-muted);padding:0 16px;letter-spacing:.02em}
.rk-p{cursor:inherit}
.rk-p[data-hover] .iso-edge{stroke:var(--anatomy-hi)}
@media (max-width:560px){.iso-plate-corner{display:none}.rk-ui{padding:8px 12px 10px;gap:6px}.rk-hint{font-size:14px;min-height:2.9em}
.rk-step:is([data-ke],[data-chay]) .rk-sn{display:none}.rk-step{padding:3px}.rk-steps{gap:5px}
.rk-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.rk-chip{flex:none}}
/* màn hẹp: một cột, thanh bước dính ở đáy */
@media (max-width:1099px){.iso-page{width:min(760px,100% - 32px)}
.rk-grid,.rk-main,.rk-side{display:contents}}
/* màn rộng: bàn thử to bên trái; bên phải là ô phóng to + các bước, đứng yên cạnh hình nên không cần cuộn */
@media (min-width:1100px){
.iso-page{margin:20px auto 48px}
.rk-grid{display:grid;grid-template-columns:minmax(0,1fr) clamp(330px,23vw,400px);align-items:start}
.rk-main{min-width:0}
.rk-main .rk-views>svg{max-width:calc((100vh - 230px) * 640 / 380);margin:0 auto}
.rk-side{position:sticky;top:12px;border-left:1px solid var(--anatomy-faint);display:flex;flex-direction:column}
.rk-side .rk-zoom{border-top:0;margin-top:0;padding-top:4px}
.rk-side .rk-ui{position:static;box-shadow:none;border-top:1px solid var(--anatomy-faint);background:transparent;padding:12px 14px 14px;gap:8px}
.rk-side .rk-zoom-cap{padding:0 14px;font-size:11.5px}
.rk-side .rk-legend{margin:4px 14px 0;font-size:11.5px}
.rk-side .rk-step{font-size:12.5px}
.rk-side .rk-chip{font-size:11.5px}
.rk-side .rk-steprow{flex-direction:column;align-items:stretch}
.rk-side .rk-steps{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.rk-side .rk-step{padding:5px 10px 5px 5px}
.rk-side .rk-sn{display:inline}
.rk-side .rk-steprow .rk-link{margin:0 0 0 auto}
.rk-tools{justify-content:flex-start;padding:0 16px 8px}
}
`;

const tools = `<div class="rk-tools">
  <span class="rk-seg" role="group" aria-label="Tách rời"><button type="button" class="rk-tach" data-tach aria-pressed="false">Tách rời</button></span>
  <span class="rk-seg" role="group" aria-label="Xoay hình"><button type="button" data-xoay="-1" aria-label="Xoay sang trái">⟲</button><span class="rk-goc">Kéo hình để xoay</span><button type="button" data-xoay="1" aria-label="Xoay sang phải">⟳</button><button type="button" data-goc0 aria-label="Về góc nhìn ban đầu">Góc đầu</button></span>
  <span class="rk-seg" role="group" aria-label="Chế độ chạy"><button type="button" data-mode="tay" aria-pressed="true">Tự bấm</button><button type="button" data-mode="tu" aria-pressed="false">Tự chạy</button></span>
  <span class="rk-seg" role="group" aria-label="Đoán trước"><button type="button" data-doan="1" aria-pressed="true">Đoán trước</button><button type="button" data-doan="0" aria-pressed="false">Xem luôn</button></span>
</div>`;

// thanh bước dính ở đáy màn hình: bấm bước mà vẫn thấy hình chạy, không phải cuộn xuống rồi cuộn lên
const ui = `
<div class="rk-ui">
  <div class="rk-ask" data-ask hidden><p data-q></p><div class="rk-row" data-opts></div><div class="rk-ket" data-ket></div></div>
  <div class="rk-hint"><span data-hint>Bấm bước 1. Mọi thứ đang tắt, cửa đang khóa.</span> <span class="rk-badge" data-speed hidden></span></div>
  <div class="rk-row rk-steprow">
    <div class="rk-steps">${BUOC.map((b, i) => `<button type="button" class="rk-step" data-step="${i}" title="Bước ${i + 1}: ${b.ten}"><span class="rk-num">${i + 1}</span><span class="rk-sn">${b.ten}</span></button>`).join("")}</div>
    <button type="button" class="rk-link" data-lai>Làm lại</button>
  </div>
  <div class="rk-chips" data-chips></div>
</div>`;

const key = (c, label, dash = "") =>
  `<span class="rk-key"><svg viewBox="0 0 22 8" aria-hidden="true"><path d="M2 4h18" stroke="${theme === "dark" ? mix(c, "#000000", 0.55) : mix(c, "#000000", 0.45)}" stroke-width="5"/><path d="M2 4h18" stroke="${c}" stroke-width="3"${dash}/></svg>${label}</span>`;
const keysHtml = `<span class="rk-keys">${key(WC.c12, "Dây 12 V (đỏ)")}${key(WC.c5, "Dây 5 V (cam)")}${key(WC.csig, "Tín hiệu chân 26 (xanh lá)")}${key(WC.cg, "Dây GND, đường về (xám)")}<span class="rk-key"><svg viewBox="0 0 22 8" aria-hidden="true"><path d="M2 4h18" stroke="${WC.c12}" stroke-width="3"/><path d="M2 4h18" stroke="#fff" stroke-width="1.4" stroke-dasharray="2 4"/></svg>Chấm chạy = đang có dòng</span><span class="rk-key"><svg viewBox="0 0 22 8" aria-hidden="true"><rect x="5" y="0.5" width="12" height="7" rx="2" fill="${theme === "dark" ? "#3a3110" : "#fff3cf"}" stroke="${theme === "dark" ? "#ffd84a" : "#d08a00"}"/></svg>Phát sáng vàng = món đang làm việc</span></span>`;

const MODEL_SRC = readFileSync(join(HERE, "model.mjs"), "utf8").replace(
  /^export /gm,
  "",
);
const SORT_SRC = readFileSync(join(HERE, "sort.mjs"), "utf8").replace(
  /^export /gm,
  "",
);
const VIEW_SRC = readFileSync(join(HERE, "view.mjs"), "utf8")
  .replace(/^import .*$/gm, "")
  .replace(/^export /gm, "");
// scene.mjs bọc trong một hàm để tên bên trong không đụng tên của live.js
const SCENE_SRC = `const SC = (() => {
${readFileSync(join(HERE, "scene.mjs"), "utf8").replace(/^export /gm, "")}
return { ${Object.keys(sc).join(", ")} };
})();
const K = { ${Object.keys(k).join(", ")} };`;
const LIVE_SRC = readFileSync(join(HERE, "live.js"), "utf8");
const wiresRt = Object.fromEntries(
  sc.WIRES.map((w) => [w.id, { pts: sc.wirePts(w), ea: w.ea, eb: w.eb }]),
);
const DATA = {
  az0: AZ0,
  ZP: sc.ZP,
  ARM: sc.ARM,
  SPRING: sc.SPRING,
  BOLT: sc.BOLT,
  names: NAMES,
  bench: {
    W: BW,
    H: BH,
    off: sc.OFF_BENCH,
    stagger: sc.STAGGER_BENCH,
    labels: sc.LABELS_BENCH,
    wires: wiresRt,
    cfg: benchSt.cfg,
  },
  zoom: {
    W: ZW,
    H: ZH,
    off: sc.OFF_ZOOM,
    stagger: sc.STAGGER_ZOOM,
    labels: sc.LABELS_ZOOM,
    wires: {},
    cfg: zoomSt.cfg,
  },
};
const live = `
${MODEL_SRC}
${SORT_SRC}
${SCENE_SRC}
${VIEW_SRC}
const HOI = ${JSON.stringify(HOI)};
const GOI_Y = ${JSON.stringify(GOI_Y)};
const DATA = ${JSON.stringify(DATA)};
${LIVE_SRC}
`;

const body = k.plateHtml({
  fig: "Hình 1",
  title: "Relay mở chốt cửa",
  hint: "Kéo để xoay · lăn chuột để phóng to · bấm từng bước",
  readout: "chân 26 0,0 V · cuộn 0 mA · chốt 0,0 A",
  caption: `Ý chính: chân 26 của ESP32 chỉ ra lệnh. Sức để mở cửa đến từ adapter ${SO.vNguon} V, đi qua công tắc trong relay. Số liệu: chân ${String(SO.vChan).replace(".", ",")} V; cuộn relay 5 V khoảng ${SO.iCuonMA} mA (theo tài liệu phần cứng của nhóm, chưa đo); chốt G51 ${String(SO.iChotA).replace(".", ",")} A; cửa mở ${SO.moGiay} s rồi tự khóa (firmware). Dòng vào chân 26 khoảng ${SO.iChanMA} mA là ước tính. Module relay vẽ to gấp đôi so với thật để nhìn được bên trong; vị trí linh kiện nhỏ trên module là minh họa. Màu dây theo chức năng, không nhất thiết trùng màu dây thật của nhóm.`,
  body: `<div class="rk-grid"><div class="rk-main">${tools}<div class="iso-stage" tabindex="0" aria-label="Bàn thử mạch relay khóa cửa. Kéo để xoay; lăn chuột hoặc phím + − để phóng to, Shift + kéo để dịch hình; phím mũi tên trái phải để xoay, lên xuống để nghiêng, phím T để tách rời."><div class="rk-views">${benchSvg}<div class="rk-tip" hidden></div><div class="rk-zbar" role="group" aria-label="Phóng to"><button type="button" data-z="0.7143" aria-label="Thu nhỏ">−</button><button type="button" data-z="0" data-zpct aria-label="Về cỡ gốc" title="Về cỡ gốc">100%</button><button type="button" data-z="1.4" aria-label="Phóng to">+</button></div><div class="rk-note" hidden></div><div class="rk-labs">${labHtml(sc.LABELS_BENCH)}</div></div>${legendHtml(sc.LABELS_BENCH)}</div></div><div class="rk-side"><div class="rk-zoom" tabindex="0" aria-label="Phóng to bên trong relay"><div class="rk-zoom-cap">Phóng to bên trong relay (cắt hở). Cần gạt mang tiếp điểm giữa COM, kẹp giữa NC ở trên và NO ở dưới. Cặp đang chạm nhau sáng vàng nhạt. Bấm “Tách rời” để nhấc vỏ và tách từng tầng.</div><div class="rk-views">${zoomSvg}<div class="rk-tip" hidden></div><div class="rk-zbar" role="group" aria-label="Phóng to"><button type="button" data-z="0.7143" aria-label="Thu nhỏ">−</button><button type="button" data-z="0" data-zpct aria-label="Về cỡ gốc" title="Về cỡ gốc">100%</button><button type="button" data-z="1.4" aria-label="Phóng to">+</button></div><div class="rk-note" hidden></div><div class="rk-labs">${labHtml(sc.LABELS_ZOOM)}</div></div>${legendHtml(sc.LABELS_ZOOM)}</div>${ui}</div></div>`,
});
const page = body.replace(
  /<figcaption class="iso-legend">/,
  `<figcaption class="iso-legend">${keysHtml}`,
);

const name =
  theme === "light" ? "relay-khoa-cua-light.html" : "relay-khoa-cua.html";
writeFileSync(
  join(HERE, name),
  k.pageHtml({
    title: "Relay mở chốt cửa",
    theme,
    body: `<style>${CSS}</style>${page}`,
    script: kitScript() + live,
    width: 1600,
  }),
);
// Bài kc-02b mở chính hình này trong app (nền tối, cùng màu app); chép để hai bản không lệch nhau.
if (theme === "dark") {
  const media = join(
    HERE,
    "../../../content/lessons/kc-02b-relay-chan-26-chi-ra-lenh/media",
  );
  mkdirSync(media, { recursive: true });
  copyFileSync(join(HERE, name), join(media, name));
}
console.log(
  "wrote",
  name,
  "| miếng bàn thử:",
  benchSt.first.pasm.length,
  "| miếng ô phóng to:",
  zoomSt.first.pasm.length,
  "| kiểm mô hình:",
  JSON.stringify(soDo(trangThai(5))),
  "| tốc độ bước 4:",
  tocDo(3),
  "| bước 6:",
  tocDo(5),
);
