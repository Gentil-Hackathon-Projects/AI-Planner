import { reactive } from 'vue';
import { ConvexClient, ConvexHttpClient } from 'convex/browser';
import { AuthClient, defaultStorage } from '@convex-dev/auth/browser';
import { api } from '../../convex/_generated/api.js';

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
}

function authErrorMessage(result, fallback) {
  const code = result?.userError?.error;
  if (code === 'USER_NOT_FOUND') return 'No account exists with that email.';
  if (code === 'INVALID_CREDENTIALS') return 'Incorrect email or password.';
  if (code === 'USERNAME_TAKEN') return 'That email already has an account.';
  if (code === 'PASSWORD_TOO_SHORT') return `Password must be at least ${result.userError.minimumLength} characters.`;
  if (code === 'PASSWORD_TOO_COMMON') return 'Choose a less common password.';
  if (code === 'RATE_LIMITED') return 'Too many attempts. Try again later.';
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
}

export async function signOut() {
  if (!authClient) return;
  await authClient.signOut();
  authState.email = '';
  syncAuthState();
}

export function shareTokenFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('share')?.trim() || '';
  } catch {
    return '';
  }
}
