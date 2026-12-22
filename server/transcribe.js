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

const DEFAULT_MODEL = process.env.WHISPER_MODEL || 'Xenova/whisper-base';
const IDLE_UNLOAD_MS = Number(process.env.WHISPER_IDLE_MS || 90_000);

let transcriberPromise = null;
let unloadTimer = 0;
let activeJobs = 0;

function getTranscriber() {
  if (!transcriberPromise) {
    transcriberPromise = pipeline('automatic-speech-recognition', DEFAULT_MODEL, {
      dtype: process.env.WHISPER_DTYPE || 'q8',
    });
  }
  return transcriberPromise;
}

function scheduleUnload() {
  if (unloadTimer) clearTimeout(unloadTimer);
  unloadTimer = setTimeout(() => {
    unloadTimer = 0;
    if (activeJobs > 0) return scheduleUnload();
    transcriberPromise = null;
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
  for (let i = 0, offset = dataOffset; i < count; i += 1, offset += frame) {
    samples[i] = view.getInt16(offset, true) / 32768;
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

export async function warmupTranscriber() {
  if (process.env.WHISPER_WARMUP !== '1') return false;
  const transcriber = await getTranscriber();
  const silence = new Float32Array(16000);
  await transcriber(silence, { language: 'en', task: 'transcribe' });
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

export async function transcribeAudio(buffer, { locale = 'fr', mimeType = 'audio/webm' } = {}) {
  if (!buffer?.length) throw new Error('Audio required');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-stt-'));
  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm';
  const inputPath = path.join(dir, `input.${ext}`);
  const wavPath = path.join(dir, 'output.wav');
  try {
    await fs.writeFile(inputPath, buffer);
    if (ext === 'wav') await fs.copyFile(inputPath, wavPath);
    else await convertToWav(inputPath, wavPath);
    const wav = await fs.readFile(wavPath);
    const audio = wavToFloat32(wav);
    activeJobs += 1;
    try {
      const transcriber = await getTranscriber();
      const language = locale ? whisperLanguage(locale) : await detectLanguage(transcriber, audio, 'fr');
      const result = await transcriber(audio, { language, task: 'transcribe' });
      return cleanTranscript(result?.text);
    } finally {
      activeJobs = Math.max(0, activeJobs - 1);
      scheduleUnload();
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
