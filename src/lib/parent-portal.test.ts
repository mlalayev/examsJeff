import { GET } from "@/app/api/parent/overview/route";
import { GET as students } from "@/app/api/admin/parent-students/route";
import { requireAuth, requireAdmin } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
jest.mock("@/lib/auth-utils", () => ({
  requireAuth: jest.fn(),
  requireAdmin: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    parentChild: { findMany: jest.fn() },
    attempt: { findMany: jest.fn() },
    exam: { findMany: jest.fn() },
    weeklyReport: { findMany: jest.fn() },
    dailyReport: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
  },
}));
const db = prisma as any;
const request = (query = "") =>
  new Request("http://localhost/api/parent/overview?year=2026" + query);
const attempt = {
  id: "a",
  examId: "exam",
  status: "SUBMITTED",
  createdAt: new Date("2026-12-04"),
  submittedAt: new Date("2026-12-04"),
  integrity: null,
  sections: [{ type: "READING", rawScore: 8, maxScore: 10 }],
};
beforeEach(() => {
  jest.resetAllMocks();
  (requireAuth as jest.Mock).mockResolvedValue({
    id: "parent",
    role: "PARENT",
    approved: true,
  });
  db.parentChild.findMany.mockResolvedValue([
    {
      child: {
        id: "child",
        firstName: "Test",
        lastName: "Student",
        email: "test@example.com",
      },
    },
  ]);
  db.attempt.findMany.mockResolvedValue([attempt]);
  db.exam.findMany.mockResolvedValue([
    { id: "exam", title: "SAT Math", category: "SAT", track: "MATH" },
  ]);
  db.weeklyReport.findMany.mockResolvedValue([
    {
      id: "w",
      subject: "Math",
      text: "Weekly progress",
      weekStart: new Date("2026-12-01"),
      updatedAt: new Date("2026-12-04"),
    },
  ]);
  db.dailyReport.findMany.mockResolvedValue([
    {
      id: "d",
      subject: "Math",
      text: "Daily progress",
      day: new Date("2026-12-04"),
      updatedAt: new Date("2026-12-04"),
    },
  ]);
});
test("only assigned child queries run and saved reports are delivered without copying or mutation", async () => {
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const body = await response.json();
  expect(body.attempts[0]).toMatchObject({
    percent: 80,
    group: "SAT · MATH",
    canView: true,
  });
  expect(body.attempts[0]).not.toHaveProperty("sections");
  expect(body.reports.map((r: any) => r.text)).toEqual([
    "Daily progress",
    "Weekly progress",
  ]);
  expect(db.parentChild.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { parentId: "parent" } }),
  );
  for (const table of ["attempt", "weeklyReport", "dailyReport"])
    expect(db[table].findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ studentId: "child" }),
      }),
    );
});
test("query tampering cannot expose another student", async () => {
  expect((await GET(request("&studentId=other"))).status).toBe(403);
  expect(db.attempt.findMany).not.toHaveBeenCalled();
  expect(db.weeklyReport.findMany).not.toHaveBeenCalled();
});
test.each([
  { role: "STUDENT", approved: true },
  { role: "PARENT", approved: false },
  { role: "TEACHER", approved: true },
])("rejects unauthorized role or unapproved account %j", async (user) => {
  (requireAuth as jest.Mock).mockResolvedValue({ id: "other", ...user });
  expect((await GET(request())).status).toBe(403);
  expect(db.parentChild.findMany).not.toHaveBeenCalled();
});
test("no assigned students returns a safe empty state", async () => {
  db.parentChild.findMany.mockResolvedValue([]);
  const body = await (await GET(request())).json();
  expect(body).toMatchObject({
    children: [],
    studentId: null,
    reports: [],
    attempts: [],
  });
  expect(db.attempt.findMany).not.toHaveBeenCalled();
});
test.each([
  { status: "IN_PROGRESS" },
  { status: "DISQUALIFIED" },
  { integrity: { state: "INVALID" } },
  { sections: [] },
])(
  "incomplete, invalid and unscored attempts do not become zero progress points %j",
  async (patch) => {
    db.attempt.findMany.mockResolvedValue([{ ...attempt, ...patch }]);
    const body = await (await GET(request())).json();
    expect(body.attempts[0].percent).toBeNull();
  },
);
test("switching to another assigned child scopes all reports and exams", async () => {
  db.parentChild.findMany.mockResolvedValue([
    { child: { id: "child", firstName: "One" } },
    { child: { id: "second", firstName: "Two" } },
  ]);
  expect((await GET(request("&studentId=second"))).status).toBe(200);
  expect(db.weeklyReport.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ studentId: "second" }),
    }),
  );
});
test("invalid year is rejected before database reads", async () => {
  expect((await GET(new Request("http://localhost/api?year=bad"))).status).toBe(
    400,
  );
  expect(db.parentChild.findMany).not.toHaveBeenCalled();
});
test("student picker exposes only minimal student fields to authorized staff", async () => {
  (requireAdmin as jest.Mock).mockResolvedValue({ id: "boss" });
  db.user.findMany.mockResolvedValue([
    {
      id: "child",
      firstName: "Test",
      lastName: "Student",
      email: "test@example.com",
    },
  ]);
  const r = await students(new Request("http://localhost/api?search=Test"));
  expect(r.status).toBe(200);
  expect(db.user.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ role: "STUDENT" }),
      select: { id: true, firstName: true, lastName: true, email: true },
      take: 30,
    }),
  );
});
test("parents cannot search the entire student directory", async () => {
  (requireAdmin as jest.Mock).mockRejectedValue(new Error("Forbidden"));
  expect((await students(new Request("http://localhost/api"))).status).toBe(
    403,
  );
  expect(db.user.findMany).not.toHaveBeenCalled();
});
