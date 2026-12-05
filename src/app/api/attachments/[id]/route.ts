import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParticipantSession } from "@/lib/auth/participant";
import { getAdminSession } from "@/lib/auth/admin";
import { readAttachmentObject } from "@/lib/storage";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  const [participantSession, adminSession] = await Promise.all([
    getParticipantSession(),
    getAdminSession(),
  ]);

  if (!participantSession && !adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const attachment = await prisma.ticketAttachment.findUnique({
    where: { id },
    include: {
      ticket: {
        select: { id: true, participantId: true },
      },
    },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  if (!adminSession) {
    if (
      !participantSession ||
      attachment.ticket.participantId !== participantSession.participant.id ||
      !attachment.isPublic
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  try {
    const buffer = await readAttachmentObject(attachment.storedKey);
    const safeFilename = attachment.originalFilename.replace(/["\r\n]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `inline; filename="${safeFilename}"`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Attachment file not found on storage" }, { status: 404 });
  }
}
