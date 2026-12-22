/** Compile a compact millimetre plan into the editor project snapshot. */

import { furnitureSpec } from './furnitureCatalog.js';
import { furnitureInsideRoom, overlaps, polyArea, roomCenter, uid } from './geometry.js';

export const WALL_EXT = 180;
export const WALL_INT = 120;
const DOOR_LEN = 900;
const WINDOW_LEN = 1400;

const DEFAULT_SIZE = {
  living: { w: 5200, d: 4200 },
  dining: { w: 3400, d: 3000 },
  kitchen: { w: 3000, d: 2800 },
  master: { w: 4000, d: 3600 },
  bedroom: { w: 3400, d: 3200 },
  bath: { w: 2600, d: 2400 },
  study: { w: 2800, d: 2600 },
  balcony: { w: 3600, d: 1600 },
  foyer: { w: 2200, d: 1800 },
  parking: { w: 2800, d: 5200 },
  space: { w: 8000, d: 6000 },
};

const DEFAULT_FLOOR = {
  living: 'tile800',
  dining: 'tile800',
  kitchen: 'tile600',
  master: 'wood',
  bedroom: 'wood',
  bath: 'antislip',
  study: 'wood',
  balcony: 'walnut',
  foyer: 'tile800',
  parking: 'tile800',
  space: 'tile800',
};

export function defaultRoomSize(kind) {
  return DEFAULT_SIZE[kind] || DEFAULT_SIZE.space;
}

export function defaultRoomFloor(kind) {
  return DEFAULT_FLOOR[kind] || 'tile800';
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function roomPoly(room) {
  return {
    poly: [
      [room.x, room.y],
      [room.x + room.w, room.y],
      [room.x + room.w, room.y + room.d],
      [room.x, room.y + room.d],
    ],
    at: [room.x + room.w / 2, room.y + room.d / 2],
  };
}

function occupied(project, item) {
  return (project.furniture || []).some(other => {
    if (/^(window|door|rug)/.test(other.type || '')) return false;
    return overlaps(item, other);
  });
}

function placeInRoom(project, room, spec, rot = 0) {
  const polyRoom = roomPoly(room);
  const [cx, cy] = roomCenter(polyRoom);
  const margin = 80;
  const hw = spec.w / 2;
  const hh = spec.d / 2;
  const minX = room.x + hw + margin;
  const maxX = room.x + room.w - hw - margin;
  const minY = room.y + hh + margin;
  const maxY = room.y + room.d - hh - margin;
  const candidates = [];
  if (minX <= maxX && minY <= maxY) {
    for (let x = minX; x <= maxX; x += 120) {
      candidates.push([x, minY], [x, maxY]);
    }
    for (let y = minY; y <= maxY; y += 120) {
      candidates.push([minX, y], [maxX, y]);
    }
    candidates.push([cx, cy]);
    for (let y = minY; y <= maxY; y += 90) {
      for (let x = minX; x <= maxX; x += 90) candidates.push([x, y]);
    }
  } else {
    candidates.push([cx, cy]);
  }
  for (const [x, y] of candidates) {
    const item = { cx: Math.round(x / 10) * 10, cy: Math.round(y / 10) * 10, w: spec.w, d: spec.d, rot, type: spec.type };
    if (!furnitureInsideRoom(item, polyRoom, 60)) continue;
    if (occupied(project, item)) continue;
    return item;
  }
  return null;
}

function roomRect(room) {
  const x = Number(room.x) || 0;
  const y = Number(room.y) || 0;
  const w = Math.max(1600, Number(room.w) || defaultRoomSize(room.kind).w);
  const d = Math.max(1600, Number(room.d) || defaultRoomSize(room.kind).d);
  return { ...room, x, y, w, d };
}

function fillPackedRows(rooms) {
  const rows = [];
  for (const room of [...rooms].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find(entry => Math.abs(entry.y - room.y) < 40);
    if (row) row.rooms.push(room);
    else rows.push({ y: room.y, rooms: [room] });
  }
  let y = rows[0]?.y || 0;
  const width = Math.max(...rooms.map(room => room.x + room.w), 0);
  for (const row of rows) {
    const height = Math.max(...row.rooms.map(room => room.d));
    row.rooms.sort((a, b) => a.x - b.x);
    for (const room of row.rooms) {
      room.y = y;
      room.d = height;
    }
    const last = row.rooms.at(-1);
    if (last && last.x + last.w < width - 40) last.w += width - (last.x + last.w);
    y += height + WALL_INT;
  }
  return rooms;
}

export function packRooms(rooms) {
  const placed = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  const maxRow = 12000;
  let autoPacked = false;
  for (const raw of rooms) {
    const room = roomRect(raw);
    if (Number.isFinite(Number(raw.x)) && Number.isFinite(Number(raw.y))) {
      placed.push(room);
      continue;
    }
    autoPacked = true;
    if (x > 0 && x + room.w > maxRow) {
      x = 0;
      y += rowH + WALL_INT;
      rowH = 0;
    }
    placed.push({ ...room, x, y });
    x += room.w + WALL_INT;
    rowH = Math.max(rowH, room.d);
  }
  return autoPacked ? fillPackedRows(placed) : placed;
}

function bboxOf(rooms) {
  return {
    x0: Math.min(...rooms.map(room => room.x)),
    y0: Math.min(...rooms.map(room => room.y)),
    x1: Math.max(...rooms.map(room => room.x + room.w)),
    y1: Math.max(...rooms.map(room => room.y + room.d)),
  };
}

function overlap1d(a0, a1, b0, b1) {
  const start = Math.max(a0, b0);
  const end = Math.min(a1, b1);
  return end - start >= 800 ? { start, end } : null;
}

function adjacentPairs(rooms) {
  const pairs = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];
      const gapX = Math.abs((a.x + a.w) - b.x) <= WALL_INT + 20 || Math.abs((b.x + b.w) - a.x) <= WALL_INT + 20;
      const gapY = Math.abs((a.y + a.d) - b.y) <= WALL_INT + 20 || Math.abs((b.y + b.d) - a.y) <= WALL_INT + 20;
      if (gapX) {
        const span = overlap1d(a.y, a.y + a.d, b.y, b.y + b.d);
        if (span) pairs.push({ a, b, axis: 'v', span, wallX: a.x + a.w <= b.x ? a.x + a.w : b.x + b.w });
      } else if (gapY) {
        const span = overlap1d(a.x, a.x + a.w, b.x, b.x + b.w);
        if (span) pairs.push({ a, b, axis: 'h', span, wallY: a.y + a.d <= b.y ? a.y + a.d : b.y + b.d });
      }
    }
  }
  return pairs;
}

function doorOnHorizontal(x, y, len = DOOR_LEN) {
  return {
    name: 'Porte',
    rect: [x, y, x + len, y + WALL_INT],
    h: [x, y],
    c: [0, 1],
    o: [1, 0],
    len,
  };
}

function doorOnVertical(x, y, len = DOOR_LEN) {
  return {
    name: 'Porte',
    rect: [x, y, x + WALL_INT, y + len],
    h: [x, y],
    c: [1, 0],
    o: [0, 1],
    len,
  };
}

function coverSpan(a0, a1, b0, b1) {
  const start = Math.max(a0, b0);
  const end = Math.min(a1, b1);
  return end - start >= 20 ? { start, end } : null;
}

function coveredRanges(room, rooms, side) {
  const cuts = [];
  for (const other of rooms) {
    if (other === room) continue;
    if (side === 'n' && Math.abs((other.y + other.d) - room.y) <= WALL_INT + 20) {
      const span = coverSpan(room.x, room.x + room.w, other.x, other.x + other.w);
      if (span) cuts.push([span.start, span.end]);
    } else if (side === 's' && Math.abs((room.y + room.d) - other.y) <= WALL_INT + 20) {
      const span = coverSpan(room.x, room.x + room.w, other.x, other.x + other.w);
      if (span) cuts.push([span.start, span.end]);
    } else if (side === 'w' && Math.abs((other.x + other.w) - room.x) <= WALL_INT + 20) {
      const span = coverSpan(room.y, room.y + room.d, other.y, other.y + other.d);
      if (span) cuts.push([span.start, span.end]);
    } else if (side === 'e' && Math.abs((room.x + room.w) - other.x) <= WALL_INT + 20) {
      const span = coverSpan(room.y, room.y + room.d, other.y, other.y + other.d);
      if (span) cuts.push([span.start, span.end]);
    }
  }
  return cuts;
}

function subtractRanges(start, end, cuts) {
  let parts = [[start, end]];
  for (const [c0, c1] of cuts) {
    const next = [];
    for (const [a, b] of parts) {
      if (c1 <= a || c0 >= b) {
        next.push([a, b]);
        continue;
      }
      if (c0 > a) next.push([a, c0]);
      if (c1 < b) next.push([c1, b]);
    }
    parts = next;
  }
  return parts.filter(([a, b]) => b - a > 20);
}

function exposed(ranges, value) {
  return ranges.some(([a, b]) => value >= a - 1 && value <= b + 1);
}

function exteriorWalls(rooms) {
  const walls = [];
  for (const room of rooms) {
    const north = subtractRanges(room.x, room.x + room.w, coveredRanges(room, rooms, 'n'));
    const south = subtractRanges(room.x, room.x + room.w, coveredRanges(room, rooms, 's'));
    const west = subtractRanges(room.y, room.y + room.d, coveredRanges(room, rooms, 'w'));
    const east = subtractRanges(room.y, room.y + room.d, coveredRanges(room, rooms, 'e'));
    for (const [x0, x1] of north) walls.push([x0, room.y - WALL_EXT, x1, room.y, 'e']);
    for (const [x0, x1] of south) walls.push([x0, room.y + room.d, x1, room.y + room.d + WALL_EXT, 'e']);
    for (const [y0, y1] of west) walls.push([room.x - WALL_EXT, y0, room.x, y1, 'e']);
    for (const [y0, y1] of east) walls.push([room.x + room.w, y0, room.x + room.w + WALL_EXT, y1, 'e']);
    if (exposed(north, room.x) && exposed(west, room.y)) {
      walls.push([room.x - WALL_EXT, room.y - WALL_EXT, room.x, room.y, 'e']);
    }
    if (exposed(north, room.x + room.w) && exposed(east, room.y)) {
      walls.push([room.x + room.w, room.y - WALL_EXT, room.x + room.w + WALL_EXT, room.y, 'e']);
    }
    if (exposed(south, room.x) && exposed(west, room.y + room.d)) {
      walls.push([room.x - WALL_EXT, room.y + room.d, room.x, room.y + room.d + WALL_EXT, 'e']);
    }
    if (exposed(south, room.x + room.w) && exposed(east, room.y + room.d)) {
      walls.push([room.x + room.w, room.y + room.d, room.x + room.w + WALL_EXT, room.y + room.d + WALL_EXT, 'e']);
    }
  }
  return walls;
}

function southExteriorSpans(rooms) {
  const spans = [];
  for (const room of rooms) {
    for (const [x0, x1] of subtractRanges(room.x, room.x + room.w, coveredRanges(room, rooms, 's'))) {
      spans.push({ room, x0, x1, y: room.y + room.d });
    }
  }
  return spans;
}

function buildWalls(rooms) {
  const box = bboxOf(rooms);
  const walls = exteriorWalls(rooms);
  const doors = [];
  for (const pair of adjacentPairs(rooms)) {
    const mid = (pair.span.start + pair.span.end) / 2;
    const doorLen = Math.min(DOOR_LEN, Math.max(700, pair.span.end - pair.span.start - 80));
    if (pair.axis === 'h') {
      const y = pair.wallY;
      const doorX = Math.round(mid - doorLen / 2);
      walls.push([pair.span.start, y, doorX, y + WALL_INT, 'n']);
      walls.push([doorX + doorLen, y, pair.span.end, y + WALL_INT, 'n']);
      doors.push(doorOnHorizontal(doorX, y, doorLen));
    } else {
      const x = pair.wallX;
      const doorY = Math.round(mid - doorLen / 2);
      walls.push([x, pair.span.start, x + WALL_INT, doorY, 'n']);
      walls.push([x, doorY + doorLen, x + WALL_INT, pair.span.end, 'n']);
      doors.push(doorOnVertical(x, doorY, doorLen));
    }
  }
  const southSpans = southExteriorSpans(rooms);
  const livingSpan = southSpans.find(span => span.room.kind === 'living' || span.room.kind === 'foyer');
  const entrySpan = livingSpan || southSpans.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0];
  if (entrySpan && entrySpan.x1 - entrySpan.x0 >= DOOR_LEN + 80) {
    const entryX = Math.round((entrySpan.x0 + entrySpan.x1) / 2 - DOOR_LEN / 2);
    doors.push({
      ...doorOnHorizontal(entryX, entrySpan.y, DOOR_LEN),
      name: 'Entrée',
      rect: [entryX, entrySpan.y, entryX + DOOR_LEN, entrySpan.y + WALL_EXT],
      entry: true,
      o: [0, -1],
    });
    const wallIndex = walls.findIndex(wall => wall[4] === 'e' && wall[1] === entrySpan.y && wall[0] <= entryX && wall[2] >= entryX + DOOR_LEN);
    if (wallIndex >= 0) {
      const wall = walls[wallIndex];
      walls.splice(wallIndex, 1);
      if (entryX - wall[0] > 20) walls.push([wall[0], wall[1], entryX, wall[3], 'e']);
      if (wall[2] - (entryX + DOOR_LEN) > 20) walls.push([entryX + DOOR_LEN, wall[1], wall[2], wall[3], 'e']);
    }
  }

  const windows = [];
  for (const room of rooms) {
    if (!['living', 'bedroom', 'master', 'kitchen', 'dining', 'study'].includes(room.kind)) continue;
    const northOpen = subtractRanges(room.x, room.x + room.w, coveredRanges(room, rooms, 'n'));
    const open = northOpen.find(([x0, x1]) => x1 - x0 >= WINDOW_LEN + 400);
    if (open) {
      const x = Math.round((open[0] + open[1] - WINDOW_LEN) / 2);
      windows.push([x, room.y - WALL_EXT, x + WINDOW_LEN, room.y]);
    }
  }
  return { walls: walls.filter(wall => wall[2] - wall[0] > 20 && wall[3] - wall[1] > 20), doors, windows, box };
}

function architectureRooms(rooms) {
  return rooms.map(room => ({
    id: room.id,
    name: room.label || room.name || room.id,
    poly: [
      [room.x, room.y],
      [room.x + room.w, room.y],
      [room.x + room.w, room.y + room.d],
      [room.x, room.y + room.d],
    ],
    mat: room.floor || defaultRoomFloor(room.kind),
    at: [Math.round(room.x + room.w / 2), Math.round(room.y + room.d / 2)],
  }));
}

export function compileCompactPlan(spec = {}, context = {}) {
  const locale = context.locale || 'fr';
  const rooms = packRooms((spec.rooms || []).map((room, index) => ({
    id: String(room.id || room.kind || `room${index + 1}`).slice(0, 24),
    kind: room.kind || 'space',
    label: room.label || room.name || room.id,
    floor: room.floor || room.mat,
    x: room.x,
    y: room.y,
    w: room.w ?? room.width,
    d: room.d ?? room.depth ?? room.h,
  })));
  if (!rooms.length) {
    rooms.push({ id: 'space', kind: 'space', label: locale.startsWith('fr') ? 'Espace' : 'Space', ...defaultRoomSize('space'), x: 0, y: 0, floor: 'tile800' });
  }
  const { walls, doors, windows } = buildWalls(rooms);
  const project = {
    layoutType: spec.layoutType || 'empty',
    furniture: [],
    rooms: Object.fromEntries(rooms.map(room => [room.id, { name: room.label || room.id, mat: room.floor || defaultRoomFloor(room.kind) }])),
    architecture: {
      version: 2,
      walls,
      windows,
      doors,
      slides: [],
      rooms: architectureRooms(rooms),
    },
    demolished: [],
    measures: [],
    archVersion: 0,
    compiled: true,
  };

  const pending = [...(spec.items || spec.furniture || [])].sort((a, b) => {
    const specA = furnitureSpec(a.type || a.kind);
    const specB = furnitureSpec(b.type || b.kind);
    return ((specB?.w || 0) * (specB?.d || 0)) - ((specA?.w || 0) * (specA?.d || 0));
  });
  for (const item of pending) {
    const type = item.type || item.kind;
    const specItem = furnitureSpec(type);
    if (!specItem) continue;
    const room = rooms.find(entry => entry.id === item.room || entry.label === item.room || entry.kind === item.room) || rooms[0];
    const size = {
      type: specItem.type,
      w: Number(item.w) > 0 ? Number(item.w) : specItem.w,
      d: Number(item.d) > 0 ? Number(item.d) : specItem.d,
    };
    if (Number.isFinite(Number(item.x)) && Number.isFinite(Number(item.y))) {
      const relative = { cx: Math.round(room.x + Number(item.x)), cy: Math.round(room.y + Number(item.y)) };
      const absolute = { cx: Math.round(Number(item.x)), cy: Math.round(Number(item.y)) };
      const inside = point => point.cx >= room.x && point.cx <= room.x + room.w && point.cy >= room.y && point.cy <= room.y + room.d;
      const chosen = inside(relative) ? relative : inside(absolute) ? absolute : null;
      if (chosen) {
        project.furniture.push({
          id: uid('f'),
          type: specItem.type,
          name: item.label || item.name || specItem.name,
          cx: chosen.cx,
          cy: chosen.cy,
          w: size.w,
          d: size.d,
          rot: Number(item.rot) || 0,
          color: specItem.color,
        });
        continue;
      }
    }
    const placed = placeInRoom(project, room, size, Number(item.rot) || 0);
    if (!placed) continue;
    project.furniture.push({
      id: uid('f'),
      type: specItem.type,
      name: item.label || item.name || specItem.name,
      cx: placed.cx,
      cy: placed.cy,
      w: size.w,
      d: size.d,
      rot: Number(item.rot) || 0,
      color: specItem.color,
    });
  }
  return project;
}

export function roomsFromProject(project) {
  return (project.architecture?.rooms || []).map(room => {
    const xs = (room.poly || []).map(point => point[0]);
    const ys = (room.poly || []).map(point => point[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return {
      id: room.id,
      kind: room.id,
      label: project.rooms?.[room.id]?.name || room.name,
      floor: project.rooms?.[room.id]?.mat || room.mat,
      x,
      y,
      w: Math.max(...xs) - x,
      d: Math.max(...ys) - y,
      areaM2: Number((polyArea(room.poly || []) / 1e6).toFixed(2)),
    };
  });
}

export function exportCompactPlan(project) {
  const rooms = roomsFromProject(project);
  const items = (project.furniture || [])
    .filter(item => !/^(window|door)/.test(item.type || ''))
    .map(item => {
      const room = rooms.find(entry => item.cx >= entry.x && item.cx <= entry.x + entry.w && item.cy >= entry.y && item.cy <= entry.y + entry.d) || rooms[0];
      return {
        type: item.type,
        room: room?.id,
        label: item.name,
        x: Math.round((item.cx || 0) - (room?.x || 0)),
        y: Math.round((item.cy || 0) - (room?.y || 0)),
        w: item.w,
        d: item.d,
        rot: item.rot || 0,
      };
    });
  const box = rooms.length ? bboxOf(rooms) : { x0: 0, y0: 0, x1: 0, y1: 0 };
  return {
    v: 1,
    unit: 'mm',
    layoutType: project.layoutType,
    house: { w: box.x1 - box.x0, d: box.y1 - box.y0 },
    rooms: rooms.map(room => ({
      id: room.id,
      label: room.label,
      kind: room.kind,
      x: room.x,
      y: room.y,
      w: room.w,
      d: room.d,
      areaM2: room.areaM2,
      floor: room.floor,
    })),
    measures: (project.measures || []).map(measure => ({
      lengthMm: Math.round(Number(measure.label) > 0 ? Number(measure.label) : Math.hypot((measure.b?.x || 0) - (measure.a?.x || 0), (measure.b?.y || 0) - (measure.a?.y || 0))),
      a: measure.a,
      b: measure.b,
    })),
    items,
  };
}

export function rebuildFromRooms(project, rooms, items) {
  return compileCompactPlan({ rooms, items: items || exportCompactPlan(project).items, layoutType: project.layoutType || 'empty' });
}

export { clone };
