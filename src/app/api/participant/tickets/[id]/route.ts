import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParticipantSession } from "@/lib/auth/participant";
import { getAppSettings } from "@/lib/settings";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: {
      id,
      participantId: session.participant.id,
    },
    select: {
      id: true,
      ticketNumber: true,
      subject: true,
      description: true,
      status: true,
      submittedTeamName: true,
      submittedByName: true,
      teamLeaderStatus: true,
      hasUnreadSupportResponse: true,
      createdAt: true,
      updatedAt: true,
      resolvedAt: true,
      closedAt: true,
      reopenedAt: true,
      category: {
        select: { id: true, name: true, slug: true },
      },
      messages: {
        where: { visibility: "PUBLIC" },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          senderType: true,
          senderName: true,
          body: true,
          createdAt: true,
          attachments: {
            where: { isPublic: true },
            select: {
              id: true,
              originalFilename: true,
              mimeType: true,
              sizeBytes: true,
              createdAt: true,
            },
          },
        },
      },
      activityLogs: {
        where: { isPublic: true },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          actorType: true,
          action: true,
          fieldName: true,
          oldValue: true,
          newValue: true,
          createdAt: true,
        },
      },
    },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  if (ticket.hasUnreadSupportResponse) {
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { hasUnreadSupportResponse: false },
    });
  }

  const settings = await getAppSettings();

  // Scrub admin names from public messages — show "HealthHack Support Team"
  const safeMessages = ticket.messages.map((m) => ({
    id: m.id,
    senderType: m.senderType,
    senderLabel: m.senderType === "ADMIN" ? "HealthHack Support Team" : m.senderName,
    body: m.body,
    createdAt: m.createdAt,
    attachments: m.attachments,
  }));

  return NextResponse.json({
    ticket: {
      ...ticket,
      messages: safeMessages,
    },
    allowTicketReopening: settings.allowTicketReopening,
    responseWindowHours: settings.responseWindowHours,
  });
}
