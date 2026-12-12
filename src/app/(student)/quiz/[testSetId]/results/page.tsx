"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../../../convex/_generated/api";
import { Id } from "../../../../../../convex/_generated/dataModel";
import { QuestionShellSkeleton } from "@/components/quiz";
import { QuestionReviewFilter, type ReviewFilter } from "@/components/quiz/QuestionReviewFilter";
import { PrintableAssessmentReport } from "@/components/quiz/pdf/PrintableAssessmentReport";
import {
  ScoreSummaryCard,
  ReviewQuestionList,
  PdfReportErrorBoundary,
  getSuggestedPdfFileName,
} from "@/components/quiz/results";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatScore } from "@/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { ArrowLeft } from "lucide-react";
import { MARATHON_SLUG_MAP } from "@/lib/marathonSlugMap";
import { INDIAN_GEO_SLUG_MAP } from "@/lib/indianGeoSlugMap";

export default function ResultsPage() {
  const router = useRouter();
  const params = useParams<{ testSetId: string }>();
  const rawId = Array.isArray(params?.testSetId) ? params.testSetId[0] : params?.testSetId;
  const isFriendlySlug = Boolean(rawId && /^(cet-|marathon-set-|indian-geo-)/i.test(rawId));
  const resolvedRemoteSlug = useQuery(
    api.testSets.resolveSlugId,
    isFriendlySlug && rawId ? { slug: rawId } : "skip"
  );
  const mappedId = resolvedRemoteSlug ?? (rawId ? MARATHON_SLUG_MAP[rawId] || INDIAN_GEO_SLUG_MAP[rawId] : undefined);
  const canonicalRawId = mappedId || rawId;
  const id = (canonicalRawId || "") as Id<"testSets">;

  // ── Local state — declared first so localSetMeta can inform queries ──
  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [localSetQuestions, setLocalSetQuestions] = useState<any[]>([]);
  const [localSetMeta, setLocalSetMeta] = useState<any>(null);
  const [localResultData, setLocalResultData] = useState<any>(null);
  const [isLoadingLocalQuestions, setIsLoadingLocalQuestions] = useState<boolean>(true);
  const [isDiscarding, setIsDiscarding] = useState<boolean>(false);
  const { showToast } = useToast();

  // ── Data queries — guarded with "skip" when id is not yet available ──
  const remoteData = useQuery(
    api.attempts.latestSubmittedForTestSet,
    id ? { testSetId: id } : "skip"
  );
  const toggleBookmark = useMutation(api.bookmarks.toggle);
  const removeZeroScoreAttempts = useMutation(api.attempts.removeZeroScoreAttempts);
  const currentSet = useQuery(api.testSets.get, id ? { id } : "skip");

  useEffect(() => {
    if (!id || typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(`quiz_local_result_${String(id)}`);
      if (raw) {
        setLocalResultData(JSON.parse(raw));
      } else {
        setLocalResultData(null);
      }
    } catch {
      setLocalResultData(null);
    }
  }, [id]);

  const data = remoteData?.attempt ? remoteData : localResultData ?? remoteData;

  const effectiveSet = currentSet || localSetMeta;
  const topicId = currentSet?.topicId || localSetMeta?.topicId;

  const topic = useQuery(
    api.topics.get,
    topicId ? { id: topicId } : "skip"
  );
  const subject = useQuery(
    api.subjects.get,
    topic?.subjectId ? { id: topic.subjectId } : "skip"
  );

  const siblingSets = useQuery(
    api.testSets.listByTopic,
    topicId ? { topicId } : "skip"
  );

  const [localTopicSets, setLocalTopicSets] = useState<any[]>([]);

  useEffect(() => {
    if (topicId) {
      fetch(`/api/sets/by-topic/${topicId}`)
        .then((res) => res.json())
        .then((json) => {
          if (json.success && json.sets) {
            setLocalTopicSets(json.sets);
          }
        })
        .catch(() => {});
    }
  }, [topicId]);

  // Combine Convex sets with local sets so all available sets are recognized without duplicate names
  const combinedSiblingSets = useMemo(() => {
    const map = new Map<string, any>();
    const seenNames = new Set<string>();

    // 1. Add local sets first (authoritative published sets containing valid question manifests)
    const activeLocal = (localTopicSets || []).filter((s) => s.status !== "archived" && !s.isArchived);
    for (const s of activeLocal) {
      const setId = s._id || s.id;
      const cleanName = (s.name || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (!map.has(setId) && (!cleanName || !seenNames.has(cleanName))) {
        map.set(setId, { ...s, _id: setId });
        if (cleanName) seenNames.add(cleanName);
      }
    }

    // 2. Incorporate Convex sibling sets that aren't already present
    const activeConvex = (siblingSets || []).filter((s) => !s.isArchived && (s as any).status !== "archived");
    for (const s of activeConvex) {
      const setId = s._id;
      const cleanName = (s.name || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (!map.has(setId) && (!cleanName || !seenNames.has(cleanName))) {
        map.set(setId, { ...s, _id: setId });
        if (cleanName) seenNames.add(cleanName);
      }
    }

    return Array.from(map.values()).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [siblingSets, localTopicSets]);

  useEffect(() => {
    let isMounted = true;
    if (id) {
      setIsLoadingLocalQuestions(true);
      const querySuffix = currentSet?.name ? `?name=${encodeURIComponent(currentSet.name)}` : "";
      fetch(`/api/sets/${id}${querySuffix}`)
        .then((res) => res.json())
        .then((json) => {
          if (!isMounted) return;
          if (json.success && json.set) {
            if (json.set.questions) setLocalSetQuestions(json.set.questions);
            setLocalSetMeta(json.set);
          }
        })
        .catch((e) => console.error("Local set fetch error:", e))
        .finally(() => {
          if (isMounted) setIsLoadingLocalQuestions(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [id, currentSet?.name]);

  const resolvedQuestions: any[] =
    data?.questions && data.questions.length > 0
      ? data.questions
      : localSetQuestions;

  // Next-set logic: find the next set by order within the same topic
  const nextSet = useMemo(() => {
    if (!combinedSiblingSets || combinedSiblingSets.length === 0 || !effectiveSet) return null;

    // 1. Find current set index by ID, effectiveSet ID, or matching clean name
    let currentIndex = combinedSiblingSets.findIndex(
      (s) =>
        s._id === id ||
        (s as any).id === id ||
        (effectiveSet._id && (s._id === effectiveSet._id || (s as any).id === effectiveSet._id)) ||
        (effectiveSet.id && (s._id === effectiveSet.id || (s as any).id === effectiveSet.id)) ||
        (s.name && effectiveSet.name && s.name.trim().toLowerCase() === effectiveSet.name.trim().toLowerCase())
    );

    // 2. Fallback: match by exact order
    if (currentIndex === -1 && effectiveSet.order !== undefined) {
      currentIndex = combinedSiblingSets.findIndex((s) => s.order === effectiveSet.order);
    }

    if (currentIndex !== -1 && currentIndex < combinedSiblingSets.length - 1) {
      return combinedSiblingSets[currentIndex + 1];
    }

    // 3. Secondary fallback: find the next set whose order is strictly greater than current set's order
    if (effectiveSet.order !== undefined) {
      const nextByOrder = combinedSiblingSets.find((s) => (s.order ?? 0) > (effectiveSet.order ?? 0));
      if (nextByOrder) return nextByOrder;
    }

    return null;
  }, [combinedSiblingSets, effectiveSet, id]);

  // Derived: filtered questions with their original indices and multi-alias resolution
  const filteredQuestionsWithIndex = useMemo(() => {
    if (!data?.attempt) return [];
    const { attempt } = data;
    const answers = attempt.answers || [];
    return (resolvedQuestions || [])
      .map((q, i) => {
        if (!q) return null;
        const candidates = [
          q.canonicalId,
          q._id,
          q.convexId,
          q.id,
          q.sourceQuestionId,
          q.meta?.sourceQuestionId,
          `q_idx_${i}`,
        ]
          .filter(Boolean)
          .map(String);

        const answer =
          answers.find(
            (a: any) =>
              a &&
              (candidates.includes(String(a.questionId)) ||
                (a.orderIndex !== undefined && a.orderIndex === i))
          ) || answers[i];

        const isAttempted =
          answer &&
          answer.selected !== undefined &&
          answer.selected !== null &&
          answer.selected !== "" &&
          (!Array.isArray(answer.selected) || answer.selected.length > 0);

        const badge = !isAttempted
          ? "unanswered"
          : answer.isCorrect
          ? "correct"
          : "incorrect";

        return {
          question: q,
          answer: isAttempted ? answer : undefined,
          badge,
          originalIndex: i,
          questionId: candidates[0] || `q_idx_${i}`,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter(({ badge }) => {
        if (reviewFilter === "correct") return badge === "correct";
        if (reviewFilter === "incorrect") return badge === "incorrect";
        if (reviewFilter === "unattempted") return badge === "unanswered";
        return true;
      });
  }, [data, resolvedQuestions, reviewFilter]);

  // Formatted evaluated questions for the publication-grade PDF report
  const evaluatedQuestions = useMemo(() => {
    return filteredQuestionsWithIndex.map(({ question, answer, badge, originalIndex }) => ({
      question: question || {
        type: "mcq",
        questionText: "Question details unavailable",
        options: [],
        correctAnswer: "",
      },
      answer,
      status: (badge || "unanswered") as "correct" | "incorrect" | "unanswered",
      originalIndex,
    }));
  }, [filteredQuestionsWithIndex]);

  // Derived suggested file name for print / Save As PDF
  const suggestedFileName = useMemo(() => {
    return getSuggestedPdfFileName({
      setName: effectiveSet?.name,
      setOrder: effectiveSet?.order,
      topicName: topic?.name,
      topicSlug: topic?.slug,
      filter: reviewFilter,
    });
  }, [effectiveSet, topic, reviewFilter]);

  // Keep document.title synchronized so the browser automatically populates
  // the exact test name in Windows "Save Print Output As" / "Save As PDF"
  useEffect(() => {
    if (suggestedFileName) {
      document.title = suggestedFileName;
    }
  }, [suggestedFileName]);

  // ── Global unconditioned calculations & hooks (Strictly BEFORE any early returns) ──
  const attempt = data?.attempt;
  const questionsList = resolvedQuestions || [];
  const answersList = useMemo(() => (attempt?.answers || []).filter(Boolean), [attempt?.answers]);
  const correctCount = useMemo(
    () => answersList.filter((a: any) => Boolean(a?.isCorrect)).length,
    [answersList]
  );
  const incorrectCount = useMemo(
    () =>
      answersList.filter(
        (a: any) =>
          !a?.isCorrect &&
          a?.selected !== undefined &&
          a?.selected !== null &&
          a?.selected !== "" &&
          (!Array.isArray(a?.selected) || a?.selected.length > 0)
      ).length,
    [answersList]
  );
  const totalQCount =
    questionsList.length > 0 ? questionsList.length : (attempt?.totalQuestions ?? 20);
  const unansweredCount = Math.max(0, totalQCount - (correctCount + incorrectCount));

  const filterCounts = useMemo(() => {
    return {
      all: questionsList.length,
      correct: correctCount,
      incorrect: incorrectCount,
      unattempted: unansweredCount,
    };
  }, [questionsList.length, correctCount, incorrectCount, unansweredCount]);

  // ── Loading state ──
  if (
    (remoteData === undefined && !localResultData) ||
    (currentSet === undefined && !localSetMeta) ||
    ((!data?.questions || data.questions.length === 0) && localSetQuestions.length === 0 && isLoadingLocalQuestions)
  ) {
    return (
      <div className="w-full space-y-4 pt-1">
        <div className="h-48 rounded-md border border-border bg-card/60 p-6 animate-pulse" />
        <QuestionShellSkeleton />
      </div>
    );
  }

  // ── Test Set Not Found & No Results ──
  if (effectiveSet === null && data === null) {
    return (
      <Card className="p-8 border border-border rounded-md text-center bg-card max-w-md mx-auto my-12 shadow-xs">
        <p className="text-base font-bold text-foreground mb-2">Test Set Not Found</p>
        <p className="text-xs text-muted-foreground mb-6">
          This test set does not exist or may have been updated.
        </p>
        <div className="flex justify-center gap-3">
          <Button asChild className="rounded-md">
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-md">
            <Link href="/subjects">Browse All Subjects</Link>
          </Button>
        </div>
      </Card>
    );
  }

  // ── Empty / Unattempted state ──
  if (!data || !data.attempt) {
    return (
      <Card className="p-8 border border-border rounded-md text-center bg-card max-w-md mx-auto my-12 shadow-xs">
        <p className="text-base font-bold text-foreground mb-2">No Test Results Found</p>
        <p className="text-xs text-muted-foreground mb-6">
          You haven&apos;t completed this test set yet, or your attempt is still in progress.
        </p>
        <div className="flex justify-center gap-3">
          {effectiveSet ? (
            <Button asChild className="rounded-md">
              <Link href={`/quiz/${id}`}>Start Test Now</Link>
            </Button>
          ) : null}
          <Button asChild variant={effectiveSet ? "outline" : "default"} className="rounded-md">
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
        </div>
      </Card>
    );
  }

  function handleToggleBookmark(questionId: string) {
    setBookmarked((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
    toggleBookmark({ questionId });
  }

  const handleShareResult = async () => {
    const title = effectiveSet?.name || "Quizzer Test Result";
    const totalMarks = (attempt.totalQuestions || 20) * 2;
    const userScore = formatScore(attempt.score ?? 0);
    const shareText = `मैंने QuizzER 2 पर "${title}" में ${userScore}/${totalMarks} अंक प्राप्त किए! (${correctCount} सही, ${incorrectCount} गलत)।`;
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showToast("Result summary copied to clipboard!", "success");
        return;
      } catch {}
    }

    showToast("Sharing not supported on this browser.", "info");
  };

  const handleDiscardAttempt = async () => {
    if (!attempt?._id) return;
    if (String(attempt._id).startsWith("local_")) {
      try {
        localStorage.removeItem(`quiz_local_result_${String(id)}`);
      } catch {}
      showToast("0-score attempt removed!", "success");
      router.push(`/quiz/${id}?retake=true`);
      return;
    }
    try {
      setIsDiscarding(true);
      await removeZeroScoreAttempts({ attemptId: attempt._id });
      showToast("0-score attempt removed! Analytics restored.", "success");
      router.push(`/quiz/${id}?retake=true`);
    } catch (e: any) {
      showToast(e.message || "Failed to discard attempt", "warning");
    } finally {
      setIsDiscarding(false);
    }
  };

  const handlePrint = async (filter?: ReviewFilter) => {
    try {
      const activeFilter = filter ?? reviewFilter;

      const printFileName = getSuggestedPdfFileName({
        setName: effectiveSet?.name,
        setOrder: effectiveSet?.order,
        topicName: topic?.name,
        topicSlug: topic?.slug,
        filter: activeFilter,
      });

      if (typeof document !== "undefined") {
        document.title = printFileName;
        if (document.fonts) {
          try {
            await document.fonts.ready;
          } catch {}
        }
      }

      await new Promise<void>((resolve) => {
        if (typeof window !== "undefined" && window.requestAnimationFrame) {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => resolve());
          });
        } else {
          setTimeout(resolve, 60);
        }
      });

      if (typeof window !== "undefined" && typeof window.print === "function") {
        window.print();
      }
    } catch (err) {
      console.error("Print execution error:", err);
      try {
        if (typeof window !== "undefined" && typeof window.print === "function") {
          window.print();
        }
      } catch (innerErr) {
        console.error("Direct fallback print failed:", innerErr);
      }
    }
  };

  return (
    <>
      {/* ── Screen UI View (Hidden completely during Print) ── */}
      <div id="screen-results-view" className="space-y-6 pb-12 print:hidden">
        {/* Back to dashboard */}
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>

        {/* ── Score Summary Card ── */}
        <ScoreSummaryCard
          setName={effectiveSet?.name}
          score={attempt.score ?? 0}
          totalQuestions={totalQCount}
          correctCount={correctCount}
          incorrectCount={incorrectCount}
          unansweredCount={unansweredCount}
          testSetId={id}
          nextSet={nextSet}
          isLoadingNextSet={Boolean((!effectiveSet || (siblingSets === undefined && localTopicSets.length === 0)) && !nextSet)}
          activeFilter={reviewFilter}
          onPrint={() => handlePrint(reviewFilter)}
          onShare={handleShareResult}
          onDiscardAttempt={handleDiscardAttempt}
          isDiscarding={isDiscarding}
        />

        {/* ── Question Review Section Header with 4-Option Filter Capsule ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground font-hindi">
              {reviewFilter === "incorrect"
                ? "Mistake Revision Sheet"
                : reviewFilter === "correct"
                ? "Correct Answers Review"
                : reviewFilter === "unattempted"
                ? "Unattempted Questions"
                : "Question Review"}
            </h2>
            <span className="text-xs font-semibold text-muted-foreground bg-muted px-2.5 py-0.5 rounded-full tabular-nums">
              {filteredQuestionsWithIndex.length} of {questionsList.length} Questions
            </span>
          </div>

          <QuestionReviewFilter
            value={reviewFilter}
            onChange={setReviewFilter}
            counts={filterCounts}
          />
        </div>

        {/* ── Question List (Screen interactive view) ── */}
        <ReviewQuestionList
          filteredQuestionsWithIndex={filteredQuestionsWithIndex}
          reviewFilter={reviewFilter}
          bookmarked={bookmarked}
          onToggleBookmark={handleToggleBookmark}
        />
      </div>

      {/* ── Official A4 Two-Column Assessment Report (Pure Light Mode Print ONLY) ── */}
      <PdfReportErrorBoundary>
        <PrintableAssessmentReport
          testSetName={effectiveSet?.name || "Assessment Report"}
          subjectName={subject?.name}
          topicName={topic?.name}
          score={attempt.score ?? 0}
          totalQuestions={totalQCount}
          correctCount={correctCount}
          incorrectCount={incorrectCount}
          unansweredCount={unansweredCount}
          submittedAt={attempt.submittedAt}
          filterLabel={
            reviewFilter === "incorrect"
              ? "Mistake Revision Sheet (Incorrect Only)"
              : reviewFilter === "correct"
              ? "Correct Answers Only"
              : reviewFilter === "unattempted"
              ? "Unattempted Questions"
              : "Complete Question Review"
          }
          questions={evaluatedQuestions}
          theme="light"
        />
      </PdfReportErrorBoundary>
    </>
  );
}
