import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBoss } from "@/lib/auth-utils";
import { handleApiError } from "@/lib/api-helpers";
import { z } from "zod";
export async function GET(request: Request) {
  try {
    await requireBoss();
    const q = z
      .object({
        year: z.coerce.number().int().min(2020).max(2100),
        branchId: z.string().optional(),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const start = new Date(`${q.year}-01-01T00:00:00+04:00`),
      end = new Date(`${q.year + 1}-01-01T00:00:00+04:00`);
    const [ledger, payments, classes, teachers, branches, salaryLedger] =
      await Promise.all([
        prisma.financeTxn.findMany({
          where: {
            occurredAt: { gte: start, lt: end },
            ...(q.branchId ? { branchId: q.branchId } : {}),
          },
          orderBy: { occurredAt: "desc" },
        }),
        prisma.classMonthlyPayment.findMany({ where: { year: q.year } }),
        prisma.class.findMany({
          select: { id: true, name: true, teacherId: true, branchId: true },
        }),
        prisma.user.findMany({
          where: { role: "TEACHER" },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            branchId: true,
          },
        }),
        prisma.branch.findMany({ select: { id: true, name: true } }),
        prisma.financeTxn.findMany({
          where: {
            category: "SALARY",
            meta: { path: ["salaryMonth"], string_starts_with: `${q.year}-` },
            ...(q.branchId ? { branchId: q.branchId } : {}),
          },
          orderBy: { occurredAt: "desc" },
        }),
      ]);
    return NextResponse.json({
      salaryLedger: salaryLedger.map((t) => ({
        ...t,
        amount: Number(t.amount),
      })),
      ledger: ledger.map((t) => ({ ...t, amount: Number(t.amount) })),
      payments: payments
        .filter(
          (p) =>
            !q.branchId ||
            classes.find((c) => c.id === p.classId)?.branchId === q.branchId,
        )
        .map((p) => ({
          ...p,
          paid: Number(p.paid),
          expected: Number(p.expected),
        })),
      classes,
      teachers: teachers.map((t) => ({
        ...t,
        name: [t.firstName, t.lastName].filter(Boolean).join(" ") || t.email,
      })),
      branches,
    });
  } catch (e) {
    return handleApiError(e, "Finance overview");
  }
}
