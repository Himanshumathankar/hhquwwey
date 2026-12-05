import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { teamIdCodeSchema } from "@/lib/validation";
import { z } from "zod";

const emailCheck = z.string().trim().email().max(160);

export interface ImportPreviewRow {
  rowIndex: number;
  teamIdCode: string;
  email: string;
  teamName: string;
  status: "READY" | "CONFLICT_DB" | "CONFLICT_FILE" | "INVALID";
  conflictReason: string | null;
  existingMatch: {
    id: string;
    teamIdCode: string | null;
    email: string | null;
    teamName: string | null;
  } | null;
  defaultAction: "APPROVE" | "SKIP";
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object" && val !== null) {
    if ("text" in val && typeof (val as { text: unknown }).text === "string") {
      return (val as { text: string }).text;
    }
    if ("result" in val) {
      return String((val as { result: unknown }).result ?? "");
    }
  }
  return String(val);
}

export async function GET() {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Teams Template");
  sheet.columns = [
    { header: "Team ID", key: "teamId", width: 28 },
    { header: "Email ID", key: "email", width: 32 },
    { header: "Team Name", key: "teamName", width: 28 },
  ];
  sheet.addRow({
    teamId: "HH-VITB-JHU-2027-00340",
    email: "teamlead@example.edu",
    teamName: "Example Health Team",
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="healthhack-teams-import-template.xlsx"',
    },
  });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Please upload a valid .xlsx or .csv file." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const rawRows: Array<{ rowIndex: number; teamIdRaw: string; emailRaw: string; teamNameRaw: string }> = [];

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".csv")) {
    const text = buffer.toString("utf8");
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
      if (
        i === 0 &&
        cols[0]?.toLowerCase().includes("team") &&
        cols[1]?.toLowerCase().includes("email")
      ) {
        continue;
      }
      rawRows.push({
        rowIndex: i + 1,
        teamIdRaw: cols[0] || "",
        emailRaw: cols[1] || "",
        teamNameRaw: cols[2] || "",
      });
    }
  } else {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      return NextResponse.json({ error: "Excel file has no worksheets." }, { status: 400 });
    }

    let colTeamId = 1;
    let colEmail = 2;
    let colTeamName = 3;
    let startRow = 1;

    const firstRow = sheet.getRow(1);
    const h1 = cellToString(firstRow.getCell(1).value).toLowerCase();
    const h2 = cellToString(firstRow.getCell(2).value).toLowerCase();
    const h3 = cellToString(firstRow.getCell(3).value).toLowerCase();

    const looksLikeHeader =
      h1.includes("team") || h1.includes("id") || h2.includes("email") || h3.includes("name");

    if (looksLikeHeader) {
      startRow = 2;
      firstRow.eachCell((cell, colNumber) => {
        const val = cellToString(cell.value).toLowerCase().trim();
        if (val.includes("email")) colEmail = colNumber;
        else if (val.includes("team") && val.includes("name")) colTeamName = colNumber;
        else if (val.includes("team") && val.includes("id")) colTeamId = colNumber;
      });
    }

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber < startRow) return;
      const tId = cellToString(row.getCell(colTeamId).value).trim();
      const em = cellToString(row.getCell(colEmail).value).trim();
      const tName = cellToString(row.getCell(colTeamName).value).trim();
      if (!tId && !em && !tName) return;
      rawRows.push({
        rowIndex: rowNumber,
        teamIdRaw: tId,
        emailRaw: em,
        teamNameRaw: tName,
      });
    });
  }

  if (rawRows.length === 0) {
    return NextResponse.json({ error: "No data rows found in the uploaded file." }, { status: 400 });
  }

  const existingParticipants = await prisma.participant.findMany({
    select: {
      id: true,
      teamIdCode: true,
      email: true,
      teamName: true,
    },
  });

  const dbByTeamId = new Map<string, (typeof existingParticipants)[number]>();
  const dbByEmail = new Map<string, (typeof existingParticipants)[number]>();
  for (const p of existingParticipants) {
    if (p.teamIdCode) dbByTeamId.set(p.teamIdCode.toUpperCase(), p);
    if (p.email) dbByEmail.set(p.email.toLowerCase(), p);
  }

  const seenFileTeamIds = new Set<string>();
  const seenFileEmails = new Set<string>();

  const previewRows: ImportPreviewRow[] = rawRows.map((r) => {
    const idParsed = teamIdCodeSchema.safeParse(r.teamIdRaw);
    const emailParsed = emailCheck.safeParse(r.emailRaw);
    const teamName = r.teamNameRaw.trim();

    if (!idParsed.success || !emailParsed.success || teamName.length < 2) {
      const reasons: string[] = [];
      if (!idParsed.success) reasons.push(idParsed.error.issues[0]?.message || "Invalid Team ID");
      if (!emailParsed.success) reasons.push("Invalid Email ID");
      if (teamName.length < 2) reasons.push("Team Name too short");
      return {
        rowIndex: r.rowIndex,
        teamIdCode: r.teamIdRaw,
        email: r.emailRaw.toLowerCase(),
        teamName,
        status: "INVALID",
        conflictReason: reasons.join("; "),
        existingMatch: null,
        defaultAction: "SKIP",
      };
    }

    const teamIdCode = idParsed.data;
    const email = emailParsed.data.toLowerCase();

    if (seenFileTeamIds.has(teamIdCode) || seenFileEmails.has(email)) {
      return {
        rowIndex: r.rowIndex,
        teamIdCode,
        email,
        teamName,
        status: "CONFLICT_FILE",
        conflictReason: seenFileTeamIds.has(teamIdCode)
          ? "Duplicate Team ID within uploaded sheet"
          : "Duplicate Email ID within uploaded sheet",
        existingMatch: null,
        defaultAction: "SKIP",
      };
    }

    seenFileTeamIds.add(teamIdCode);
    seenFileEmails.add(email);

    const dbIdMatch = dbByTeamId.get(teamIdCode);
    const dbEmailMatch = dbByEmail.get(email);
    const dbMatch = dbIdMatch || dbEmailMatch || null;

    if (dbMatch) {
      const reason =
        dbIdMatch && dbEmailMatch
          ? "Team ID and Email already exist in database"
          : dbIdMatch
            ? "Team ID already exists in database"
            : "Email ID already exists in database";
      return {
        rowIndex: r.rowIndex,
        teamIdCode,
        email,
        teamName,
        status: "CONFLICT_DB",
        conflictReason: reason,
        existingMatch: dbMatch,
        defaultAction: "SKIP",
      };
    }

    return {
      rowIndex: r.rowIndex,
      teamIdCode,
      email,
      teamName,
      status: "READY",
      conflictReason: null,
      existingMatch: null,
      defaultAction: "APPROVE",
    };
  });

  return NextResponse.json({
    rows: previewRows,
    summary: {
      total: previewRows.length,
      ready: previewRows.filter((r) => r.status === "READY").length,
      conflicts: previewRows.filter(
        (r) => r.status === "CONFLICT_DB" || r.status === "CONFLICT_FILE"
      ).length,
      invalid: previewRows.filter((r) => r.status === "INVALID").length,
    },
  });
}
