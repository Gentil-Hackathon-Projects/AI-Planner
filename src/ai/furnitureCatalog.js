/** Catalog, aliases and default sizes used by AI plan tools. Units: mm. */

import { LIB } from '../data/catalog.js';

export const FURNITURE = Object.freeze({
  bed: { name: 'Double Bed', w: 1800, d: 2000, color: '#f4efe8', rooms: ['bedroom', 'master'] },
  crib: { name: 'Crib', w: 1250, d: 700, color: '#f2ebe1', rooms: ['bedroom'] },
  nightstand: { name: 'Nightstand', w: 450, d: 450, color: '#d8bea2', rooms: ['bedroom'] },
  wardrobe: { name: 'Wardrobe', w: 1800, d: 600, color: '#dfcbba', rooms: ['bedroom'] },
  dresser: { name: 'Dresser', w: 1000, d: 450, color: '#d8bea2', rooms: ['bedroom'] },
  desk: { name: 'Desk', w: 1400, d: 600, color: '#d8bea2', rooms: ['bedroom', 'study'] },
  chair: { name: 'Chair', w: 500, d: 500, color: '#76937f', rooms: ['dining', 'study'] },
  bookshelf: { name: 'Bookshelf', w: 800, d: 300, color: '#d8bea2', rooms: ['study', 'living'] },
  sofa: { name: '3-Seat Sofa', w: 2200, d: 900, color: '#ede8df', rooms: ['living'] },
  cornersofa: { name: 'Corner Sofa', w: 2700, d: 2000, color: '#ede8df', rooms: ['living'] },
  armchair: { name: 'Armchair', w: 800, d: 800, color: '#76937f', rooms: ['living'] },
  coffeetable: { name: 'Coffee Table', w: 1200, d: 600, color: '#d8bea2', rooms: ['living'] },
  tvstand: { name: 'TV Stand', w: 2000, d: 400, color: '#d8bea2', rooms: ['living'] },
  tv: { name: '65" TV', w: 1450, d: 80, color: '#1d1d1f', rooms: ['living'] },
  rug: { name: 'Rug', w: 2400, d: 1700, color: '#ede7dc', rooms: ['living', 'bedroom'] },
  plant: { name: 'Plant', w: 500, d: 500, color: '#5c8766', rooms: ['living', 'balcony'] },
  floorlamp: { name: 'Floor Lamp', w: 450, d: 450, color: '#fff6dd', rooms: ['living'] },
  table: { name: 'Dining Table', w: 1400, d: 800, color: '#d8bea2', rooms: ['dining'] },
  roundtable: { name: 'Round Table', w: 1000, d: 1000, color: '#d8bea2', rooms: ['dining'] },
  island: { name: 'Kitchen Island', w: 1800, d: 900, color: '#f8f8f7', rooms: ['kitchen'] },
  counter: { name: 'Kitchen Counter', w: 2400, d: 600, color: '#f8f8f7', rooms: ['kitchen'] },
  stove: { name: 'Gas Stove', w: 750, d: 450, color: '#1f2937', rooms: ['kitchen'] },
  ksink: { name: 'Sink', w: 800, d: 450, color: '#cbd5e1', rooms: ['kitchen'] },
  fridge: { name: 'Fridge', w: 700, d: 700, color: '#d5d9dd', rooms: ['kitchen'] },
  toilet: { name: 'Toilet', w: 400, d: 700, color: '#ffffff', rooms: ['bath'] },
  bidettoilet: { name: 'Bidet Toilet', w: 430, d: 720, color: '#ffffff', rooms: ['bath'] },
  vanity: { name: 'Vanity', w: 600, d: 450, color: '#ffffff', rooms: ['bath'] },
  shower: { name: 'Shower', w: 900, d: 900, color: '#bae6fd', rooms: ['bath'] },
  bathtub: { name: 'Bathtub', w: 1700, d: 750, color: '#ffffff', rooms: ['bath'] },
  washer: { name: 'Washer', w: 600, d: 600, color: '#ffffff', rooms: ['bath', 'balcony'] },
  piano: { name: 'Upright Piano', w: 1500, d: 600, color: '#242322', rooms: ['living', 'study'] },
  treadmill: { name: 'Treadmill', w: 800, d: 1800, color: '#374151', rooms: ['study'] },
  door: { name: 'Single Door', w: 900, d: 90, color: '#c8ab8d', rooms: [] },
  window: { name: 'Single Window', w: 900, d: 120, color: '#bae6fd', rooms: [] },
});

const ALIASES = {
  toilet: ['toilet', 'toilets', 'wc', 'loo', 'toilette', 'toilettes', 'wc', 'Toilet', 'Toilet', 'toilet', 'toilet'],
  bidettoilet: ['bidet', 'bidet toilet', 'washlet', 'washlet', 'bidet toilet'],
  vanity: ['vanity', 'bathroom sink', 'washbasin', 'lavabo', 'vasque', 'washbasin', 'Vanity', 'Vanity'],
  shower: ['shower', 'douche', 'shower', 'Shower', 'shower stall'],
  bathtub: ['bathtub', 'bath tub', 'tub', 'baignoire', 'Bathtub', 'tub'],
  washer: ['washer', 'washing machine', 'lave-linge', 'Washer', 'Washer'],
  bed: ['bed', 'beds', 'lit', 'double bed', 'queen bed', 'king bed', 'Double Bed', 'Double Bed'],
  crib: ['crib', 'baby bed', 'berceau', 'Crib', 'Crib'],
  nightstand: ['nightstand', 'bedside', 'table de nuit', 'Nightstand', 'Nightstand'],
  wardrobe: ['wardrobe', 'closet', 'armoire', 'Wardrobe', 'Wardrobe'],
  dresser: ['dresser', 'vanity dresser', 'commode', 'Dresser', 'Dresser'],
  desk: ['desk', 'bureau', 'Desk', 'Desk'],
  chair: ['chair', 'chairs', 'chaise', 'Chair', 'Dining Chair'],
  sofa: ['sofa', 'couch', 'canape', 'canapé', 'sofa', 'Sofa'],
  cornersofa: ['corner sofa', 'sectional', 'canape d angle', 'Corner Sofa', 'Corner Sofa'],
  armchair: ['armchair', 'fauteuil', 'Armchair', 'Armchair'],
  coffeetable: ['coffee table', 'table basse', 'Coffee Table'],
  tvstand: ['tv stand', 'tv cabinet', 'meuble tv', 'TV Stand', 'TV Stand'],
  tv: ['tv', 'television', 'télé', 'tele', 'tv', 'tv'],
  rug: ['rug', 'carpet', 'tapis', 'Rug'],
  plant: ['plant', 'plants', 'plante', 'Plant', 'Plant', 'Plant'],
  floorlamp: ['floor lamp', 'lamp', 'lampe', 'Floor Lamp', 'Floor Lamp'],
  table: ['dining table', 'table', 'table a manger', 'table à manger', 'Dining Table'],
  roundtable: ['round table', 'table ronde', 'Round Table', 'Round Table'],
  island: ['island', 'kitchen island', 'ilot', 'îlot', 'Kitchen Island', 'Kitchen Island'],
  counter: ['counter', 'kitchen counter', 'plan de travail', 'cabinet', 'cabinet', 'counter'],
  stove: ['stove', 'cooktop', 'hob', 'cuisiniere', 'cuisinière', 'Gas Stove', 'Gas Stove'],
  ksink: ['kitchen sink', 'sink', 'evier', 'évier', 'Sink'],
  fridge: ['fridge', 'refrigerator', 'frigo', 'Fridge'],
  bookshelf: ['bookshelf', 'shelf', 'etagere', 'étagère', 'Bookshelf', 'Bookshelf'],
  piano: ['piano', 'piano', 'piano'],
  treadmill: ['treadmill', 'Treadmill', 'Treadmill'],
  door: ['door', 'porte'],
  window: ['window', 'fenetre', 'fenêtre', 'Windows', 'Windows'],
};

export const ROOM_ALIASES = {
  bath: ['bath', 'bathroom', 'toilet room', 'wc', 'restroom', 'salle de bain', 'sdb', 'Bathroom', 'Bathroom', 'bathroom', 'bathroom', 'Bathroom', 'master bath', 'guest bath', 'guest bath'],
  master: ['master', 'master bedroom', 'main bedroom', 'chambre parentale', 'master bedroom', 'Master Bedroom', 'Master Bedroom', 'Master Bedroom'],
  bedroom: ['bedroom', 'bedrooms', 'chambre', 'chambres', 'Bedroom', 'Bedroom', 'Rooms', 'Rooms', 'Kids Room', 'kids room', 'Kids\' Room'],
  living: ['living', 'living room', 'lounge', 'salon', 'Living Room', 'Living Room'],
  dining: ['dining', 'dining room', 'salle a manger', 'salle à manger', 'Dining', 'Dining'],
  kitchen: ['kitchen', 'cuisine', 'Kitchen', 'Kitchen'],
  balcony: ['balcony', 'balcon', 'Balcony', 'Balcony'],
  foyer: ['foyer', 'entry', 'entrance', 'hall', 'entree', 'entrée', 'Entry', 'Entry'],
  study: ['study', 'office', 'bureau', 'study', 'Study'],
  parking: ['parking', 'garage', 'car park', 'outdoor parking', 'stationnement', 'Parking', 'Garage'],
};

export const FINISH_ALIASES = {
  wood: ['wood', 'oak', 'parquet', 'bois', 'chene', 'chêne', 'oak', 'wood floor'],
  walnut: ['walnut', 'noyer', 'walnut'],
  tile800: ['tile', 'tiles', 'carrelage', '800', 'floor tile', 'floor tile'],
  tile600: ['600 tile', '600'],
  marble: ['marble', 'marbre', 'Marble'],
  antislip: ['anti-slip', 'antislip', 'anti slip', 'anti-slip'],
  terrazzo: ['terrazzo', 'terrazzo', 'Terrazzo'],
  carpet: ['carpet', 'moquette', 'wall-to-wall carpet'],
};

export const ROOM_PRESETS = Object.freeze({
  bath: ['toilet', 'vanity', 'shower'],
  bedroom: ['bed', 'nightstand', 'wardrobe'],
  master: ['bed', 'nightstand', 'wardrobe', 'desk'],
  living: ['sofa', 'coffeetable', 'tvstand', 'tv', 'rug'],
  dining: ['table', 'chair', 'chair', 'chair', 'chair'],
  kitchen: ['counter', 'stove', 'ksink', 'fridge'],
  study: ['desk', 'chair', 'bookshelf'],
  balcony: ['plant', 'washer'],
});

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasPhrase(query, alias) {
  if (!query || !alias) return false;
  if (query === alias) return true;
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(query);
}

export function resolveFurnitureType(query) {
  const q = fold(query);
  if (!q) return null;
  if (FURNITURE[q]) return q;
  let best = null;
  for (const [type, aliases] of Object.entries(ALIASES)) {
    for (const alias of aliases) {
      const a = fold(alias);
      if (hasPhrase(q, a)) {
        if (!best || a.length > best.score) best = { type, score: a.length };
      }
    }
  }
  return best?.type || null;
}

export function resolveFurnitureTypes(query) {
  const parts = String(query || '').split(/(?:,|;|\+|\b(?:et|and|avec|plus|ainsi que)\b)/i);
  const found = [];
  for (const part of parts) {
    const type = resolveFurnitureType(part);
    if (type && !found.includes(type)) found.push(type);
  }
  if (!found.length) {
    const single = resolveFurnitureType(query);
    if (single) found.push(single);
  }
  return found;
}

export function resolveRoomKind(query) {
  const q = fold(query);
  if (!q) return null;
  let best = null;
  for (const [kind, aliases] of Object.entries(ROOM_ALIASES)) {
    for (const alias of aliases) {
      const a = fold(alias);
      if (hasPhrase(q, a)) {
        if (!best || a.length > best.score) best = { kind, score: a.length };
      }
    }
  }
  return best?.kind || null;
}

export function resolveFinish(query) {
  const q = fold(query);
  if (!q) return null;
  if (FINISH_ALIASES[q]) return q;
  for (const [finish, aliases] of Object.entries(FINISH_ALIASES)) {
    if (aliases.some(alias => q.includes(fold(alias)))) return finish;
  }
  return null;
}

export function furnitureSpec(type) {
  return FURNITURE[type] ? { type, ...FURNITURE[type] } : null;
}

export function catalogSummary() {
  return Object.entries(FURNITURE).map(([type, spec]) => `${type} (${spec.w}x${spec.d}mm)`).join(', ');
}

export function libraryCatalog() {
  return LIB.map(group => ({
    category: group.cat,
    items: group.items.map(([type, name, w, d]) => ({ type, name, w, d })),
  }));
}

export function libraryCatalogSummary() {
  return libraryCatalog().map(group => `${group.category}: ${group.items.map(item => `${item.type} ${item.name} ${item.w}x${item.d}mm`).join(', ')}`).join(' | ');
}
