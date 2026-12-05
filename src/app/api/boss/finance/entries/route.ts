import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireBoss } from "@/lib/auth-utils";
import { handleApiError } from "@/lib/api-helpers";
import { z } from "zod";
const schema = z.object({
  id: z.string().uuid(),
  kind: z.enum(["INCOME", "EXPENSE"]),
  category: z.enum([
    "OTHER",
    "SALARY",
    "RENT",
    "UTILITIES",
    "MATERIALS",
    "MARKETING",
    "REFUND",
  ]),
  amount: z
    .number()
    .finite()
    .positive()
    .max(99999999.99)
    .refine(
      (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.00001,
      "Use at most two decimal places",
    ),
  date: z.string().date(),
  description: z.string().trim().min(3).max(1000),
  branchId: z.string().nullable(),
  teacherId: z.string().nullable().optional(),
  salaryMonth: z
    .string()
    .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
    .optional(),
});
export async function POST(request: Request) {
  try {
    const user = await requireBoss();
    const d = schema.parse(await request.json());
    if (
      d.category === "SALARY" &&
      (d.kind !== "EXPENSE" || !d.teacherId || !d.salaryMonth)
    )
      return NextResponse.json(
        { error: "Salary requires a teacher, month and expense type" },
        { status: 400 },
      );
    if (
      d.branchId &&
      !(await prisma.branch.findUnique({
        where: { id: d.branchId },
        select: { id: true },
      }))
    )
      return NextResponse.json({ error: "Branch not found" }, { status: 400 });
    if (
      d.teacherId &&
      !(await prisma.user.findFirst({
        where: { id: d.teacherId, role: "TEACHER" },
        select: { id: true },
      }))
    )
      return NextResponse.json({ error: "Teacher not found" }, { status: 400 });
    const entry = await prisma.financeTxn.upsert({
      where: { id: d.id },
      update: {},
      create: {
        id: d.id,
        kind: d.kind,
        category: d.category,
        amount: d.amount,
        currency: "AZN",
        branchId: d.branchId,
        occurredAt: new Date(d.date + "T12:00:00+04:00"),
        meta: {
          source: "BOSS_LEDGER",
          description: d.description,
          teacherId: d.teacherId || null,
          salaryMonth: d.salaryMonth || null,
          createdById: user.id,
        },
      },
    });
    const meta = (entry.meta || {}) as Record<string, unknown>;
    if (
      entry.kind !== d.kind ||
      entry.category !== d.category ||
      Number(entry.amount) !== d.amount ||
      entry.branchId !== d.branchId ||
      entry.occurredAt.toISOString() !==
        new Date(d.date + "T12:00:00+04:00").toISOString() ||
      meta.description !== d.description ||
      meta.teacherId !== (d.teacherId || null) ||
      meta.salaryMonth !== (d.salaryMonth || null) ||
      meta.voidedAt
    ) {
      return NextResponse.json(
        {
          error:
            "This request was already saved with different details. Refresh and create a new entry.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json({ entry }, { status: 201 });
  } catch (e) {
    return handleApiError(e, "Finance entry");
  }
}
export async function PATCH(request: Request) {
  try {
    const user = await requireBoss();
    const d = z
      .object({ id: z.string(), reason: z.string().trim().min(3).max(1000) })
      .parse(await request.json());
    const entry = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM finance_txns WHERE id = ${d.id} FOR UPDATE`;
      const current = await tx.financeTxn.findUnique({ where: { id: d.id } });
      if (!current) throw new Error("Forbidden: Entry not found");
      const meta = (current.meta || {}) as Record<string, any>;
      if (meta.source !== "BOSS_LEDGER")
        throw new Error("Forbidden: Only manual entries can be voided here");
      if (meta.voidedAt) return current;
      return tx.financeTxn.update({
        where: { id: d.id },
        data: {
          meta: {
            ...meta,
            voidedAt: new Date().toISOString(),
            voidedById: user.id,
            voidReason: d.reason,
          },
        },
      });
    });
    return NextResponse.json({ entry });
  } catch (e) {
    return handleApiError(e, "Void finance entry");
  }
}
