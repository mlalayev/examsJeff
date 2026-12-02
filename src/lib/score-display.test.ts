import {formatScore,formatExamScore} from './score-display';
test.each([[72.727272727, '73'],[86.36363636,'86'],[90.9090909,'91'],[0,'0']])('rounds %s for display',(value,expected)=>expect(formatScore(value)).toBe(expected));
test('IELTS half bands remain intact and SAT is a percentage',()=>{expect(formatExamScore('IELTS',6.5)).toBe('Band 6.5');expect(formatExamScore('SAT',72.7272727)).toBe('73%');expect(formatExamScore('MATH',86.363636)).toBe('86%');expect(formatExamScore('SAT',null)).toBe('Pending');expect(formatScore(NaN)).toBe('—')});
