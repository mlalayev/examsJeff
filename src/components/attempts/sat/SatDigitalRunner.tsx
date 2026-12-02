"use client";
import DesmosCalculator from "@/components/attempts/DesmosCalculator";

import { withSatBreak } from '@/lib/sat-break';
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Bookmark,
  Pencil,
  Strikethrough,
  ChevronRight,
  Check,
  X,
} from "lucide-react";
import FormattedText from "@/components/FormattedText";
import { QuestionImage } from '@/components/questions/QuestionImage';
import { resolveExamImage } from '@/lib/exam-image';
import { parseStructuredTextBlocks } from "@/lib/text-formatter";
import { StructuredFormattedText } from "@/components/StructuredFormattedText";

type Question = {
  id: string;
  qtype: string;
  prompt: any;
  options?: any;
  order: number;
  maxScore?: number;
  image?: string | null;
};

type Section = {
  id: string;
  type: string;
  title: string;
  durationMin: number;
  order: number;
  instruction?: string;
  passage?: string | null;
  questions: Question[];
};

type AttemptPayload = {
  id: string;
  examTitle: string;
  examCategory?: string;
  isHomework?: boolean;
  status: string;
  sections: Section[];
  savedAnswers: Record<string, Record<string, any>>;
  sectionStartTimes?: Record<string, number>;
};

function answersStorageKey(attemptId: string) {
  return `exam_answers_${attemptId}`;
}

function markedReviewStorageKey(attemptId: string) {
  return `sat_marked_review_${attemptId}`;
}

function lockedModulesStorageKey(attemptId: string) {
  return `sat_locked_modules_${attemptId}`;
}

function loadLockedModulesSet(attemptId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(lockedModulesStorageKey(attemptId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x) => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function persistLockedModules(attemptId: string, ids: Set<string>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(lockedModulesStorageKey(attemptId), JSON.stringify([...ids]));
}

function loadMarkedReviewSet(attemptId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(markedReviewStorageKey(attemptId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x) => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function persistMarkedReview(attemptId: string, keys: Set<string>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    markedReviewStorageKey(attemptId),
    JSON.stringify([...keys])
  );
}

function isAnsweredForQuestion(
  sectionAnswers: Record<string, any> | undefined,
  q: Question
): boolean {
  if (!sectionAnswers) return false;
  const v = sectionAnswers[q.id];
  if (v === undefined || v === null) return false;
  if (typeof v === "string" && v.trim() === "") return false;
  if (q.qtype === "MCQ_SINGLE" || q.qtype === "SELECT" || q.qtype === "INLINE_SELECT") {
    return typeof v === "number";
  }
  if (q.qtype === "MCQ_MULTI") {
    return Array.isArray(v) && v.length > 0;
  }
  return true;
}

function reviewKeyFor(sectionId: string, questionId: string) {
  return `${sectionId}:${questionId}`;
}

function satTimerKey(attemptId: string, sectionId: string) {
  return `sat_timer_${attemptId}_${sectionId}`;
}

function formatCountdown(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function isBreakSection(section: Section) {
  return (
    section.questions.length === 0 ||
    section.title.toLowerCase().includes("break")
  );
}

function promptText(q: Question): string {
  const t = q.prompt?.text;
  return typeof t === "string" ? t : "";
}

type Props = {
  attemptId: string;
  onUnauthorized?: () => void;
  onLoadError?: () => void;
};

export function SatDigitalRunner({
  attemptId,
  onUnauthorized,
  onLoadError,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AttemptPayload | null>(null);
  const [moduleIndex, setModuleIndex] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Record<string, any>>>(
    {}
  );
  const [marked, setMarked] = useState<Set<string>>(() => new Set());
  const [eliminated, setEliminated] = useState<Record<string, Set<number>>>({});
  const [showTimer, setShowTimer] = useState(true);
  const [annotateMode, setAnnotateMode] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [lockedModules, setLockedModules] = useState<Set<string>>(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [savingModule, setSavingModule] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const submitBusyRef = useRef(false);
  const moduleBusyRef = useRef(false);
  // Serialize this runner's saves so an older autosave cannot overtake the final save.
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [showSubmitExam, setShowSubmitExam] = useState(false);
  const [showQuestionNavModal, setShowQuestionNavModal] = useState(false);
  const [showSubmitModuleModal, setShowSubmitModuleModal] = useState(false);
  const autosaveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const expireHandledRef = useRef<string | null>(null);

  const sortedSections = useMemo(() => {
    if (!data?.sections) return [];
    return withSatBreak(data.sections, data.isHomework);
  }, [data?.sections, data?.isHomework]);

  useEffect(() => {
    setQIndex(0);
  }, [moduleIndex]);

  useEffect(() => {
    setShowQuestionNavModal(false);
  }, [moduleIndex]);

  const currentSection = sortedSections[moduleIndex] ?? null;
  const isBreak = currentSection ? isBreakSection(currentSection) : false;
  const questions = currentSection?.questions ?? [];
  const currentQuestion = questions[qIndex] ?? null;

  const reviewKey = currentQuestion
    ? reviewKeyFor(currentSection!.id, currentQuestion.id)
    : "";

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attempts/${attemptId}`);
      const json = (await res.json()) as AttemptPayload & { error?: string };
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return;
      }
      if (!res.ok) throw new Error(json.error || "Failed to load");

      if (json.status === "SUBMITTED" || json.status === "COMPLETED") {
        window.dispatchEvent(new Event('exam-submitted'));
        router.replace(`/attempts/${attemptId}/results`);
        return;
      }

      if (json.examCategory && json.examCategory !== "SAT") {
        router.replace(`/attempts/${attemptId}/run`);
        return;
      }

      let loaded: Record<string, Record<string, any>> = {};
      if (typeof window !== "undefined") {
        const raw = localStorage.getItem(answersStorageKey(attemptId));
        if (raw) {
          try {
            loaded = JSON.parse(raw);
          } catch {
            localStorage.removeItem(answersStorageKey(attemptId));
          }
        }
      }

      if (json.savedAnswers && json.sections) {
        for (const s of json.sections) {
          const fromServer = json.savedAnswers[s.type];
          const combined = { ...(fromServer || {}), ...(loaded[s.id] || {}) };
          loaded[s.id] = Object.fromEntries(s.questions
            .filter(q => Object.prototype.hasOwnProperty.call(combined, q.id))
            .map(q => [q.id, combined[q.id]]));
        }
      }

      setData(json);
      setAnswers(loaded);
      if (typeof window !== "undefined" && Object.keys(loaded).length > 0) {
        localStorage.setItem(
          answersStorageKey(attemptId),
          JSON.stringify(loaded)
        );
      }

      setMarked(loadMarkedReviewSet(attemptId));
      const locked = json.isHomework ? new Set<string>() : loadLockedModulesSet(attemptId);
      if (json.isHomework) {
        localStorage.removeItem(lockedModulesStorageKey(attemptId));
        for (const section of json.sections || []) localStorage.removeItem(satTimerKey(attemptId, section.id));
      }
      const modules = withSatBreak(json.sections || [], !!json.isHomework);
      // Existing attempts already in Math must not be sent back to a newly inserted break.
      const breakIndex = modules.findIndex((s: any) => isBreakSection(s));
      if (breakIndex >= 0 && modules.slice(breakIndex + 1).some((s: any) => locked.has(s.id) || localStorage.getItem(satTimerKey(attemptId, s.id)))) {
        locked.add(modules[breakIndex].id);
        persistLockedModules(attemptId, locked);
      }
      setLockedModules(locked);

      // Move user to the first unlocked module (can't return to submitted modules)
      const firstUnlocked = modules.findIndex((s: any) => !locked.has(s.id));
      setModuleIndex(firstUnlocked >= 0 ? firstUnlocked : Math.max(0, modules.length - 1));
      if (modules.length > 0 && firstUnlocked < 0) setShowSubmitExam(true);
      setQIndex(0);
    } catch (e) {
      console.error(e);
      onLoadError?.();
    } finally {
      setLoading(false);
    }
  }, [attemptId, onLoadError, onUnauthorized, router]);

  useEffect(() => {
    void loadAttempt();
  }, [loadAttempt]);

  useEffect(() => {
    if (!showQuestionNavModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowQuestionNavModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showQuestionNavModal]);

  const saveSection = useCallback(
    (section: Section, sectionAnswers: Record<string, any>) => {
      const body = JSON.stringify({ sectionType: section.type, answers: sectionAnswers });
      const pending = saveQueueRef.current.then(async () => {
        const res = await fetch(`/api/attempts/${attemptId}/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || "Answers could not be saved. Please retry.");
        }
      });
      // A failed request must not poison subsequent retry attempts.
      saveQueueRef.current = pending.catch(() => {});
      return pending;
    },
    [attemptId]
  );

  const reportSaveError = useCallback((error: unknown) => {
    setSaveError(error instanceof Error ? error.message : "Answers could not be saved. Please retry.");
  }, []);

  useEffect(() => () => {
    if (autosaveRef.current) clearTimeout(autosaveRef.current);
  }, []);

  const persistLocal = useCallback(
    (next: Record<string, Record<string, any>>) => {
      if (typeof window !== "undefined") {
        localStorage.setItem(
          answersStorageKey(attemptId),
          JSON.stringify(next)
        );
      }
    },
    [attemptId]
  );

  const scheduleAutosave = useCallback(
    (section: Section) => {
      if (autosaveRef.current) clearTimeout(autosaveRef.current);
      if (isBreakSection(section)) return;
      autosaveRef.current = setTimeout(() => {
        void saveSection(section, answersRef.current[section.id] || {}).catch(reportSaveError);
      }, 2000);
    },
    [saveSection, reportSaveError]
  );

  const setAnswer = (questionId: string, value: any) => {
    if (!currentSection || lockedModules.has(currentSection.id) || submitBusyRef.current || moduleBusyRef.current) return;
    setAnswers((prev) => {
      const next = {
        ...prev,
        [currentSection.id]: {
          ...(prev[currentSection.id] || {}),
          [questionId]: value,
        },
      };
      persistLocal(next);
      scheduleAutosave(currentSection);
      return next;
    });
  };

  useEffect(() => {
    expireHandledRef.current = null;
    if (data?.isHomework || !currentSection) {
      setSecondsLeft(null);
      return;
    }
    if (lockedModules.has(currentSection.id)) {
      setSecondsLeft(0);
      return;
    }
    const dur = Math.max(1, currentSection.durationMin) * 60;
    const key = satTimerKey(attemptId, currentSection.id);
    let end = 0;
    if (typeof window !== "undefined") {
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const { endTime } = JSON.parse(raw) as { endTime: number };
          if (Number.isFinite(endTime) && endTime > 0) end = endTime;
        } catch {
          localStorage.removeItem(key);
        }
      }
      if (!end) {
        end = Date.now() + dur * 1000;
        localStorage.setItem(
          key,
          JSON.stringify({ startTime: Date.now(), endTime: end })
        );
      }
    } else {
      end = Date.now() + dur * 1000;
    }

    const sectionId = currentSection.id;
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSecondsLeft(left);
      if (
        left <= 0 &&
        currentSection &&
        expireHandledRef.current !== sectionId
      ) {
        expireHandledRef.current = sectionId;
        if (!isBreak && !submitBusyRef.current) void saveSection(
          currentSection,
          answersRef.current[currentSection.id] || {}
        ).catch(reportSaveError);
        setLockedModules((prev) => {
          const next = new Set([...prev, currentSection.id]);
          persistLockedModules(attemptId, next);
          return next;
        });
        setShowSubmitModuleModal(false);
        setShowQuestionNavModal(false);
        if (moduleIndex === sortedSections.length - 1 && !submitBusyRef.current) setShowSubmitExam(true);
        setModuleIndex((i) => i < sortedSections.length - 1 ? i + 1 : i);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [
    data?.isHomework,
    currentSection,
    isBreak,
    attemptId,
    sortedSections.length,
    moduleIndex,
    lockedModules,
    saveSection,
    reportSaveError,
  ]);

  const toggleEliminated = (qid: string, choiceIdx: number) => {
    setEliminated((prev) => {
      const set = new Set(prev[qid] || []);
      if (set.has(choiceIdx)) set.delete(choiceIdx);
      else set.add(choiceIdx);
      return { ...prev, [qid]: set };
    });
  };

  const handleSubmitModule = async () => {
    if (!currentSection || isBreak || moduleBusyRef.current || submitBusyRef.current) return;
    moduleBusyRef.current = true;
    setSavingModule(true);
    setSaveError(null);
    if (autosaveRef.current) clearTimeout(autosaveRef.current);
    try {
      await saveSection(currentSection, answersRef.current[currentSection.id] || {});
      // Keep the expired timer as well as the lock until the exam is submitted.
      if (!data?.isHomework) setLockedModules((prev) => {
        const next = new Set([...prev, currentSection.id]);
        persistLockedModules(attemptId, next);
        return next;
      });
      if (moduleIndex < sortedSections.length - 1) {
        // Expiry may already have moved to the next module while saving.
        setModuleIndex((i) => i === moduleIndex ? i + 1 : i);
      } else {
        setShowSubmitExam(true);
      }
    } catch (error) {
      reportSaveError(error);
    } finally {
      moduleBusyRef.current = false;
      setSavingModule(false);
    }
  };

  const handleSubmitExamConfirm = async () => {
    if (submitBusyRef.current || moduleBusyRef.current) return;
    submitBusyRef.current = true;
    setShowSubmitExam(false);
    setSubmitting(true);
    setSaveError(null);
    if (autosaveRef.current) clearTimeout(autosaveRef.current);
    try {
      for (const s of sortedSections) {
        if (isBreakSection(s)) continue;
        await saveSection(s, answersRef.current[s.id] || {});
      }
      const res = await fetch(`/api/attempts/${attemptId}/submit`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Submit failed");
      if (typeof window !== "undefined") {
        localStorage.removeItem(answersStorageKey(attemptId));
        localStorage.removeItem(markedReviewStorageKey(attemptId));
        localStorage.removeItem(lockedModulesStorageKey(attemptId));
        for (const s of sortedSections) {
          localStorage.removeItem(satTimerKey(attemptId, s.id));
        }
      }
      window.dispatchEvent(new Event('exam-submitted'));
      router.replace(`/attempts/${attemptId}/results`);
    } catch (e) {
      reportSaveError(e);
    } finally {
      submitBusyRef.current = false;
      setSubmitting(false);
    }
  };

  const currentModuleStats = useMemo(() => {
    if (!currentSection || isBreak) {
      return { unanswered: [] as number[], markedForReview: [] as number[] };
    }
    const sectionAnswers = answers[currentSection.id] || {};
    const unanswered: number[] = [];
    const markedForReview: number[] = [];
    (currentSection.questions || []).forEach((q, idx) => {
      const questionNumber = idx + 1;
      const rk = reviewKeyFor(currentSection.id, q.id);
      if (!isAnsweredForQuestion(sectionAnswers, q)) unanswered.push(questionNumber);
      if (marked.has(rk)) markedForReview.push(questionNumber);
    });
    return { unanswered, markedForReview };
  }, [answers, currentSection, isBreak, marked]);

  const dashedRule = (
    <div
      className="h-px w-full my-3"
      style={{
        background:
          "repeating-linear-gradient(90deg, #9ca3af 0 8px, #3b82f6 8px 16px, #eab308 16px 24px)",
      }}
    />
  );

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-slate-600">
        Loading…
      </div>
    );
  }

  // SAT structured layout can live either in the module passage (section.passage)
  // OR inside the question prompt text (preferred for per-question passages).
  const defaultPassageText =
    currentSection?.passage ||
    (questions[0]?.prompt?.passage as string | undefined) ||
    "";
  const promptTextRaw =
    currentQuestion?.prompt?.text != null ? String(currentQuestion.prompt.text) : "";
  const structuredFromPrompt = promptTextRaw
    ? parseStructuredTextBlocks(promptTextRaw)
    : null;
  const structuredFromPassage = parseStructuredTextBlocks(defaultPassageText);
  const isMathModule = currentSection?.title?.toLowerCase().includes("math") ?? false;
  const isVerbalModule = currentSection?.title?.toLowerCase().includes("verbal") ?? false;

  // Only verbal uses the structured split layout. Math stays single-panel like the real SAT UI.
  const structured = !isMathModule ? (structuredFromPrompt || structuredFromPassage) : null;
  const structuredSourceText = structuredFromPrompt ? promptTextRaw : defaultPassageText;
  const passageText = structured ? structuredSourceText : defaultPassageText;
  const derivedStem = structured?.question?.trim() ? structured.question : "";

  return (
    <div
      className={`min-h-screen flex flex-col bg-white text-slate-900 ${
        annotateMode ? "selection:bg-amber-200" : ""
      }`}
    >
      {isMathModule && !isBreak && <DesmosCalculator/>}
      {saveError && (
        <div role="alert" className="mx-6 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {saveError} Your answers are kept on this device. Check your connection and try submitting again.
        </div>
      )}
      <header className="shrink-0 px-6 pt-4 pb-1">
        <div className="w-full flex items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            {!isBreak && currentSection && (
              <div className="text-sm text-slate-700 leading-snug">
                <div className="font-medium">
                  {currentSection.title}
                </div>
                <div className="text-xs text-slate-500">
                  Module {sortedSections.slice(0, moduleIndex + 1).filter(s => !isBreakSection(s)).length} of {sortedSections.filter(s => !isBreakSection(s)).length}
                  {isMathModule ? " · Math" : isVerbalModule ? " · Verbal" : ""}
                </div>
              </div>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDirectionsOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-sm font-medium text-slate-800 border border-slate-300 rounded-md px-3 py-2 bg-white hover:bg-slate-50"
              >
                Directions
                <ChevronDown className="w-4 h-4" />
              </button>
              {directionsOpen && (
                <div className="absolute left-0 top-full mt-1 z-20 w-[min(100vw-3rem,420px)] rounded-lg border border-slate-200 bg-white shadow-lg p-4 text-sm text-slate-700">
                  <p className="mb-2">
                    Work each problem in this module. You may use the on-screen
                    calculator where allowed. When you finish this module, submit
                    it; you will not be able to return to it.
                  </p>
                  <button
                    type="button"
                    className="text-blue-600 font-medium"
                    onClick={() => setDirectionsOpen(false)}
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center">
            {!data?.isHomework && showTimer && secondsLeft !== null && !isBreak && (
              <div className="text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                {formatCountdown(secondsLeft)}
              </div>
            )}
            {isBreak && (
              <div className="text-2xl font-semibold tabular-nums text-slate-900">
                {data?.isHomework ? 'Break' : `Break — up to ${currentSection?.durationMin ?? 10} min`}
              </div>
            )}
            {!data?.isHomework && !isBreak && (
              <button
                type="button"
                onClick={() => setShowTimer((v) => !v)}
                className="mt-1 text-xs font-medium rounded-full border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-50"
              >
                {showTimer ? "Hide" : "Show"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAnnotateMode((v) => !v)}
              className={`inline-flex items-center gap-2 text-sm font-medium rounded-md px-3 py-2 border ${
                annotateMode
                  ? "border-amber-400 bg-amber-50 text-amber-900"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              <Pencil className="w-4 h-4" />
              Annotate
            </button>
          </div>
        </div>
        {dashedRule}
      </header>

      <main className="flex-1 min-h-0 flex flex-col px-6 pb-4">
        {isBreak && currentSection ? (
          <div className="flex-1 flex flex-col items-center justify-center max-w-lg mx-auto text-center gap-6 py-16">
            {!data?.isHomework && <div className="rounded-3xl border border-indigo-100 bg-indigo-50 px-12 py-8 text-center shadow-sm"><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-indigo-700">Next: Math Module 1</p><div role="timer" aria-label="Break time remaining" className="text-6xl font-semibold tabular-nums text-[#303380]">{formatCountdown(secondsLeft ?? 600)}</div><p className="mt-3 text-sm text-indigo-700">Your answers are saved. Take a moment to recharge.</p></div>}
            <h2 className="text-xl font-semibold text-slate-900">
              {currentSection.title}
            </h2>
            <p className="text-slate-600 text-sm leading-relaxed">
              Take a short break. When you are ready to continue to the next
              part, press Continue.
            </p>
            <button
              type="button"
              onClick={() => {
                setLockedModules(prev => {
                  const next = new Set([...prev, currentSection!.id]);
                  persistLockedModules(attemptId, next);
                  return next;
                });
                setModuleIndex((i) => Math.min(i + 1, sortedSections.length - 1));
                setQIndex(0);
              }}
              className="rounded-full bg-slate-900 text-white px-8 py-3 text-sm font-semibold hover:bg-slate-800"
            >
              Continue
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 w-full">
            {/* Verbal: split passage + question (structured layout). Math: single question pane like real SAT. */}
            {isMathModule ? (
              <div className="w-full border border-slate-200 rounded-lg overflow-hidden shadow-sm bg-white">
                {currentQuestion && currentSection && (
                  <div className="p-6">
                    {/* Top bar with question number + mark for review */}
                    <div className="bg-slate-100 border border-slate-200 rounded-md px-4 py-2 flex items-center gap-3">
                      <div className="w-9 h-9 bg-slate-900 text-white text-sm font-semibold flex items-center justify-center rounded">
                        {qIndex + 1}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMarked((prev) => {
                            const n = new Set(prev);
                            if (n.has(reviewKey)) n.delete(reviewKey);
                            else n.add(reviewKey);
                            persistMarkedReview(attemptId, n);
                            return n;
                          });
                        }}
                        className={`inline-flex items-center gap-2 text-sm font-medium rounded-md px-3 py-2 border ${
                          marked.has(reviewKey)
                            ? "border-blue-500 bg-blue-50 text-blue-900"
                            : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                        Mark for Review
                      </button>
                    </div>

                    {dashedRule}

                    {(currentQuestion.image || currentQuestion.prompt?.imageUrl) && <img src={resolveExamImage(currentQuestion.image || currentQuestion.prompt.imageUrl)} alt="Question" className="mt-4 max-h-80 max-w-full object-contain" />}
                    {promptText(currentQuestion) && (
                      <div className="mt-4 text-[15px] text-slate-900 leading-relaxed">
                        <FormattedText text={promptText(currentQuestion)} />
                      </div>
                    )}

                    {currentQuestion.qtype === "MCQ_SINGLE" && (
                      <div className="mt-6 space-y-3">
                        {(currentQuestion.options?.choices || []).map((choice: string, idx: number) => {
                          const val = answers[currentSection.id]?.[currentQuestion.id];
                          const selected = val === idx;
                          const crossed = eliminated[currentQuestion.id]?.has(idx) ?? false;
                          return (
                            <div
                              key={idx}
                              className={`flex items-stretch gap-2 rounded-lg border transition-colors ${
                                selected
                                  ? "border-blue-600 ring-1 ring-blue-600 bg-blue-50/60"
                                  : crossed
                                  ? "border-slate-200 bg-slate-100 opacity-70"
                                  : "border-slate-300 bg-white hover:border-slate-400"
                              }`}
                            >
                              <button
                                type="button"
                                disabled={lockedModules.has(currentSection.id) || crossed}
                                onClick={() => setAnswer(currentQuestion.id, idx)}
                                className="flex-1 text-left px-4 py-3 flex gap-3 min-w-0"
                              >
                                <span className="font-semibold text-slate-700 shrink-0">
                                  {String.fromCharCode(65 + idx)}:
                                </span>
                                <span className={`text-[15px] ${crossed ? "text-slate-500 line-through" : "text-slate-900"}`}>
                                  <FormattedText text={choice} />
                                  {currentQuestion.options?.choiceImages?.[idx] && <img src={resolveExamImage(currentQuestion.options.choiceImages[idx])} alt={`Option ${String.fromCharCode(65 + idx)}`} className="mt-2 max-h-64 max-w-full object-contain" />}
                                </span>
                              </button>
                              <button
                                type="button"
                                title="Eliminate answer"
                                onClick={() => toggleEliminated(currentQuestion.id, idx)}
                                className="shrink-0 px-3 flex items-center border-l border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                              >
                                <Strikethrough className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {currentQuestion.qtype === "SHORT_TEXT" && (
                      <div className="mt-6">
                        <input
                          value={answers[currentSection.id]?.[currentQuestion.id] ?? ""}
                          onChange={(e) => setAnswer(currentQuestion.id, e.target.value)}
                          disabled={lockedModules.has(currentSection.id) || savingModule || submitting}
                          placeholder="Enter your answer"
                          className="w-full px-4 py-3 border border-slate-300 rounded-lg text-base"
                        />
                      </div>
                    )}

                    {currentQuestion.qtype !== "MCQ_SINGLE" && currentQuestion.qtype !== "SHORT_TEXT" && (
                      <p className="mt-6 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                        This module supports MCQ (single) and Short Answer for now. Question type: {currentQuestion.qtype}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0 w-full flex gap-0 border border-slate-200 rounded-lg overflow-hidden shadow-sm">
                <div
                  className={`w-1/2 min-w-0 border-r border-slate-200 bg-slate-50/80 overflow-y-auto p-6 ${
                    annotateMode ? "[&::selection]:bg-amber-200" : ""
                  }`}
                >
                  <QuestionImage imageUrl={currentQuestion?.image || currentQuestion?.prompt?.imageUrl} />
                  {passageText ? (
                    structured ? (
                      <StructuredFormattedText text={passageText} showQuestion={false} />
                    ) : (
                      <div className="text-[15px] leading-relaxed text-slate-800">
                        <FormattedText text={passageText} />
                      </div>
                    )
                  ) : !(currentQuestion?.image || currentQuestion?.prompt?.imageUrl) ? (
                    <p className="text-slate-500 text-sm">No passage for this item.</p>
                  ) : null}
                </div>
                <div className="w-1/2 min-w-0 flex flex-col bg-white overflow-y-auto">
                  {currentQuestion && currentSection && (
                    <div className="p-6 flex flex-col flex-1 min-h-0">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-9 h-9 bg-slate-900 text-white text-sm font-semibold flex items-center justify-center rounded">
                          {qIndex + 1}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setMarked((prev) => {
                              const n = new Set(prev);
                              if (n.has(reviewKey)) n.delete(reviewKey);
                              else n.add(reviewKey);
                              persistMarkedReview(attemptId, n);
                              return n;
                            });
                          }}
                          className={`inline-flex items-center gap-2 text-sm font-medium rounded-md px-3 py-2 border ${
                            marked.has(reviewKey)
                              ? "border-blue-500 bg-blue-50 text-blue-900"
                              : "border-slate-300 text-slate-800 hover:bg-slate-50"
                          }`}
                        >
                          <Bookmark className="w-4 h-4" />
                          Mark for Review
                        </button>
                      </div>
                      {dashedRule}
                      {(derivedStem || promptText(currentQuestion)) && (
                        <p className="mt-4 text-[15px] text-slate-900 leading-relaxed">
                          <FormattedText text={derivedStem || promptText(currentQuestion)} />
                        </p>
                      )}
                      {currentQuestion.qtype === "MCQ_SINGLE" && (
                        <div className="mt-6 space-y-3 flex-1">
                          {(currentQuestion.options?.choices || []).map((choice: string, idx: number) => {
                            const val = answers[currentSection.id]?.[currentQuestion.id];
                            const selected = val === idx;
                            const crossed = eliminated[currentQuestion.id]?.has(idx) ?? false;
                            return (
                              <div
                                key={idx}
                                className={`flex items-stretch gap-2 rounded-lg border transition-colors ${
                                  selected
                                    ? "border-blue-600 ring-1 ring-blue-600 bg-blue-50/60"
                                    : crossed
                                    ? "border-slate-200 bg-slate-100 opacity-70"
                                    : "border-slate-300 bg-white hover:border-slate-400"
                                }`}
                              >
                                <button
                                  type="button"
                                  disabled={lockedModules.has(currentSection.id) || crossed}
                                  onClick={() => setAnswer(currentQuestion.id, idx)}
                                  className="flex-1 text-left px-4 py-3 flex gap-3 min-w-0"
                                >
                                  <span className="font-semibold text-slate-700 shrink-0">
                                    {String.fromCharCode(65 + idx)}:
                                  </span>
                                  <span className={`text-[15px] ${crossed ? "text-slate-500 line-through" : "text-slate-900"}`}>
                                    <FormattedText text={choice} />
                                    {currentQuestion.options?.choiceImages?.[idx] && (
                                      <img src={resolveExamImage(currentQuestion.options.choiceImages[idx])} alt={`Option ${String.fromCharCode(65 + idx)}`} className="mt-2 max-h-64 max-w-full object-contain" />
                                    )}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  title="Eliminate answer"
                                  onClick={() => toggleEliminated(currentQuestion.id, idx)}
                                  className="shrink-0 px-3 flex items-center border-l border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                                >
                                  <Strikethrough className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {currentQuestion.qtype === "SHORT_TEXT" && (
                        <div className="mt-6">
                          <input
                            value={answers[currentSection.id]?.[currentQuestion.id] ?? ""}
                            onChange={(e) => setAnswer(currentQuestion.id, e.target.value)}
                            disabled={lockedModules.has(currentSection.id) || savingModule || submitting}
                            placeholder="Enter your answer"
                            className="w-full px-4 py-3 border border-slate-300 rounded-lg text-base"
                          />
                        </div>
                      )}
                      {currentQuestion.qtype !== "MCQ_SINGLE" && currentQuestion.qtype !== "SHORT_TEXT" && (
                        <p className="mt-6 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                          This sample UI currently supports multiple choice (single) and Short Answer. Question type: {currentQuestion.qtype}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="shrink-0 px-6 pb-6 pt-2">
        {dashedRule}
        <div className="w-full grid grid-cols-3 items-center gap-4 pt-2">
          <div />
          <div className="flex justify-center">
            {!isBreak && questions.length > 0 && currentSection ? (
              <div className="inline-flex items-stretch rounded-full bg-slate-900 text-white text-sm font-medium overflow-hidden shadow-md ring-1 ring-slate-900/20">
                <span
                  className="px-4 py-2.5 flex items-center border-r border-white/15 tabular-nums"
                  aria-hidden
                >
                  Question {qIndex + 1} of {questions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuestionNavModal(true)}
                  className="px-4 py-2.5 flex items-center gap-2 bg-slate-800 hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 text-white min-w-[7.5rem] justify-center transition-colors"
                  aria-expanded={showQuestionNavModal}
                  aria-haspopup="dialog"
                  aria-label="Open question navigator"
                >
                  <span>Question {qIndex + 1}</span>
                  <ChevronDown className="w-4 h-4 shrink-0 opacity-90" />
                </button>
              </div>
            ) : (
              <span className="text-sm text-slate-400">—</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isBreak || qIndex <= 0}
              onClick={() => setQIndex((i) => Math.max(0, i - 1))}
              className="px-5 py-2.5 rounded-full text-sm font-semibold bg-sky-100 text-sky-900 hover:bg-sky-200 disabled:opacity-40 disabled:pointer-events-none"
            >
              Back
            </button>
            {!isBreak && questions.length > 0 && (
              <>
                {qIndex < questions.length - 1 && !(moduleIndex === sortedSections.length - 1 && lockedModules.has(currentSection!.id)) ? (
                  <button
                    type="button"
                    disabled={lockedModules.has(currentSection!.id)}
                    onClick={() =>
                      setQIndex((i) =>
                        Math.min(questions.length - 1, i + 1)
                      )
                    }
                    className="inline-flex items-center gap-1 px-6 py-2.5 rounded-full text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={
                      submitting || savingModule ||
                      (moduleIndex !== sortedSections.length - 1 && lockedModules.has(currentSection!.id))
                    }
                    onClick={() => {
                      if (moduleIndex === sortedSections.length - 1) {
                        setShowSubmitExam(true);
                      } else {
                        setShowSubmitModuleModal(true);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-6 py-2.5 rounded-full text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    {moduleIndex === sortedSections.length - 1
                      ? "Submit exam"
                      : "Submit module"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </footer>

      {showSubmitModuleModal && currentSection && !isBreak && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 border border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Submit this module?
            </h3>
            <p className="text-sm text-slate-600 mb-4">
              After you submit <span className="font-medium">{currentSection.title}</span>, you{" "}
              <span className="font-semibold">cannot return</span> to it.
            </p>

            <div className="space-y-3 mb-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium text-slate-900">Unanswered</div>
                  <div className="text-sm font-semibold text-slate-900 tabular-nums">
                    {currentModuleStats.unanswered.length}
                  </div>
                </div>
                {currentModuleStats.unanswered.length > 0 && (
                  <div className="mt-2 text-xs text-slate-600">
                    Questions: {currentModuleStats.unanswered.slice(0, 30).join(", ")}
                    {currentModuleStats.unanswered.length > 30 ? " …" : ""}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium text-slate-900">Marked for review</div>
                  <div className="text-sm font-semibold text-slate-900 tabular-nums">
                    {currentModuleStats.markedForReview.length}
                  </div>
                </div>
                {currentModuleStats.markedForReview.length > 0 && (
                  <div className="mt-2 text-xs text-slate-600">
                    Questions: {currentModuleStats.markedForReview.slice(0, 30).join(", ")}
                    {currentModuleStats.markedForReview.length > 30 ? " …" : ""}
                  </div>
                )}
              </div>
            </div>

            {(currentModuleStats.unanswered.length > 0 || currentModuleStats.markedForReview.length > 0) && (
              <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Please double-check these items before submitting. {data?.isHomework ? 'You can submit when you are ready.' : 'Once submitted, this module is locked.'}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50"
                onClick={() => setShowSubmitModuleModal(false)}
              >
                Go back
              </button>
              <button
                type="button"
                disabled={lockedModules.has(currentSection.id) || savingModule || submitting}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                onClick={() => {
                  setShowSubmitModuleModal(false);
                  void handleSubmitModule();
                }}
              >
                Submit module
              </button>
            </div>
          </div>
        </div>
      )}

      {showQuestionNavModal && currentSection && !isBreak && questions.length > 0 && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
          role="presentation"
          onClick={() => setShowQuestionNavModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sat-qnav-title"
            className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[min(80vh,520px)] flex flex-col border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
              <h2
                id="sat-qnav-title"
                className="text-base font-semibold text-slate-900"
              >
                Questions in this module
              </h2>
              <button
                type="button"
                onClick={() => setShowQuestionNavModal(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-4">
              {(() => {
                const perRow = 10;
                const rows: Array<Array<{ q: (typeof questions)[number]; i: number }>> = [];
                for (let i = 0; i < questions.length; i += perRow) {
                  rows.push(
                    questions.slice(i, i + perRow).map((q, idx) => ({
                      q,
                      i: i + idx,
                    }))
                  );
                }

                return (
                  <div className="space-y-3">
                    {rows.map((row, rowIdx) => {
                      const isLast = rowIdx === rows.length - 1;
                      const needsCenter = isLast && row.length < perRow;
                      return (
                        <div
                          key={rowIdx}
                          className={`flex gap-2 ${needsCenter ? "justify-center" : "justify-start"}`}
                        >
                          {row.map(({ q, i }) => {
                            const rk = reviewKeyFor(currentSection.id, q.id);
                            const answered = isAnsweredForQuestion(answers[currentSection.id], q);
                            const forReview = marked.has(rk);
                            const isCurrent = i === qIndex;

                            return (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() => {
                                  setQIndex(i);
                                  setShowQuestionNavModal(false);
                                }}
                                className={[
                                  "relative w-10 h-10 rounded-md border text-sm font-semibold tabular-nums transition-colors",
                                  "flex items-center justify-center",
                                  isCurrent
                                    ? "border-blue-600 bg-blue-50 text-blue-900"
                                    : answered
                                    ? "border-slate-200 bg-emerald-100/70 text-slate-800 hover:bg-emerald-100 hover:border-slate-300"
                                    : "border-slate-200 bg-rose-100/70 text-slate-800 hover:bg-rose-100 hover:border-slate-300",
                                ].join(" ")}
                                aria-label={`Question ${i + 1}${answered ? ", answered" : ", not answered"}${forReview ? ", marked for review" : ""}`}
                              >
                                {i + 1}

                                {/* Mark for review */}
                                {forReview && (
                                  <span
                                    className="absolute -right-1 -top-1 w-4 h-4 rounded-full bg-white border border-slate-200 flex items-center justify-center shadow-sm"
                                    title="Marked for review"
                                  >
                                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {showSubmitExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Submit entire exam?
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              You will not be able to change your answers after submitting.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50"
                onClick={() => setShowSubmitExam(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || savingModule}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                onClick={() => void handleSubmitExamConfirm()}
              >
                {submitting ? "Submitting…" : "Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
