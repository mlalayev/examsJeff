export type LedgerRow = {
  id: string;
  kind: string;
  category: string;
  amount: number;
  currency: string;
  occurredAt: string;
  meta: any;
  branchId: string | null;
};
export type PaymentRow = {
  id: string;
  classId: string;
  teacherId: string;
  studentId: string;
  year: number;
  month: number;
  expected: number;
  paid: number;
};
export type FinanceClass = {
  id: string;
  name: string;
  teacherId: string;
  branchId: string | null;
};
export const cents = (n: number) => Math.round(n * 100);
export function subjectForClass(name: string) {
  const n = name
    .trim()
    .toLowerCase()
    .replace(/[_-]/g, " ")
    .replace(/\s+/g, " ");
  const subjects: Record<string, string> = {
    ielts: "IELTS",
    toefl: "TOEFL",
    "sat verbal": "SAT Verbal",
    "sat math": "SAT Math",
    math: "Math",
    kids: "Kids",
    "general english": "General English",
  };
  return subjects[n] || "Unallocated / combined subjects";
}
export function financeReport(
  ledger: LedgerRow[],
  payments: PaymentRow[],
  classes: FinanceClass[],
  month: number,
) {
  const active = ledger.filter(
    (t) => !t.meta?.voidedAt && !t.meta?.seeded && t.currency === "AZN",
  );
  const monthOf = (t: LedgerRow) =>
    Number(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Baku",
        month: "2-digit",
      }).format(new Date(t.occurredAt)),
    );
  const selected = active.filter((t) => !month || monthOf(t) === month),
    charges = payments.filter((p) => !month || p.month === month);
  const sum = (rows: LedgerRow[], kind: string) =>
    rows
      .filter((t) => t.kind === kind)
      .reduce((n, t) => n + cents(t.amount), 0) / 100;
  const groups = (key: (p: PaymentRow) => string) => {
    const map = new Map<
      string,
      { key: string; expected: number; paid: number; outstanding: number }
    >();
    for (const p of charges) {
      const k = key(p);
      const row = map.get(k) || {
        key: k,
        expected: 0,
        paid: 0,
        outstanding: 0,
      };
      row.expected += cents(p.expected);
      row.paid += cents(p.paid);
      row.outstanding += Math.max(0, cents(p.expected) - cents(p.paid));
      map.set(k, row);
    }
    return [...map.values()].map((r) => ({
      ...r,
      expected: r.expected / 100,
      paid: r.paid / 100,
      outstanding: r.outstanding / 100,
    }));
  };
  return {
    income: sum(selected, "INCOME"),
    expense: sum(selected, "EXPENSE"),
    ledger: selected,
    charges,
    byTeacher: groups((p) => p.teacherId),
    byClass: groups((p) => p.classId),
    bySubject: groups((p) =>
      subjectForClass(classes.find((c) => c.id === p.classId)?.name || ""),
    ),
    months: Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      income: sum(
        active.filter((t) => monthOf(t) === i + 1),
        "INCOME",
      ),
      expense: sum(
        active.filter((t) => monthOf(t) === i + 1),
        "EXPENSE",
      ),
      collected:
        payments
          .filter((p) => p.month === i + 1)
          .reduce((n, p) => n + cents(p.paid), 0) / 100,
    })),
  };
}
