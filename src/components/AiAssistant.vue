<template>
  <section class="ai" :class="{ listening: armed && !thinking && !speaking, thinking, speaking, composing: composerOpen, [`mood-${mood}`]: Boolean(mood) }" :style="{ '--mic-level': micLevel }" :aria-label="aiT('ui.ai.title', 'AI')">
    <div v-if="armed || transcript || reply || errorText || mood" class="ai-caption" role="status" aria-live="polite">
      <p v-if="mood" class="ai-mood" :data-mood="mood">{{ moodLabel }}</p>
      <p v-if="transcript" class="ai-transcript">{{ transcript }}</p>
      <p v-else-if="thinking" class="ai-transcript">{{ aiT('ui.ai.transcribing', 'Transcription…') }}</p>
      <p v-if="errorText" class="ai-error">{{ errorText }}</p>
      <p v-if="reply" class="ai-reply">{{ reply }}</p>
      <p v-if="taste.dislikes.length" class="ai-taste">{{ aiT('ui.ai.taste.dislikes', 'Not a fan of') }} · {{ taste.dislikes.map(tasteLabel).join(', ') }}</p>
      <p v-if="armed && !thinking && !speaking && !errorText" class="ai-hint">{{ aiT('ui.ai.listening', 'Listening…') }}</p>
      <ol v-if="voiceTurns.length" class="ai-history" :aria-label="aiT('ui.voice.history', 'Voice history')">
        <li v-for="turn in voiceTurns.slice(-6)" :key="turn._id">{{ turn.role === 'user' ? aiT('ui.ai.you', 'You') : aiT('ui.ai.title', 'AI') }}: {{ turn.text }}</li>
      </ol>
    </div>
    <div class="ai-dock" @mouseenter="openComposer" @mouseleave="scheduleCloseComposer">
      <div class="ai-record">
        <span class="ai-dict-label" aria-hidden="true">{{ aiT('ui.ai.dict', 'Dict to AI') }}</span>
        <button
          class="ai-orb"
          type="button"
          :aria-pressed="armed"
          :aria-label="armed ? aiT('ui.ai.stop', 'Stop listening') : aiT('ui.ai.listen', 'Start listening')"
          @click="toggleArmed"
          @focus="openComposer"
        >
          <span class="ai-orb-ring" aria-hidden="true"></span>
          <span class="ai-orb-wave" aria-hidden="true"></span>
          <AppIcon name="mic" :size="20" class="ai-orb-icon" />
        </button>
      </div>
      <button
        class="ai-write"
        type="button"
        :aria-label="aiT('ui.ai.placeholder', 'Say or type: add a toilet')"
        @click="focusComposer"
      >
        <AppIcon name="edit" :size="18" />
      </button>
      <form class="ai-composer" @submit.prevent="submitTyped" @focusin="onComposerFocus" @focusout="onComposerBlur">
        <input
          ref="draftInput"
          v-model="draft"
          type="text"
          :placeholder="aiT('ui.ai.placeholder', 'Say or type: add a toilet')"
          :disabled="thinking"
          :aria-label="aiT('ui.ai.placeholder', 'Say or type: add a toilet')"
          autocomplete="off"
        >
        <button class="ai-send" type="submit" :disabled="thinking || !draft.trim()">
          {{ aiT('ui.ai.send', 'Apply') }}
        </button>
      </form>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { localeState, t } from '../i18n/index.js';
import { resolveFurnitureTypes } from '../ai/furnitureCatalog.js';
import { applyAiResult, fetchAiStatus, planLocallyNow, readEditorSnapshot, readStoredTaste, sendAiCommand, transcribeAudio, warmupTranscriber } from '../ai/client.js';
import { createRecorderSession, createSpeechSession, recorderSupported, speak, speechSupported, stopSpeaking } from '../ai/speech.js';
import { appendVoiceTurn, subscribeVoiceTurns } from '../services/cloudSync.js';
import { authState } from '../convex/client.js';
import { beginPlanWork, endPlanWork } from '../services/planFeedback.js';
import AppIcon from './AppIcon.vue';

const armed = ref(false);
const listening = ref(false);
const thinking = ref(false);
const speaking = ref(false);
const micLevel = ref(0);
const transcript = ref('');
const reply = ref('');
const errorText = ref('');
const mood = ref('');
const taste = ref(readStoredTaste());
const draft = ref('');
const composerOpen = ref(false);
const draftInput = ref(null);
let composerCloseTimer = 0;
const backend = ref({ configured: false, modelId: 'us.openai.gpt-6-sol' });
const history = [];
const voiceTurns = ref([]);
let stopVoiceTurns = () => {};
let session = null;
let restartTimer = 0;
let listenGeneration = 0;
let starting = false;
let restartDelay = 350;
let useRecorder = recorderSupported();
let commandGeneration = 0;
let statusPromise = null;
let flushing = false;
let partialBusy = false;
let partialSeq = 0;
let lastPartialText = '';
let lastPartialAt = 0;
let lastAppliedText = '';
let lastAppliedAt = 0;
let commandChain = Promise.resolve();
let stableTimer = 0;

function dictationLocale() {
  return 'en';
}

function foldSpeech(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function recentlyApplied(text) {
  if (Date.now() - lastAppliedAt > 2500) return false;
  const next = foldSpeech(text);
  const prev = foldSpeech(lastAppliedText);
  if (next && prev && next === prev) return true;
  const nextTypes = resolveFurnitureTypes(text).join();
  const prevTypes = resolveFurnitureTypes(lastAppliedText).join();
  return Boolean(nextTypes && nextTypes === prevTypes);
}

function enqueueExecute(text) {
  commandChain = commandChain.then(() => execute(text)).catch(() => {});
  return commandChain;
}

function aiT(key, fallback, params) {
  void localeState.locale;
  const val = t(key, params);
  return val === key ? fallback : val;
}

const moodLabel = computed(() => {
  if (mood.value === 'reject') return aiT('ui.ai.mood.reject', 'Heard: you dislike this');
  if (mood.value === 'frustrated') return aiT('ui.ai.mood.frustrated', 'Heard: this is not working');
  if (mood.value === 'delight') return aiT('ui.ai.mood.delight', 'Heard: you like this');
  return '';
});

function tasteLabel(token) {
  const key = `ui.ai.taste.${token.replace(':', '.')}`;
  const labeled = aiT(key, '');
  if (labeled) return labeled;
  const raw = String(token).replace(/^furn:/, '').replace(/^room:/, '').replace(/^finish:/, '');
  const french = localeState.locale === 'fr';
  const names = {
    sofa: french ? 'canapé' : 'sofa',
    cornersofa: french ? 'canapé d’angle' : 'corner sofa',
    bed: french ? 'lit' : 'bed',
    toilet: french ? 'toilette' : 'toilet',
    plant: french ? 'plante' : 'plant',
  };
  return names[raw] || raw;
}

function rememberResult(result) {
  if (result?.mood) mood.value = result.mood;
  if (result?.taste) taste.value = result.taste;
  else taste.value = readStoredTaste();
}

async function refreshStatus() {
  if (!statusPromise) {
    statusPromise = fetchAiStatus()
      .then(data => { backend.value = data; })
      .catch(() => { backend.value = { configured: false }; });
  }
  return statusPromise;
}

function localDidWork(result) {
  return Boolean(result?.actions?.some(action => action && action.ok !== false) || result?.clientActions?.length);
}

function planChanged(result, snapshot) {
  if (localDidWork(result)) return true;
  if (!result?.project || !snapshot) return false;
  return JSON.stringify(result.project.furniture) !== JSON.stringify(snapshot.furniture)
    || result.project.layoutType !== snapshot.layoutType
    || JSON.stringify(result.project.rooms) !== JSON.stringify(snapshot.rooms)
    || JSON.stringify(result.project.architecture) !== JSON.stringify(snapshot.architecture);
}

async function execute(utterance) {
  const text = String(utterance || '').trim();
  if (!text || recentlyApplied(text)) return;
  transcript.value = text;
  reply.value = '';
  errorText.value = '';
  mood.value = '';
  thinking.value = true;
  beginPlanWork();
  if (!armed.value) pauseListen();
  await refreshStatus();
  const snapshot = await readEditorSnapshot();
  const generation = ++commandGeneration;
  let spoken = '';
  try {
    const local = planLocallyNow(text, snapshot, localeState.locale);
    rememberResult(local);
    if (localDidWork(local) || local.clientActions?.length) applyAiResult(local);
    lastAppliedText = text;
    lastAppliedAt = Date.now();

    if (backend.value.configured && !localDidWork(local)) {
      spoken = local.reply || '';
      sendAiCommand(
        { utterance: text, locale: dictationLocale(), project: snapshot, history: history.slice(-8), taste: readStoredTaste() },
        event => applyAiResult(event),
      ).then(result => {
        if (generation !== commandGeneration) return;
        if (planChanged(result, snapshot) || !localDidWork(local)) applyAiResult(result);
        rememberResult(result);
        if (result.reply) reply.value = result.reply;
      }).catch(error => {
        if (generation !== commandGeneration) return;
        errorText.value = error.message || aiT('ui.ai.error', 'Request failed');
      });
    } else {
      if (!localDidWork(local)) applyAiResult(local);
      spoken = local.reply || '';
    }
    history.push({ role: 'user', text }, { role: 'assistant', text: spoken });
    appendVoiceTurn('user', text).catch(() => {});
    if (spoken) appendVoiceTurn('assistant', spoken).catch(() => {});
  } catch (error) {
    spoken = error.message || aiT('ui.ai.error', 'Request failed');
    errorText.value = spoken;
    history.push({ role: 'user', text }, { role: 'assistant', text: spoken });
    appendVoiceTurn('user', text).catch(() => {});
    appendVoiceTurn('assistant', spoken).catch(() => {});
  } finally {
    thinking.value = false;
    endPlanWork();
  }

  reply.value = spoken;
  if (spoken && !armed.value) {
    speaking.value = true;
    speak(spoken, localeState.locale).finally(() => { speaking.value = false; });
  }
  if (armed.value && !listening.value) startListen();
}

function clearRestart() {
  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = 0;
  }
}

function pauseListen() {
  listening.value = false;
  starting = false;
  clearRestart();
  try { session?.pause?.(); } catch { /* already paused */ }
}

function releaseListen() {
  listening.value = false;
  starting = false;
  clearRestart();
  listenGeneration += 1;
  const current = session;
  session = null;
  try { current?.abort(); } catch { /* already stopped */ }
}

function clearStableTimer() {
  if (!stableTimer) return;
  clearTimeout(stableTimer);
  stableTimer = 0;
}

function looksLikeLiveCommand(text) {
  return /(ajoute|ajouter|add|place|mets|mettre|enleve|retire|supprime|remove|salle|cuisine|salon|chambre|toilette|canape|canapé|parking|plan|maison|bath|kitchen|living|bedroom|chaleureux|warm|cozy|lumineux|bright|beau|align|aligne)/i.test(text);
}

async function considerLiveCommand(text, generation) {
  const value = String(text || '').trim();
  if (!value || generation !== listenGeneration) return;
  transcript.value = value;
  if (!looksLikeLiveCommand(value)) return;
  clearStableTimer();
  stableTimer = window.setTimeout(async () => {
    stableTimer = 0;
    if (generation !== listenGeneration || !armed.value) return;
    const snapshot = await readEditorSnapshot();
    const local = planLocallyNow(value, snapshot, localeState.locale);
    if (localDidWork(local) || local.clientActions?.length) {
      await enqueueExecute(value);
    }
  }, 120);
}

async function handlePartialAudio(blob, generation) {
  if (generation !== listenGeneration || partialBusy) return;
  partialBusy = true;
  const seq = ++partialSeq;
  try {
    const text = await transcribeAudio(blob, dictationLocale(), { live: true });
    if (seq !== partialSeq || generation !== listenGeneration) return;
    if (!text || text === lastPartialText) return;
    lastPartialText = text;
    lastPartialAt = Date.now();
    transcript.value = text;
    reply.value = '';
    await considerLiveCommand(text, generation);
  } catch {
    /* keep listening; the final utterance will retry */
  } finally {
    partialBusy = false;
  }
}

async function handleUtterance(blob, generation) {
  const fromFlush = flushing;
  if (!fromFlush && generation !== listenGeneration) return;
  clearStableTimer();
  const preview = lastPartialText;
  transcript.value = preview || transcript.value;
  reply.value = '';
  errorText.value = '';
  if (preview && Date.now() - lastPartialAt < 1600) {
    lastPartialText = '';
    const snapshot = await readEditorSnapshot();
    const local = planLocallyNow(preview, snapshot, localeState.locale);
    if (localDidWork(local) || local.clientActions?.length) await enqueueExecute(preview);
  }
  try {
    const text = await transcribeAudio(blob, dictationLocale(), { live: true });
    if (!armed.value && !fromFlush) return;
    if (!text) {
      if (preview) return;
      errorText.value = aiT('ui.ai.speech.retry', 'Je n’ai pas compris. Réessayez.');
      return;
    }
    transcript.value = text;
    lastPartialText = '';
    await enqueueExecute(text);
  } catch (error) {
    if (preview) return;
    errorText.value = error.message || aiT('ui.ai.speech.retry', 'Je n’ai pas compris. Réessayez.');
  }
}

async function startRecorderListen(generation) {
  const next = await createRecorderSession({
    onStart: () => {
      if (generation !== listenGeneration) return;
      listening.value = true;
      errorText.value = '';
    },
    onLevel: level => {
      if (generation !== listenGeneration) return;
      micLevel.value = Number(level) || 0;
    },
    onPartial: text => {
      if (generation !== listenGeneration) return;
      if (text) transcript.value = text;
      reply.value = '';
    },
    onPartialAudio: blob => {
      if (generation !== listenGeneration) return;
      handlePartialAudio(blob, generation);
    },
    onUtterance: blob => {
      if (generation !== listenGeneration) return;
      handleUtterance(blob, generation);
    },
    onError: () => {
      if (generation !== listenGeneration) return;
      errorText.value = aiT('ui.ai.mic.denied', 'Microphone access was blocked.');
    },
  });
  if (generation !== listenGeneration) {
    next.abort();
    return;
  }
  session = next;
  next.start();
}

function startListen() {
  if (!armed.value || speaking.value || starting) return;
  if (session?.resume) {
    session.resume();
    listening.value = true;
    return;
  }
  if (session) return;
  if (!speechSupported() && !recorderSupported()) {
    speak(aiT('ui.ai.unsupported', 'This browser cannot dictate.'), localeState.locale);
    armed.value = false;
    return;
  }
  const generation = listenGeneration;
  starting = true;
  const startFallback = () => {
    useRecorder = true;
    startRecorderListen(generation).catch(error => {
      if (generation !== listenGeneration) return;
      session = null;
      if (error?.name === 'NotAllowedError') {
        armed.value = false;
        errorText.value = aiT('ui.ai.mic.denied', 'Microphone access was blocked.');
        return;
      }
      if (speechSupported()) {
        useRecorder = false;
        starting = false;
        startListen();
        return;
      }
      armed.value = false;
      errorText.value = aiT('ui.ai.speech.retry', 'Je n’ai pas compris. Réessayez.');
    }).finally(() => {
      if (generation === listenGeneration) starting = false;
    });
  };
  if ((useRecorder && recorderSupported()) || !speechSupported()) {
    startFallback();
    return;
  }
  try {
    const next = createSpeechSession({
      locale: dictationLocale(),
      onStart: () => {
        if (generation !== listenGeneration) return;
        listening.value = true;
        errorText.value = '';
      },
      onPartial: text => {
        if (generation !== listenGeneration) return;
        transcript.value = text;
        reply.value = '';
        errorText.value = '';
        considerLiveCommand(text, generation);
      },
      onFinal: text => {
        if (generation !== listenGeneration) return;
        restartDelay = 120;
        clearStableTimer();
        enqueueExecute(text);
      },
      onError: error => {
        if (generation !== listenGeneration) return;
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          if (error === 'service-not-allowed' && recorderSupported()) {
            useRecorder = true;
            session = null;
            try { next.abort(); } catch { /* already stopped */ }
            startFallback();
            return;
          }
          armed.value = false;
          errorText.value = aiT('ui.ai.mic.denied', 'Microphone access was blocked.');
          speak(errorText.value, localeState.locale);
          return;
        }
        if ((error === 'network' || error === 'audio-capture' || error === 'not-supported') && recorderSupported()) {
          useRecorder = true;
          session = null;
          try { next.abort(); } catch { /* already stopped */ }
          startFallback();
        }
      },
      onEnd: () => {
        if (generation !== listenGeneration) return;
        listening.value = false;
        session = null;
        starting = false;
        if (armed.value && !thinking.value && !speaking.value) {
          const delay = useRecorder ? 80 : restartDelay;
          restartTimer = window.setTimeout(() => {
            if (generation !== listenGeneration) return;
            startListen();
          }, delay);
        }
      },
    });
    session = next;
    next.start();
  } catch {
    session = null;
    starting = false;
    if (recorderSupported()) {
      startFallback();
      return;
    }
    if (armed.value && !thinking.value && !speaking.value) {
      restartTimer = window.setTimeout(() => {
        if (generation !== listenGeneration) return;
        startListen();
      }, 500);
    }
  } finally {
    if (!useRecorder) starting = false;
  }
}

function clearComposerClose() {
  if (!composerCloseTimer) return;
  clearTimeout(composerCloseTimer);
  composerCloseTimer = 0;
}

function openComposer() {
  clearComposerClose();
  composerOpen.value = true;
}

function scheduleCloseComposer() {
  clearComposerClose();
  composerCloseTimer = window.setTimeout(() => {
    composerCloseTimer = 0;
    if (document.activeElement === draftInput.value) return;
    if (draft.value.trim()) return;
    composerOpen.value = false;
    if (armed.value && !thinking.value && !speaking.value) startListen();
  }, 180);
}

async function focusComposer() {
  openComposer();
  await nextTick();
  draftInput.value?.focus();
}

function onComposerFocus() {
  openComposer();
  if (armed.value) pauseListen();
}

function onComposerBlur(event) {
  const next = event.relatedTarget;
  if (next && event.currentTarget.contains(next)) return;
  scheduleCloseComposer();
}

async function submitTyped() {
  const text = draft.value.trim();
  if (!text || thinking.value) return;
  draft.value = '';
  await enqueueExecute(text);
}

function toggleArmed() {
  if (armed.value) {
    flushing = true;
    const flushed = Boolean(session?.flush?.());
    flushing = false;
    armed.value = false;
    micLevel.value = 0;
    releaseListen();
    stopSpeaking();
    speaking.value = false;
    if (!flushed) {
      transcript.value = '';
      reply.value = '';
      errorText.value = '';
    }
    return;
  }
  armed.value = true;
  restartDelay = 120;
  transcript.value = '';
  reply.value = '';
  errorText.value = '';
  lastPartialText = '';
  stopSpeaking();
  warmupTranscriber();
  startListen();
}

function refreshVoiceTurns() {
  stopVoiceTurns();
  if (!authState.isAuthenticated) {
    voiceTurns.value = [];
    stopVoiceTurns = () => {};
    return;
  }
  stopVoiceTurns = subscribeVoiceTurns(turns => {
    voiceTurns.value = turns;
  });
}

onMounted(() => {
  refreshStatus();
  warmupTranscriber();
  refreshVoiceTurns();
  window.addEventListener('floorplan:auth-changed', refreshVoiceTurns);
  window.addEventListener('floorplan:cloud-project', refreshVoiceTurns);
});
onUnmounted(() => {
  armed.value = false;
  clearComposerClose();
  releaseListen();
  stopSpeaking();
  stopVoiceTurns();
  window.removeEventListener('floorplan:auth-changed', refreshVoiceTurns);
  window.removeEventListener('floorplan:cloud-project', refreshVoiceTurns);
});
</script>

<style scoped>
.ai {
  position: fixed;
  left: 70px;
  bottom: 46px;
  z-index: 140;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

@media (max-width: 1100px) {
  .ai {
    left: 68px;
    right: 64px;
    bottom: 98px;
  }
}

.ai-caption {
  max-width: min(320px, calc(100vw - 96px));
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(28, 28, 30, 0.94);
  box-shadow: var(--shadow-md);
  color: var(--ink);
}

.ai-transcript,
.ai-reply,
.ai-hint,
.ai-error {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
}

.ai-error {
  margin-top: 6px;
  color: var(--danger);
}

.ai-hint {
  color: var(--muted);
}

.ai-transcript + .ai-hint,
.ai-reply + .ai-hint,
.ai-error + .ai-hint {
  margin-top: 6px;
}

.ai-reply {
  margin-top: 6px;
  color: var(--ink);
}

.ai-mood {
  margin: 0 0 6px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.02em;
  color: var(--ink);
}

.ai-mood[data-mood='reject'],
.ai-mood[data-mood='frustrated'] {
  color: #ffb340;
}

.ai-mood[data-mood='delight'] {
  color: #30d158;
}

.ai-taste {
  margin: 6px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.ai.mood-reject .ai-orb,
.ai.mood-frustrated .ai-orb {
  box-shadow: 0 4px 18px rgba(255, 159, 10, 0.35), var(--shadow-md);
}

.ai.mood-delight .ai-orb {
  box-shadow: 0 4px 18px rgba(48, 209, 88, 0.32), var(--shadow-md);
}

.ai-history {
  margin: 6px 0 0;
  padding-left: 16px;
  font-size: 11px;
  color: var(--muted);
}

.ai-dock {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 30px;
}

.ai-record {
  position: relative;
  flex: none;
  width: 52px;
  height: 52px;
}

.ai-dict-label {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px);
  z-index: 1;
  padding: 3px 8px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(28, 28, 30, 0.94);
  box-shadow: var(--shadow-md);
  color: var(--ink);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.01em;
  line-height: 1.2;
  white-space: nowrap;
  pointer-events: none;
  transform: translateX(-50%);
}

.ai.listening .ai-dict-label,
.ai.thinking .ai-dict-label,
.ai.speaking .ai-dict-label {
  color: var(--accent);
  border-color: var(--accent-border);
}

.ai-write {
  display: none;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: rgba(28, 28, 30, 0.92);
  color: var(--ink);
  box-shadow: var(--shadow-md);
  cursor: pointer;
}

.ai-write:focus-visible,
.ai-send:focus-visible,
.ai-composer input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.ai-composer {
  display: none;
  align-items: center;
  gap: 6px;
  width: min(320px, calc(100vw - 148px));
  padding: 6px 6px 6px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: rgba(28, 28, 30, 0.94);
  box-shadow: var(--shadow-md);
  opacity: 0;
  transform: translateX(-6px);
  transition: opacity 140ms ease, transform 140ms ease;
}

.ai-dock:hover .ai-composer,
.ai-dock:focus-within .ai-composer,
.ai.composing .ai-composer {
  display: flex;
  opacity: 1;
  transform: none;
}

.ai-composer input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
}

.ai-composer input::placeholder {
  color: var(--muted);
}

.ai-composer input:disabled {
  color: var(--muted);
}

.ai-send {
  flex: none;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #ffffff;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.ai-send:disabled {
  background: var(--surface-hover);
  color: var(--muted);
  cursor: default;
}

.ai-orb {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: 52px;
  height: 52px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: rgba(28, 28, 30, 0.92);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  color: var(--accent);
  box-shadow: var(--shadow-md);
  cursor: pointer;
  transition: transform 120ms ease, background 140ms ease, box-shadow 140ms ease, color 140ms ease;
}

.ai-orb:hover {
  background: var(--surface);
  box-shadow: var(--shadow-lg);
}

.ai-orb:active {
  transform: scale(0.96);
}

.ai-orb:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

.ai-orb-ring,
.ai-orb-wave {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  border: 1.5px solid var(--accent-border);
  opacity: 0;
  pointer-events: none;
}

.ai.listening .ai-orb,
.ai.thinking .ai-orb,
.ai.speaking .ai-orb {
  background: var(--accent);
  color: #ffffff;
  border-color: var(--accent);
}

.ai.listening .ai-orb-ring,
.ai.speaking .ai-orb-wave {
  opacity: 1;
  animation: ai-pulse 1.4s ease-out infinite;
}

.ai.listening .ai-orb {
  transform: scale(calc(1 + var(--mic-level, 0) * 0.14));
}

.ai.thinking .ai-orb-ring {
  opacity: 1;
  animation: ai-pulse 0.9s ease-out infinite;
}

@keyframes ai-pulse {
  0% { transform: scale(0.92); opacity: 0.7; }
  100% { transform: scale(1.28); opacity: 0; }
}

@media (hover: none) {
  .ai-write {
    display: grid;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ai-orb,
  .ai-orb-ring,
  .ai-orb-wave,
  .ai-composer {
    transition: none;
    animation: none;
  }
}
</style>
