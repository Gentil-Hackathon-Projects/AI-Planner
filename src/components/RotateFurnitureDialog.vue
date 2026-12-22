<template>
  <!-- Teleport keeps the dialog from being hidden by v-show when Ribbon tabs change. -->
  <Teleport to="body">
    <dialog id="rotateFurnitureDialog" aria-labelledby="rotateFurnitureTitle">
      <form id="rotateFurnitureForm">
        <h3 id="rotateFurnitureTitle">{{ 'Custom Furniture Rotation' }}</h3>
        <p class="muted">{{ 'Enter rotation angle. Positive is clockwise, negative is counter-clockwise. Multi-selection or groups rotate around shared center.' }}</p>
        <div class="form">
          <label for="rotateFurnitureAngle">{{ 'Rotation Angle (°)' }}
            <input id="rotateFurnitureAngle" name="degrees" type="number" value="45" step="any" required autofocus inputmode="decimal" />
          </label>
        </div>
        <p id="rotateFurnitureError" class="rotate-furniture-error" role="alert" hidden>{{ 'Please enter a valid rotation angle.' }}</p>
        <div class="actions">
          <button class="btn primary" type="submit">{{ 'Rotate' }}</button>
          <button class="btn" type="button" id="cancelFurnitureRotation">{{ 'Cancel' }}</button>
        </div>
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
