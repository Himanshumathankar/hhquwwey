import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParticipantSession } from "@/lib/auth/participant";
import { participantReplySchema } from "@/lib/validation";
import { saveAttachmentObject, validateAttachmentFile } from "@/lib/storage";
import { getAppSettings } from "@/lib/settings";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`participant_reply:${session.participant.id}:${ip}`, 20, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many messages. Please slow down." }, { status: 429 });
  }

  const { id } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { id, participantId: session.participant.id },
  });
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }
  if (ticket.status === "CLOSED") {
    return NextResponse.json(
      { error: "This ticket is closed. Please request to reopen it before sending a message." },
      { status: 400 }
    );
  }

  const settings = await getAppSettings();
  const contentType = request.headers.get("content-type") || "";
  let bodyText = "";
  const filesToUpload: Array<{ filename: string; mimeType: string; buffer: Buffer }> = [];

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    bodyText = String(formData.get("body") || "");
    const uploaded = formData.getAll("attachments");
    if (uploaded.length > settings.maxAttachmentsPerTicket) {
      return NextResponse.json(
        { error: `Maximum ${settings.maxAttachmentsPerTicket} attachments per message.` },
        { status: 400 }
      );
    }
    const maxBytes = settings.maxAttachmentSizeMb * 1024 * 1024;
    for (const item of uploaded) {
      if (item instanceof File && item.size > 0) {
        const buffer = Buffer.from(await item.arrayBuffer());
        const validation = validateAttachmentFile(item.name, item.type, buffer, maxBytes);
        if (!validation.valid) {
          return NextResponse.json({ error: validation.error }, { status: 400 });
        }
        filesToUpload.push({ filename: item.name, mimeType: item.type, buffer });
      }
    }
  } else {
    const json = (await request.json().catch(() => ({}))) as { body?: string };
    bodyText = json.body || "";
  }

  const parsed = participantReplySchema.safeParse({ body: bodyText });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid message" },
      { status: 400 }
    );
  }

  const savedAttachments: Array<{
    originalFilename: string;
    storedKey: string;
    mimeType: string;
    sizeBytes: number;
  }> = [];

  for (const f of filesToUpload) {
    const storedKey = await saveAttachmentObject(ticket.id, f.filename, f.mimeType, f.buffer);
    savedAttachments.push({
      originalFilename: f.filename,
      storedKey,
      mimeType: f.mimeType,
      sizeBytes: f.buffer.length,
    });
  }

  const nextStatus =
    ticket.status === "AWAITING_PARTICIPANT_RESPONSE" ? "IN_PROGRESS" : ticket.status;

  const message = await prisma.$transaction(async (tx) => {
    const msg = await tx.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        senderType: "PARTICIPANT",
        visibility: "PUBLIC",
        senderName: ticket.submittedByName,
        body: parsed.data.body,
      },
    });

    if (savedAttachments.length > 0) {
      await tx.ticketAttachment.createMany({
        data: savedAttachments.map((att) => ({
          ticketId: ticket.id,
          messageId: msg.id,
          originalFilename: att.originalFilename,
          storedKey: att.storedKey,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          isPublic: true,
          uploadedByType: "PARTICIPANT",
        })),
      });
    }

    await tx.ticket.update({
      where: { id: ticket.id },
      data: {
        status: nextStatus,
        lastParticipantMessageAt: new Date(),
      },
    });

    await tx.ticketActivityLog.create({
      data: {
        ticketId: ticket.id,
        actorType: "PARTICIPANT",
        actorName: ticket.submittedByName,
        action: "PARTICIPANT_REPLIED",
        isPublic: true,
      },
    });

    await tx.adminNotification.create({
      data: {
        ticketId: ticket.id,
        adminUserId: ticket.assignedAdminId ?? null,
        type: "PARTICIPANT_REPLY",
        title: `New Reply on ${ticket.ticketNumber}`,
        message: `${ticket.submittedByName} (${ticket.submittedTeamName}) replied to "${ticket.subject}".`,
      },
    });

    return msg;
  });

  return NextResponse.json({ message }, { status: 201 });
}
