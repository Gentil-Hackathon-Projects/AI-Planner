<template>
  <div class="account-panel" @click.stop>
    <p v-if="shareMode" class="account-banner" role="status">{{ t('ui.share.readonly') }}</p>
    <button
      type="button"
      class="btn studio-icon-btn"
      :title="authState.isAuthenticated ? t('ui.account.signed.in') : t('ui.account.sign.in')"
      :aria-label="authState.isAuthenticated ? t('ui.account.signed.in') : t('ui.account.sign.in')"
      :data-tip="authState.isAuthenticated ? t('ui.account.signed.in') : t('ui.account.sign.in')"
      @click="open = !open"
    >
      <AppIcon name="user" :size="16" />
    </button>
    <div v-if="open" class="account-popover" @click.stop>
      <template v-if="!convexEnabled">
        <p>{{ t('ui.account.offline') }}</p>
      </template>
      <template v-else-if="authState.isAuthenticated">
        <p class="account-email">{{ authState.email || t('ui.account.signed.in') }}</p>
        <button type="button" class="btn" :disabled="busy" @click="copyShare">{{ t('ui.account.share') }}</button>
        <div class="cloud-apps">
          <p class="cloud-title">{{ t('ui.cloud.title') }}</p>
          <div v-for="app in CLOUD_APPS" :key="app.toolkit" class="cloud-row">
            <span>{{ t(app.labelKey) }}</span>
            <button
              v-if="connectionFor(app.toolkit)"
              type="button"
              class="btn"
              :disabled="busy"
              @click="disconnect(app.toolkit)"
            >{{ t('ui.cloud.disconnect') }}</button>
            <button
              v-else
              type="button"
              class="btn"
              :disabled="busy"
              @click="connect(app.toolkit)"
            >{{ t('ui.cloud.connect') }}</button>
          </div>
        </div>
        <button type="button" class="btn" :disabled="busy" @click="logout">{{ t('ui.account.sign.out') }}</button>
      </template>
      <form v-else class="account-form" @submit.prevent="submit">
        <label>
          {{ t('ui.account.email') }}
          <input v-model.trim="email" type="email" autocomplete="username" required />
        </label>
        <label>
          {{ t('ui.account.password') }}
          <input v-model="password" type="password" :autocomplete="mode === 'signUp' ? 'new-password' : 'current-password'" minlength="10" required />
        </label>
        <p v-if="authState.error || localError" class="account-error" role="alert">{{ authState.error || localError }}</p>
        <button type="submit" class="btn" :disabled="busy">
          {{ mode === 'signUp' ? t('ui.account.sign.up') : t('ui.account.sign.in') }}
        </button>
        <button type="button" class="btn" @click="mode = mode === 'signUp' ? 'signIn' : 'signUp'">
          {{ mode === 'signUp' ? t('ui.account.sign.in') : t('ui.account.sign.up') }}
        </button>
      </form>
      <p v-if="message" class="account-message" role="status">{{ message }}</p>
      <p v-if="localError && authState.isAuthenticated" class="account-error" role="alert">{{ localError }}</p>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { t } from '../i18n/index.js';
import { authState, convexEnabled, shareTokenFromUrl, signInWithEmail, signOut, signUpWithEmail } from '../convex/client.js';
import { createShareLink } from '../services/cloudSync.js';
import { CLOUD_APPS, connectCloudApp, disconnectCloudApp, friendlyCloudError, subscribeCloudConnections } from '../services/composioCloud.js';
import AppIcon from './AppIcon.vue';

const open = ref(false);
const mode = ref('signIn');
const email = ref('');
const password = ref('');
const busy = ref(false);
const message = ref('');
const localError = ref('');
const connections = ref([]);
const shareMode = Boolean(shareTokenFromUrl());
let stopConnections = () => {};

function close() {
  open.value = false;
}

function connectionFor(toolkit) {
  return connections.value.find((item) => item.toolkitSlug === toolkit && item.status === 'ACTIVE') || null;
}

function watchConnections() {
  stopConnections();
  stopConnections = subscribeCloudConnections((rows) => {
    connections.value = rows || [];
  });
}

async function submit() {
  busy.value = true;
  localError.value = '';
  message.value = '';
  try {
    if (mode.value === 'signUp') await signUpWithEmail(email.value, password.value);
    else await signInWithEmail(email.value, password.value);
    password.value = '';
    open.value = false;
  } catch (error) {
    localError.value = error.message || t('ui.account.error');
  } finally {
    busy.value = false;
  }
}

async function logout() {
  busy.value = true;
  try {
    await signOut();
    connections.value = [];
    open.value = false;
  } finally {
    busy.value = false;
  }
}

async function copyShare() {
  busy.value = true;
  message.value = '';
  try {
    const url = await createShareLink();
    await navigator.clipboard.writeText(url);
    message.value = t('ui.account.share.copied');
  } catch (error) {
    localError.value = error.message || t('ui.account.error');
  } finally {
    busy.value = false;
  }
}

async function connect(toolkit) {
  busy.value = true;
  localError.value = '';
  message.value = t('ui.cloud.busy');
  try {
    await connectCloudApp(toolkit);
  } catch (error) {
    localError.value = friendlyCloudError(error);
    message.value = '';
  } finally {
    busy.value = false;
  }
}

async function disconnect(toolkit) {
  const connection = connectionFor(toolkit);
  if (!connection) return;
  busy.value = true;
  localError.value = '';
  try {
    await disconnectCloudApp(connection.connectedAccountId);
    message.value = t('ui.cloud.disconnected');
  } catch (error) {
    localError.value = friendlyCloudError(error);
  } finally {
    busy.value = false;
  }
}

watch(() => authState.isAuthenticated, () => watchConnections(), { immediate: true });
onMounted(() => window.addEventListener('click', close));
onUnmounted(() => {
  window.removeEventListener('click', close);
  stopConnections();
});
</script>

<style scoped>
.account-panel {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
}
.account-banner {
  margin: 0;
  font-size: 12px;
  color: var(--accent);
  font-weight: 600;
}
.account-popover {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  width: 300px;
  padding: 12px;
  display: grid;
  gap: 8px;
  background: var(--panel-solid);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: var(--shadow-lg);
  z-index: 160;
}
.account-form,
.account-form label {
  display: grid;
  gap: 6px;
}
.account-form input {
  width: 100%;
  padding: 6px 9px;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--panel-solid);
  color: var(--ink);
}
.account-error { color: var(--danger); margin: 0; font-size: 12px; }
.account-message, .account-email { margin: 0; font-size: 12px; color: var(--muted); }
.account-popover .btn {
  padding: 7px 11px;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--panel-solid);
}
.cloud-apps {
  display: grid;
  gap: 6px;
  padding-top: 4px;
  border-top: 1px solid var(--line);
}
.cloud-title {
  margin: 0;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--muted);
}
.cloud-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}
.cloud-row .btn {
  padding: 5px 8px;
  color: var(--accent);
}
</style>
