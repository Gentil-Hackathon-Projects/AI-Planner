import { reactive } from 'vue';
import { api } from '../../convex/_generated/api.js';
import { authState, convex, convexEnabled, shareTokenFromUrl, waitForConvexAuth } from '../convex/client.js';

let saveTimer = 0;
let started = false;
let applyingRemote = false;
let lastSaved = '';

export const cloudState = reactive({
  projectId: null,
  shareToken: '',
  readOnly: false,
  voiceTurns: [],
});

function snapshotNow(editor) {
  return JSON.parse(editor.snap());
}

async function currentEditor() {
  return import('../editor/planEditor.js');
}

export async function savePlanToCloud(snapshot) {
  if (!convex || !authState.isAuthenticated || cloudState.readOnly) return null;
  if (!(await waitForConvexAuth())) return null;
  const payload = snapshot || snapshotNow(await currentEditor());
  const encoded = JSON.stringify(payload);
  if (encoded === lastSaved) return cloudState.projectId;
  const projectId = await convex.mutation(api.projects.saveMine, {
    name: 'AI_Planner',
    snapshot: payload,
  });
  cloudState.projectId = projectId;
  lastSaved = encoded;
  return projectId;
}

export function queueCloudSave() {
  if (!convexEnabled || !authState.isAuthenticated || cloudState.readOnly || applyingRemote) return;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    savePlanToCloud().catch((error) => console.warn('Cloud save failed', error));
  }, 700);
}

async function restoreSnapshot(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.furniture) || !snapshot.rooms) return;
  applyingRemote = true;
  window.dispatchEvent(new CustomEvent('floorplan:studio-restore', { detail: { project: snapshot } }));
  lastSaved = JSON.stringify(snapshot);
  window.setTimeout(() => {
    applyingRemote = false;
  }, 50);
}

export async function loadCloudProject() {
  if (!convex || !authState.isAuthenticated || cloudState.readOnly) return;
  if (!(await waitForConvexAuth())) return;
  const project = await convex.query(api.projects.getMine, {});
  if (!project) {
    await savePlanToCloud();
    return;
  }
  cloudState.projectId = project._id;
  cloudState.shareToken = project.shareToken || '';
  await restoreSnapshot(project.snapshot);
}

export async function loadSharedProject() {
  const token = shareTokenFromUrl();
  if (!convex || !token) return false;
  const shared = await convex.query(api.projects.getShared, { shareToken: token });
  if (!shared) return false;
  cloudState.readOnly = true;
  cloudState.shareToken = token;
  document.querySelector('.app')?.classList.add('share-readonly');
  await restoreSnapshot(shared.snapshot);
  return true;
}

export async function createShareLink() {
  if (!convex || !authState.isAuthenticated) throw new Error('Sign in to share');
  if (!(await waitForConvexAuth())) throw new Error('Sign in to share');
  await savePlanToCloud();
  const token = await convex.mutation(api.projects.createShareLink, {});
  cloudState.shareToken = token;
  const url = new URL(window.location.href);
  url.searchParams.set('share', token);
  return url.toString();
}

export async function listCloudVersions() {
  if (!convex || !authState.isAuthenticated) return null;
  if (!(await waitForConvexAuth())) return null;
  return await convex.query(api.versions.list, {});
}

export async function getCloudVersion(versionId) {
  if (!convex || !authState.isAuthenticated) return null;
  if (!(await waitForConvexAuth())) return null;
  return await convex.query(api.versions.get, { versionId });
}

export async function saveCloudVersion(name, snapshot) {
  if (!convex || !authState.isAuthenticated) return null;
  if (!(await waitForConvexAuth())) return null;
  await savePlanToCloud(snapshot);
  return await convex.mutation(api.versions.save, { name, snapshot });
}

export async function removeCloudVersion(versionId) {
  if (!convex || !authState.isAuthenticated) return;
  if (!(await waitForConvexAuth())) return;
  await convex.mutation(api.versions.remove, { versionId });
}

export async function appendVoiceTurn(role, text) {
  if (!convex || !authState.isAuthenticated || cloudState.readOnly) return;
  if (!(await waitForConvexAuth())) return;
  await savePlanToCloud();
  await convex.mutation(api.voiceTurns.append, { role, text });
}

export function subscribeVoiceTurns(onChange) {
  if (!convex || !authState.isAuthenticated) {
    onChange([]);
    return () => {};
  }
  let stopped = false;
  let unsubscribe = () => {};
  waitForConvexAuth().then((ready) => {
    if (stopped || !ready) {
      onChange([]);
      return;
    }
    unsubscribe = convex.onUpdate(api.voiceTurns.list, {}, (turns) => {
      cloudState.voiceTurns = turns;
      onChange(turns);
    });
  }).catch(() => onChange([]));
  return () => {
    stopped = true;
    unsubscribe();
  };
}

export async function startCloudSync() {
  if (started) return;
  started = true;
  window.addEventListener('floorplan:project-change', queueCloudSave);
  try {
    if (await loadSharedProject()) return;
    if (authState.isAuthenticated) await loadCloudProject();
  } catch (error) {
    console.warn('Cloud sync failed', error);
  }
}

export async function onAuthChanged() {
  if (cloudState.readOnly) return;
  try {
    if (authState.isAuthenticated) await loadCloudProject();
  } catch (error) {
    console.warn('Cloud sync failed', error);
  }
}
