/** Presentation only: stored scores and grading precision are unchanged. */
export function formatScore(value:number|null|undefined, decimals=0):string {
 return value == null || !Number.isFinite(value) ? '—' : String(Number(value.toFixed(decimals)));
}
export function formatExamScore(category:string|undefined, value:number|null|undefined):string {
 if(value==null || !Number.isFinite(value))return 'Pending';
 return category==='IELTS' ? `Band ${formatScore(value,1)}` : `${formatScore(value)}%`;
}
