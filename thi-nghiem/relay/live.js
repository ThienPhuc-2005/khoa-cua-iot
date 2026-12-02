// Phần chạy trong trang. build.mjs chép nguyên file này vào sau kit, model.mjs, sort.mjs và const DATA.
const plateEl = document.querySelector(".iso-plate");
const still = matchMedia("(prefers-reduced-motion: reduce)");
// ---------- góc nhìn: người dùng kéo để xoay (az) và nghiêng (tilt, cộng vào độ nghiêng gốc của từng khung) ----------
const cam = { az: DATA.az0, tilt: 0, goal: null };
const TILT = [
  Math.max(
    DATA.bench.cfg.elMin - DATA.bench.cfg.el0,
    DATA.zoom.cfg.elMin - DATA.zoom.cfg.el0,
  ),
  Math.min(
    DATA.bench.cfg.elMax - DATA.bench.cfg.el0,
    DATA.zoom.cfg.elMax - DATA.zoom.cfg.el0,
  ),
];
const clampTilt = (t) => Math.max(TILT[0], Math.min(TILT[1], t));

// ---------- một khung hình (bàn thử hoặc ô phóng to) ----------
function makeStage(root, cfg, name) {
  const sp = {};
  Object.keys(cfg.off).forEach(
    (a) => (sp[a] = { x: 0, v: 0, target: 0, at: -1, next: 0 }),
  );
  const labs = [...root.querySelectorAll(".rk-lab")];
  return {
    root,
    cfg,
    spec: specOf(K, SC, name),
    g: root.querySelector(".rk-view"),
    box: root.querySelector(".rk-views"),
    tip: root.querySelector(".rk-tip"),
    sp,
    labs,
    clock: 0,
    apart: false,
    dirty: true,
    seen: "",
    zoom: { z: 1, tx: 0, ty: 0 },
    zpct: root.querySelector("[data-zpct]"),
  };
}

// ---------- phóng to: hệ số z quanh một điểm (toạ độ viewBox), giữ hình phủ kín khung ----------
const ZMAX = 5;
// khung nhìn (.rk-views) có thể rộng hơn hình (hình bị giới hạn theo chiều cao màn): phần dư hai bên,
// tính theo đơn vị viewBox, cũng là chỗ để hình phóng to tràn ra
function spareOf(st) {
  const b = st.box.getBoundingClientRect();
  const r = st.g.ownerSVGElement.getBoundingClientRect();
  const k = st.cfg.W / (r.width || 1);
  return [
    (r.left - b.left) * k,
    (r.top - b.top) * k,
    (b.right - r.right) * k,
    (b.bottom - r.bottom) * k,
  ];
}
function clampPan(st) {
  const Z = st.zoom,
    W = st.cfg.W,
    H = st.cfg.H;
  if (Z.z <= 1.001) {
    Z.tx = Z.ty = 0;
    return;
  }
  const [l, t, rr, bb] = spareOf(st);
  // hình phủ kín khung nhìn nếu đủ to; chưa đủ thì chỉ cần nằm trọn trong khung nhìn
  const fit = (v, size, a, b) => {
    const lo = Math.min(-a, size + b - size * Z.z);
    const hi = Math.max(-a, size + b - size * Z.z);
    return Math.max(lo, Math.min(hi, v));
  };
  Z.tx = fit(Z.tx, W, l, rr);
  Z.ty = fit(Z.ty, H, t, bb);
}
function setZoom(st, z, vx, vy) {
  const Z = st.zoom;
  const nz = Math.max(1, Math.min(ZMAX, z));
  const k = nz / Z.z;
  Z.tx = vx - k * (vx - Z.tx);
  Z.ty = vy - k * (vy - Z.ty);
  Z.z = nz;
  clampPan(st);
  zoomUi(st);
}
function zoomUi(st) {
  st.box.toggleAttribute("data-zoomed", st.zoom.z > 1.001);
  if (st.zpct) st.zpct.textContent = Math.round(st.zoom.z * 100) + "%";
  st.dirty = true;
  run();
}
// điểm trên màn hình → toạ độ viewBox của khung
function vbOf(st, cx, cy) {
  const r = st.g.ownerSVGElement.getBoundingClientRect();
  return [
    ((cx - r.left) * st.cfg.W) / r.width,
    ((cy - r.top) * st.cfg.H) / r.height,
  ];
}

// vẽ lại cả khung ở góc nhìn hiện tại (mỗi lần góc đổi)
function render(st) {
  const c = st.cfg.cfg;
  const P = projOf(K, c, cam.az, c.el0 + cam.tilt);
  const out = renderView(K, SC, st.spec, c, P);
  st.g.innerHTML = out.html;
  st.P = P;
  st.boxes = out.boxes;
  st.pasm = out.pasm;
  st.order = out.order;
  st.fit = out.fit;
  st.els = [];
  st.g.querySelectorAll(".rk-p").forEach((e) => (st.els[+e.dataset.i] = e));
  st.dyn = {};
  st.g
    .querySelectorAll("[data-dyn]")
    .forEach((e) => (st.dyn[e.dataset.dyn] = e));
  st.layer = st.g.querySelector(".rk-pieces");
  st.floor = [...st.g.querySelectorAll(".rk-floor .rk-w")];
  st.halos = [...st.g.querySelectorAll(".rk-halos [data-a]")];
  st.camEl = st.g.querySelector(".rk-cam");
  markHot(st.g);
  st.dirty = true;
}

function setApart(st, on) {
  st.apart = on;
  const list = on ? st.cfg.stagger : st.cfg.stagger.slice().reverse();
  const want = on ? 1 : 0;
  const change = list.filter(
    (a) =>
      st.sp[a].target !== want || (st.sp[a].at >= 0 && st.sp[a].next !== want),
  );
  // chỉ xếp lịch lại những cụm đổi hướng: cụm ra sau cùng là cụm về đầu tiên
  change.forEach((a, i) => {
    const s = st.sp[a];
    s.at = st.clock + i * 0.09;
    s.next = want;
  });
  st.dirty = true;
}

function stepSprings(st, dt) {
  st.clock += dt;
  let moving = false;
  for (const a in st.sp) {
    const s = st.sp[a];
    if (s.at >= 0 && st.clock >= s.at) {
      s.target = s.next;
      s.at = -1;
    }
    if (s.at >= 0) moving = true;
    if (still.matches) {
      s.x = s.target;
      s.v = 0;
      continue;
    }
    const n = 4,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v += (40 * (s.target - s.x) - 11.5 * s.v) * h;
      s.x += s.v * h;
    }
    if (Math.abs(s.target - s.x) < 5e-4 && Math.abs(s.v) < 5e-4) {
      s.x = s.target;
      s.v = 0;
    } else moving = true;
  }
  return moving;
}

const offOf = (st, a) => {
  const o = st.cfg.off[a];
  const x = st.sp[a].x;
  return [o[0] * x, o[1] * x, o[2] * x];
};
const add3 = (p, o) => [p[0] + o[0], p[1] + o[1], p[2] + o[2]];

function layout(st) {
  const vw = st;
  const P = st.P;
  const pasm = st.pasm;
  const asmOff = {};
  for (const a in st.sp) asmOff[a] = offOf(st, a);
  const offs = pasm.map((a) => asmOff[a]);
  let e = 0,
    n = 0;
  for (const a in st.sp) {
    e += st.sp[a].x;
    n++;
  }
  e /= n;
  offs.forEach((o, i) => {
    const el = vw.els[i];
    if (o[0] || o[1] || o[2]) {
      const [dx, dy] = axisVector(P, o);
      el.setAttribute(
        "transform",
        `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`,
      );
    } else el.removeAttribute("transform");
  });
  const ord = paintOrder(vw.boxes, offs, P, (p) => iso(p, P));
  if (ord.some((v, i) => v !== vw.order[i])) {
    const f = document.createDocumentFragment();
    ord.forEach((i) => f.appendChild(vw.els[i]));
    vw.layer.appendChild(f);
    vw.order = ord;
  }
  vw.halos.forEach((h) => {
    const o = asmOff[h.dataset.a];
    const xa = st.sp[h.dataset.a].x;
    if (xa > 0) h.style.opacity = (1 - 0.7 * Math.min(1, xa)).toFixed(3);
    else h.style.removeProperty("opacity");
    if (o[0] || o[1]) {
      const [dx, dy] = axisVector(P, [o[0], o[1], 0]);
      h.setAttribute(
        "transform",
        `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`,
      );
    } else h.removeAttribute("transform");
  });
  vw.floor.forEach((g) => {
    const w = st.cfg.wires[g.dataset.w];
    const oa = asmOff[w.ea],
      ob = asmOff[w.eb];
    const L =
      w.pts.reduce(
        (s, p, i) =>
          i
            ? s +
              Math.hypot(
                p[0] - w.pts[i - 1][0],
                p[1] - w.pts[i - 1][1],
                p[2] - w.pts[i - 1][2],
              )
            : 0,
        0,
      ) || 1;
    let acc = 0;
    const pts = w.pts.map((p, i) => {
      if (i)
        acc += Math.hypot(
          p[0] - w.pts[i - 1][0],
          p[1] - w.pts[i - 1][1],
          p[2] - w.pts[i - 1][2],
        );
      const t = acc / L;
      return iso(
        add3(p, [
          oa[0] + (ob[0] - oa[0]) * t,
          oa[1] + (ob[1] - oa[1]) * t,
          oa[2] + (ob[2] - oa[2]) * t,
        ]),
        P,
      );
    });
    const d = pathOf(pts);
    g.querySelectorAll("path").forEach((p) => p.setAttribute("d", d));
  });
  // máy quay lùi ra khi tách rời để mọi món vẫn nằm trong khung
  const f = vw.fit;
  // rồi phóng to của người dùng (z, tx, ty) chồng lên sau
  const Z = st.zoom;
  const sc = Z.z * (1 - e + e * f.s);
  const bx = Z.z * e * (f.C[0] - f.s * f.c[0]) + Z.tx;
  const by = Z.z * e * (f.C[1] - f.s * f.c[1]) + Z.ty;
  if (e > 0 || Z.z > 1)
    vw.camEl.setAttribute(
      "transform",
      `matrix(${sc.toFixed(4)} 0 0 ${sc.toFixed(4)} ${bx.toFixed(2)} ${by.toFixed(2)})`,
    );
  else vw.camEl.removeAttribute("transform");
  placeLabels(st, P, sc, bx, by, e, asmOff);
}

function placeLabels(st, P, sc, bx, by, e, asmOff) {
  const W = st.cfg.W,
    H = st.cfg.H;
  // nhãn đặt trong .rk-views; hình (svg) có thể hẹp hơn và nằm giữa, nên cộng lề
  const box = st.box.getBoundingClientRect();
  const svgBox = st.g.ownerSVGElement.getBoundingClientRect();
  const kx = svgBox.width / W;
  const ky = svgBox.height / H;
  const ox = svgBox.left - box.left,
    oy = svgBox.top - box.top;
  const vis = [];
  st.labs.forEach((el) => {
    const L = st.cfg.labels[+el.dataset.k];
    const show = L.apart ? e > 0.5 : true;
    el.hidden = !show;
    if (!show) return;
    // lắp: chỉ hiện số (tên ở danh sách dưới hình); tách rời hoặc đang làm việc: hiện cả tên
    el.toggleAttribute("data-ten", e > 0.5);
    const t = L.tenApart && e > 0.5 ? L.tenApart : L.ten;
    const b = el.querySelector("b");
    if (b && b.textContent !== t) b.textContent = t;
    const p = iso(add3(L.at, asmOff[L.asm]), P);
    const x = (sc * p[0] + bx) * kx + ox;
    const y = (sc * p[1] + by) * ky + oy;
    vis.push({ el, x, y, w: el.offsetWidth, h: el.offsetHeight });
  });
  // đẩy nhãn đè nhau lên trên, nối lại bằng một chân mảnh
  vis.sort((a, b) => b.y - a.y);
  const placed = [];
  for (const v of vis) {
    let top = v.y - v.h / 2;
    const left = v.x - 9;
    for (let guard = 0; guard < 12; guard++) {
      const hit = placed.find(
        (q) =>
          left < q.left + q.w + 3 &&
          q.left < left + v.w + 3 &&
          top < q.top + q.h + 2 &&
          q.top < top + v.h + 2,
      );
      if (!hit) break;
      top = hit.top - v.h - 2;
    }
    top = Math.max(0, top);
    placed.push({ left, top, w: v.w, h: v.h });
    const lift = v.y - v.h / 2 - top;
    v.el.style.left = left + "px";
    v.el.style.top = top + "px";
    v.el.style.setProperty("--stem", Math.max(0, lift) + "px");
    v.el.toggleAttribute("data-lifted", lift > 1);
  }
}

// ---------- phần động: cần gạt, lò xo, lưỡi chốt ----------
const ZC = DATA.ZP;
const viewOf = (Pr) => [
  depthOf([1, 0, 0], Pr) - depthOf([0, 0, 0], Pr),
  depthOf([0, 1, 0], Pr) - depthOf([0, 0, 0], Pr),
  depthOf([0, 0, 1], Pr) - depthOf([0, 0, 0], Pr),
];
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [],
    up = [];
  for (const q of p) {
    while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0)
      lo.pop();
    lo.push(q);
  }
  for (const q of p.slice().reverse()) {
    while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0)
      up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const poly = (pts) =>
  "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + "Z";
function boxSolid(o, ax, ay, az, tone, Pr) {
  const V = viewOf(Pr);
  const add = (...v) =>
    v.reduce((s, w) => [s[0] + w[0], s[1] + w[1], s[2] + w[2]], [0, 0, 0]);
  const Z = [0, 0, 0];
  const C = [];
  for (const i of [0, 1])
    for (const j of [0, 1])
      for (const l of [0, 1])
        C.push(add(o, i ? ax : Z, j ? ay : Z, l ? az : Z));
  const idx = (i, j, l) => i * 4 + j * 2 + l;
  const neg = (v) => v.map((x) => -x);
  const faces = [
    [[idx(1, 0, 0), idx(1, 1, 0), idx(1, 1, 1), idx(1, 0, 1)], ax],
    [[idx(0, 0, 0), idx(0, 0, 1), idx(0, 1, 1), idx(0, 1, 0)], neg(ax)],
    [[idx(0, 1, 0), idx(0, 1, 1), idx(1, 1, 1), idx(1, 1, 0)], ay],
    [[idx(0, 0, 0), idx(1, 0, 0), idx(1, 0, 1), idx(0, 0, 1)], neg(ay)],
    [[idx(0, 0, 1), idx(1, 0, 1), idx(1, 1, 1), idx(0, 1, 1)], az],
    [[idx(0, 0, 0), idx(0, 1, 0), idx(1, 1, 0), idx(1, 0, 0)], neg(az)],
  ];
  const S2 = C.map((c) => iso(c, Pr));
  // bóng theo hướng sáng của kit: mặt quay về (-sinA, cosA) sáng nhất
  const a = (Pr.azimuth * Math.PI) / 180;
  const lx = -Math.sin(a),
    ly = Math.cos(a);
  let top = "";
  const sh = ["", "", "", ""];
  for (const [f, n] of faces) {
    if (n[0] * V[0] + n[1] * V[1] + n[2] * V[2] <= 1e-6) continue;
    const d = poly(f.map((i) => S2[i]));
    const len = Math.hypot(...n);
    if (n[2] / len > 0.7) top += d;
    else {
      const h = Math.hypot(n[0], n[1]) || 1;
      const lit = ((n[0] / h) * lx + (n[1] / h) * ly + 1) / 2;
      sh[Math.min(3, Math.max(0, Math.floor(lit * 4)))] += d;
    }
  }
  const hp = poly(hull(S2));
  return (
    '<g class="iso-solid"><path class="iso-fill" d="' +
    hp +
    '"/>' +
    sh
      .map((d, i) =>
        d
          ? '<path class="iso-shade" data-shade="' + i + '" d="' + d + '"/>'
          : "",
      )
      .join("") +
    '<path class="iso-top" d="' +
    top +
    '"/><path class="iso-line iso-edge" data-tone="' +
    tone +
    '" d="' +
    hp +
    '"/></g>'
  );
}
function armParts(gat, Pr) {
  const pz = ZC + 29;
  const a = (-DATA.ARM.pull * gat * Math.PI) / 180;
  const dir = [Math.cos(a), 0, Math.sin(a)],
    nor = [-Math.sin(a), 0, Math.cos(a)];
  const t = DATA.ARM.t,
    len = DATA.ARM.len;
  const o = [DATA.ARM.px, DATA.ARM.y0, pz - t];
  const plate = boxSolid(
    o,
    dir.map((v) => v * len),
    [0, DATA.ARM.y1 - DATA.ARM.y0, 0],
    nor.map((v) => v * t),
    "hi",
    Pr,
  );
  const tip = [
    DATA.ARM.px + dir[0] * (len - 2.5),
    -16,
    pz - t + dir[2] * (len - 2.5),
  ];
  const r = 1.5;
  const under = boxSolid(
    [tip[0] - r, tip[1] - r, tip[2] - 1],
    [2 * r, 0, 0],
    [0, 2 * r, 0],
    [0, 0, 1],
    "hi",
    Pr,
  );
  const over = boxSolid(
    [tip[0] - r, tip[1] - r, tip[2] + t],
    [2 * r, 0, 0],
    [0, 2 * r, 0],
    [0, 0, 1],
    "hi",
    Pr,
  );
  return { plate: under + plate, rivet: over, armTop: pz + Math.sin(a) * 4.5 };
}
function springD(armTop, Pr) {
  let d = "";
  const n = 6,
    top = ZC + 33;
  for (let i = 0; i < n; i++)
    d += ring(
      DATA.SPRING.x,
      DATA.SPRING.y,
      1.6,
      armTop + ((top - armTop) * (i + 0.5)) / n,
      Pr,
      16,
    );
  return d;
}
function boltSvg(p, Pr) {
  const B = DATA.BOLT;
  return solidSvg(
    slabOf(
      {
        x: B.x,
        y: B.y + B.travel * p,
        w: B.w,
        d: Math.max(B.d - B.travel * p, 1),
        r: B.r,
      },
      B.z,
      B.h,
      Pr,
      3,
      0.4,
    ),
    { tone: "hi" },
  );
}
function drawDyn(st, s) {
  const vw = st;
  const P = vw.P;
  const a = armParts(s.gat, P);
  if (vw.dyn.arm) vw.dyn.arm.innerHTML = a.plate;
  if (vw.dyn.rivet) vw.dyn.rivet.innerHTML = a.rivet;
  if (vw.dyn.spring)
    vw.dyn.spring.innerHTML =
      '<path class="iso-line" data-tone="hi" d="' +
      springD(a.armTop, P) +
      '"/>';
  if (vw.dyn.bolt) vw.dyn.bolt.innerHTML = boltSvg(s.luoi, P);
}

// ---------- hai khung ----------
const bench = makeStage(
  document.querySelector(".iso-stage"),
  DATA.bench,
  "bench",
);
const zoom = makeStage(document.querySelector(".rk-zoom"), DATA.zoom, "zoom");
const STAGES = [bench, zoom];

const saveCam = () => {
  try {
    localStorage.setItem(
      "rk-cam",
      JSON.stringify({ az: ((cam.az % 360) + 360) % 360, tilt: cam.tilt }),
    );
  } catch (e) {}
};
// xoay mượt tới một góc (nút ⟲ ⟳, phím mũi tên, nút Góc đầu)
function camTo(az, tilt) {
  cam.goal = { az, tilt: clampTilt(tilt) };
  run();
}
function stepCam(dt) {
  const g = cam.goal;
  if (!g) return false;
  const f = still.matches ? 1 : 1 - Math.exp(-dt * 9);
  cam.az += (g.az - cam.az) * f;
  cam.tilt += (g.tilt - cam.tilt) * f;
  if (Math.abs(g.az - cam.az) < 0.05 && Math.abs(g.tilt - cam.tilt) < 0.05) {
    cam.az = g.az;
    cam.tilt = g.tilt;
    cam.goal = null;
    saveCam();
    return false;
  }
  return true;
}

// ---------- trạng thái chạy ----------
const readout = document.querySelector("[data-readout]");
const hintEl = document.querySelector("[data-hint]");
const chips = document.querySelector("[data-chips]");
const speedEl = document.querySelector("[data-speed]");
const askEl = document.querySelector("[data-ask]");
const steps = [...document.querySelectorAll("[data-step]")];
const tachBtn = document.querySelector("[data-tach]");
let xong = 0,
  chay = -1,
  u = 0,
  mode = "tay",
  doanTruoc = true,
  cho = -1,
  frame = 0,
  last = 0,
  autoWait = 0;
const fmt = (v, n = 1) => v.toFixed(n).replace(".", ",");
// món làm việc ở mỗi bước: a:<cụm> hoặc r:<vai trò>
const HOT = [
  ["a:adapter"],
  ["a:esp"],
  ["r:coil", "r:led"],
  ["r:arm", "r:no", "r:nc"],
  ["a:latch"],
  ["a:esp", "r:arm", "r:spring"],
];

let hotWant = [];
function markHot(root) {
  root
    .querySelectorAll(".rk-p, .rk-lab")
    .forEach((e) =>
      e.toggleAttribute(
        "data-hot",
        hotWant.includes("a:" + e.dataset.a) ||
          hotWant.includes("r:" + e.dataset.r),
      ),
    );
}

function ve() {
  const s = chay >= 0 ? trangThai(xong, u) : trangThai(xong, 0);
  const m = soDo(s);
  const goc = cam.az.toFixed(2) + "," + cam.tilt.toFixed(2);
  for (const st of STAGES) {
    if (st.seen !== goc) {
      render(st);
      st.seen = goc;
    }
    drawDyn(st, s);
    if (st.dirty) {
      layout(st);
      st.dirty = false;
    }
  }
  const flag = (n, v) => plateEl.toggleAttribute(n, !!v);
  flag("data-cam", s.cam);
  flag("data-chan", s.chan > 0.5);
  flag("data-cuon", s.cuon > 0.5);
  flag("data-noi", s.gat > 0.95);
  flag("data-dong", m.iChotA > 0.05);
  const text =
    "chân 26 " +
    fmt(m.vChan) +
    " V · cuộn " +
    m.iCuonMA +
    " mA · chốt " +
    fmt(m.iChotA) +
    " A";
  if (readout.textContent !== text) readout.textContent = text;
  const html =
    '<span class="rk-chip">Ốc COM: <b>' +
    (m.vCOM ? SO.vNguon + " V" : "0 V") +
    "</b></span>" +
    '<span class="rk-chip">Chân 26: <b>' +
    fmt(m.vChan) +
    " V</b></span>" +
    '<span class="rk-chip">Cuộn dây: <b>' +
    m.iCuonMA +
    " mA</b></span>" +
    '<span class="rk-chip">Công tắc: <b>' +
    m.tiepDiem +
    "</b></span>" +
    '<span class="rk-chip">Dòng qua chốt: <b>' +
    fmt(m.iChotA) +
    " A</b></span>" +
    '<span class="rk-chip">Cửa: <b>' +
    m.cua +
    "</b></span>" +
    (s.dem != null
      ? '<span class="rk-chip">Còn: <b>' + fmt(s.dem) + " s</b></span>"
      : "");
  if (chips.innerHTML !== html) chips.innerHTML = html;
  steps.forEach((b, i) => {
    b.toggleAttribute("data-xong", i < xong && i !== chay);
    b.toggleAttribute("data-chay", i === chay);
    b.toggleAttribute("data-ke", i === xong && chay < 0);
    b.disabled = mode === "tu" || chay >= 0 || i !== xong;
  });
  const hot = chay >= 0 ? chay : xong - 1;
  hotWant = hot >= 0 && hot < HOT.length ? HOT[hot] : [];
  const hk = hotWant.join(",");
  if (plateEl.dataset.hotKey !== hk) {
    plateEl.dataset.hotKey = hk;
    plateEl.toggleAttribute("data-focus", hotWant.length > 0);
    markHot(document);
    STAGES.forEach((st) => layout(st));
  }
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
  last = now;
  if (chay >= 0) {
    u += dt / BUOC[chay].dur;
    if (still.matches) u = 1;
    if (u >= 1) {
      u = 0;
      xong = chay + 1;
      chay = -1;
      speedEl.hidden = true;
      autoWait = 0;
      if (xong >= BUOC.length)
        hintEl.textContent =
          "Xong một vòng: cửa đã khóa lại. Bấm “Làm lại từ đầu” để chạy lại.";
    }
  } else if (mode === "tu") {
    autoWait += dt;
    if (autoWait > 1.2) {
      autoWait = 0;
      if (xong >= BUOC.length) xong = 0;
      else batDau(xong);
    }
  }
  let moving = stepCam(dt);
  for (const st of STAGES) {
    const mv = stepSprings(st, dt);
    if (mv || st.wasMoving) st.dirty = true;
    st.wasMoving = mv;
    moving = moving || mv;
  }
  ve();
  frame =
    chay >= 0 || mode === "tu" || moving ? requestAnimationFrame(tick) : 0;
}
const run = () => {
  if (!frame) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
};
function batDau(i, ket) {
  chay = i;
  u = 0;
  hintEl.textContent = GOI_Y[i];
  // vừa đoán xong: dòng gợi ý nói luôn đúng/sai và vì sao, ô câu hỏi đóng lại cho thanh dưới gọn
  if (ket) {
    const b = document.createElement("b");
    b.textContent = ket[0];
    b.className = ket[1] ? "rk-dung" : "rk-sai";
    hintEl.replaceChildren(b, " " + ket[2]);
  }
  const sp = tocDo(i);
  speedEl.hidden = !sp;
  if (sp) speedEl.textContent = (i === 5 ? "đếm 4 s " : "chậm lại ") + sp;
  run();
}
function hoi(i) {
  cho = i;
  const h = HOI[i];
  askEl.hidden = false;
  askEl.querySelector("[data-q]").textContent = "Đoán trước: " + h.q;
  askEl.querySelector("[data-ket]").textContent = "";
  const opts = askEl.querySelector("[data-opts]");
  opts.innerHTML = h.a
    .map(
      (t, j) => '<button type="button" data-j="' + j + '">' + t + "</button>",
    )
    .join("");
  opts.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      const dung = +b.dataset.j === h.dung;
      askEl.hidden = true;
      cho = -1;
      askEl.parentNode.removeAttribute("data-hoi");
      batDau(i, [
        dung ? "Đúng." : "Chưa đúng: " + h.a[h.dung] + ".",
        dung,
        h.vi,
      ]);
    }),
  );
  hintEl.textContent = "Chọn một đáp án, rồi xem hình chạy.";
  askEl.parentNode.setAttribute("data-hoi", "");
}
steps.forEach((b, i) =>
  b.addEventListener("click", () => {
    if (i !== xong || chay >= 0 || cho >= 0) return;
    askEl.hidden = true;
    if (doanTruoc) hoi(i);
    else batDau(i);
    ve();
  }),
);
document.querySelectorAll("[data-mode]").forEach((b) =>
  b.addEventListener("click", () => {
    mode = b.dataset.mode;
    document
      .querySelectorAll("[data-mode]")
      .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    askEl.hidden = true;
    askEl.parentNode.removeAttribute("data-hoi");
    cho = -1;
    try {
      localStorage.setItem("rk-mode", mode);
    } catch (e) {}
    if (mode === "tu") run();
    ve();
  }),
);
document.querySelectorAll("[data-doan]").forEach((b) =>
  b.addEventListener("click", () => {
    doanTruoc = b.dataset.doan === "1";
    document
      .querySelectorAll("[data-doan]")
      .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }),
);
document.querySelector("[data-lai]").addEventListener("click", () => {
  xong = 0;
  chay = -1;
  u = 0;
  cho = -1;
  askEl.hidden = true;
  askEl.parentNode.removeAttribute("data-hoi");
  speedEl.hidden = true;
  hintEl.textContent = "Bấm bước 1. Mọi thứ đang tắt, cửa đang khóa.";
  ve();
});
function tach(on) {
  STAGES.forEach((st) => setApart(st, on));
  tachBtn.setAttribute("aria-pressed", String(on));
  tachBtn.textContent = on ? "Lắp lại" : "Tách rời";
  run();
}
tachBtn.addEventListener("click", () => tach(!bench.apart));
document
  .querySelectorAll("[data-xoay]")
  .forEach((b) =>
    b.addEventListener("click", () =>
      camTo(
        (cam.goal ? cam.goal.az : cam.az) + 45 * +b.dataset.xoay,
        cam.goal ? cam.goal.tilt : cam.tilt,
      ),
    ),
  );
document
  .querySelector("[data-goc0]")
  .addEventListener("click", () =>
    camTo(DATA.az0 + 360 * Math.round((cam.az - DATA.az0) / 360), 0),
  );
document.querySelectorAll(".iso-stage, .rk-zoom").forEach((el) =>
  el.addEventListener("keydown", (e) => {
    const g = cam.goal || cam;
    if (e.key === "ArrowLeft") camTo(g.az - 15, g.tilt);
    else if (e.key === "ArrowRight") camTo(g.az + 15, g.tilt);
    else if (e.key === "ArrowUp") camTo(g.az, g.tilt + 6);
    else if (e.key === "ArrowDown") camTo(g.az, g.tilt - 6);
    else if (e.key === "t" || e.key === "T") return tach(!bench.apart);
    else return;
    e.preventDefault();
  }),
);

// ---------- kéo để xoay; rê chuột / chạm để xem tên món đồ ----------
let hov = null,
  drag = null,
  tipTimer = 0;
const stageOf = (el) => STAGES.find((st) => st.box === el);
function showTip(st, e) {
  const p = e.target.closest && e.target.closest(".rk-p");
  if (p !== hov) {
    if (hov) hov.removeAttribute("data-hover");
    hov = p;
    if (p) p.setAttribute("data-hover", "");
  }
  const n = p && (DATA.names[p.dataset.r] || DATA.names[p.dataset.a]);
  STAGES.forEach((o) => o !== st && (o.tip.hidden = true));
  if (!n) {
    st.tip.hidden = true;
    return;
  }
  const html = "<b>" + n[0] + "</b>: " + n[1];
  if (st.tip.innerHTML !== html) st.tip.innerHTML = html;
  st.tip.hidden = false;
  const r = st.box.getBoundingClientRect();
  const w = st.tip.offsetWidth,
    h = st.tip.offsetHeight;
  let x = e.clientX - r.left + 14,
    y = e.clientY - r.top + 16;
  if (x + w > r.width) x = Math.max(0, e.clientX - r.left - w - 10);
  if (y + h > r.height) y = Math.max(0, e.clientY - r.top - h - 12);
  st.tip.style.left = x + "px";
  st.tip.style.top = y + "px";
}
function hideTip() {
  if (hov) hov.removeAttribute("data-hover");
  hov = null;
  STAGES.forEach((st) => (st.tip.hidden = true));
}
// kéo 1 ngón / chuột trái: xoay. Shift + kéo, chuột phải hoặc chuột giữa: dịch hình khi đang phóng to.
// 2 ngón: chụm để phóng to và dịch. Lăn chuột: phóng to quanh con trỏ. Nhấp đúp: phóng to chỗ đó / về như cũ.
const wide = matchMedia("(min-width: 1100px)");
let noteTimer = 0;
function note(st, text) {
  st.note.textContent = text;
  st.note.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => (st.note.hidden = true), 1800);
}
STAGES.forEach((st) => {
  const el = st.box;
  st.note = el.querySelector(".rk-note");
  const pts = new Map();
  let pinch = null;
  const pinchStart = () => {
    const [a, b] = [...pts.values()];
    const m = vbOf(st, (a.x + b.x) / 2, (a.y + b.y) / 2);
    const Z = st.zoom;
    pinch = {
      d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      z: Z.z,
      // điểm của hình đang nằm dưới tâm hai ngón
      c: [(m[0] - Z.tx) / Z.z, (m[1] - Z.ty) / Z.z],
    };
    drag = null;
    hideTip();
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".rk-zbar")) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && e.pointerType !== "mouse") {
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {}
      pinchStart();
      return;
    }
    if (pts.size > 1) return;
    const pan = e.button === 1 || e.button === 2 || e.shiftKey;
    if (e.button > 0 && !pan) return;
    drag = {
      st,
      pan,
      x: e.clientX,
      y: e.clientY,
      az: cam.az,
      tilt: cam.tilt,
      tx: st.zoom.tx,
      ty: st.zoom.ty,
      id: e.pointerId,
      touch: e.pointerType !== "mouse",
      moved: false,
    };
    if (!pan) cam.goal = null;
  });
  el.addEventListener("pointermove", (e) => {
    if (pts.has(e.pointerId))
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const m = vbOf(st, (a.x + b.x) / 2, (a.y + b.y) / 2);
      const Z = st.zoom;
      Z.z = Math.max(
        1,
        Math.min(ZMAX, (pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d),
      );
      Z.tx = m[0] - Z.z * pinch.c[0];
      Z.ty = m[1] - Z.z * pinch.c[1];
      clampPan(st);
      zoomUi(st);
      return;
    }
    if (!drag || e.pointerId !== drag.id) {
      if (e.pointerType === "mouse" && !drag) showTip(st, e);
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      el.setPointerCapture(drag.id);
      el.setAttribute("data-grab", "");
      hideTip();
    }
    if (drag.pan) {
      const r = st.g.ownerSVGElement.getBoundingClientRect();
      st.zoom.tx = drag.tx + (dx * st.cfg.W) / r.width;
      st.zoom.ty = drag.ty + (dy * st.cfg.H) / r.height;
      clampPan(st);
      zoomUi(st);
      return;
    }
    // kéo sang phải thì mặt trước quay sang phải; kéo xuống thì nhìn từ cao hơn (chuột), cảm ứng chỉ xoay ngang
    cam.az = drag.az + dx * 0.45;
    if (!drag.touch) cam.tilt = clampTilt(drag.tilt + dy * 0.25);
    run();
  });
  const end = (e, tap) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    el.removeAttribute("data-grab");
    if (d.moved) {
      if (!d.pan) saveCam();
    } else if (tap && d.touch) {
      showTip(st, e);
      clearTimeout(tipTimer);
      tipTimer = setTimeout(hideTip, 3500);
    }
  };
  el.addEventListener("pointerup", (e) => end(e, true));
  el.addEventListener("pointercancel", (e) => end(e, false));
  el.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !drag) hideTip();
  });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  // màn rộng (trang không cần cuộn) hoặc đang phóng to: lăn chuột là phóng to; màn hẹp thì giữ Ctrl để khỏi chặn cuộn trang
  el.addEventListener(
    "wheel",
    (e) => {
      if (!(wide.matches || e.ctrlKey || e.metaKey || st.zoom.z > 1.001)) {
        note(st, "Giữ Ctrl rồi lăn chuột để phóng to");
        return;
      }
      e.preventDefault();
      const v = vbOf(st, e.clientX, e.clientY);
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      setZoom(st, st.zoom.z * Math.exp(-dy * 0.0018), v[0], v[1]);
    },
    { passive: false },
  );
  el.addEventListener("dblclick", (e) => {
    if (e.target.closest(".rk-zbar")) return;
    const v = vbOf(st, e.clientX, e.clientY);
    setZoom(st, st.zoom.z > 1.5 ? 1 : 2.5, v[0], v[1]);
  });
  el.querySelectorAll("[data-z]").forEach((b) =>
    b.addEventListener("click", () => {
      const k = +b.dataset.z;
      setZoom(
        st,
        k ? st.zoom.z * k : 1,
        st.cfg.W / 2,
        (st.cfg.H + st.cfg.head) / 2,
      );
    }),
  );
  st.root.addEventListener("keydown", (e) => {
    const c = [st.cfg.W / 2, (st.cfg.H + st.cfg.head) / 2];
    if (e.key === "+" || e.key === "=") setZoom(st, st.zoom.z * 1.4, ...c);
    else if (e.key === "-" || e.key === "_") setZoom(st, st.zoom.z / 1.4, ...c);
    else if (e.key === "0") setZoom(st, 1, ...c);
    else return;
    e.preventDefault();
  });
});
addEventListener(
  "resize",
  () =>
    STAGES.forEach((st) => {
      st.dirty = true;
    }) || ve(),
);
try {
  if (localStorage.getItem("rk-mode") === "tu")
    document.querySelector('[data-mode="tu"]').click();
} catch (e) {}
// App học mở hình bằng ?xem=1: câu đoán do bài học hỏi, trong hình chạy luôn
if (new URLSearchParams(location.search).has("xem"))
  document.querySelector('[data-doan="0"]').click();
try {
  const c = JSON.parse(localStorage.getItem("rk-cam") || "null");
  if (c && isFinite(c.az) && isFinite(c.tilt)) {
    cam.az = c.az;
    cam.tilt = clampTilt(c.tilt);
  }
} catch (e) {}
ve();
window.__rk = {
  batDau,
  tach,
  setCam(az, tilt = 0) {
    cam.goal = null;
    cam.az = az;
    cam.tilt = clampTilt(tilt);
    ve();
  },
  get cam() {
    return { az: cam.az, tilt: cam.tilt };
  },
  trangThai,
  ve,
  get xong() {
    return xong;
  },
  set xong(v) {
    xong = v;
    ve();
  },
  setU(i, v) {
    chay = i;
    u = v;
    ve();
  },
  get moving() {
    return !!frame;
  },
};
