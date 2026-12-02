"use client";
import {formatScore} from "@/lib/score-display";

import { textAnswersMatch } from '@/lib/answer-text';
import { useEffect, useState, type MouseEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { attemptRunnerPath } from "@/lib/attempt-runner-path";
import { 
  XCircle, 
  Award, 
  ArrowLeft,
  BarChart3,
  X,
  FileCheck,
  Users,
  CheckCircle2,
  Edit2,
  Save,
  FileText,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import Sidebar from "@/components/dashboard/Sidebar";
import { WritingAiFeedbackCard } from "@/components/attempts/WritingAiFeedbackCard";
import { SpeakingRecordingsReview, requestSavedTranscript, type SpeakingRecordingReview } from "@/components/attempts/SpeakingRecordingsReview";
import { ExamCoinRewardBanner } from "@/components/coins/ExamCoinRewardBanner";
import FormattedText from "@/components/FormattedText";
import {
  resolveSpeakingAudioSrc,
  speakingAnswerAudioUrl,
  speakingAnswerText,
} from "@/lib/speaking-answer";

interface ResultsData {
  writingGradingPending?: boolean;
  writingScoreBreakdown?: { generalBreakdown?: Array<{ type: string; maximum: number; points: number | null; questions: number }>; generalWritingPercent?: number; generalObjectivePercent?: number | null };
  generalSpeaking?: { score: number; feedback: string; scoredAt: string };
  generalWriting?: Array<{ questionId: string; sectionId: string; title: string; score: number; feedback: string }>;

  homeworkReview?: Array<{ id: string; title: string; questions: Array<{
    id: string; prompt: string; answer: string; correctAnswer: string | null; correct: boolean | null; explanation: string;
  }> }>;
  speakingRecordings?: SpeakingRecordingReview[];
  attemptId: string;
  examTitle: string;
  examCategory?: string;
  studentName: string;
  submittedAt: string | null;
  status: string;
  reviewOnly?: boolean;
  role: "STUDENT" | "TEACHER" | "PARENT";
  coinReward?: { amount: number; earnedAt: string } | null;
  placementLevel?: string | null;
  placementBreakdown?: {
    strategy?: string;
    overallPercent?: number;
    totalCorrect?: number;
    totalQuestions?: number;
    byLevel?: Record<
      string,
      { correct: number; total: number; earned?: number; maxScore?: number }
    >;
    minAccuracy?: number;
    level?: string;
  } | null;
  summary: {
    totalCorrect: number;
    totalQuestions: number;
    totalPercentage: number | null;
    overallBand?: number | null;
    perSection?: Array<{
      id?: string;
      type: string;
      title: string;
      correct: number;
      total: number;
      percentage: number;
      bandScore?: number | null;
      listeningParts?: {
        s1: number;
        s2: number;
        s3: number;
        s4: number;
      };
    }>;
  };
  sections?: Array<{
    id?: string;
    type: string;
    title: string;
    correct: number;
    total: number;
    percentage: number;
    bandScore?: number | null;
    listeningParts?: {
      s1: number;
      s2: number;
      s3: number;
      s4: number;
    };
    questions: Array<{
      id: string;
      qtype: string;
      prompt: any;
      options: any;
      order: number;
      maxScore: number;
      image?: string | null;
      studentAnswer: any;
      correctAnswer: any;
      isCorrect: boolean;
      explanation: any;
    }>;
  }>;
  writingSubmission?: {
    id: string;
    task1Response: string;
    task2Response: string;
    wordCountTask1: number;
    wordCountTask2: number;
    aiTask1Overall: number | null;
    aiTask1TR: number | null;
    aiTask1CC: number | null;
    aiTask1LR: number | null;
    aiTask1GRA: number | null;
    aiTask1Feedback: string | null;
    aiTask2Overall: number | null;
    aiTask2TR: number | null;
    aiTask2CC: number | null;
    aiTask2LR: number | null;
    aiTask2GRA: number | null;
    aiTask2Feedback: string | null;
    aiScoredAt: string | null;
    overallBand?: number | null;
  } | null;
  /** IELTS Speaking AI scores (stored on AttemptSection.rubric.ieltsSpeakingAi) */
  speakingAi?: {
    overallBand: number;
    fluencyCoherence: number;
    lexicalResource: number;
    grammar: number;
    pronunciation: number | null;
    assessmentType?: "TRANSCRIPT_ONLY";
    part1: { band: number; feedback: string };
    part2: { band: number; feedback: string };
    part3: { band: number; feedback: string };
    overallFeedback: string;
    scoredAt: string;
  } | null;
}

/** Exam/API may return section type with different casing */
function isWritingSectionType(type: unknown): boolean {
  return String(type ?? "").toUpperCase() === "WRITING";
}

function isSpeakingSectionType(type: unknown): boolean {
  return String(type ?? "").toUpperCase() === "SPEAKING";
}

/**
 * IELTS reading prompts often store three passages under prompt.passage.part1|2|3.
 * Show only the passage that matches the question id (e.g. q-part2-...) so each
 * review card does not repeat all passages or only the first.
 */
function readingPassageTextForQuestion(q: {
  id?: string;
  prompt?: { passage?: unknown };
}): string {
  const passage = q.prompt?.passage;
  if (passage == null) return "";
  if (typeof passage === "object" && passage !== null) {
    const o = passage as Record<string, unknown>;
    const m = String(q.id || "").match(/part(\d)/i);
    const partKey = m ? `part${m[1]}` : null;
    if (partKey && o[partKey] != null && String(o[partKey]).trim() !== "") {
      return String(o[partKey]);
    }
    const ordered = (["part1", "part2", "part3"] as const)
      .map((k) => o[k])
      .filter((x) => x != null && String(x).trim() !== "");
    if (ordered.length > 0) return ordered.map(String).join("\n\n");
    return Object.values(o)
      .filter((v): v is string => typeof v === "string" && v.trim() !== "")
      .join("\n\n");
  }
  return String(passage);
}

/** Returns true if the studentVal matches one of the accepted answers for a HTML_CSS field. */
function isHtmlCssFieldCorrect(
  fieldSpec: { type?: string; accepted?: string[] } | undefined,
  studentVal: unknown,
): boolean {
  if (!fieldSpec) return false;
  if (fieldSpec.type === "checkbox") {
    const expected = (fieldSpec.accepted?.[0] || "false").toLowerCase() === "true";
    const got =
      studentVal === true ||
      studentVal === "true" ||
      studentVal === 1 ||
      studentVal === "1";
    return got === expected;
  }
  const gotStr = studentVal == null ? "" : String(studentVal);
  if (!gotStr.trim()) return false;
  const accepted = fieldSpec.accepted || [];
  return accepted.some((a) => textAnswersMatch(gotStr, a));
}

/** Saved AI writing band (DB); prefers overallBand, else average of tasks */
function getPersistedWritingBand(
  ws: ResultsData["writingSubmission"] | null | undefined
): number | null {
  if (!ws) return null;
  if (ws.overallBand != null && !Number.isNaN(Number(ws.overallBand))) {
    return Number(ws.overallBand);
  }
  const t1 = ws.aiTask1Overall;
  const t2 = ws.aiTask2Overall;
  if (t1 != null && t2 != null) return (t1 + t2) / 2;
  if (t1 != null) return t1;
  if (t2 != null) return t2;
  return null;
}

function hasSavedAiWriting(
  ws: ResultsData["writingSubmission"] | null | undefined
): boolean {
  if (!ws) return false;
  if (ws.aiScoredAt) return true;
  return getPersistedWritingBand(ws) != null;
}

function getPersistedSpeakingBand(
  sa: ResultsData["speakingAi"] | null | undefined
): number | null {
  if (!sa) return null;
  if (sa.overallBand != null && !Number.isNaN(Number(sa.overallBand))) {
    return Number(sa.overallBand);
  }
  return null;
}

function hasSavedAiSpeaking(
  sa: ResultsData["speakingAi"] | null | undefined
): boolean {
  if (!sa) return false;
  if (sa.scoredAt) return true;
  return getPersistedSpeakingBand(sa) != null;
}

export default function AttemptResultsPage() {
  const params = useParams();
  const router = useRouter();
  const attemptId = params.attemptId as string;

  const [data, setData] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSection, setSelectedSection] = useState<any>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);
  const [editedAnswers, setEditedAnswers] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [showReviewRestrictedModal, setShowReviewRestrictedModal] = useState(false);
  const [checkingWithAI, setCheckingWithAI] = useState(false);
  const [checkingSpeakingAi, setCheckingSpeakingAi] = useState(false);

  useEffect(() => {
    fetchResults();
  }, [attemptId]);

  const fetchResults = async () => {
    try {
      // Add timestamp to prevent caching
      const timestamp = new Date().getTime();
      const res = await fetch(`/api/attempts/${attemptId}/results?t=${timestamp}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
        },
      });
      const json = await res.json();
      if (!res.ok) {
        // Attempt not submitted: redirect to run page so user can continue
        if (json.error === "Attempt not submitted yet") {
          router.replace(
            attemptRunnerPath(attemptId, json.examCategory)
          );
          return;
        }
        // Auth error: redirect to login
        if (res.status === 401 || json.error === "Unauthorized") {
          router.replace("/auth/login");
          return;
        }
        throw new Error(json.error || "Failed to load results");
      }

      setData(json);
    } catch (err: any) {
      console.error(err);
      const msg = err.message || "Failed to load results";
      // Don't alert for redirects we already handled
      if (msg !== "Attempt not submitted yet" && msg !== "Unauthorized") {
        alert(msg);
      }
      router.push("/dashboard/student/exams");
    } finally {
      setLoading(false);
    }
  };

  const openSectionModal = (section: any) => {
    if (data && data.role === "TEACHER") {
      setSelectedSection(section);
      setShowModal(true);
      document.body.style.overflow = 'hidden';
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedSection(null);
    setEditingQuestion(null);
    setEditedAnswers({});
    document.body.style.overflow = 'unset';
  };

  const handleEditAnswer = (questionId: string, currentAnswer: any) => {
    // Find the question
    const question = data?.sections
      ?.flatMap(s => s.questions || [])
      .find(q => q.id === questionId);
    
    if (!question) {
      alert('Question not found');
      return;
    }
    
    let answerToEdit = currentAnswer;
    
    // For MCQ_SINGLE/SELECT: convert text to index if needed
    if ((question.qtype === "MCQ_SINGLE" || question.qtype === "SELECT" || question.qtype === "INLINE_SELECT")) {
      if (typeof currentAnswer === "string") {
        const choices = question.options?.choices || [];
        const index = choices.findIndex((c: string) => c === currentAnswer);
        answerToEdit = index >= 0 ? index : undefined;
      } else if (typeof currentAnswer === "number") {
        answerToEdit = currentAnswer;
      } else {
        answerToEdit = undefined;
      }
    }
    // For FILL_IN_BLANK: ensure it's an object
    else if (question.qtype === "FILL_IN_BLANK") {
      if (!currentAnswer || typeof currentAnswer !== "object" || Array.isArray(currentAnswer)) {
        answerToEdit = {};
      } else {
        answerToEdit = currentAnswer;
      }
    }

    setEditingQuestion(questionId);
    setEditedAnswers({ [questionId]: answerToEdit });
  };

  const handleCancelEdit = () => {
    setEditingQuestion(null);
    setEditedAnswers({});
  };

  /** Persists scores in DB via API; one click — next visits load saved grades */
  const handlePersistWritingAiScore = async (e?: MouseEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    setCheckingWithAI(true);
    try {
      const res = await fetch(`/api/attempts/${attemptId}/writing/ai-score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to score writing with AI");
      }
      await fetchResults();
      if (!json.cached) {
        // Saved successfully; list + “AI Writing Assessment” update from DB
      }
    } catch (error: any) {
      console.error("AI writing score error:", error);
      alert(error.message || "Failed to score writing with AI");
    } finally {
      setCheckingWithAI(false);
    }
  };

  const handlePersistSpeakingAiScore = async (e?: MouseEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    setCheckingSpeakingAi(true);
    try {
      const recordings = data?.speakingRecordings || [];
      for (const recording of recordings) {
        if (speakingAnswerAudioUrl(recording.answer) && !speakingAnswerText(recording.answer)) {
          await requestSavedTranscript(attemptId, recording.questionId);
        }
      }
      const res = await fetch(`/api/attempts/${attemptId}/speaking/ai-score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: Boolean(data?.speakingAi || data?.generalSpeaking) }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to score speaking with AI");
      }
      await fetchResults();
    } catch (error: any) {
      console.error("AI speaking score error:", error);
      alert(error.message || "Failed to score speaking with AI");
    } finally {
      setCheckingSpeakingAi(false);
    }
  };

  const handleSaveAnswer = async (questionId: string, qtype: string) => {
    if (!selectedSection || !data) {
      alert('Error: Missing section or data');
      return;
    }
    
    // Get the answer from editedAnswers, or keep the original if not edited
    let answerToSave = editedAnswers[questionId];
    
    // If answer is not in editedAnswers, use the original student answer
    if (answerToSave === undefined) {
      const question = data.sections
        ?.flatMap(s => s.questions || [])
        .find(q => q.id === questionId);
      answerToSave = question?.studentAnswer;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/attempts/${attemptId}/update-answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionType: selectedSection.type,
          questionId,
          answer: answerToSave,
        }),
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save answer');
      }

      // Close edit mode
      setEditingQuestion(null);
      setEditedAnswers({});
      
      // Refresh the data
      await fetchResults();
      
      alert('Answer saved successfully!');
    } catch (error: any) {
      console.error('❌ SAVE ERROR:', error);
      alert('Error: ' + (error.message || 'Failed to save answer'));
    } finally {
      setSaving(false);
    }
  };

  const formatAnswer = (qtype: string, answer: any, options: any): string => {
    // Special handling for FILL_IN_BLANK BEFORE the general check
    if (qtype === "FILL_IN_BLANK") {
      // For student answer (object with blank indices)
      if (typeof answer === "object" && answer !== null && !Array.isArray(answer)) {
        // Get all keys and sort them numerically
        const keys = Object.keys(answer).sort((a, b) => parseInt(a) - parseInt(b));
        
        // If empty object or no keys
        if (keys.length === 0) {
          return "No answer";
        }
        
        // Check if all values are empty/undefined/null
        const hasAnyValue = keys.some(key => {
          const val = answer[key];
          return val !== null && val !== undefined && String(val).trim() !== '';
        });
        
        if (!hasAnyValue) {
          return "No answer";
        }
        
        // Convert { "0": "answer1", "1": "answer2" } to numbered list
        const formatted = keys.map((key) => {
          const val = answer[key];
          const blankNum = parseInt(key) + 1;
          if (val === null || val === undefined || String(val).trim() === '') {
            return `${blankNum}. (empty)`;
          }
          return `${blankNum}. ${String(val).trim()}`;
        }).join(", ");

        return formatted;
      }
      // For correct answer (array of alternatives)
      if (Array.isArray(answer)) {
        return answer.map((alternatives, idx) => {
          if (Array.isArray(alternatives)) {
            return `${idx + 1}. ${alternatives.join(" / ")}`;
          }
          return `${idx + 1}. ${alternatives}`;
        }).join(", ");
      }
      return "No answer";
    }

    // Speaking: answers are transcribed text (string) or legacy { audioUrl }
    if (qtype === "SPEAKING_RECORDING") {
      if (typeof answer === "string" && answer.trim()) {
        return answer.trim();
      }
      if (answer && typeof answer === "object" && !Array.isArray(answer)) {
        const o = answer as { text?: string; audioUrl?: string };
        if (typeof o.text === "string" && o.text.trim()) return o.text.trim();
        if (o.audioUrl) return ""; // audio player rendered separately in the UI
      }
      return "No recording";
    }
    
    // General check for other question types
    if (!answer && answer !== 0 && answer !== false) {
      return "No answer";
    }

    switch (qtype) {
      case "TF":
        return answer ? "True" : "False";
      case "TF_NG":
        if (typeof answer === "string") {
          const upper = answer.toUpperCase();
          if (upper === "TRUE") return "True";
          if (upper === "FALSE") return "False";
          if (upper === "NOT_GIVEN") return "Not Given";
        }
        return "No answer";
      case "MCQ_SINGLE":
      case "SELECT":
      case "INLINE_SELECT":
        // Answer can be either a number (index) or already converted text
        if (typeof answer === "number" && options?.choices?.[answer]) {
          return options.choices[answer];
        }
        if (typeof answer === "string") {
          return answer; // Already converted to text by API
        }
        return answer !== undefined && answer !== null ? `Option ${answer}` : "No answer";
      case "MCQ_MULTI":
        if (!Array.isArray(answer)) return "No answer";
        return answer.map((idx) => options?.choices?.[idx] || `Option ${idx}`).join(", ");
      case "GAP":
        return answer === null || answer === undefined || answer === "" ? "No answer" : String(answer);
      case "ORDER_SENTENCE":
        if (!Array.isArray(answer)) return "No answer";
        return answer.join(" → ");
      case "DND_GAP":
        if (typeof answer === "object" && answer !== null) {
          return Object.values(answer).join(", ");
        }
        return JSON.stringify(answer);
      case "SHORT_TEXT":
      case "ESSAY":
        return answer === null || answer === undefined || answer === "" ? "No answer" : String(answer);
      case "HTML_CSS":
        // Format HTML_CSS answers as field-by-field list
        if (typeof answer === "object" && answer !== null && !Array.isArray(answer)) {
          const fields = Object.entries(answer);
          if (fields.length === 0) return "No answer";
          
          return fields.map(([fieldName, value]) => {
            const displayValue = value === null || value === undefined || String(value).trim() === '' 
              ? "(empty)" 
              : String(value);
            return `${fieldName}: ${displayValue}`;
          }).join(", ");
        }
        return "No answer";
      case "IMAGE_INTERACTIVE":
        // For IMAGE_INTERACTIVE, the "answer" parameter could be either:
        // 1. Student answer (with selectedElementIds, inputValues, etc.)
        // 2. Correct answer key (with correctElementIds/correctHotspotIds)
        
        if (typeof answer === "object" && answer !== null) {
          const parts: string[] = [];
          const elements = options?.elements || options?.hotspots || [];
          
          // Check if this is an answer key (has correctElementIds or correctHotspotIds)
          const isAnswerKey = "correctElementIds" in answer || "correctHotspotIds" in answer;
          
          if (isAnswerKey) {
            // Display correct answer format
            const correctIds = answer.correctElementIds || answer.correctHotspotIds || [];
            
            // Show correct clickable elements
            if (correctIds.length > 0) {
              const correctLabels = correctIds.map((id: string) => {
                const element = elements.find((e: any) => e.id === id);
                return element ? element.label : id;
              });
              parts.push(correctLabels.join(", "));
            }
            
            // Show correct answers for input elements
            const inputElements = elements.filter((e: any) => e.type === "input" && e.correctAnswer);
            if (inputElements.length > 0) {
              const inputAnswers = inputElements.map((e: any) => 
                `${e.label}: "${e.correctAnswer}"`
              );
              parts.push(...inputAnswers);
            }
            
            return parts.length > 0 ? parts.join(" | ") : "No correct answer defined";
          }
          
          // Otherwise, display student answer format (existing logic)
          const allSelectedIds: string[] = [];
          const selectedElements = answer.selectedElementIds || answer.selectedHotspotIds || [];
          if (Array.isArray(selectedElements)) {
            allSelectedIds.push(...selectedElements);
          }
          
          if (answer.radioSelections && typeof answer.radioSelections === "object") {
            const radioIds = Object.values(answer.radioSelections).filter(id => typeof id === "string");
            allSelectedIds.push(...radioIds);
          }
          
          if (answer.checkboxSelections && Array.isArray(answer.checkboxSelections)) {
            allSelectedIds.push(...answer.checkboxSelections);
          }
          
          if (allSelectedIds.length > 0) {
            const selectedLabels = allSelectedIds.map((id: string) => {
              const element = elements.find((e: any) => e.id === id);
              return element ? element.label : id;
            });
            parts.push(selectedLabels.join(", "));
          }
          
          if (answer.inputValues && typeof answer.inputValues === "object") {
            const inputAnswers = Object.entries(answer.inputValues)
              .map(([elementId, value]) => {
                const element = elements.find((e: any) => e.id === elementId);
                const label = element?.label || elementId;
                return `${label}: "${value}"`;
              });
            if (inputAnswers.length > 0) {
              parts.push(...inputAnswers);
            }
          }
          
          return parts.length > 0 ? parts.join(" | ") : "No answer";
        }
        return "No answer";
      default:
        return JSON.stringify(answer);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Sidebar />
        <main className="lg:ml-72">
          <div className="max-w-7xl mx-auto px-6 py-8">
            {/* Header Skeleton */}
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-4">
                <div className="h-4 w-4 bg-gray-400 rounded animate-pulse"></div>
                <div className="h-4 bg-gray-400 rounded w-16 animate-pulse"></div>
              </div>
              <div className="h-8 bg-gray-400 rounded w-64 mb-2 animate-pulse"></div>
              <div className="h-4 bg-gray-400 rounded w-48 animate-pulse"></div>
            </div>

            {/* Overall Score Card Skeleton */}
            <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <div className="space-y-2">
                  <div className="h-5 bg-gray-400 rounded w-32 animate-pulse"></div>
                  <div className="h-4 bg-gray-400 rounded w-48 animate-pulse"></div>
                </div>
                <div className="text-right space-y-2">
                  <div className="h-10 bg-gray-400 rounded w-20 animate-pulse"></div>
                  <div className="h-4 bg-gray-400 rounded w-16 animate-pulse"></div>
                </div>
              </div>
              <div className="h-1 bg-gray-300 rounded-full w-full animate-pulse"></div>
            </div>

            {/* Section Results Skeleton */}
            <div className="mb-6">
              <div className="h-6 bg-gray-400 rounded w-32 mb-4 animate-pulse"></div>
              <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <ul className="divide-y divide-gray-100">
                  {[1, 2, 3, 4].map((i) => (
                    <li key={i} className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-gray-400 rounded-md animate-pulse"></div>
                          <div className="space-y-2">
                            <div className="h-5 bg-gray-400 rounded w-32 animate-pulse"></div>
                            <div className="h-4 bg-gray-400 rounded w-40 animate-pulse"></div>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="h-6 bg-gray-400 rounded w-12 animate-pulse"></div>
                          <div className="w-32 h-2 bg-gray-300 rounded-full animate-pulse"></div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Restricted Message Skeleton */}
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <div className="w-5 h-5 bg-gray-400 rounded animate-pulse"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-400 rounded w-32 animate-pulse"></div>
                  <div className="h-3 bg-gray-400 rounded w-full animate-pulse"></div>
                  <div className="h-3 bg-gray-400 rounded w-3/4 animate-pulse"></div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Sidebar />
        <main className="lg:ml-72 flex items-center justify-center min-h-screen">
          <p className="text-gray-500">Results not found</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen h-screen flex flex-col bg-gray-50">
      <Sidebar />
      <main className="lg:ml-72 flex-1 flex flex-col min-h-0">
        <div className="max-w-7xl mx-auto px-6 py-8 flex-1 flex flex-col min-h-0 w-full">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <h1 className="text-2xl font-semibold text-gray-900">{data.examTitle}</h1>
          <p className="text-gray-500">
            {data.submittedAt ? new Date(data.submittedAt).toLocaleDateString() : "Not submitted"}
            {data.role !== "STUDENT" && ` • ${data.studentName}`}
          </p>
        </div>

        {data.reviewOnly && <div role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900"><strong>Invalidated attempt — review only</strong><p>The overall score and answer checks below use saved answers. This result remains invalid and does not count as an official result.</p></div>}
        {/* STUDENT: Show only a friendly message, no scores or section details */}
        {data.homeworkReview ? (
          <div className="space-y-5">
            <h2 className="text-xl font-semibold">Homework review</h2>
            {data.homeworkReview.map(section => <section key={section.id} className="rounded-xl border bg-white p-5">
              <h3 className="mb-3 font-semibold">{section.title}</h3>
              {section.questions.map((q,i) => <article key={q.id} className="space-y-2 border-t py-4">
                <span className={q.correct === null ? "text-gray-600" : q.correct ? "text-green-700" : "text-red-700"}>
                  {q.correct === null ? "Teacher review" : q.correct ? "Correct" : "Incorrect"} · Question {i+1}
                </span>
                <FormattedText text={q.prompt} />
                <p>Your answer: {q.answer}</p>
                {q.correctAnswer !== null && <p>Accepted answer: {q.correctAnswer}</p>}
                {q.explanation && <div className="rounded-lg bg-indigo-50 p-3"><strong>Explanation</strong><FormattedText text={q.explanation} /></div>}
              </article>)}
            </section>)}
          </div>
        ) : data.role === "STUDENT" ? (
          <div className="flex-1 min-h-0 flex items-center justify-center py-12">
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-8 max-w-2xl w-full space-y-4">
              {data.coinReward && (
                <ExamCoinRewardBanner amount={data.coinReward.amount} />
              )}
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-[#303380]/10 flex items-center justify-center mb-6">
                  <FileCheck className="w-8 h-8 text-[#303380]" />
                </div>
                <h2 className="text-xl font-semibold text-gray-900 mb-3">
                  Exam submitted successfully
                </h2>
                <p className="text-gray-600 leading-relaxed mb-2">
                  Our teachers will check your answers and review your exam. You can expect to receive your results within one business day.
                </p>
                <p className="text-gray-500 text-sm">
                  We will contact you once the review is complete. Thank you for your patience.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
        {data.coinReward && (
          <ExamCoinRewardBanner amount={data.coinReward.amount} className="mb-6" />
        )}
        {data.examCategory === "PLACEMENT" && data.placementLevel && (
          <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="text-lg font-medium text-gray-900 mb-1">
                  Placement Test Result
                </h2>
                <p className="text-sm text-gray-600">
                  {data.summary.totalCorrect} out of {data.summary.totalQuestions} correct
                  {data.summary.totalPercentage != null
                    ? ` · ${formatScore(data.summary.totalPercentage)}%`
                    : ""}
                </p>
              </div>
              <div className="text-right">
                <div className="text-4xl font-bold text-[#303380] tabular-nums">
                  {data.placementLevel}
                </div>
                <div className="text-xs text-gray-500 mt-1 uppercase tracking-wide">
                  Final English Level
                </div>
              </div>
            </div>
            {data.placementBreakdown?.byLevel &&
              Object.keys(data.placementBreakdown.byLevel).length > 0 && (
                <div className="mt-5 border-t border-gray-100 pt-4">
                  <h3 className="text-sm font-medium text-gray-800 mb-2">
                    By CEFR band
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs text-gray-500">
                          <th className="py-1 pr-3 font-medium">Level</th>
                          <th className="py-1 pr-3 font-medium">Correct</th>
                          <th className="py-1 pr-3 font-medium">Total</th>
                          <th className="py-1 font-medium">Accuracy</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {["A1", "A2", "B1", "B1+", "B2"].map((lvl) => {
                          const stats =
                            data.placementBreakdown?.byLevel?.[
                              lvl as keyof NonNullable<
                                typeof data.placementBreakdown
                              >["byLevel"]
                            ];
                          if (!stats || stats.total <= 0) return null;
                          const pct = Math.round(
                            (stats.correct / stats.total) * 100
                          );
                          return (
                            <tr key={lvl}>
                              <td className="py-1.5 pr-3 font-medium text-gray-900">
                                {lvl}
                              </td>
                              <td className="py-1.5 pr-3 text-gray-700 tabular-nums">
                                {stats.correct}
                              </td>
                              <td className="py-1.5 pr-3 text-gray-700 tabular-nums">
                                {stats.total}
                              </td>
                              <td className="py-1.5 text-gray-700 tabular-nums">
                                {pct}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {typeof data.placementBreakdown.minAccuracy === "number" && (
                    <p className="mt-2 text-xs text-gray-500">
                      Pass threshold per band:{" "}
                      {Math.round(data.placementBreakdown.minAccuracy * 100)}%
                      {data.placementBreakdown.strategy ===
                      "overall_percent_fallback"
                        ? " · Overall-percent fallback used (questions had no CEFR tags)"
                        : " · Consecutive band mastery"}
                    </p>
                  )}
                </div>
              )}
          </div>
        )}
        {/* Overall Score Card */}
        <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-medium text-gray-900 mb-1">
                {data.summary.overallBand != null ? "Overall Band Score" : "Overall Score"}
              </h2>
              <p className="text-sm text-gray-600">
                {data.writingScoreBreakdown?.generalBreakdown ? 'Weighted section score · out of 100' : `${data.summary.totalCorrect} out of ${data.summary.totalQuestions} questions correct`}
                {data.summary.overallBand != null && (
                  <> · {formatScore(data.summary.totalPercentage)}%</>
                )}
              </p>
            </div>
            <div className="text-right">
              {data.summary.overallBand != null ? (
                <>
                  <div className="text-4xl font-bold text-[#303380] tabular-nums">
                    {data.summary.overallBand.toFixed(1)}
                  </div>
                  <div className="text-xs text-gray-500 mt-1 uppercase tracking-wide">
                    IELTS Band
                  </div>
                </>
              ) : (
                <>
                  <div className="text-3xl font-bold text-gray-900">{data.writingGradingPending ? 'Writing yoxlanışı gözlənilir' : `${formatScore(data.summary.totalPercentage ?? 0)}%`}</div>
                  {(data.summary.totalPercentage ?? 0) >= 75 && (
                    <div className="flex items-center gap-1 text-sm text-green-600 mt-1">
                      <Award className="w-4 h-4" />
                      Passed
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                backgroundColor:
                  data.summary.overallBand != null
                    ? data.summary.overallBand >= 6.5
                      ? "#22c55e"
                      : "#303380"
                    : (data.summary.totalPercentage ?? 0) >= 75
                      ? "#22c55e"
                      : "#303380",
                width: `${
                  data.summary.overallBand != null
                    ? Math.min(100, Math.round((data.summary.overallBand / 9) * 100))
                    : data.summary.totalPercentage
                }%`,
              }}
            ></div>
          </div>
        </div>

        {data.writingScoreBreakdown?.generalBreakdown && <div className="mb-5 grid gap-3 sm:grid-cols-5">{data.writingScoreBreakdown.generalBreakdown.map(b => <div key={b.type} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{b.type}</p><strong className="text-xl">{b.points == null ? 'Pending' : formatScore(b.points,1)} / {b.maximum}</strong><p className="text-xs text-slate-500">{b.questions} questions</p></div>)}</div>}
        {!data.writingScoreBreakdown?.generalBreakdown && data.writingScoreBreakdown?.generalWritingPercent != null && !data.writingGradingPending && <p className="mb-5 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
          Writing: {formatScore(data.writingScoreBreakdown.generalWritingPercent)}%
          {data.writingScoreBreakdown.generalObjectivePercent != null
            ? ` × 20% + digər suallar: ${formatScore(data.writingScoreBreakdown.generalObjectivePercent)}% × 80% = Overall ${formatScore(data.summary.totalPercentage)}%`
            : ` — Overall ${formatScore(data.summary.totalPercentage)}%`}
        </p>}
        {/* Section Results */}
        <div className="mb-6">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Section Results</h2>
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <ul className="divide-y divide-gray-100">
              {(data.summary.perSection || data.sections)?.map((section, index) => {
                const generalScores = (data.generalWriting || []).filter(a => a.sectionId === section.id);
                const isGeneralSpeaking = data.examCategory === 'GENERAL_ENGLISH' && isSpeakingSectionType(section.type);
                const generalScore = isGeneralSpeaking ? data.generalSpeaking?.score ?? null : generalScores.length ? Math.round(generalScores.reduce((sum, a) => sum + a.score, 0) / generalScores.length) : null;
                const writingBand = getPersistedWritingBand(data.writingSubmission);
                const showWritingAi = data.examCategory !== 'GENERAL_ENGLISH' && isWritingSectionType(section.type) && hasSavedAiWriting(data.writingSubmission);
                const speakingBand = getPersistedSpeakingBand(data.speakingAi);
                const showSpeakingAi = !isGeneralSpeaking && isSpeakingSectionType(section.type) && hasSavedAiSpeaking(data.speakingAi);
                // IELTS band derived from raw correct/total (Listening / Reading)
                const rawBand = section.bandScore;
                const aiSectionBand =
                  showWritingAi && writingBand != null
                    ? writingBand
                    : showSpeakingAi && speakingBand != null
                      ? speakingBand
                      : rawBand ?? null;
                const sectionBarPct = generalScore ?? (
                  aiSectionBand != null
                    ? Math.min(100, Math.round((aiSectionBand / 9) * 100))
                    : section.percentage);
                return (
                <li 
                  key={`${section.type}-${section.title ?? ""}-${index}`}
                  className={`p-4 hover:bg-gray-50 ${data.role === "TEACHER" ? "cursor-pointer" : ""}`}
                  onClick={() => openSectionModal(section)}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 bg-gray-100 rounded-md flex items-center justify-center shrink-0">
                        <BarChart3 className="w-5 h-5 text-gray-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 gap-y-1">
                          <h3 className="font-medium text-gray-900">{section.title}</h3>
                          {!data.reviewOnly && data.role === "TEACHER" && isWritingSectionType(section.type) && !showWritingAi && (
                            <button
                              type="button"
                              onClick={handlePersistWritingAiScore}
                              disabled={checkingWithAI}
                              className="inline-flex items-center gap-1.5 shrink-0 rounded-md bg-[#303380] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#252a6b] disabled:opacity-50"
                            >
                              {checkingWithAI ? (
                                <>
                                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                  AI…
                                </>
                              ) : (
                                <>
                                  <FileCheck className="h-3.5 w-3.5" />
                                  {isWritingSectionType(section.type) && generalScore != null ? 'Check again' : 'Check with AI'}
                                </>
                              )}
                            </button>
                          )}
                          {!data.reviewOnly && data.role === "TEACHER" && isSpeakingSectionType(section.type) && !showSpeakingAi && (
                            <button
                              type="button"
                              onClick={handlePersistSpeakingAiScore}
                              disabled={checkingSpeakingAi}
                              className="inline-flex items-center gap-1.5 shrink-0 rounded-md bg-[#303380] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#252a6b] disabled:opacity-50"
                            >
                              {checkingSpeakingAi ? (
                                <>
                                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                  AI…
                                </>
                              ) : (
                                <>
                                  <FileCheck className="h-3.5 w-3.5" />
                                  Check with AI
                                </>
                              )}
                            </button>
                          )}
                          {!data.reviewOnly && data.role === "TEACHER" && isWritingSectionType(section.type) && showWritingAi && writingBand != null && (
                            <span className="inline-flex items-center rounded-full bg-[#303380]/10 px-2.5 py-0.5 text-xs font-semibold text-[#303380]">
                              Band {writingBand.toFixed(1)} (saved)
                            </span>
                          )}
                          {!data.reviewOnly && data.role === "TEACHER" && isSpeakingSectionType(section.type) && showSpeakingAi && speakingBand != null && (
                            <span className="inline-flex items-center rounded-full bg-[#303380]/10 px-2.5 py-0.5 text-xs font-semibold text-[#303380]">
                              Band {speakingBand.toFixed(1)} (saved)
                            </span>
                          )}
                          {rawBand != null && !showWritingAi && !showSpeakingAi && (
                            <span className="inline-flex items-center rounded-full bg-[#303380]/10 px-2.5 py-0.5 text-xs font-semibold text-[#303380]">
                              Band {rawBand.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 mt-1">
                          {showWritingAi && writingBand != null ? (
                            <>
                              <span>AI writing • T1 {data.writingSubmission?.aiTask1Overall?.toFixed(1) ?? "—"} · T2 {data.writingSubmission?.aiTask2Overall?.toFixed(1) ?? "—"}</span>
                              <span>•</span>
                              <span>{section.type}</span>
                            </>
                          ) : showSpeakingAi && speakingBand != null && data.speakingAi ? (
                            <>
                              <span>
                                AI text estimate • Coherence {data.speakingAi.fluencyCoherence.toFixed(1)} · LR {data.speakingAi.lexicalResource.toFixed(1)} · GRA {data.speakingAi.grammar.toFixed(1)} · PR {data.speakingAi.pronunciation?.toFixed(1) ?? "Not assessed"}
                              </span>
                              <span>•</span>
                              <span>{section.type}</span>
                            </>
                          ) : (
                            <>
                              <span>
                                {isGeneralSpeaking ? 'Separate speaking assessment · excluded from overall' : data.examCategory === 'GENERAL_ENGLISH' && isWritingSectionType(section.type) ? (generalScore == null ? 'Awaiting writing assessment' : 'AI writing assessment · saved') : `${section.correct} / ${section.total} correct`}
                                {rawBand != null && <> · Band {rawBand.toFixed(1)}</>}
                              </span>
                              <span>•</span>
                              <span>{section.type}</span>
                            </>
                          )}
                        </div>
                        {/* IELTS Listening Part Breakdown (Teacher Only) */}
                        {data.role === "TEACHER" && section.type === "LISTENING" && section.listeningParts && (
                          <div className="flex items-center gap-2 mt-2 text-xs">
                            <span className="text-gray-500">Parts:</span>
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">P1: {section.listeningParts.s1}/10</span>
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">P2: {section.listeningParts.s2}/10</span>
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">P3: {section.listeningParts.s3}/10</span>
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">P4: {section.listeningParts.s4}/10</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        {aiSectionBand != null ? (
                          <div className="text-xl font-semibold text-[#303380]">
                            {aiSectionBand.toFixed(1)}
                          </div>
                        ) : (
                          <div className="text-xl font-semibold text-gray-900">{data.examCategory === 'GENERAL_ENGLISH' && (isWritingSectionType(section.type) || isGeneralSpeaking) && generalScore == null ? 'Pending' : `${generalScore ?? section.percentage}%`}</div>
                        )}
                      </div>
                      <div className="w-32">
                        <div className="relative w-full rounded-full h-2 bg-gray-200">
                          <div
                            className="h-2 rounded-full transition-all duration-500"
                            style={{
                              backgroundColor: aiSectionBand != null
                                ? (aiSectionBand >= 6.5 ? '#22c55e' : '#303380')
                                : (section.percentage >= 75 ? '#22c55e' : '#303380'),
                              width: `${sectionBarPct}%`
                            }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
              })}
            </ul>
          </div>
        </div>

        {/* AI Writing Scores (Teacher Only) — same structure as before; light visual polish only */}
        {data.generalSpeaking && <section className="mb-6 rounded-xl border border-indigo-200 bg-indigo-50 p-6"><h2 className="text-lg font-semibold">Speaking · {data.generalSpeaking.score}/100</h2><p className="text-sm text-indigo-800">Separate transcript assessment — not included in overall. Pronunciation is not assessed.</p><p className="mt-3 whitespace-pre-wrap">{data.generalSpeaking.feedback}</p></section>}
        {!!data.generalWriting?.length && <section className="mb-6 rounded-xl border bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold">General English — AI Writing Assessment</h2>
          <p className="mb-4 text-sm text-gray-500">Writing contributes 20% and objective questions 80% of the overall score. Writing-only tests use the writing score.</p>
          {data.generalWriting.map((assessment, index) => <article key={assessment.questionId} className="border-t py-4">
            <h3 className="font-semibold">{assessment.title} · Essay {index + 1} — {assessment.score}/100</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{assessment.feedback}</p>
          </article>)}
        </section>}
        {data.examCategory !== 'GENERAL_ENGLISH' && data.writingSubmission && data.writingSubmission.aiScoredAt && (
          <div className="mb-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-md ring-1 ring-slate-100/80">
              {/* Top accent + title row */}
              <div className="h-1 bg-gradient-to-r from-[#303380] via-[#4548a8] to-[#303380]" />
              <div className="flex items-start gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white px-5 py-4 sm:px-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#303380]/10">
                  <Sparkles className="h-5 w-5 text-[#303380]" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold tracking-tight text-gray-900">
                    AI Writing Assessment
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Band scores by criterion and full AI feedback (Tasks 1 &amp; 2)
                  </p>
                </div>
              </div>

              <div className="space-y-8 p-5 sm:p-6">
                {/* Task 1 Scores */}
                {data.writingSubmission.aiTask1Overall && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5 shadow-sm">
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="text-base font-semibold text-gray-900">Task 1 - AI Score</h3>
                      <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#303380] px-4 py-1.5 text-sm font-bold text-white shadow-sm">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-white/80">
                          Band
                        </span>
                        <span className="tabular-nums">
                          {data.writingSubmission.aiTask1Overall.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                      <div className="rounded-xl border border-blue-200/80 bg-blue-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-blue-800/80">
                          Task Response
                        </div>
                        <div className="text-xl font-bold tabular-nums text-blue-700">
                          {data.writingSubmission.aiTask1TR?.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-emerald-800/80">
                          Coherence &amp; Cohesion
                        </div>
                        <div className="text-xl font-bold tabular-nums text-emerald-700">
                          {data.writingSubmission.aiTask1CC?.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-violet-200/80 bg-violet-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-violet-800/80">
                          Lexical Resource
                        </div>
                        <div className="text-xl font-bold tabular-nums text-violet-700">
                          {data.writingSubmission.aiTask1LR?.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-amber-800/80">
                          Grammar
                        </div>
                        <div className="text-xl font-bold tabular-nums text-amber-800">
                          {data.writingSubmission.aiTask1GRA?.toFixed(1)}
                        </div>
                      </div>
                    </div>
                    {data.writingSubmission.aiTask1Feedback && (
                      <WritingAiFeedbackCard
                        feedback={data.writingSubmission.aiTask1Feedback}
                      />
                    )}
                  </div>
                )}

                {/* Task 2 Scores */}
                {data.writingSubmission.aiTask2Overall && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5 shadow-sm">
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="text-base font-semibold text-gray-900">Task 2 - AI Score</h3>
                      <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#303380] px-4 py-1.5 text-sm font-bold text-white shadow-sm">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-white/80">
                          Band
                        </span>
                        <span className="tabular-nums">
                          {data.writingSubmission.aiTask2Overall.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                      <div className="rounded-xl border border-blue-200/80 bg-blue-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-blue-800/80">
                          Task Response
                        </div>
                        <div className="text-xl font-bold tabular-nums text-blue-700">
                          {data.writingSubmission.aiTask2TR?.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-emerald-800/80">
                          Coherence &amp; Cohesion
                        </div>
                        <div className="text-xl font-bold tabular-nums text-emerald-700">
                          {data.writingSubmission.aiTask2CC?.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-violet-200/80 bg-violet-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-violet-800/80">
                          Lexical Resource
                        </div>
                        <div className="text-xl font-bold tabular-nums text-violet-700">
                          {data.writingSubmission.aiTask2LR?.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/90 p-3.5 shadow-sm transition-shadow hover:shadow-md">
                        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-amber-800/80">
                          Grammar
                        </div>
                        <div className="text-xl font-bold tabular-nums text-amber-800">
                          {data.writingSubmission.aiTask2GRA?.toFixed(1)}
                        </div>
                      </div>
                    </div>
                    {data.writingSubmission.aiTask2Feedback && (
                      <WritingAiFeedbackCard
                        feedback={data.writingSubmission.aiTask2Feedback}
                      />
                    )}
                  </div>
                )}

                <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-center">
                  <p className="text-xs text-slate-500">
                    AI assessment completed at{" "}
                    <span className="font-medium text-slate-600">
                      {new Date(data.writingSubmission.aiScoredAt).toLocaleString()}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <SpeakingRecordingsReview attemptId={attemptId} recordings={data.speakingRecordings || []} canTranscribe={!data.reviewOnly && data.role !== "PARENT"} onUpdated={fetchResults} />
        {!data.reviewOnly && data.role === "TEACHER" && data.speakingAi && <button type="button" disabled={checkingSpeakingAi} onClick={handlePersistSpeakingAiScore} className="mb-6 rounded bg-[#303380] px-4 py-2 text-sm text-white disabled:opacity-50">
          {checkingSpeakingAi ? "Preparing transcripts and checking…" : "Recheck speaking transcripts with AI"}
        </button>}

        {/* AI Speaking Assessment (Teacher) — one holistic score from Parts 1–3 transcripts */}
        {data.speakingAi && data.speakingAi.scoredAt && (
          <div className="mb-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-md ring-1 ring-slate-100/80">
              <div className="h-1 bg-gradient-to-r from-[#303380] via-[#4548a8] to-[#303380]" />
              <div className="flex items-start gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white px-5 py-4 sm:px-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#303380]/10">
                  <Sparkles className="h-5 w-5 text-[#303380]" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold tracking-tight text-gray-900">
                    AI Speaking Assessment
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Transcript-based practice estimate: coherence, vocabulary and grammar. Pronunciation and spoken fluency require listening to the audio; this is not an official IELTS Speaking band.
                  </p>
                </div>
                <div className="shrink-0 rounded-full bg-[#303380] px-4 py-2 text-sm font-bold text-white shadow-sm">
                  Band {data.speakingAi.overallBand.toFixed(1)}
                </div>
              </div>

              <div className="space-y-6 p-5 sm:p-6">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div className="rounded-xl border border-blue-200/80 bg-blue-50/90 p-3.5 shadow-sm">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-blue-800/80">
                      Fluency &amp; Coherence
                    </div>
                    <div className="text-xl font-bold tabular-nums text-blue-700">
                      {data.speakingAi.fluencyCoherence.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-violet-200/80 bg-violet-50/90 p-3.5 shadow-sm">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-violet-800/80">
                      Lexical Resource
                    </div>
                    <div className="text-xl font-bold tabular-nums text-violet-700">
                      {data.speakingAi.lexicalResource.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/90 p-3.5 shadow-sm">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-amber-800/80">
                      Grammar
                    </div>
                    <div className="text-xl font-bold tabular-nums text-amber-800">
                      {data.speakingAi.grammar.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/90 p-3.5 shadow-sm">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-emerald-800/80">
                      Pronunciation
                    </div>
                    <div className="text-xl font-bold tabular-nums text-emerald-700">
                      {data.speakingAi.pronunciation?.toFixed(1) ?? "Not assessed"}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  {(["part1", "part2", "part3"] as const).map((key) => {
                    const part = data.speakingAi![key];
                    const label = key === "part1" ? "Part 1" : key === "part2" ? "Part 2" : "Part 3";
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 shadow-sm"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-gray-900">{label}</h3>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#303380] shadow-sm">
                            {part.band.toFixed(1)}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-gray-700 whitespace-pre-wrap">
                          {part.feedback}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {data.speakingAi.overallFeedback && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Overall feedback
                    </p>
                    <p className="text-sm leading-relaxed text-gray-800 whitespace-pre-wrap">
                      {data.speakingAi.overallFeedback}
                    </p>
                  </div>
                )}

                <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-center">
                  <p className="text-xs text-slate-500">
                    AI speaking assessment completed at{" "}
                    <span className="font-medium text-slate-600">
                      {new Date(data.speakingAi.scoredAt).toLocaleString()}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
        </>
        )}
      </div>

      {/* Review Restricted Modal for Students */}
      {showReviewRestrictedModal && data?.role === "STUDENT" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white shadow-xl overflow-hidden">
            {/* Header */}
            <div className="px-6 pt-6 pb-4 text-center border-b border-gray-100">
              <div className="flex justify-center mb-3">
                <div className="w-16 h-16 rounded-full bg-amber-50 flex items-center justify-center">
                  <FileCheck className="w-8 h-8 text-amber-600" />
                </div>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 mb-1">
                Results Under Review
              </h2>
              <p className="text-xs text-gray-500">
                Your exam has been submitted successfully
              </p>
            </div>

            {/* Body */}
            <div className="px-6 py-5">
              <div className="flex items-start gap-3 mb-4">
                <Users className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm text-gray-700 leading-relaxed">
                    Your exam results are currently being reviewed by your teachers. 
                    They will carefully check your answers and provide detailed feedback.
                  </p>
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                <p className="text-xs text-amber-800 leading-relaxed">
                  <strong>What happens next?</strong> Your teachers will review your exam and notify you once the review is complete. 
                  You'll be able to see detailed feedback and explanations for each question.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 pb-6 pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowReviewRestrictedModal(false)}
                className="w-full rounded-md bg-[#303380] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#252a6b] transition-colors shadow-sm hover:shadow-md"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal for Section Questions (Teacher only) */}
      {showModal && selectedSection && data.role === "TEACHER" && (
        <div 
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="bg-white rounded-xl max-w-5xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-white">
              <div>
                <h3 className="text-xl font-semibold text-gray-900">
                  {selectedSection.title}
                </h3>
                <p className="text-sm text-gray-500 mt-0.5">Questions Review</p>
              </div>
              <button
                onClick={closeModal}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-100px)]">
              {/* Section Summary Card */}
              <div className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center shadow-sm">
                      <BarChart3 className="w-6 h-6 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-600">Section Performance</p>
                      {selectedSection.bandScore != null ? (
                        <p className="text-2xl font-bold text-[#303380] mt-0.5 tabular-nums">
                          Band {selectedSection.bandScore.toFixed(1)}
                        </p>
                      ) : (
                        <p className="text-2xl font-bold text-gray-900 mt-0.5">
                          {selectedSection.percentage}%
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">Score</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {selectedSection.correct} / {selectedSection.total}
                    </p>
                  </div>
                </div>
                <div className="w-full h-3 bg-white/60 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="h-full rounded-full transition-all duration-500 shadow-sm"
                    style={{
                      backgroundColor:
                        selectedSection.bandScore != null
                          ? selectedSection.bandScore >= 6.5
                            ? "#22c55e"
                            : "#303380"
                          : selectedSection.percentage >= 75
                            ? "#22c55e"
                            : "#303380",
                      width: `${
                        selectedSection.bandScore != null
                          ? Math.min(100, Math.round((selectedSection.bandScore / 9) * 100))
                          : selectedSection.percentage
                      }%`,
                    }}
                  ></div>
                </div>
              </div>

              {/* Questions */}
              <div className="space-y-5">
                {(selectedSection.questions ?? []).map((q: any, idx: number) => (
                  <div key={q.id}>
                    {idx > 0 && (
                      <div className="h-0.5 bg-gray-300 my-5"></div>
                    )}
                    <div
                      className={`border-2 rounded-xl overflow-hidden transition-all ${
                        q.isCorrect 
                          ? "bg-white border-green-200 shadow-sm" 
                          : "bg-white border-red-200 shadow-sm"
                      }`}
                    >
                    {/* Question Header */}
                    <div className={`px-5 py-3 border-b ${
                      q.isCorrect ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                            q.isCorrect ? "bg-green-100" : "bg-red-100"
                          }`}>
                            {q.isCorrect ? (
                              <CheckCircle2 className={`w-5 h-5 ${q.isCorrect ? "text-green-600" : "text-red-600"}`} />
                            ) : (
                              <XCircle className="w-5 h-5 text-red-600" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-900 text-lg">
                                Question {idx + 1}
                              </span>
                              <span className="text-xs px-2.5 py-1 rounded-md bg-gray-100 text-gray-700 font-medium border border-gray-200">
                                {q.qtype}
                              </span>
                            </div>
                          </div>
                        </div>
                        {!data.reviewOnly && !q.isCorrect && editingQuestion !== q.id && (
                          <button
                            onClick={() => handleEditAnswer(q.id, q.studentAnswer)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit Answer
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Question Content */}
                    <div className="p-5 space-y-4">
                      {/* Question Image (for FILL_IN_BLANK) */}
                      {q.image && q.qtype === "FILL_IN_BLANK" && (
                        <div className="mb-4 rounded-lg overflow-hidden border border-gray-200">
                          <div className="relative w-full flex justify-center" style={{ minHeight: "200px" }}>
                            <img
                              src={q.image}
                              alt="Question image"
                              className="h-auto object-contain"
                              style={{ width: "90%", minWidth: "90%", maxHeight: "400px" }}
                            />
                          </div>
                        </div>
                      )}
                      {/* Question Instructions (for FILL_IN_BLANK) */}
                      {q.prompt?.instructions && q.qtype === "FILL_IN_BLANK" && (
                        <div className="mb-3 rounded-lg bg-blue-50 border border-blue-200 px-4 py-3">
                          <p className="text-sm font-medium text-blue-900">
                            {q.prompt.instructions}
                          </p>
                        </div>
                      )}
                      {/* Question Prompt */}
                      {q.prompt?.passage && (
                        <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <FileText className="w-4 h-4 text-gray-500" />
                            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Reading Passage</span>
                          </div>
                          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                            <FormattedText
                              text={readingPassageTextForQuestion(q)}
                            />
                          </p>
                        </div>
                      )}
                      {q.prompt?.transcript && (
                        <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertCircle className="w-4 h-4 text-gray-500" />
                            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Transcript</span>
                          </div>
                          <p className="text-sm text-gray-700 leading-relaxed">
                            {q.prompt.transcript}
                          </p>
                        </div>
                      )}
                      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 mb-1">Question:</p>
                        <p className="text-base font-semibold text-gray-900 leading-relaxed">
                          {q.prompt?.text || "Question"}
                        </p>
                      </div>

                      {/* Answers Section */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Student Answer */}
                        <div className={`p-4 rounded-lg border-2 ${
                          q.isCorrect 
                            ? "bg-green-50 border-green-300" 
                            : "bg-red-50 border-red-300"
                        }`}>
                          <div className="flex items-center gap-2 mb-3">
                            {q.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-green-600" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-600" />
                            )}
                            <span className="text-xs font-bold text-gray-700 uppercase tracking-wide">
                              Student Answer
                            </span>
                          </div>
                          
                          {editingQuestion === q.id ? (
                            <div className="space-y-3">
                              {q.qtype === "FILL_IN_BLANK" ? (
                                <div className="space-y-2">
                                  {(() => {
                                    const currentAnswer = editedAnswers[q.id] || q.studentAnswer || {};
                                    const blankCount = Array.isArray(q.correctAnswer) ? q.correctAnswer.length : Object.keys(currentAnswer).length;
                                    const maxBlanks = Math.max(blankCount, Object.keys(currentAnswer).length);
                                    
                                    return Array.from({ length: maxBlanks }, (_, i) => (
                                      <div key={i} className="flex items-center gap-2">
                                        <span className="text-xs font-medium text-gray-600 w-16">Blank {i + 1}:</span>
                                        <input
                                          type="text"
                                          value={currentAnswer[String(i)] || ""}
                                          onChange={(e) => {
                                            setEditedAnswers({
                                              ...editedAnswers,
                                              [q.id]: {
                                                ...currentAnswer,
                                                [String(i)]: e.target.value,
                                              },
                                            });
                                          }}
                                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                          placeholder={`Answer for blank ${i + 1}`}
                                        />
                                      </div>
                                    ));
                                  })()}
                                </div>
                              ) : q.qtype === "MCQ_SINGLE" || q.qtype === "SELECT" || q.qtype === "INLINE_SELECT" ? (
                                <select
                                  value={
                                    editedAnswers[q.id] !== undefined 
                                      ? String(editedAnswers[q.id]) 
                                      : (typeof q.studentAnswer === "number" 
                                          ? String(q.studentAnswer) 
                                          : (typeof q.studentAnswer === "string"
                                              ? String(q.options?.choices?.findIndex((c: string) => c === q.studentAnswer) ?? "")
                                              : ""))
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const numValue = val === "" ? undefined : parseInt(val);
                                    setEditedAnswers({ ...editedAnswers, [q.id]: numValue });
                                  }}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  <option value="">-- Select answer --</option>
                                  {q.options?.choices?.map((choice: string, idx: number) => (
                                    <option key={idx} value={idx}>{choice}</option>
                                  ))}
                                </select>
                              ) : q.qtype === "TF" ? (
                                <select
                                  value={editedAnswers[q.id] ?? ""}
                                  onChange={(e) => setEditedAnswers({ ...editedAnswers, [q.id]: parseInt(e.target.value) })}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  <option value="">Select answer</option>
                                  <option value="0">True</option>
                                  <option value="1">False</option>
                                </select>
                              ) : q.qtype === "TF_NG" ? (
                                <select
                                  value={editedAnswers[q.id] ?? ""}
                                  onChange={(e) => setEditedAnswers({ ...editedAnswers, [q.id]: e.target.value })}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  <option value="">Select answer</option>
                                  <option value="TRUE">True</option>
                                  <option value="FALSE">False</option>
                                  <option value="NOT_GIVEN">Not Given</option>
                                </select>
                              ) : (
                                <input
                                  type="text"
                                  value={typeof editedAnswers[q.id] === 'string' ? editedAnswers[q.id] : JSON.stringify(editedAnswers[q.id] || "")}
                                  onChange={(e) => setEditedAnswers({ ...editedAnswers, [q.id]: e.target.value })}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                              )}
                              
                              <div className="flex gap-2 pt-2">
                                <button
                                  onClick={() => handleSaveAnswer(q.id, q.qtype)}
                                  disabled={saving}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
                                >
                                  <Save className="w-4 h-4" />
                                  {saving ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                  onClick={handleCancelEdit}
                                  disabled={saving}
                                  className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-500 text-white rounded-lg text-sm font-medium hover:bg-gray-600 disabled:opacity-50 transition-colors"
                                >
                                  <X className="w-4 h-4" />
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {q.qtype === "SPEAKING_RECORDING" &&
                              (speakingAnswerAudioUrl(q.studentAnswer) ||
                                speakingAnswerText(q.studentAnswer)) ? (
                                <div className="space-y-3">
                                  {speakingAnswerAudioUrl(q.studentAnswer) ? (
                                    <div className="space-y-1.5">
                                      <p className="text-xs font-medium text-gray-600">
                                        Recorded audio
                                      </p>
                                      <audio
                                        controls
                                        preload="metadata"
                                        src={resolveSpeakingAudioSrc(
                                          speakingAnswerAudioUrl(q.studentAnswer),
                                        )}
                                        className="w-full"
                                      >
                                        Your browser does not support the audio element.
                                      </audio>
                                    </div>
                                  ) : null}
                                  {speakingAnswerText(q.studentAnswer) ? (
                                    <div className="space-y-1.5">
                                      <p className="text-xs font-medium text-gray-600">
                                        Transcript
                                      </p>
                                      <p
                                        className={`text-sm leading-relaxed whitespace-pre-wrap ${
                                          q.isCorrect ? "text-green-800" : "text-gray-900"
                                        }`}
                                      >
                                        {speakingAnswerText(q.studentAnswer)}
                                      </p>
                                    </div>
                                  ) : <p className="text-sm text-amber-800">Transcript is unavailable. You can listen to the saved recording above.</p>}
                                </div>
                              ) : q.qtype === "HTML_CSS" &&
                                 typeof q.studentAnswer === "object" &&
                                 q.studentAnswer !== null &&
                                 Object.keys(q.studentAnswer).length > 0 ? (
                                // Special rendering for HTML_CSS student answers:
                                // colour each field by its own correctness so
                                // partial credit is visible (e.g. 9/10 correct).
                                <div className="space-y-2">
                                  {Object.entries(q.studentAnswer).map(([fieldName, value]) => {
                                    const fieldSpec = q.correctAnswer?.fields?.[fieldName];
                                    const ok = isHtmlCssFieldCorrect(fieldSpec, value);
                                    return (
                                      <div key={fieldName} className="flex items-start gap-2">
                                        <span className="text-xs font-mono bg-white px-2 py-1 rounded border border-gray-300">
                                          {fieldName}
                                        </span>
                                        {ok ? (
                                          <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                                        ) : (
                                          <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                                        )}
                                        <span className={`text-sm font-medium ${
                                          ok ? "text-green-800" : "text-red-800"
                                        }`}>
                                          {value === null || value === undefined || String(value).trim() === ''
                                            ? "(empty)"
                                            : String(value)}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p
                                  className={`text-sm font-medium ${
                                    q.isCorrect ? "text-green-800" : "text-red-800"
                                  }`}
                                >
                                  {formatAnswer(q.qtype, q.studentAnswer, q.options)}
                                </p>
                              )}
                            </>
                          )}
                        </div>

                        {/* Correct Answer */}
                        <div className="p-4 bg-gray-50 border-2 border-gray-300 rounded-lg">
                          <div className="flex items-center gap-2 mb-3">
                            <CheckCircle2 className="w-4 h-4 text-gray-600" />
                            <span className="text-xs font-bold text-gray-700 uppercase tracking-wide">
                              Correct Answer
                            </span>
                          </div>
                          {q.qtype === "SPEAKING_RECORDING" ? (
                            <p className="text-sm font-medium text-gray-600 italic">
                              Manual grading required by teacher
                            </p>
                          ) : q.qtype === "HTML_CSS" && q.correctAnswer?.fields ? (
                            // Special rendering for HTML_CSS answer key
                            <div className="space-y-2">
                              {Object.entries(q.correctAnswer.fields).map(([fieldName, fieldSpec]: [string, any]) => (
                                <div key={fieldName} className="flex items-start gap-2">
                                  <span className="text-xs font-mono bg-gray-200 px-2 py-1 rounded">
                                    {fieldName}
                                  </span>
                                  <span className="text-sm text-gray-700">
                                    {Array.isArray(fieldSpec.accepted) 
                                      ? fieldSpec.accepted.join(" / ") 
                                      : fieldSpec.accepted}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm font-semibold text-gray-900">
                              {(() => {
                                if (q.qtype === "FILL_IN_BLANK") {
                                  return formatAnswer(q.qtype, q.correctAnswer, q.options);
                                }
                                if (q.qtype === "IMAGE_INTERACTIVE") {
                                  // For IMAGE_INTERACTIVE, format the correct answer specially
                                  return formatAnswer(q.qtype, q.correctAnswer, q.options);
                                }
                                const correctValue = q.correctAnswer?.value ?? 
                                  q.correctAnswer?.index ?? 
                                  q.correctAnswer?.indices ?? 
                                  q.correctAnswer?.answers?.[0] ?? 
                                  q.correctAnswer?.order ?? 
                                  q.correctAnswer?.blanks ??
                                  q.correctAnswer;
                                return formatAnswer(q.qtype, correctValue, q.options);
                              })()}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Explanation */}
                      {q.explanation && (
                        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertCircle className="w-4 h-4 text-amber-600" />
                            <span className="text-xs font-bold text-amber-800 uppercase tracking-wide">Explanation</span>
                          </div>
                          <p className="text-sm text-amber-900 leading-relaxed">
                            <FormattedText text={typeof q.explanation === 'string' ? q.explanation : q.explanation.text || JSON.stringify(q.explanation)} />
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                    </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
    </div>
  );
}
