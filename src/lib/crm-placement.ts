import type { Prisma } from "@prisma/client";

/** Called within the booking transaction: repeated assignments reuse the contact. */
export async function syncPlacementContact(tx: Prisma.TransactionClient, student: {id:string;firstName:string|null;lastName:string|null;email:string}, createdById:string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${student.email.toLowerCase()}))`;
  const linked = await tx.crmContact.findUnique({where:{studentId:student.id}});
  const matches = linked ? [] : await tx.crmContact.findMany({where:{studentId:null,email:{equals:student.email,mode:"insensitive"}},take:2});
  // Ambiguous legacy email matches remain intact; create a clearly linked contact.
  const existing = linked || (matches.length===1 ? matches[0] : null);
  if (existing) {
    return tx.crmContact.update({where:{id:existing.id},data:{studentId:student.id,status:"CONSULTATION_BOOKED"}});
  }
  const profile = await tx.studentProfile.findUnique({where:{studentId:student.id},select:{phoneNumber:true,dateOfBirth:true}});
  return tx.crmContact.create({data:{studentId:student.id,firstName:student.firstName||student.email,lastName:student.lastName||"",email:student.email,phoneNumber:profile?.phoneNumber||"",dateOfBirth:profile?.dateOfBirth,contactReason:"Placement test",status:"CONSULTATION_BOOKED",createdById}});
}

