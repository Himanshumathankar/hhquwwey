import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { formatIST } from "@/lib/time";
import { recordAuditLog } from "@/lib/services/audit-service";
import ExcelJS from "exceljs";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.DATA_EXPORT);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const idsParam = searchParams.get("ids");
  const ids = idsParam ? idsParam.split(",").filter(Boolean) : undefined;

  const tickets = await prisma.ticket.findMany({
    where: ids && ids.length > 0 ? { id: { in: ids } } : {},
    orderBy: { createdAt: "desc" },
    include: {
      category: { select: { name: true } },
      department: { select: { name: true } },
      assignedAdmin: { select: { fullName: true } },
      participant: {
        select: {
          hasTeamId: true,
          teamIdCode: true,
          email: true,
          verificationStatus: true,
        },
      },
    },
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: `EXPORT_TICKETS_${format.toUpperCase()}`,
    entityType: "ticket",
    metadata: { count: tickets.length, filteredIds: ids?.length || 0 },
  });

  const rows = tickets.map((t) => ({
    ticketNumber: t.ticketNumber,
    subject: t.subject,
    category: t.category.name,
    department: t.department?.name || "Unassigned",
    status: t.status,
    priority: t.priority,
    teamId: t.participant.teamIdCode || "No Team ID",
    teamName: t.submittedTeamName,
    email: t.participant.email || "—",
    submittedBy: t.submittedByName,
    verificationStatus: t.participant.verificationStatus,
    assignedAgent: t.assignedAdmin?.fullName || "Unassigned",
    createdAtIST: formatIST(t.createdAt),
    updatedAtIST: formatIST(t.updatedAt),
  }));

  if (format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("HealthHack 2027 Tickets");
    sheet.columns = [
      { header: "Ticket ID", key: "ticketNumber", width: 18 },
      { header: "Subject", key: "subject", width: 38 },
      { header: "Category", key: "category", width: 26 },
      { header: "Department", key: "department", width: 24 },
      { header: "Status", key: "status", width: 22 },
      { header: "Priority", key: "priority", width: 12 },
      { header: "Team ID", key: "teamId", width: 16 },
      { header: "Team Name", key: "teamName", width: 22 },
      { header: "Participant Email", key: "email", width: 26 },
      { header: "Submitted By", key: "submittedBy", width: 20 },
      { header: "Verification", key: "verificationStatus", width: 18 },
      { header: "Assigned Agent", key: "assignedAgent", width: 20 },
      { header: "Created (IST)", key: "createdAtIST", width: 24 },
      { header: "Last Updated (IST)", key: "updatedAtIST", width: 24 },
    ];
    for (const r of rows) sheet.addRow(r);
    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(new Uint8Array(buffer as ArrayBuffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="healthhack-2027-tickets.xlsx"`,
      },
    });
  }

  const headers = [
    "Ticket ID",
    "Subject",
    "Category",
    "Department",
    "Status",
    "Priority",
    "Team ID",
    "Team Name",
    "Participant Email",
    "Submitted By",
    "Verification",
    "Assigned Agent",
    "Created (IST)",
    "Last Updated (IST)",
  ];
  const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
  const csvLines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) =>
      [
        r.ticketNumber,
        r.subject,
        r.category,
        r.department,
        r.status,
        r.priority,
        r.teamId,
        r.teamName,
        r.email,
        r.submittedBy,
        r.verificationStatus,
        r.assignedAgent,
        r.createdAtIST,
        r.updatedAtIST,
      ]
        .map(escapeCsv)
        .join(",")
    ),
  ];

  return new NextResponse(csvLines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="healthhack-2027-tickets.csv"`,
    },
  });
}
