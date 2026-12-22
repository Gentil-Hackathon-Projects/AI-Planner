import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getOwnedProject, isProjectSnapshot, requireOwnedProject, requireUserId } from "./lib";

const versionMeta = v.object({
  _id: v.id("versions"),
  name: v.string(),
  createdAt: v.number(),
});

export const list = query({
  args: {},
  returns: v.array(versionMeta),
  handler: async (ctx) => {
    const ownerId = await requireUserId(ctx);
    const project = await getOwnedProject(ctx, ownerId);
    if (!project) return [];
    const versions = await ctx.db
      .query("versions")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .order("desc")
      .take(30);
    return versions.map((version) => ({
      _id: version._id,
      name: version.name,
      createdAt: version.createdAt,
    }));
  },
});

export const get = query({
  args: { versionId: v.id("versions") },
  returns: v.union(v.any(), v.null()),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const version = await ctx.db.get("versions", args.versionId);
    if (!version || version.ownerId !== ownerId) return null;
    await requireOwnedProject(ctx, ownerId, version.projectId);
    return version.snapshot;
  },
});

export const save = mutation({
  args: {
    name: v.string(),
    snapshot: v.any(),
  },
  returns: v.id("versions"),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    if (!isProjectSnapshot(args.snapshot)) throw new Error("Invalid project snapshot");
    let project = await getOwnedProject(ctx, ownerId);
    if (!project) {
      const projectId = await ctx.db.insert("projects", {
        ownerId,
        name: "AI_Planner",
        snapshot: args.snapshot,
        updatedAt: Date.now(),
      });
      project = await ctx.db.get("projects", projectId);
    }
    if (!project) throw new Error("Project not found");
    const existing = await ctx.db
      .query("versions")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .order("desc")
      .take(30);
    if (existing.length >= 30) {
      const oldest = existing[existing.length - 1];
      if (oldest) await ctx.db.delete("versions", oldest._id);
    }
    return await ctx.db.insert("versions", {
      projectId: project._id,
      ownerId,
      name: String(args.name || "Design").trim().slice(0, 80) || "Design",
      snapshot: args.snapshot,
      createdAt: Date.now(),
    });
  },
});

export const remove = mutation({
  args: { versionId: v.id("versions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const ownerId = await requireUserId(ctx);
    const version = await ctx.db.get("versions", args.versionId);
    if (!version || version.ownerId !== ownerId) throw new Error("Version not found");
    await requireOwnedProject(ctx, ownerId, version.projectId);
    await ctx.db.delete("versions", args.versionId);
    return null;
  },
});
