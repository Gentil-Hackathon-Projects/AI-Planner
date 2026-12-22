import { planLocally } from '../src/ai/localPlanner.js';
import { bedrockStatus, runBedrockAi } from './bedrockAi.js';
import { createLayoutStore } from './layoutStore.js';
import { transcribeAudio, warmupTranscriber } from './transcribe.js';

const loadLayout = createLayoutStore();

function wantsStream(req) {
  return String(req.headers?.accept || '').includes('text/event-stream');
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function openStream(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
  });
  return event => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };
}

function readRawBody(req, limit = 1_500_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readBody(req, limit = 1_500_000) {
  return readRawBody(req, limit).then(buffer => {
    try { return JSON.parse(buffer.toString('utf8') || '{}'); }
    catch { throw new Error('Invalid JSON'); }
  });
}

function validProject(project) {
  return project && typeof project === 'object' && Array.isArray(project.furniture) && project.rooms && typeof project.rooms === 'object';
}

async function runCommand({ utterance, locale, history, project, taste, onProgress }) {
  const status = bedrockStatus();
  if (status.configured) {
    try {
      return await runBedrockAi({ utterance, locale, project, history, taste, loadLayout, onProgress });
    } catch (error) {
      if (!status.fallback) throw error;
      const fallback = planLocally(utterance, project, { loadLayout, locale, taste });
      onProgress?.({ type: 'progress', project: fallback.project, clientActions: fallback.clientActions || [] });
      return { ...fallback, warning: error.message || 'Bedrock unavailable, local planner used' };
    }
  }
  if (!status.fallback) {
    const error = new Error('AWS Bedrock is not configured');
    error.status = 503;
    throw error;
  }
  const fallback = planLocally(utterance, project, { loadLayout, locale, taste });
  onProgress?.({ type: 'progress', project: fallback.project, clientActions: fallback.clientActions || [] });
  return { ...fallback, warning: 'AWS Bedrock is not configured; local planner used' };
}

export async function handleAiRequest(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/api/ai/status') {
    json(res, 200, { ok: true, ...bedrockStatus() });
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/ai/warmup') {
    try {
      await warmupTranscriber();
      json(res, 200, { ok: true });
    } catch (error) {
      json(res, 500, { ok: false, error: error.message || 'Warmup failed' });
    }
    return true;
  }
  if (req.method === 'POST' && url.pathname === '/api/ai/transcribe') {
    try {
      const audio = await readRawBody(req, 2_500_000);
      const locale = String(url.searchParams.get('locale') || 'fr').slice(0, 12);
      const live = url.searchParams.get('live') !== '0';
      const result = await transcribeAudio(audio, {
        locale,
        mimeType: String(req.headers['content-type'] || 'audio/webm'),
        live,
      });
      json(res, 200, { ok: true, text: result.text, ms: result.ms, model: result.model });
    } catch (error) {
      json(res, 400, { ok: false, error: error.message || 'Transcription failed' });
    }
    return true;
  }
  if (req.method !== 'POST' || url.pathname !== '/api/ai/command') return false;

  const stream = wantsStream(req);
  try {
    const body = await readBody(req);
    const utterance = String(body.utterance || '').trim();
    if (!utterance) {
      json(res, 400, { ok: false, error: 'utterance required' });
      return true;
    }
    if (!validProject(body.project)) {
      json(res, 400, { ok: false, error: 'project snapshot required' });
      return true;
    }

    const locale = String(body.locale || 'en').slice(0, 12);
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const taste = body.taste && typeof body.taste === 'object' ? body.taste : null;

    if (stream) {
      const send = openStream(res);
      try {
        const result = await runCommand({
          utterance,
          locale,
          history,
          taste,
          project: body.project,
          onProgress: event => send(event),
        });
        send({ type: 'done', ok: true, ...result });
      } catch (error) {
        send({ type: 'error', ok: false, error: error.message || 'AI request failed' });
      }
      res.end();
      return true;
    }

    try {
      const result = await runCommand({ utterance, locale, history, taste, project: body.project });
      json(res, 200, { ok: true, ...result });
    } catch (error) {
      json(res, error.status || 502, { ok: false, error: error.message || 'Bedrock request failed', source: 'bedrock' });
    }
    return true;
  } catch (error) {
    json(res, 400, { ok: false, error: error.message || 'Bad request' });
    return true;
  }
}
