jest.mock('@/lib/prisma', () => ({ prisma: {
  user: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
  $transaction: jest.fn(),
} }));
jest.mock('next-auth/next', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authOptions: {} }));
jest.mock('@/lib/user-password', () => ({ preparePasswordForStorage: jest.fn() }));
jest.mock('@/lib/student-enrollment', () => ({
  ...jest.requireActual('./student-enrollment'), enrollStudent: jest.fn(),
}));

import { getServerSession } from 'next-auth/next';
import { prisma } from './prisma';
import { preparePasswordForStorage } from './user-password';
import { enrollStudent } from './student-enrollment';
import { POST } from '@/app/api/admin/users/create/route';

const db = prisma as any;
const session = getServerSession as jest.Mock;
const payload = {
  firstName: 'Test', lastName: 'Account', email: 'new@example.test',
  password: 'test-password-only', role: 'ADMIN', branchId: 'branch', approved: true,
};
const request = (overrides = {}) => new Request('http://localhost/api/admin/users/create', {
  method: 'POST', body: JSON.stringify({ ...payload, ...overrides }),
});

beforeEach(() => {
  jest.clearAllMocks();
  session.mockResolvedValue({ user: { id: 'creator', role: 'CREATOR' } });
  db.user.findUnique.mockResolvedValue(null);
  db.user.findMany.mockResolvedValue([{ id: 'child' }]);
  db.user.create.mockImplementation(async ({ data }: any) => ({
    id: 'new-user', role: data.role, branchId: data.branchId,
  }));
  db.$transaction.mockImplementation(async (run: any) => run(db));
  (preparePasswordForStorage as jest.Mock).mockResolvedValue({
    passwordHash: 'test-hash', passwordEncrypted: 'test-encrypted',
  });
});

test("teacher birth date is persisted with account creation",async()=>{const r=await POST(request({role:"TEACHER",teacherProfile:{phoneNumber:"12345678",dateOfBirth:"1990-05-12"}}));expect(r.status).toBe(201);expect(db.user.create.mock.calls[0][0].data.teacherProfile.create).toEqual({phoneNumber:"12345678",dateOfBirth:new Date("1990-05-12")})});
test("invalid teacher birth date does not create an account",async()=>{expect((await POST(request({role:"TEACHER",teacherProfile:{dateOfBirth:"invalid"}}))).status).toBe(400);expect(db.user.create).not.toHaveBeenCalled()});
test("teacher birth date remains optional",async()=>{expect((await POST(request({role:"TEACHER",teacherProfile:{dateOfBirth:null}}))).status).toBe(201);expect(db.user.create.mock.calls[0][0].data.teacherProfile.create.dateOfBirth).toBeNull()});
