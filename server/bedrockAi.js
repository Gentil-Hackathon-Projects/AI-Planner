import { BedrockRuntimeClient, ConverseStreamCommand } from '@aws-sdk/client-bedrock-runtime';
import { applyModelPayload, applyOps, exportCompactPlan, extractJson } from '../src/ai/planLang.js';
import { inspectPlan } from '../src/ai/planTools.js';
import { ragPrompt } from '../src/ai/planRag.js';
import { planLocally } from '../src/ai/localPlanner.js';
import { formatSpatialPromptSummary } from '../src/ai/spatialPlanner.js';
import { architecturePrompt } from '../src/ai/architectureKnowledge.js';
import { composePlan } from '../src/ai/composePlan.js';

const MAX_TOKENS = 4096;

function hasAwsAuth() {
  return Boolean(
    process.env.AWS_BEARER_TOKEN_BEDROCK ||
    process.env.AWS_ACCESS_KEY_ID ||
    process.env.AWS_PROFILE ||
    process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI ||
    process.env.AWS_WEB_IDENTITY_TOKEN_FILE
  );
}

export function bedrockStatus() {
  const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1';
  const modelId = process.env.BEDROCK_MODEL_ID || (region.startsWith('us-') || region.startsWith('ca-')
    ? 'us.openai.gpt-6-sol'
    : 'global.openai.gpt-6-sol');
  return {
    configured: hasAwsAuth(),
    region,
    modelId,
    fallback: process.env.AI_ALLOW_LOCAL_FALLBACK !== '0',
  };
}

function createClient() {
  const { region } = bedrockStatus();
  const config = { region, maxAttempts: 3, retryMode: 'adaptive' };
  if (process.env.AWS_BEARER_TOKEN_BEDROCK) {
    config.token = { token: process.env.AWS_BEARER_TOKEN_BEDROCK };
    config.authSchemePreference = ['httpBearerAuth'];
  }
  return new BedrockRuntimeClient(config);
}

function systemPrompt(locale, snapshot, utterance, taste) {
  return [{
    text: [
      'You edit a live floor plan by returning compact JSON only. No markdown.',
      'The user may dictate taste or emotion: likes, dislikes, frustration, “I don’t like this design”, “I don’t like a square house”. Treat that as a real instruction. Acknowledge the feeling in reply, remember it, and change the plan.',
      'If they dislike a square house, replace the plan with an L-shaped home and a balcony. If they dislike a furniture piece, remove or replace it. If they dislike the design, restyle floors and furniture.',
      'A square house is allowed when the user explicitly asks for it, but it is no longer the default. Prefer an L-shaped or stepped plan with a longer living wing. Never wrap an L-shaped room layout in a rectangular outer box.',
      architecturePrompt(),
      'Never emit leftover rooms such as access tunnels. Attach parking directly to the house. Align rooms, share walls, and compose furniture geometrically.',
      'JSON must include reply, mood (reject|frustrated|delight|neutral), and ops or plan.',
      'Read the spatial analysis carefully: never place rooms on crowded sides or overlapping existing rooms. Prefer empty corners/voids inside the house bounds or the least-crowded side.',
      'Use catalog types only. Prefer a full compact plan when the canvas is blank or the user asks to create a home.',
      'Otherwise return ops that change the current compact plan. For {"op":"room","kind":...}, you may omit x,y so the spatial engine places it in the best empty corner, or use exact coordinates from emptyVoids.',
      ragPrompt(utterance, locale),
      `Remembered taste: ${JSON.stringify(taste || { likes: [], dislikes: [] })}.`,
      `Spatial analysis:\n${formatSpatialPromptSummary(snapshot)}`,
      `Current compact plan: ${JSON.stringify(exportCompactPlan(snapshot))}.`,
      `Room sizes, areas, measures and catalog: ${JSON.stringify(inspectPlan(snapshot))}.`,
    ].join('\n'),
  }];
}

function textFrom(message) {
  return (message?.content || []).map(block => block.text).filter(Boolean).join('\n').trim();
}

function extractCompletedOps(rawText) {
  const match = rawText.match(/"ops"\s*:\s*\[/);
  if (!match) return [];
  const start = match.index + match[0].length;
  const ops = [];
  let depth = 0;
  let objStart = -1;
  let inString = false;
  let escaped = false;
  for (let i = start; i < rawText.length; i++) {
    const ch = rawText[i];
    if (escaped) { escaped = false; continue; }
    if (ch === '\\' && inString) { escaped = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && objStart >= 0) {
        try { ops.push(JSON.parse(rawText.slice(objStart, i + 1))); } catch { /* ignore incomplete */ }
        objStart = -1;
      }
    } else if (ch === ']' && depth === 0) {
      break;
    }
  }
  return ops;
}

export async function runBedrockAi({ utterance, locale, project, history = [], taste, loadLayout, onProgress }) {
  const status = bedrockStatus();
  const client = createClient();
  const messages = [];

  for (const turn of history.slice(-4)) {
    if (!turn?.role || !turn?.text) continue;
    messages.push({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: [{ text: String(turn.text).slice(0, 800) }] });
  }
  messages.push({ role: 'user', content: [{ text: String(utterance).slice(0, 2000) }] });

  const response = await client.send(new ConverseStreamCommand({
    modelId: status.modelId,
    system: systemPrompt(locale, project, utterance, taste),
    messages,
    inferenceConfig: { maxTokens: MAX_TOKENS },
  }));

  let fullText = '';
  let workingProject = project;
  const streamedClientActions = [];
  const streamedNotes = [];
  let appliedOpsCount = 0;

  for await (const event of response.stream || []) {
    const delta = event.contentBlockDelta?.delta?.text;
    if (!delta) continue;
    fullText += delta;
    const ops = extractCompletedOps(fullText);
    if (ops.length > appliedOpsCount) {
      const nextOps = ops.slice(appliedOpsCount);
      appliedOpsCount = ops.length;
      const step = applyOps(workingProject, nextOps, { loadLayout, locale, utterance });
      workingProject = composePlan(step.project, { locale, utterance });
      streamedClientActions.push(...(step.clientActions || []));
      streamedNotes.push(...(step.notes || []));
      onProgress?.({
        type: 'progress',
        project: workingProject,
        clientActions: step.clientActions || [],
      });
    }
  }

  const trimmedText = fullText.trim();
  if (!trimmedText) throw new Error('Bedrock returned an empty message');

  const payload = extractJson(trimmedText);
  let applied = null;
  if (appliedOpsCount > 0 && payload && Array.isArray(payload.ops) && payload.ops.length === appliedOpsCount) {
    applied = {
      project: workingProject,
      clientActions: streamedClientActions,
      notes: streamedNotes,
      reply: payload.reply || '',
    };
  } else {
    applied = applyModelPayload(project, payload, { loadLayout, locale, utterance });
  }

  const allFailed = applied && applied.notes?.length > 0 && applied.notes.every(note => note?.ok === false);
  if (!applied || allFailed) {
    const local = planLocally(utterance, project, { loadLayout, locale, taste });
    onProgress?.({ type: 'progress', project: local.project, clientActions: local.clientActions || [] });
    const fallbackReply = allFailed ? local.reply : (trimmedText || local.reply);
    return { ...local, project: composePlan(local.project, { locale, utterance }), reply: fallbackReply, source: 'bedrock', modelId: status.modelId };
  }

  if (appliedOpsCount === 0) {
    onProgress?.({
      type: 'progress',
      project: applied.project,
      clientActions: applied.clientActions || [],
    });
  }
  return {
    reply: applied.reply || payload?.reply || 'Done.',
    project: composePlan(applied.project, { locale, utterance }),
    clientActions: applied.clientActions || [],
    actions: applied.notes || [],
    mood: payload?.mood || '',
    taste: taste || null,
    source: 'bedrock',
    modelId: status.modelId,
  };
}
