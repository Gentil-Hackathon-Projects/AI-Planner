<template>
  <svg
    class="app-icon"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="path"
  />
</template>

<script setup>
import { computed } from 'vue';
import { ICONS } from '../utils/icons.js';

const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 17 },
  strokeWidth: { type: [Number, String], default: 1.75 }
});

const path = computed(() => ICONS[props.name] || '');
</script>
