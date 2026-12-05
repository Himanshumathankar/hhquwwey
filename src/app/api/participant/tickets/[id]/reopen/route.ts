import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParticipantSession } from "@/lib/auth/participant";
import { transitionTicketStatus } from "@/lib/services/ticket-service";
import { getAppSettings } from "@/lib/settings";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const settings = await getAppSettings();
  if (!settings.allowTicketReopening) {
    return NextResponse.json(
      { error: "Ticket reopening is currently disabled by the organisers." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { id, participantId: session.participant.id },
  });
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }
  if (ticket.status !== "RESOLVED" && ticket.status !== "CLOSED") {
    return NextResponse.json(
      { error: "Only resolved or closed tickets can be reopened." },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { reason?: string };

  const updated = await transitionTicketStatus({
    ticketId: ticket.id,
    newStatus: "REOPENED",
    actorType: "PARTICIPANT",
    actorName: ticket.submittedByName,
  });

  if (body.reason && body.reason.trim().length > 0) {
    await prisma.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        senderType: "PARTICIPANT",
        visibility: "PUBLIC",
        senderName: ticket.submittedByName,
        body: `Reopen request reason: ${body.reason.trim()}`,
      },
    });
  }

  return NextResponse.json({ ticket: updated });
}
