import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from '@huggingface/transformers';

const LANGUAGE_MAP = {
  en: 'english', fr: 'french', de: 'german', es: 'spanish', it: 'italian',
  ja: 'japanese', ko: 'korean', zh: 'chinese', 'zh-TW': 'chinese', 'pt-BR': 'portuguese',
  ru: 'russian', ar: 'arabic', fa: 'persian', tr: 'turkish', vi: 'vietnamese',
  th: 'thai', uk: 'ukrainian', pl: 'polish', id: 'indonesian', el: 'greek',
};

const QUALITY_MODEL = process.env.WHISPER_MODEL || 'Xenova/whisper-small';
const LIVE_OVERRIDE = process.env.WHISPER_LIVE_MODEL || '';
const LIVE_WHISPER = 'Xenova/whisper-tiny';
const LIVE_MOONSHINE_FR = 'onnx-community/moonshine-tiny-fr-ONNX';
const LIVE_MOONSHINE_EN = 'onnx-community/moonshine-tiny-ONNX';
const IDLE_UNLOAD_MS = Number(process.env.WHISPER_IDLE_MS || 90_000);
const DTYPE = process.env.WHISPER_DTYPE || 'q8';

const transcribers = new Map();
let unloadTimer = 0;
let activeJobs = 0;

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

function isMoonshine(id) {
  return /moonshine/i.test(id);
}

function liveModelsFor(locale) {
  if (LIVE_OVERRIDE) return [LIVE_OVERRIDE];
  const lang = String(locale || '').slice(0, 2).toLowerCase();
  if (lang === 'fr') return [LIVE_MOONSHINE_FR, LIVE_MOONSHINE_EN];
  if (lang === 'en' || !lang) return [LIVE_MOONSHINE_EN, LIVE_MOONSHINE_FR];
  return [LIVE_WHISPER];
}

function commandScore(text) {
  const value = fold(text);
  if (!value) return 0;
  let score = 0;
  const frenchCmd = /\b(je|ajoute|ajouter|veux|mets|mettre|enleve|retire|supprime|rajoute)\b/.test(value);
  const englishCmd = /\b(add|want|place|put|remove|delete|create|make|need)\b/.test(value);
  const noun = /\b(toilette|toilet|canape|sofa|salon|living|chambre|bedroom|cuisine|kitchen|maison|house|salle|bathroom|parking|plan|lampe|lamp|plante|plant)\b/.test(value);
  if (frenchCmd) score += 4;
  if (englishCmd) score += 4;
  if (noun) score += 2;
  if ((frenchCmd || englishCmd) && noun) score += 2;
  return score;
}

function getTranscriber(id) {
  if (!transcribers.has(id)) {
    transcribers.set(id, pipeline('automatic-speech-recognition', id, { dtype: DTYPE }));
  }
  return transcribers.get(id);
}

function scheduleUnload() {
  if (unloadTimer) clearTimeout(unloadTimer);
  unloadTimer = setTimeout(() => {
    unloadTimer = 0;
    if (activeJobs > 0) return scheduleUnload();
    transcribers.clear();
  }, IDLE_UNLOAD_MS);
  unloadTimer.unref?.();
}

function whisperLanguage(locale) {
  return LANGUAGE_MAP[locale] || LANGUAGE_MAP[String(locale || '').slice(0, 2)] || 'french';
}

function wavToFloat32(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (buffer.length < 44) throw new Error('Invalid WAV audio');
  let offset = 12;
  let dataOffset = 44;
  let bits = 16;
  let channels = 1;
  while (offset + 8 <= buffer.length) {
    const id = String.fromCharCode(buffer[offset], buffer[offset + 1], buffer[offset + 2], buffer[offset + 3]);
    const size = view.getUint32(offset + 4, true);
    if (id === 'fmt ') {
      channels = view.getUint16(offset + 10, true);
      bits = view.getUint16(offset + 22, true);
    }
    if (id === 'data') {
      dataOffset = offset + 8;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (bits !== 16) throw new Error('WAV must be 16-bit PCM');
  const frame = 2 * channels;
  const count = Math.floor((buffer.length - dataOffset) / frame);
  if (!count) throw new Error('Empty audio');
  const samples = new Float32Array(count);
  for (let i = 0, cursor = dataOffset; i < count; i += 1, cursor += frame) {
    samples[i] = view.getInt16(cursor, true) / 32768;
  }
  return samples;
}

function convertToWav(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', ['-y', '-i', inputPath, '-ar', '16000', '-ac', '1', '-f', 'wav', outputPath], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    ffmpeg.stderr.on('data', chunk => { stderr += chunk.toString(); });
    ffmpeg.on('error', reject);
    ffmpeg.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || 'Audio conversion failed'));
    });
  });
}

function languageFromToken(transcriber, token) {
  const langToId = transcriber.model?.generation_config?.lang_to_id || {};
  const match = Object.entries(langToId).find(([, id]) => Number(id) === Number(token));
  const code = match?.[0]?.replace(/[<|>]/g, '');
  return code || '';
}

async function detectLanguage(transcriber, audio, fallbackLocale) {
  try {
    const inputs = await transcriber.processor(audio);
    const start = transcriber.model.config.decoder_start_token_id;
    const output = await transcriber.model.generate({
      inputs: inputs.input_features,
      decoder_input_ids: [[start]],
      max_new_tokens: 1,
    });
    const tokens = output?.[0]?.tolist?.() || output?.sequences?.[0]?.tolist?.() || [];
    const detected = languageFromToken(transcriber, tokens[1]);
    if (detected) return detected;
  } catch {
    /* keep the UI locale if detection fails */
  }
  return whisperLanguage(fallbackLocale);
}

async function runModel(id, audio, locale) {
  const transcriber = await getTranscriber(id);
  if (isMoonshine(id)) {
    const result = await transcriber(audio);
    return cleanTranscript(result?.text);
  }
  const language = locale ? whisperLanguage(locale) : await detectLanguage(transcriber, audio, 'fr');
  const result = await transcriber(audio, {
    language,
    task: 'transcribe',
    return_timestamps: false,
  });
  return cleanTranscript(result?.text);
}

export async function warmupTranscriber() {
  const silence = new Float32Array(16000);
  const models = LIVE_OVERRIDE ? [LIVE_OVERRIDE] : [LIVE_MOONSHINE_FR, LIVE_MOONSHINE_EN];
  for (const id of models) {
    await runModel(id, silence, id.includes('-fr-') ? 'fr' : 'en');
  }
  scheduleUnload();
  return true;
}

function cleanTranscript(text) {
  const cleaned = String(text || '')
    .replace(/\[(?:BLANK_AUDIO|Music|Musique|Silence|NOISE|INAUDIBLE)\]/gi, '')
    .replace(/\((?:musique|music|silence|bruit)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned === '...' ? '' : cleaned;
}

async function audioFromBuffer(buffer, mimeType) {
  const wavLike = mimeType.includes('wav') || (buffer.length > 12 && buffer.slice(0, 4).toString() === 'RIFF');
  if (wavLike) return wavToFloat32(buffer);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-stt-'));
  const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm';
  const inputPath = path.join(dir, `input.${ext}`);
  const wavPath = path.join(dir, 'output.wav');
  try {
    await fs.writeFile(inputPath, buffer);
    await convertToWav(inputPath, wavPath);
    return wavToFloat32(await fs.readFile(wavPath));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function transcribeAudio(buffer, { locale = 'fr', mimeType = 'audio/webm', live = true } = {}) {
  if (!buffer?.length) throw new Error('Audio required');
  const started = Date.now();
  const audio = await audioFromBuffer(buffer, mimeType);
  activeJobs += 1;
  try {
    if (!live) {
      const text = await runModel(QUALITY_MODEL, audio, locale);
      return { text, ms: Date.now() - started, model: QUALITY_MODEL };
    }
    const models = liveModelsFor(locale);
    let best = { text: '', score: -1, model: models[0] };
    for (const id of models) {
      const text = await runModel(id, audio, locale);
      const score = commandScore(text);
      if (score > best.score || (score === best.score && text.length > best.text.length)) {
        best = { text, score, model: id };
      }
      if (score >= 6) break;
    }
    return {
      text: best.text,
      ms: Date.now() - started,
      model: best.model,
    };
  } finally {
    activeJobs = Math.max(0, activeJobs - 1);
    scheduleUnload();
  }
}

export function liveWhisperModel(locale = 'fr') {
  return liveModelsFor(locale)[0];
}
