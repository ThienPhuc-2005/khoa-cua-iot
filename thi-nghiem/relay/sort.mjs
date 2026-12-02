// Thứ tự vẽ (painter's order) cho mọi góc nhìn và mọi lúc tách rời.
// Mỗi món là một hộp [x0,y0,z0,x1,y1,z1] không đâm vào nhau. Hai món chồng lên nhau trên màn hình thì
// tìm một trục tách chúng ra: món nằm phía người xem trên trục đó vẽ sau. Rồi sắp topo, hoà thì món xa vẽ trước.
// File này được chép nguyên (bỏ chữ export) vào trang, nên chỉ dùng JS thuần, không import.

export function viewOf3(P) {
  const a = (P.azimuth * Math.PI) / 180;
  const e = (P.elevation * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)];
}

// boxes: các hộp ở vị trí lắp; offs: dịch chuyển của từng món (hoặc null); proj: điểm 3D → điểm màn hình
export function paintOrder(boxes, offs, P, proj) {
  const V = viewOf3(P);
  const n = boxes.length;
  const B = boxes.map((b, i) => {
    const o = offs && offs[i];
    return o
      ? [
          b[0] + o[0],
          b[1] + o[1],
          b[2] + o[2],
          b[3] + o[0],
          b[4] + o[1],
          b[5] + o[2],
        ]
      : b;
  });
  const R = B.map((b) => {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const X of [b[0], b[3]])
      for (const Y of [b[1], b[4]])
        for (const Z of [b[2], b[5]]) {
          const p = proj([X, Y, Z]);
          if (p[0] < x0) x0 = p[0];
          if (p[0] > x1) x1 = p[0];
          if (p[1] < y0) y0 = p[1];
          if (p[1] > y1) y1 = p[1];
        }
    return [x0, y0, x1, y1];
  });
  const D = B.map(
    (b) =>
      ((b[0] + b[3]) / 2) * V[0] +
      ((b[1] + b[4]) / 2) * V[1] +
      ((b[2] + b[5]) / 2) * V[2],
  );
  const succ = Array.from({ length: n }, () => []);
  const indeg = new Array(n).fill(0);
  const m = 0.2;
  for (let i = 0; i < n; i++) {
    const a = R[i];
    for (let j = i + 1; j < n; j++) {
      const c = R[j];
      if (
        a[2] <= c[0] + m ||
        c[2] <= a[0] + m ||
        a[3] <= c[1] + m ||
        c[3] <= a[1] + m
      )
        continue;
      let best = 0,
        s = 0;
      for (let ax = 0; ax < 3; ax++) {
        const w = Math.abs(V[ax]);
        if (w <= best) continue;
        if (B[j][ax] - B[i][ax + 3] >= -1e-6) {
          best = w;
          s = V[ax] > 0 ? -1 : 1;
        } else if (B[i][ax] - B[j][ax + 3] >= -1e-6) {
          best = w;
          s = V[ax] > 0 ? 1 : -1;
        }
      }
      if (!s) s = D[i] <= D[j] ? -1 : 1;
      if (s < 0) {
        succ[i].push(j);
        indeg[j]++;
      } else {
        succ[j].push(i);
        indeg[i]++;
      }
    }
  }
  const done = new Array(n).fill(false);
  const out = [];
  for (let step = 0; step < n; step++) {
    let pick = -1;
    for (let i = 0; i < n; i++)
      if (!done[i] && indeg[i] === 0 && (pick < 0 || D[i] < D[pick])) pick = i;
    if (pick < 0)
      for (let i = 0; i < n; i++)
        if (!done[i] && (pick < 0 || D[i] < D[pick])) pick = i;
    done[pick] = true;
    out.push(pick);
    for (const j of succ[pick]) indeg[j]--;
  }
  return out;
}
