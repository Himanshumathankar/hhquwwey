import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";

export async function GET(request: NextRequest) {
  await ensureSystemBootstrap();
  const { searchParams } = new URL(request.url);
  const categoryId = searchParams.get("categoryId")?.trim() || undefined;
  const q = searchParams.get("q")?.trim() || undefined;

  const faqs = await prisma.faq.findMany({
    where: {
      isPublished: true,
      ...(categoryId ? { categoryId } : {}),
      ...(q
        ? {
            OR: [
              { question: { contains: q, mode: "insensitive" } },
              { answer: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      category: {
        select: { id: true, name: true, slug: true },
      },
    },
  });

  return NextResponse.json(
    { faqs },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
