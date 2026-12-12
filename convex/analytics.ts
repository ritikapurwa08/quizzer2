import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireUser } from "./lib/permissions";

/**
 * All analytics are computed at read-time rather than pre-aggregated —
 * appropriate for the expected Phase 1 volume (5-10 users). See SRD
 * Section 12 / 20 for when to revisit this.
 *
 * N+1 fix: testSet/topic/subject lookups are cached in local Maps so each
 * entity is fetched at most once per query invocation.
 */
/**
 * Checks if a stored answer was actually attempted by the user.
 * Quizzer allows submitting tests with unanswered/skipped questions.
 */
function isAnswerAttempted(answer?: { selected?: string | string[] | null } | null): boolean {
  if (!answer) return false;
  const { selected } = answer;
  if (selected === undefined || selected === null || selected === "") return false;
  if (Array.isArray(selected) && selected.length === 0) return false;
  return true;
}

/**
 * Read-time analytics computation with N+1 caching.
 * Audited for accurate answered vs unanswered question semantics and local calendar date alignment.
 */
/**
 * Ultra-lightweight 1-doc reader for /dashboard KPI strip (questionsSolved, accuracy, bookmarks, streak).
 * Reads a single materialized `dashboardStats` row (~150 bytes) instead of scanning all attempts/topics.
 */
export const dashboardSummary = query({
  args: {},
  handler: async (ctx) => {
    let user;
    try {
      user = await requireUser(ctx);
    } catch {
      return {
        questionsSolved: 0,
        overallAccuracy: 0,
        bookmarkCount: 0,
        wrongQuestionCount: 0,
        currentStreak: 0,
        bestStreak: 0,
        testsAttempted: 0,
      };
    }

    const cached = await ctx.db
      .query("dashboardStats")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique();

    if (cached) {
      return {
        questionsSolved: cached.questionsSolved,
        overallAccuracy: cached.overallAccuracy,
        bookmarkCount: cached.bookmarkCount,
        wrongQuestionCount: cached.wrongQuestionCount,
        currentStreak: cached.currentStreak,
        bestStreak: cached.bestStreak,
        testsAttempted: cached.testsAttempted,
      };
    }

    return {
      questionsSolved: 0,
      overallAccuracy: 0,
      bookmarkCount: 0,
      wrongQuestionCount: 0,
      currentStreak: 0,
      bestStreak: 0,
      testsAttempted: 0,
    };
  },
});

export const dashboardStats = query({
  args: {
    rangeDays: v.optional(v.number()),
    timezoneOffset: v.optional(v.number()), // Client offset in minutes (default -330 for IST)
  },
  handler: async (ctx, args) => {
    let user;
    try {
      user = await requireUser(ctx);
    } catch {
      return {
        currentStreak: 0,
        bestStreak: 0,
        testsAttempted: 0,
        questionsSolved: 0,
        overallAccuracy: 0,
        bookmarkCount: 0,
        wrongQuestionCount: 0,
        dailyProgress: [],
        hourlyActivity: Array.from({ length: 24 }, (_, h) => {
          let label = "12 AM";
          if (h === 0) label = "12 AM";
          else if (h < 12) label = `${h} AM`;
          else if (h === 12) label = "12 PM";
          else label = `${h - 12} PM`;
          return {
            hour: h,
            hourLabel: label,
            correct: 0,
            incorrect: 0,
            total: 0,
            tests: 0,
          };
        }),
        subjectBreakdown: [],
        weakSubjects: [],
        subjectAccuracy: [],
        answerBreakdown: {
          correct: 0,
          incorrect: 0,
          unanswered: 0,
          totalQuestions: 0,
          answeredCount: 0,
          accuracy: 0,
        },
        recentAttempts: [],
        insights: {
          strongestSubject: null,
          weakestSubject: null,
          activeDays: 0,
          totalPeriodQuestions: 0,
          totalPeriodTests: 0,
        },
      };
    }

    // Always compute live stats from indexed user tables (prevents stale snapshot drift)

    const attempts = await ctx.db
      .query("attempts")
      .withIndex("by_user_status", (q) => q.eq("userId", user._id).eq("status", "submitted"))
      .order("desc")
      .take(300);

    const testsAttempted = attempts.length;
    let totalCorrect = 0;
    let totalIncorrect = 0;
    let totalAnswered = 0;
    let totalQuestionSlots = 0;

    for (const attempt of attempts) {
      totalQuestionSlots += attempt.totalQuestions;
      for (const answer of attempt.answers) {
        if (isAnswerAttempted(answer)) {
          totalAnswered += 1;
          if (answer.isCorrect) {
            totalCorrect += 1;
          } else {
            totalIncorrect += 1;
          }
        }
      }
    }

    const totalUnanswered = Math.max(0, totalQuestionSlots - totalAnswered);
    const overallAccuracy = totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0;

    const attemptedSetIds = Array.from(new Set(attempts.map((a) => a.testSetId)));
    const [bookmarks, wrongQuestions, allSubjects, attemptedTestSets] = await Promise.all([
      ctx.db
        .query("bookmarks")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .take(500),
      ctx.db
        .query("wrongQuestions")
        .withIndex("by_user_resolved", (q) => q.eq("userId", user._id).eq("resolved", false))
        .take(500),
      ctx.db.query("subjects").collect(),
      Promise.all(
        attemptedSetIds.map((id) =>
          Promise.resolve(ctx.db.get(id)).catch(() => null) as Promise<Doc<"testSets"> | null>
        )
      ),
    ]);

    const uniqueTopicIds = Array.from(
      new Set(attemptedTestSets.filter((ts): ts is Doc<"testSets"> => Boolean(ts)).map((ts) => ts.topicId))
    );
    const allTopics = (
      await Promise.all(
        uniqueTopicIds.map((id) => Promise.resolve(ctx.db.get(id)).catch(() => null) as Promise<Doc<"topics"> | null>)
      )
    ).filter((t): t is Doc<"topics"> => Boolean(t));

    allSubjects.sort((a, b) => a.order - b.order);

    // Build O(1) in-memory catalog maps to eliminate all N+1 DB reads
    const testSetMap = new Map<string, { topicId: string; name: string; questionCount: number }>();
    for (const ts of attemptedTestSets) {
      if (ts) {
        testSetMap.set(ts._id as string, { topicId: ts.topicId as string, name: ts.name, questionCount: ts.questionCount ?? 0 });
      }
    }

    const topicMap = new Map<string, { subjectId: string; name: string }>();
    const topicToSubject = new Map<string, string>();
    for (const t of allTopics) {
      topicMap.set(t._id as string, { subjectId: t.subjectId as string, name: t.name });
      topicToSubject.set(t._id as string, t.subjectId as string);
    }

    const subjectMap = new Map<string, { name: string; nameHindi?: string }>();
    for (const s of allSubjects) {
      subjectMap.set(s._id as string, { name: s.name, nameHindi: s.nameHindi });
    }

    // ── Date range configuration ───────────────────────────────────────────
    const rangeDays = args.rangeDays ?? 30;
    // Default to IST (UTC+5:30 is -330 minutes) if not supplied
    const tzOffsetMinutes = typeof args.timezoneOffset === "number" ? args.timezoneOffset : -330;
    const tzOffsetMs = tzOffsetMinutes * 60 * 1000;

    // Helper: convert UTC epoch ms to local YYYY-MM-DD
    function toLocalDayString(epochMs: number): string {
      const localMs = epochMs - tzOffsetMs;
      return new Date(localMs).toISOString().slice(0, 10);
    }

    // Maps: day → { count: total questions answered, tests: test count, correct, incorrect, unanswered }
    const dailyMap = new Map<string, { count: number; tests: number; correct: number; incorrect: number; unanswered: number }>();
    // Maps: day → subjectId → count
    const dailyBySubject = new Map<string, Map<string, number>>();

    // ── Subject stats ──────────────────────────────────────────────────────
    const subjectStats = new Map<
      string,
      { id: string; correct: number; total: number; name: string; nameHindi?: string }
    >();

    for (const attempt of attempts) {
      const testSetId = attempt.testSetId as string;
      const testSet = testSetMap.get(testSetId);
      const topic = testSet ? topicMap.get(testSet.topicId) : undefined;
      const subject = topic ? subjectMap.get(topic.subjectId) : undefined;

      let attemptAnsweredCount = 0;
      let attemptCorrectCount = 0;
      let attemptIncorrectCount = 0;
      for (const answer of attempt.answers) {
        if (isAnswerAttempted(answer)) {
          attemptAnsweredCount += 1;
          if (answer.isCorrect) {
            attemptCorrectCount += 1;
          } else {
            attemptIncorrectCount += 1;
          }
        }
      }

      // Accumulate subject stats — only counting genuinely attempted questions
      if (topic && subject) {
        const ss = subjectStats.get(topic.subjectId) ?? {
          id: topic.subjectId,
          correct: 0,
          total: 0,
          name: subject.name,
          nameHindi: subject.nameHindi,
        };
        ss.total += attemptAnsweredCount;
        ss.correct += attemptCorrectCount;
        subjectStats.set(topic.subjectId, ss);
      }

      // Accumulate daily progress for every attempt (never drop valid user test history!)
      const attemptTimestamp = attempt.submittedAt ?? attempt.completedAt;
      if (!attemptTimestamp) continue;
      const day = toLocalDayString(attemptTimestamp);
      const attemptUnansweredCount = Math.max(0, attempt.totalQuestions - attemptAnsweredCount);

      const existing = dailyMap.get(day) ?? { count: 0, tests: 0, correct: 0, incorrect: 0, unanswered: 0 };
      dailyMap.set(day, {
        count: existing.count + attemptAnsweredCount,
        tests: existing.tests + 1,
        correct: existing.correct + attemptCorrectCount,
        incorrect: existing.incorrect + attemptIncorrectCount,
        unanswered: existing.unanswered + attemptUnansweredCount,
      });

      // Per-subject daily breakdown for chart filtering
      if (topic && subject) {
        if (!dailyBySubject.has(day)) dailyBySubject.set(day, new Map());
        const daySubjectMap = dailyBySubject.get(day)!;
        daySubjectMap.set(topic.subjectId, (daySubjectMap.get(topic.subjectId) ?? 0) + attemptAnsweredCount);
      }
    }

    // ── Build dailyProgress array for the requested range ───────────────────
    const nowLocalMs = Date.now() - tzOffsetMs;
    const today = new Date(nowLocalMs);
    const allDays: {
      day: string;
      count: number;
      tests: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      bySubject: Record<string, number>;
    }[] = [];

    let totalPeriodQuestions = 0;
    let totalPeriodTests = 0;
    let activeDays = 0;

    // For "Overall (All Time)" (rangeDays >= 365), calculate the user's earliest attempt
    // so the timeline starts cleanly on their first active day rather than 365 days ago with flat zero!
    let effectiveRangeDays = rangeDays;
    if (rangeDays >= 365) {
      if (attempts.length > 0) {
        let earliestTs = Infinity;
        for (const a of attempts) {
          const ts = a.submittedAt ?? a.completedAt ?? a.startedAt;
          if (ts && ts < earliestTs) earliestTs = ts;
        }
        if (earliestTs !== Infinity) {
          const daysSinceEarliest = Math.ceil((Date.now() - earliestTs) / 86400000) + 1;
          effectiveRangeDays = Math.max(7, Math.min(rangeDays, daysSinceEarliest));
        } else {
          effectiveRangeDays = 7;
        }
      } else {
        effectiveRangeDays = 7;
      }
    }

    for (let i = effectiveRangeDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      const day = d.toISOString().slice(0, 10);
      const entry = dailyMap.get(day) ?? { count: 0, tests: 0, correct: 0, incorrect: 0, unanswered: 0 };
      const bySubjectRaw = dailyBySubject.get(day) ?? new Map<string, number>();

      if (entry.count > 0 || entry.tests > 0) {
        activeDays += 1;
      }
      totalPeriodQuestions += entry.count;
      totalPeriodTests += entry.tests;

      allDays.push({
        day,
        count: entry.count,
        tests: entry.tests,
        correct: entry.correct ?? 0,
        incorrect: entry.incorrect ?? 0,
        unanswered: entry.unanswered ?? 0,
        bySubject: Object.fromEntries(bySubjectRaw),
      });
    }

    const validDaysSet = new Set(allDays.map((d) => d.day));

    // Calculate period-specific accuracy, questions, and answers strictly for the selected range
    let periodCorrect = 0;
    let periodIncorrect = 0;
    let periodAnswered = 0;
    let periodQuestionSlots = 0;
    let periodTests = 0;

    for (const attempt of attempts) {
      const attemptTimestamp = attempt.submittedAt ?? attempt.completedAt;
      if (!attemptTimestamp) continue;
      const attemptDay = toLocalDayString(attemptTimestamp);
      if (!validDaysSet.has(attemptDay)) continue;

      periodTests += 1;
      periodQuestionSlots += attempt.totalQuestions;
      for (const answer of attempt.answers) {
        if (isAnswerAttempted(answer)) {
          periodAnswered += 1;
          if (answer.isCorrect) {
            periodCorrect += 1;
          } else {
            periodIncorrect += 1;
          }
        }
      }
    }

    const periodUnanswered = Math.max(0, periodQuestionSlots - periodAnswered);
    const periodAccuracy = periodAnswered > 0 ? (periodCorrect / periodAnswered) * 100 : 0;

    // ── Pool counts (derived from attempted test sets) ────────────────────────
    const subjectAvailableQuestions = new Map<string, number>();
    for (const ts of attemptedTestSets) {
      if (ts) {
        const subId = topicToSubject.get(ts.topicId as string);
        if (subId) {
          subjectAvailableQuestions.set(
            subId,
            (subjectAvailableQuestions.get(subId) ?? 0) + (ts.questionCount ?? 0)
          );
        }
      }
    }

    // ── Ranked Subject Accuracy list with Attempted & Remaining counts ─────
    const subjectAccuracy = allSubjects
      .map((s) => {
        const ss = subjectStats.get(s._id);
        const attempted = ss?.total ?? 0;
        const correct = ss?.correct ?? 0;
        const available = subjectAvailableQuestions.get(s._id) ?? 0;
        const remaining = Math.max(0, available - attempted);
        const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

        return {
          id: s._id,
          name: s.name,
          nameHindi: s.nameHindi || s.name,
          accuracy,
          correct,
          attempted,
          total: attempted,
          totalAvailable: available,
          remaining,
        };
      })
      .sort((a, b) => {
        if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
        if (b.attempted !== a.attempted) return b.attempted - a.attempted;
        return a.name.localeCompare(b.name);
      });

    // Weakest subjects (lowest accuracy first)
    const weakSubjects = [...subjectAccuracy]
      .filter((s) => s.attempted > 0)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 5);

    // Strongest subject (highest accuracy)
    const strongestSubject =
      subjectAccuracy.filter((s) => s.attempted > 0).sort((a, b) => b.accuracy - a.accuracy)[0] ?? null;

    // Weakest subject
    const weakestSubject =
      subjectAccuracy.filter((s) => s.attempted > 0).sort((a, b) => a.accuracy - b.accuracy)[0] ?? null;

    // ── Hourly Activity breakdown for the selected range (0 to 23 hours) ──
    const hourlyMap = Array.from({ length: 24 }, (_, h) => {
      let label = "12 AM";
      if (h === 0) label = "12 AM";
      else if (h < 12) label = `${h} AM`;
      else if (h === 12) label = "12 PM";
      else label = `${h - 12} PM`;
      return {
        hour: h,
        hourLabel: label,
        correct: 0,
        incorrect: 0,
        total: 0,
        tests: 0,
      };
    });

    for (const attempt of attempts) {
      const attemptTimestamp = attempt.submittedAt ?? attempt.completedAt;
      if (!attemptTimestamp) continue;
      const attemptDay = toLocalDayString(attemptTimestamp);
      if (!validDaysSet.has(attemptDay)) continue;

      const attemptLocalMs = attemptTimestamp - tzOffsetMs;
      const localDate = new Date(attemptLocalMs);
      const hour = localDate.getUTCHours();
      if (hour >= 0 && hour < 24) {
        hourlyMap[hour].tests += 1;
        for (const answer of attempt.answers) {
          if (isAnswerAttempted(answer)) {
            hourlyMap[hour].total += 1;
            if (answer.isCorrect) {
              hourlyMap[hour].correct += 1;
            } else {
              hourlyMap[hour].incorrect += 1;
            }
          }
        }
      }
    }

    // ── All Subjects Diagnostic Breakdown ──────────────────────────────────
    const subjectBreakdown = allSubjects.map((s) => {
      const ss = subjectStats.get(s._id);
      const total = ss?.total ?? 0;
      const correct = ss?.correct ?? 0;
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
      let status: "unattempted" | "weak" | "moderate" | "strong" = "unattempted";
      if (total > 0) {
        if (accuracy < 60) status = "weak";
        else if (accuracy < 80) status = "moderate";
        else status = "strong";
      }
      return {
        subjectId: s._id,
        name: s.name,
        nameHindi: s.nameHindi,
        order: s.order,
        totalQuestionsAttempted: total,
        correctQuestions: correct,
        accuracy,
        isAttempted: total > 0,
        status,
      };
    });

    // ── Recent Test Attempts (Latest 10) ───────────────────────────────────
    // Sort submitted attempts descending by submittedAt, take 10, then sort ascending
    // so chronological flow displays older -> newest from left to right on the bar chart.
    const sortedSubmitted = [...attempts]
      .filter((a) => typeof (a.submittedAt ?? a.completedAt) === "number")
      .sort((a, b) => ((b.submittedAt ?? b.completedAt) ?? 0) - ((a.submittedAt ?? a.completedAt) ?? 0))
      .slice(0, 10);

    const recentAttempts = sortedSubmitted.reverse().map((a) => {
      const ts = testSetMap.get(a.testSetId as string);
      const testSetName = ts?.name ?? "अभ्यास सेट";
      const maxScore = a.totalQuestions * 2;
      const rawScore = a.score ?? 0;
      const scorePercent = maxScore > 0 ? Math.round((rawScore / maxScore) * 100) : 0;

      let correct = 0;
      let incorrect = 0;
      for (const ans of a.answers) {
        if (isAnswerAttempted(ans)) {
          if (ans.isCorrect) correct += 1;
          else incorrect += 1;
        }
      }
      const unanswered = Math.max(0, a.totalQuestions - (correct + incorrect));

      return {
        attemptId: a._id,
        testSetId: a.testSetId,
        testSetName,
        score: rawScore,
        maxScore,
        scorePercent: Math.max(0, Math.min(100, scorePercent)),
        totalQuestions: a.totalQuestions,
        correctCount: correct,
        incorrectCount: incorrect,
        unansweredCount: unanswered,
        submittedAt: a.submittedAt ?? a.completedAt ?? 0,
      };
    });

    // Use range-specific metrics if rangeDays is passed, otherwise lifetime
    const activeTestsCount = args.rangeDays !== undefined ? periodTests : testsAttempted;
    const activeQuestionsCount = args.rangeDays !== undefined ? periodAnswered : totalAnswered;
    const activeAccuracy = args.rangeDays !== undefined ? periodAccuracy : overallAccuracy;
    const activeCorrect = args.rangeDays !== undefined ? periodCorrect : totalCorrect;
    const activeIncorrect = args.rangeDays !== undefined ? periodIncorrect : totalIncorrect;
    const activeUnanswered = args.rangeDays !== undefined ? periodUnanswered : totalUnanswered;
    const activeTotalQuestions = args.rangeDays !== undefined ? periodQuestionSlots : totalQuestionSlots;

    // ── Real Streak & Best Streak Calculation ───────────────────────────────
    const activeDatesList: string[] = [];
    for (const [dayStr, dayData] of dailyMap.entries()) {
      if (dayData.tests > 0 || dayData.count > 0) {
        activeDatesList.push(dayStr);
      }
    }
    activeDatesList.sort(); // ascending "YYYY-MM-DD"

    const activeDatesSet = new Set(activeDatesList);

    // Calculate current active streak
    const todayLocalStr = toLocalDayString(Date.now());
    const yesterdayDate = new Date(nowLocalMs);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterdayLocalStr = yesterdayDate.toISOString().slice(0, 10);

    let currentStreak = 0;
    let checkDate = new Date(nowLocalMs);

    if (!activeDatesSet.has(todayLocalStr)) {
      if (activeDatesSet.has(yesterdayLocalStr)) {
        // Today not attempted yet, but yesterday was — streak is preserved!
        checkDate = yesterdayDate;
      }
    }

    if (activeDatesSet.has(todayLocalStr) || activeDatesSet.has(yesterdayLocalStr)) {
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

    // Calculate best (longest) streak across user lifetime
    let bestStreak = 0;
    if (activeDatesList.length > 0) {
      let streakCounter = 1;
      bestStreak = 1;

      for (let i = 1; i < activeDatesList.length; i++) {
        const prev = new Date(activeDatesList[i - 1] + "T00:00:00Z");
        const curr = new Date(activeDatesList[i] + "T00:00:00Z");
        const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);

        if (diffDays === 1) {
          streakCounter += 1;
          if (streakCounter > bestStreak) bestStreak = streakCounter;
        } else if (diffDays > 1) {
          streakCounter = 1;
        }
      }
      bestStreak = Math.max(bestStreak, currentStreak);
    }

    return {
      currentStreak,
      bestStreak,
      testsAttempted: activeTestsCount,
      questionsSolved: activeQuestionsCount,
      overallAccuracy: Math.round(activeAccuracy * 10) / 10,
      lifetimeAccuracy: Math.round(overallAccuracy * 10) / 10,
      lifetimeTestsAttempted: testsAttempted,
      lifetimeQuestionsSolved: totalAnswered,
      bookmarkCount: bookmarks.length,
      wrongQuestionCount: wrongQuestions.length,
      dailyProgress: allDays,
      hourlyActivity: hourlyMap,
      subjectBreakdown,
      weakSubjects,
      subjectAccuracy,
      answerBreakdown: {
        correct: activeCorrect,
        incorrect: activeIncorrect,
        unanswered: activeUnanswered,
        totalQuestions: activeTotalQuestions,
        answeredCount: activeQuestionsCount,
        accuracy: Math.round(activeAccuracy * 10) / 10,
      },
      recentAttempts,
      insights: {
        strongestSubject: strongestSubject
          ? {
              name: strongestSubject.name,
              nameHindi: strongestSubject.nameHindi,
              accuracy: strongestSubject.accuracy,
            }
          : null,
        weakestSubject: weakestSubject
          ? {
              name: weakestSubject.name,
              nameHindi: weakestSubject.nameHindi,
              accuracy: weakestSubject.accuracy,
            }
          : null,
        activeDays,
        totalPeriodQuestions,
        totalPeriodTests,
      },
    };
  },
});

export const getAnalyticsSnapshot = query({
  args: {},
  handler: async (ctx) => {
    let user;
    try {
      user = await requireUser(ctx);
    } catch {
      return null;
    }
    return await ctx.db
      .query("analyticsSnapshots")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .first();
  },
});
