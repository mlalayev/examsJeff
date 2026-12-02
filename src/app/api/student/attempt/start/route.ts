import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudent } from "@/lib/auth-utils";
import { newIntegrityPolicy } from "@/lib/exam-integrity-policy";

export async function POST(request: Request) {
  try {
    const user = await requireStudent();
    const studentId = (user as any).id;
    const body = await request.json();
    const { bookingId } = body;

    if (!bookingId) {
      return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
    }

    // Verify booking belongs to this student
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        exam: {
          include: {
            sections: {
              orderBy: { order: "asc" },
            },
          },
        },
      },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (booking.studentId !== studentId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Check if attempt already exists for this booking
    let attempt = await prisma.attempt.findUnique({
      where: { bookingId },
    });

    if (attempt) {
      // Return existing attempt
      return NextResponse.json({
        attemptId: attempt.id,
        examCategory: booking.exam.category,
        message: "Continuing existing attempt",
      });
    }

    // Create new attempt with sections
    // Use exam sections, not booking sections, to ensure we have all the actual sections
    const examSections = booking.exam.sections || [];
    
    attempt = await prisma.attempt.create({
      data: {
        bookingId,
        studentId,
        examId: booking.examId,
        branchId: booking.branchId,
        status: "IN_PROGRESS",
        startedAt: newIntegrityPolicy(booking.exam.category) ? null : new Date(),
        integrity: newIntegrityPolicy(booking.exam.category),
        sections: {
          create: examSections.map((section) => ({
            type: section.type,
            status: "IN_PROGRESS",
          })),
        },
      },
    }).catch(async error => {
      // Two tabs or React's development remount may start the same booking.
      if (error?.code === "P2002") {
        const existing = await prisma.attempt.findUnique({where:{bookingId}});
        if (existing) return existing;
      }
      throw error;
    });

    return NextResponse.json({
      attemptId: attempt.id,
      examCategory: booking.exam.category,
      message: "Attempt created successfully",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isForbidden =
      message.toLowerCase().includes("forbidden") ||
      message.toLowerCase().includes("unauthorized");
    if (isForbidden) {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    console.error("Start attempt error:", error);
    return NextResponse.json({ error: "Failed to start attempt" }, { status: 500 });
  }
}
