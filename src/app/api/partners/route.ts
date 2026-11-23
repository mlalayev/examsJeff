import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminOrBoss } from "@/lib/auth-utils";
import { handleApiError } from "@/lib/api-helpers";
import { preparePasswordForStorage } from "@/lib/user-password";
const profile = z.object({kind:z.enum(["PARTNER","UNIVERSITY"]),organization:z.string().trim().min(1).max(200)});
const account = profile.extend({firstName:z.string().trim().min(2),lastName:z.string().trim().min(2),email:z.string().trim().email(),password:z.string().min(6)});
const placement = z.object({partnerId:z.string().min(1),studentId:z.string().min(1),direction:z.enum(["INBOUND","UNIVERSITY"]),university:z.string().trim().max(200).optional(),notes:z.string().trim().max(2000).optional()}).refine(v=>v.direction!=="UNIVERSITY" || !!v.university,{message:"University is required"});
export async function GET(){try{
 await requireAdminOrBoss();
 const partners=await prisma.user.findMany({where:{role:"PARTNER"},select:{id:true,firstName:true,lastName:true,email:true,partnerProfile:{include:{placements:{include:{student:{select:{id:true,firstName:true,lastName:true}}},orderBy:{createdAt:"desc"}}}},referralsAsPartner:{select:{id:true,studentFirstName:true,studentLastName:true,status:true}}},orderBy:{firstName:"asc"}});
 const students=await prisma.user.findMany({where:{role:"STUDENT"},select:{id:true,firstName:true,lastName:true,email:true},orderBy:{firstName:"asc"}});
 return NextResponse.json({partners,students});
}catch(e){return handleApiError(e,"Partners GET");}}
export async function POST(request:Request){try{
 await requireAdminOrBoss();const body=await request.json();
 if(body.action==="placement"){
 const data=placement.parse(body);const partner=await prisma.user.findFirst({where:{id:data.partnerId,role:"PARTNER"},select:{id:true,partnerProfile:true}});
 const student=await prisma.user.findFirst({where:{id:data.studentId,role:"STUDENT"},select:{id:true}});
 if(!partner?.partnerProfile || !student)return NextResponse.json({error:"Select a valid partner profile and student"},{status:400});
 const created=await prisma.partnerPlacement.create({data});return NextResponse.json({placement:created},{status:201});
 }
 const data=account.parse(body);
 const secret=await preparePasswordForStorage(data.password);
 const user=await prisma.user.create({data:{firstName:data.firstName,lastName:data.lastName,email:data.email,role:"PARTNER",approved:true,...secret,partnerProfile:{create:{kind:data.kind,organization:data.organization}}},select:{id:true}});
 return NextResponse.json({user},{status:201});
}catch(e){if((e as {code?:string}).code==="P2002")return NextResponse.json({error:"Email already exists"},{status:409});return handleApiError(e,"Partners POST");}}
export async function PATCH(request:Request){try{
 await requireAdminOrBoss();const body=await request.json();const data=profile.extend({userId:z.string().min(1)}).parse(body);
 if(!await prisma.user.findFirst({where:{id:data.userId,role:"PARTNER"},select:{id:true}}))return NextResponse.json({error:"Partner not found"},{status:404});
 const {userId,...values}=data;await prisma.partnerProfile.upsert({where:{userId},create:{userId,...values},update:values});return NextResponse.json({ok:true});
}catch(e){return handleApiError(e,"Partners PATCH");}}
export async function DELETE(request:Request){try{
 await requireAdminOrBoss();const {id}=z.object({id:z.string().min(1)}).parse(await request.json());await prisma.partnerPlacement.deleteMany({where:{id}});return NextResponse.json({ok:true});
}catch(e){return handleApiError(e,"Partners DELETE");}}
