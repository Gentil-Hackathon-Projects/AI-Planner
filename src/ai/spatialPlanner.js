/** Spatial plan analyzer and non-overlapping room placement engine. */

import { roomsFromProject } from './compilePlan.js';

const WALL_GAP = 120;
const MIN_VOID = 1400;

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

function rectsOverlap(a, b, pad = 0) {
  return a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.d - pad && a.y + a.d > b.y + pad;
}

function overlapSpan(a0, a1, b0, b1) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function sharedWallLength(candidate, rooms) {
  let total = 0;
  const adjacent = [];
  for (const room of rooms) {
    const gapH = Math.min(Math.abs((candidate.x + candidate.w) - room.x), Math.abs((room.x + room.w) - candidate.x));
    const gapV = Math.min(Math.abs((candidate.y + candidate.d) - room.y), Math.abs((room.y + room.d) - candidate.y));
    if (gapH <= WALL_GAP + 40) {
      const span = overlapSpan(candidate.y, candidate.y + candidate.d, room.y, room.y + room.d);
      if (span >= 600) {
        total += span;
        adjacent.push(room.id);
      }
    } else if (gapV <= WALL_GAP + 40) {
      const span = overlapSpan(candidate.x, candidate.x + candidate.w, room.x, room.x + room.w);
      if (span >= 600) {
        total += span;
        adjacent.push(room.id);
      }
    }
  }
  return { total, adjacent };
}

function cornerLabel(cx, cy, box) {
  const midX = (box.x0 + box.x1) / 2;
  const midY = (box.y0 + box.y1) / 2;
  const vert = cy <= midY ? 'top' : 'bottom';
  const horiz = cx <= midX ? 'left' : 'right';
  return `${vert}-${horiz}`;
}

function findEmptyVoids(rooms, box) {
  if (!rooms.length) return [];
  const xs = [...new Set([box.x0, box.x1, ...rooms.flatMap(r => [r.x, r.x + r.w])])].sort((a, b) => a - b);
  const ys = [...new Set([box.y0, box.y1, ...rooms.flatMap(r => [r.y, r.y + r.d])])].sort((a, b) => a - b);
  const cols = xs.length - 1;
  const rows = ys.length - 1;
  if (cols <= 0 || rows <= 0) return [];

  const grid = Array.from({ length: rows }, (_, ry) => {
    const cy = (ys[ry] + ys[ry + 1]) / 2;
    return Array.from({ length: cols }, (_, cx) => {
      const midX = (xs[cx] + xs[cx + 1]) / 2;
      return rooms.some(r => midX >= r.x && midX <= r.x + r.w && cy >= r.y && cy <= r.y + r.d);
    });
  });

  const voids = [];
  const seen = new Set();
  for (let r0 = 0; r0 < rows; r0++) {
    for (let c0 = 0; c0 < cols; c0++) {
      if (grid[r0][c0]) continue;
      let maxC = cols;
      for (let r1 = r0; r1 < rows; r1++) {
        let c1 = c0;
        while (c1 < maxC && !grid[r1][c1]) c1++;
        maxC = c1;
        if (maxC <= c0) break;
        const rect = {
          x: xs[c0],
          y: ys[r0],
          w: xs[maxC] - xs[c0],
          d: ys[r1 + 1] - ys[r0],
        };
        if (rect.w >= MIN_VOID && rect.d >= MIN_VOID) {
          const key = `${rect.x}:${rect.y}:${rect.w}:${rect.d}`;
          if (!seen.has(key)) {
            seen.add(key);
            const adj = sharedWallLength(rect, rooms);
            voids.push({
              ...rect,
              area: rect.w * rect.d,
              corner: cornerLabel(rect.x + rect.w / 2, rect.y + rect.d / 2, box),
              adjacentTo: adj.adjacent,
            });
          }
        }
      }
    }
  }
  return voids.sort((a, b) => b.area - a.area).slice(0, 6);
}

function sideCrowding(rooms, furniture, box) {
  const midX = (box.x0 + box.x1) / 2;
  const midY = (box.y0 + box.y1) / 2;
  const sides = { top: 0, bottom: 0, left: 0, right: 0 };
  const corners = { 'top-left': 0, 'top-right': 0, 'bottom-left': 0, 'bottom-right': 0 };

  for (const r of rooms) {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.d / 2;
    if (cy < midY) sides.top += 2;
    else sides.bottom += 2;
    if (cx < midX) sides.left += 2;
    else sides.right += 2;
    corners[cornerLabel(cx, cy, box)] += 2;
  }
  for (const f of furniture) {
    const cx = Number(f.cx) || 0;
    const cy = Number(f.cy) || 0;
    if (cy < midY) sides.top += 1;
    else sides.bottom += 1;
    if (cx < midX) sides.left += 1;
    else sides.right += 1;
    corners[cornerLabel(cx, cy, box)] += 1;
  }
  return { sides, corners };
}

export function analyzePlanSpatial(project) {
  const rooms = roomsFromProject(project);
  const furniture = (project?.furniture || []).filter(f => !/^(window|door)/.test(f.type || ''));
  if (!rooms.length) {
    return {
      bounds: { x0: 0, y0: 0, x1: 0, y1: 0, w: 0, d: 0 },
      rooms: [],
      emptyVoids: [],
      crowding: { sides: { top: 0, bottom: 0, left: 0, right: 0 }, corners: {} },
      leastCrowdedSide: 'right',
      leastCrowdedCorner: 'top-right',
    };
  }
  const box = {
    x0: Math.min(...rooms.map(r => r.x)),
    y0: Math.min(...rooms.map(r => r.y)),
    x1: Math.max(...rooms.map(r => r.x + r.w)),
    y1: Math.max(...rooms.map(r => r.y + r.d)),
  };
  box.w = box.x1 - box.x0;
  box.d = box.y1 - box.y0;

  const roomDetails = rooms.map(r => {
    const count = furniture.filter(f => f.cx >= r.x && f.cx <= r.x + r.w && f.cy >= r.y && f.cy <= r.y + r.d).length;
    return {
      id: r.id,
      label: r.label,
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.w),
      d: Math.round(r.d),
      furnitureCount: count,
      corner: cornerLabel(r.x + r.w / 2, r.y + r.d / 2, box),
    };
  });

  const emptyVoids = findEmptyVoids(rooms, box);
  const crowding = sideCrowding(rooms, furniture, box);
  const leastCrowdedSide = Object.entries(crowding.sides).sort((a, b) => a[1] - b[1])[0][0];
  const leastCrowdedCorner = Object.entries(crowding.corners).sort((a, b) => a[1] - b[1])[0][0];

  return {
    bounds: box,
    rooms: roomDetails,
    emptyVoids,
    crowding,
    leastCrowdedSide,
    leastCrowdedCorner,
  };
}

export function parseSpatialHint(hintText = '') {
  const text = fold(hintText);
  return {
    wantsCorner: /\b(corner|coin|angle|recoin)\b/.test(text),
    wantsEmpty: /\b(empty|vide|free|libre|open|place|creux)\b/.test(text),
    dirX: /\b(left|gauche|west|ouest)\b/.test(text) ? 'left' : /\b(right|droite|east|est)\b/.test(text) ? 'right' : null,
    dirY: /\b(top|haut|north|nord|up)\b/.test(text) ? 'top' : /\b(bottom|bas|south|sud|down)\b/.test(text) ? 'bottom' : null,
  };
}

export function findBestRoomPlacement(project, size = { w: 3400, d: 3200 }, hintText = '') {
  const rooms = roomsFromProject(project);
  const w = Math.max(1600, Number(size.w) || 3400);
  const d = Math.max(1600, Number(size.d) || 3200);
  if (!rooms.length) return { x: 0, y: 0, w, d, adjacentTo: [], reason: 'origin' };

  const analysis = analyzePlanSpatial(project);
  const box = analysis.bounds;
  const hint = parseSpatialHint(hintText);
  const candidates = [];

  const addCandidate = (cand, baseScore, reason) => {
    const rect = {
      x: Math.round(cand.x / 10) * 10,
      y: Math.round(cand.y / 10) * 10,
      w: Math.round(cand.w / 10) * 10,
      d: Math.round(cand.d / 10) * 10,
    };
    if (rooms.some(r => rectsOverlap(rect, r, 40))) return;
    const adj = sharedWallLength(rect, rooms);
    if (adj.total < 600) return;

    const corner = cornerLabel(rect.x + rect.w / 2, rect.y + rect.d / 2, box);
    const crowd = analysis.crowding.corners[corner] ?? 0;
    const newBox = {
      x0: Math.min(box.x0, rect.x),
      y0: Math.min(box.y0, rect.y),
      x1: Math.max(box.x1, rect.x + rect.w),
      y1: Math.max(box.y1, rect.y + rect.d),
    };
    const expansion = ((newBox.x1 - newBox.x0) * (newBox.y1 - newBox.y0)) - (box.w * box.d);

    let score = baseScore;
    score += Math.min(800, adj.total / 10);
    score -= crowd * 140;
    score -= expansion / 250000;
    if (hint.dirX && corner.endsWith(hint.dirX)) score += 900;
    if (hint.dirY && corner.startsWith(hint.dirY)) score += 900;
    if (hint.dirX && !corner.endsWith(hint.dirX)) score -= 450;
    if (hint.dirY && !corner.startsWith(hint.dirY)) score -= 450;
    const aligned = rooms.some(room => Math.abs(room.y - rect.y) < 20 || Math.abs((room.y + room.d) - (rect.y + rect.d)) < 20
      || Math.abs(room.x - rect.x) < 20 || Math.abs((room.x + room.w) - (rect.x + rect.w)) < 20);
    if (aligned) score += 260;
    const longStrip = box.w / Math.max(1, box.d) > 1.7 && rect.x + rect.w > box.x1 + 40;
    const tallStrip = box.d / Math.max(1, box.w) > 1.7 && rect.y + rect.d > box.y1 + 40;
    if (longStrip || tallStrip) score -= 1400;

    candidates.push({ ...rect, adjacentTo: adj.adjacent, corner, score, reason });
  };

  // 1. Internal empty voids / notched corners inside the existing footprint
  for (const v of analysis.emptyVoids) {
    const fitW = Math.min(w, Math.max(2000, v.w - WALL_GAP));
    const fitD = Math.min(d, Math.max(2000, v.d - WALL_GAP));
    const voidBonus = (hint.wantsCorner || hint.wantsEmpty) ? 2600 : 1800;

    // Try aligning inside the void at each corner of the void
    const xs = [v.x, v.x + v.w - fitW];
    const ys = [v.y, v.y + v.d - fitD];
    for (const cx of xs) {
      for (const cy of ys) {
        addCandidate({ x: cx, y: cy, w: fitW, d: fitD }, voidBonus, 'empty-corner-void');
      }
    }
    // Also try extending slightly outward from the void if the void is smaller than requested
    if (v.w < w + WALL_GAP || v.d < d + WALL_GAP) {
      addCandidate({ x: v.x, y: v.y, w, d }, voidBonus - 500, 'empty-corner-extend');
      addCandidate({ x: v.x + v.w - w, y: v.y, w, d }, voidBonus - 500, 'empty-corner-extend');
      addCandidate({ x: v.x, y: v.y + v.d - d, w, d }, voidBonus - 500, 'empty-corner-extend');
      addCandidate({ x: v.x + v.w - w, y: v.y + v.d - d, w, d }, voidBonus - 500, 'empty-corner-extend');
    }
  }

  // 2. Exterior adjacent slots around each existing room (all 4 sides, corner-aligned)
  for (const r of rooms) {
    const slots = [
      { x: r.x + r.w + WALL_GAP, y: r.y, w, d },
      { x: r.x + r.w + WALL_GAP, y: r.y + r.d - d, w, d },
      { x: r.x - w - WALL_GAP, y: r.y, w, d },
      { x: r.x - w - WALL_GAP, y: r.y + r.d - d, w, d },
      { x: r.x, y: r.y + r.d + WALL_GAP, w, d },
      { x: r.x + r.w - w, y: r.y + r.d + WALL_GAP, w, d },
      { x: r.x, y: r.y - d - WALL_GAP, w, d },
      { x: r.x + r.w - w, y: r.y - d - WALL_GAP, w, d },
    ];
    for (const slot of slots) {
      addCandidate(slot, 400, 'exterior-least-crowded');
    }
  }

  if (!candidates.length) {
    return { x: box.x1 + WALL_GAP, y: box.y0, w, d, adjacentTo: [], reason: 'fallback-right' };
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

export function formatSpatialPromptSummary(project) {
  const s = analyzePlanSpatial(project);
  if (!s.rooms.length) return 'Plan is currently empty (0 rooms).';
  const lines = [
    `House bounding box: x=[${s.bounds.x0}..${s.bounds.x1}], y=[${s.bounds.y0}..${s.bounds.y1}] (${s.bounds.w}x${s.bounds.d} mm).`,
    `Rooms (${s.rooms.length}): ${s.rooms.map(r => `${r.id}("${r.label}", x=${r.x}, y=${r.y}, w=${r.w}, d=${r.d}, corner=${r.corner}, items=${r.furnitureCount})`).join('; ')}.`,
    `Crowding by corner (lower = emptier): ${Object.entries(s.crowding.corners).map(([k, v]) => `${k}:${v}`).join(', ')}. Least crowded side: ${s.leastCrowdedSide}, corner: ${s.leastCrowdedCorner}.`,
  ];
  if (s.emptyVoids.length) {
    lines.push(`Empty spaces/corners inside bounds: ${s.emptyVoids.map(v => `${v.corner} at (x=${v.x}, y=${v.y}, w=${v.w}, d=${v.d}) bordering [${v.adjacentTo.join(',')}]`).join('; ')}.`);
  }
  return lines.join('\n');
}
