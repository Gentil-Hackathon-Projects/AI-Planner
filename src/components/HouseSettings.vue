<template>
<!-- Teleport the dialog to body so an inactive Ribbon v-show cannot hide or clip it -->
<Teleport to="body">
<dialog id="houseDialog" aria-labelledby="houseDialogTitle">
  <form method="dialog">
    <h3 id="houseDialogTitle">{{ 'House Dimensions & Blank Layout' }}</h3>
    <p>{{ 'Set length and width based on floor area, excluding exterior wall thickness. Units: meters.' }}</p>
    <div class="form">
      <label>{{ 'House Width (m)' }}<input id="houseWidth" type="number" min="1" max="50" step="0.01" required></label>
      <label>{{ 'House Depth (m)' }}<input id="houseDepth" type="number" min="1" max="50" step="0.01" required></label>
    </div>
    <p id="houseArea"></p>
    <p class="muted">{{ 'Applying dimensions scales walls, floors and openings, and adjusts furniture positions. Furniture sizes remain unchanged. Check overlaps if reduced.' }}</p>
    <p class="muted">{{ 'Creating a blank layout replaces the current design, retaining four exterior walls and empty floor. Undo is available for all actions.' }}</p>
    <div class="actions"><button class="btn primary" type="button" id="resizeHouse">{{ 'Apply Dimensions' }}</button><button class="btn" type="button" id="newEmptyHouse">{{ 'New Blank Layout' }}</button><button class="btn" value="cancel">{{ 'Cancel' }}</button></div>
  </form>
</dialog>
</Teleport>
</template>
<script setup>
import { computed } from 'vue';
import { localeState, t } from '../i18n/index.js';
const isEn = computed(() => localeState.locale === 'en');
const isZh = computed(() => (localeState.locale || '').startsWith('zh'));
const tr = (zh, en) => {
  if (isEn.value) return en;
  if (isZh.value) return zh;
  const translated = t(en);
  return translated !== en ? translated : en;
};
</script>
