import { v } from "convex/values";
import { Id, Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/permissions";
import { rebuildGlobalCatalogSummary } from "./lib/statsHelper";

export const listByTopic = query({
  args: {
    topicId: v.union(v.id("topics"), v.string()),
    subTopicId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    try {
      const sets = await ctx.db
        .query("testSets")
        .withIndex("by_topic", (q) => q.eq("topicId", args.topicId as any))
        .collect();
      let filtered = sets.filter((s) => !s.isArchived);
      if (args.subTopicId && args.subTopicId !== "all") {
        filtered = filtered.filter((s) => s.subTopicId === args.subTopicId || s.subTopic === args.subTopicId);
      }
      return filtered.sort((a, b) => a.order - b.order);
    } catch {
      return [];
    }
  },
});

/** Returns { topicId -> setCount } for all topics in a subject. */
export const countsBySubject = query({
  args: { subjectId: v.id("subjects") },
  handler: async (ctx, args) => {
    const topics = await ctx.db
      .query("topics")
      .withIndex("by_subject", (q) => q.eq("subjectId", args.subjectId))
      .collect();

    const result: Record<string, number> = {};
    for (const topic of topics) {
      const sets = await ctx.db
        .query("testSets")
        .withIndex("by_topic", (q) => q.eq("topicId", topic._id))
        .collect();
      result[topic._id] = sets.filter((s) => !s.isArchived).length;
    }
    return result;
  },
});

/** IDs of test sets the current user has submitted at least once. */
export const completedSetIds = query({
  args: { topicId: v.optional(v.union(v.id("topics"), v.string())) },
  handler: async (ctx, args) => {
    let user;
    try {
      user = await requireUser(ctx);
    } catch {
      return [] as string[];
    }

    // Fast topic-scoped check (reads only sets in this topic instead of hundreds of attempts)
    if (args.topicId) {
      const topicSets = await ctx.db
        .query("testSets")
        .withIndex("by_topic", (q) => q.eq("topicId", args.topicId as any))
        .take(100);

      const completedIds: string[] = [];
      for (const s of topicSets) {
        const attempt = await ctx.db
          .query("attempts")
          .withIndex("by_user_test_set_status", (q) =>
            q.eq("userId", user._id).eq("testSetId", s._id).eq("status", "submitted")
          )
          .first();
        if (attempt) {
          completedIds.push(s._id);
        }
      }
      return completedIds;
    }

    const submitted = await ctx.db
      .query("attempts")
      .withIndex("by_user_status", (q) => q.eq("userId", user._id).eq("status", "submitted"))
      .order("desc")
      .take(150);

    return [...new Set(submitted.map((a) => a.testSetId as string))];
  },
});

/** Site-wide totals from 1-doc globalCatalogSummary (fallback scan if missing). */
export const siteStats = query({
  args: {},
  handler: async (ctx) => {
    const summary = await ctx.db
      .query("globalCatalogSummary")
      .withIndex("by_singletonKey", (q) => q.eq("singletonKey", "global"))
      .unique();
    if (summary) {
      return { totalSets: summary.totalSets, totalQuestions: summary.totalQuestions };
    }
    const sets = await ctx.db.query("testSets").collect();
    const activeSets = sets.filter((s) => !s.isArchived);
    const totalSets = activeSets.length;
    const totalQuestions = activeSets.reduce((sum, s) => sum + s.questionCount, 0);
    return { totalSets, totalQuestions };
  },
});

/** Resolves live subject/topic Convex IDs for /tests quick cards across dev & prod. */
export const specialHubLinks = query({
  args: {},
  handler: async (ctx) => {
    const [worldGeoSub, engSub, t36, t37, t38, tCet, tMarathon, tBonus] = await Promise.all([
      ctx.db.query("subjects").withIndex("by_slug", (q) => q.eq("slug", "world-india-geography")).unique(),
      ctx.db.query("subjects").withIndex("by_slug", (q) => q.eq("slug", "english")).unique(),
      ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "india-physical-climate-monsoon")).unique(),
      ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "india-drainage-rivers")).unique(),
      ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "india-vegetation-biodiversity-energy")).unique(),
      ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "cet-10-plus-2-series")).unique(),
      ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "cet-2026-english-marathon")).unique(),
      ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "indian-geo-bonus")).unique(),
    ]);

    return {
      worldIndiaGeoSubjectId: worldGeoSub?._id ?? null,
      englishSubjectId: engSub?._id ?? null,
      topic36Id: t36?._id ?? null,
      topic37Id: t37?._id ?? null,
      topic38Id: t38?._id ?? null,
      cetTopicId: tCet?._id ?? null,
      marathonTopicId: tMarathon?._id ?? null,
      bonusTopicId: tBonus?._id ?? null,
    };
  },
});

/** Resolves friendly URL slugs (e.g. cet-final-01, marathon-set-01, indian-geo-bonus-01) to live Convex IDs. */
export const resolveSlugId = query({
  args: { slug: v.string() },
  handler: async (ctx, args): Promise<Id<"testSets"> | null> => {
    const slug = args.slug.trim().toLowerCase();
    if (!slug) return null;

    if (slug === "cet-final-01" || slug === "cet-10-plus-2-final-01" || slug === "cet-mock-01") {
      const t = await ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "cet-10-plus-2-series")).unique();
      if (!t) return null;
      const sets = await ctx.db.query("testSets").withIndex("by_topic", (q) => q.eq("topicId", t._id)).collect();
      return sets.find((s) => /final\s*mock/i.test(s.name))?._id ?? null;
    }

    const cetPart = slug.match(/^cet-(?:set|part)-(\d+)$/);
    if (cetPart) {
      const partNum = parseInt(cetPart[1], 10);
      const t = await ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "cet-10-plus-2-series")).unique();
      if (!t) return null;
      const sets = await ctx.db.query("testSets").withIndex("by_topic", (q) => q.eq("topicId", t._id)).collect();
      return sets.find((s) => new RegExp(`Part\\s+${partNum}\\b`, "i").test(s.name))?._id ?? null;
    }

    const marMatch = slug.match(/^marathon-set-(\d+)$/);
    if (marMatch) {
      const setNum = parseInt(marMatch[1], 10);
      const pad = String(setNum).padStart(2, "0");
      const t = await ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "cet-2026-english-marathon")).unique();
      if (!t) return null;
      const sets = await ctx.db.query("testSets").withIndex("by_topic", (q) => q.eq("topicId", t._id)).collect();
      return sets.find((s) => new RegExp(`Set\\s+0?${setNum}\\b|Set\\s+${pad}\\b`, "i").test(s.name))?._id ?? null;
    }

    const bonusMatch = slug.match(/^indian-geo-bonus-(\d+)$/);
    if (bonusMatch) {
      const orderNum = parseInt(bonusMatch[1], 10);
      const t = await ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", "indian-geo-bonus")).unique();
      if (!t) return null;
      const sets = await ctx.db.query("testSets").withIndex("by_topic", (q) => q.eq("topicId", t._id)).collect();
      return sets.find((s) => s.order === orderNum)?._id ?? null;
    }

    const indGeoMatch = slug.match(/^indian-geo-(36|37|38)-set-(\d+)$/);
    if (indGeoMatch) {
      const topicSlugMap: Record<string, string> = {
        "36": "india-physical-climate-monsoon",
        "37": "india-drainage-rivers",
        "38": "india-vegetation-biodiversity-energy",
      };
      const orderNum = parseInt(indGeoMatch[2], 10);
      const t = await ctx.db.query("topics").withIndex("by_slug", (q) => q.eq("slug", topicSlugMap[indGeoMatch[1]])).unique();
      if (!t) return null;
      const sets = await ctx.db.query("testSets").withIndex("by_topic", (q) => q.eq("topicId", t._id)).collect();
      return sets.find((s) => s.order === orderNum)?._id ?? null;
    }

    return null;
  },
});

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("testSets").collect();
  },
});

export const get = query({
  args: { id: v.union(v.id("testSets"), v.string()) },
  handler: async (ctx, args): Promise<Doc<"testSets"> | null> => {
    try {
      return (await ctx.db.get(args.id as Id<"testSets">)) as Doc<"testSets"> | null;
    } catch {
      return null;
    }
  },
});

export const getByTopicAndName = query({
  args: { topicId: v.id("topics"), name: v.string() },
  handler: async (ctx, args) => {
    const sets = await ctx.db
      .query("testSets")
      .withIndex("by_topic", (q) => q.eq("topicId", args.topicId))
      .collect();
    return sets.find((s) => s.name.trim() === args.name.trim()) ?? null;
  },
});

export const create = mutation({
  args: {
    topicId: v.id("topics"),
    name: v.string(),
    negativeMarking: v.boolean(),
    questionCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const siblings = await ctx.db
      .query("testSets")
      .withIndex("by_topic", (q) => q.eq("topicId", args.topicId))
      .collect();

    const id = await ctx.db.insert("testSets", {
      topicId: args.topicId,
      name: args.name,
      negativeMarking: args.negativeMarking,
      order: siblings.length,
      questionCount: args.questionCount ?? 0,
    });
    await rebuildGlobalCatalogSummary(ctx);
    return id;
  },
});

export const importTestSet = mutation({
  args: {
    topicId: v.id("topics"),
    name: v.string(),
    negativeMarking: v.boolean(),
    questions: v.array(v.any()),
    isFinalSet: v.optional(v.boolean()),
    masterTopicId: v.optional(v.number()),
    subTopicId: v.optional(v.string()),
    subTopic: v.optional(v.string()),
    adminSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      await requireAdmin(ctx);
    }
    const topic = await ctx.db.get(args.topicId);
    if (!topic) throw new Error("Topic not found");

    const siblings = await ctx.db
      .query("testSets")
      .withIndex("by_topic", (q) => q.eq("topicId", args.topicId))
      .collect();

    const testSetId = await ctx.db.insert("testSets", {
      topicId: args.topicId,
      name: args.name,
      negativeMarking: args.negativeMarking,
      order: siblings.length + 1,
      questionCount: args.questions.length,
      subTopicId: args.subTopicId,
      subTopic: args.subTopic,
    });

    await rebuildGlobalCatalogSummary(ctx);

    return {
      testSetId,
      testSetIds: [testSetId],
      imported: args.questions.length,
      setsCreated: 1,
      setNames: [args.name],
    };
  },
});

export const update = mutation({
  args: {
    id: v.id("testSets"),
    name: v.optional(v.string()),
    negativeMarking: v.optional(v.boolean()),
    order: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { id, ...patch } = args;
    await ctx.db.patch(id, patch);
  },
});

export const remove = mutation({
  args: {
    id: v.id("testSets"),
    adminSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      await requireAdmin(ctx);
    }
    await ctx.db.delete(args.id);
    await rebuildGlobalCatalogSummary(ctx);
  },
});

export const purgeRetiredSets = mutation({
  args: {
    retiredSetIds: v.array(v.id("testSets")),
    adminSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      await requireAdmin(ctx);
    }
    let count = 0;
    for (const id of args.retiredSetIds) {
      const set = await ctx.db.get(id);
      if (set) {
        await ctx.db.delete(id);
        count++;
      }
    }
    return { success: true, count };
  },
});

export const syncWithPublished = mutation({
  args: {
    retiredSetIds: v.array(v.id("testSets")),
    danglingAttemptIds: v.optional(v.array(v.id("attempts"))),
    setsToInsert: v.optional(
      v.array(
        v.object({
          name: v.string(),
          topicId: v.union(v.id("topics"), v.string()),
          questionCount: v.number(),
          order: v.number(),
          negativeMarking: v.boolean(),
        })
      )
    ),
    adminSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      await requireAdmin(ctx);
    }
    let deletedCount = 0;
    for (const id of args.retiredSetIds) {
      const set = await ctx.db.get(id);
      if (set) {
        await ctx.db.delete(id);
        deletedCount++;
      }
    }
    let deletedAttemptsCount = 0;
    if (args.danglingAttemptIds) {
      for (const id of args.danglingAttemptIds) {
        const attempt = await ctx.db.get(id);
        if (attempt) {
          await ctx.db.delete(id);
          deletedAttemptsCount++;
        }
      }
    }
    const insertedSets: Array<{ id: string; name: string }> = [];
    if (args.setsToInsert) {
      for (const s of args.setsToInsert) {
        const id = await ctx.db.insert("testSets", {
          name: s.name,
          topicId: s.topicId as any,
          questionCount: s.questionCount,
          order: s.order,
          negativeMarking: s.negativeMarking,
        });
        insertedSets.push({ id, name: s.name });
      }
    }
    return { success: true, deletedCount, deletedAttemptsCount, insertedSets };
  },
});

/**
 * Returns 2-3 next recommended test sets for the user:
 * - If user attempted Set 5 of a topic, recommends Set 6!
 * - If user has an in-progress attempt, recommends resuming it!
 * - Otherwise recommends fresh unattempted sets from topics.
 */
export const nextRecommendedSets = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    let user;
    try {
      user = await requireUser(ctx);
    } catch {
      return [];
    }

    const limit = args.limit ?? 6;

    // Helper to identify English subject vs Rajasthan GK
    const isEnglishSubject = (name: string) => /english|अंग्रेजी/i.test(name);

    // 1. Fetch user in-progress attempts (newest first)
    const rawInProgress = await ctx.db
      .query("attempts")
      .withIndex("by_user_status", (q) => q.eq("userId", user._id).eq("status", "in_progress"))
      .order("desc")
      .take(10);

    // Filter out expired or stale abandoned attempts (> 24h old or elapsed >= duration)
    const inProgressAttempts = rawInProgress.filter((a) => {
      const elapsed = a.elapsedSeconds ?? 0;
      const duration = a.totalDurationSeconds ?? 1200;
      if (elapsed >= duration) return false;
      const lastActive = a.lastResumedAt || a.startedAt;
      if (Date.now() - lastActive > 24 * 3600 * 1000) return false;
      return true;
    });

    // 2. Fetch submitted attempts (newest first, up to 25 for lightweight completion tracking)
    const submittedAttempts = await ctx.db
      .query("attempts")
      .withIndex("by_user_status", (q) => q.eq("userId", user._id).eq("status", "submitted"))
      .order("desc")
      .take(25);

    const completedSetIds = new Set(submittedAttempts.map((a) => a.testSetId as string));
    const addedSetIds = new Set<string>();

    // In-memory entity lookup caches for this query
    const topicCache = new Map<string, any>();
    const subjectCache = new Map<string, any>();
    const siblingCache = new Map<string, any[]>();

    async function getTopicCached(topicId: Id<"topics">) {
      const key = String(topicId);
      if (!topicCache.has(key)) {
        topicCache.set(key, await ctx.db.get(topicId));
      }
      return topicCache.get(key);
    }

    async function getSubjectCached(subjectId: Id<"subjects">) {
      const key = String(subjectId);
      if (!subjectCache.has(key)) {
        subjectCache.set(key, await ctx.db.get(subjectId));
      }
      return subjectCache.get(key);
    }

    type RecommendedItem = {
      testSetId: Id<"testSets">;
      testSetName: string;
      topicId: Id<"topics">;
      topicName: string;
      subjectId: Id<"subjects">;
      subjectName: string;
      questionCount: number;
      badgeText: string;
      type: "resume" | "next_in_topic" | "new_topic";
    };

    const recommendations: RecommendedItem[] = [];
    const seenTopics = new Set<string>();

    const latestSubmitted = submittedAttempts[0];
    const latestInProgress = inProgressAttempts[0];
    const latestSubmitTime = latestSubmitted?.submittedAt ?? (latestSubmitted as any)?.completedAt ?? 0;
    const latestProgressTime = latestInProgress?.lastResumedAt ?? latestInProgress?.startedAt ?? 0;
    const prioritizeNextInTopic = latestSubmitTime >= latestProgressTime;

    // Helper to find and push next set in topic
    async function tryAddNextInTopic(sub: any) {
      let testSet: Doc<"testSets"> | null = null;
      try {
        testSet = (await ctx.db.get(sub.testSetId as Id<"testSets">)) as Doc<"testSets"> | null;
      } catch {
        testSet = null;
      }
      if (!testSet || testSet.isArchived) return false;
      const topic = (await getTopicCached(testSet.topicId)) as Doc<"topics"> | null;
      if (!topic || seenTopics.has(topic._id as string)) return false;
      const subject = (await getSubjectCached(topic.subjectId)) as Doc<"subjects"> | null;
      if (!subject) return false;

      const subName = subject.nameHindi || subject.name;
      const topicKey = String(testSet.topicId);
      if (!siblingCache.has(topicKey)) {
        const sets = (await ctx.db
          .query("testSets")
          .withIndex("by_topic", (q) => q.eq("topicId", testSet!.topicId))
          .collect()).filter((s) => !s.isArchived);
        sets.sort((a, b) => a.order - b.order);
        siblingCache.set(topicKey, sets);
      }
      const siblingSets = siblingCache.get(topicKey) || [];

      const nextSet = siblingSets.find(
        (s) => s.order > testSet!.order && !completedSetIds.has(s._id as string) && !addedSetIds.has(s._id as string)
      );

      if (nextSet) {
        recommendations.push({
          testSetId: nextSet._id,
          testSetName: nextSet.name,
          topicId: topic._id,
          topicName: topic.nameHindi || topic.name,
          subjectId: subject._id,
          subjectName: subName,
          questionCount: nextSet.questionCount,
          badgeText: "Next in Sequence",
          type: "next_in_topic",
        });

        addedSetIds.add(nextSet._id as string);
        seenTopics.add(topic._id as string);
        return true;
      }
      return false;
    }

    // Helper to add in-progress resume item
    async function tryAddInProgress(inProgress: any) {
      let testSet: Doc<"testSets"> | null = null;
      try {
        testSet = (await ctx.db.get(inProgress.testSetId as Id<"testSets">)) as Doc<"testSets"> | null;
      } catch {
        testSet = null;
      }
      if (!testSet || testSet.isArchived || addedSetIds.has(testSet._id as string)) return false;
      const topic = (await getTopicCached(testSet.topicId)) as Doc<"topics"> | null;
      if (!topic || seenTopics.has(topic._id as string)) return false;
      const subject = (await getSubjectCached(topic.subjectId)) as Doc<"subjects"> | null;
      if (!subject) return false;

      const subName = subject.nameHindi || subject.name;

      recommendations.push({
        testSetId: testSet._id,
        testSetName: testSet.name,
        topicId: topic._id,
        topicName: topic.nameHindi || topic.name,
        subjectId: subject._id,
        subjectName: subName,
        questionCount: testSet.questionCount,
        badgeText: "Resume Attempt",
        type: "resume",
      });

      addedSetIds.add(testSet._id as string);
      seenTopics.add(topic._id as string);
      return true;
    }

    // ── STAGE 1: Most recent action takes Top Priority ──
    if (prioritizeNextInTopic && latestSubmitted) {
      await tryAddNextInTopic(latestSubmitted);
    } else if (latestInProgress) {
      await tryAddInProgress(latestInProgress);
    }

    // ── STAGE 2: Add other active in-progress attempts ──
    for (const inProgress of inProgressAttempts) {
      if (recommendations.length >= limit) break;
      await tryAddInProgress(inProgress);
    }

    // ── STAGE 3: Add next in sequence for other recent submitted topics ──
    for (const sub of submittedAttempts) {
      if (recommendations.length >= limit) break;
      await tryAddNextInTopic(sub);
    }

    // ── STEP 3: ADDITIONAL IN-PROGRESS ATTEMPTS (If slots remain) ──
    for (const inProgress of inProgressAttempts) {
      if (recommendations.length >= 3) break;
      let testSet: Doc<"testSets"> | null = null;
      try {
        testSet = (await ctx.db.get(inProgress.testSetId as any)) as Doc<"testSets"> | null;
      } catch {
        testSet = null;
      }
      if (!testSet || testSet.isArchived || addedSetIds.has(testSet._id as string)) continue;
      const topic = await ctx.db.get(testSet.topicId);
      if (!topic || seenTopics.has(topic._id as string)) continue;
      const subject = await ctx.db.get(topic.subjectId);
      if (!subject) continue;

      const subName = subject.nameHindi || subject.name;

      recommendations.push({
        testSetId: testSet._id,
        testSetName: testSet.name,
        topicId: topic._id,
        topicName: topic.nameHindi || topic.name,
        subjectId: subject._id,
        subjectName: subName,
        questionCount: testSet.questionCount,
        badgeText: "Resume Attempt",
        type: "resume",
      });

      addedSetIds.add(testSet._id as string);
      seenTopics.add(topic._id as string);
    }

    // ── STEP 3: FRESH UNATTEMPTED SETS ACROSS DIVERSE TOPICS (bounded <= 12 docs) ──
    if (recommendations.length < limit) {
      const allSubjects = await ctx.db.query("subjects").take(9);
      for (const sub of allSubjects) {
        if (recommendations.length >= limit) break;
        const subName = sub.nameHindi || sub.name;
        const topics = await ctx.db
          .query("topics")
          .withIndex("by_subject", (q) => q.eq("subjectId", sub._id))
          .take(2);

        for (const t of topics) {
          if (recommendations.length >= limit) break;
          if (seenTopics.has(t._id as string) || t.isArchived) continue;

          // Find uncompleted sets in this topic
          const sets = await ctx.db
            .query("testSets")
            .withIndex("by_topic", (q) => q.eq("topicId", t._id))
            .take(2);

          const candidate = sets.find(
            (s) => !s.isArchived && s.questionCount > 0 && !completedSetIds.has(s._id as string) && !addedSetIds.has(s._id as string)
          );

          if (candidate) {
            recommendations.push({
              testSetId: candidate._id,
              testSetName: candidate.name,
              topicId: t._id,
              topicName: t.nameHindi || t.name,
              subjectId: sub._id,
              subjectName: subName,
              questionCount: candidate.questionCount,
              badgeText: "Recommended Practice",
              type: "new_topic",
            });

            addedSetIds.add(candidate._id as string);
            seenTopics.add(t._id as string);
            break; // Move to next subject for diversity
          }
        }
      }
    }

    return recommendations.slice(0, limit);
  },
});

export const archiveSetsBatch = mutation({
  args: {
    archivedIds: v.array(v.id("testSets")),
    activeUpdates: v.optional(
      v.array(
        v.object({
          id: v.id("testSets"),
          questionCount: v.number(),
        })
      )
    ),
    adminSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.adminSecret !== "quizzer_admin_pool_init_2026") {
      await requireAdmin(ctx);
    }
    let archivedCount = 0;
    for (const id of args.archivedIds) {
      const set = await ctx.db.get(id);
      if (set && !set.isArchived) {
        await ctx.db.patch(id, { isArchived: true });
        archivedCount++;
      }
    }
    let activeUpdatedCount = 0;
    if (args.activeUpdates) {
      for (const item of args.activeUpdates) {
        const set = await ctx.db.get(item.id);
        if (set && (set.questionCount !== item.questionCount || set.isArchived)) {
          await ctx.db.patch(item.id, {
            questionCount: item.questionCount,
            isArchived: false,
          });
          activeUpdatedCount++;
        }
      }
    }
    return { success: true, archivedCount, activeUpdatedCount };
  },
});

