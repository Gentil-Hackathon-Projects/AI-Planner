import { api } from '../../convex/_generated/api.js';
import { authState, convex, convexEnabled } from '../convex/client.js';
import { calculateEstimate, serializeCsv, safeTitle } from './designStudio.js';
import { convertFromTwd, currencyCode } from '../i18n/currency.js';
import { localeState, t } from '../i18n/index.js';
import { cloudState } from './cloudSync.js';

export const CLOUD_APPS = [
  { toolkit: 'googledrive', labelKey: 'ui.cloud.drive' },
  { toolkit: 'dropbox', labelKey: 'ui.cloud.dropbox' },
  { toolkit: 'one_drive', labelKey: 'ui.cloud.onedrive' },
  { toolkit: 'gmail', labelKey: 'ui.cloud.gmail' },
  { toolkit: 'googlesheets', labelKey: 'ui.cloud.sheets' },
];

function requireReady() {
  if (!convexEnabled || !convex) throw new Error(t('ui.cloud.offline'));
  if (!authState.isAuthenticated) throw new Error(t('ui.cloud.sign.in'));
  if (cloudState.readOnly) throw new Error(t('ui.share.readonly'));
}

export function friendlyCloudError(error) {
  const raw = String(error?.message || error || '');
  const match = raw.match(/Uncaught (?:Convex)?Error: ([^\n]+)/);
  const message = (match ? match[1] : raw)
    .replace(/\s+Called by client[\s\S]*$/, '')
    .replace(/\n[\s\S]*$/, '')
    .trim();
  return message || t('ui.cloud.failed');
}

async function currentEditor() {
  return import('../editor/planEditor.js');
}

async function currentSnapshot() {
  const editor = await currentEditor();
  return JSON.parse(editor.snap());
}

function estimateRows(snapshot) {
  const estimate = calculateEstimate(snapshot, { contingencyRate: 0.1 });
  const locale = localeState.locale;
  return estimate.rows.map((row) => ({
    ...row,
    unitPrice: convertFromTwd(row.unitPrice, locale),
    total: convertFromTwd(row.total, locale),
  }));
}

function estimateCsv(snapshot) {
  return serializeCsv(estimateRows(snapshot), currencyCode(localeState.locale));
}

function estimateSheetRows(snapshot) {
  const locale = localeState.locale;
  const currency = currencyCode(locale);
  const rows = estimateRows(snapshot);
  return [
    ['Category', 'Item', 'Quantity', 'Unit', `Unit price (${currency})`, `Amount (${currency})`],
    ...rows.map((row) => [row.category, row.name, row.quantity, row.unit, row.unitPrice, row.total]),
  ];
}

function estimateHtml(snapshot, title) {
  const estimate = calculateEstimate(snapshot, { contingencyRate: 0.1 });
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
  const rows = estimate.rows.map((row) => (
    `<tr><td>${escape(row.category)}</td><td>${escape(row.name)}</td><td>${escape(row.quantity)}</td><td>${escape(row.unit)}</td><td>${escape(row.total)}</td></tr>`
  )).join('');
  return `<!doctype html><html><meta charset="utf-8"><body><h1>${escape(title)}</h1><p>${escape(estimate.area.toFixed(2))} m²</p><table>${rows}</table><p>${escape(estimate.total)}</p></body></html>`;
}

export function callbackUrl() {
  return `${window.location.origin}/`;
}

export async function listCloudConnections() {
  requireReady();
  return await convex.query(api.composio.listConnections, {});
}

export function subscribeCloudConnections(onChange) {
  if (!convex || !authState.isAuthenticated) {
    onChange([]);
    return () => {};
  }
  return convex.onUpdate(api.composio.listConnections, {}, onChange);
}

export async function connectCloudApp(toolkit) {
  requireReady();
  try {
    const link = await convex.action(api.composio.createConnectLink, {
      target: { kind: 'toolkit', toolkit },
      callbackUrl: callbackUrl(),
    });
    if (!link?.redirectUrl) throw new Error(t('ui.cloud.failed'));
    window.location.assign(link.redirectUrl);
    return link;
  } catch (error) {
    throw new Error(friendlyCloudError(error));
  }
}

export async function disconnectCloudApp(connectedAccountId) {
  requireReady();
  return await convex.action(api.composio.disconnectAccount, { connectedAccountId });
}

export async function syncCloudCallback() {
  if (!convexEnabled || !convex) return null;
  const params = new URLSearchParams(window.location.search);
  const connectedAccountId = params.get('connected_account_id') || params.get('connectedAccountId');
  if (!connectedAccountId) return null;
  if (!authState.isAuthenticated) return { pending: true, connectedAccountId };
  const connection = await convex.action(api.composio.syncConnection, { connectedAccountId });
  params.delete('connected_account_id');
  params.delete('connectedAccountId');
  params.delete('status');
  params.delete('appName');
  const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', next);
  return connection;
}

async function withConnectFallback(toolkit, run) {
  try {
    const result = await run();
    if (result?.ok === false && result.needsConnect) {
      await connectCloudApp(result.toolkit || toolkit);
      return result;
    }
    if (result?.ok === false) throw new Error(friendlyCloudError(result.error || t('ui.cloud.failed')));
    return result;
  } catch (error) {
    throw new Error(friendlyCloudError(error));
  }
}

export async function saveProjectToCloud(provider) {
  requireReady();
  const snapshot = await currentSnapshot();
  const projectName = safeTitle(snapshot?.name || 'AI_Planner');
  return await withConnectFallback(provider, () => convex.action(api.cloudExport.saveProjectToCloud, {
    provider,
    snapshot,
    estimateCsv: estimateCsv(snapshot),
    projectName,
  }));
}

export async function emailEstimate({ to, subject }) {
  requireReady();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || '').trim())) {
    throw new Error(t('ui.cloud.invalid.email'));
  }
  const snapshot = await currentSnapshot();
  const title = safeTitle(subject || 'AI_Planner estimate');
  return await withConnectFallback('gmail', () => convex.action(api.cloudExport.emailEstimate, {
    to,
    subject: title,
    html: estimateHtml(snapshot, title),
    csv: estimateCsv(snapshot),
  }));
}

export async function exportEstimateToSheets(title) {
  requireReady();
  const snapshot = await currentSnapshot();
  const sheetTitle = safeTitle(title || 'AI_Planner estimate');
  return await withConnectFallback('googlesheets', () => convex.action(api.cloudExport.exportEstimateToSheets, {
    title: sheetTitle,
    rows: estimateSheetRows(snapshot),
  }));
}
