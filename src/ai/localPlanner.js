import { resolveFinish, resolveFurnitureType, resolveFurnitureTypes, resolveRoomKind } from './furnitureCatalog.js';
import { applyTool, findRooms, inspectPlan } from './planTools.js';
import { applyModelPayload, applyOps, exportCompactPlan, extractJson } from './planLang.js';
import { buildBlankPlan, ensureRoomForBlank, isBlankPlan, wantsNewPlan } from './blankPlan.js';
import { parseSpatialHint } from './spatialPlanner.js';
import { applyTaste, lShapeSpec, wantsSquarePlan } from './taste.js';
import { compileCompactPlan } from './compilePlan.js';
import { composePlan } from './composePlan.js';

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

function frenchUtterance(utterance) {
  return /[àâçéèêëîïôùû]|(\b(je|ajoute|toilette|salon|chambre|plan)\b)/i.test(utterance);
}

function detectRoom(text, project) {
  const rooms = inspectPlan(project).rooms;
  const named = rooms.find(room => fold(text).includes(fold(room.name)) || fold(text).includes(fold(room.id)));
  if (named) return named.id;
  const kind = resolveRoomKind(text);
  if (!kind) return '';
  return findRooms(project, kind)[0]?.id || kind;
}

function detectLayout(text) {
  if (/\b(empty|blank|vide|zero|blank)\b/.test(text) && /(plan|layout|pars|part|commence|vide)/.test(text)) return 'empty';
  if (/\b(4|four|quatre)\b/.test(text) && /(bed|chambre)/.test(text)) return '4';
  if (/\b(3|three|trois)\b/.test(text) && /(bed|chambre)/.test(text)) return '3';
  if (/\b(2|two|deux)\b/.test(text) && /(bed|chambre)/.test(text)) return '2';
  if (/\b(1|one|une|un)\b/.test(text) && /(bed|chambre)/.test(text)) return '1';
  return '';
}

export function planLocally(utterance, project, context = {}) {
  const locale = context.locale || (frenchUtterance(utterance) ? 'fr' : 'en');
  const text = fold(utterance);
  let working = JSON.parse(JSON.stringify(project));
  const clientActions = [];
  const notes = [];
  const run = (name, input) => {
    const outcome = applyTool(working, name, input, context);
    working = outcome.project;
    clientActions.push(...(outcome.clientActions || []));
    notes.push(outcome.result);
    return outcome.result;
  };

  const tasteResult = applyTaste(utterance, working, { ...context, locale });
  if (tasteResult) return { ...tasteResult, project: composePlan(tasteResult.project, { locale, utterance }) };

  const parsed = extractJson(utterance);
  if (parsed) {
    const applied = applyModelPayload(working, parsed.ops || parsed.plan || parsed.rooms ? parsed : { plan: parsed }, { ...context, locale });
    if (applied) {
      return reply(applied.project, applied.clientActions, applied.notes, utterance, applied.reply);
    }
  }

  if (/\b(undo|annule|annuler|undo|undo)\b/.test(text)) {
    run('undo', {});
    return reply(working, clientActions, notes, utterance, frenchUtterance(utterance) ? 'C\'est annulé.' : 'Undone.');
  }
  if (/\b(redo|retablis|rétablir|redo)\b/.test(text)) {
    run('redo', {});
    return reply(working, clientActions, notes, utterance, frenchUtterance(utterance) ? 'C\'est rétabli.' : 'Redone.');
  }
  if (/\b(export|exporte|exporter|sauvegarde le plan|json)\b/.test(text)) {
    const compact = exportCompactPlan(working);
    clientActions.push({ type: 'exportPlan', plan: compact });
    notes.push({ ok: true, exported: true });
    return reply(working, clientActions, notes, utterance, frenchUtterance(utterance) ? 'Le plan JSON est exporté.' : 'The JSON plan was exported.');
  }
  if (/\b(3d|three d|en 3d|vue 3d)\b/.test(text)) run('set_view', { mode: '3d' });
  if (/\b(2d|plan 2d|vue 2d)\b/.test(text) && !/\b3d\b/.test(text)) run('set_view', { mode: '2d' });

  const generated = buildBlankPlan(utterance, locale);
  if (generated || wantsNewPlan(utterance)) {
    working = generated || buildBlankPlan(`crée un plan 2 chambres`, locale);
    if ((context.taste?.dislikes || []).includes('square') && !wantsSquarePlan(utterance)) {
      const beds = (working.architecture?.rooms || []).filter(room => /bed|chambre|master/i.test(`${room.id} ${room.name}`)).length || 2;
      working = compileCompactPlan(lShapeSpec(beds, locale), { locale });
    }
    notes.push({ ok: true, layoutType: working.layoutType, rooms: Object.keys(working.rooms) });
    return reply(working, clientActions, notes, utterance, frenchUtterance(utterance) ? 'Le plan est créé.' : 'The plan was created.');
  }

  const layout = detectLayout(text);
  if (layout && /(switch|change|passe|passer|layout|plan|chambre|vide|zero)/.test(text)) {
    run('switch_layout', { layoutType: layout });
    if (layout === 'empty') {
      working.furniture = (working.furniture || []).filter(item => /^(window|door)/.test(item.type || ''));
      const space = working.architecture?.rooms?.[0];
      if (space) {
        const label = locale === 'fr' ? 'Espace' : 'Space';
        working.rooms[space.id] = { ...(working.rooms[space.id] || {}), name: label, mat: working.rooms[space.id]?.mat || space.mat };
        space.name = label;
      }
    }
  }

  if (isBlankPlan(working) && (resolveFurnitureType(utterance) || resolveRoomKind(utterance) || /(meuble|furnish|salon|toilette|cuisine|chambre)/.test(text))) {
    working = ensureRoomForBlank(working, utterance, locale);
    notes.push({ ok: true, prepared: true });
  }

  const room = detectRoom(utterance, working);
  const finish = resolveFinish(utterance);
  if (finish && /(floor|sol|finish|parquet|carrelage|floor|floor)/.test(text)) {
    run('set_room_finish', { room, finish });
  }

  if (/(label|nomme|nommer|appelle|appeler|rename|baptise)/.test(text) && room) {
    const labelMatch = utterance.match(/(?:label|nomme|appelle|rename)\s+(?:la |le |l'|cette )?(?:pi[eè]ce |salle |chambre )?(?:en |: )?(.+)$/i);
    if (labelMatch) run('rename_room', { room, name: labelMatch[1].trim() });
  }

  if (/(clear|empty|vide|vider|refais|redo the|change everything|tout changer|clear all|clear)/.test(text) && /(furniture|meuble|plan|piece|pièce|room|salon|tout|everything)/.test(text)) {
    run('clear_furniture', { room: /(tout|everything|plan)/.test(text) ? '' : room });
  }

  if (/(furnish|meuble|amenage|aménage|equipe|équipe|furnish)/.test(text) && room) {
    run('furnish_room', { room, replace: /(replace|refais|redo)/.test(text) });
  }

  const types = resolveFurnitureTypes(utterance);
  const type = types[0] || null;
  const roomKind = resolveRoomKind(utterance);
  const wantsRemove = /(remove|delete|enleve|enlève|supprime|retire|remove|delete|delete)/.test(text);
  const wantsMove = /(move|deplace|déplace|mets .* dans|move to)/.test(text);
  const wantsDislike = /(n aime pas|n'aime pas|deteste|hate|don't like|dislike)/.test(text);
  const wantsAdd = !wantsDislike && (/(add|ajoute|ajouter|place|mets|mettre|rajoute)/.test(text) || (!wantsRemove && !wantsMove && types.length > 0));
  const preparedBlank = notes.some(note => note?.prepared);

  if (!preparedBlank && !type && roomKind && wantsAdd) {
    const hint = parseSpatialHint(utterance);
    const hasSpatialPlacement = hint.wantsCorner || hint.wantsEmpty || Boolean(hint.dirX) || Boolean(hint.dirY) || /\b(there|here|ici|la|là)\b/.test(text);
    if (!hasSpatialPlacement && roomKind === 'bedroom' && ['1', '2', '3'].includes(String(working.layoutType))) {
      run('switch_layout', { layoutType: String(Number(working.layoutType) + 1) });
    } else {
      const applied = applyOps(working, [{ op: 'room', kind: roomKind }], { ...context, locale, utterance });
      working = applied.project;
      notes.push(...applied.notes);
    }
  } else if (types.length && wantsRemove) {
    for (const itemType of types) run('remove_furniture', { type: itemType, room });
  } else if (type && wantsMove) {
    run('move_furniture', { type, toRoom: room });
  } else if (types.length && wantsAdd) {
    const count = types.length === 1 && /\b(two|2|deux)\b/.test(text) ? 2 : 1;
    for (const itemType of types) run('add_furniture', { type: itemType, room, count });
  }

  if (!notes.length && /(chaleureux|warm|cozy|cosy|cocoon|ambiance douce|plus doux)/.test(text)) {
    const living = detectRoom('salon living', working) || room || 'living';
    run('furnish_room', { room: living, replace: false });
    run('add_furniture', { type: 'floorlamp', room: living, count: 1 });
    run('add_furniture', { type: 'plant', room: living, count: 1 });
  }
  if (!notes.length && /(lumineux|bright|eclair|plus de lumiere|more light)/.test(text)) {
    const target = room || detectRoom('salon living', working) || 'living';
    run('add_furniture', { type: 'floorlamp', room: target, count: 1 });
  }
  if (!notes.length && /(align|aligne|plus beau|prettier|esthetique|mieux compose|geometr)/.test(text)) {
    notes.push({ ok: true, composed: true });
  }

  if (!notes.length) {
    return {
      reply: defaultHelp(utterance),
      project: composePlan(working, { locale, utterance }),
      clientActions,
      actions: [],
      source: 'local',
    };
  }
  return reply(working, clientActions, notes, utterance, undefined, locale);
}

function reply(project, clientActions, notes, utterance, fallback, locale = 'fr') {
  const failed = notes.find(note => note && note.ok === false);
  const french = frenchUtterance(utterance);
  const replyText = failed
    ? (french ? `Je n'ai pas pu le faire: ${failed.error}` : `I could not do that: ${failed.error}`)
    : fallback || summarize(notes, french);
  return { reply: replyText, project: composePlan(project, { locale, utterance }), clientActions, actions: notes, source: 'local' };
}

function summarize(notes, french) {
  const added = notes.flatMap(note => note.added || []);
  const removed = notes.flatMap(note => note.removed || (note.removedCount ? [note] : []));
  if (notes.some(note => note.rooms && note.layoutType)) {
    return french ? 'Le plan est créé.' : 'The plan was created.';
  }
  if (added.length) {
    const label = added.map(item => item.type).join(', ');
    return french ? `C'est fait, j'ai ajouté: ${label}.` : `Done. I added: ${label}.`;
  }
  if (notes.some(note => note.layoutType)) {
    return french ? 'Le plan a été remplacé.' : 'The plan was replaced.';
  }
  if (notes.some(note => note.mode)) {
    return french ? 'Vue mise à jour.' : 'View updated.';
  }
  if (notes.some(note => note.exported)) {
    return french ? 'Le plan JSON est exporté.' : 'The JSON plan was exported.';
  }
  if (removed.length || notes.some(note => note.removed)) {
    return french ? 'C\'est retiré du plan.' : 'Removed from the plan.';
  }
  return french ? 'C\'est fait.' : 'Done.';
}

function defaultHelp(utterance) {
  const french = frenchUtterance(utterance);
  return french
    ? 'Je peux créer un plan, poser des meubles, et aussi écouter vos goûts : dites ce que vous n’aimez pas, je m’en souviens et je change le dessin.'
    : 'I can create a plan, place furniture, and listen to taste: say what you dislike, I remember it and change the drawing.';
}

export { applyOps };
