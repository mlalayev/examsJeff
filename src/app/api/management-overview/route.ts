import {formatExamScore} from "@/lib/score-display";
import {NextResponse} from "next/server";
import {prisma} from "@/lib/prisma";
import {requireBoss} from "@/lib/auth-utils";
import {handleApiError} from "@/lib/api-helpers";
import {studentListWhereForBucket} from "@/lib/study-types";
import {daysUntilBirthday} from "@/lib/upcoming-birthday";
import {computeAttemptPercentFromSections} from "@/lib/attempt-score";
export async function GET(request:Request){try{
 await requireBoss();const params=new URL(request.url).searchParams;const page=Math.max(0,Math.min(100000,Math.floor(Number(params.get("page"))||0)));
 const activeWhere={role:"STUDENT" as const,...studentListWhereForBucket("ACTIVE")};
 const [activeCount,active,birthdays,attempts,attemptCount]=await Promise.all([
 prisma.user.count({where:activeWhere}),prisma.user.findMany({where:activeWhere,select:{id:true,firstName:true,lastName:true,email:true,branch:{select:{name:true}}},orderBy:{createdAt:"desc"},take:5}),
 prisma.user.findMany({where:{role:"STUDENT",studentProfile:{is:{dateOfBirth:{not:null},archivedAt:null}}},select:{id:true,firstName:true,lastName:true,email:true,studentProfile:{select:{dateOfBirth:true}}}}),
 prisma.attempt.findMany({where:{submittedAt:{not:null}},orderBy:[{submittedAt:"desc"},{id:"desc"}],skip:page*5,take:5,select:{id:true,studentId:true,examId:true,submittedAt:true,status:true,bandOverall:true,sections:{select:{type:true,rawScore:true,maxScore:true,rubric:true}}}}),prisma.attempt.count({where:{submittedAt:{not:null}}})]);
 const [students,exams]=await Promise.all([prisma.user.findMany({where:{id:{in:attempts.map(a=>a.studentId)}},select:{id:true,firstName:true,lastName:true,email:true}}),prisma.exam.findMany({where:{id:{in:attempts.map(a=>a.examId)}},select:{id:true,title:true,category:true}})]);
 const name=(u:{firstName:string|null;lastName:string|null;email:string})=>[u.firstName,u.lastName].filter(Boolean).join(" ")||u.email;
 return NextResponse.json({activeCount,active:active.map(u=>({...u,name:name(u)})),birthdays:birthdays.map(u=>({id:u.id,name:name(u),days:daysUntilBirthday(u.studentProfile!.dateOfBirth!)})).filter(u=>u.days<=30).sort((a,b)=>a.days-b.days),attemptCount,page,attempts:attempts.map(a=>{const u=students.find(u=>u.id===a.studentId);const score=computeAttemptPercentFromSections(a.sections);return {id:a.id,name:u?name(u):"Deleted student",exam:exams.find(e=>e.id===a.examId)?.title||"Exam",date:a.submittedAt,score:a.status==="DISQUALIFIED"?"Invalidated":formatExamScore(exams.find(e=>e.id===a.examId)?.category,a.bandOverall ?? score)};})});
}catch(e){return handleApiError(e,"Management overview");}}
