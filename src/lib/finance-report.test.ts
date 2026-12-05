import {
  financeReport,
  subjectForClass,
  type LedgerRow,
  type PaymentRow,
} from "./finance-report";
const entry = (props: Partial<LedgerRow> = {}): LedgerRow => ({
  id: "entry",
  kind: "INCOME",
  category: "OTHER",
  amount: 10,
  currency: "AZN",
  occurredAt: "2026-12-01T08:00:00Z",
  meta: {},
  branchId: null,
  ...props,
});
const payment = (props: Partial<PaymentRow> = {}): PaymentRow => ({
  id: "payment",
  classId: "ielts",
  teacherId: "teacher",
  studentId: "student",
  year: 2026,
  month: 12,
  expected: 100,
  paid: 50,
  ...props,
});
const classes = ["IELTS", "SAT Verbal", "SAT Math"].map((name) => ({
  id: name.toLowerCase(),
  name,
  teacherId: "teacher",
  branchId: null,
}));
test("IELTS, SAT Verbal and SAT Math stay separate and sum to total collections", () => {
  const report = financeReport(
    [],
    classes.map((c, i) =>
      payment({ id: String(i), classId: c.id, paid: (i + 1) * 10 }),
    ),
    classes,
    12,
  );
  expect(report.bySubject.map((r) => [r.key, r.paid])).toEqual([
    ["IELTS", 10],
    ["SAT Verbal", 20],
    ["SAT Math", 30],
  ]);
  expect(report.months[11].collected).toBe(60);
});
test("combined subjects are never double counted or arbitrarily divided", () => {
  expect(subjectForClass("SAT Math + SAT Verbal")).toBe(
    "Unallocated / combined subjects",
  );
  expect(subjectForClass(" SAT_MATH ")).toBe("SAT Math");
});
test("money uses cents, voided/demo/foreign entries are excluded", () => {
  const report = financeReport(
    [
      entry({ amount: 0.1 }),
      entry({ amount: 0.2 }),
      entry({ amount: 100, meta: { voidedAt: "date" } }),
      entry({ meta: { seeded: true } }),
      entry({ currency: "USD" }),
      entry({ kind: "EXPENSE", amount: 0.2 }),
    ],
    [],
    [],
    12,
  );
  expect(report.income).toBe(0.3);
  expect(report.expense).toBe(0.2);
  expect(report.ledger).toHaveLength(3);
});
test("one student overpayment never offsets another student outstanding balance", () => {
  const report = financeReport(
    [],
    [payment({ paid: 150 }), payment({ id: "p2", paid: 20 })],
    classes,
    12,
  );
  expect(report.byTeacher[0]).toMatchObject({
    expected: 200,
    paid: 170,
    outstanding: 80,
  });
});
test("cash month uses Baku time and fee months remain independent", () => {
  const report = financeReport(
    [
      entry({ occurredAt: "2026-11-30T21:00:00Z" }),
      entry({ occurredAt: "2026-11-30T19:59:00Z", amount: 20 }),
    ],
    [payment(), payment({ month: 11, paid: 80 })],
    classes,
    12,
  );
  expect(report.income).toBe(10);
  expect(report.charges).toHaveLength(1);
  expect(report.months[10]).toMatchObject({ income: 20, collected: 80 });
});
test("full year includes all billing months and historical teacher ids", () => {
  const report = financeReport(
    [],
    [payment(), payment({ teacherId: "old-teacher", month: 1 })],
    classes,
    0,
  );
  expect(report.byTeacher).toHaveLength(2);
  expect(report.charges).toHaveLength(2);
});
