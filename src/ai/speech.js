import pcmCaptureUrl from './pcmCapture.worklet.js?url';

const LOCALE_MAP = {
  en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT',
  ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', 'zh-TW': 'zh-TW', 'pt-BR': 'pt-BR',
  ru: 'ru-RU', ar: 'ar-SA', fa: 'fa-IR', tr: 'tr-TR', vi: 'vi-VN',
  th: 'th-TH', uk: 'uk-UA', pl: 'pl-PL', id: 'id-ID', el: 'el-GR',
};

const SILENCE_MS = 280;
const PREROLL_MS = 450;
const END_SILENCE_MS = 260;
const MIN_SPEECH_MS = 220;
const MIN_VOICED_MS = 160;
const MAX_SPEECH_MS = 14000;
const PARTIAL_MS = 400;
const TARGET_RATE = 16000;
const CALIBRATION_MS = 450;
const START_RATIO = 2.2;
const CONTINUE_RATIO = 1.4;
const MIN_START_RMS = 0.012;
const MIN_CONTINUE_RMS = 0.007;
const START_FRAMES = 2;

export function speechLocale(locale) {
  return LOCALE_MAP[locale] || locale || 'en-US';
}

export function speechSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function recorderSupported() {
  return typeof window !== 'undefined'
    && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof AudioContext !== 'undefined'
    && typeof AudioWorkletNode !== 'undefined';
}

function rmsFromFloat(buffer) {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

function downsample(buffer, fromRate, toRate) {
  if (fromRate === toRate) return buffer;
  const ratio = fromRate / toRate;
  const length = Math.max(1, Math.round(buffer.length / ratio));
  const output = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(buffer.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += buffer[j];
    output[i] = sum / Math.max(1, end - start);
  }
  return output;
}

function encodeWav(float32, sampleRate) {
  const bytes = new ArrayBuffer(44 + float32.length * 2);
  const view = new DataView(bytes);
  const write = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + float32.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, float32.length * 2, true);
  let offset = 44;
  for (let i = 0; i < float32.length; i++, offset += 2) {
    const sample = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

function concatFloat32(chunks) {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export async function createRecorderSession({ onPartial, onPartialAudio, onUtterance, onLevel, onError, onEnd, onStart }) {
  if (!recorderSupported()) throw new Error('recorder-unsupported');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  const audioContext = new AudioContext();
  if (!audioContext.audioWorklet) {
    stream.getTracks().forEach(track => track.stop());
    audioContext.close().catch(() => {});
    throw new Error('recorder-unsupported');
  }
  try {
    await audioContext.audioWorklet.addModule(pcmCaptureUrl);
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    audioContext.close().catch(() => {});
    throw error;
  }
  await audioContext.resume().catch(() => {});
  const source = audioContext.createMediaStreamSource(stream);
  const processor = new AudioWorkletNode(audioContext, 'pcm-capture', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
  });
  const mute = audioContext.createGain();
  mute.gain.value = 0;
  source.connect(processor);
  processor.connect(mute);
  mute.connect(audioContext.destination);

  const prerollLimit = Math.round(audioContext.sampleRate * (PREROLL_MS / 1000));
  const frameSize = 2048;
  let closed = false;
  let active = false;
  let paused = false;
  let noiseFloor = 0.004;
  let speaking = false;
  let speechStartedAt = 0;
  let lastVoiceAt = 0;
  let voicedRun = 0;
  let voicedMs = 0;
  let preroll = [];
  let prerollSamples = 0;
  let uttered = [];
  let pending = [];
  let pendingSamples = 0;
  let lastPartialAt = 0;

  function stopTracks() {
    processor.port.onmessage = null;
    try { processor.disconnect(); } catch { /* already stopped */ }
    try { source.disconnect(); } catch { /* already stopped */ }
    stream.getTracks().forEach(track => track.stop());
    audioContext.close().catch(() => {});
  }

  function pushPreroll(frame) {
    preroll.push(frame);
    prerollSamples += frame.length;
    while (prerollSamples > prerollLimit && preroll.length) {
      prerollSamples -= preroll[0].length;
      preroll.shift();
    }
  }

  function adaptNoise(rms) {
    if (rms <= 0.0002) return;
    if (rms < noiseFloor) noiseFloor = Math.max(0.003, noiseFloor * 0.85 + rms * 0.15);
    else noiseFloor = Math.min(0.02, noiseFloor * 0.99 + rms * 0.01);
  }

  function startThreshold() {
    return Math.max(MIN_START_RMS, noiseFloor * START_RATIO);
  }

  function continueThreshold() {
    return Math.max(MIN_CONTINUE_RMS, noiseFloor * CONTINUE_RATIO);
  }

  function resetUtterance() {
    speaking = false;
    speechStartedAt = 0;
    lastVoiceAt = 0;
    voicedRun = 0;
    voicedMs = 0;
    uttered = [];
    preroll = [];
    prerollSamples = 0;
    pending = [];
    pendingSamples = 0;
    lastPartialAt = 0;
    onLevel?.(0);
  }

  function finishUtterance(force = false) {
    if (!speaking) return false;
    const pcm = concatFloat32(uttered);
    const hadVoice = voicedMs >= MIN_VOICED_MS || (force && voicedMs >= 80);
    resetUtterance();
    if (closed || !hadVoice || pcm.length < audioContext.sampleRate * 0.25) {
      onPartial?.('');
      return false;
    }
    const wav = encodeWav(downsample(pcm, audioContext.sampleRate, TARGET_RATE), TARGET_RATE);
    onUtterance?.(wav);
    onPartial?.('');
    return true;
  }

  function handleFrame(frame) {
    if (closed || !active) return;
    const rms = rmsFromFloat(frame);
    const now = Date.now();
    const frameMs = (frame.length / audioContext.sampleRate) * 1000;
    if (paused) {
      onLevel?.(0);
      return;
    }
    onLevel?.(Math.min(1, rms / 0.08));
    if (!speaking) {
      pushPreroll(frame);
      if (rms > startThreshold()) {
        voicedRun += 1;
      } else {
        voicedRun = 0;
        adaptNoise(rms);
      }
      if (voicedRun >= START_FRAMES) {
        speaking = true;
        speechStartedAt = now;
        lastVoiceAt = now;
        uttered = preroll.slice();
        voicedMs = frameMs * voicedRun;
        onPartial?.('…');
      }
      return;
    }
    uttered.push(frame);
    if (rms > continueThreshold()) {
      lastVoiceAt = now;
      voicedMs += frameMs;
    }
    const elapsed = now - speechStartedAt;
    if (onPartialAudio && voicedMs >= MIN_VOICED_MS && now - lastPartialAt >= PARTIAL_MS) {
      lastPartialAt = now;
      const wav = encodeWav(downsample(concatFloat32(uttered), audioContext.sampleRate, TARGET_RATE), TARGET_RATE);
      onPartialAudio(wav);
    }
    if ((now - lastVoiceAt > END_SILENCE_MS && elapsed > MIN_SPEECH_MS) || elapsed > MAX_SPEECH_MS) {
      finishUtterance(false);
    }
  }

  processor.port.onmessage = event => {
    if (closed) return;
    const chunk = event.data;
    if (!chunk?.length) return;
    pending.push(chunk);
    pendingSamples += chunk.length;
    if (pendingSamples < frameSize) return;
    const frame = concatFloat32(pending);
    pending = [];
    pendingSamples = 0;
    handleFrame(frame);
  };

  const session = {
    start() {
      if (closed) return;
      active = true;
      paused = false;
      resetUtterance();
      audioContext.resume().catch(() => {});
      onStart?.();
    },
    pause() {
      if (closed) return;
      paused = true;
      resetUtterance();
    },
    resume() {
      if (closed) return;
      active = true;
      paused = false;
      resetUtterance();
      audioContext.resume().catch(() => {});
      onStart?.();
    },
    flush() {
      if (closed || !speaking) return false;
      return finishUtterance(true);
    },
    stop() {
      session.abort();
    },
    abort() {
      if (closed) return;
      closed = true;
      active = false;
      paused = true;
      onLevel?.(0);
      stopTracks();
      onEnd?.();
    },
  };
  return session;
}

function readTranscript(results) {
  let finals = '';
  let interim = '';
  for (let i = 0; i < results.length; i++) {
    const piece = results[i][0]?.transcript || '';
    if (results[i].isFinal) finals += `${piece} `;
    else interim += piece;
  }
  return `${finals}${interim}`.replace(/\s+/g, ' ').trim();
}

export function createSpeechSession({ locale, onPartial, onFinal, onError, onEnd, onStart }) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) throw new Error('speech-unsupported');
  const recognition = new Ctor();
  let closed = false;
  let paused = false;
  let pending = '';
  let committed = '';
  let silenceTimer = 0;
  recognition.lang = speechLocale(locale);
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  function clearSilence() {
    if (!silenceTimer) return;
    clearTimeout(silenceTimer);
    silenceTimer = 0;
  }

  function deliver(text) {
    const value = String(text || '').trim();
    if (!value || closed || paused) return;
    pending = '';
    committed = '';
    clearSilence();
    onFinal?.(value);
  }

  function armSilence() {
    clearSilence();
    if (!pending) return;
    silenceTimer = setTimeout(() => {
      silenceTimer = 0;
      deliver(pending);
    }, SILENCE_MS);
  }

  recognition.onstart = () => { if (!closed && !paused) onStart?.(); };
  recognition.onresult = event => {
    if (closed || paused) return;
    let nextFinal = '';
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) nextFinal += `${piece} `;
      else interim += piece;
    }
    if (nextFinal) committed = `${committed} ${nextFinal}`.replace(/\s+/g, ' ').trim();
    const live = `${committed} ${interim}`.replace(/\s+/g, ' ').trim() || readTranscript(event.results);
    if (!live) return;
    pending = live;
    onPartial?.(live);
    armSilence();
  };
  recognition.onerror = event => {
    if (closed) return;
    const error = event.error || 'speech-error';
    if (error === 'no-speech' || error === 'aborted') return;
    onError?.(error);
  };
  recognition.onend = () => {
    if (closed) return;
    clearSilence();
    const leftover = pending.trim();
    pending = '';
    committed = '';
    if (paused) return;
    if (leftover) onFinal?.(leftover);
    onEnd?.();
  };
  return {
    start() {
      paused = false;
      pending = '';
      committed = '';
      recognition.start();
    },
    pause() {
      if (closed || paused) return;
      paused = true;
      clearSilence();
      pending = '';
      committed = '';
      try { recognition.stop(); } catch { /* already stopped */ }
    },
    resume() {
      if (closed) return;
      paused = false;
      pending = '';
      committed = '';
      try { recognition.start(); } catch { /* already running */ }
    },
    stop() {
      if (closed) return;
      try { recognition.stop(); } catch { /* already stopped */ }
    },
    abort() {
      if (closed) return;
      closed = true;
      paused = true;
      pending = '';
      committed = '';
      clearSilence();
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.onstart = null;
      try { recognition.abort(); } catch { /* already stopped */ }
    },
  };
}

export function speak(text, locale) {
  if (!text || typeof window === 'undefined' || !window.speechSynthesis) return Promise.resolve();
  window.speechSynthesis.cancel();
  return new Promise(resolve => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLocale(locale);
    utterance.rate = 1.04;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking() {
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
}
