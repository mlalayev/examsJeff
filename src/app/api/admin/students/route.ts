import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-utils";
import { bakuMonth, monthEndExclusive } from "@/lib/student-directory-month";
import { resolveStudentBucket, studentListWhereForBucket } from "@/lib/study-types";

export async function GET(request: Request) {
  try {
    const user = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const selectedMonth = searchParams.get("month") || bakuMonth();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth) || selectedMonth > bakuMonth()) return NextResponse.json({error:"Invalid month"},{status:400});
    const historical = selectedMonth < bakuMonth();
    const approved = searchParams.get("approved");
    const bucket = searchParams.get("bucket");

    const where: {
      role: "STUDENT";
      approved?: boolean;
      AND?: Record<string, unknown>[];
    } = {
      role: "STUDENT",
    };

    if (approved !== null) {
      where.approved = approved === "true";
    }

    const bucketWhere = bucket ? studentListWhereForBucket(bucket) : null;
    if (bucketWhere) {
      where.AND = [bucketWhere];
    }

    let rows = await prisma.user.findMany({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        approved: true,
        branchId: true,
        createdAt: true,
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        studentProfile: {
          select: {
            phoneNumber: true,
            dateOfBirth: true,
            program: true,
            monthlyFee: true,
            paymentAmount: true,
            paymentDate: true,
            lessonsStopped: true,
            lessonsStoppedAt: true,
            studyTypes: true,
            lessonModes: true,
            studentKind: true,
            studyStatus: true,
            archivedAt: true,
            coinBalance: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 5000,
    });

    if (historical && bucket === "ACTIVE") {
      const end = monthEndExclusive(selectedMonth);
      const start = await prisma.$queryRaw<{started_at: Date}[]>`SELECT started_at FROM student_directory_history_start LIMIT 1`;
      if (!start.length || start[0].started_at >= end) return NextResponse.json({students:[], historyUnavailable:true});
      const history = await prisma.$queryRaw<{data: unknown}[]>`SELECT data FROM (SELECT DISTINCT ON (student_id) data FROM student_directory_history WHERE recorded_at < ${end} ORDER BY student_id, recorded_at DESC, id DESC) latest WHERE data IS NOT NULL`;
      rows = history.map(h=>h.data as typeof rows[number]).filter(u=>resolveStudentBucket(u.studentProfile || {}) === "CONTINUES" && (approved === null || u.approved === (approved === "true")));
    }
    const [year, month] = selectedMonth.split("-").map(Number);

    const studentIds = rows.map((u) => u.id);
    const currentPayments =
      studentIds.length > 0
        ? await prisma.tuitionPayment.findMany({
            where: { studentId: { in: studentIds }, year, month },
            select: { studentId: true, status: true, amount: true, paidAt: true },
          })
        : [];
    const paymentByStudent = new Map(
      currentPayments.map((p) => [p.studentId, p])
    );

    const students = rows.map((u) => {
      const sp = u.studentProfile;
      const pay = paymentByStudent.get(u.id);
      return {
        id: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || null,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        approved: u.approved,
        branchId: u.branchId,
        createdAt: u.createdAt,
        branch: u.branch,
        phoneNumber: sp?.phoneNumber ?? null,
        dateOfBirth: sp?.dateOfBirth ?? null,
        program: sp?.program ?? null,
        studyTypes: sp?.studyTypes ?? [],
        lessonModes: sp?.lessonModes ?? [],
        monthlyFee: sp?.monthlyFee != null ? Number(sp.monthlyFee) : null,
        lessonsStopped: sp?.lessonsStopped ?? false,
        lessonsStoppedAt: sp?.lessonsStoppedAt ?? null,
        studentKind: sp?.studentKind ?? "STUDENT",
        studyStatus: sp?.studyStatus ?? "CONTINUES",
        archivedAt: sp?.archivedAt ?? null,
        coinBalance: sp?.coinBalance ?? 0,
        currentMonth: {
          year,
          month,
          status: pay?.status ?? "NO_RECORD",
          amount: pay ? Number(pay.amount) : null,
          paidAt: pay?.paidAt ?? null,
        },
      };
    });

    return NextResponse.json({ students });
  } catch (error) {
    console.error("Error fetching students:", error);
    return NextResponse.json(
      { error: "Failed to fetch students" },
      { status: 500 }
    );
  }
}

