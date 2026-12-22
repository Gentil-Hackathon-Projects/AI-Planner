import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type AuthLookupCtx = {
  auth: QueryCtx["auth"];
  runQuery: QueryCtx["runQuery"];
};

export async function requireUserId(ctx: {
  auth: QueryCtx["auth"];
  // Action and component identify contexts expose a compatible runQuery.
  runQuery: (...args: any[]) => Promise<any>;
}) {
  const userId = await getAuthUserId(ctx as AuthLookupCtx);
  if (userId === null) throw new Error("Sign in required");
  return userId;
}

export function isProjectSnapshot(value: unknown): value is {
  furniture: unknown[];
  rooms: Record<string, unknown>;
} {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as { furniture?: unknown; rooms?: unknown };
  return Array.isArray(snapshot.furniture) && !!snapshot.rooms && typeof snapshot.rooms === "object";
}

export async function getOwnedProject(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"users">,
): Promise<Doc<"projects"> | null> {
  return await ctx.db
    .query("projects")
    .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
    .order("desc")
    .first();
}

export async function requireOwnedProject(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"users">,
  projectId: Id<"projects">,
) {
  const project = await ctx.db.get("projects", projectId);
  if (!project || project.ownerId !== ownerId) throw new Error("Project not found");
  return project;
}

export async function resolveOwnedProject(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"users">,
  projectId?: Id<"projects">,
) {
  if (projectId) return await requireOwnedProject(ctx, ownerId, projectId);
  return await getOwnedProject(ctx, ownerId);
}

export function newShareToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
