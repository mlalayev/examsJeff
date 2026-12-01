import { teacherAssignmentsSchema, enrollStudent, EnrollmentError } from "@/lib/student-enrollment";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, canCreatePartnerAccount } from "@/lib/auth-utils";
import { z } from "zod";
import { preparePasswordForStorage } from "@/lib/user-password";

const createUserSchema = z.object({
  firstName: z.string().min(2, "First name must be at least 2 characters"),
  lastName: z.string().min(2, "Last name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["STUDENT", "TEACHER", "ADMIN", "PARENT", "PARTNER", "BOSS", "BRANCH_ADMIN", "BRANCH_BOSS", "CREATOR"]),
  branchId: z.string().nullable(),
  approved: z.boolean().optional(),
  teacherAssignments: teacherAssignmentsSchema,
  childIds: z.array(z.string().min(1)).optional(),
  tags: z.array(z.string().min(1)).max(20).optional(),
  teacherProfile: z.object({phoneNumber:z.string().optional(),dateOfBirth:z.string().date("Invalid date of birth").nullable().optional()}).optional(),
  studentProfile: z
    .object({
      phoneNumber: z.string().optional(),
      dateOfBirth: z.string().nullable().optional(),
      program: z.string().optional(),
      paymentDate: z.string().nullable().optional(),
      paymentAmount: z.string().nullable().optional(),
      studyTypes: z.array(z.string()).optional(),
      lessonModes: z.array(z.string()).optional(),
      studentKind: z.enum(["STUDENT", "EXAM_TAKER"]).optional(),
      studyStatus: z.enum(["CONTINUES", "FINISHED", "STOPPED"]).optional(),
    })
    .optional(),
});

// Shared user modal: ADMIN, BOSS and CREATOR may create the roles in this schema.
// Higher-privilege roles remain available only through creator user management.
export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const callerRole = (user as any).role;
    const body = await request.json();
    const validatedData = createUserSchema.parse(body);

    if (validatedData.role === "PARTNER") {
      if (!canCreatePartnerAccount(callerRole)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else if (!["ADMIN", "BOSS", "CREATOR"].includes(callerRole)) {
      return NextResponse.json({ error: "Forbidden: ADMIN, BOSS or CREATOR access required" }, { status: 403 });
    }

    if (["BOSS","BRANCH_ADMIN","BRANCH_BOSS","CREATOR"].includes(validatedData.role) && callerRole !== "CREATOR") return NextResponse.json({error:"Only Creator can create this role"},{status:403});
    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: validatedData.email }
    });

    if (existingUser) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 });
    }

    const { passwordHash, passwordEncrypted } = await preparePasswordForStorage(validatedData.password);

    // Validate student-specific requirements
    if (validatedData.role === "STUDENT" && !validatedData.branchId) {
      return NextResponse.json({ error: "Branch is required for students" }, { status: 400 });
    }

    // Validate parent-specific requirements
    if (validatedData.role === "PARENT") {
      const childIds = validatedData.childIds ?? [];
      if (childIds.length === 0) {
        return NextResponse.json({ error: "At least one child is required for parents" }, { status: 400 });
      }

      const children = await prisma.user.findMany({
        where: { id: { in: childIds }, role: "STUDENT" },
        select: { id: true },
      });

      if (children.length !== childIds.length) {
        return NextResponse.json({ error: "One or more selected children are invalid" }, { status: 400 });
      }
    }

    const newUser = await prisma.$transaction(async tx => {
      const created = await tx.user.create({
        data: {
          firstName: validatedData.firstName,
          lastName: validatedData.lastName,
          email: validatedData.email,
          passwordHash,
          passwordEncrypted,
          role: validatedData.role,
          approved: validatedData.role === "PARTNER" ? true : (validatedData.approved ?? true),
          branchId: validatedData.role === "PARTNER" ? null : validatedData.branchId,
          tags: validatedData.tags ?? [],
          ...(validatedData.role === "TEACHER" && validatedData.teacherProfile && {teacherProfile:{create:{phoneNumber:validatedData.teacherProfile.phoneNumber || "",dateOfBirth:validatedData.teacherProfile.dateOfBirth ? new Date(validatedData.teacherProfile.dateOfBirth) : null}}}),
          ...(validatedData.role === "STUDENT" && validatedData.branchId && validatedData.studentProfile && {
            studentProfile: {
              create: {
                branchId: validatedData.branchId,
                phoneNumber: validatedData.studentProfile.phoneNumber || null,
                dateOfBirth: validatedData.studentProfile.dateOfBirth ? new Date(validatedData.studentProfile.dateOfBirth) : null,
                program: validatedData.studentProfile.program || null,
                paymentDate: validatedData.studentProfile.paymentDate ? new Date(validatedData.studentProfile.paymentDate) : null,
                paymentAmount: validatedData.studentProfile.paymentAmount ? parseFloat(validatedData.studentProfile.paymentAmount) : null,
                studyTypes: validatedData.studentProfile.studyTypes ?? [],
                lessonModes: validatedData.studentProfile.lessonModes ?? [],
                studentKind: validatedData.studentProfile.studentKind ?? "STUDENT",
                studyStatus: validatedData.studentProfile.studyStatus ?? "CONTINUES",
              }
            }
          }),
          ...(validatedData.role === "PARENT" && {
            childrenAsParent: {
              create: (validatedData.childIds ?? []).map((childId) => ({
                childId,
              })),
            },
          }),
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
          approved: true,
          branchId: true,
          createdAt: true,
        }
      });

      await enrollStudent(tx, created.id, created.role, created.branchId, validatedData.teacherAssignments, validatedData.studentProfile?.paymentDate);
      return created;
    });

    return NextResponse.json({ 
      message: "User created successfully", 
      user: newUser 
    }, { status: 201 });

  } catch (error) {
    if (error instanceof EnrollmentError) return NextResponse.json({error:error.message},{status:400});
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }

    console.error("Create user error:", error);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}

