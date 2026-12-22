<template>
  <div class="app" :data-view="viewState.mode" :data-language="viewState.language" :class="{ 'style-hand-drawn': editorPreferences.renderStyle === 'handDrawn', 'share-readonly': cloudState.readOnly }">
    <EditorToolbar />
    <FloorPlannerView />
    <EditorStatusBar />
    <RotateFurnitureDialog />
    <GuidedHelp />
    <AiAssistant />
  </div>
</template>

<script setup>
import EditorToolbar from './components/EditorToolbar.vue';
import EditorStatusBar from './components/EditorStatusBar.vue';
import RotateFurnitureDialog from './components/RotateFurnitureDialog.vue';
import GuidedHelp from './components/GuidedHelp.vue';
import AiAssistant from './components/AiAssistant.vue';
import FloorPlannerView from './views/FloorPlannerView.vue';
import { viewState } from './stores/viewState.js';
import { editorPreferences, applyRenderStyleToDOM } from './services/editorPreferences.js';
import { authState } from './convex/client.js';
import { cloudState, onAuthChanged, startCloudSync } from './services/cloudSync.js';
import { syncCloudCallback } from './services/composioCloud.js';
import { onMounted, watch } from 'vue';

async function finishCloudCallback() {
  try {
    await syncCloudCallback();
  } catch (error) {
    console.warn('Composio callback failed', error);
  }
}

onMounted(async () => {
  applyRenderStyleToDOM(editorPreferences.renderStyle);
  await import('./editor/planEditor.js');
  await import('./scenes/threeScene.js');
  await startCloudSync();
  await finishCloudCallback();
});

watch(() => authState.isAuthenticated, async () => {
  window.dispatchEvent(new CustomEvent('floorplan:auth-changed'));
  await onAuthChanged();
  if (authState.isAuthenticated) await finishCloudCallback();
});
</script>
