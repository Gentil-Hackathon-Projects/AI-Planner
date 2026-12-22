import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveFurnitureType, resolveRoomKind } from '../src/ai/furnitureCatalog.js';
import { addFurniture, inspectPlan, furnishRoom } from '../src/ai/planTools.js';
import { planLocally } from '../src/ai/localPlanner.js';
import { compileCompactPlan, exportCompactPlan } from '../src/ai/compilePlan.js';
import { apartmentSpec } from '../src/ai/blankPlan.js';
import { houseShape } from '../src/ai/taste.js';
import { retrievePlanKnowledge } from '../src/ai/planRag.js';
import { applyModelPayload } from '../src/ai/planLang.js';
import { createLayoutStore } from '../server/layoutStore.js';
import { handleAiRequest } from '../server/aiApi.js';

const loadLayout = createLayoutStore();
const sample = () => JSON.parse(fs.readFileSync(new URL('../src/layouts/OneBedroom.json', import.meta.url), 'utf8'));
const emptyPlan = () => JSON.parse(fs.readFileSync(new URL('../src/layouts/EmptyLayout.json', import.meta.url), 'utf8'));

test('furniture and room aliases resolve French and English speech', () => {
  assert.equal(resolveFurnitureType('ajoute une toilette'), 'toilet');
  assert.equal(resolveFurnitureType('add a toilet'), 'toilet');
  assert.equal(resolveFurnitureType('add a bedroom'), null);
  assert.equal(resolveRoomKind('dans la salle de bain'), 'bath');
  assert.equal(resolveRoomKind('living room'), 'living');
  assert.equal(resolveRoomKind('add a bedroom'), 'bedroom');
});

test('adding a toilet places it in the bathroom', () => {
  const project = sample();
  const before = project.furniture.filter(item => item.type === 'toilet').length;
  const result = addFurniture(project, { type: 'toilet' });
  assert.equal(result.ok, true);
  assert.equal(project.furniture.filter(item => item.type === 'toilet').length, before + 1);
  const bath = inspectPlan(project).rooms.find(room => room.id === 'bath' || /bath/i.test(room.name));
  assert.ok(bath);
  assert.ok(bath.furniture.some(item => item.type === 'toilet'));
});

test('local planner adds a toilet from a spoken French command', () => {
  const project = sample();
  const before = project.furniture.length;
  const result = planLocally('je veux ajouter une toilette', project, { loadLayout });
  assert.equal(result.source, 'local');
  assert.ok(result.project.furniture.length > before);
  assert.ok(result.project.furniture.some(item => item.type === 'toilet'));
});

test('local planner can switch layout and furnish a room', () => {
  const switched = planLocally('passe en plan 2 chambres', sample(), { loadLayout });
  assert.equal(switched.project.layoutType, '2');
  const furnished = furnishRoom(sample(), { room: 'living', replace: false });
  assert.equal(furnished.ok, true);
  assert.ok(furnished.added.length > 0);
});

test('AI API uses the local planner when Bedrock is not configured', async () => {
  const previous = {
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
    AWS_BEARER_TOKEN_BEDROCK: process.env.AWS_BEARER_TOKEN_BEDROCK,
    AWS_PROFILE: process.env.AWS_PROFILE,
    AI_ALLOW_LOCAL_FALLBACK: process.env.AI_ALLOW_LOCAL_FALLBACK,
  };
  delete process.env.AWS_ACCESS_KEY_ID;
  delete process.env.AWS_BEARER_TOKEN_BEDROCK;
  delete process.env.AWS_PROFILE;
  process.env.AI_ALLOW_LOCAL_FALLBACK = '1';

  const req = {
    method: 'POST',
    url: '/api/ai/command',
    on(event, handler) {
      if (event === 'data') handler(Buffer.from(JSON.stringify({ utterance: 'add a toilet', project: sample(), locale: 'en' })));
      if (event === 'end') handler();
    },
  };
  const chunks = [];
  const res = {
    writeHead() {},
    end(payload) { chunks.push(payload); },
  };
  const handled = await handleAiRequest(req, res);
  assert.equal(handled, true);
  const body = JSON.parse(chunks.join(''));
  assert.equal(body.ok, true);
  assert.equal(body.source, 'local');
  assert.ok(body.project.furniture.some(item => item.type === 'toilet'));

  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('AI API streams plan updates for voice commands', async () => {
  const previous = {
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
    AWS_BEARER_TOKEN_BEDROCK: process.env.AWS_BEARER_TOKEN_BEDROCK,
    AWS_PROFILE: process.env.AWS_PROFILE,
    AI_ALLOW_LOCAL_FALLBACK: process.env.AI_ALLOW_LOCAL_FALLBACK,
  };
  delete process.env.AWS_ACCESS_KEY_ID;
  delete process.env.AWS_BEARER_TOKEN_BEDROCK;
  delete process.env.AWS_PROFILE;
  process.env.AI_ALLOW_LOCAL_FALLBACK = '1';

  const req = {
    method: 'POST',
    url: '/api/ai/command',
    headers: { accept: 'text/event-stream' },
    on(event, handler) {
      if (event === 'data') handler(Buffer.from(JSON.stringify({ utterance: 'add a toilet', project: sample(), locale: 'en' })));
      if (event === 'end') handler();
    },
  };
  const chunks = [];
  const res = {
    writeHead() {},
    write(payload) { chunks.push(payload); },
    end() {},
  };
  const handled = await handleAiRequest(req, res);
  assert.equal(handled, true);
  const events = chunks.join('').split('\n\n').filter(Boolean).map(block => JSON.parse(block.replace(/^data:\s*/, '')));
  assert.ok(events.some(event => event.type === 'progress'));
  const done = events.find(event => event.type === 'done');
  assert.equal(done.ok, true);
  assert.ok(done.project.furniture.some(item => item.type === 'toilet'));

  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('compiles a compact JSON plan with rooms, labels and millimetre sizes', () => {
  const project = compileCompactPlan(apartmentSpec(2, 'fr'), { locale: 'fr' });
  assert.equal(project.architecture.rooms.length >= 4, true);
  assert.ok(project.architecture.walls.length >= 4);
  assert.ok(project.architecture.doors.length >= 1);
  assert.ok(project.furniture.some(item => item.type === 'toilet'));
  assert.equal(project.rooms.living.name, 'Salon');
  const compact = exportCompactPlan(project);
  assert.equal(compact.unit, 'mm');
  assert.ok(compact.rooms.every(room => room.w > 0 && room.d > 0 && room.label));
  const restored = applyModelPayload(emptyPlan(), { plan: compact }, { locale: 'fr' });
  assert.ok(restored.project.furniture.some(item => item.type === 'sofa'));
});

test('blank plan can create rooms and place a toilet immediately', () => {
  const created = planLocally('crée un plan 2 chambres', emptyPlan(), { loadLayout, locale: 'fr' });
  assert.equal(houseShape(created.project).square, false);
  assert.ok(created.project.architecture.rooms.length >= 4);
  assert.ok(created.project.furniture.some(item => item.type === 'bed'));
  const items = created.project.furniture.filter(item => !/window|door/.test(item.type));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const overlap = Math.abs(a.cx - b.cx) * 2 < a.w + b.w && Math.abs(a.cy - b.cy) * 2 < a.d + b.d;
      assert.equal(overlap, false, `${a.type} overlaps ${b.type}`);
    }
  }
  const studio = planLocally('crée un studio avec un salon, une cuisine et une salle de bain', emptyPlan(), { loadLayout, locale: 'fr' });
  assert.ok(studio.project.architecture.rooms.some(room => room.id === 'bath'));
  assert.equal(studio.project.architecture.rooms.some(room => room.id === 'master'), false);
  const toilet = planLocally('ajoute une toilette', emptyPlan(), { loadLayout, locale: 'fr' });
  assert.ok(toilet.project.architecture.rooms.some(room => /bain|bath/i.test(room.name) || room.id === 'bath'));
  assert.ok(toilet.project.furniture.some(item => item.type === 'toilet'));
  const extra = planLocally('ajoute une toilette', created.project, { loadLayout, locale: 'fr' });
  assert.equal(extra.project.architecture.rooms.length, created.project.architecture.rooms.length);
  assert.ok(extra.project.furniture.filter(item => item.type === 'toilet').length >= 2);
});

test('adding a bedroom creates a bedroom instead of a bed', () => {
  const project = sample();
  const beforeRooms = inspectPlan(project).roomCount;
  const result = planLocally('add a bedroom', project, { loadLayout, locale: 'en' });
  assert.doesNotMatch(result.reply, /added: bed/i);
  assert.ok(inspectPlan(result.project).roomCount >= beforeRooms);
  assert.ok(result.project.architecture.rooms.some(room => /bed|chambre|master/i.test(`${room.id} ${room.name}`)));
});

test('RAG retrieves planner rules for blank-plan creation', () => {
  const chunks = retrievePlanKnowledge('crée un plan vide avec une salle de bain');
  assert.ok(chunks.some(chunk => chunk.id === 'blank' || chunk.id === 'schema'));
  assert.ok(chunks.some(chunk => /millimetre|mm/i.test(chunk.text) || chunk.id === 'ops'));
});

test('local transcription defaults to Whisper small', () => {
  const source = fs.readFileSync(new URL('../server/transcribe.js', import.meta.url), 'utf8');
  assert.match(source, /WHISPER_MODEL \|\| 'Xenova\/whisper-small'/);
});

test('live dictation uses a faster Whisper model and short end silence', () => {
  const transcribe = fs.readFileSync(new URL('../server/transcribe.js', import.meta.url), 'utf8');
  const speech = fs.readFileSync(new URL('../src/ai/speech.js', import.meta.url), 'utf8');
  assert.match(transcribe, /WHISPER_LIVE_MODEL \|\| 'Xenova\/whisper-tiny.en'/);
  assert.match(transcribe, /language: 'english'/);
  assert.match(speech, /END_SILENCE_MS = 260/);
  assert.match(speech, /SILENCE_MS = 280/);
  assert.match(speech, /echoCancellation: true/);
});

test('local planner restyles a living room from a warm-atmosphere command', () => {
  const project = sample();
  const result = planLocally('rends le salon plus chaleureux', project, { loadLayout, locale: 'fr' });
  assert.equal(result.actions.some(action => action && action.ok !== false), true);
});

test('transcribe API rejects empty audio', async () => {
  const req = {
    method: 'POST',
    url: '/api/ai/transcribe?locale=fr',
    headers: { 'content-type': 'audio/wav' },
    on(event, handler) {
      if (event === 'end') handler();
    },
  };
  const chunks = [];
  const res = {
    writeHead() {},
    end(payload) { chunks.push(payload); },
  };
  const handled = await handleAiRequest(req, res);
  assert.equal(handled, true);
  const body = JSON.parse(chunks.join(''));
  assert.equal(body.ok, false);
});

test('applyModelPayload handles ops with type field for add and remove', () => {
  const project = sample();
  const before = project.furniture.filter(item => item.type === 'sofa').length;
  const added = applyModelPayload(project, {
    reply: 'Canapé ajouté.',
    ops: [{ op: 'add', type: 'sofa', room: 'living' }],
  }, { loadLayout, locale: 'fr' });
  assert.ok(added);
  assert.equal(added.notes[0]?.ok, true);
  assert.equal(added.project.furniture.filter(item => item.type === 'sofa').length, before + 1);

  const removed = applyModelPayload(added.project, {
    reply: 'Canapé retiré.',
    ops: [{ op: 'remove', type: 'sofa', room: 'living' }],
  }, { loadLayout, locale: 'fr' });
  assert.ok(removed);
  assert.equal(removed.notes[0]?.ok, true);
  assert.ok(removed.project.furniture.filter(item => item.type === 'sofa').length <= before);
});

test('local planner adds multiple furniture items from a compound French prompt', () => {
  const project = sample();
  const before = project.furniture.length;
  const result = planLocally('ajoute un canapé et une table basse dans le salon', project, { loadLayout, locale: 'fr' });
  assert.equal(result.source, 'local');
  assert.equal(result.project.furniture.length, before + 2);
});

test('spatial planner places a bedroom in an empty corner void instead of crowded sides', () => {
  const lShaped = compileCompactPlan({
    rooms: [
      { id: 'living', kind: 'living', label: 'Living', x: 0, y: 0, w: 4000, d: 3500 },
      { id: 'kitchen', kind: 'kitchen', label: 'Kitchen', x: 4120, y: 0, w: 4000, d: 3500 },
      { id: 'bath', kind: 'bath', label: 'Bath', x: 0, y: 3620, w: 4000, d: 3500 },
    ],
    items: [],
  }, { locale: 'en' });
  const result = planLocally('There is an empty place in a corner, put a bedroom there', lShaped, { loadLayout, locale: 'en' });
  const rooms = result.project.architecture.rooms;
  assert.equal(rooms.length, 4);
  const added = rooms.find(r => /bed/i.test(r.id));
  assert.ok(added);
  const xs = added.poly.map(p => p[0]);
  const ys = added.poly.map(p => p[1]);
  assert.ok(Math.min(...xs) >= 4000, `expected empty right corner, got x=${Math.min(...xs)}`);
  assert.ok(Math.min(...ys) >= 3500, `expected empty bottom corner, got y=${Math.min(...ys)}`);
});

test('dictated dislike of a sofa removes it instead of adding one', () => {
  const project = sample();
  const before = project.furniture.filter(item => item.type === 'sofa' || item.type === 'cornersofa').length;
  assert.ok(before > 0);
  const result = planLocally('je n\'aime pas le canapé', project, { loadLayout, locale: 'fr' });
  assert.equal(result.mood, 'reject');
  assert.equal(result.project.furniture.some(item => item.type === 'sofa'), false);
  assert.ok(result.taste.dislikes.includes('furn:sofa'));
});

test('dictated dislike of a square house rebuilds an L-shaped plan', () => {
  const result = planLocally('je n\'aime pas une maison carrée', sample(), { loadLayout, locale: 'fr' });
  assert.equal(result.mood, 'reject');
  assert.ok(result.project.architecture.rooms.some(room => room.id === 'balcony' || /balcon/i.test(room.name)));
  assert.ok(result.taste.dislikes.includes('square'));
  const xs = result.project.architecture.rooms.flatMap(room => room.poly.map(p => p[0]));
  const ys = result.project.architecture.rooms.flatMap(room => room.poly.map(p => p[1]));
  const ratio = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    / Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  assert.ok(ratio > 1.15 || result.project.architecture.rooms.length >= 6);
  const boxes = result.project.architecture.rooms.map(room => {
    const rx = room.poly.map(p => p[0]);
    const ry = room.poly.map(p => p[1]);
    return { id: room.id, x0: Math.min(...rx), y0: Math.min(...ry), x1: Math.max(...rx), y1: Math.max(...ry) };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
      assert.equal(overlap, false, `${a.id} overlaps ${b.id}`);
    }
  }
  assert.equal(result.project.architecture.rooms.filter(room => /^(master|bed\d+)$/.test(room.id)).length, 1);
  for (const room of result.project.architecture.rooms) {
    const xs = room.poly.map(point => point[0]);
    const ys = room.poly.map(point => point[1]);
    const width = Math.max(...xs) - Math.min(...xs);
    if (/^(master|bed\d+)$/.test(room.id)) assert.ok(width >= 3000, `${room.id} is only ${width} mm wide`);
  }
});

test('dictated dislike of the current design restyles the plan', () => {
  const project = sample();
  const before = JSON.stringify(project.rooms);
  const result = planLocally('je n\'aime pas ce design', project, { loadLayout, locale: 'fr' });
  assert.equal(result.mood, 'reject');
  assert.notEqual(JSON.stringify(result.project.rooms), before);
  assert.match(result.reply, /n'aimez pas|corrige|style|carré/i);
});

test('a three-bedroom dislike of a square house stays an open L without overlaps', () => {
  const three = JSON.parse(fs.readFileSync(new URL('../src/layouts/ThreeBedroom.json', import.meta.url), 'utf8'));
  const result = planLocally('je n\'aime pas une maison carrée', three, { loadLayout, locale: 'fr' });
  const rooms = result.project.architecture.rooms;
  assert.equal(rooms.filter(room => /^(master|bed\d+)$/.test(room.id)).length, 3);
  const boxes = rooms.map(room => {
    const xs = room.poly.map(point => point[0]);
    const ys = room.poly.map(point => point[1]);
    return { id: room.id, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
      assert.equal(overlap, false, `${a.id} overlaps ${b.id}`);
    }
  }
  const master = boxes.find(room => room.id === 'master');
  assert.ok(master.x1 - master.x0 >= 3000);
});

test('a vague dislike is remembered and restyles the plan', () => {
  const result = planLocally('je n\'aime pas certaines choses', sample(), { loadLayout, locale: 'fr' });
  assert.equal(result.mood, 'reject');
  assert.ok(result.taste.dislikes.includes('design'));
  assert.match(result.reply, /n'aimez pas/i);
});

test('ordinary furniture commands still work after taste parsing', () => {
  const project = sample();
  const before = project.furniture.filter(item => item.type === 'toilet').length;
  const result = planLocally('ajoute une toilette', project, { loadLayout, locale: 'fr' });
  assert.equal(result.project.furniture.filter(item => item.type === 'toilet').length, before + 1);
  assert.equal(result.mood, undefined);
});

test('a liked furniture command is not treated as taste', () => {
  const result = planLocally('ajoute un beau canapé', sample(), { loadLayout, locale: 'fr' });
  assert.ok(result.project.furniture.some(item => item.type === 'sofa'));
  assert.notEqual(result.mood, 'delight');
});

test('new homes default to a non-square plan, while a square house stays available', () => {
  const generated = planLocally('crée une maison 3 chambres', emptyPlan(), { loadLayout, locale: 'fr' });
  assert.equal(houseShape(generated.project).square, false);
  assert.ok(generated.project.architecture.rooms.some(room => room.id === 'balcony' || /balcon/i.test(room.name)));
  const square = planLocally('crée une maison carrée 2 chambres', emptyPlan(), { loadLayout, locale: 'fr' });
  assert.equal(houseShape(square.project).square, true);
});

test('refusing a square house works even without the words n aime pas', () => {
  for (const phrase of ['je ne veux pas une maison carrée', 'ne pas mettre la maison en carrée', 'fais une maison pas carrée', 'évite le carré']) {
    const result = planLocally(phrase, emptyPlan(), { loadLayout, locale: 'fr' });
    assert.equal(houseShape(result.project).square, false, phrase);
    assert.ok(result.project.architecture.rooms.length >= 5, phrase);
  }
});
