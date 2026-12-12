import { MutationCtx } from "../_generated/server";
import { Id } from "../_generated/dataModel";

const IST_OFFSET_MS = -330 * 60 * 1000;

function isAnswerAttempted(answer?: { selected?: string | string[] | null } | null): boolean {
  if (!answer) return false;
  const { selected } = answer;
  if (selected === undefined || selected === null || selected === "") return false;
  if (Array.isArray(selected) && selected.length === 0) return false;
  return true;
}

function toIstDayString(epochMs: number): string {
  return new Date(epochMs - IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Recomputes and upserts the user's single 1-doc `dashboardStats` summary.
 * Keeps /dashboard reads down to 1 single document (<200 bytes) instead of scanning attempts.
 */
export async function refreshUserDashboardStats(ctx: MutationCtx, userId: Id<"users">) {
  const [attempts, bookmarks, wrongQuestions] = await Promise.all([
    ctx.db
      .query("attempts")
      .withIndex("by_user_status", (q) => q.eq("userId", userId).eq("status", "submitted"))
      .order("desc")
      .take(250),
    ctx.db
      .query("bookmarks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(500),
    ctx.db
      .query("wrongQuestions")
      .withIndex("by_user_resolved", (q) => q.eq("userId", userId).eq("resolved", false))
      .take(500),
  ]);

  let totalAnswered = 0;
  let totalCorrect = 0;
  let totalScore = 0;
  const activeDatesSet = new Set<string>();

  for (const a of attempts) {
    totalScore += a.score ?? 0;
    const ts = a.submittedAt ?? a.completedAt;
    let hasAttemptedInTest = false;
    for (const ans of a.answers) {
      if (isAnswerAttempted(ans)) {
        hasAttemptedInTest = true;
        totalAnswered++;
        if (ans.isCorrect) totalCorrect++;
      }
    }
    if (ts && (hasAttemptedInTest || attempts.length > 0)) {
      activeDatesSet.add(toIstDayString(ts));
    }
  }

  const activeDatesList = Array.from(activeDatesSet).sort();
  const nowLocalMs = Date.now() - IST_OFFSET_MS;
  const todayStr = toIstDayString(Date.now());
  const yesterdayDate = new Date(nowLocalMs);
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
  const yesterdayStr = yesterdayDate.toISOString().slice(0, 10);

  let currentStreak = 0;
  let checkDate = new Date(nowLocalMs);
  if (!activeDatesSet.has(todayStr) && activeDatesSet.has(yesterdayStr)) {
    checkDate = yesterdayDate;
  }
  if (activeDatesSet.has(todayStr) || activeDatesSet.has(yesterdayStr)) {
    while (true) {
      const checkStr = checkDate.toISOString().slice(0, 10);
      if (activeDatesSet.has(checkStr)) {
        currentStreak += 1;
        checkDate.setUTCDate(checkDate.getUTCDate() - 1);
      } else {
        break;
      }
    }
  }

  let bestStreak = 0;
  if (activeDatesList.length > 0) {
    let run = 1;
    bestStreak = 1;
    for (let i = 1; i < activeDatesList.length; i++) {
      const prev = new Date(activeDatesList[i - 1] + "T00:00:00Z");
      const curr = new Date(activeDatesList[i] + "T00:00:00Z");
      const diff = Math.round((curr.getTime() - prev.getTime()) / 86400000);
      if (diff === 1) {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else if (diff > 1) {
        run = 1;
      }
    }
    bestStreak = Math.max(bestStreak, currentStreak);
  }

  const overallAccuracy =
    totalAnswered > 0 ? Math.round(((totalCorrect / totalAnswered) * 100) * 10) / 10 : 0;

  const payload = {
    userId,
    questionsSolved: totalAnswered,
    overallAccuracy,
    bookmarkCount: bookmarks.length,
    wrongQuestionCount: wrongQuestions.length,
    currentStreak,
    bestStreak,
    testsAttempted: attempts.length,
    totalScore: Math.round(totalScore * 100) / 100,
    updatedAt: Date.now(),
  };

  const existing = await ctx.db
    .query("dashboardStats")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();

  if (existing) {
    await ctx.db.patch(existing._id, payload);
  } else {
    await ctx.db.insert("dashboardStats", payload);
  }

  return payload;
}

/**
 * Rebuilds the single globalCatalogSummary singleton document from subjects/topics/testSets.
 * Turns /dashboard and /subjects catalog count queries from 850+ document scans into 1 doc read!
 */
export async function rebuildGlobalCatalogSummary(ctx: MutationCtx) {
  const [subjects, allTopics, allSets] = await Promise.all([
    ctx.db.query("subjects").collect(),
    ctx.db.query("topics").collect(),
    ctx.db.query("testSets").collect(),
  ]);

  const activeSets = allSets.filter((s) => !s.isArchived);
  const setsByTopic = new Map<string, { count: number; questions: number }>();
  for (const s of activeSets) {
    const tid = s.topicId as string;
    const prev = setsByTopic.get(tid) ?? { count: 0, questions: 0 };
    prev.count += 1;
    prev.questions += s.questionCount ?? 0;
    setsByTopic.set(tid, prev);
  }

  const totalSets = activeSets.length;
  const totalQuestions = activeSets.reduce((sum, s) => sum + (s.questionCount ?? 0), 0);

  const subjectBreakdown = subjects
    .sort((a, b) => a.order - b.order)
    .map((sub) => {
      const subTopics = allTopics.filter((t) => t.subjectId === sub._id && !t.isArchived);
      let subSets = 0;
      let subQuestions = 0;
      for (const t of subTopics) {
        const stats = setsByTopic.get(t._id as string);
        if (stats) {
          subSets += stats.count;
          subQuestions += stats.questions;
        }
      }
      return {
        subjectId: sub._id as string,
        subjectSlug: sub.slug,
        subjectName: sub.nameHindi || sub.name,
        totalSets: subSets,
        totalQuestions: subQuestions,
        totalTopics: subTopics.length,
      };
    });

  const payload = {
    singletonKey: "global",
    totalSets,
    totalQuestions,
    totalPublishedQuestions: totalQuestions,
    totalUnusedQuestions: 0,
    subjectBreakdown,
    updatedAt: Date.now(),
  };

  const existing = await ctx.db
    .query("globalCatalogSummary")
    .withIndex("by_singletonKey", (q) => q.eq("singletonKey", "global"))
    .unique();

  if (existing) {
    await ctx.db.patch(existing._id, payload);
  } else {
    await ctx.db.insert("globalCatalogSummary", payload);
  }

  return payload;
}
