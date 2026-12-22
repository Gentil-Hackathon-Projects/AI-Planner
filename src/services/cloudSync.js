import { reactive } from 'vue';
import { api } from '../../convex/_generated/api.js';
import { authState, convex, convexEnabled, shareTokenFromUrl, waitForConvexAuth } from '../convex/client.js';

const CURRENT_KEY = 'floorplan:convex-project';

let saveTimer = 0;
let started = false;
let applyingRemote = false;
let lastSaved = '';
let stopProjects = () => {};

export const cloudState = reactive({
  projectId: null,
  projectName: '',
  shareToken: '',
  readOnly: false,
  voiceTurns: [],
  projects: [],
});

function snapshotNow(editor) {
  return JSON.parse(editor.snap());
}

async function currentEditor() {
  return import('../editor/planEditor.js');
}

function defaultProjectName() {
  const stamp = new Date();
  const hh = String(stamp.getHours()).padStart(2, '0');
  const mm = String(stamp.getMinutes()).padStart(2, '0');
  return `Plan ${stamp.getFullYear()}-${String(stamp.getMonth() + 1).padStart(2, '0')}-${String(stamp.getDate()).padStart(2, '0')} ${hh}:${mm}`;
}

function rememberProject(projectId, name = '') {
  const changed = cloudState.projectId !== projectId;
  cloudState.projectId = projectId;
  if (name) cloudState.projectName = name;
  try {
    if (projectId) sessionStorage.setItem(CURRENT_KEY, projectId);
    else sessionStorage.removeItem(CURRENT_KEY);
  } catch { /* ignore quota */ }
  if (changed) window.dispatchEvent(new CustomEvent('floorplan:cloud-project', { detail: { projectId } }));
}

function rememberedProjectId() {
  try { return sessionStorage.getItem(CURRENT_KEY) || ''; } catch { return ''; }
}

function isBlankSnapshot(snapshot) {
  if (!snapshot) return true;
  const furniture = Array.isArray(snapshot.furniture) ? snapshot.furniture : [];
  const rooms = snapshot.architecture?.rooms || [];
  return snapshot.layoutType === 'empty' && furniture.length === 0 && rooms.length <= 1;
}

export async function savePlanToCloud(snapshot) {
  if (!convex || !authState.isAuthenticated || cloudState.readOnly) return null;
  if (!(await waitForConvexAuth())) return null;
  const payload = snapshot || snapshotNow(await currentEditor());
  const encoded = JSON.stringify(payload);
  if (encoded === lastSaved && cloudState.projectId) return cloudState.projectId;
  if (!cloudState.projectId && isBlankSnapshot(payload)) return null;
  const name = cloudState.projectName || defaultProjectName();
  const projectId = cloudState.projectId
    ? await convex.mutation(api.projects.save, {
      projectId: cloudState.projectId,
      name,
      snapshot: payload,
    })
    : await convex.mutation(api.projects.create, {
      name,
      snapshot: payload,
    });
  rememberProject(projectId, name);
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

async function restoreBlankCanvas() {
  const editor = await currentEditor();
  const blank = editor.blankProjectSnapshot();
  applyingRemote = true;
  window.dispatchEvent(new CustomEvent('floorplan:studio-restore', { detail: { project: blank } }));
  lastSaved = JSON.stringify(blank);
  window.setTimeout(() => {
    applyingRemote = false;
  }, 50);
}

export async function listCloudProjects() {
  if (!convex || !authState.isAuthenticated) return [];
  if (!(await waitForConvexAuth())) return [];
  const projects = await convex.query(api.projects.listMine, {});
  cloudState.projects = projects || [];
  return cloudState.projects;
}

export async function loadCloudProject(projectId = rememberedProjectId()) {
  if (!convex || !authState.isAuthenticated || cloudState.readOnly) return;
  if (!(await waitForConvexAuth())) return;
  await listCloudProjects();
  if (!projectId) return;
  const project = await convex.query(api.projects.get, { projectId });
  if (!project) {
    rememberProject(null);
    return;
  }
  rememberProject(project._id, project.name);
  cloudState.shareToken = project.shareToken || '';
  await restoreSnapshot(project.snapshot);
}

export async function openCloudProject(projectId) {
  if (!projectId) return;
  if (cloudState.projectId && cloudState.projectId !== projectId) {
    await savePlanToCloud();
  }
  await loadCloudProject(projectId);
}

export async function startBlankProject() {
  if (cloudState.readOnly) return;
  if (cloudState.projectId) await savePlanToCloud();
  rememberProject(null);
  cloudState.projectName = '';
  cloudState.shareToken = '';
  await restoreBlankCanvas();
}

export async function removeCloudProject(projectId) {
  if (!convex || !authState.isAuthenticated) return;
  if (!(await waitForConvexAuth())) return;
  await convex.mutation(api.projects.remove, { projectId });
  if (cloudState.projectId === projectId) {
    rememberProject(null);
    cloudState.projectName = '';
    cloudState.shareToken = '';
    await restoreBlankCanvas();
  }
  await listCloudProjects();
}

export async function loadSharedProject() {
  const token = shareTokenFromUrl();
  if (!convex || !token) return false;
  const shared = await convex.query(api.projects.getShared, { shareToken: token });
  if (!shared) return false;
  cloudState.readOnly = true;
  cloudState.shareToken = token;
  cloudState.projectName = shared.name || '';
  document.querySelector('.app')?.classList.add('share-readonly');
  await restoreSnapshot(shared.snapshot);
  return true;
}

export async function createShareLink() {
  if (!convex || !authState.isAuthenticated) throw new Error('Sign in to share');
  if (!(await waitForConvexAuth())) throw new Error('Sign in to share');
  await savePlanToCloud();
  if (!cloudState.projectId) throw new Error('Save the plan before sharing');
  const token = await convex.mutation(api.projects.createShareLink, { projectId: cloudState.projectId });
  cloudState.shareToken = token;
  const url = new URL(window.location.href);
  url.searchParams.set('share', token);
  return url.toString();
}

export async function listCloudVersions() {
  if (!convex || !authState.isAuthenticated) return null;
  if (!(await waitForConvexAuth())) return null;
  return await convex.query(api.versions.list, cloudState.projectId ? { projectId: cloudState.projectId } : {});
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
  if (!cloudState.projectId) return null;
  return await convex.mutation(api.versions.save, {
    name,
    snapshot,
    projectId: cloudState.projectId,
  });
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
  if (!cloudState.projectId) return;
  await convex.mutation(api.voiceTurns.append, {
    role,
    text,
    projectId: cloudState.projectId,
  });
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
    unsubscribe = convex.onUpdate(
      api.voiceTurns.list,
      cloudState.projectId ? { projectId: cloudState.projectId } : {},
      (turns) => {
        cloudState.voiceTurns = turns;
        onChange(turns);
      },
    );
  }).catch(() => onChange([]));
  return () => {
    stopped = true;
    unsubscribe();
  };
}

function subscribeProjects() {
  stopProjects();
  if (!convex || !authState.isAuthenticated) {
    cloudState.projects = [];
    return;
  }
  stopProjects = convex.onUpdate(api.projects.listMine, {}, (projects) => {
    cloudState.projects = projects || [];
  });
}

export async function startCloudSync() {
  if (started) return;
  started = true;
  window.addEventListener('floorplan:project-change', queueCloudSave);
  try {
    if (await loadSharedProject()) return;
    if (authState.isAuthenticated) {
      subscribeProjects();
      await loadCloudProject();
    }
  } catch (error) {
    console.warn('Cloud sync failed', error);
  }
}

export async function onAuthChanged() {
  if (cloudState.readOnly) return;
  try {
    if (authState.isAuthenticated) {
      subscribeProjects();
      await loadCloudProject();
    } else {
      stopProjects();
      cloudState.projects = [];
    }
  } catch (error) {
    console.warn('Cloud sync failed', error);
  }
}
