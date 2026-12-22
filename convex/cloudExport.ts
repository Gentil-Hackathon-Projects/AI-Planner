import { v } from "convex/values";
import { api } from "./_generated/api";
import { action, env, type ActionCtx } from "./_generated/server";
import { isProjectSnapshot, requireUserId } from "./lib";
import { composio } from "./composio";

const CLOUD_PROVIDERS = ["googledrive", "dropbox", "one_drive"] as const;
type CloudProvider = (typeof CLOUD_PROVIDERS)[number];

const MAX_SNAPSHOT_CHARS = 800_000;
const MAX_CSV_CHARS = 200_000;
const MAX_HTML_CHARS = 200_000;
const MAX_SHEET_ROWS = 500;
const MAX_SHEET_COLS = 20;
const MAX_CELL_CHARS = 500;

const exportResult = v.union(
  v.object({
    ok: v.literal(true),
    folder: v.optional(v.string()),
    files: v.optional(v.array(v.string())),
    spreadsheetId: v.optional(v.string()),
    spreadsheetUrl: v.optional(v.string()),
  }),
  v.object({
    ok: v.literal(false),
    needsConnect: v.boolean(),
    toolkit: v.optional(v.string()),
    error: v.string(),
  }),
);

type ToolResult = {
  dataJson: string;
  error: string | null;
  successful: boolean;
  truncated: boolean;
  data: unknown;
};

function requireApiKey() {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  if (!apiKey) throw new Error("COMPOSIO_API_KEY is not configured on Convex");
  return apiKey;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseToolData(result: ToolResult): unknown {
  if (result.data !== undefined) return result.data;
  try {
    return JSON.parse(result.dataJson);
  } catch {
    return result.dataJson;
  }
}

function findString(value: unknown, keys: string[]): string | null {
  const rec = asRecord(value);
  if (!rec) return null;
  for (const key of keys) {
    const candidate = rec[key];
    if (typeof candidate === "string" && candidate.trim()) return candidate;
  }
  for (const nested of ["data", "response_data", "folder", "file", "spreadsheet", "metadata"]) {
    const found = findString(rec[nested], keys);
    if (found) return found;
  }
  return null;
}

function collectNamedIds(value: unknown, out: Array<{ id: string; name: string }>) {
  if (Array.isArray(value)) {
    for (const item of value) collectNamedIds(item, out);
    return;
  }
  const rec = asRecord(value);
  if (!rec) return;
  const id = findString(rec, ["id", "folderId", "folder_id"]);
  const name = findString(rec, ["name", "title", "folder_name"]);
  if (id) out.push({ id, name: name || "" });
  for (const nested of ["files", "folders", "items", "data", "response_data"]) {
    if (nested in rec) collectNamedIds(rec[nested], out);
  }
}

function safeName(value: string, fallback: string) {
  const cleaned = value.replace(/[<>\\/:"|?*\x00-\x1f]/g, "_").trim().slice(0, 60);
  return cleaned || fallback;
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function md5Hex(bytes: Uint8Array) {
  const originalBitLen = bytes.length * 8;
  const withPadding = new Uint8Array(((bytes.length + 8) >> 6) * 64 + 64);
  withPadding.set(bytes);
  withPadding[bytes.length] = 0x80;
  const view = new DataView(withPadding.buffer);
  view.setUint32(withPadding.length - 8, originalBitLen, true);
  view.setUint32(withPadding.length - 4, Math.floor(originalBitLen / 0x100000000), true);

  let a = 0x67452301;
  let b = 0xefcdab89;
  let c = 0x98badcfe;
  let d = 0x10325476;
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
    20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10,
    15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32);

  const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));
  for (let offset = 0; offset < withPadding.length; offset += 64) {
    const m = new Uint32Array(16);
    for (let i = 0; i < 16; i++) m[i] = view.getUint32(offset + i * 4, true);
    let aa = a;
    let bb = b;
    let cc = c;
    let dd = d;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (bb & cc) | (~bb & dd);
        g = i;
      } else if (i < 32) {
        f = (dd & bb) | (~dd & cc);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = bb ^ cc ^ dd;
        g = (3 * i + 5) % 16;
      } else {
        f = cc ^ (bb | ~dd);
        g = (7 * i) % 16;
      }
      const sum = (f + aa + k[i] + m[g]) >>> 0;
      aa = dd;
      dd = cc;
      cc = bb;
      bb = (bb + rotl(sum, s[i])) >>> 0;
    }
    a = (a + aa) >>> 0;
    b = (b + bb) >>> 0;
    c = (c + cc) >>> 0;
    d = (d + dd) >>> 0;
  }
  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a, true);
  outView.setUint32(4, b, true);
  outView.setUint32(8, c, true);
  outView.setUint32(12, d, true);
  return Array.from(out, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function stageFile(
  toolkit: string,
  toolSlug: string,
  filename: string,
  mimetype: string,
  content: string,
) {
  const apiKey = requireApiKey();
  const bytes = new TextEncoder().encode(content);
  const md5 = md5Hex(bytes);
  const presign = await fetch("https://backend.composio.dev/api/v3/files/upload/request", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      toolkit_slug: toolkit,
      tool_slug: toolSlug,
      filename,
      mimetype,
      md5,
    }),
  });
  if (!presign.ok) {
    throw new Error(`Composio file staging failed (${presign.status})`);
  }
  const payload = (await presign.json()) as {
    key?: string;
    s3key?: string;
    new_presigned_url?: string;
    newPresignedUrl?: string;
  };
  const key = payload.key || payload.s3key;
  const url = payload.new_presigned_url || payload.newPresignedUrl;
  if (!key || !url) throw new Error("Composio file staging returned no upload URL");
  const uploaded = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": mimetype },
    body: bytes,
  });
  if (!uploaded.ok) throw new Error(`Composio file upload failed (${uploaded.status})`);
  return { name: filename, mimetype, s3key: key };
}

async function runTool(
  ctx: Parameters<typeof composio.executeTool>[0],
  userId: string,
  toolSlug: string,
  args: Record<string, unknown>,
) {
  const result = await composio.executeTool(ctx, {
    toolSlug,
    userId,
    arguments: args,
  });
  if (!result.successful) {
    throw new Error(result.error || `${toolSlug} failed`);
  }
  return parseToolData(result);
}

async function activeConnection(ctx: ActionCtx, toolkit: string) {
  const connections = await ctx.runQuery(api.composio.listConnections, {
    toolkitSlug: toolkit,
    status: "ACTIVE",
  });
  return connections[0] ?? null;
}

function missingConnection(toolkit: string) {
  return {
    ok: false as const,
    needsConnect: true,
    toolkit,
    error: `Connect ${toolkit} before continuing`,
  };
}

async function ensureDriveFolder(
  ctx: Parameters<typeof composio.executeTool>[0],
  userId: string,
  name: string,
  parentId?: string,
) {
  const found = await runTool(ctx, userId, "GOOGLEDRIVE_FIND_FOLDER", {
    name_exact: name,
    ...(parentId ? { parent_folder_id: parentId } : {}),
    page_size: 10,
  });
  const matches: Array<{ id: string; name: string }> = [];
  collectNamedIds(found, matches);
  const existing = matches.find((item) => !item.name || item.name === name);
  if (existing?.id) return existing.id;
  const created = await runTool(ctx, userId, "GOOGLEDRIVE_CREATE_FOLDER", {
    name,
    ...(parentId ? { parent_id: parentId } : {}),
  });
  const id = findString(created, ["id", "folderId", "folder_id"]);
  if (!id) throw new Error("Google Drive did not return a folder id");
  return id;
}

async function saveToDrive(
  ctx: Parameters<typeof composio.executeTool>[0],
  userId: string,
  folderName: string,
  jsonName: string,
  csvName: string,
  snapshotJson: string,
  estimateCsv: string,
) {
  const rootId = await ensureDriveFolder(ctx, userId, "AI_Planner");
  const folderId = await ensureDriveFolder(ctx, userId, folderName, rootId);
  await runTool(ctx, userId, "GOOGLEDRIVE_CREATE_FILE_FROM_TEXT", {
    file_name: jsonName,
    text_content: snapshotJson,
    mime_type: "application/json",
    parent_id: folderId,
  });
  await runTool(ctx, userId, "GOOGLEDRIVE_CREATE_FILE_FROM_TEXT", {
    file_name: csvName,
    text_content: estimateCsv,
    mime_type: "text/csv",
    parent_id: folderId,
  });
  return { folder: `AI_Planner/${folderName}`, files: [jsonName, csvName] };
}

async function saveToDropbox(
  ctx: Parameters<typeof composio.executeTool>[0],
  userId: string,
  folderName: string,
  jsonName: string,
  csvName: string,
  snapshotJson: string,
  estimateCsv: string,
) {
  const root = "/AI_Planner";
  const folder = `${root}/${folderName}`;
  for (const path of [root, folder]) {
    try {
      await runTool(ctx, userId, "DROPBOX_CREATE_FOLDER", { path, autorename: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/conflict|already|exists/i.test(message)) throw error;
    }
  }
  const jsonFile = await stageFile("dropbox", "DROPBOX_UPLOAD_FILE", jsonName, "application/json", snapshotJson);
  const csvFile = await stageFile("dropbox", "DROPBOX_UPLOAD_FILE", csvName, "text/csv", estimateCsv);
  await runTool(ctx, userId, "DROPBOX_UPLOAD_FILE", {
    path: `${folder}/${jsonName}`,
    content: jsonFile,
    mode: "overwrite",
  });
  await runTool(ctx, userId, "DROPBOX_UPLOAD_FILE", {
    path: `${folder}/${csvName}`,
    content: csvFile,
    mode: "overwrite",
  });
  return { folder: `AI_Planner/${folderName}`, files: [jsonName, csvName] };
}

async function saveToOneDrive(
  ctx: Parameters<typeof composio.executeTool>[0],
  userId: string,
  folderName: string,
  jsonName: string,
  csvName: string,
  snapshotJson: string,
  estimateCsv: string,
) {
  const folder = `/AI_Planner/${folderName}`;
  const jsonFile = await stageFile(
    "one_drive",
    "ONE_DRIVE_ONEDRIVE_UPLOAD_FILE",
    jsonName,
    "application/json",
    snapshotJson,
  );
  const csvFile = await stageFile(
    "one_drive",
    "ONE_DRIVE_ONEDRIVE_UPLOAD_FILE",
    csvName,
    "text/csv",
    estimateCsv,
  );
  await runTool(ctx, userId, "ONE_DRIVE_ONEDRIVE_UPLOAD_FILE", {
    file: jsonFile,
    folder,
    conflict_behavior: "replace",
  });
  await runTool(ctx, userId, "ONE_DRIVE_ONEDRIVE_UPLOAD_FILE", {
    file: csvFile,
    folder,
    conflict_behavior: "replace",
  });
  return { folder: `AI_Planner/${folderName}`, files: [jsonName, csvName] };
}

export const saveProjectToCloud = action({
  args: {
    provider: v.union(v.literal("googledrive"), v.literal("dropbox"), v.literal("one_drive")),
    snapshot: v.any(),
    estimateCsv: v.string(),
    projectName: v.string(),
  },
  returns: exportResult,
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (!isProjectSnapshot(args.snapshot)) throw new Error("Invalid project snapshot");
    const snapshotJson = JSON.stringify(args.snapshot, null, 2);
    if (snapshotJson.length > MAX_SNAPSHOT_CHARS) throw new Error("Project snapshot is too large");
    if (!args.estimateCsv.trim()) throw new Error("Estimate CSV is empty");
    if (args.estimateCsv.length > MAX_CSV_CHARS) throw new Error("Estimate CSV is too large");
    const toolkit = args.provider as CloudProvider;
    if (!(await activeConnection(ctx, toolkit))) return missingConnection(toolkit);
    requireApiKey();

    const projectName = safeName(args.projectName, "AI_Planner");
    const folderName = `${projectName}-${stamp()}`;
    const jsonName = `${projectName}.json`;
    const csvName = `${projectName}-estimate.csv`;
    try {
      const saved =
        toolkit === "googledrive"
          ? await saveToDrive(ctx, userId, folderName, jsonName, csvName, snapshotJson, args.estimateCsv)
          : toolkit === "dropbox"
            ? await saveToDropbox(ctx, userId, folderName, jsonName, csvName, snapshotJson, args.estimateCsv)
            : await saveToOneDrive(ctx, userId, folderName, jsonName, csvName, snapshotJson, args.estimateCsv);
      return { ok: true as const, ...saved };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/connect|auth|oauth|no connected|not connected|401|403/i.test(message)) {
        return missingConnection(toolkit);
      }
      return { ok: false as const, needsConnect: false, toolkit, error: message };
    }
  },
});

export const emailEstimate = action({
  args: {
    to: v.string(),
    subject: v.string(),
    html: v.string(),
    csv: v.string(),
  },
  returns: exportResult,
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const to = args.to.trim();
    if (!isEmail(to)) throw new Error("Invalid email address");
    const subject = args.subject.trim().slice(0, 180) || "AI_Planner estimate";
    if (!args.html.trim()) throw new Error("Email body is empty");
    if (args.html.length > MAX_HTML_CHARS) throw new Error("Email body is too large");
    if (!args.csv.trim()) throw new Error("Estimate CSV is empty");
    if (args.csv.length > MAX_CSV_CHARS) throw new Error("Estimate CSV is too large");
    if (!(await activeConnection(ctx, "gmail"))) return missingConnection("gmail");
    requireApiKey();
    try {
      const attachment = await stageFile("gmail", "GMAIL_SEND_EMAIL", "estimate.csv", "text/csv", args.csv);
      await runTool(ctx, userId, "GMAIL_SEND_EMAIL", {
        recipient_email: to,
        subject,
        body: args.html,
        is_html: true,
        attachment,
      });
      return { ok: true as const };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/connect|auth|oauth|no connected|not connected|401|403/i.test(message)) {
        return missingConnection("gmail");
      }
      return { ok: false as const, needsConnect: false, toolkit: "gmail", error: message };
    }
  },
});

export const exportEstimateToSheets = action({
  args: {
    title: v.string(),
    rows: v.array(v.array(v.union(v.string(), v.number()))),
  },
  returns: exportResult,
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (!args.rows.length) throw new Error("Estimate rows are empty");
    if (args.rows.length > MAX_SHEET_ROWS) throw new Error("Too many estimate rows");
    const rows = args.rows.map((row) => {
      if (row.length > MAX_SHEET_COLS) throw new Error("Too many estimate columns");
      return row.map((cell) => String(cell).slice(0, MAX_CELL_CHARS));
    });
    if (!(await activeConnection(ctx, "googlesheets"))) return missingConnection("googlesheets");
    requireApiKey();
    const title = safeName(args.title, "AI_Planner estimate");
    try {
      const created = await runTool(ctx, userId, "GOOGLESHEETS_CREATE_GOOGLE_SHEET1", { title });
      const spreadsheetId = findString(created, ["spreadsheetId", "spreadsheet_id", "id"]);
      if (!spreadsheetId) throw new Error("Google Sheets did not return a spreadsheet id");
      await runTool(ctx, userId, "GOOGLESHEETS_UPDATE_VALUES_BATCH", {
        spreadsheet_id: spreadsheetId,
        valueInputOption: "USER_ENTERED",
        data: [{ range: "A1", values: rows }],
      });
      const spreadsheetUrl =
        findString(created, ["spreadsheetUrl", "spreadsheet_url", "url"]) ||
        `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
      return { ok: true as const, spreadsheetId, spreadsheetUrl };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/connect|auth|oauth|no connected|not connected|401|403/i.test(message)) {
        return missingConnection("googlesheets");
      }
      return { ok: false as const, needsConnect: false, toolkit: "googlesheets", error: message };
    }
  },
});
