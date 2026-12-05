import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";

export async function GET() {
  await ensureSystemBootstrap();
  const categories = await prisma.ticketCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
    },
  });
  return NextResponse.json(
    { categories },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
