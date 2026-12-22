import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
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

function toView(project: {
  _id: import("./_generated/dataModel").Id<"projects">;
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

export const listMine = query({
  args: {},
  returns: v.array(projectView),
  handler: async (ctx) => {
    const ownerId = await requireUserId(ctx);
    const projects = await ctx.db
      .query("projects")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .order("desc")
      .take(20);
    return projects.map(toView);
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

export const saveMine = mutation({
  args: {
    name: v.optional(v.string()),
    snapshot: v.any(),
  },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    if (!isProjectSnapshot(args.snapshot)) throw new Error("Invalid project snapshot");
    const name = String(args.name || "AI_Planner").trim().slice(0, 80) || "AI_Planner";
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

export const createShareLink = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const ownerId = await requireUserId(ctx);
    const project = await getOwnedProject(ctx, ownerId);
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
