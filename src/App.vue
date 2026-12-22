<template>
  <div v-if="!authState.ready" class="auth-boot" role="status">{{ t('ui.auth.loading') }}</div>
  <AuthGate v-else-if="showAuthGate" />
  <div
    v-else
    class="app"
    :data-view="viewState.mode"
    :data-language="viewState.language"
    :class="{ 'style-hand-drawn': editorPreferences.renderStyle === 'handDrawn', 'share-readonly': cloudState.readOnly }"
  >
    <EditorToolbar />
    <FurnitureCatalog />
    <FloorPlannerView />
    <EditorStatusBar />
    <RotateFurnitureDialog />
    <GuidedHelp />
    <AiAssistant />
  </div>
</template>

<script setup>
import { computed, onMounted, watch } from 'vue';
import EditorToolbar from './components/EditorToolbar.vue';
import FurnitureCatalog from './components/FurnitureCatalog.vue';
import EditorStatusBar from './components/EditorStatusBar.vue';
import RotateFurnitureDialog from './components/RotateFurnitureDialog.vue';
import GuidedHelp from './components/GuidedHelp.vue';
import AiAssistant from './components/AiAssistant.vue';
import AuthGate from './components/AuthGate.vue';
import FloorPlannerView from './views/FloorPlannerView.vue';
import { viewState } from './stores/viewState.js';
import { installPlanAudioUnlock } from './services/planFeedback.js';
import { editorPreferences, applyRenderStyleToDOM } from './services/editorPreferences.js';
import { authState, resetTokenFromUrl, shareTokenFromUrl } from './convex/client.js';
import { cloudState, onAuthChanged, startCloudSync } from './services/cloudSync.js';
import { syncCloudCallback } from './services/composioCloud.js';
import { t } from './i18n/index.js';

const shareMode = Boolean(shareTokenFromUrl());
const resetMode = Boolean(resetTokenFromUrl());
let editorStarted = false;

const showAuthGate = computed(() => {
  if (resetMode) return true;
  if (shareMode) return false;
  return !authState.isAuthenticated;
});

async function finishCloudCallback() {
  try {
    await syncCloudCallback();
  } catch (error) {
    console.warn('Composio callback failed', error);
  }
}

async function startEditor() {
  if (editorStarted || showAuthGate.value || !authState.ready) return;
  editorStarted = true;
  applyRenderStyleToDOM(editorPreferences.renderStyle);
  await import('./editor/planEditor.js');
  await startCloudSync();
  await finishCloudCallback();
}

onMounted(() => {
  installPlanAudioUnlock();
  startEditor();
});

watch(() => [authState.ready, authState.isAuthenticated, showAuthGate.value], async () => {
  window.dispatchEvent(new CustomEvent('floorplan:auth-changed'));
  if (showAuthGate.value) return;
  await startEditor();
  await onAuthChanged();
  if (authState.isAuthenticated) await finishCloudCallback();
});
</script>
