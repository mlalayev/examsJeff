import { teacherStudentScope } from '@/lib/teacher-exam-scope';
import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth-utils';
import { prisma } from '@/lib/prisma';
import { canReviewIntegrity } from '@/lib/exam-integrity';
import { isTabletDevice, isTerminalSecurityEvent } from '@/lib/exam-device';
import { LOCKDOWN_POLICY_VERSION } from '@/lib/exam-integrity-policy';
import { z } from 'zod';

type Context = { params: Promise<{ attemptId: string }> };
const eventSchema = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum(['FULLSCREEN_EXIT', 'PAGE_HIDDEN', 'PAGE_LEAVE', 'WINDOW_BLUR', 'FOCUS_LOST', 'RESUMED', 'OFFLINE', 'PASTE', 'WRITING_SNAPSHOT']),
  generation: z.number().int().min(0).optional(),
  length: z.number().int().min(0).max(100000).optional(),
  field: z.string().max(120).optional(),
});
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), accepted: z.literal(true), policyVersion: z.number().int().min(1).max(LOCKDOWN_POLICY_VERSION), monitoringMode: z.enum(['FULLSCREEN', 'TABLET']).default('FULLSCREEN'), maxTouchPoints: z.number().int().min(0).max(100).default(0) }),
  z.object({ action: z.literal('resume'), accepted: z.literal(true) }),
  z.object({ action: z.literal('event'), event: eventSchema }),
  z.object({ action: z.literal('review'), note: z.string().trim().min(10).max(2000) }),
]);

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireAuth();
    const { attemptId } = await params;
    const attempt = await prisma.attempt.findUnique({ where: { id: attemptId }, include: { integrity: true } });
    if (!attempt) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const staff = canReviewIntegrity(user, attempt);
    if (user.role === 'TEACHER') {
      const scope = await teacherStudentScope(user.id, attempt.studentId);
      const allowed = await prisma.exam.findFirst({where:{id:attempt.examId,category:{in:scope.categories}},select:{id:true}});
      if (!allowed) return NextResponse.json({error:'Forbidden'},{status:403});
    }
    const parent = user.role === 'PARENT' && !!(await prisma.parentChild.findFirst({ where: { parentId: user.id, childId: attempt.studentId }, select: { id: true } }));
    if (attempt.studentId !== user.id && !staff && !parent) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const exam = await prisma.exam.findUnique({ where: { id: attempt.examId }, select: { sections: { select: { type: true } } } });
    const events = staff && attempt.integrity ? await prisma.examIntegrityEvent.findMany({ where: { attemptId }, orderBy: { occurredAt: 'desc' }, take: 200 }) : [];
    const evidence = staff && attempt.integrity?.state === 'INVALID' ? {
      answers: attempt.answers,
      normalized: await prisma.attemptAnswer.findMany({ where: { attemptId }, select: { questionId: true, section: true, answer: true } }),
      sections: await prisma.attemptSection.findMany({ where: { attemptId }, select: { type: true, answers: true } }),
    } : undefined;
    const policy = !attempt.integrity || staff ? attempt.integrity : { state: attempt.integrity.state, policyVersion: attempt.integrity.policyVersion, monitoringMode: attempt.integrity.monitoringMode, violationCount: attempt.integrity.violationCount, warningPending: attempt.integrity.warningPending, acceptedAt: attempt.integrity.acceptedAt, invalidatedAt: attempt.integrity.invalidatedAt };
    return NextResponse.json({ policy, status: attempt.status, hasSpeaking: exam?.sections.some(s => s.type === 'SPEAKING'), canReview: staff, events, evidence }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return NextResponse.json({ error: 'Cannot load exam security state' }, { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 503 }); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await requireAuth();
    const { attemptId } = await params;
    const body = input.parse(await request.json());
    return await prisma.$transaction(async tx => {
      // Same row lock as submit: whichever commits first defines the terminal outcome.
      await tx.$queryRaw`SELECT id FROM attempts WHERE id = ${attemptId} FOR UPDATE`;
      const attempt = await tx.attempt.findUnique({ where: { id: attemptId }, include: { integrity: true } });
      if (!attempt) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (body.action === 'review') {
        if (!canReviewIntegrity(user, attempt)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        if (!attempt.integrity) return NextResponse.json({ error: 'No policy' }, { status: 400 });
        await tx.examIntegrity.update({ where: { attemptId }, data: { reviewNote: body.note, reviewedById: user.id, reviewedAt: new Date() } });
        // Review is an audit note, not a silent override or deletion of evidence.
        return NextResponse.json({ success: true });
      }
      if (attempt.studentId !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      const policy = attempt.integrity;
      if (!policy) return NextResponse.json({ success: true, exempt: true });
      if (body.action === 'resume') {
        if (policy.state !== 'ACTIVE' || attempt.status !== 'IN_PROGRESS') return NextResponse.json({error:'Attempt is closed'},{status:409});
        if (policy.warningPending) await tx.examIntegrity.update({where:{attemptId},data:{warningPending:false}});
        return NextResponse.json({success:true,violationCount:policy.violationCount,monitoringMode:policy.monitoringMode,policyVersion:policy.policyVersion});
      }
      if (body.action === 'start') {
        if (policy.warningPending) return NextResponse.json({error:'Acknowledge the warning before continuing',warning:true,violationCount:policy.violationCount},{status:409});
        if (policy.state === 'INVALID' || attempt.status !== 'IN_PROGRESS') return NextResponse.json({ error: 'Attempt is closed' }, { status: 409 });
        if (policy.state === 'ACTIVE' && body.policyVersion !== (policy.policyVersion || 1)) return NextResponse.json({ error: 'Reload the page to use the rules for this attempt.' }, { status: 409 });
        if (policy.state === 'PENDING') {
          if (body.policyVersion !== LOCKDOWN_POLICY_VERSION) return NextResponse.json({ error: 'Exam rules have changed. Reload the page and accept the updated rules.' }, { status: 409 });
          if (body.monitoringMode === 'TABLET' && !isTabletDevice(request.headers.get('user-agent') || '', body.maxTouchPoints)) {
            return NextResponse.json({ error: 'Tablet monitoring is only available on tablets' }, { status: 400 });
          }
          const now = new Date();
          await tx.examIntegrity.update({ where: { attemptId }, data: { state: 'ACTIVE', acceptedAt: now, monitoringMode: body.monitoringMode, policyVersion: LOCKDOWN_POLICY_VERSION } });
          await tx.attempt.update({ where: { id: attemptId }, data: { startedAt: now } });
        }
        return NextResponse.json({ success: true, policyVersion: policy.state === 'PENDING' ? LOCKDOWN_POLICY_VERSION : policy.policyVersion, monitoringMode: policy.state === 'PENDING' ? body.monitoringMode : policy.monitoringMode || 'FULLSCREEN' });
      }
      // Late browser events after successful submission must not disqualify a student.
      if (policy.state !== 'ACTIVE' || attempt.status !== 'IN_PROGRESS') return NextResponse.json({ success: true, ignored: true, invalidated: policy.state === 'INVALID' });
      const { event } = body;
      const terminal = isTerminalSecurityEvent(event.kind, policy.monitoringMode, policy.policyVersion);
      if (policy.policyVersion >= 3 && terminal && event.generation === undefined) return NextResponse.json({error:'Reload to use the updated exam rules'},{status:409});
      const exists = await tx.examIntegrityEvent.findUnique({ where: { id: event.id } });
      if (exists) return NextResponse.json({ success: exists.attemptId === attemptId, warning: policy.warningPending, violationCount: policy.violationCount }, { status: exists.attemptId === attemptId ? 200 : 400 });
      const count = await tx.examIntegrityEvent.count({ where: { attemptId } });
      if (count >= 2000 && !terminal) return NextResponse.json({ success: true, capped: true });
      await tx.examIntegrityEvent.create({ data: { id: event.id, attemptId, kind: event.kind, metadata: { length: event.length, field: event.field } } });
      // Correlated events from one departure consume only one chance.
      if (terminal && policy.policyVersion >= 3) {
        if (policy.warningPending || event.generation !== policy.violationCount) return NextResponse.json({success:true,ignored:true,warning:policy.warningPending,violationCount:policy.violationCount});
        if (policy.violationCount === 0) {
          await tx.examIntegrity.update({where:{attemptId},data:{violationCount:1,warningPending:true}});
          return NextResponse.json({success:true,warning:true,violationCount:1,invalidated:false});
        }
      }
      if (terminal) {
        await tx.examIntegrity.update({ where: { attemptId }, data: { state: 'INVALID', invalidatedAt: new Date(), ...(policy.policyVersion >= 3 ? {violationCount:2,warningPending:false} : {}) } });
        await tx.attempt.update({ where: { id: attemptId }, data: { status: 'DISQUALIFIED', bandOverall: null, placementLevel: null, placementBreakdown: undefined } });
      }
      return NextResponse.json({ success: true, invalidated: terminal });
    });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid security event' }, { status: 400 });
    return NextResponse.json({ error: 'Security update failed; please retry' }, { status: 503 });
  }
}
