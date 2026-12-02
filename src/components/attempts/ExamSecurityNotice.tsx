import { requiresLockdown, LOCKDOWN_NOTICE_V3 } from '@/lib/exam-integrity-policy';
export function ExamSecurityNotice({category}:{category:string}) {
 if(!requiresLockdown(category))return null;
 return <aside className="my-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><strong>Exam security: one warning, then disqualification</strong><p className="mt-2">{LOCKDOWN_NOTICE_V3}</p><p className="mt-2">Tablets use active-page monitoring without requiring fullscreen. Use the built-in calculator where available.</p></aside>;
}
