import { reactive } from 'vue';
import { ConvexClient, ConvexHttpClient } from 'convex/browser';
import { AuthClient, defaultStorage } from '@convex-dev/auth/browser';
import { api } from '../../convex/_generated/api.js';
import { t } from '../i18n/index.js';

const convexUrl = import.meta.env.VITE_CONVEX_URL;

export const convexEnabled = Boolean(convexUrl);
export const convex = convexEnabled ? new ConvexClient(convexUrl) : null;
const convexHttp = convexEnabled ? new ConvexHttpClient(convexUrl) : null;

export const authState = reactive({
  ready: !convexEnabled,
  isLoading: Boolean(convexEnabled),
  isAuthenticated: false,
  email: '',
  error: '',
});

export const authClient = convex
  ? new AuthClient({
      mode: 'spa',
      storage: defaultStorage(),
      storageNamespace: convexUrl,
      authApi: {
        // HTTP avoids a deadlock: Convex pauses the websocket while refreshing tokens.
        refreshSession: (refreshToken) => convexHttp.mutation(api.auth.refreshSession, { refreshToken }),
        signOut: async (refreshToken) => {
          await convexHttp.mutation(api.auth.signOut, { refreshToken });
        },
      },
    })
  : null;

function syncAuthState() {
  if (!authClient) {
    authState.ready = true;
    authState.isLoading = false;
    authState.isAuthenticated = false;
    return;
  }
  const snapshot = authClient.getSnapshot();
  authState.isLoading = snapshot.isLoading;
  authState.isAuthenticated = snapshot.isAuthenticated;
  authState.ready = !snapshot.isLoading;
}

let lastBoundAuthenticated = null;

function bindConvexAuth() {
  if (!convex || !authClient) return;
  convex.setAuth((args) => authClient.fetchAccessToken(args || { forceRefreshToken: false }));
}

export async function waitForConvexAuth(timeoutMs = 4000) {
  if (!convex || !authClient) return false;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!authClient.getSnapshot().isAuthenticated) return false;
    try {
      const authed = await Promise.race([
        convex.query(api.auth.isAuthenticated, {}),
        new Promise((_, reject) => setTimeout(() => reject(new Error('auth-timeout')), 800)),
      ]);
      if (authed) return true;
    } catch {
      // The Convex socket may still be completing the auth handshake.
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return false;
}

export async function refreshAccount() {
  if (!convex || !authState.isAuthenticated) {
    authState.email = '';
    return;
  }
  if (!(await waitForConvexAuth())) return;
  try {
    const user = await convex.query(api.users.loggedInUser, {});
    authState.email = user?.username || '';
  } catch {
    // Keep the last known email if the profile query is briefly unavailable.
  }
}

export async function initConvexAuth() {
  if (!convex || !authClient) {
    syncAuthState();
    return;
  }
  authClient.subscribe(() => {
    syncAuthState();
    const next = authClient.getSnapshot().isAuthenticated;
    if (next !== lastBoundAuthenticated) {
      lastBoundAuthenticated = next;
      bindConvexAuth();
    }
  });
  await authClient.init();
  lastBoundAuthenticated = authClient.getSnapshot().isAuthenticated;
  bindConvexAuth();
  syncAuthState();
  await refreshAccount();
}

function authErrorMessage(result, fallback) {
  const code = result?.userError?.error;
  if (code === 'USER_NOT_FOUND') return t('ui.auth.error.not.found');
  if (code === 'INVALID_CREDENTIALS') return t('ui.auth.error.credentials');
  if (code === 'USERNAME_TAKEN') return t('ui.auth.error.taken');
  if (code === 'PASSWORD_TOO_SHORT') return t('ui.auth.error.short', { n: result.userError.minimumLength });
  if (code === 'PASSWORD_TOO_LONG') return t('ui.auth.error.long', { n: result.userError.maximumLength });
  if (code === 'PASSWORD_HAS_SURROUNDING_WHITESPACE') return t('ui.auth.error.space');
  if (code === 'PASSWORD_TOO_COMMON') return t('ui.auth.error.common');
  if (code === 'RATE_LIMITED') return t('ui.auth.error.rate');
  if (code === 'NOT_LOGGED_IN') return t('ui.auth.error.session');
  if (code === 'INVALID_RESET') return t('ui.auth.reset.invalid');
  if (code === 'USERNAME_TOO_SHORT') return t('ui.auth.error.email');
  if (code === 'USERNAME_HAS_INVALID_CHARACTERS') return t('ui.auth.error.email');
  return fallback;
}

export async function signInWithEmail(email, password) {
  if (!convex || !authClient) throw new Error('Convex is not configured');
  authState.error = '';
  const result = await convexHttp.mutation(api.auth.signInWithUsernamePassword, {
    username: email.trim(),
    password,
  });
  if (result.status !== 'complete') {
    const message = authErrorMessage(result, 'Sign-in failed');
    authState.error = message;
    throw new Error(message);
  }
  await authClient.setSession(result.tokens);
  authState.email = email.trim();
  syncAuthState();
  bindConvexAuth();
  await refreshAccount();
}

export async function signUpWithEmail(email, password) {
  if (!convex || !authClient) throw new Error('Convex is not configured');
  authState.error = '';
  const result = await convexHttp.mutation(api.auth.signUpWithUsernamePassword, {
    username: email.trim(),
    password,
  });
  if (result.status !== 'complete') {
    const message = authErrorMessage(result, 'Sign-up failed');
    authState.error = message;
    throw new Error(message);
  }
  await authClient.setSession(result.tokens);
  authState.email = email.trim();
  syncAuthState();
  bindConvexAuth();
  await refreshAccount();
}

export async function signOut() {
  if (!authClient) return;
  await authClient.signOut();
  authState.email = '';
  syncAuthState();
}

export async function changePassword(currentPassword, newPassword, signOutOtherSessions = false) {
  if (!convex) throw new Error('Convex is not configured');
  if (!(await waitForConvexAuth())) throw new Error('Sign in required');
  const result = await convex.mutation(api.auth.changePassword, {
    currentPassword,
    newPassword,
    signOutOtherSessions,
  });
  if (!result.success) {
    throw new Error(authErrorMessage(result, 'Could not change the password'));
  }
}

export async function startPasswordReset(email) {
  if (!convexHttp) throw new Error('Convex is not configured');
  return await convexHttp.mutation(api.passwordReset.startPasswordReset, { email: email.trim() });
}

export async function resetTokenStatus(token) {
  if (!convexHttp) return { valid: false };
  return await convexHttp.query(api.passwordReset.resetTokenStatus, { token: token.trim() });
}

export async function completePasswordReset(token, newPassword) {
  if (!convexHttp) throw new Error('Convex is not configured');
  const result = await convexHttp.mutation(api.passwordReset.completePasswordReset, {
    token: token.trim(),
    newPassword,
  });
  if (!result.success) {
    throw new Error(authErrorMessage(result, 'Could not reset the password'));
  }
}

export function shareTokenFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('share')?.trim() || '';
  } catch {
    return '';
  }
}

export function resetTokenFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('reset')?.trim() || '';
  } catch {
    return '';
  }
}
