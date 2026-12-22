/** Instant plans from a blank canvas: rooms, labels, furniture. */

import { furnitureSpec, resolveFurnitureType, resolveRoomKind } from './furnitureCatalog.js';
import { compileCompactPlan, defaultRoomFloor, defaultRoomSize } from './compilePlan.js';
import { roomLabel } from './planLang.js';
import { lShapeSpec, wantsSquarePlan } from './taste.js';

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

export function isBlankPlan(project) {
  const rooms = project?.architecture?.rooms || [];
  if (rooms.length > 1) return false;
  if (!rooms.length) return true;
  const name = `${rooms[0]?.id || ''} ${rooms[0]?.name || ''} ${project?.rooms?.[rooms[0]?.id]?.name || ''}`;
  if (/space|espace|ouvert|open|open/.test(fold(name))) return true;
  return project?.layoutType === 'empty' && rooms.length <= 1;
}

function bedroomCount(text) {
  if (/\b(4|four|quatre)\b/.test(text) && /(chambre|bed|room)/.test(text)) return 4;
  if (/\b(3|three|trois)\b/.test(text) && /(chambre|bed|room)/.test(text)) return 3;
  if (/\b(2|two|deux)\b/.test(text) && /(chambre|bed|room)/.test(text)) return 2;
  if (/\b(1|one|une|un)\b/.test(text) && /(chambre|bed|room)/.test(text)) return 1;
  if (/\bstudio\b/.test(text)) return 0;
  return 0;
}

function tileApartment(bedrooms, locale) {
  const livingSize = defaultRoomSize('living');
  const kitchenSize = defaultRoomSize('kitchen');
  const bathSize = defaultRoomSize('bath');
  const rightW = Math.max(kitchenSize.w, bathSize.w, 3200);
  const livingW = Math.max(livingSize.w, 5400);
  const topD = kitchenSize.d + 120 + bathSize.d;
  const count = Math.max(0, Math.min(4, bedrooms));
  const minBedW = 2800;
  const bedsW = count > 1 ? count * minBedW + (count - 1) * 120 : 0;
  const totalW = Math.max(livingW + 120 + rightW, bedsW || 0);
  const leftW = totalW - 120 - rightW;
  const rooms = [
    { id: 'living', kind: 'living', label: roomLabel('living', locale), x: 0, y: 0, w: leftW, d: topD, floor: defaultRoomFloor('living') },
    { id: 'kitchen', kind: 'kitchen', label: roomLabel('kitchen', locale), x: leftW + 120, y: 0, w: rightW, d: kitchenSize.d, floor: defaultRoomFloor('kitchen') },
    { id: 'bath', kind: 'bath', label: roomLabel('bath', locale), x: leftW + 120, y: kitchenSize.d + 120, w: rightW, d: bathSize.d, floor: defaultRoomFloor('bath') },
  ];
  if (!count) return rooms;
  const bedY = topD + 120;
  const bedD = defaultRoomSize('master').d;
  if (count === 1) {
    rooms.push({
      id: 'master', kind: 'master', label: roomLabel('master', locale),
      x: 0, y: bedY, w: totalW, d: bedD, floor: defaultRoomFloor('master'),
    });
    return rooms;
  }
  const each = Math.floor((totalW - 120 * (count - 1)) / count);
  for (let i = 0; i < count; i++) {
    const kind = i === 0 ? 'master' : 'bedroom';
    const x = i * (each + 120);
    rooms.push({
      id: i === 0 ? 'master' : `bed${i + 1}`,
      kind,
      label: roomLabel(kind === 'master' ? 'master' : 'bedroom', locale, i),
      x,
      y: bedY,
      w: i === count - 1 ? totalW - x : each,
      d: bedD,
      floor: defaultRoomFloor(kind),
    });
  }
  return rooms;
}

function studioSpec(locale = 'fr') {
  const living = { w: 7600, d: 4200 };
  const kitchen = defaultRoomSize('kitchen');
  const bath = defaultRoomSize('bath');
  return {
    v: 1,
    unit: 'mm',
    rooms: [
      { id: 'living', kind: 'living', label: roomLabel('living', locale), x: 0, y: 0, w: living.w, d: living.d, floor: 'wood' },
      { id: 'kitchen', kind: 'kitchen', label: roomLabel('kitchen', locale), x: living.w + 120, y: 0, w: kitchen.w, d: kitchen.d, floor: defaultRoomFloor('kitchen') },
      { id: 'bath', kind: 'bath', label: roomLabel('bath', locale), x: living.w + 120, y: kitchen.d + 120, w: Math.max(bath.w, kitchen.w), d: bath.d, floor: defaultRoomFloor('bath') },
    ],
    items: [
      { type: 'sofa', room: 'living' },
      { type: 'coffeetable', room: 'living' },
      { type: 'tvstand', room: 'living' },
      { type: 'counter', room: 'kitchen' },
      { type: 'stove', room: 'kitchen' },
      { type: 'ksink', room: 'kitchen' },
      { type: 'fridge', room: 'kitchen' },
      { type: 'shower', room: 'bath' },
      { type: 'vanity', room: 'bath' },
      { type: 'toilet', room: 'bath' },
    ],
    layoutType: 'empty',
  };
}

export function apartmentSpec(bedrooms, locale = 'fr', options = {}) {
  const count = Math.max(0, Math.min(4, Number(bedrooms) || 0));
  if (!options.square) {
    if (!count) return studioSpec(locale);
    return lShapeSpec(count, locale);
  }
  const rooms = tileApartment(count, locale);
  const items = [
    { type: 'sofa', room: 'living' },
    { type: 'coffeetable', room: 'living' },
    { type: 'tvstand', room: 'living' },
    { type: 'counter', room: 'kitchen' },
    { type: 'stove', room: 'kitchen' },
    { type: 'ksink', room: 'kitchen' },
    { type: 'fridge', room: 'kitchen' },
    { type: 'shower', room: 'bath' },
    { type: 'vanity', room: 'bath' },
    { type: 'toilet', room: 'bath' },
  ];
  if (count >= 1) {
    items.push({ type: 'bed', room: 'master' }, { type: 'wardrobe', room: 'master' });
  }
  for (let i = 1; i < count; i++) items.push({ type: 'bed', room: `bed${i + 1}` });
  return { v: 1, unit: 'mm', rooms, items };
}

export function starterSpec(kind, locale = 'fr') {
  if (kind === 'bath') {
    return {
      rooms: [
        { id: 'living', kind: 'living', label: roomLabel('living', locale), ...defaultRoomSize('living'), floor: defaultRoomFloor('living') },
        { id: 'bath', kind: 'bath', label: roomLabel('bath', locale), ...defaultRoomSize('bath'), floor: defaultRoomFloor('bath') },
      ],
      items: [],
    };
  }
  if (kind === 'bedroom' || kind === 'master') return apartmentSpec(1, locale);
  if (kind === 'kitchen') {
    return {
      rooms: [
        { id: 'living', kind: 'living', label: roomLabel('living', locale), ...defaultRoomSize('living'), floor: defaultRoomFloor('living') },
        { id: 'kitchen', kind: 'kitchen', label: roomLabel('kitchen', locale), ...defaultRoomSize('kitchen'), floor: defaultRoomFloor('kitchen') },
        { id: 'bath', kind: 'bath', label: roomLabel('bath', locale), ...defaultRoomSize('bath'), floor: defaultRoomFloor('bath') },
      ],
      items: [],
    };
  }
  return {
    rooms: [
      { id: 'living', kind: 'living', label: roomLabel('living', locale), w: 8000, d: 6000, floor: 'tile800' },
    ],
    items: [],
  };
}

export function wantsNewPlan(utterance) {
  const text = fold(utterance);
  return /(plan|appart|appartement|maison|studio|logement)/.test(text)
    && /(cree|creer|crée|créer|fais|faire|genere|génère|dessine|nouveau|nouvelle|from scratch|de zero|de 0|a partir)/.test(text);
}

export function detectNeededRoom(utterance) {
  const named = resolveRoomKind(utterance);
  if (named) return named;
  const type = resolveFurnitureType(utterance);
  return furnitureSpec(type)?.rooms?.[0] || null;
}

export function buildBlankPlan(utterance, locale = 'fr') {
  const text = fold(utterance);
  const beds = bedroomCount(text);
  if (wantsNewPlan(utterance) || (beds && /(chambre|bed|appart)/.test(text) && /(cree|creer|crée|créer|fais|genere|génère|nouveau|dessine)/.test(text))) {
    const studio = /\bstudio\b/.test(text) && !beds;
    return compileCompactPlan(apartmentSpec(studio ? 0 : (beds || 2), locale, { square: wantsSquarePlan(utterance) }), { locale });
  }
  return null;
}

export function ensureRoomForBlank(project, utterance, locale = 'fr') {
  if (!isBlankPlan(project)) return project;
  const kind = detectNeededRoom(utterance);
  if (!kind) {
    return compileCompactPlan(starterSpec('living', locale), { locale });
  }
  return compileCompactPlan(starterSpec(kind, locale), { locale });
}
