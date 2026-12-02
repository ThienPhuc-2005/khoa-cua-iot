// Hình học của bàn thử relay khóa cửa. Đơn vị ≈ 1 mm, RIÊNG module relay vẽ to gấp đôi để nhìn được ruột.
// Mỗi món là một "miếng" có hộp bao [x0,y0,z0,x1,y1,z1] (không đâm vào nhau), một vật liệu (màu thật)
// và một cụm (asm) để tách rời. sort.mjs xếp thứ tự vẽ theo hộp, nên cùng một bộ miếng vẽ đúng ở mọi góc nhìn.

// ---------- bố cục (giữ nguyên bản 1) ----------
export const PLATE = { x: -170, y: -98, w: 290, d: 176, r: 10 };
export const PLATE_H = 8;
export const FOOT_H = 5;

const ADAPTER = { x: -162, y: -92, w: 60, d: 38, r: 5 };
const ADAPTER_H = 30;
const DCJ = { x: -94, y: -88, w: 16, d: 24, r: 2 };
const DCJ_H = 9;
const LM = { x: -152, y: -24, w: 44, d: 22, r: 1.5 };
const LM_Z = 4;
const ESP = { x: -162, y: 30, w: 56, d: 30, r: 1.5 };
const ESP_Z = 10;
const PIN_X0 = -155.5;
const PIN_STEP = 2.54;
const ROW_NEAR = 57.6;
const ROW_FAR = 32.4;
const D26 = 8;
const GNDI = 13;
const VINI = 14;
export const RM = { x: -82, y: -42, w: 100, d: 54, r: 2 };
export const RM_Z = 3;
const PCB_T = 1.6;
export const ZP = RM_Z + PCB_T;
export const CUBE = { x: -46, y: -34, w: 40, d: 36, r: 1 };
export const CUBE_H = 34;
const TB = { x: 2, y: -38, w: 14, d: 46, r: 1 };
const TB_H = 10;
const LATCH_PLATE = { x: 58, y: -14, w: 42, d: 62, r: 2 };
const LATCH = { x: 62, y: -10, w: 34, d: 54, r: 3 };
const LATCH_H = 26;
const GUIDE_Y = LATCH.y - 1.5;
export const BOLT = {
  x: 73,
  y: -26.8,
  w: 12,
  d: GUIDE_Y + 26.8,
  r: 1.5,
  z: 9,
  h: 12,
  travel: 12,
};
const STRIKE = { x: 56, y: -52, w: 46, d: 24, r: 1 };
const STRIKE_H = 44;
const LT = { x: 30, y: -8, w: 12, d: 28, r: 1 };
const LT_H = 9;

// bên trong relay (toạ độ thế giới, z tính từ mặt PCB relay)
export const COIL = [-28, -16];
export const ARM = { px: -41.5, y0: -23, y1: -9, len: 29.5, t: 2, pull: 6.4 }; // pz thêm theo ZC
export const SPRING = { x: -37, y: -16 };

// ---------- vật liệu: màu như ngoài đời ----------
export const MATS = {
  bench: "#5d6670", // bàn thử
  black: "#2a2c31", // nhựa đen
  label: "#e4dfd2", // nhãn giấy
  ruler: "#8c949e", // thước nhôm trên bàn
  pcbBlue: "#1f5bc0", // PCB xanh dương
  pcbBlack: "#222529", // PCB đen ESP32
  silver: "#b9bec6", // kim loại bạc
  steel: "#959ca6", // thép
  iron: "#6f757d", // sắt non
  gold: "#d8a930", // chân mạ vàng
  relay: "#2f7fe6", // vỏ relay xanh
  green: "#2ea25a", // cầu đấu xanh lá
  copper: "#c8743a", // dây đồng
  chip: "#1c1d20", // IC đen
  cap: "#2a3550", // tụ
  pot: "#2e62d6", // biến trở xanh
  yellow: "#e2b51e", // jumper
  beige: "#d6b98a", // điện trở
  led: "#6a2323", // LED đỏ khi tắt
  wood: "#8b5a2b", // gỗ khung cửa
};

export const WIRE_COLORS = {
  dark: {
    c12: "#ff5a5a",
    c5: "#ffa043",
    csig: "#4fd88c",
    cg: "#9a9ea6",
    ccab: "#55585f",
  },
  light: {
    c12: "#e0383e",
    c5: "#f07f22",
    csig: "#239a58",
    cg: "#3a3d44",
    ccab: "#2b2d32",
  },
};

// ---------- dây ----------
const pinPos = (row, i) => [
  PIN_X0 + i * PIN_STEP,
  row === "near" ? ROW_NEAR : ROW_FAR,
];
const T = {
  Ap: [DCJ.x + 8, DCJ.y + 7, DCJ_H + 1],
  Am: [DCJ.x + 8, DCJ.y + 17, DCJ_H + 1],
  LMin: [LM.x + 3, LM.y + 5, LM_Z + PCB_T],
  LMinm: [LM.x + 3, LM.y + 19, LM_Z + PCB_T],
  LMout: [LM.x + 41, LM.y + 20, LM_Z + PCB_T],
  LMoutm: [LM.x + 41, LM.y + 15, LM_Z + PCB_T],
  VCC: [RM.x + 5.5, RM.y + 16, ZP + 10.5],
  GND: [RM.x + 5.5, RM.y + 21.5, ZP + 10.5],
  IN: [RM.x + 5.5, RM.y + 27, ZP + 10.5],
  COM: [TB.x + 7, TB.y + 22, ZP + TB_H + 1],
  NO: [TB.x + 7, TB.y + 36, ZP + TB_H + 1],
  D26: [...pinPos("near", D26), ESP_Z + PCB_T + 1.5],
  EG: [...pinPos("near", GNDI), ESP_Z + PCB_T + 1.5],
  VIN: [...pinPos("near", VINI), ESP_Z + PCB_T + 1.5],
  Lp: [LT.x + 6, LT.y + 6, LT_H + 1],
  Lm: [LT.x + 6, LT.y + 20, LT_H + 1],
};
const FX = DCJ.x + DCJ.w + 3;
const TBX = TB.x + TB.w + 4;
const LTX = LT.x + LT.w + 4;
const LMX = LM.x + LM.w + 3;

// c: loại dây (c12 đỏ 12 V · c5 cam 5 V · csig xanh lá tín hiệu · cg xám/đen GND · ccab dây adapter)
// a/b: ốc ở hai đầu (null = đầu dây chui vào mặt bên của vật); ea/eb: cụm của hai đầu
export const WIRES = [
  {
    id: "ad",
    c: "ccab",
    ea: "adapter",
    eb: "adapter",
    floor: [
      [ADAPTER.x + ADAPTER.w + 3, -73, 5],
      [ADAPTER.x + ADAPTER.w + 6, -73, 0.4],
      [DCJ.x - 3, -76, 0.4],
      [DCJ.x, -76, 4],
    ],
  },
  {
    id: "p12",
    c: "c12",
    a: T.Ap,
    ea: "adapter",
    eb: "rmod",
    floor: [
      [FX, T.Ap[1]],
      [TBX + 2, T.Ap[1]],
      [TBX + 2, T.COM[1]],
    ],
    b: T.COM,
  },
  {
    id: "no",
    c: "c12",
    a: T.NO,
    ea: "rmod",
    eb: "latchT",
    floor: [
      [TBX, T.NO[1]],
      [TBX + 6, T.NO[1]],
      [TBX + 6, LT.y - 6],
      [LTX, LT.y - 6],
      [LTX, T.Lp[1]],
    ],
    b: T.Lp,
  },
  {
    id: "chotp",
    c: "c12",
    a: T.Lp,
    ea: "latchT",
    eb: "latch",
    floor: [
      [LTX, T.Lp[1] + 3],
      [LATCH.x, T.Lp[1] + 3, 0.4],
      [LATCH.x, T.Lp[1] + 3, 9],
    ],
  },
  {
    id: "chotm",
    c: "cg",
    a: T.Lm,
    ea: "latchT",
    eb: "latch",
    floor: [
      [LTX, T.Lm[1]],
      [LATCH.x, T.Lm[1], 0.4],
      [LATCH.x, T.Lm[1], 9],
    ],
  },
  {
    id: "ret",
    c: "cg",
    a: T.Lm,
    ea: "latchT",
    eb: "adapter",
    floor: [
      [LTX, T.Lm[1] + 4],
      [LTX + 4, T.Lm[1] + 4],
      [LTX + 4, 24],
      [TBX + 8, 24],
      [TBX + 8, T.Am[1]],
      [FX, T.Am[1]],
    ],
    b: T.Am,
  },
  {
    id: "lmin",
    c: "c12",
    a: T.Ap,
    ea: "adapter",
    eb: "lm",
    floor: [
      [FX, T.Ap[1] - 3],
      [FX - 6, T.Ap[1] - 3],
      [FX - 6, -60],
      [-100, -60],
      [-100, 4],
      [T.LMin[0], 4],
    ],
    b: T.LMin,
  },
  {
    id: "lminm",
    c: "cg",
    a: T.Am,
    ea: "adapter",
    eb: "lm",
    floor: [
      [FX, T.Am[1] + 3],
      [-97, T.Am[1] + 3],
      [-97, 7],
      [T.LMinm[0] + 4, 7],
    ],
    b: T.LMinm,
  },
  {
    id: "v5r",
    c: "c5",
    a: T.LMout,
    ea: "lm",
    eb: "rmod",
    floor: [
      [LMX, T.LMout[1]],
      [-98, T.LMout[1]],
      [-98, 18],
      [T.VCC[0] - 2, 18],
    ],
    b: T.VCC,
  },
  {
    id: "gr",
    c: "cg",
    a: T.LMoutm,
    ea: "lm",
    eb: "rmod",
    floor: [
      [LMX, T.LMoutm[1]],
      [-95, T.LMoutm[1]],
      [-95, 20],
      [T.GND[0], 20],
    ],
    b: T.GND,
  },
  {
    id: "sig",
    c: "csig",
    a: T.D26,
    ea: "esp",
    eb: "rmod",
    floor: [
      [T.D26[0], ROW_NEAR + 6],
      [T.D26[0], 72],
      [T.IN[0] + 2, 72],
      [T.IN[0] + 2, 22],
    ],
    b: T.IN,
  },
  {
    id: "v5e",
    c: "c5",
    a: T.LMout,
    ea: "lm",
    eb: "esp",
    floor: [
      [LMX, T.LMout[1] + 2.5],
      [-103, T.LMout[1] + 2.5],
      [-103, 66],
      [T.VIN[0], 66],
    ],
    b: T.VIN,
  },
  {
    id: "ge",
    c: "cg",
    a: T.LMoutm,
    ea: "lm",
    eb: "esp",
    floor: [
      [LMX, T.LMoutm[1] - 2.5],
      [-100.5, T.LMoutm[1] - 2.5],
      [-100.5, 68],
      [T.EG[0], 68],
    ],
    b: T.EG,
  },
];
const p3 = (p) => (p.length === 3 ? p : [p[0], p[1], 0.4]);
export const wirePts = (w) => w.floor.map(p3);

// ---------- tách rời: hướng bay của từng cụm (đơn vị thế giới) ----------
export const OFF_BENCH = {
  adapter: [-34, -46, 34],
  lm: [-58, -4, 24],
  esp: [-44, 48, 16],
  rmod: [6, 0, 12],
  rshell: [6, 0, 66],
  latchT: [6, 52, 10],
  latch: [58, 24, 14],
  strike: [58, -48, 10],
};
// thứ tự bay: cái ở ngoài đi trước
export const STAGGER_BENCH = [
  "strike",
  "latch",
  "rshell",
  "latchT",
  "adapter",
  "esp",
  "lm",
  "rmod",
];
export const OFF_ZOOM = {
  base: [0, 0, 0],
  arm: [0, 0, 18],
  nc: [0, 0, 36],
  shell: [0, 0, 74],
};
export const STAGGER_ZOOM = ["shell", "nc", "arm", "base"];

// nhãn trên hình: số + tên ngắn, gắn vào một điểm trên món đồ
export const LABELS_BENCH = [
  {
    n: 1,
    asm: "adapter",
    at: [ADAPTER.x + 52, ADAPTER.y + 32, ADAPTER_H],
    ten: "Adapter 12 V",
  },
  {
    n: 2,
    asm: "lm",
    at: [LM.x + 12, LM.y + 13, LM_Z + PCB_T + 7],
    ten: "Hạ áp LM2596",
  },
  {
    n: 3,
    asm: "esp",
    at: [ESP.x + 50, ESP.y + 3, ESP_Z + PCB_T],
    ten: "ESP32",
  },
  { n: 4, asm: "rmod", at: [RM.x + 10, RM.y + 50, ZP], ten: "Module relay" },
  {
    n: 5,
    asm: "rshell",
    at: [CUBE.x + 1, CUBE.y + 18, ZP + CUBE_H],
    ten: "Relay (cắt hở)",
    tenApart: "Vỏ relay",
  },
  {
    n: 6,
    asm: "latchT",
    at: [LT.x + 6, LT.y + 14, LT_H + 3],
    ten: "Cầu đấu + diode",
  },
  {
    n: 7,
    asm: "latch",
    at: [LATCH.x + 17, LATCH.y + 30, 2 + LATCH_H],
    ten: "Chốt điện G51",
  },
  {
    n: 8,
    asm: "strike",
    at: [STRIKE.x + 30, STRIKE.y + 12, STRIKE_H],
    ten: "Khung cửa",
  },
  {
    n: 9,
    asm: "rmod",
    at: [COIL[0], COIL[1], ZP + 25.5],
    ten: "Ruột relay",
    apart: true,
  },
];
export const LABELS_ZOOM = [
  {
    n: 1,
    asm: "base",
    role: "coil",
    at: [COIL[0] + 6, COIL[1] + 7, 14],
    ten: "Cuộn dây",
  },
  { n: 2, asm: "arm", role: "arm", at: [-27, -16, 29], ten: "Cần gạt (COM)" },
  {
    n: 3,
    asm: "nc",
    role: "nc",
    at: [-12.5, -15.5, 31.8],
    ten: "NC thường đóng",
  },
  {
    n: 4,
    asm: "base",
    role: "no",
    at: [-12.5, -14, 22.7],
    ten: "NO thường mở",
  },
  {
    n: 5,
    asm: "arm",
    role: "spring",
    at: [SPRING.x, SPRING.y, 34.4],
    ten: "Lò xo",
  },
  { n: 6, asm: "shell", at: [CUBE.x + 1, CUBE.y + 18, CUBE_H], ten: "Vỏ nhựa" },
];

// ---------- dựng các miếng cho một góc nhìn ----------
export function makeCtx(k, P) {
  const pieces = [];
  const box = (plan, z, h) => [
    plan.x,
    plan.y,
    z,
    plan.x + plan.w,
    plan.y + plan.d,
    z + h,
  ];
  const S = (
    plan,
    z,
    h,
    { tone = "mid", steps = 3, bevel = 0, crease } = {},
  ) => ({
    box: box(plan, z, h),
    svg: k.solidSvg(k.slabOf(plan, z, h, P, steps, bevel), { tone, crease }),
  });
  const C = (x, y, r, z, h, { tone = "mid", steps = 24 } = {}) => ({
    box: [x - r, y - r, z, x + r, y + r, z + h],
    svg: k.solidSvg(k.cylinder(x, y, r, z, h, P, steps), { tone }),
  });
  const L = (d, tone = "lo", extra = {}) => k.lineSvg(d, { tone, ...extra });
  const at = (p) => k.iso(p, P);
  // add(cụm, vai trò, vật liệu, [hình…], phần vẽ thêm)
  const add = (asm, role, mat, gs, extra = "", attrs = "") => {
    const list = Array.isArray(gs) ? gs : [gs];
    const b = list.reduce(
      (u, g) => [
        Math.min(u[0], g.box[0]),
        Math.min(u[1], g.box[1]),
        Math.min(u[2], g.box[2]),
        Math.max(u[3], g.box[3]),
        Math.max(u[4], g.box[4]),
        Math.max(u[5], g.box[5]),
      ],
      [1e9, 1e9, 1e9, -1e9, -1e9, -1e9],
    );
    pieces.push({
      asm,
      role,
      mat,
      box: b,
      svg: list.map((g) => g.svg).join("") + extra,
      attrs,
    });
  };
  const dyn = (asm, role, mat, b, name) =>
    pieces.push({
      asm,
      role,
      mat,
      box: b,
      svg: "",
      attrs: ` data-dyn="${name}"`,
    });
  // chữ in trên mặt trên, luôn đọc xuôi từ trái sang phải ở mọi góc nhìn
  const topText = (cx, cy, z, text, size, tone = "hi") => {
    const dirs = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    const o = at([cx, cy, z]);
    const sv = (d) => {
      const q = at([cx + d[0], cy + d[1], z]);
      return [q[0] - o[0], q[1] - o[1]];
    };
    const best = dirs.reduce((a, d) => (sv(d)[0] > sv(a)[0] ? d : a));
    const u = sv(best);
    const v = sv([-best[1], best[0]]);
    const ox = o[0] + v[0] * size * 0.35;
    const oy = o[1] + v[1] * size * 0.35;
    const f = (n) => Math.round(n * 1000) / 1000;
    return k.faceTextSvg(
      `matrix(${f(u[0])} ${f(u[1])} ${f(v[0])} ${f(v[1])} ${f(ox)} ${f(oy)})`,
      text,
      { size, tone, anchor: "middle" },
    );
  };
  return { k, P, pieces, S, C, L, at, add, dyn, topText };
}

// bàn thử: lớp tĩnh vẽ đầu tiên (mọi thứ đặt trên nó)
export function plateSvg(k, P) {
  const { S, C, L, at } = makeCtx(k, P);
  const out = [
    `<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`,
  ];
  const feet = k
    .corners(PLATE, 22)
    .sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [x, y] of feet) {
    out.push(
      `<g class="m-black">${C(x, y, 7, -PLATE_H - FOOT_H, 1.6, { steps: 28 }).svg}${C(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, { steps: 28 }).svg}</g>`,
    );
  }
  const strip = { x: -120, y: PLATE.y + PLATE.d - 13, w: 200, d: 6, r: 1 };
  const ticks = k.topTicks(
    strip.x + 4,
    strip.x + strip.w - 4,
    5,
    5,
    strip.y + 0.8,
    0.6,
    [1.8, 3.4],
    P,
  );
  const screws = k.corners(PLATE, 10);
  out.push(
    `<g class="m-bench">${S(PLATE, -PLATE_H, PLATE_H, { steps: 8, bevel: 1.6 }).svg}${L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), "lo")}${L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), "lo")}${k.dotsSvg(
      screws.map(([x, y]) => at([x, y, 0])),
      { size: 0.5 },
    )}</g>`,
    // đường chuẩn in trên thước: các vạch chia mọc ra từ nó, nên ở cỡ phóng to vạch không lơ lửng
    `<g class="m-ruler">${S(strip, 0, 0.6, { crease: "none" }).svg}${L(k.lineOnTop([strip.x + 4, strip.y + 0.8], [strip.x + strip.w - 4, strip.y + 0.8], 0.6, P), "mid", { free: true })}${L(ticks.minor, "mid", { free: "end" })}${L(ticks.major, "hi", { free: "end" })}</g>`,
  );
  return out.join("");
}

// relay cắt hở: dùng chung cho bàn thử và ô phóng to. tier: tên cụm cho từng tầng.
export function relayPieces(c, ZC, tier, V) {
  const { k, P, S, C, L, add, dyn } = c;
  const cu = CUBE;
  add(tier.base, "relay", "m-relay", S(cu, ZC, 1.2));
  add(
    tier.base,
    "yoke",
    "m-iron",
    S({ x: -43, y: -24, w: 3, d: 16, r: 0.3 }, ZC + 1.2, 27.8, { steps: 2 }),
  );
  add(
    tier.base,
    "yoke",
    "m-iron",
    S({ x: -43, y: -18, w: 1.4, d: 4, r: 0.2 }, ZC + 29, 4, { steps: 2 }),
  );
  const [x, y] = COIL;
  add(tier.base, "coil", "m-black", C(x, y, 11, ZC + 1.2, 2, { steps: 32 }));
  const turns = Array.from({ length: 11 }, (_, i) =>
    k.sideArc(x, y, 9, ZC + 4.6 + i * 1.6, P, 28),
  ).join("");
  add(
    tier.base,
    "coil",
    "m-copper",
    C(x, y, 9, ZC + 3.2, 18.8, { steps: 32 }),
    L(turns, "lo", { className: "rk-turns" }),
    " data-coil",
  );
  add(tier.base, "coil", "m-black", C(x, y, 11, ZC + 22, 2, { steps: 32 }));
  add(
    tier.base,
    "coil",
    "m-iron",
    C(x, y, 4, ZC + 24, 1.5, { tone: "hi", steps: 20 }),
  );
  add(
    tier.base,
    "no",
    "m-steel",
    S({ x: -10, y: -12, w: 2.5, d: 4, r: 0.3 }, ZC + 1.2, 21.5, { steps: 2 }),
  );
  add(
    tier.base,
    "no",
    "m-silver",
    S({ x: -17, y: -20, w: 9.5, d: 8, r: 0.6 }, ZC + 20.9, 1.8, {
      tone: "hi",
      steps: 2,
    }),
    "",
    " data-no",
  );
  add(
    tier.nc,
    "nc",
    "m-steel",
    S({ x: -10, y: -24, w: 2.5, d: 4, r: 0.3 }, ZC + 1.2, 30.8, { steps: 2 }),
  );
  add(
    tier.nc,
    "nc",
    "m-silver",
    S({ x: -17, y: -20, w: 9.5, d: 9, r: 0.6 }, ZC + 30, 1.8, {
      tone: "hi",
      steps: 2,
    }),
    "",
    " data-nc",
  );
  // cần gạt và lò xo: vẽ lại mỗi khung trong trang
  dyn(
    tier.arm,
    "arm",
    "m-steel",
    [-40, -23, ZC + 25.5, -12, -9, ZC + 29],
    "arm",
  );
  dyn(
    tier.arm,
    "arm",
    "m-silver",
    [-16, -17.5, ZC + 29, -13, -14.5, ZC + 30],
    "rivet",
  );
  dyn(
    tier.arm,
    "spring",
    "m-steel",
    [
      SPRING.x - 1.6,
      SPRING.y - 1.6,
      ZC + 29,
      SPRING.x + 1.6,
      SPRING.y + 1.6,
      ZC + 33,
    ],
    "spring",
  );
  add(
    tier.arm,
    "spring",
    "m-steel",
    S({ x: -43, y: -18, w: 8.5, d: 4, r: 0.3 }, ZC + 33, 1.4, { steps: 2 }),
  );
  // vỏ: vách phía sau (quay lưng với người xem) cao hết cỡ, vách phía trước cắt thấp còn gờ
  const t = 1.4;
  const walls = [
    { plan: { x: cu.x, y: cu.y, w: t, d: cu.d, r: 0.3 }, n: [-1, 0] },
    { plan: { x: cu.x + cu.w - t, y: cu.y, w: t, d: cu.d, r: 0.3 }, n: [1, 0] },
    {
      plan: { x: cu.x + t, y: cu.y, w: cu.w - 2 * t, d: t, r: 0.3 },
      n: [0, -1],
    },
    {
      plan: { x: cu.x + t, y: cu.y + cu.d - t, w: cu.w - 2 * t, d: t, r: 0.3 },
      n: [0, 1],
    },
  ];
  for (const w of walls) {
    const back = w.n[0] * V[0] + w.n[1] * V[1] < 0;
    add(
      tier.shell,
      "shell",
      "m-relay",
      S(w.plan, ZC + 1.2, back ? CUBE_H - 1.2 : 5, { steps: 2 }),
    );
  }
}

export function benchPieces(k, P, V) {
  const c = makeCtx(k, P);
  const { S, C, L, at, add, dyn, topText } = c;

  // adapter + giắc DC
  for (const i of [0, 1])
    add(
      "adapter",
      "adapter",
      "m-silver",
      S(
        { x: ADAPTER.x - 7, y: ADAPTER.y + 12 + i * 14, w: 7, d: 2, r: 0.4 },
        10,
        8,
        { tone: "hi", steps: 2 },
      ),
    );
  add(
    "adapter",
    "adapter",
    "m-black",
    S(ADAPTER, 0, ADAPTER_H, { steps: 6, bevel: 1.2 }),
    L(k.planOutline(k.insetPlan(ADAPTER, 3), ADAPTER_H, P, 6), "lo"),
  );
  const lab = { x: ADAPTER.x + 8, y: ADAPTER.y + 7, w: 40, d: 24, r: 1.5 };
  add(
    "adapter",
    "adapter",
    "m-label",
    S(lab, ADAPTER_H, 0.6, { crease: "none" }),
    topText(lab.x + lab.w / 2, lab.y + lab.d / 2, ADAPTER_H + 0.6, "12V 2A", 7),
  );
  add(
    "adapter",
    "adapter",
    "m-black",
    S({ x: ADAPTER.x + ADAPTER.w, y: -75, w: 3, d: 4, r: 0.6 }, 3, 4, {
      steps: 2,
    }),
  );
  add("adapter", "dcjack", "m-black", S(DCJ, 0, DCJ_H, { bevel: 0.5 }));
  for (const yy of [DCJ.y + 7, DCJ.y + 17])
    add(
      "adapter",
      "dcjack",
      "m-silver",
      C(DCJ.x + 8, yy, 3, DCJ_H, 1, { tone: "hi", steps: 18 }),
      L(k.lineOnTop([DCJ.x + 5, yy], [DCJ.x + 11, yy], DCJ_H + 1, P), "mid"),
    );

  // LM2596
  for (const [x, y] of k.corners(LM, 3))
    add("lm", "lm", "m-gold", C(x, y, 1.4, 0, LM_Z, { steps: 12 }));
  const zl = LM_Z + PCB_T;
  add(
    "lm",
    "lm",
    "m-pcbBlue",
    S(LM, LM_Z, PCB_T),
    k.dotsSvg(
      [
        [LM.x + 3, LM.y + 5],
        [LM.x + 3, LM.y + 19],
        [LM.x + 41, LM.y + 15],
        [LM.x + 41, LM.y + 20],
      ].map(([x, y]) => at([x, y, zl])),
      { size: 0.8, tone: "hi" },
    ),
  );
  add(
    "lm",
    "lm",
    "m-chip",
    S({ x: LM.x + 19, y: LM.y + 2, w: 7, d: 6, r: 0.5 }, zl, 3.5, { steps: 2 }),
  );
  add(
    "lm",
    "lm",
    "m-chip",
    C(LM.x + 12, LM.y + 13, 6.5, zl, 7, { steps: 28 }),
    L(k.ring(LM.x + 12, LM.y + 13, 3, zl + 7, P, 20), "mid"),
  );
  for (const [x, y] of [
    [LM.x + 31, LM.y + 8],
    [LM.x + 31, LM.y + 17],
  ])
    add(
      "lm",
      "lm",
      "m-cap",
      C(x, y, 3.6, zl, 10),
      L(k.sideArc(x, y, 3.6, zl + 8, P, 20), "mid"),
    );
  add(
    "lm",
    "lm",
    "m-pot",
    S({ x: LM.x + 37, y: LM.y + 2, w: 5, d: 9, r: 0.6 }, zl, 9, { steps: 2 }),
  );
  add(
    "lm",
    "lm",
    "m-gold",
    C(LM.x + 39.5, LM.y + 4, 1.4, zl + 9, 0.6, { tone: "hi", steps: 12 }),
  );

  // ESP32
  for (const yy of [ROW_FAR, ROW_NEAR])
    add(
      "esp",
      "esp",
      "m-black",
      S(
        {
          x: PIN_X0 - 1.4,
          y: yy - 1.4,
          w: 14 * PIN_STEP + 2.8,
          d: 2.8,
          r: 0.3,
        },
        0,
        ESP_Z,
        { steps: 2 },
      ),
    );
  add("esp", "esp", "m-pcbBlack", S(ESP, ESP_Z, PCB_T, { bevel: 0.4 }));
  const ze = ESP_Z + PCB_T;
  add(
    "esp",
    "esp",
    "m-gold",
    S({ x: ESP.x + 3, y: ESP.y + 5, w: 8, d: 20, r: 0.4 }, ze, 0.3, {
      steps: 2,
      crease: "none",
    }),
  );
  const can = { x: ESP.x + 11, y: ESP.y + 4, w: 18, d: 22, r: 0.8 };
  add(
    "esp",
    "esp",
    "m-silver",
    S(can, ze, 3, { tone: "hi", bevel: 0.5 }),
    L(k.planOutline(k.insetPlan(can, 2), ze + 3, P, 3), "mid") +
      topText(can.x + can.w / 2, can.y + can.d / 2, ze + 3, "ESP32", 4.2),
  );
  add(
    "esp",
    "esp",
    "m-silver",
    S({ x: ESP.x + ESP.w - 6, y: ESP.y + 10.5, w: 7, d: 9, r: 0.6 }, ze, 3.2, {
      tone: "hi",
      steps: 2,
    }),
  );
  for (const yy of [ESP.y + 6, ESP.y + 24])
    add(
      "esp",
      "esp",
      "m-chip",
      S({ x: ESP.x + ESP.w - 13, y: yy - 2, w: 4, d: 4, r: 0.4 }, ze, 1.6, {
        steps: 2,
      }),
    );
  add(
    "esp",
    "esp",
    "m-chip",
    S({ x: ESP.x + 35, y: ESP.y + 11, w: 6, d: 8, r: 0.4 }, ze, 1.2, {
      steps: 2,
    }),
  );
  for (const row of ["far", "near"]) {
    const pins = Array.from({ length: 15 }, (_, i) => pinPos(row, i)).map(
      ([x, y], i) => ({ x, y, i }),
    );
    pins.sort(
      (a, b) => k.depthOf([a.x, a.y, 0], P) - k.depthOf([b.x, b.y, 0], P),
    );
    const svg = pins.map((p) => {
      const s = S(
        { x: p.x - 0.7, y: p.y - 0.7, w: 1.4, d: 1.4, r: 0.2 },
        ze,
        1.5,
        { tone: "hi", steps: 2 },
      ).svg;
      return row === "near" && p.i === D26 ? `<g data-pin26>${s}</g>` : s;
    });
    const yy = row === "near" ? ROW_NEAR : ROW_FAR;
    add("esp", "esp", "m-gold", {
      box: [
        PIN_X0 - 0.7,
        yy - 0.7,
        ze,
        PIN_X0 + 14 * PIN_STEP + 0.7,
        yy + 0.7,
        ze + 1.5,
      ],
      svg: svg.join(""),
    });
  }

  // module relay
  for (const [x, y] of k.corners(RM, 4))
    add("rmod", "rmod", "m-gold", C(x, y, 2, 0, RM_Z, { steps: 14 }));
  add(
    "rmod",
    "rmod",
    "m-pcbBlue",
    S(RM, RM_Z, PCB_T, { bevel: 0.4 }),
    L(
      k.ring(RM.x + 4, RM.y + 4, 2.4, ZP, P, 14) +
        k.ring(RM.x + RM.w - 4, RM.y + 4, 2.4, ZP, P, 14),
      "hi",
    ),
  );
  add(
    "rmod",
    "rmod",
    "m-black",
    S({ x: RM.x + 3, y: RM.y + 13, w: 5, d: 17, r: 0.4 }, ZP, 2.5, {
      steps: 2,
    }),
  );
  for (const [i, yy] of [RM.y + 16, RM.y + 21.5, RM.y + 27].entries())
    add(
      "rmod",
      "rmod",
      "m-gold",
      C(RM.x + 5.5, yy, 0.7, ZP + 2.5, 8, { tone: "hi", steps: 10 }),
      "",
      ` data-header="${["vcc", "gnd", "in"][i]}"`,
    );
  add(
    "rmod",
    "rmod",
    "m-black",
    S({ x: RM.x + 14, y: RM.y + 4, w: 8, d: 3, r: 0.3 }, ZP, 2.5, { steps: 2 }),
  );
  add(
    "rmod",
    "rmod",
    "m-yellow",
    S({ x: RM.x + 14.4, y: RM.y + 4.2, w: 5, d: 2.6, r: 0.4 }, ZP + 2.5, 4, {
      steps: 2,
    }),
  );
  add(
    "rmod",
    "rmod",
    "m-chip",
    S({ x: RM.x + 17, y: RM.y + 13, w: 10, d: 8, r: 0.5 }, ZP, 4, { steps: 2 }),
    k.dotsSvg(
      [
        [RM.x + 18.5, RM.y + 14.5],
        [RM.x + 25.5, RM.y + 14.5],
      ].map(([x, y]) => at([x, y, ZP + 4])),
      { size: 0.45, tone: "hi" },
    ),
  );
  for (const yy of [RM.y + 25, RM.y + 31])
    add(
      "rmod",
      "rmod",
      "m-beige",
      S({ x: RM.x + 17, y: yy, w: 9, d: 3, r: 1.2 }, ZP, 2.6),
    );
  add(
    "rmod",
    "rmod",
    "m-chip",
    C(RM.x + 22, RM.y + 40, 2.6, ZP, 5, { steps: 16 }),
  );
  add(
    "rmod",
    "rmod",
    "m-chip",
    S({ x: RM.x + 14, y: RM.y + 46, w: 10, d: 3, r: 1.2 }, ZP, 3),
  );
  add(
    "rmod",
    "led",
    "m-led",
    C(RM.x + 8, RM.y + 42, 1.8, ZP, 2.6, { tone: "hi", steps: 14 }),
    "",
    " data-led",
  );
  add(
    "rmod",
    "rmod",
    "m-green",
    S(TB, ZP, TB_H, { bevel: 0.6 }),
    L(k.sideSeam(TB, ZP + 4, P, 3), "lo"),
  );
  for (const [yy, id] of [
    [TB.y + 8, "nc"],
    [TB.y + 22, "com"],
    [TB.y + 36, "no"],
  ]) {
    add(
      "rmod",
      "rmod",
      "m-silver",
      C(TB.x + 7, yy, 3.4, ZP + TB_H, 1, { tone: "hi", steps: 20 }),
      L(
        k.lineOnTop(
          // rãnh vít chạy hết đường kính để hai đầu luôn chạm vành ở mọi góc xoay
          [TB.x + 7 - 2.92, yy - 1.75],
          [TB.x + 7 + 2.92, yy + 1.75],
          ZP + TB_H + 1,
          P,
        ),
        "mid",
      ),
      ` data-screw="${id}"`,
    );
  }
  relayPieces(
    c,
    ZP,
    { base: "rmod", arm: "rmod", nc: "rmod", shell: "rshell" },
    V,
  );

  // cầu đấu chốt + diode
  add("latchT", "latchT", "m-green", S(LT, 0, LT_H, { bevel: 0.4 }));
  for (const yy of [LT.y + 6, LT.y + 20])
    add(
      "latchT",
      "latchT",
      "m-silver",
      C(LT.x + 6, yy, 2.8, LT_H, 1, { tone: "hi", steps: 18 }),
      L(
        k.lineOnTop([LT.x + 6 - 2.33, yy - 1.55], [LT.x + 6 + 2.33, yy + 1.55], LT_H + 1, P),
        "mid",
      ),
    );
  add(
    "latchT",
    "latchT",
    "m-silver",
    S({ x: LT.x + 4, y: LT.y + 9, w: 4, d: 1.6, r: 0.6 }, LT_H, 3.6, {
      tone: "hi",
      steps: 2,
    }),
  );
  add(
    "latchT",
    "latchT",
    "m-chip",
    S({ x: LT.x + 4, y: LT.y + 10.6, w: 4, d: 6.4, r: 1.2 }, LT_H, 3.6),
  );

  // chốt G51
  const screwsL = k.corners(LATCH_PLATE, 4);
  add(
    "latch",
    "latch",
    "m-silver",
    S(LATCH_PLATE, 0, 2, { bevel: 0.4 }),
    L(screwsL.map(([x, y]) => k.ring(x, y, 1.8, 2, P, 14)).join(""), "mid") +
      k.dotsSvg(
        screwsL.map(([x, y]) => at([x, y, 2])),
        { size: 0.5, tone: "hi" },
      ),
  );
  add(
    "latch",
    "latch",
    "m-steel",
    S(LATCH, 2, LATCH_H, { tone: "hi", steps: 4, bevel: 1 }),
    L(k.sideSeam(LATCH, 2 + LATCH_H - 5, P, 4), "lo") +
      L(k.planOutline(k.insetPlan(LATCH, 5), 2 + LATCH_H, P, 4), "lo") +
      k.dotsSvg(
        [
          at([LATCH.x + 8, LATCH.y + 8, 2 + LATCH_H]),
          at([LATCH.x + LATCH.w - 8, LATCH.y + LATCH.d - 8, 2 + LATCH_H]),
        ],
        { size: 0.5, tone: "hi" },
      ),
  );
  add(
    "latch",
    "latch",
    "m-steel",
    S(
      { x: BOLT.x - 2, y: GUIDE_Y, w: BOLT.w + 4, d: 1.5, r: 0.4 },
      BOLT.z - 2,
      BOLT.h + 4,
      { steps: 2 },
    ),
  );
  dyn(
    "latch",
    "bolt",
    "m-silver",
    [BOLT.x, BOLT.y, BOLT.z, BOLT.x + BOLT.w, BOLT.y + BOLT.d, BOLT.z + BOLT.h],
    "bolt",
  );

  // khung cửa gỗ + tấm đón lưỡi chốt
  const grain = [1, 2, 3, 4]
    .map((i) =>
      k.lineOnTop(
        [STRIKE.x + i * 9, STRIKE.y],
        [STRIKE.x + i * 9 + 1.5, STRIKE.y + STRIKE.d],
        STRIKE_H,
        P,
      ),
    )
    .join("");
  add(
    "strike",
    "strike",
    "m-wood",
    S(STRIKE, 0, STRIKE_H, { bevel: 0.6 }),
    L(grain, "lo"),
  );
  const plateY = STRIKE.y + STRIKE.d;
  add(
    "strike",
    "strike",
    "m-silver",
    S(
      { x: BOLT.x - 7, y: plateY, w: BOLT.w + 14, d: 1.2, r: 0.3 },
      BOLT.z - 6,
      BOLT.h + 12,
      { tone: "hi", steps: 2 },
    ),
    k.dotsSvg(
      [
        at([BOLT.x - 4, plateY + 1.2, BOLT.z - 3]),
        at([BOLT.x + BOLT.w + 4, plateY + 1.2, BOLT.z + BOLT.h + 3]),
      ],
      { size: 0.5, tone: "hi" },
    ),
  );

  // đoạn dây dựng đứng lên ốc + đoạn ngang vào ốc: đi cùng món chứa ốc
  for (const w of WIRES) {
    for (const [term, fp, asm] of [
      [w.a, w.floor[0], w.ea],
      [w.b, w.floor[w.floor.length - 1], w.eb],
    ]) {
      if (!term) continue;
      const f = p3(fp);
      const top = [f[0], f[1], term[2]];
      const vtx = [at(f), at(top)];
      const htx = [at(top), at(term)];
      c.pieces.push({
        asm,
        role: "wire",
        wire: w,
        box: [f[0] - 0.4, f[1] - 0.4, f[2], f[0] + 0.4, f[1] + 0.4, term[2]],
        svg: wireMark(k, vtx, w, false),
        attrs: "",
      });
      c.pieces.push({
        asm,
        role: "wire",
        wire: w,
        box: [
          Math.min(f[0], term[0]) - 0.3,
          Math.min(f[1], term[1]) - 0.3,
          term[2],
          Math.max(f[0], term[0]) + 0.3,
          Math.max(f[1], term[1]) + 0.3,
          term[2] + 0.3,
        ],
        svg: wireMark(k, htx, w, true),
        attrs: "",
      });
    }
  }
  return c.pieces;
}

// một đoạn dây: vỏ tối + lõi màu + lớp sáng khi có điện + lớp chấm chạy khi có dòng
export function wireMark(k, pts, w, endDot) {
  const d = k.pathOf(pts);
  const e = pts[pts.length - 1];
  const dot = endDot
    ? `<circle class="rk-wd" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="1.5"/>`
    : "";
  return `<g class="rk-w ${w.c}" data-w="${w.id}"><path class="rk-wg" d="${d}"/><path class="rk-wc" d="${d}"/><path class="rk-wk" d="${d}"/><path class="rk-wf" d="${d}"/>${dot}</g>`;
}

export function zoomPieces(k, P, V) {
  const c = makeCtx(k, P);
  relayPieces(c, ZP, { base: "base", arm: "arm", nc: "nc", shell: "shell" }, V);
  return c.pieces;
}
export const ZB = {
  x: CUBE.x - 8,
  y: CUBE.y - 8,
  w: CUBE.w + 16,
  d: CUBE.d + 16,
  r: 2,
};

// bóng mờ dưới các vật: nằm trên mặt bàn, khi tách rời chỉ trượt ngang theo vật
export const HALOS = [
  { asm: "adapter", plan: ADAPTER, z: 0, h: ADAPTER_H },
  { asm: "adapter", plan: DCJ, z: 0, h: DCJ_H },
  { asm: "lm", plan: LM, z: 0, h: LM_Z },
  { asm: "esp", plan: ESP, z: 0, h: ESP_Z },
  { asm: "rmod", plan: RM, z: 0, h: RM_Z },
  { asm: "latchT", plan: LT, z: 0, h: LT_H },
  { asm: "latch", plan: LATCH_PLATE, z: 0, h: 2 },
  { asm: "strike", plan: STRIKE, z: 0, h: STRIKE_H },
];
