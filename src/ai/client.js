import { planLocally } from './localPlanner.js';
import { loadLayout } from './layoutLoader.js';
import { readTaste, writeTaste } from './taste.js';

export function readStoredTaste() {
  return readTaste();
}

export async function fetchAiStatus() {
  const response = await fetch('/api/ai/status');
  if (!response.ok) throw new Error('AI API unavailable');
  return response.json();
}

export function planLocallyNow(utterance, project, locale) {
  const result = planLocally(utterance, project, { loadLayout, locale, taste: readTaste() });
  if (result?.taste) writeTaste(result.taste);
  return result;
}

function downloadPlan(plan) {
  const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'plan.json';
  link.click();
  URL.revokeObjectURL(url);
}

export async function warmupTranscriber() {
  await fetch('/api/ai/warmup', { method: 'POST' }).catch(() => {});
}

export async function transcribeAudio(blob, locale, { live = true } = {}) {
  const response = await fetch(`/api/ai/transcribe?locale=${encodeURIComponent(locale || 'fr')}&live=${live ? '1' : '0'}`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'audio/wav' },
    body: blob,
  });
  const data = await response.json().catch(() => ({ ok: false, error: 'Invalid transcription response' }));
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Transcription failed');
  return String(data.text || '').trim();
}

export async function sendAiCommand(payload, onProgress) {
  const response = await fetch('/api/ai/command', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
  });

  const type = response.headers.get('content-type') || '';
  if (!response.ok && !type.includes('text/event-stream')) {
    const data = await response.json().catch(() => ({ ok: false, error: 'Invalid AI response' }));
    throw new Error(data.error || 'AI request failed');
  }

  if (!type.includes('text/event-stream') || !response.body) {
    const data = await response.json().catch(() => ({ ok: false, error: 'Invalid AI response' }));
    if (!response.ok || data.ok === false) throw new Error(data.error || 'AI request failed');
    return data;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let donePayload = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';
    for (const chunk of chunks) {
      const line = chunk.split('\n').find(item => item.startsWith('data:'));
      if (!line) continue;
      const event = JSON.parse(line.slice(5).trim());
      if (event.type === 'progress') onProgress?.({ ...event, preview: true });
      if (event.type === 'error') throw new Error(event.error || 'AI request failed');
      if (event.type === 'done') donePayload = event;
    }
  }

  if (!donePayload || donePayload.ok === false) throw new Error(donePayload?.error || 'AI request failed');
  return donePayload;
}

let editorModule = null;

export async function readEditorSnapshot() {
  if (!editorModule) editorModule = await import('../editor/planEditor.js');
  return JSON.parse(editorModule.snap());
}

export function applyAiResult(result) {
  const actions = result?.clientActions || [];
  const historyOnly = actions.length > 0 && actions.every(action => action.type === 'undo' || action.type === 'redo');
  const project = result?.project;
  if (!historyOnly && project && Array.isArray(project.furniture) && project.architecture && project.rooms) {
    window.dispatchEvent(new CustomEvent('floorplan:studio-restore', { detail: { project, preview: Boolean(result?.preview) } }));
  }
  for (const action of actions) {
    if (action.type === 'exportPlan' && action.plan) downloadPlan(action.plan);
    else window.dispatchEvent(new CustomEvent('floorplan:ai-action', { detail: action }));
  }
}
