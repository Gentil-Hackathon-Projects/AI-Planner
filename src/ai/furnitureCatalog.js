/** Catalog, aliases and default sizes used by AI plan tools. Units: mm. */

import { LIB } from '../data/catalog.js';

export const FURNITURE = Object.freeze({
  bed: { name: '雙人床', w: 1800, d: 2000, color: '#f4efe8', rooms: ['bedroom', 'master'] },
  crib: { name: '嬰兒床', w: 1250, d: 700, color: '#f2ebe1', rooms: ['bedroom'] },
  nightstand: { name: '床頭櫃', w: 450, d: 450, color: '#d8bea2', rooms: ['bedroom'] },
  wardrobe: { name: '衣櫃', w: 1800, d: 600, color: '#dfcbba', rooms: ['bedroom'] },
  dresser: { name: '梳妝台', w: 1000, d: 450, color: '#d8bea2', rooms: ['bedroom'] },
  desk: { name: '書桌', w: 1400, d: 600, color: '#d8bea2', rooms: ['bedroom', 'study'] },
  chair: { name: '椅子', w: 500, d: 500, color: '#76937f', rooms: ['dining', 'study'] },
  bookshelf: { name: '書架', w: 800, d: 300, color: '#d8bea2', rooms: ['study', 'living'] },
  sofa: { name: '三人沙發', w: 2200, d: 900, color: '#ede8df', rooms: ['living'] },
  cornersofa: { name: '轉角沙發', w: 2700, d: 2000, color: '#ede8df', rooms: ['living'] },
  armchair: { name: '單人沙發', w: 800, d: 800, color: '#76937f', rooms: ['living'] },
  coffeetable: { name: '茶几', w: 1200, d: 600, color: '#d8bea2', rooms: ['living'] },
  tvstand: { name: '電視櫃', w: 2000, d: 400, color: '#d8bea2', rooms: ['living'] },
  tv: { name: '65 寸电视', w: 1450, d: 80, color: '#1d1d1f', rooms: ['living'] },
  rug: { name: '地毯', w: 2400, d: 1700, color: '#ede7dc', rooms: ['living', 'bedroom'] },
  plant: { name: '綠植', w: 500, d: 500, color: '#5c8766', rooms: ['living', 'balcony'] },
  floorlamp: { name: '落地燈', w: 450, d: 450, color: '#fff6dd', rooms: ['living'] },
  table: { name: '餐桌', w: 1400, d: 800, color: '#d8bea2', rooms: ['dining'] },
  roundtable: { name: '圓桌', w: 1000, d: 1000, color: '#d8bea2', rooms: ['dining'] },
  island: { name: '島台', w: 1800, d: 900, color: '#f8f8f7', rooms: ['kitchen'] },
  counter: { name: '櫥櫃台面', w: 2400, d: 600, color: '#f8f8f7', rooms: ['kitchen'] },
  stove: { name: '瓦斯爐', w: 750, d: 450, color: '#1f2937', rooms: ['kitchen'] },
  ksink: { name: '水槽', w: 800, d: 450, color: '#cbd5e1', rooms: ['kitchen'] },
  fridge: { name: '冰箱', w: 700, d: 700, color: '#d5d9dd', rooms: ['kitchen'] },
  toilet: { name: '馬桶', w: 400, d: 700, color: '#ffffff', rooms: ['bath'] },
  bidettoilet: { name: '免治馬桶', w: 430, d: 720, color: '#ffffff', rooms: ['bath'] },
  vanity: { name: '浴室櫃', w: 600, d: 450, color: '#ffffff', rooms: ['bath'] },
  shower: { name: '淋浴房', w: 900, d: 900, color: '#bae6fd', rooms: ['bath'] },
  bathtub: { name: '浴缸', w: 1700, d: 750, color: '#ffffff', rooms: ['bath'] },
  washer: { name: '洗衣機', w: 600, d: 600, color: '#ffffff', rooms: ['bath', 'balcony'] },
  piano: { name: '立式鋼琴', w: 1500, d: 600, color: '#242322', rooms: ['living', 'study'] },
  treadmill: { name: '跑步機', w: 800, d: 1800, color: '#374151', rooms: ['study'] },
  door: { name: '單扇房門', w: 900, d: 90, color: '#c8ab8d', rooms: [] },
  window: { name: '單扇窗', w: 900, d: 120, color: '#bae6fd', rooms: [] },
});

const ALIASES = {
  toilet: ['toilet', 'toilets', 'wc', 'loo', 'toilette', 'toilettes', 'wc', '马桶', '馬桶', '厕所', '廁所'],
  bidettoilet: ['bidet', 'bidet toilet', 'washlet', '免治', '免治马桶'],
  vanity: ['vanity', 'bathroom sink', 'washbasin', 'lavabo', 'vasque', '洗手台', '浴室柜', '浴室櫃'],
  shower: ['shower', 'douche', '淋浴', '淋浴房', '淋浴间'],
  bathtub: ['bathtub', 'bath tub', 'tub', 'baignoire', '浴缸', '澡盆'],
  washer: ['washer', 'washing machine', 'lave-linge', '洗衣机', '洗衣機'],
  bed: ['bed', 'beds', 'lit', 'double bed', 'queen bed', 'king bed', '床', '双人床', '雙人床'],
  crib: ['crib', 'baby bed', 'berceau', '婴儿床', '嬰兒床'],
  nightstand: ['nightstand', 'bedside', 'table de nuit', '床头柜', '床頭櫃'],
  wardrobe: ['wardrobe', 'closet', 'armoire', '衣柜', '衣櫃'],
  dresser: ['dresser', 'vanity dresser', 'commode', '梳妆台', '梳妝台'],
  desk: ['desk', 'bureau', '书桌', '書桌'],
  chair: ['chair', 'chairs', 'chaise', '椅子', '餐椅'],
  sofa: ['sofa', 'couch', 'canape', 'canapé', '沙发', '沙發'],
  cornersofa: ['corner sofa', 'sectional', 'canape d angle', '转角沙发', '轉角沙發'],
  armchair: ['armchair', 'fauteuil', '单人沙发', '單人沙發'],
  coffeetable: ['coffee table', 'table basse', '茶几'],
  tvstand: ['tv stand', 'tv cabinet', 'meuble tv', '电视柜', '電視櫃'],
  tv: ['tv', 'television', 'télé', 'tele', '电视', '電視'],
  rug: ['rug', 'carpet', 'tapis', '地毯'],
  plant: ['plant', 'plants', 'plante', '绿植', '綠植', '盆栽'],
  floorlamp: ['floor lamp', 'lamp', 'lampe', '落地灯', '落地燈'],
  table: ['dining table', 'table', 'table a manger', 'table à manger', '餐桌'],
  roundtable: ['round table', 'table ronde', '圆桌', '圓桌'],
  island: ['island', 'kitchen island', 'ilot', 'îlot', '岛台', '島台'],
  counter: ['counter', 'kitchen counter', 'plan de travail', '橱柜', '廚櫃', '柜台'],
  stove: ['stove', 'cooktop', 'hob', 'cuisiniere', 'cuisinière', '燃气灶', '瓦斯爐'],
  ksink: ['kitchen sink', 'sink', 'evier', 'évier', '水槽'],
  fridge: ['fridge', 'refrigerator', 'frigo', '冰箱'],
  bookshelf: ['bookshelf', 'shelf', 'etagere', 'étagère', '书架', '書架'],
  piano: ['piano', '钢琴', '鋼琴'],
  treadmill: ['treadmill', '跑步机', '跑步機'],
  door: ['door', 'porte', '门', '門'],
  window: ['window', 'fenetre', 'fenêtre', '窗', '窗户', '窗戶'],
};

export const ROOM_ALIASES = {
  bath: ['bath', 'bathroom', 'toilet room', 'wc', 'restroom', 'salle de bain', 'sdb', '卫浴', '衛浴', '卫生间', '衛生間', '浴室', '主卫', '主衛', '客卫', '客衛'],
  master: ['master', 'master bedroom', 'main bedroom', 'chambre parentale', '主卧', '主臥', '主卧室', '主臥室'],
  bedroom: ['bedroom', 'bedrooms', 'chambre', 'chambres', '卧室', '臥室', '房间', '房間', '小孩房', '儿童房', '兒童房'],
  living: ['living', 'living room', 'lounge', 'salon', '客厅', '客廳'],
  dining: ['dining', 'dining room', 'salle a manger', 'salle à manger', '餐厅', '餐廳'],
  kitchen: ['kitchen', 'cuisine', '厨房', '廚房'],
  balcony: ['balcony', 'balcon', '阳台', '陽台'],
  foyer: ['foyer', 'entry', 'entrance', 'hall', 'entree', 'entrée', '玄关', '玄關'],
  study: ['study', 'office', 'bureau', '书房', '書房'],
};

export const FINISH_ALIASES = {
  wood: ['wood', 'oak', 'parquet', 'bois', 'chene', 'chêne', '橡木', '木地板'],
  walnut: ['walnut', 'noyer', '胡桃'],
  tile800: ['tile', 'tiles', 'carrelage', '800', '地砖', '地磚'],
  tile600: ['600 tile', '600'],
  marble: ['marble', 'marbre', '大理石'],
  antislip: ['anti-slip', 'antislip', 'anti slip', '防滑'],
  terrazzo: ['terrazzo', '磨石', '水磨石'],
  carpet: ['carpet', 'moquette', '地毯满铺'],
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
