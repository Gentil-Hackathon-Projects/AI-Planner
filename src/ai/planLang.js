/** Compact JSON language for creating, editing and exporting a plan. */

import { furnitureSpec, resolveFinish, resolveFurnitureType, resolveRoomKind } from './furnitureCatalog.js';
import { compileCompactPlan, defaultRoomFloor, defaultRoomSize, exportCompactPlan, roomsFromProject } from './compilePlan.js';
import { findBestRoomPlacement } from './spatialPlanner.js';
import {
  addFurniture,
  clearFurniture,
  furnishRoom,
  moveFurniture,
  removeFurniture,
  renameRoom,
  rotateFurniture,
  setRoomFinish,
} from './planTools.js';
import { composePlan } from './composePlan.js';

const ROOM_LABELS = {
  fr: {
    living: 'Salon', dining: 'Salle à manger', kitchen: 'Cuisine', master: 'Chambre principale',
    bedroom: 'Chambre', bath: 'Salle de bain', study: 'Bureau', balcony: 'Balcon', foyer: 'Entrée', parking: 'Parking', space: 'Espace',
  },
  en: {
    living: 'Living room', dining: 'Dining room', kitchen: 'Kitchen', master: 'Primary bedroom',
    bedroom: 'Bedroom', bath: 'Bathroom', study: 'Study', balcony: 'Balcony', foyer: 'Entry', parking: 'Parking', space: 'Space',
  },
};

export function roomLabel(kind, locale = 'fr', index = 0) {
  const table = String(locale).startsWith('fr') ? ROOM_LABELS.fr : ROOM_LABELS.en;
  const base = table[kind] || kind;
  return index > 0 && (kind === 'bedroom' || kind === 'bath') ? `${base} ${index + 1}` : base;
}

export function extractJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fence ? fence[1] : raw;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(source.slice(start, end + 1)); }
  catch { return null; }
}

export function isCompactPlan(value) {
  return Boolean(value && typeof value === 'object' && (Array.isArray(value.rooms) || Array.isArray(value.items) || Array.isArray(value.ops)));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureCompiledRooms(project) {
  const rooms = roomsFromProject(project);
  if (rooms.length) return rooms;
  return [{ id: 'space', kind: 'space', label: 'Espace', x: 0, y: 0, ...defaultRoomSize('space'), floor: 'tile800' }];
}

function nextRoomOrigin(rooms) {
  if (!rooms.length) return { x: 0, y: 0 };
  const right = Math.max(...rooms.map(room => room.x + room.w));
  const top = Math.min(...rooms.map(room => room.y));
  return { x: right + 120, y: top };
}

export function applyOps(project, ops = [], context = {}) {
  let working = clone(project);
  const clientActions = [];
  const notes = [];
  const locale = context.locale || 'fr';

  for (const raw of ops) {
    const op = raw?.op || raw?.type;
    if (!op) continue;
    if (op === 'plan' || op === 'replace') {
      working = compileCompactPlan(raw.plan || raw, { locale });
      notes.push({ ok: true, replaced: true });
      continue;
    }
    if (op === 'layout') {
      const layoutType = String(raw.layoutType || raw.layout || '').replace(/bedroom.*/, '').trim();
      const next = context.loadLayout?.(layoutType);
      if (!next) notes.push({ ok: false, error: `Unknown layout ${layoutType}` });
      else {
        working = clone(next);
        notes.push({ ok: true, layoutType });
      }
      continue;
    }
    if (op === 'export') {
      clientActions.push({ type: 'exportPlan', plan: exportCompactPlan(working) });
      notes.push({ ok: true, exported: true });
      continue;
    }
    if (op === 'label' || op === 'rename') {
      notes.push(renameRoom(working, { room: raw.room || raw.id, name: raw.label || raw.name }));
      continue;
    }
    if (op === 'floor') {
      notes.push(setRoomFinish(working, { room: raw.room, finish: raw.finish || raw.floor }));
      continue;
    }
    if (op === 'room' || op === 'add_room') {
      const rooms = ensureCompiledRooms(working);
      const kind = resolveRoomKind(raw.kind || raw.label || raw.id) || raw.kind || 'space';
      const size = defaultRoomSize(kind);
      const reqW = Number(raw.w) > 0 ? Number(raw.w) : size.w;
      const reqD = Number(raw.d) > 0 ? Number(raw.d) : size.d;
      const hasCoords = Number.isFinite(Number(raw.x)) && Number.isFinite(Number(raw.y));
      const candidate = hasCoords ? { x: Number(raw.x), y: Number(raw.y), w: reqW, d: reqD } : null;
      const overlapsExisting = candidate && rooms.some(r =>
        candidate.x < r.x + r.w - 40 && candidate.x + candidate.w > r.x + 40 &&
        candidate.y < r.y + r.d - 40 && candidate.y + candidate.d > r.y + 40
      );
      const placed = (candidate && !overlapsExisting)
        ? candidate
        : findBestRoomPlacement(working, { w: reqW, d: reqD }, raw.hint || raw.position || context.utterance || '');
      rooms.push({
        id: String(raw.id || `${kind}${rooms.length + 1}`).slice(0, 24),
        kind,
        label: raw.label || raw.name || roomLabel(kind, locale, rooms.filter(room => room.kind === kind).length),
        x: placed.x,
        y: placed.y,
        w: placed.w,
        d: placed.d,
        floor: resolveFinish(raw.floor) || defaultRoomFloor(kind),
      });
      const items = exportCompactPlan(working).items;
      working = compileCompactPlan({ rooms, items, layoutType: 'empty' }, { locale });
      notes.push({ ok: true, room: rooms.at(-1) });
      continue;
    }
    if (op === 'add') {
      const type = resolveFurnitureType(raw.type || raw.furniture || raw.item || raw.kind || raw.name);
      notes.push(addFurniture(working, {
        type,
        room: raw.room,
        name: raw.label || (raw.type ? raw.name : undefined),
        count: raw.count,
        rot: raw.rot,
        w: raw.w,
        d: raw.d,
      }));
      continue;
    }
    if (op === 'remove') {
      notes.push(removeFurniture(working, { type: raw.type || raw.furniture || raw.item || raw.kind || raw.name, room: raw.room, id: raw.id }));
      continue;
    }
    if (op === 'move') {
      notes.push(moveFurniture(working, {
        type: raw.type || raw.furniture || raw.item || raw.kind || raw.name,
        id: raw.id,
        room: raw.room,
        toRoom: raw.toRoom || raw.targetRoom || raw.room,
        cx: raw.cx,
        cy: raw.cy,
      }));
      continue;
    }
    if (op === 'rotate') {
      notes.push(rotateFurniture(working, {
        type: raw.type || raw.furniture || raw.item || raw.kind || raw.name,
        id: raw.id,
        room: raw.room,
        degrees: raw.degrees ?? raw.angle ?? 90,
      }));
      continue;
    }
    if (op === 'undo' || op === 'redo') {
      clientActions.push({ type: op });
      notes.push({ ok: true, [op]: true });
      continue;
    }
    if (op === 'furnish') {
      notes.push(furnishRoom(working, { room: raw.room, replace: Boolean(raw.replace) }));
      continue;
    }
    if (op === 'clear') {
      notes.push(clearFurniture(working, { room: raw.room }));
      continue;
    }
    if (op === 'view') {
      const mode = raw.mode === '3d' ? '3d' : '2d';
      clientActions.push({ type: 'setView', mode });
      notes.push({ ok: true, mode });
      continue;
    }
    notes.push({ ok: false, error: `Unknown op ${op}` });
  }

  return { project: composePlan(working, context), clientActions, notes };
}

export function applyModelPayload(project, payload, context = {}) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.plan && Array.isArray(payload.plan.rooms)) {
    return {
      project: composePlan(compileCompactPlan(payload.plan, context), context),
      clientActions: [],
      notes: [{ ok: true, replaced: true }],
      reply: payload.reply || '',
    };
  }
  if (Array.isArray(payload.rooms) && (payload.items || payload.v)) {
    return {
      project: composePlan(compileCompactPlan(payload, context), context),
      clientActions: [],
      notes: [{ ok: true, replaced: true }],
      reply: payload.reply || '',
    };
  }
  if (Array.isArray(payload.ops)) {
    const applied = applyOps(project, payload.ops, context);
    return { ...applied, reply: payload.reply || '' };
  }
  return null;
}

export function compactPlanSummary(project) {
  return exportCompactPlan(project);
}

export { exportCompactPlan, furnitureSpec };
