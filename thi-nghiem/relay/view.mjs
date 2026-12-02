// Dựng một khung hình ở góc nhìn bất kỳ (azimuth, elevation). Chạy cả trong Node (khung đầu tiên lúc build)
// lẫn trong trang (mỗi lần người dùng kéo xoay). K là kit, SC là scene.mjs, paintOrder/viewOf3 lấy từ sort.mjs.
// File này được chép vào trang (bỏ dòng import và chữ export), nên chỉ dùng JS thuần.
import { paintOrder, viewOf3 } from "./sort.mjs";

export function expandBox(b) {
  const out = [];
  for (const x of [b[0], b[3]])
    for (const y of [b[1], b[4]])
      for (const z of [b[2], b[5]]) out.push([x, y, z]);
  return out;
}

export function specOf(K, SC, name) {
  if (name === "bench")
    return {
      piecesOf: (P, V) => SC.benchPieces(K, P, V),
      base: (P) => SC.plateSvg(K, P),
      wires: SC.WIRES,
      halos: SC.HALOS,
      off: SC.OFF_BENCH,
      extra: expandBox([
        SC.PLATE.x,
        SC.PLATE.y,
        -SC.PLATE_H - SC.FOOT_H,
        SC.PLATE.x + SC.PLATE.w,
        SC.PLATE.y + SC.PLATE.d,
        0,
      ]),
    };
  return {
    piecesOf: (P, V) => SC.zoomPieces(K, P, V),
    base: (P) =>
      `<path class="iso-halo" d="${K.haloOf(SC.ZB, SC.RM_Z, 1.6, P)}"/><g class="m-pcbBlue">${K.solidSvg(K.slabOf(SC.ZB, SC.RM_Z, 1.6, P, 3, 0.4), { tone: "mid" })}</g>`,
    wires: [],
    halos: [],
    off: SC.OFF_ZOOM,
    extra: expandBox([
      SC.ZB.x,
      SC.ZB.y,
      SC.RM_Z,
      SC.ZB.x + SC.ZB.w,
      SC.ZB.y + SC.ZB.d,
      SC.ZP,
    ]),
  };
}

// tỉ lệ theo độ nghiêng: nội suy giữa các mẫu đo lúc build, nên xoay ngang không làm vật to nhỏ
export function scaleAt(cfg, el) {
  const s = cfg.scales;
  const t = (el - cfg.elMin) / cfg.elStep;
  const i = Math.max(0, Math.min(s.length - 2, Math.floor(t)));
  const f = Math.max(0, Math.min(1, t - i));
  return s[i] + (s[i + 1] - s[i]) * f;
}

// tâm quay cố định: điểm giữa khối hộp của cả hình luôn nằm giữa khung
export function projOf(K, cfg, az, el) {
  const scale = scaleAt(cfg, el);
  const c = K.iso(cfg.pivot, {
    origin: [0, 0],
    scale,
    azimuth: az,
    elevation: el,
  });
  return {
    origin: [cfg.W / 2 - c[0], cfg.head + (cfg.H - cfg.head) / 2 - c[1]],
    scale,
    azimuth: az,
    elevation: el,
  };
}

export function renderView(K, SC, spec, cfg, P) {
  const pcs = spec.piecesOf(P, viewOf3(P));
  const boxes = pcs.map((p) => p.box);
  const order = paintOrder(boxes, null, P, (p) => K.iso(p, P));
  // khung khi tách rời: lùi máy quay để vừa mọi món
  let l = 1e9,
    u = 1e9,
    r = -1e9,
    d = -1e9;
  const grow = (q) => {
    const p = K.iso(q, P);
    if (p[0] < l) l = p[0];
    if (p[0] > r) r = p[0];
    if (p[1] < u) u = p[1];
    if (p[1] > d) d = p[1];
  };
  pcs.forEach((p) => {
    const o = spec.off[p.asm] || [0, 0, 0];
    expandBox(p.box).forEach((q) =>
      grow([q[0] + o[0], q[1] + o[1], q[2] + o[2]]),
    );
  });
  spec.extra.forEach(grow);
  const s = Math.min(
    1,
    (cfg.W - 2 * cfg.pad) / (r - l),
    (cfg.H - 2 * cfg.pad - cfg.head) / (d - u),
  );
  const fit = {
    s,
    c: [(l + r) / 2, (u + d) / 2],
    C: [cfg.W / 2, cfg.head + (cfg.H - cfg.head) / 2],
  };
  const piecesSvg = order
    .map((i) => {
      const p = pcs[i];
      return `<g class="rk-p${p.mat ? " " + p.mat : ""}" data-i="${i}" data-a="${p.asm}" data-r="${p.role}"${p.attrs}>${p.svg}</g>`;
    })
    .join("");
  const halosSvg = spec.halos
    .map(
      (h) =>
        `<path class="iso-halo" data-a="${h.asm}" d="${K.haloOf(h.plan, h.z, h.h, P)}"/>`,
    )
    .join("");
  const floorSvg = spec.wires
    .map((w) =>
      SC.wireMark(
        K,
        SC.wirePts(w).map((p) => K.iso(p, P)),
        w,
        false,
      ),
    )
    .join("");
  return {
    html: `<g class="rk-cam"><g class="rk-plate">${spec.base(P)}</g><g class="rk-halos">${halosSvg}</g><g class="rk-floor">${floorSvg}</g><g class="rk-pieces">${piecesSvg}</g></g>`,
    boxes,
    pasm: pcs.map((p) => p.asm),
    order,
    fit,
  };
}
