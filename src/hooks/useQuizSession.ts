"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";

const SAVE_DEBOUNCE_MS = 300;
const MARKS_PER_QUESTION = 2;
const NEGATIVE_PENALTY = MARKS_PER_QUESTION / 3;

/**
 * Robust Answer Matcher: Resolves options by id ("opt1".."opt4"), letter ("A".."D"),
 * numeric digit (1..4), or full text, with multi-select array support.
 */
export function checkAnswerMatch(
  correctAnswer: any,
  selected: any,
  options?: any[]
): boolean {
  if (selected === undefined || selected === null || selected === "") return false;
  if (!correctAnswer) return false;

  if (Array.isArray(correctAnswer)) {
    if (!Array.isArray(selected) || selected.length !== correctAnswer.length) return false;
    return correctAnswer.every((c, i) => checkAnswerMatch(c, selected[i], options));
  }

  const selStr = String(selected).trim().toUpperCase();
  const corStr = String(correctAnswer).trim().toUpperCase();

  if (selStr === corStr) return true;

  let selIdx = -1;
  const optMatch = selStr.match(/^OPT([1-9]\d*)$/);
  if (optMatch) {
    selIdx = parseInt(optMatch[1], 10) - 1;
  } else if (/^[A-D]$/.test(selStr)) {
    selIdx = selStr.charCodeAt(0) - 65;
  } else if (/^[1-4]$/.test(selStr)) {
    selIdx = parseInt(selStr, 10) - 1;
  } else if (selStr === "अ") selIdx = 0;
  else if (selStr === "ब") selIdx = 1;
  else if (selStr === "स") selIdx = 2;
  else if (selStr === "द") selIdx = 3;

  let corIdx = -1;
  const corOptMatch = corStr.match(/^OPT([1-9]\d*)$/);
  if (corOptMatch) {
    corIdx = parseInt(corOptMatch[1], 10) - 1;
  } else if (/^[A-D]$/.test(corStr)) {
    corIdx = corStr.charCodeAt(0) - 65;
  } else if (/^[1-4]$/.test(corStr)) {
    corIdx = parseInt(corStr, 10) - 1;
  } else if (corStr === "अ") corIdx = 0;
  else if (corStr === "ब") corIdx = 1;
  else if (corStr === "स") corIdx = 2;
  else if (corStr === "द") corIdx = 3;

  if (selIdx !== -1 && corIdx !== -1 && selIdx === corIdx) {
    return true;
  }

  if (Array.isArray(options) && options.length > 0) {
    if (selIdx !== -1 && selIdx < options.length) {
      const opt = options[selIdx];
      const optText = (typeof opt === "string" ? opt : opt?.text || "").trim().toUpperCase();
      if (optText === corStr) return true;
    }
    if (corIdx !== -1 && corIdx < options.length) {
      const opt = options[corIdx];
      const optText = (typeof opt === "string" ? opt : opt?.text || "").trim().toUpperCase();
      if (optText === selStr) return true;
    }
  }

  return false;
}

function buildLocalAttempt(testSetId: string, qCount: number) {
  const now = Date.now();
  const durationSeconds = Math.max(10, qCount || 20) * 60;
  return {
    _id: `local_${testSetId}`,
    testSetId,
    status: "in_progress" as const,
    startedAt: now,
    elapsedSeconds: 0,
    isPaused: false,
    lastResumedAt: now,
    totalDurationSeconds: durationSeconds,
    totalQuestions: qCount || 20,
    answers: [],
  };
}

export function useQuizSession(testSetId: Id<"testSets">, fallbackSetName?: string) {
  const start = useMutation(api.attempts.start);
  const pauseAttempt = useMutation(api.attempts.pause);
  const resumeAttempt = useMutation(api.attempts.resume);
  const saveAnswer = useMutation(api.attempts.saveAnswer);
  const submitAttempt = useMutation(api.attempts.submit);
  const toggleBookmarkRemote = useMutation(api.bookmarks.toggle);
  const userBookmarkIds = useQuery(api.bookmarks.listQuestionIdsByUser);

  const storageKey = `quiz_answers_${String(testSetId)}`;
  const localAttemptStorageKey = `quiz_local_attempt_${String(testSetId)}`;
  const localResultStorageKey = `quiz_local_result_${String(testSetId)}`;

  const [attemptId, setAttemptId] = useState<Id<"attempts"> | null>(null);
  const [localAttempt, setLocalAttempt] = useState<any>(null);
  const [localSetQuestions, setLocalSetQuestions] = useState<any[]>([]);
  const [localSetMeta, setLocalSetMeta] = useState<any>(null);
  const [localAnswers, setLocalAnswers] = useState<Record<string, string | string[]>>(() => {
    if (typeof window !== "undefined") {
      const isRetake = window.location.search.includes("retake=true");
      if (isRetake) {
        try {
          localStorage.removeItem(storageKey);
          localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
          localStorage.removeItem(localAttemptStorageKey);
        } catch {}
        return {};
      }
      try {
        const cached = localStorage.getItem(storageKey);
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return {};
  });
  const answersRef = useRef<Record<string, string | string[]>>(localAnswers);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());

  // Fixed duration pausable timer states
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(900);
  const [totalDurationSeconds, setTotalDurationSeconds] = useState(900);

  const isInitializedRef = useRef(false);
  const hasAutoSubmittedRef = useRef(false);
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const submitRef = useRef<(() => Promise<any>) | null>(null);

  // Reset all session state when testSetId changes so questions, attempt, and answers don't leak between quizzes
  useEffect(() => {
    setAttemptId(null);
    setLocalAttempt(null);
    setLocalSetQuestions([]);
    setLocalSetMeta(null);
    isInitializedRef.current = false;
    hasAutoSubmittedRef.current = false;
    answersRef.current = {};
    const key = `quiz_answers_${String(testSetId)}`;
    const isRetake = typeof window !== "undefined" && window.location.search.includes("retake=true");
    if (isRetake && typeof window !== "undefined") {
      try {
        localStorage.removeItem(key);
        localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
        localStorage.removeItem(`quiz_local_attempt_${String(testSetId)}`);
      } catch {}
      setLocalAnswers({});
    } else {
      try {
        const cached = localStorage.getItem(key);
        const parsed = cached ? JSON.parse(cached) : {};
        setLocalAnswers(parsed);
        answersRef.current = parsed;
      } catch {
        setLocalAnswers({});
      }
    }
  }, [testSetId]);

  // 1. Start or resume attempt in Convex, with local fallback for local-only string testSetIds
  useEffect(() => {
    let isMounted = true;
    const isRetake = typeof window !== "undefined" && window.location.search.includes("retake=true");
    if (isRetake && typeof window !== "undefined") {
      try {
        localStorage.removeItem(storageKey);
        localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
        localStorage.removeItem(localAttemptStorageKey);
      } catch {}
    }
    start({ testSetId, retake: isRetake })
      .then((id) => {
        if (isMounted) {
          setAttemptId(id);
          setLocalAttempt(null);
        }
      })
      .catch((e) => {
        console.warn("Convex attempt start fallback to local session:", e?.message || e);
        if (!isMounted || typeof window === "undefined") return;
        let restored: any = null;
        if (!isRetake) {
          try {
            const raw = localStorage.getItem(localAttemptStorageKey);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed && parsed.status === "in_progress") {
                restored = {
                  ...parsed,
                  isPaused: false,
                  lastResumedAt: Date.now(),
                };
              }
            }
          } catch {}
        }
        const activeLocal = restored || buildLocalAttempt(String(testSetId), localSetQuestions.length || 20);
        try {
          localStorage.setItem(localAttemptStorageKey, JSON.stringify(activeLocal));
        } catch {}
        isInitializedRef.current = true;
        setLocalAttempt(activeLocal);
      });
    return () => {
      isMounted = false;
    };
  }, [testSetId, start, storageKey, localAttemptStorageKey]);

  // 2. Fetch attempt & questions from Convex (with static published-sets fallback)
  const data = useQuery(
    api.attempts.getWithQuestions,
    attemptId ? { attemptId } : "skip"
  );

  // Fetch local set questions on mount (and re-resolve by name if Convex testSet is synced)
  useEffect(() => {
    let isMounted = true;
    const querySuffix = fallbackSetName ? `?name=${encodeURIComponent(fallbackSetName)}` : "";
    fetch(`/api/sets/${testSetId}${querySuffix}`)
      .then((res) => res.json())
      .then((json) => {
        if (isMounted && json.success && json.set) {
          setLocalSetMeta(json.set);
          if (json.set.questions) {
            setLocalSetQuestions(json.set.questions);
            const qLen = json.set.questions.length;
            setLocalAttempt((prev: any) => {
              if (!prev) return prev;
              const nextDuration = Math.max(10, qLen) * 60;
              if (prev.totalQuestions === qLen && prev.totalDurationSeconds === nextDuration) {
                return prev;
              }
              const updated = { ...prev, totalQuestions: qLen, totalDurationSeconds: nextDuration };
              try {
                localStorage.setItem(localAttemptStorageKey, JSON.stringify(updated));
              } catch {}
              return updated;
            });
          }
        }
      })
      .catch((e) => console.error("Local set fetch error:", e));
    return () => {
      isMounted = false;
    };
  }, [testSetId, fallbackSetName, localAttemptStorageKey]);

  const resolvedQuestions =
    data?.questions && data.questions.length > 0
      ? data.questions
      : localSetQuestions;

  const attempt = data?.attempt ?? localAttempt;
  const isPaused = Boolean(attempt?.isPaused);
  const isSubmitted = attempt?.status === "submitted";

  // 3. Hydrate saved answers from server when attempt data arrives & merge with local storage
  useEffect(() => {
    if (data?.attempt?.answers && !isInitializedRef.current) {
      const initial: Record<string, string | string[]> = {};
      for (const item of data.attempt.answers) {
        if (item.selected !== undefined) {
          initial[item.questionId] = item.selected;
        }
      }
      setLocalAnswers((prev) => {
        const merged = { ...initial, ...prev };
        answersRef.current = merged;
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(storageKey, JSON.stringify(merged));
          } catch {}
        }
        return merged;
      });
      isInitializedRef.current = true;
    }
  }, [data?.attempt, storageKey]);

  // 4. Hydrate user bookmarks from Convex
  useEffect(() => {
    if (userBookmarkIds) {
      setBookmarkedIds(new Set(userBookmarkIds));
    }
  }, [userBookmarkIds]);

  // 5. Total Duration Resolution
  useEffect(() => {
    if (attempt?.totalDurationSeconds) {
      setTotalDurationSeconds(attempt.totalDurationSeconds);
    } else if (data?.questions && data.questions.length > 0) {
      setTotalDurationSeconds(Math.max(10, data.questions.length) * 60);
    } else if (localSetQuestions.length > 0) {
      setTotalDurationSeconds(Math.max(10, localSetQuestions.length) * 60);
    }
  }, [attempt?.totalDurationSeconds, data?.questions, localSetQuestions.length]);

  // 6. Robust Pausable Timer Engine
  useEffect(() => {
    if (!attempt || isSubmitted) return;

    const duration = attempt.totalDurationSeconds || totalDurationSeconds;

    function computeCurrentTimes() {
      if (!attempt) return { elapsed: 0, remaining: duration };

      let currentElapsed = attempt.elapsedSeconds ?? 0;
      if (!attempt.isPaused && attempt.lastResumedAt) {
        const activeSegment = Math.max(
          0,
          Math.floor((Date.now() - attempt.lastResumedAt) / 1000)
        );
        currentElapsed += activeSegment;
      }
      const clampedElapsed = Math.min(duration, currentElapsed);
      const remaining = Math.max(0, duration - clampedElapsed);
      return { elapsed: clampedElapsed, remaining };
    }

    const initial = computeCurrentTimes();
    setElapsedSeconds(initial.elapsed);
    setRemainingSeconds(initial.remaining);

    if (attempt.isPaused) {
      return;
    }

    const interval = setInterval(() => {
      const times = computeCurrentTimes();
      setElapsedSeconds(times.elapsed);
      setRemainingSeconds(times.remaining);

      if (times.remaining <= 0 && times.elapsed > 2 && isInitializedRef.current && !hasAutoSubmittedRef.current) {
        hasAutoSubmittedRef.current = true;
        clearInterval(interval);
        if (submitRef.current) {
          submitRef.current().catch(console.error);
        } else if (attemptId) {
          submitAttempt({ attemptId }).catch(console.error);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [
    attempt,
    attemptId,
    isSubmitted,
    totalDurationSeconds,
    attempt?.isPaused,
    attempt?.elapsedSeconds,
    attempt?.lastResumedAt,
    submitAttempt,
  ]);

  // 7. Select answer handler (instant local persistence + debounced server sync)
  const selectAnswer = useCallback(
    (questionOrId: any, value: string | string[]) => {
      if (attempt?.isPaused) return;

      const keys: string[] = [];
      if (typeof questionOrId === "object" && questionOrId !== null) {
        if (questionOrId.canonicalId) keys.push(String(questionOrId.canonicalId));
        if (questionOrId._id) keys.push(String(questionOrId._id));
        if (questionOrId.id) keys.push(String(questionOrId.id));
        if (questionOrId.convexId) keys.push(String(questionOrId.convexId));
        if (questionOrId.sourceQuestionId) keys.push(String(questionOrId.sourceQuestionId));
        if (questionOrId.meta?.sourceQuestionId) keys.push(String(questionOrId.meta.sourceQuestionId));
        if (questionOrId.order !== undefined) {
          keys.push(`q_idx_${questionOrId.order}`);
        }
      } else if (questionOrId) {
        keys.push(String(questionOrId));
      }

      if (keys.length === 0) return;
      const primaryId = keys[0];

      setLocalAnswers((prev) => {
        const next = { ...prev };
        for (const k of keys) {
          next[k] = value;
        }
        answersRef.current = next;
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(storageKey, JSON.stringify(next));
          } catch {}
        }
        return next;
      });

      if (debounceTimers.current[primaryId]) {
        clearTimeout(debounceTimers.current[primaryId]);
      }
      debounceTimers.current[primaryId] = setTimeout(() => {
        if (!attemptId) return;
        saveAnswer({
          attemptId,
          questionId: primaryId,
          selected: value,
        });
      }, SAVE_DEBOUNCE_MS);
    },
    [attemptId, attempt?.isPaused, saveAnswer, storageKey]
  );

  // 8. Toggle bookmark handler
  const toggleBookmark = useCallback(
    async (questionId: string) => {
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (next.has(questionId)) next.delete(questionId);
        else next.add(questionId);
        return next;
      });
      try {
        await toggleBookmarkRemote({ questionId, testSetId });
      } catch {}
    },
    [toggleBookmarkRemote, testSetId]
  );

  // 9. Pause handler (supports both Convex and local attempt)
  const pause = useCallback(async () => {
    if (isPaused || isSubmitted) return;
    if (attemptId) {
      await pauseAttempt({ attemptId });
      return;
    }
    setLocalAttempt((prev: any) => {
      if (!prev || prev.isPaused) return prev;
      const now = Date.now();
      const activeSegment = prev.lastResumedAt ? Math.max(0, Math.floor((now - prev.lastResumedAt) / 1000)) : 0;
      const clampedElapsed = Math.min(prev.totalDurationSeconds || totalDurationSeconds, (prev.elapsedSeconds ?? 0) + activeSegment);
      const updated = { ...prev, isPaused: true, pausedAt: now, elapsedSeconds: clampedElapsed };
      try {
        localStorage.setItem(localAttemptStorageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, [attemptId, isPaused, isSubmitted, pauseAttempt, totalDurationSeconds, localAttemptStorageKey]);

  // 10. Resume handler (supports both Convex and local attempt)
  const resume = useCallback(async () => {
    if (!isPaused || isSubmitted) return;
    if (attemptId) {
      await resumeAttempt({ attemptId });
      return;
    }
    setLocalAttempt((prev: any) => {
      if (!prev || !prev.isPaused) return prev;
      const updated = { ...prev, isPaused: false, lastResumedAt: Date.now() };
      try {
        localStorage.setItem(localAttemptStorageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, [attemptId, isPaused, isSubmitted, resumeAttempt, localAttemptStorageKey]);

  // 11. Submit test handler (Convex when available, seamless local evaluation fallback otherwise)
  const submit = useCallback(async () => {
    let activeAttemptId = attemptId;
    if (!activeAttemptId && !localAttempt) {
      try {
        activeAttemptId = await start({ testSetId, retake: false });
        if (activeAttemptId) setAttemptId(activeAttemptId);
      } catch {
        // Fallback to local submission below
      }
    }

    Object.values(debounceTimers.current).forEach(clearTimeout);
    debounceTimers.current = {};

    let effectiveAnswers: Record<string, any> = { ...localAnswers, ...answersRef.current };
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          effectiveAnswers = { ...parsed, ...effectiveAnswers };
        }
      } catch {}
    }

    const evaluations = resolvedQuestions.map((q, idx) => {
      const candidates = [
        q.canonicalId,
        q._id,
        q.id,
        q.convexId,
        q.sourceQuestionId,
        q.meta?.sourceQuestionId,
        `q_idx_${idx}`,
      ];

      let selected: any = undefined;
      for (const cid of candidates) {
        if (
          cid &&
          effectiveAnswers[String(cid)] !== undefined &&
          effectiveAnswers[String(cid)] !== null &&
          effectiveAnswers[String(cid)] !== ""
        ) {
          if (Array.isArray(effectiveAnswers[String(cid)]) && effectiveAnswers[String(cid)].length === 0) continue;
          selected = effectiveAnswers[String(cid)];
          break;
        }
      }

      const isAttempted =
        selected !== undefined &&
        selected !== null &&
        selected !== "" &&
        (!Array.isArray(selected) || selected.length > 0);

      const correctAnswer = q.correctAnswer ?? q.answer;
      let isCorrect = false;
      if (isAttempted && correctAnswer) {
        isCorrect = checkAnswerMatch(correctAnswer, selected, q.options);
      }

      const primaryQId = String(q.canonicalId || q._id || q.convexId || q.id || `q_idx_${idx}`);

      return {
        questionId: primaryQId,
        selected,
        isCorrect,
      };
    });

    if (activeAttemptId) {
      const res = await submitAttempt({ attemptId: activeAttemptId, evaluations });
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem(storageKey);
          localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
        } catch {}
      }
      return res;
    }

    // Local evaluation fallback when testSetId is not registered in Convex
    let correctCount = 0;
    let wrongCount = 0;
    for (const ev of evaluations) {
      const hasSel =
        ev.selected !== undefined &&
        ev.selected !== null &&
        ev.selected !== "" &&
        (!Array.isArray(ev.selected) || ev.selected.length > 0);
      if (hasSel) {
        if (ev.isCorrect) correctCount++;
        else wrongCount++;
      }
    }

    const totalQuestionsCount = resolvedQuestions.length || localAttempt?.totalQuestions || 20;
    const negativeEnabled = localSetMeta?.negativeMarking !== false;
    const rawScore = correctCount * MARKS_PER_QUESTION - (negativeEnabled ? wrongCount * NEGATIVE_PENALTY : 0);
    const score = Math.round(rawScore * 100) / 100;
    const now = Date.now();
    const submittedAttempt = {
      ...(localAttempt || buildLocalAttempt(String(testSetId), totalQuestionsCount)),
      status: "submitted",
      answers: evaluations,
      score,
      totalQuestions: totalQuestionsCount,
      submittedAt: now,
      completedAt: now,
      isPaused: false,
      elapsedSeconds,
    };

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          localResultStorageKey,
          JSON.stringify({ attempt: submittedAttempt, questions: resolvedQuestions })
        );
        localStorage.removeItem(localAttemptStorageKey);
        localStorage.removeItem(storageKey);
        localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
      } catch {}
    }
    setLocalAttempt(submittedAttempt);

    return {
      score,
      rawScore,
      correctCount,
      wrongCount,
      total: totalQuestionsCount,
      penaltyMarks: negativeEnabled ? wrongCount * NEGATIVE_PENALTY : 0,
      penaltyPerWrong: negativeEnabled ? NEGATIVE_PENALTY : 0,
    };
  }, [
    attemptId,
    localAttempt,
    localSetMeta,
    elapsedSeconds,
    start,
    testSetId,
    resolvedQuestions,
    localAnswers,
    submitAttempt,
    storageKey,
    localAttemptStorageKey,
    localResultStorageKey,
  ]);

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  return {
    attemptId,
    questions: resolvedQuestions,
    setMeta: localSetMeta,
    attempt,
    localAnswers,
    selectAnswer,
    bookmarkedIds,
    toggleBookmark,
    elapsedSeconds,
    remainingSeconds,
    totalDurationSeconds,
    isPaused,
    pause,
    resume,
    submit,
    isLoading: resolvedQuestions.length === 0,
  };
}
