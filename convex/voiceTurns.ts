import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUserId, resolveOwnedProject } from "./lib";

const turnView = v.object({
  _id: v.id("voiceTurns"),
  role: v.union(v.literal("user"), v.literal("assistant")),
  text: v.string(),
  createdAt: v.number(),
});

export const list = query({
  args: { projectId: v.optional(v.id("projects")) },
  returns: v.array(turnView),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const project = await resolveOwnedProject(ctx, ownerId, args.projectId);
    if (!project) return [];
    const turns = await ctx.db
      .query("voiceTurns")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .order("desc")
      .take(50);
    return turns
      .slice()
      .reverse()
      .map((turn) => ({
        _id: turn._id,
        role: turn.role,
        text: turn.text,
        createdAt: turn.createdAt,
      }));
  },
});

export const append = mutation({
  args: {
    role: v.union(v.literal("user"), v.literal("assistant")),
    text: v.string(),
    projectId: v.optional(v.id("projects")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const text = args.text.trim().slice(0, 2000);
    if (!text) return null;
    let project = await resolveOwnedProject(ctx, ownerId, args.projectId);
    if (!project) {
      const projectId = await ctx.db.insert("projects", {
        ownerId,
        name: "Untitled plan",
        snapshot: { furniture: [], rooms: {} },
        updatedAt: Date.now(),
      });
      project = await ctx.db.get("projects", projectId);
    }
    if (!project) throw new Error("Project not found");
    await ctx.db.insert("voiceTurns", {
      projectId: project._id,
      ownerId,
      role: args.role,
      text,
      createdAt: Date.now(),
    });
    const extras = await ctx.db
      .query("voiceTurns")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .order("desc")
      .take(60);
    for (const extra of extras.slice(50)) {
      await ctx.db.delete("voiceTurns", extra._id);
    }
    return null;
  },
});
