/** Local retrieval over the planner manual so the model can edit with few tokens. */

import { catalogSummary, libraryCatalogSummary } from './furnitureCatalog.js';
import { ARCHITECTURE_MANUAL, GEOMETRY_MANUAL } from './architectureKnowledge.js';

const CHUNKS = [
  {
    id: 'units',
    tags: ['mm', 'mesure', 'measure', 'unit', 'coord', 'taille', 'dimension', 'metre', 'mètre'],
    text: 'Units are millimetres. Origin is the north-west corner of the house. x grows east, y grows south. A 4 m wall is 4000.',
  },
  {
    id: 'schema',
    tags: ['json', 'plan', 'export', 'creer', 'créer', 'schema', 'code', 'ops'],
    text: 'Compact plan JSON: {"v":1,"unit":"mm","rooms":[{"id":"living","label":"Salon","kind":"living","x":0,"y":0,"w":5200,"d":4200,"floor":"tile800"}],"items":[{"type":"sofa","room":"living","label":"Canapé","x":1600,"y":1800,"rot":0}]}. Item x,y are millimetres relative to that room origin, or omit x,y to auto-place. Leave 120 mm between rooms. Reply JSON only: {"reply":"short sentence","ops":[...]} or {"reply":"...","plan":{compact plan}}.',
  },
  {
    id: 'ops',
    tags: ['ajoute', 'add', 'label', 'piece', 'pièce', 'room', 'enleve', 'retire', 'meuble'],
    text: 'Ops: {"op":"plan","plan":{...}} replace everything. {"op":"room","kind":"bath","label":"Salle de bain","w":2200,"d":2000} add a room. {"op":"label","room":"space","label":"Salon"} rename. {"op":"add","type":"toilet","room":"bath"} place furniture. {"op":"furnish","room":"living"} fill a room. {"op":"remove","type":"toilet"} {"op":"floor","room":"living","floor":"wood"} {"op":"layout","layoutType":"2"} {"op":"export"} {"op":"view","mode":"3d"}.',
  },
  {
    id: 'blank',
    tags: ['vide', 'zero', '0', 'blank', 'empty', 'partir', 'commence', 'nouveau'],
    text: 'A blank plan starts as one open room. To build from zero, emit a full compact plan with rooms, labels, sizes and items. Default homes are L-shaped or stepped, not square. Use a square plan only if the user asks for a square house. Create a bathroom before placing a toilet. Create a living room before furnishing a sofa.',
  },
  {
    id: 'placement',
    tags: ['toilette', 'toilet', 'bain', 'cuisine', 'salon', 'chambre', 'place', 'dans'],
    text: 'Place toilets, vanities, showers and bathtubs in a bathroom. Beds go in bedrooms. Sofa, TV and coffee table go in the living room. Counters, stove, sink and fridge go in the kitchen. Keep 80 mm inside walls.',
  },
  {
    id: 'catalog',
    tags: ['catalogue', 'catalog', 'type', 'meuble', 'furniture', 'lit', 'canape'],
    text: `Catalog types and default sizes: ${catalogSummary()}. Full library with names and sizes: ${libraryCatalogSummary()}. Floors: wood, walnut, tile800, tile600, marble, antislip, terrazzo, carpet.`,
  },
  {
    id: 'rooms',
    tags: ['salon', 'chambre', 'cuisine', 'bain', 'label', 'nom', 'salle'],
    text: 'Room kinds: living, dining, kitchen, master, bedroom, bath, study, balcony, foyer, parking. French labels: Salon, Salle à manger, Cuisine, Chambre, Salle de bain, Bureau, Balcon, Entrée, Parking.',
  },
  {
    id: 'architecture',
    tags: ['architecture', 'architecte', 'adjacency', 'circulation', 'parking', 'tunnel', 'cuisine', 'bain', 'layout', 'plan'],
    text: ARCHITECTURE_MANUAL,
  },
  {
    id: 'geometry',
    tags: ['geometrie', 'géométrie', 'aesthetic', 'esthetique', 'align', 'sofa', 'triangle', 'composition', 'meuble'],
    text: GEOMETRY_MANUAL,
  },
  {
    id: 'reply',
    tags: ['repond', 'voice', 'parle', 'dit'],
    text: 'The spoken reply is one short sentence in the user language. No markdown. The plan change must be fully described by JSON ops or a compact plan. Taste and emotion count as instructions: dislike, love, square house, ugly design.',
  },
];

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

export function retrievePlanKnowledge(utterance, { limit = 7 } = {}) {
  const text = fold(utterance);
  const scored = CHUNKS.map(chunk => {
    const score = chunk.tags.reduce((sum, tag) => sum + (text.includes(fold(tag)) ? 2 : 0), 0)
      + (chunk.id === 'schema' || chunk.id === 'ops' || chunk.id === 'catalog' || chunk.id === 'architecture' || chunk.id === 'geometry' ? 1 : 0);
    return { ...chunk, score };
  }).sort((a, b) => b.score - a.score);
  const picked = [];
  for (const chunk of scored) {
    if (picked.length >= limit) break;
    if (chunk.score > 0 || picked.length < 3) picked.push(chunk);
  }
  for (const id of ['architecture', 'geometry']) {
    if (!picked.some(chunk => chunk.id === id)) {
      const extra = CHUNKS.find(chunk => chunk.id === id);
      if (extra) picked.push(extra);
    }
  }
  return picked;
}

export function ragPrompt(utterance, locale) {
  const chunks = retrievePlanKnowledge(utterance);
  return [
    `User locale: ${locale || 'fr'}.`,
    'Planner manual:',
    ...chunks.map(chunk => `- ${chunk.text}`),
  ].join('\n');
}
