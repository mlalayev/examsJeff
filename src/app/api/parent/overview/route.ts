import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { handleApiError } from "@/lib/api-helpers";
import { computeAttemptPercentFromSections } from "@/lib/attempt-score";
import { z } from "zod";
export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    if (user.role !== "PARENT" || !user.approved)
      return NextResponse.json(
        { error: "Approved parent access required" },
        { status: 403 },
      );
    const q = z
      .object({
        studentId: z.string().optional(),
        year: z.coerce.number().int().min(2000).max(2100),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const links = await prisma.parentChild.findMany({
      where: { parentId: user.id },
      select: {
        child: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const children = links.map(({ child }) => ({
      id: child.id,
      name:
        [child.firstName, child.lastName].filter(Boolean).join(" ") ||
        child.email,
    }));
    const studentId = q.studentId || children[0]?.id;
    if (q.studentId && !children.some((c) => c.id === q.studentId))
      return NextResponse.json(
        { error: "Student not assigned to this parent" },
        { status: 403 },
      );
    if (!studentId)
      return NextResponse.json(
        { children, studentId: null, attempts: [], reports: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    const start = new Date(`${q.year}-01-01T00:00:00+04:00`),
      end = new Date(`${q.year + 1}-01-01T00:00:00+04:00`);
    const reportStart = new Date(`${q.year}-01-01T00:00:00Z`),
      reportEnd = new Date(`${q.year + 1}-01-01T00:00:00Z`);
    const [attempts, weekly, daily] = await Promise.all([
      prisma.attempt.findMany({
        where: {
          studentId,
          OR: [
            { submittedAt: { gte: start, lt: end } },
            { submittedAt: null, createdAt: { gte: start, lt: end } },
          ],
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          examId: true,
          status: true,
          createdAt: true,
          submittedAt: true,
          integrity: { select: { state: true } },
          sections: {
            select: {
              type: true,
              rawScore: true,
              maxScore: true,
              rubric: true,
            },
          },
        },
      }),
      prisma.weeklyReport.findMany({
        where: { studentId, weekStart: { gte: reportStart, lt: reportEnd } },
        select: {
          id: true,
          subject: true,
          text: true,
          weekStart: true,
          updatedAt: true,
        },
        orderBy: { weekStart: "desc" },
      }),
      prisma.dailyReport.findMany({
        where: { studentId, day: { gte: reportStart, lt: reportEnd } },
        select: {
          id: true,
          subject: true,
          text: true,
          day: true,
          updatedAt: true,
        },
        orderBy: { day: "desc" },
      }),
    ]);
    const exams = attempts.length
      ? await prisma.exam.findMany({
          where: { id: { in: [...new Set(attempts.map((a) => a.examId))] } },
          select: { id: true, title: true, category: true, track: true },
        })
      : [];
    const byExam = new Map(exams.map((e) => [e.id, e]));
    return NextResponse.json(
      {
        children,
        studentId,
        attempts: attempts.map((a) => {
          const exam = byExam.get(a.examId);
          const invalid =
            a.status === "DISQUALIFIED" || a.integrity?.state === "INVALID";
          const percent =
            a.status === "SUBMITTED" && !invalid
              ? computeAttemptPercentFromSections(a.sections)
              : null;
          return {
            id: a.id,
            title: exam?.title || "Archived exam",
            group: exam
              ? [exam.category, exam.track].filter(Boolean).join(" · ")
              : "Archived exam",
            status: invalid ? "DISQUALIFIED" : a.status,
            date: a.submittedAt || a.createdAt,
            percent:
              percent != null && Number.isFinite(percent) ? percent : null,
            canView: !!exam && a.status === "SUBMITTED" && !invalid,
          };
        }),
        reports: [
          ...weekly.map((r) => ({
            id: `week-${r.id}`,
            kind: "Weekly",
            date: r.weekStart,
            subject: r.subject,
            text: r.text,
            updatedAt: r.updatedAt,
          })),
          ...daily.map((r) => ({
            id: `day-${r.id}`,
            kind: "Daily",
            date: r.day,
            subject: r.subject,
            text: r.text,
            updatedAt: r.updatedAt,
          })),
        ].sort((a, b) => b.date.getTime() - a.date.getTime()),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return handleApiError(error, "Parent overview");
  }
}
