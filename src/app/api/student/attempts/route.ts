import { computeAttemptPercentFromSections } from '@/lib/attempt-score';
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudent } from "@/lib/auth-utils";

export async function GET() {
  try {
    const user = await requireStudent();
    const studentId = (user as any).id as string;

    // Find attempts by studentId directly, or through booking/assignment (optimized with limited select)
    const attempts = await prisma.attempt.findMany({
      where: {
        OR: [
          { studentId },
          { booking: { studentId } },
          { assignment: { studentId } }
        ]
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        submittedAt: true,
        examId: true,
        placementLevel: true,
        sections: {
          select: {
            type: true,
            rawScore: true,
            maxScore: true,
            rubric: true
          }
        },
        booking: { 
          select: { 
            id: true, 
            exam: { select: { id: true, title: true, category: true, track: true } },
            teacher: { select: { id: true, firstName: true, lastName: true } }
          } 
        },
        assignment: {
          select: {
            id: true,
            class: {
              select: {
                id: true,
                name: true,
                teacher: { select: { id: true, firstName: true, lastName: true } }
              }
            }
          }
        },
      },
    });

    // Get student's classes for all attempts (optimized query)
    const studentClasses = await prisma.classStudent.findMany({
      where: { studentId },
      select: {
        classId: true,
        class: {
          select: {
            id: true,
            name: true,
            teacherId: true,
            teacher: { select: { id: true, firstName: true, lastName: true } }
          }
        }
      }
    });

    const classMap = new Map(studentClasses.map(cs => [cs.classId, cs.class]));

    const examIds = [...new Set(attempts.map((a) => a.examId))];
    const exams = examIds.length
      ? await prisma.exam.findMany({
          where: { id: { in: examIds } },
          select: { id: true, title: true, category: true, track: true },
        })
      : [];
    const examMap = new Map(exams.map((e) => [e.id, e]));

    const data = attempts.map((a) => {
      const autoSections = a.sections.filter((s) => s.type !== "WRITING");
      const totalRaw = autoSections.reduce((acc, s) => acc + (s.rawScore || 0), 0);
      const totalMax = autoSections.reduce((acc, s) => acc + (s.maxScore || 0), 0);
      const percent = computeAttemptPercentFromSections(a.sections);
      
      // Get class from assignment or find by teacher
      let classInfo = null;
      if (a.assignment?.class) {
        classInfo = a.assignment.class;
      } else if (a.booking?.teacher) {
        // Try to find class by teacher
        const teacherClass = Array.from(classMap.values()).find(
          c => c.teacherId === a.booking?.teacher?.id
        );
        if (teacherClass) {
          classInfo = {
            id: teacherClass.id,
            name: teacherClass.name,
            teacher: teacherClass.teacher
          };
        }
      }

      return {
        id: a.id,
        status: a.status,
        createdAt: a.createdAt,
        submittedAt: a.submittedAt,
        overallPercent: a.status === "DISQUALIFIED" ? null : percent,
        placementLevel: a.placementLevel ?? null,
        exam: examMap.get(a.examId) ?? a.booking?.exam ?? null,
        class: classInfo ? {...classInfo, teacher: classInfo.teacher ? {id:classInfo.teacher.id,name:[classInfo.teacher.firstName,classInfo.teacher.lastName].filter(Boolean).join(" ")} : null} : null,
        sections: a.sections.map((s) => ({ type: s.type, rawScore: s.rawScore, maxScore: s.maxScore })),
      };
    });

    return NextResponse.json({ attempts: data });
  } catch (error: any) {
    console.error("Student attempts history error:", error);
    
    // Return more specific error messages
    if (error instanceof Error) {
      if (error.message.includes("Unauthorized") || error.message.includes("Forbidden")) {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
      return NextResponse.json({ error: "Unable to load exam history. Please try again." }, { status: 500 });
    }
    
    return NextResponse.json({ error: "Failed to load attempts" }, { status: 500 });
  }
}

// Students cannot delete attempts; only teachers can (via /api/teacher/attempts/[attemptId])
export async function DELETE() {
  return NextResponse.json(
    { error: "Students cannot delete exam attempts. Only teachers can delete attempts." },
    { status: 403 }
  );
}
