import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getParticipantSession } from "@/lib/auth/participant";
import { createTicketSchema } from "@/lib/validation";
import { createTicketWithSequence } from "@/lib/services/ticket-service";
import { saveAttachmentObject, validateAttachmentFile } from "@/lib/storage";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { getAppSettings } from "@/lib/settings";
import { TicketStatus } from "@prisma/client";
import crypto from "node:crypto";

export async function GET(request: NextRequest) {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const categoryId = searchParams.get("categoryId")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";
  const date = searchParams.get("date")?.trim() || "";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || "15")));

  const baseWhere = { participantId: session.participant.id };

  const where: Record<string, unknown> = { ...baseWhere };
  if (q) {
    where.OR = [
      { ticketNumber: { contains: q, mode: "insensitive" } },
      { subject: { contains: q, mode: "insensitive" } },
    ];
  }
  if (categoryId) {
    where.categoryId = categoryId;
  }
  if (status && Object.values(TicketStatus).includes(status as TicketStatus)) {
    where.status = status;
  }
  if (date) {
    // Filter by IST calendar date (YYYY-MM-DD)
    const start = new Date(`${date}T00:00:00+05:30`);
    const end = new Date(`${date}T23:59:59.999+05:30`);
    if (!Number.isNaN(start.getTime())) {
      where.createdAt = { gte: start, lte: end };
    }
  }

  const [tickets, totalFiltered, allCounts] = await Promise.all([
    prisma.ticket.findMany({
      where: where as never,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        ticketNumber: true,
        subject: true,
        status: true,
        hasUnreadSupportResponse: true,
        submittedTeamName: true,
        submittedByName: true,
        teamLeaderStatus: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: { id: true, name: true, slug: true },
        },
      },
    }),
    prisma.ticket.count({ where: where as never }),
    prisma.ticket.groupBy({
      by: ["status"],
      where: baseWhere,
      _count: { _all: true },
    }),
  ]);

  const countsByStatus: Record<string, number> = {};
  let totalAll = 0;
  for (const row of allCounts) {
    countsByStatus[row.status] = row._count._all;
    totalAll += row._count._all;
  }

  return NextResponse.json({
    tickets,
    pagination: {
      page,
      pageSize,
      total: totalFiltered,
      totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize)),
    },
    summary: {
      total: totalAll,
      open: countsByStatus["OPEN"] || 0,
      inProgress: (countsByStatus["IN_PROGRESS"] || 0) + (countsByStatus["REOPENED"] || 0),
      awaitingResponse: countsByStatus["AWAITING_PARTICIPANT_RESPONSE"] || 0,
      resolved: countsByStatus["RESOLVED"] || 0,
      closed: countsByStatus["CLOSED"] || 0,
    },
  });
}

export async function POST(request: NextRequest) {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`ticket_create:${session.participant.id}:${ip}`, 10, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before submitting another ticket." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const settings = await getAppSettings();
  if (settings.maintenanceMode) {
    return NextResponse.json(
      { error: "The portal is currently in maintenance mode." },
      { status: 503 }
    );
  }
  if (!settings.allowNewSubmissions) {
    return NextResponse.json(
      { error: "New ticket submissions are currently paused by the organisers." },
      { status: 403 }
    );
  }

  const contentType = request.headers.get("content-type") || "";
  let rawFields: Record<string, unknown> = {};
  const filesToUpload: Array<{ filename: string; mimeType: string; buffer: Buffer }> = [];

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    rawFields = {
      categoryId: formData.get("categoryId"),
      priority: formData.get("priority") || "NORMAL",
      teamLeaderStatus: formData.get("teamLeaderStatus") || "NOT_APPLICABLE",
      submittedTeamName: formData.get("submittedTeamName"),
      submittedByName: formData.get("submittedByName"),
      subject: formData.get("subject"),
      description: formData.get("description"),
      idempotencyKey: formData.get("idempotencyKey") || undefined,
    };

    const uploaded = formData.getAll("attachments");
    if (uploaded.length > settings.maxAttachmentsPerTicket) {
      return NextResponse.json(
        { error: `Maximum ${settings.maxAttachmentsPerTicket} attachments allowed per ticket.` },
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
        filesToUpload.push({
          filename: item.name,
          mimeType: item.type,
          buffer,
        });
      }
    }
  } else {
    try {
      rawFields = (await request.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }
  }

  const parsed = createTicketSchema.safeParse(rawFields);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const tempFolderId = crypto.randomUUID();
  const savedAttachments: Array<{
    originalFilename: string;
    storedKey: string;
    mimeType: string;
    sizeBytes: number;
  }> = [];

  for (const f of filesToUpload) {
    const storedKey = await saveAttachmentObject(tempFolderId, f.filename, f.mimeType, f.buffer);
    savedAttachments.push({
      originalFilename: f.filename,
      storedKey,
      mimeType: f.mimeType,
      sizeBytes: f.buffer.length,
    });
  }

  try {
    const { ticket, duplicate } = await createTicketWithSequence({
      participantId: session.participant.id,
      teamId: null,
      categoryId: parsed.data.categoryId,
      priority: parsed.data.priority,
      teamLeaderStatus: parsed.data.teamLeaderStatus,
      submittedTeamName: parsed.data.submittedTeamName,
      submittedByName: parsed.data.submittedByName,
      subject: parsed.data.subject,
      description: parsed.data.description,
      idempotencyKey: parsed.data.idempotencyKey,
      attachments: savedAttachments,
    });

    return NextResponse.json(
      {
        ticket: {
          id: ticket.id,
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          status: ticket.status,
          category: ticket.category,
          createdAt: ticket.createdAt,
        },
        duplicate,
        responseWindowHours: settings.responseWindowHours,
      },
      { status: duplicate ? 200 : 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create ticket";
    if (msg === "INVALID_CATEGORY") {
      return NextResponse.json({ error: "Selected query category is invalid." }, { status: 400 });
    }
    if (msg === "NEW_SUBMISSIONS_DISABLED") {
      return NextResponse.json({ error: "New ticket submissions are disabled." }, { status: 403 });
    }
    console.error("Create ticket error:", err);
    return NextResponse.json({ error: "Could not create ticket. Please try again." }, { status: 500 });
  }
}
