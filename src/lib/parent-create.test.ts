jest.mock("@/lib/auth-utils", () => ({
  requireAuth: jest.fn().mockResolvedValue({ id: "boss", role: "BOSS" }),
  canCreatePartnerAccount: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock("@/lib/user-password", () => ({
  preparePasswordForStorage: jest
    .fn()
    .mockResolvedValue({
      passwordHash: "hash",
      passwordEncrypted: "encrypted",
    }),
}));
jest.mock("@/lib/student-enrollment", () => {
  const { z } = require("zod");
  return {
    teacherAssignmentsSchema: z.array(z.any()).default([]),
    enrollStudent: jest.fn(),
    EnrollmentError: class extends Error {},
  };
});
import { POST } from "@/app/api/admin/users/create/route";
import { prisma } from "@/lib/prisma";
const db = prisma as any;
const req = (childIds: string[]) =>
  new Request("http://localhost/api", {
    method: "POST",
    body: JSON.stringify({
      firstName: "Parent",
      lastName: "Account",
      email: "parent@example.com",
      password: "password123",
      role: "PARENT",
      branchId: null,
      childIds,
    }),
  });
beforeEach(() => {
  jest.clearAllMocks();
  db.user.findUnique.mockResolvedValue(null);
  db.user.findMany.mockResolvedValue([{ id: "one" }, { id: "two" }]);
  db.user.create.mockResolvedValue({
    id: "parent",
    role: "PARENT",
    branchId: null,
  });
  db.$transaction.mockImplementation((fn: any) => fn(db));
});
test("parent creation attaches all selected students in the same transaction", async () => {
  expect((await POST(req(["one", "two"]))).status).toBe(201);
  expect(db.user.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        role: "PARENT",
        childrenAsParent: { create: [{ childId: "one" }, { childId: "two" }] },
      }),
    }),
  );
});
test.each([[[]], [["one", "invalid"]]])(
  "invalid selection cannot create an unlinked or partly linked parent %j",
  async (ids) => {
    db.user.findMany.mockResolvedValue([{ id: "one" }]);
    expect((await POST(req(ids))).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  },
);
