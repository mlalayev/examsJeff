import { POST, PATCH } from "@/app/api/boss/finance/entries/route";
import { GET } from "@/app/api/boss/finance/overview/route";
import { prisma } from "@/lib/prisma";
import { requireBoss } from "@/lib/auth-utils";
jest.mock("@/lib/auth-utils", () => ({ requireBoss: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    financeTxn: {
      upsert: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    branch: { findUnique: jest.fn(), findMany: jest.fn() },
    user: { findFirst: jest.fn(), findMany: jest.fn() },
    class: { findMany: jest.fn() },
    classMonthlyPayment: { findMany: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  },
}));
const db = prisma as any;
const payload = {
  id: "367d02a0-d2db-46f7-839c-4da31254a93d",
  kind: "EXPENSE",
  category: "SALARY",
  amount: 900.25,
  date: "2027-01-05",
  description: "December salary",
  branchId: null,
  teacherId: "teacher",
  salaryMonth: "2026-12",
};
const req = (body: any) =>
  new Request("http://localhost/api/boss/finance/entries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  jest.resetAllMocks();
  (requireBoss as jest.Mock).mockResolvedValue({ id: "boss", role: "BOSS" });
  db.user.findFirst.mockResolvedValue({ id: "teacher" });
  db.financeTxn.upsert.mockImplementation(async ({ create }: any) => create);
  db.$transaction.mockImplementation(async (fn: any) => fn(db));
  db.financeTxn.findMany.mockResolvedValue([]);
  db.class.findMany.mockResolvedValue([]);
  db.classMonthlyPayment.findMany.mockResolvedValue([]);
  db.user.findMany.mockResolvedValue([]);
  db.branch.findMany.mockResolvedValue([]);
});
test("manual salary keeps amount and salary month separate from payment date", async () => {
  const r = await POST(req(payload));
  expect(r.status).toBe(201);
  expect(db.financeTxn.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      update: {},
      create: expect.objectContaining({
        amount: 900.25,
        occurredAt: new Date("2027-01-05T08:00:00Z"),
        meta: expect.objectContaining({
          salaryMonth: "2026-12",
          teacherId: "teacher",
          createdById: "boss",
        }),
      }),
    }),
  );
});
test.each([
  { amount: -1 },
  { amount: 1.001 },
  { teacherId: null },
  { salaryMonth: undefined },
  { kind: "INCOME" },
  { date: "2026-02-30" },
])("rejects invalid salary input %j", async (patch) => {
  expect((await POST(req({ ...payload, ...patch }))).status).toBe(400);
  expect(db.financeTxn.upsert).not.toHaveBeenCalled();
});
test("requires Boss access for read/write/void", async () => {
  (requireBoss as jest.Mock).mockRejectedValue(
    new Error("Forbidden: Boss access required"),
  );
  expect((await POST(req(payload))).status).toBe(403);
  expect((await PATCH(req({ id: "entry", reason: "Mistake" }))).status).toBe(
    403,
  );
  expect(
    (await GET(new Request("http://localhost/api?year=2026"))).status,
  ).toBe(403);
  expect(db.financeTxn.upsert).not.toHaveBeenCalled();
});
test("void preserves original metadata and stores who and why", async () => {
  db.financeTxn.findUnique.mockResolvedValue({
    id: "entry",
    meta: { source: "BOSS_LEDGER", salaryMonth: "2026-12" },
  });
  db.financeTxn.update.mockResolvedValue({ id: "entry" });
  expect(
    (await PATCH(req({ id: "entry", reason: "Incorrect amount" }))).status,
  ).toBe(200);
  expect(db.financeTxn.update).toHaveBeenCalledWith({
    where: { id: "entry" },
    data: {
      meta: expect.objectContaining({
        salaryMonth: "2026-12",
        voidedById: "boss",
        voidReason: "Incorrect amount",
        voidedAt: expect.any(String),
      }),
    },
  });
});
test("void retry is idempotent", async () => {
  db.financeTxn.findUnique.mockResolvedValue({
    id: "entry",
    meta: { source: "BOSS_LEDGER", voidedAt: "already" },
  });
  expect(
    (await PATCH(req({ id: "entry", reason: "Incorrect amount" }))).status,
  ).toBe(200);
  expect(db.financeTxn.update).not.toHaveBeenCalled();
});
test("legacy entries cannot be silently voided", async () => {
  db.financeTxn.findUnique.mockResolvedValue({ meta: {} });
  expect(
    (await PATCH(req({ id: "entry", reason: "Incorrect amount" }))).status,
  ).toBe(403);
});
test("overview uses Baku year boundary and queries salary month independently", async () => {
  expect(
    (await GET(new Request("http://localhost/api?year=2026&branchId=branch")))
      .status,
  ).toBe(200);
  expect(db.financeTxn.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        occurredAt: {
          gte: new Date("2025-12-31T20:00:00Z"),
          lt: new Date("2026-12-31T20:00:00Z"),
        },
        branchId: "branch",
      },
    }),
  );
  expect(db.financeTxn.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        category: "SALARY",
        meta: { path: ["salaryMonth"], string_starts_with: "2026-" },
        branchId: "branch",
      },
    }),
  );
});

test("reusing an entry id with changed amount reports a conflict without overwriting", async () => {
  db.financeTxn.upsert.mockResolvedValue({
    ...payload,
    amount: 1,
    occurredAt: new Date("2027-01-05T08:00:00Z"),
    meta: {},
  });
  expect((await POST(req(payload))).status).toBe(409);
});
