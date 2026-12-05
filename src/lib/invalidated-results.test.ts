import { GET } from '@/app/api/attempts/[attemptId]/results/route';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth-utils';
jest.mock('@/lib/prisma', () => ({ prisma: { parentChild:{findFirst:jest.fn()}, exam:{findUnique:jest.fn()},user:{findUnique:jest.fn()}, attempt: { findUnique: jest.fn() }, examIntegrity: { findUnique: jest.fn() }, attemptAnswer: { findMany: jest.fn() } } }));
jest.mock('@/lib/auth-utils', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/teacher-exam-scope', () => ({ teacherStudentScope: jest.fn().mockResolvedValue({ categories: [] }) }));
jest.mock('@/lib/coins', () => ({ getAttemptCoinReward: jest.fn() }));
const db = prisma as any;
beforeEach(() => {
  jest.clearAllMocks();
  (requireAuth as jest.Mock).mockResolvedValue({ id: 'admin', role: 'ADMIN' });
  db.examIntegrity.findUnique.mockResolvedValue({ state: 'INVALID' });
  db.attempt.findUnique.mockResolvedValue({ id: 'a', status: 'DISQUALIFIED', studentId: 'student', branchId: 'b', answers: null, sections: [], booking: { studentId: 'student', student: { email: 's@example.com' }, exam: { title: 'Test', category: 'GENERAL_ENGLISH', sections: [{ id: 'sec', type: 'READING', title: 'Reading', questions: [{ id: 'q', qtype: 'MCQ_SINGLE', prompt: { text: 'Question' }, options: ['Yes','No'], answerKey: { index: 0 } }] }] } } });
  db.attemptAnswer.findMany.mockImplementation(async ({where}: any) => where.section ? [] : [{ questionId: 'q', section: 'READING', answer: 0 }]);
});
test('staff can review a disqualified attempt using normalized saved answers', async () => {
  const response = await GET({} as any, { params: Promise.resolve({ attemptId: 'a' }) });
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.reviewOnly).toBe(true);
  expect(body.status).toBe('DISQUALIFIED');
  expect(body.summary.totalCorrect).toBe(1);
  expect(body.summary.totalPercentage).toBe(100);
  expect(body.sections[0].questions[0].isCorrect).toBe(true);
});
test('unrelated branch staff cannot access invalidated answer keys', async () => {
  (requireAuth as jest.Mock).mockResolvedValue({ id: 'teacher', role: 'TEACHER', branchId: 'other' });
  const response = await GET({} as any, { params: Promise.resolve({ attemptId: 'a' }) });
  expect(response.status).toBe(403);
});

test.each([['2',2],[2,'2'],[' School ','school']])('result review scores short text with the shared grader', async (actual,expected) => {
 const attempt=await db.attempt.findUnique();
 attempt.booking.exam.sections[0].questions[0]={id:'q',qtype:'SHORT_TEXT',prompt:{text:'Question'},answerKey:{answers:[expected]}};
 db.attempt.findUnique.mockResolvedValue(attempt);
 db.attemptAnswer.findMany.mockImplementation(async ({where}:any)=>where.section?[]:[{questionId:'q',section:'READING',answer:actual}]);
 const response=await GET({} as any,{params:Promise.resolve({attemptId:'a'})});
 const body=await response.json();
 expect(body.sections[0].questions[0].isCorrect).toBe(true);
 expect(body.summary.totalCorrect).toBe(1);
});

test.each(['SUBMITTED','DISQUALIFIED'])('staff can open a %s attempt without a booking',async status=>{
 const attempt=await db.attempt.findUnique();db.exam.findUnique.mockResolvedValue(attempt.booking.exam);db.user.findUnique.mockResolvedValue({firstName:'Test',lastName:'Student',email:'s@example.com'});db.attempt.findUnique.mockResolvedValue({...attempt,examId:'exam',booking:null,status});db.examIntegrity.findUnique.mockResolvedValue(status==='DISQUALIFIED'?{state:'INVALID'}:null);
 const response=await GET({} as any,{params:Promise.resolve({attemptId:'a'})});const body=await response.json();expect(response.status).toBe(200);expect(body.examTitle).toBe('Test');expect(body.studentName).toBe('Test Student');expect(db.exam.findUnique).toHaveBeenCalledWith(expect.objectContaining({where:{id:'exam'}}));
});
test('an unrelated student cannot read results when booking is absent',async()=>{const attempt=await db.attempt.findUnique();db.exam.findUnique.mockResolvedValue(attempt.booking.exam);db.user.findUnique.mockResolvedValue({email:'s@example.com'});db.attempt.findUnique.mockResolvedValue({...attempt,booking:null});(requireAuth as jest.Mock).mockResolvedValue({id:'other',role:'STUDENT'});expect((await GET({} as any,{params:Promise.resolve({attemptId:'a'})})).status).toBe(403)});


test('an assigned parent can read submitted results without receiving answer keys',async()=>{
 const attempt=await db.attempt.findUnique();db.attempt.findUnique.mockResolvedValue({...attempt,status:'SUBMITTED'});db.examIntegrity.findUnique.mockResolvedValue(null);db.parentChild.findFirst.mockResolvedValue({id:'link'});(requireAuth as jest.Mock).mockResolvedValue({id:'parent',role:'PARENT',approved:true});
 const response=await GET({} as any,{params:Promise.resolve({attemptId:'a'})});const body=await response.json();expect(response.status).toBe(200);expect(body.role).toBe('PARENT');expect(db.parentChild.findFirst).toHaveBeenCalledWith({where:{parentId:'parent',childId:'student'},select:{id:true}});expect(JSON.stringify(body)).not.toContain('answerKey');
});
test('an unrelated parent cannot read submitted results',async()=>{
 const attempt=await db.attempt.findUnique();db.attempt.findUnique.mockResolvedValue({...attempt,status:'SUBMITTED'});db.examIntegrity.findUnique.mockResolvedValue(null);db.parentChild.findFirst.mockResolvedValue(null);(requireAuth as jest.Mock).mockResolvedValue({id:'other-parent',role:'PARENT',approved:true});
 expect((await GET({} as any,{params:Promise.resolve({attemptId:'a'})})).status).toBe(403);
});
