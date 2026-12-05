import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-utils";
import { handleApiError } from "@/lib/api-helpers";
export async function GET(request: Request) {
  try {
    await requireAdmin();
    const search = (new URL(request.url).searchParams.get("search") || "")
      .trim()
      .slice(0, 100);
    const students = await prisma.user.findMany({
      where: {
        role: "STUDENT",
        ...(search
          ? {
              OR: [
                {
                  firstName: { contains: search, mode: "insensitive" as const },
                },
                {
                  lastName: { contains: search, mode: "insensitive" as const },
                },
                { email: { contains: search, mode: "insensitive" as const } },
              ],
            }
          : {}),
      },
      select: { id: true, firstName: true, lastName: true, email: true },
      orderBy: [{ firstName: "asc" }, { id: "asc" }],
      take: 30,
    });
    return NextResponse.json(
      {
        students: students.map((s) => ({
          id: s.id,
          label:
            [s.firstName, s.lastName].filter(Boolean).join(" ") +
            " · " +
            s.email,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return handleApiError(e, "Parent student selection");
  }
}
