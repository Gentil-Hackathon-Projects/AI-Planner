import { furnitureSpec, libraryCatalog, resolveFinish, resolveFurnitureType, resolveRoomKind, ROOM_ALIASES, ROOM_PRESETS } from './furnitureCatalog.js';
import { bbox, furnitureInsideRoom, overlaps, polyArea, roomCenter, uid } from './geometry.js';

const SKIP_OVERLAP = /^(window|door|wall|rug)/;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function roomsOf(project) {
  const architectureRooms = project.architecture?.rooms || [];
  return architectureRooms.map(room => ({
    ...room,
    name: project.rooms?.[room.id]?.name || room.name,
    mat: project.rooms?.[room.id]?.mat || room.mat,
  }));
}

function furnitureInRoom(project, room) {
  return (project.furniture || []).filter(item => {
    if (SKIP_OVERLAP.test(item.type || '')) return false;
    return furnitureInsideRoom({ ...item, rot: item.rot || 0 }, room, 0) || pointNearRoom(item, room);
  });
}

function pointNearRoom(item, room) {
  const [cx, cy] = roomCenter(room);
  return Math.hypot((item.cx || 0) - cx, (item.cy || 0) - cy) < 2500 && furnitureInsideRoom(item, { ...room, poly: expandPoly(room.poly) }, 0);
}

function expandPoly(poly = []) {
  if (poly.length < 3) return poly;
  const [cx, cy] = roomCenter({ poly });
  return poly.map(([x, y]) => [cx + (x - cx) * 1.04, cy + (y - cy) * 1.04]);
}

export function findRooms(project, query) {
  const rooms = roomsOf(project);
  if (!query) return rooms;
  const q = String(query).trim().toLowerCase();
  const exact = rooms.filter(room => String(room.id).toLowerCase() === q || String(room.name).toLowerCase() === q);
  if (exact.length) return exact;
  const named = rooms.filter(room => String(room.name).toLowerCase().includes(q) || String(room.id).toLowerCase().includes(q));
  if (named.length) return named;
  const kind = resolveRoomKind(query);
  if (!kind) return [];
  return rooms.filter(room => roomMatchesKind(room, kind));
}

function foldName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

function roomMatchesKind(room, kind) {
  const hay = foldName(`${room.id} ${room.name}`);
  const aliases = ROOM_ALIASES[kind] || [];
  if (aliases.some(alias => hay.includes(foldName(alias)))) return true;
  if (kind === 'bath') return /bath|bain|wc|toilet/.test(hay);
  if (kind === 'master') return /master|principal|parental|master bedroom|master bedroom/.test(hay);
  if (kind === 'bedroom') return /bed|chambre|kid|child/.test(hay) && !/bath|bain/.test(hay);
  if (kind === 'living') return /living|living room|living room|salon/.test(hay);
  if (kind === 'dining') return /dining|manger|dining room|dining/.test(hay);
  if (kind === 'kitchen') return /kitchen|cuisine/.test(hay);
  if (kind === 'balcony') return /balcony|balcony|balcony|balcon/.test(hay);
  if (kind === 'foyer') return /foyer|entry|entree|foyer|foyer|hall/.test(hay);
  if (kind === 'study') return /study|office|bureau|study|study/.test(hay);
  return false;
}

function preferredRoom(project, type, roomQuery) {
  if (roomQuery) {
    const matches = findRooms(project, roomQuery);
    if (matches.length) return matches[0];
  }
  const spec = furnitureSpec(type);
  const rooms = roomsOf(project);
  if (spec?.rooms?.length) {
    for (const kind of spec.rooms) {
      const found = rooms.find(room => roomMatchesKind(room, kind));
      if (found) return found;
    }
  }
  return rooms[0] || null;
}

function collides(project, candidate, ignoreId) {
  return (project.furniture || []).some(item => {
    if (item.id === ignoreId) return false;
    if (SKIP_OVERLAP.test(item.type || '') || SKIP_OVERLAP.test(candidate.type || '')) return false;
    return overlaps(candidate, item);
  });
}

export function findPlacement(project, room, spec, rot = 0) {
  const [cx, cy] = roomCenter(room);
  const box = room.poly?.length ? room.poly : null;
  const xs = box ? box.map(point => point[0]) : [cx - 2000, cx + 2000];
  const ys = box ? box.map(point => point[1]) : [cy - 2000, cy + 2000];
  const minX = Math.min(...xs) + spec.w / 2 + 80;
  const maxX = Math.max(...xs) - spec.w / 2 - 80;
  const minY = Math.min(...ys) + spec.d / 2 + 80;
  const maxY = Math.max(...ys) - spec.d / 2 - 80;
  const candidates = [];
  if (minX <= maxX && minY <= maxY) {
    for (let x = minX; x <= maxX; x += 120) candidates.push([x, minY], [x, maxY]);
    for (let y = minY; y <= maxY; y += 120) candidates.push([minX, y], [maxX, y]);
    candidates.push([cx, cy]);
    for (let y = minY; y <= maxY; y += 90) {
      for (let x = minX; x <= maxX; x += 90) candidates.push([x, y]);
    }
  } else {
    candidates.push([cx, cy]);
  }
  for (const [x, y] of candidates) {
    const item = { cx: Math.round(x / 10) * 10, cy: Math.round(y / 10) * 10, w: spec.w, d: spec.d, rot, type: spec.type };
    if (room.poly?.length && !furnitureInsideRoom(item, room, 60)) continue;
    if (!collides(project, item)) return item;
  }
  return { cx: Math.round(cx / 10) * 10, cy: Math.round(cy / 10) * 10, w: spec.w, d: spec.d, rot, type: spec.type };
}

function ensureProject(project) {
  if (!project || !Array.isArray(project.furniture) || !project.rooms) throw new Error('Invalid project snapshot');
  if (!project.architecture) project.architecture = { rooms: [] };
  if (!Array.isArray(project.architecture.rooms)) project.architecture.rooms = [];
  return project;
}

function measureLength(measure) {
  if (Number(measure?.label) > 0) return Math.round(Number(measure.label));
  const a = measure?.a || {}, b = measure?.b || {};
  return Math.round(Math.hypot((b.x || 0) - (a.x || 0), (b.y || 0) - (a.y || 0)));
}

export function inspectPlan(project) {
  const rooms = roomsOf(project).map(room => {
    const poly = room.poly || [];
    const [x0, y0, x1, y1] = poly.length ? bbox(poly) : [0, 0, 0, 0];
    return {
      id: room.id,
      name: room.name,
      mat: room.mat,
      x: x0,
      y: y0,
      w: x1 - x0,
      d: y1 - y0,
      areaM2: Number((polyArea(poly) / 1e6).toFixed(2)),
      furniture: furnitureInRoom(project, room).map(item => ({
        id: item.id, type: item.type, name: item.name, w: item.w, d: item.d, cx: item.cx, cy: item.cy, rot: item.rot || 0,
      })),
    };
  });
  const measures = (project.measures || []).map((measure, index) => ({
    index,
    lengthMm: measureLength(measure),
    a: measure.a,
    b: measure.b,
  }));
  return {
    layoutType: project.layoutType,
    roomCount: rooms.length,
    furnitureCount: (project.furniture || []).filter(item => !SKIP_OVERLAP.test(item.type || '')).length,
    netFloorM2: Number(rooms.reduce((sum, room) => sum + room.areaM2, 0).toFixed(2)),
    rooms,
    measures,
    catalog: libraryCatalog(),
  };
}

export function addFurniture(project, input = {}) {
  ensureProject(project);
  const type = resolveFurnitureType(input.type || input.name);
  const spec = furnitureSpec(type);
  if (!spec) return { ok: false, error: `Unknown furniture type: ${input.type || input.name}` };
  const count = Math.max(1, Math.min(8, Number(input.count) || 1));
  const room = preferredRoom(project, type, input.room);
  if (!room) return { ok: false, error: 'No room available to place furniture' };
  const added = [];
  for (let i = 0; i < count; i++) {
    const spot = findPlacement(project, room, spec, Number(input.rot) || 0);
    const item = {
      id: uid('f'),
      type,
      name: input.name && count === 1 ? String(input.name).slice(0, 40) : spec.name,
      cx: spot.cx,
      cy: spot.cy,
      w: Number(input.w) > 0 ? Number(input.w) : spec.w,
      d: Number(input.d) > 0 ? Number(input.d) : spec.d,
      rot: Number(input.rot) || 0,
      color: spec.color,
    };
    if (type === 'rug') project.furniture.unshift(item);
    else project.furniture.push(item);
    added.push({ id: item.id, type: item.type, room: room.name, cx: item.cx, cy: item.cy });
  }
  return { ok: true, added, room: { id: room.id, name: room.name } };
}

function matchFurniture(project, input = {}) {
  const items = project.furniture || [];
  if (input.id) return items.filter(item => item.id === input.id);
  const type = input.type ? resolveFurnitureType(input.type) : null;
  let list = items.filter(item => !SKIP_OVERLAP.test(item.type || '') || type === item.type);
  if (type) list = list.filter(item => item.type === type);
  if (input.room) {
    const rooms = findRooms(project, input.room);
    if (rooms.length) {
      const ids = new Set(rooms.flatMap(room => furnitureInRoom(project, room).map(item => item.id)));
      list = list.filter(item => ids.has(item.id));
    }
  }
  if (input.name) {
    const q = String(input.name).toLowerCase();
    list = list.filter(item => String(item.name).toLowerCase().includes(q) || item.type === q);
  }
  return list;
}

export function removeFurniture(project, input = {}) {
  ensureProject(project);
  const matches = matchFurniture(project, input);
  if (!matches.length) return { ok: false, error: 'No matching furniture found' };
  const ids = new Set(matches.map(item => item.id));
  project.furniture = project.furniture.filter(item => !ids.has(item.id));
  return { ok: true, removed: matches.map(item => ({ id: item.id, type: item.type, name: item.name })) };
}

export function moveFurniture(project, input = {}) {
  ensureProject(project);
  const matches = matchFurniture(project, input);
  if (!matches.length) return { ok: false, error: 'No matching furniture found' };
  const item = matches[0];
  if (Number.isFinite(Number(input.cx)) && Number.isFinite(Number(input.cy))) {
    item.cx = Math.round(Number(input.cx));
    item.cy = Math.round(Number(input.cy));
  } else {
    const room = preferredRoom(project, item.type, input.toRoom || input.room);
    if (!room) return { ok: false, error: 'Target room not found' };
    const spec = { type: item.type, w: item.w, d: item.d };
    const spot = findPlacement(project, room, spec, item.rot || 0);
    item.cx = spot.cx;
    item.cy = spot.cy;
  }
  return { ok: true, moved: { id: item.id, type: item.type, cx: item.cx, cy: item.cy } };
}

export function rotateFurniture(project, input = {}) {
  ensureProject(project);
  const matches = matchFurniture(project, input);
  if (!matches.length) return { ok: false, error: 'No matching furniture found' };
  const degrees = Number(input.degrees);
  if (!Number.isFinite(degrees)) return { ok: false, error: 'degrees is required' };
  for (const item of matches) item.rot = ((Number(item.rot) || 0) + degrees) % 360;
  return { ok: true, rotated: matches.map(item => ({ id: item.id, rot: item.rot })) };
}

export function renameRoom(project, input = {}) {
  ensureProject(project);
  const rooms = findRooms(project, input.room || input.id);
  if (!rooms.length) return { ok: false, error: 'Room not found' };
  const name = String(input.name || '').trim().slice(0, 40);
  if (!name) return { ok: false, error: 'New room name required' };
  const room = rooms[0];
  project.rooms[room.id] = { ...(project.rooms[room.id] || {}), name, mat: project.rooms[room.id]?.mat || room.mat };
  const arch = project.architecture.rooms.find(entry => entry.id === room.id);
  if (arch) arch.name = name;
  return { ok: true, room: { id: room.id, name } };
}

export function setRoomFinish(project, input = {}) {
  ensureProject(project);
  const finish = resolveFinish(input.finish || input.mat);
  if (!finish) return { ok: false, error: 'Unknown floor finish' };
  const rooms = input.room ? findRooms(project, input.room) : roomsOf(project);
  if (!rooms.length) return { ok: false, error: 'Room not found' };
  for (const room of rooms) {
    project.rooms[room.id] = { ...(project.rooms[room.id] || {}), name: project.rooms[room.id]?.name || room.name, mat: finish };
    const arch = project.architecture.rooms.find(entry => entry.id === room.id);
    if (arch) arch.mat = finish;
  }
  return { ok: true, finish, rooms: rooms.map(room => room.id) };
}

export function clearFurniture(project, input = {}) {
  ensureProject(project);
  if (input.room) {
    const rooms = findRooms(project, input.room);
    if (!rooms.length) return { ok: false, error: 'Room not found' };
    const ids = new Set(rooms.flatMap(room => furnitureInRoom(project, room).map(item => item.id)));
    const before = project.furniture.length;
    project.furniture = project.furniture.filter(item => !ids.has(item.id) || SKIP_OVERLAP.test(item.type || ''));
    return { ok: true, removed: before - project.furniture.length, room: rooms[0].name };
  }
  const kept = project.furniture.filter(item => /^(window|door)/.test(item.type || ''));
  const removed = project.furniture.length - kept.length;
  project.furniture = kept;
  return { ok: true, removed };
}

export function furnishRoom(project, input = {}) {
  ensureProject(project);
  const rooms = findRooms(project, input.room);
  const room = rooms[0] || preferredRoom(project, 'sofa', input.room);
  if (!room) return { ok: false, error: 'Room not found' };
  const kind = resolveRoomKind(input.room || room.name) || resolveRoomKind(room.id) || 'living';
  const preset = ROOM_PRESETS[kind] || ROOM_PRESETS.living;
  if (input.replace) clearFurniture(project, { room: room.id });
  const added = [];
  for (const type of preset) {
    const result = addFurniture(project, { type, room: room.id });
    if (result.ok) added.push(...result.added);
  }
  return { ok: true, room: { id: room.id, name: room.name }, added };
}

export function applyTool(project, name, input, context = {}) {
  const working = project;
  switch (name) {
    case 'inspect_plan':
      return { result: inspectPlan(working), project: working, clientActions: [] };
    case 'add_furniture':
      return { result: addFurniture(working, input), project: working, clientActions: [] };
    case 'remove_furniture':
      return { result: removeFurniture(working, input), project: working, clientActions: [] };
    case 'move_furniture':
      return { result: moveFurniture(working, input), project: working, clientActions: [] };
    case 'rotate_furniture':
      return { result: rotateFurniture(working, input), project: working, clientActions: [] };
    case 'rename_room':
      return { result: renameRoom(working, input), project: working, clientActions: [] };
    case 'set_room_finish':
      return { result: setRoomFinish(working, input), project: working, clientActions: [] };
    case 'clear_furniture':
      return { result: clearFurniture(working, input), project: working, clientActions: [] };
    case 'furnish_room':
      return { result: furnishRoom(working, input), project: working, clientActions: [] };
    case 'switch_layout': {
      const layoutType = String(input.layoutType || input.layout || '').replace(/bedroom.*/, '').trim();
      const next = context.loadLayout?.(layoutType);
      if (!next) return { result: { ok: false, error: `Unknown layout ${layoutType}` }, project: working, clientActions: [] };
      return { result: { ok: true, layoutType }, project: clone(next), clientActions: [] };
    }
    case 'set_view':
      return { result: { ok: true, mode: input.mode === '3d' ? '3d' : '2d' }, project: working, clientActions: [{ type: 'setView', mode: input.mode === '3d' ? '3d' : '2d' }] };
    case 'undo':
      return { result: { ok: true }, project: working, clientActions: [{ type: 'undo' }] };
    case 'redo':
      return { result: { ok: true }, project: working, clientActions: [{ type: 'redo' }] };
    default:
      return { result: { ok: false, error: `Unknown tool ${name}` }, project: working, clientActions: [] };
  }
}

export const TOOL_DEFINITIONS = [
  { name: 'inspect_plan', description: 'Read rooms, sizes, areas, finishes, furniture, custom measures and the furniture catalog.', schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'add_furniture', description: 'Add furniture or a sanitary fixture. Place toilets in a bathroom when possible.', schema: { type: 'object', properties: { type: { type: 'string' }, room: { type: 'string' }, name: { type: 'string' }, count: { type: 'number' }, rot: { type: 'number' } }, required: ['type'], additionalProperties: false } },
  { name: 'remove_furniture', description: 'Remove furniture by type, name, id or room.', schema: { type: 'object', properties: { type: { type: 'string' }, room: { type: 'string' }, name: { type: 'string' }, id: { type: 'string' } }, additionalProperties: false } },
  { name: 'move_furniture', description: 'Move furniture to another room or to coordinates in millimetres.', schema: { type: 'object', properties: { type: { type: 'string' }, id: { type: 'string' }, room: { type: 'string' }, toRoom: { type: 'string' }, cx: { type: 'number' }, cy: { type: 'number' } }, additionalProperties: false } },
  { name: 'rotate_furniture', description: 'Rotate matching furniture by degrees.', schema: { type: 'object', properties: { type: { type: 'string' }, id: { type: 'string' }, room: { type: 'string' }, degrees: { type: 'number' } }, required: ['degrees'], additionalProperties: false } },
  { name: 'rename_room', description: 'Rename a room.', schema: { type: 'object', properties: { room: { type: 'string' }, name: { type: 'string' } }, required: ['room', 'name'], additionalProperties: false } },
  { name: 'set_room_finish', description: 'Change floor finish: wood, walnut, tile800, tile600, marble, antislip, terrazzo, carpet.', schema: { type: 'object', properties: { room: { type: 'string' }, finish: { type: 'string' } }, required: ['finish'], additionalProperties: false } },
  { name: 'clear_furniture', description: 'Remove furniture from one room or the whole plan. Windows and doors stay.', schema: { type: 'object', properties: { room: { type: 'string' } }, additionalProperties: false } },
  { name: 'furnish_room', description: 'Furnish a room with a sensible default set. Set replace true to clear it first.', schema: { type: 'object', properties: { room: { type: 'string' }, replace: { type: 'boolean' } }, required: ['room'], additionalProperties: false } },
  { name: 'switch_layout', description: 'Replace the plan with a 1, 2, 3, 4 bedroom layout or empty.', schema: { type: 'object', properties: { layoutType: { type: 'string' } }, required: ['layoutType'], additionalProperties: false } },
  { name: 'set_view', description: 'Switch the editor to 2d or 3d.', schema: { type: 'object', properties: { mode: { type: 'string' } }, required: ['mode'], additionalProperties: false } },
  { name: 'undo', description: 'Undo the last editor change.', schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'redo', description: 'Redo the last undone change.', schema: { type: 'object', properties: {}, additionalProperties: false } },
];
