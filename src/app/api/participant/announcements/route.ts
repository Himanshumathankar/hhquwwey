import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParticipantSession } from "@/lib/auth/participant";

export async function GET() {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const [announcements, reads] = await Promise.all([
    prisma.announcement.findMany({
      where: { isPublished: true },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 50,
      select: {
        id: true,
        title: true,
        body: true,
        isPinned: true,
        createdAt: true,
      },
    }),
    prisma.announcementRead.findMany({
      where: { participantId: session.participant.id },
      select: { announcementId: true },
    }),
  ]);

  const readSet = new Set(reads.map((r) => r.announcementId));
  const items = announcements.map((a) => ({
    ...a,
    isRead: readSet.has(a.id),
  }));

  return NextResponse.json({
    announcements: items,
    unreadCount: items.filter((a) => !a.isRead).length,
  });
}

export async function POST(request: NextRequest) {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    announcementId?: string;
    markAllRead?: boolean;
  };

  if (body.markAllRead) {
    const published = await prisma.announcement.findMany({
      where: { isPublished: true },
      select: { id: true },
    });
    for (const a of published) {
      await prisma.announcementRead.upsert({
        where: {
          announcementId_participantId: {
            announcementId: a.id,
            participantId: session.participant.id,
          },
        },
        update: {},
        create: {
          announcementId: a.id,
          participantId: session.participant.id,
        },
      });
    }
    return NextResponse.json({ success: true });
  }

  if (!body.announcementId) {
    return NextResponse.json({ error: "announcementId is required" }, { status: 400 });
  }

  await prisma.announcementRead.upsert({
    where: {
      announcementId_participantId: {
        announcementId: body.announcementId,
        participantId: session.participant.id,
      },
    },
    update: {},
    create: {
      announcementId: body.announcementId,
      participantId: session.participant.id,
    },
  });

  return NextResponse.json({ success: true });
}
