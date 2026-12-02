import { generalExamScore, generalAnswerMap } from '@/lib/general-exam-score';
import { autoGradeGeneralWriting } from '@/lib/auto-grade-general-writing';
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { integrityBlock } from "@/lib/exam-integrity";
import { requireStudent } from "@/lib/auth-utils";
import { SectionType, QuestionType } from "@prisma/client";
import { tryAwardExamScoreReward } from "@/lib/coins";
import { scoreQuestion } from "@/lib/scoring";
import {
  determinePlacementLevel,
  isEnglishLevelId,
  type PlacementQuestionScore,
} from "@/lib/placement";

export const maxDuration = 120;

type AnswersByQuestionId = Record<string, any>;

export async function POST(request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  try {
    const user = await requireStudent();
    const { attemptId } = await params;
    const blocked = await integrityBlock(attemptId);
    if (blocked) return blocked;
    const studentId = (user as any).id as string;

    // Load attempt first (optimized with limited fields)
    const attempt = await prisma.attempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        studentId: true,
        examId: true,
        status: true,
        answers: true, // For JSON exams
        sections: {
          select: {
            id: true,
            type: true,
            answers: true,
          },
        },
      },
    });
    
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }
    
    if (attempt.studentId !== studentId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Load exam with minimal required fields for scoring
    const examWithSections = await prisma.exam.findUnique({
      where: { id: attempt.examId },
      select: {
        id: true,
        category: true, // For IELTS-specific scoring
        isHomework: true,
        sections: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            type: true,
            questions: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                qtype: true,
                answerKey: true,
                options: true,
                maxScore: true,
                order: true, // For IELTS Listening part grouping
                cefrLevel: true,
              },
            },
          },
        },
      },
    });
    
    if (!examWithSections) {
      return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    }
    
    if (!examWithSections.sections || examWithSections.sections.length === 0) {
      return NextResponse.json({ error: "Exam has no sections" }, { status: 404 });
    }

    const autoWriting = examWithSections.category === 'GENERAL_ENGLISH' && examWithSections.sections.some(s => s.type === 'WRITING' && s.questions.some(q => q.qtype === 'ESSAY'));
    if (attempt.status !== 'IN_PROGRESS') {
      if (attempt.status !== 'SUBMITTED') return NextResponse.json({ error: 'Attempt is closed' }, { status: 409 });
      const grading = autoWriting ? await autoGradeGeneralWriting(attemptId) : {};
      return NextResponse.json({ success: true, attemptId, ...grading });
    }

    // Map attempt section answers from database
    let answersByType: Record<string, AnswersByQuestionId> = {};
    
    // Check if this is a JSON exam (answers stored in attempt.answers field)
    const isJsonExam = attempt.sections.length === 0;

    // Prefer normalized per-question rows when present (but table may not exist yet)
    let usedNormalized = false;
    try {
      const rows = await prisma.attemptAnswer.findMany({
        where: { attemptId },
        select: { section: true, questionId: true, answer: true },
      });
      if (rows.length > 0) {
        for (const row of rows as any[]) {
          const k = String(row.section);
          answersByType[k] = answersByType[k] || {};
          answersByType[k][row.questionId] = row.answer;
        }
        usedNormalized = true;
      }
    } catch (e) {
      console.warn("AttemptAnswer table not available; falling back to legacy storage.");
    }

    if (!usedNormalized && isJsonExam && attempt.answers) {
      // For JSON exams, answers are in attempt.answers: { LISTENING: { q1: ans1 }, READING: { q2: ans2 } }
      const allAnswers = attempt.answers as any;
      answersByType = { ...allAnswers };
      // Remove sectionStartTimes if present (not actual answers)
      delete answersByType.sectionStartTimes;
    } else if (!usedNormalized) {
      // For DB exams, answers are in attempt.sections
    for (const as of attempt.sections) {
      if (as.answers) {
        answersByType[as.type as string] = { ...answersByType[as.type as string], ...(as.answers as AnswersByQuestionId) };
      }
      }
    }

    // Calculate scores for all sections
    let totalRaw = 0;
    let totalMax = 0;
    const sectionUpdates: Array<{
      sectionId: string;
      rawScore: number | null;
      maxScore: number;
      status: string;
      rubric?: any; // For IELTS Listening part scores
    }> = [];

    const placementScores: PlacementQuestionScore[] = [];

    for (const section of examWithSections.sections) {
      const sectionType = section.type as string;
      const isWriting = sectionType.startsWith("WRITING");

      let sectionRaw = 0;
      let sectionMax = 0;
      let sectionRubric: any = undefined;

      // Get answers for this section
      const sectionAnswers = answersByType[sectionType] || {};

      // For writing, don't auto-score; calculate maxScore but keep raw null
      if (!isWriting && sectionType !== 'SPEAKING') {
        for (const q of section.questions) {
          try {
            const qtype = q.qtype as QuestionType;
            // ESSAY: auto-accept (mark as correct) but don't give points
            if (qtype === "ESSAY") {
              // Count in maxScore but not in rawScore (auto-accept, no points)
              if (typeof q.maxScore === "number") {
                sectionMax += q.maxScore;
              } else {
                sectionMax += 1;
              }
              // Note: We're NOT adding to sectionRaw, so student gets 0 points but question shows as "answered"
              continue;
            }

            const answer = sectionAnswers[q.id];
            
            // Use specialized scoring for IMAGE_INTERACTIVE to handle text inputs
            let correct = 0;
            if (qtype === "IMAGE_INTERACTIVE") {
              const { scoreImageInteractiveQuestion } = await import("@/lib/scoring");
              correct = scoreImageInteractiveQuestion(answer, q.answerKey, q.options);
            } else {
              correct = scoreQuestion(qtype, answer, q.answerKey);
            }
            
            
            // Each question's maxScore may be >1; scale with correct (0/1)
            if (typeof q.maxScore === "number") {
              sectionRaw += correct ? q.maxScore : 0;
              sectionMax += q.maxScore;
            } else {
              sectionRaw += correct;
              sectionMax += 1;
            }

            const qMax = typeof q.maxScore === "number" ? q.maxScore : 1;
            placementScores.push({
              questionId: q.id,
              level: isEnglishLevelId((q as { cefrLevel?: string | null }).cefrLevel)
                ? ((q as { cefrLevel?: string | null }).cefrLevel as PlacementQuestionScore["level"])
                : null,
              correct: correct === 1,
              maxScore: qMax,
              earned: correct ? qMax : 0,
            });
          } catch (qError) {
            console.error(`Error scoring question ${q.id}:`, qError);
            throw new Error(`Failed to score question ${q.id}: ${qError instanceof Error ? qError.message : 'Unknown error'}`);
          }
        }
        totalRaw += sectionRaw;
        totalMax += sectionMax;
      } else {
        // still compute maxScore for writing to show denominator across writing if needed
        for (const q of section.questions) {
          if (typeof q.maxScore === "number") sectionMax += q.maxScore;
          else sectionMax += 1;
        }
      }

      // Find attempt section ID
      const attemptSection = attempt.sections.find((as) => as.type === sectionType);
      if (attemptSection) {
        sectionUpdates.push({
          sectionId: attemptSection.id,
          rawScore: isWriting || sectionType === 'SPEAKING' ? null : sectionRaw,
          maxScore: sectionMax || 0,
          status: "COMPLETED",
          rubric: sectionRubric, // IELTS Listening part scores
        });
      }
    }

    const generalScore = examWithSections.category === 'GENERAL_ENGLISH' && !examWithSections.isHomework
      ? generalExamScore(examWithSections.sections, generalAnswerMap(attempt, examWithSections.sections,
          Object.values(answersByType).flatMap(values => Object.entries(values).map(([questionId, answer]) => ({ questionId, answer }))))) : null;
    const overallPercent = generalScore ? generalScore.generalOverall : totalMax > 0 ? (totalRaw / totalMax) * 100 : null;
    // Repeated section types share the legacy attempt row: aggregate once, never overwrite.
    const mergedUpdates = new Map<string, typeof sectionUpdates[number]>();
    for (const update of sectionUpdates) {
      const previous = mergedUpdates.get(update.sectionId);
      if (previous) {
        previous.maxScore += update.maxScore;
        previous.rawScore = previous.rawScore == null || update.rawScore == null ? null : previous.rawScore + update.rawScore;
      } else mergedUpdates.set(update.sectionId, { ...update });
    }


    const isPlacement = examWithSections.category === "PLACEMENT";
    const placement = isPlacement
      ? determinePlacementLevel(placementScores)
      : null;

    // Use transaction for atomic updates
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM attempts WHERE id = ${attemptId} FOR UPDATE`;
      const latest = await tx.attempt.findUnique({ where: { id: attemptId }, include: { integrity: true } });
      if (latest?.status !== 'IN_PROGRESS' || latest.integrity?.state === 'INVALID' || latest.integrity?.warningPending) throw new Error('Attempt is closed');
      // Update all attempt sections in batch
      const updatePromises = [...mergedUpdates.values()].map((update) =>
        tx.attemptSection.update({
          where: { id: update.sectionId },
          data: {
            rawScore: update.rawScore,
            maxScore: update.maxScore,
            status: update.status,
            rubric: autoWriting && attempt.sections.find(s => s.type === 'WRITING')?.id === update.sectionId ? { ...generalScore, generalWritingStatus: 'PENDING', generalOverall: null } : generalScore && update.sectionId === attempt.sections[0]?.id ? generalScore : update.rubric || undefined, // IELTS Listening part scores
          },
        })
      );

      await Promise.all(updatePromises);

      // Update attempt status
      await tx.attempt.update({
        where: { id: attemptId },
        data: {
          status: "SUBMITTED",
          submittedAt: new Date(),
          bandOverall: autoWriting ? null : overallPercent ?? undefined,
          ...(placement
            ? {
                placementLevel: placement.level,
                placementBreakdown: placement as object,
              }
            : {}),
        },
      });

      if (!autoWriting) await tryAwardExamScoreReward(attemptId, tx);
    });

    // Answers and SUBMITTED status are committed before contacting AI.
    const grading = autoWriting ? await autoGradeGeneralWriting(attemptId) : {};
    return NextResponse.json({ success: true, attemptId, ...grading, resultsUrl: `/attempts/${attemptId}/results` });

  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const stack = error instanceof Error ? error.stack : "";
    const isForbidden = message.toLowerCase().includes("forbidden") || message.toLowerCase().includes("unauthorized");
    if (isForbidden) return NextResponse.json({ error: message }, { status: 403 });
    console.error("Submit attempt error:", error);
    console.error("Error stack:", stack);
    return NextResponse.json({ 
      error: "Failed to submit attempt", 
      details: message,
      stack: process.env.NODE_ENV === 'development' ? stack : undefined 
    }, { status: 500 });
  }
}
