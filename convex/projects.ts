import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import {
  getOwnedProject,
  isProjectSnapshot,
  newShareToken,
  requireOwnedProject,
  requireUserId,
} from "./lib";

const projectView = v.object({
  _id: v.id("projects"),
  name: v.string(),
  snapshot: v.any(),
  shareToken: v.union(v.string(), v.null()),
  updatedAt: v.number(),
});

const projectMeta = v.object({
  _id: v.id("projects"),
  name: v.string(),
  shareToken: v.union(v.string(), v.null()),
  updatedAt: v.number(),
});

function toView(project: {
  _id: Id<"projects">;
  name: string;
  snapshot: unknown;
  shareToken?: string;
  updatedAt: number;
}) {
  return {
    _id: project._id,
    name: project.name,
    snapshot: project.snapshot,
    shareToken: project.shareToken ?? null,
    updatedAt: project.updatedAt,
  };
}

function cleanName(name?: string) {
  return String(name || "Untitled plan").trim().slice(0, 80) || "Untitled plan";
}

async function deleteProjectChildren(ctx: MutationCtx, projectId: Id<"projects">) {
  for (let i = 0; i < 20; i++) {
    const versions = await ctx.db
      .query("versions")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .take(30);
    if (!versions.length) break;
    for (const version of versions) await ctx.db.delete("versions", version._id);
  }
  for (let i = 0; i < 20; i++) {
    const turns = await ctx.db
      .query("voiceTurns")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .take(50);
    if (!turns.length) break;
    for (const turn of turns) await ctx.db.delete("voiceTurns", turn._id);
  }
}

export const listMine = query({
  args: {},
  returns: v.array(projectMeta),
  handler: async (ctx) => {
    const ownerId = await requireUserId(ctx);
    const projects = await ctx.db
      .query("projects")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .order("desc")
      .take(40);
    return projects.map((project) => ({
      _id: project._id,
      name: project.name,
      shareToken: project.shareToken ?? null,
      updatedAt: project.updatedAt,
    }));
  },
});

export const get = query({
  args: { projectId: v.id("projects") },
  returns: v.union(projectView, v.null()),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const project = await ctx.db.get("projects", args.projectId);
    if (!project || project.ownerId !== ownerId) return null;
    return toView(project);
  },
});

export const getMine = query({
  args: {},
  returns: v.union(projectView, v.null()),
  handler: async (ctx) => {
    const ownerId = await requireUserId(ctx);
    const project = await getOwnedProject(ctx, ownerId);
    return project ? toView(project) : null;
  },
});

export const create = mutation({
  args: {
    name: v.optional(v.string()),
    snapshot: v.any(),
  },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    if (!isProjectSnapshot(args.snapshot)) throw new Error("Invalid project snapshot");
    return await ctx.db.insert("projects", {
      ownerId,
      name: cleanName(args.name),
      snapshot: args.snapshot,
      updatedAt: Date.now(),
    });
  },
});

export const save = mutation({
  args: {
    projectId: v.id("projects"),
    name: v.optional(v.string()),
    snapshot: v.any(),
  },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    if (!isProjectSnapshot(args.snapshot)) throw new Error("Invalid project snapshot");
    const project = await requireOwnedProject(ctx, ownerId, args.projectId);
    await ctx.db.patch("projects", project._id, {
      name: args.name ? cleanName(args.name) : project.name,
      snapshot: args.snapshot,
      updatedAt: Date.now(),
    });
    return project._id;
  },
});

export const saveMine = mutation({
  args: {
    name: v.optional(v.string()),
    snapshot: v.any(),
  },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    if (!isProjectSnapshot(args.snapshot)) throw new Error("Invalid project snapshot");
    const name = cleanName(args.name);
    const existing = await getOwnedProject(ctx, ownerId);
    const updatedAt = Date.now();
    if (existing) {
      await ctx.db.patch("projects", existing._id, {
        name,
        snapshot: args.snapshot,
        updatedAt,
      });
      return existing._id;
    }
    return await ctx.db.insert("projects", {
      ownerId,
      name,
      snapshot: args.snapshot,
      updatedAt,
    });
  },
});

export const rename = mutation({
  args: {
    projectId: v.id("projects"),
    name: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const project = await requireOwnedProject(ctx, ownerId, args.projectId);
    await ctx.db.patch("projects", project._id, {
      name: cleanName(args.name),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const remove = mutation({
  args: { projectId: v.id("projects") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const project = await requireOwnedProject(ctx, ownerId, args.projectId);
    await deleteProjectChildren(ctx, project._id);
    await ctx.db.delete("projects", project._id);
    return null;
  },
});

export const createShareLink = mutation({
  args: { projectId: v.optional(v.id("projects")) },
  returns: v.string(),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const project = args.projectId
      ? await requireOwnedProject(ctx, ownerId, args.projectId)
      : await getOwnedProject(ctx, ownerId);
    if (!project) throw new Error("Save the plan before sharing");
    if (project.shareToken) return project.shareToken;
    const shareToken = newShareToken();
    await ctx.db.patch("projects", project._id, { shareToken });
    return shareToken;
  },
});

export const getShared = query({
  args: { shareToken: v.string() },
  returns: v.union(
    v.object({
      name: v.string(),
      snapshot: v.any(),
      updatedAt: v.number(),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const token = args.shareToken.trim();
    if (!token) return null;
    const project = await ctx.db
      .query("projects")
      .withIndex("by_shareToken", (q) => q.eq("shareToken", token))
      .unique();
    if (!project) return null;
    return {
      name: project.name,
      snapshot: project.snapshot,
      updatedAt: project.updatedAt,
    };
  },
});
