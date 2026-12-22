import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({}),
  passwordResets: defineTable({
    userId: v.id("users"),
    tokenHash: v.string(),
    expiresAt: v.number(),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_user", ["userId"]),
  projects: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    snapshot: v.any(),
    shareToken: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_shareToken", ["shareToken"]),
  versions: defineTable({
    projectId: v.id("projects"),
    ownerId: v.id("users"),
    name: v.string(),
    snapshot: v.any(),
    createdAt: v.number(),
  }).index("by_project", ["projectId"]),
  voiceTurns: defineTable({
    projectId: v.id("projects"),
    ownerId: v.id("users"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    text: v.string(),
    createdAt: v.number(),
  }).index("by_project", ["projectId"]),
});
