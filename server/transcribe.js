import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from '@huggingface/transformers';

const QUALITY_MODEL = process.env.WHISPER_MODEL || 'Xenova/whisper-small';
const LIVE_MODEL = process.env.WHISPER_LIVE_MODEL || 'Xenova/whisper-tiny.en';
const IDLE_UNLOAD_MS = Number(process.env.WHISPER_IDLE_MS || 90_000);
const DTYPE = process.env.WHISPER_DTYPE || 'q8';

const transcribers = new Map();
let unloadTimer = 0;
let activeJobs = 0;
let jobChain = Promise.resolve();

function isEnglishOnly(id) {
  return /\.en(?:$|\/)/i.test(id) || /moonshine/i.test(id);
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

async function runModel(id, audio) {
  const transcriber = await getTranscriber(id);
  const result = isEnglishOnly(id)
    ? await transcriber(audio)
    : await transcriber(audio, {
      language: 'english',
      task: 'transcribe',
      return_timestamps: false,
    });
  return cleanTranscript(result?.text);
}

export async function warmupTranscriber() {
  const silence = new Float32Array(16000);
  await runModel(LIVE_MODEL, silence);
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

async function transcribeNow(buffer, { mimeType = 'audio/webm', live = true } = {}) {
  if (!buffer?.length) throw new Error('Audio required');
  const started = Date.now();
  const audio = await audioFromBuffer(buffer, mimeType);
  activeJobs += 1;
  try {
    const model = live ? LIVE_MODEL : QUALITY_MODEL;
    const text = await runModel(model, audio);
    return {
      text,
      ms: Date.now() - started,
      model,
    };
  } finally {
    activeJobs = Math.max(0, activeJobs - 1);
    scheduleUnload();
  }
}

export function transcribeAudio(buffer, options = {}) {
  const run = jobChain.then(() => transcribeNow(buffer, options));
  jobChain = run.catch(() => {});
  return run;
}

export function liveWhisperModel() {
  return LIVE_MODEL;
}
