import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const faqs = await prisma.faq.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { category: { select: { id: true, name: true } } },
  });
  return NextResponse.json({ faqs });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.FAQS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;

  const body = (await request.json().catch(() => ({}))) as {
    question?: string;
    answer?: string;
    categoryId?: string | null;
    isPublished?: boolean;
  };
  if (!body.question?.trim() || !body.answer?.trim()) {
    return NextResponse.json({ error: "Question and answer are required" }, { status: 400 });
  }

  const faq = await prisma.faq.create({
    data: {
      question: body.question.trim(),
      answer: body.answer.trim(),
      categoryId: body.categoryId || null,
      isPublished: body.isPublished ?? true,
    },
  });
  return NextResponse.json({ faq }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.FAQS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    question?: string;
    answer?: string;
    categoryId?: string | null;
    isPublished?: boolean;
  };
  if (!body.id) return NextResponse.json({ error: "FAQ ID required" }, { status: 400 });

  const faq = await prisma.faq.update({
    where: { id: body.id },
    data: {
      ...(body.question?.trim() ? { question: body.question.trim() } : {}),
      ...(body.answer?.trim() ? { answer: body.answer.trim() } : {}),
      ...(body.categoryId !== undefined ? { categoryId: body.categoryId || null } : {}),
      ...(typeof body.isPublished === "boolean" ? { isPublished: body.isPublished } : {}),
    },
  });
  return NextResponse.json({ faq });
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.FAQS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "FAQ ID required" }, { status: 400 });

  await prisma.faq.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
