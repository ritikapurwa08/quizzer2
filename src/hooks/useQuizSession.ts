"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";

const SAVE_DEBOUNCE_MS = 300;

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

  // Array comparison (e.g. matching or multi-select questions)
  if (Array.isArray(correctAnswer)) {
    if (!Array.isArray(selected) || selected.length !== correctAnswer.length) return false;
    return correctAnswer.every((c, i) => checkAnswerMatch(c, selected[i], options));
  }

  const selStr = String(selected).trim().toUpperCase();
  const corStr = String(correctAnswer).trim().toUpperCase();

  // Direct match: "A" === "A", "opt1" === "opt1"
  if (selStr === corStr) return true;

  // Determine selected option index (0 for opt1/A/1, 1 for opt2/B/2, etc.)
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

  // Determine correct option index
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

  // If options array is provided, match by option text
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

export function useQuizSession(testSetId: Id<"testSets">) {
  const start = useMutation(api.attempts.start);
  const pauseAttempt = useMutation(api.attempts.pause);
  const resumeAttempt = useMutation(api.attempts.resume);
  const saveAnswer = useMutation(api.attempts.saveAnswer);
  const submitAttempt = useMutation(api.attempts.submit);
  const toggleBookmarkRemote = useMutation(api.bookmarks.toggle);
  const userBookmarkIds = useQuery(api.bookmarks.listQuestionIdsByUser);

  const storageKey = `quiz_answers_${String(testSetId)}`;

  const [attemptId, setAttemptId] = useState<Id<"attempts"> | null>(null);
  const [localAnswers, setLocalAnswers] = useState<Record<string, string | string[]>>(() => {
    if (typeof window !== "undefined") {
      const isRetake = window.location.search.includes("retake=true");
      if (isRetake) {
        try {
          localStorage.removeItem(storageKey);
          localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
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
    setLocalSetQuestions([]);
    isInitializedRef.current = false;
    hasAutoSubmittedRef.current = false;
    answersRef.current = {};
    const key = `quiz_answers_${String(testSetId)}`;
    const isRetake = typeof window !== "undefined" && window.location.search.includes("retake=true");
    if (isRetake && typeof window !== "undefined") {
      try {
        localStorage.removeItem(key);
        localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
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

  // 1. Start or resume attempt (handles retake flag and clears local cache on retake)
  useEffect(() => {
    let isMounted = true;
    const isRetake = typeof window !== "undefined" && window.location.search.includes("retake=true");
    if (isRetake && typeof window !== "undefined") {
      try {
        localStorage.removeItem(storageKey);
        localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
      } catch {}
    }
    start({ testSetId, retake: isRetake })
      .then((id) => {
        if (isMounted) setAttemptId(id);
      })
      .catch((e) => {
        console.error("Attempt start error in Convex:", e);
      });
    return () => {
      isMounted = false;
    };
  }, [testSetId, start, storageKey]);

  // 2. Fetch attempt & questions from Convex (with static published-sets fallback)
  const isPreview = typeof window !== "undefined" && window.location.search.includes("preview=true");

  const data = useQuery(
    api.attempts.getWithQuestions,
    attemptId ? { attemptId } : "skip"
  );

  const [localSetQuestions, setLocalSetQuestions] = useState<any[]>([]);
  const [localSetMeta, setLocalSetMeta] = useState<any>(null);

  // Immediately fetch local set questions on mount in parallel for sub-30ms instant quiz loading
  useEffect(() => {
    let isMounted = true;
    fetch(`/api/sets/${testSetId}`)
      .then((res) => res.json())
      .then((json) => {
        if (isMounted && json.success && json.set) {
          setLocalSetMeta(json.set);
          if (json.set.questions) {
            setLocalSetQuestions(json.set.questions);
          }
        }
      })
      .catch((e) => console.error("Local set fetch error:", e));
    return () => {
      isMounted = false;
    };
  }, [testSetId]);

  const resolvedQuestions =
    data?.questions && data.questions.length > 0
      ? data.questions
      : localSetQuestions;

  const attempt = data?.attempt;
  const isPaused = Boolean(attempt?.isPaused);
  const isSubmitted = attempt?.status === "submitted";

  // 3. Hydrate saved answers from server when attempt data arrives & merge with local storage
  useEffect(() => {
    if (attempt?.answers && !isInitializedRef.current) {
      const initial: Record<string, string | string[]> = {};
      for (const item of attempt.answers) {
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
  }, [attempt, storageKey]);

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
      const fallbackDuration = Math.max(10, data.questions.length) * 60;
      setTotalDurationSeconds(fallbackDuration);
    } else if (localSetQuestions.length > 0) {
      const fallbackDuration = Math.max(10, localSetQuestions.length) * 60;
      setTotalDurationSeconds(fallbackDuration);
    }
  }, [attempt?.totalDurationSeconds, data?.questions, localSetQuestions.length]);

  // 6. Robust Pausable Timer Engine
  useEffect(() => {
    if (!attempt || isSubmitted) return;

    const duration = attempt.totalDurationSeconds || totalDurationSeconds;

    // Helper to calculate exact active elapsed from Convex timestamps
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

    // Set initial sync
    const initial = computeCurrentTimes();
    setElapsedSeconds(initial.elapsed);
    setRemainingSeconds(initial.remaining);

    // If paused, don't run ticker
    if (attempt.isPaused) {
      return;
    }

    const interval = setInterval(() => {
      const times = computeCurrentTimes();
      setElapsedSeconds(times.elapsed);
      setRemainingSeconds(times.remaining);

      // Auto-submit when time reaches zero
      // Strict guard: Never auto-submit on initial mount or before timer has actively progressed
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
      await toggleBookmarkRemote({ questionId });
    },
    [toggleBookmarkRemote]
  );

  // 9. Pause handler
  const pause = useCallback(async () => {
    if (!attemptId || isPaused || isSubmitted) return;
    await pauseAttempt({ attemptId });
  }, [attemptId, isPaused, isSubmitted, pauseAttempt]);

  // 10. Resume handler
  const resume = useCallback(async () => {
    if (!attemptId || !isPaused || isSubmitted) return;
    await resumeAttempt({ attemptId });
  }, [attemptId, isPaused, isSubmitted, resumeAttempt]);

  // 11. Submit test handler (evaluates answers and cleans up localStorage on success)
  const submit = useCallback(async () => {
    let activeAttemptId = attemptId;
    if (!activeAttemptId) {
      activeAttemptId = await start({ testSetId, retake: false });
      if (activeAttemptId) setAttemptId(activeAttemptId);
    }
    if (!activeAttemptId) {
      throw new Error("Could not initialize quiz attempt in Convex.");
    }
    Object.values(debounceTimers.current).forEach(clearTimeout);
    debounceTimers.current = {};

    // Get authoritative answers merged across state, sync ref, and localStorage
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

    // Prepare evaluations from resolved questions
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

    const res = await submitAttempt({ attemptId: activeAttemptId, evaluations });
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(storageKey);
        localStorage.removeItem(`quiz_current_index_${String(testSetId)}`);
      } catch {}
    }
    return res;
  }, [attemptId, start, testSetId, resolvedQuestions, localAnswers, submitAttempt, storageKey]);

  // Keep submitRef updated for background timer callback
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
