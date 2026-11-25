import {NextResponse} from "next/server";
import {prisma} from "@/lib/prisma";
import {requireAdmin} from "@/lib/auth-utils";
import {handleApiError} from "@/lib/api-helpers";
import {studentBioSchema} from "@/lib/student-bio";
type Context={params:Promise<{id:string}>};
export async function GET(_request:Request,{params}:Context){try{
 await requireAdmin();const {id:studentId}=await params;
 const student=await prisma.user.findFirst({where:{id:studentId,role:"STUDENT"},select:{id:true,bio:true,parentsAsChild:{select:{parentId:true}}}});
 if(!student)return NextResponse.json({error:"Student not found"},{status:404});
 const parents=await prisma.user.findMany({where:{role:"PARENT"},select:{id:true,firstName:true,lastName:true,email:true},orderBy:{firstName:"asc"}});
 const universities=await prisma.partnerProfile.findMany({where:{kind:"UNIVERSITY"},select:{organization:true},distinct:["organization"]});
 return NextResponse.json({bio:student.bio,parentIds:student.parentsAsChild.map(p=>p.parentId),parents,universities:universities.map(u=>u.organization)});
}catch(e){return handleApiError(e,"Student bio GET");}}
export async function PUT(request:Request,{params}:Context){try{
 await requireAdmin();const {id:studentId}=await params;const {parentIds,...values}=studentBioSchema.parse(await request.json());
 if(!await prisma.user.findFirst({where:{id:studentId,role:"STUDENT"},select:{id:true}}))return NextResponse.json({error:"Student not found"},{status:404});
 if(await prisma.user.count({where:{id:{in:parentIds},role:"PARENT"}})!==parentIds.length)return NextResponse.json({error:"Select valid parent accounts"},{status:400});
 await prisma.$transaction(async tx=>{
 await tx.studentBio.upsert({where:{studentId},create:{studentId,...values},update:values});
 await tx.parentChild.deleteMany({where:{childId:studentId,parentId:{notIn:parentIds}}});
 for(const parentId of parentIds)await tx.parentChild.upsert({where:{parentId_childId:{parentId,childId:studentId}},create:{parentId,childId:studentId},update:{}});
 });return NextResponse.json({ok:true});
}catch(e){return handleApiError(e,"Student bio PUT");}}
