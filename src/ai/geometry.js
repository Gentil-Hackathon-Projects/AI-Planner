/** Millimetre geometry helpers for AI placement. */

export function bbox(poly = []) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function polyArea(poly = []) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function centroid(poly = []) {
  if (!poly.length) return [0, 0];
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}

export function pointInPoly(x, y, poly = []) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function aabb(item) {
  const a = (Number(item.rot) || 0) * Math.PI / 180;
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const hw = (Number(item.w) || 0) / 2 * c + (Number(item.d) || 0) / 2 * s;
  const hh = (Number(item.w) || 0) / 2 * s + (Number(item.d) || 0) / 2 * c;
  return { hw, hh, x0: item.cx - hw, y0: item.cy - hh, x1: item.cx + hw, y1: item.cy + hh };
}

export function overlaps(a, b, gap = 40) {
  const A = aabb(a), B = aabb(b);
  return A.x0 < B.x1 + gap && A.x1 + gap > B.x0 && A.y0 < B.y1 + gap && A.y1 + gap > B.y0;
}

export function furnitureInsideRoom(item, room, margin = 80) {
  const box = aabb(item);
  const corners = [[box.x0 + margin, box.y0 + margin], [box.x1 - margin, box.y0 + margin], [box.x1 - margin, box.y1 - margin], [box.x0 + margin, box.y1 - margin]];
  return corners.every(([x, y]) => pointInPoly(x, y, room.poly || []));
}

export function roomCenter(room) {
  if (Array.isArray(room?.at) && room.at.length === 2) return room.at;
  return centroid(room?.poly || []);
}

let seq = 1;
export function uid(prefix = 'j') {
  return `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;
}
