import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { rebuildGlobalCatalogSummary } from "./lib/statsHelper";

const WIPEABLE_TABLES = new Set([
  "wrongQuestions",
  "bookmarks",
  "attempts",
  "userQuestionStates",
  "userStats",
  "dashboardStats",
  "globalCatalogSummary",
  "userDashboardFeed",
  "userFilterCounts",
  "analyticsSnapshots",
  "flaggedQuestions",
  "testSets",
  "topics",
  "subjects",
  "subTopics",
  "topicNotes",
  "quizSets",
  "categories",
  "publishedQuestions",
  "unusedQuestionsPool",
] as const);

/**
 * Deletes up to `limit` rows from a single non-auth quiz table per transaction.
 * Strictly preserves `users`, `authAccounts`, and `authSessions`.
 */
export const wipeTableBatch = mutation({
  args: {
    adminSecret: v.string(),
    table: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      throw new Error("Unauthorized");
    }
    if (!WIPEABLE_TABLES.has(args.table as any)) {
      throw new Error(`Table '${args.table}' cannot be wiped`);
    }
    const batchSize = Math.min(args.limit ?? 350, 500);
    const docs = await (ctx.db.query(args.table as any) as any).take(batchSize + 1);
    const hasMore = docs.length > batchSize;
    const toDelete = docs.slice(0, batchSize);
    for (const doc of toDelete) {
      await ctx.db.delete(doc._id);
    }
    return { deleted: toDelete.length, hasMore };
  },
});

/**
 * Seeds canonical 9 RPSC 2nd Grade Subjects and 100 Active Topics (+ optional archived hub topics).
 */
export const seedSecondGradeStructure = mutation({
  args: {
    adminSecret: v.string(),
    subjects: v.array(
      v.object({
        name: v.string(),
        nameHindi: v.optional(v.string()),
        slug: v.string(),
        description: v.optional(v.string()),
        order: v.number(),
      })
    ),
    topics: v.array(
      v.object({
        subjectSlug: v.string(),
        name: v.string(),
        nameHindi: v.optional(v.string()),
        slug: v.string(),
        order: v.number(),
        masterTopicId: v.number(),
        isArchived: v.optional(v.boolean()),
      })
    ),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      throw new Error("Unauthorized");
    }

    const subjectIdsBySlug: Record<string, string> = {};
    for (const sub of args.subjects) {
      const existing = await ctx.db
        .query("subjects")
        .withIndex("by_slug", (q) => q.eq("slug", sub.slug))
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, sub);
        subjectIdsBySlug[sub.slug] = existing._id;
      } else {
        const subId = await ctx.db.insert("subjects", sub);
        subjectIdsBySlug[sub.slug] = subId;
      }
    }

    const topicIdsByMasterId: Record<string, string> = {};
    for (const t of args.topics) {
      const subjectId = subjectIdsBySlug[t.subjectSlug] as any;
      if (!subjectId) {
        throw new Error(`Missing parent subject '${t.subjectSlug}' for topic ${t.masterTopicId}`);
      }
      const topicId = await ctx.db.insert("topics", {
        subjectId,
        name: t.name,
        nameHindi: t.nameHindi,
        slug: t.slug,
        order: t.order,
        masterTopicId: t.masterTopicId,
        isArchived: t.isArchived ?? false,
      });
      topicIdsByMasterId[String(t.masterTopicId)] = topicId;
    }

    return { subjectIdsBySlug, topicIdsByMasterId };
  },
});

/**
 * Batch-inserts practice test sets and returns slugKey -> Convex testSetId mappings.
 */
export const seedTestSetsBatch = mutation({
  args: {
    adminSecret: v.string(),
    sets: v.array(
      v.object({
        slugKey: v.string(),
        topicId: v.id("topics"),
        name: v.string(),
        order: v.number(),
        negativeMarking: v.boolean(),
        questionCount: v.number(),
        durationMinutes: v.optional(v.number()),
        subTopicId: v.optional(v.string()),
        subTopic: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      throw new Error("Unauthorized");
    }
    const insertedMap: Record<string, string> = {};
    for (const item of args.sets) {
      const id = await ctx.db.insert("testSets", {
        topicId: item.topicId,
        name: item.name,
        order: item.order,
        negativeMarking: item.negativeMarking,
        questionCount: item.questionCount,
        durationMinutes: item.durationMinutes,
        subTopicId: item.subTopicId,
        subTopic: item.subTopic,
        isArchived: false,
      });
      insertedMap[item.slugKey] = id;
    }
    return insertedMap;
  },
});

/**
 * Rebuilds the single `globalCatalogSummary` document after batch-seeding sets.
 */
export const rebuildCatalogSummary = mutation({
  args: { adminSecret: v.string() },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      throw new Error("Unauthorized");
    }
    return await rebuildGlobalCatalogSummary(ctx);
  },
});
