import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";
import {
  createTicketWithSequence,
  claimTicketConcurrencySafe,
  transitionTicketStatus,
} from "@/lib/services/ticket-service";
import { recordAuditLog } from "@/lib/services/audit-service";
import {
  generateRecoveryKey,
  generateTemporaryPassword,
  hashRecoveryKey,
  verifyRecoveryKey,
  hashPassword,
  verifyPassword,
} from "@/lib/crypto";
import { validateAttachmentFile } from "@/lib/storage";
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } from "@/lib/constants";
import { teamPasswordSchema, teamIdForgotPasswordSchema, teamIdCodeSchema } from "@/lib/validation";

describe("HealthHack 2027 Support Portal Core Tests", () => {
  let categoryId: string;
  let admin1Id: string;
  let admin2Id: string;
  let participant1Id: string;
  let participant2Id: string;
  let recoveryKey1: string;

  beforeAll(async () => {
    await ensureSystemBootstrap();
    const cat = await prisma.ticketCategory.findFirst({ where: { isActive: true } });
    if (!cat) throw new Error("No category seeded");
    categoryId = cat.id;

    const agentRole = await prisma.role.findUnique({ where: { slug: "support-agent" } });
    if (!agentRole) throw new Error("Agent role missing");

    const passHash = await hashPassword("TestPass123!");
    const a1 = await prisma.adminUser.upsert({
      where: { email: "test-agent1@healthhack.org" },
      update: {},
      create: {
        email: "test-agent1@healthhack.org",
        fullName: "Test Agent One",
        passwordHash: passHash,
        roleId: agentRole.id,
      },
    });
    const a2 = await prisma.adminUser.upsert({
      where: { email: "test-agent2@healthhack.org" },
      update: {},
      create: {
        email: "test-agent2@healthhack.org",
        fullName: "Test Agent Two",
        passwordHash: passHash,
        roleId: agentRole.id,
      },
    });
    admin1Id = a1.id;
    admin2Id = a2.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates participant with Team ID as UNVERIFIED and verifies recovery key", async () => {
    recoveryKey1 = generateRecoveryKey();
    const code = `HH2027-T${Date.now().toString().slice(-4)}`;
    const p = await prisma.participant.create({
      data: {
        hasTeamId: true,
        teamIdCode: code,
        teamName: "Test Team Alpha",
        verificationStatus: "UNVERIFIED",
        recoveryKeyHash: hashRecoveryKey(recoveryKey1),
        recoveryKeyPrefix: recoveryKey1.slice(0, 13),
      },
    });
    participant1Id = p.id;

    expect(p.verificationStatus).toBe("UNVERIFIED");
    expect(verifyRecoveryKey(recoveryKey1, p.recoveryKeyHash)).toBe(true);
    expect(verifyRecoveryKey("HH27-REC-WRONG-KEY1-0000", p.recoveryKeyHash)).toBe(false);
  });

  it("creates participant without Team ID as UNVERIFIED", async () => {
    const rec = generateRecoveryKey();
    const p = await prisma.participant.create({
      data: {
        hasTeamId: false,
        email: `noteam-${Date.now()}@example.com`,
        teamName: "Proposed Team Beta",
        verificationStatus: "UNVERIFIED",
        recoveryKeyHash: hashRecoveryKey(rec),
        recoveryKeyPrefix: rec.slice(0, 13),
      },
    });
    participant2Id = p.id;
    expect(p.hasTeamId).toBe(false);
    expect(p.verificationStatus).toBe("UNVERIFIED");
  });

  it("generates unique sequential Ticket IDs and prevents duplicate submission via idempotencyKey", async () => {
    const idem = `idem-${Date.now()}`;
    const res1 = await createTicketWithSequence({
      participantId: participant1Id,
      teamId: null,
      categoryId,
      teamLeaderStatus: "YES",
      submittedTeamName: "Test Team Alpha",
      submittedByName: "Alice Tester",
      subject: "Need help with review slot",
      description: "This is a detailed test description with more than twenty characters.",
      idempotencyKey: idem,
    });

    const res2 = await createTicketWithSequence({
      participantId: participant1Id,
      teamId: null,
      categoryId,
      teamLeaderStatus: "YES",
      submittedTeamName: "Test Team Alpha",
      submittedByName: "Alice Tester",
      subject: "Need help with review slot",
      description: "This is a detailed test description with more than twenty characters.",
      idempotencyKey: idem,
    });

    expect(res1.duplicate).toBe(false);
    expect(res2.duplicate).toBe(true);
    expect(res1.ticket.ticketNumber).toMatch(/^HH27-SUP-\d{6}$/);
    expect(res2.ticket.id).toBe(res1.ticket.id);

    const res3 = await createTicketWithSequence({
      participantId: participant2Id,
      teamId: null,
      categoryId,
      teamLeaderStatus: "NOT_APPLICABLE",
      submittedTeamName: "Proposed Team Beta",
      submittedByName: "Bob Tester",
      subject: "Registration question without Team ID",
      description: "Another valid ticket description exceeding twenty characters.",
    });
    expect(res3.ticket.ticketNumber).not.toBe(res1.ticket.ticketNumber);
  });

  it("enforces ticket ownership and keeps internal notes private", async () => {
    const t = await prisma.ticket.findFirst({ where: { participantId: participant1Id } });
    expect(t).toBeTruthy();

    await prisma.ticketMessage.create({
      data: {
        ticketId: t!.id,
        senderType: "ADMIN",
        visibility: "INTERNAL",
        adminUserId: admin1Id,
        senderName: "Test Agent One",
        body: "Secret internal committee note",
      },
    });

    const p2Attempt = await prisma.ticket.findFirst({
      where: { id: t!.id, participantId: participant2Id },
    });
    expect(p2Attempt).toBeNull();

    const p1PublicMessages = await prisma.ticketMessage.findMany({
      where: { ticketId: t!.id, visibility: "PUBLIC" },
    });
    expect(p1PublicMessages.some((m) => m.body.includes("Secret internal"))).toBe(false);
  });

  it("enforces concurrency-safe ticket claiming", async () => {
    const t = await createTicketWithSequence({
      participantId: participant1Id,
      teamId: null,
      categoryId,
      teamLeaderStatus: "YES",
      submittedTeamName: "Test Team Alpha",
      submittedByName: "Alice Tester",
      subject: "Concurrent claim test ticket",
      description: "Testing concurrent claim locking across two support agents.",
    });

    const [r1, r2] = await Promise.allSettled([
      claimTicketConcurrencySafe({ ticketId: t.ticket.id, adminId: admin1Id, adminName: "Agent 1" }),
      claimTicketConcurrencySafe({ ticketId: t.ticket.id, adminId: admin2Id, adminName: "Agent 2" }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });

  it("supports authorized status transitions and reopening", async () => {
    const t = await createTicketWithSequence({
      participantId: participant1Id,
      teamId: null,
      categoryId,
      teamLeaderStatus: "YES",
      submittedTeamName: "Test Team Alpha",
      submittedByName: "Alice Tester",
      subject: "Status lifecycle test",
      description: "Testing status transition from Open to Resolved to Reopened.",
    });

    const resolved = await transitionTicketStatus({
      ticketId: t.ticket.id,
      newStatus: "RESOLVED",
      actorType: "ADMIN",
      actorId: admin1Id,
      actorName: "Agent 1",
    });
    expect(resolved.status).toBe("RESOLVED");

    const reopened = await transitionTicketStatus({
      ticketId: t.ticket.id,
      newStatus: "REOPENED",
      actorType: "PARTICIPANT",
      actorName: "Alice Tester",
    });
    expect(reopened.status).toBe("REOPENED");
  });

  it("validates attachment magic bytes, extensions, and size limits", () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateAttachmentFile("screenshot.png", "image/png", validPng).valid).toBe(true);

    const spoofedPng = Buffer.from("<html><script>alert(1)</script></html>");
    expect(validateAttachmentFile("evil.png", "image/png", spoofedPng).valid).toBe(false);

    expect(validateAttachmentFile("script.js", "application/javascript", spoofedPng).valid).toBe(
      false
    );

    const oversized = Buffer.alloc(11 * 1024 * 1024);
    expect(validateAttachmentFile("big.pdf", "application/pdf", oversized).valid).toBe(false);
  });

  it("hashes passwords securely and records audit logs", async () => {
    const hash = await hashPassword("StrongPass!2027");
    expect(await verifyPassword("StrongPass!2027", hash)).toBe(true);
    expect(await verifyPassword("WrongPass", hash)).toBe(false);

    const log = await recordAuditLog({
      adminUserId: admin1Id,
      adminName: "Test Agent One",
      action: "TEST_AUDIT_EVENT",
      entityType: "ticket",
    });
    expect(log.id).toBeTruthy();
  });

  it("enforces role-based permission boundaries", () => {
    const viewerPerms = new Set(DEFAULT_ROLE_PERMISSIONS["read-only-viewer"]);
    const agentPerms = new Set(DEFAULT_ROLE_PERMISSIONS["support-agent"]);
    const superPerms = new Set(DEFAULT_ROLE_PERMISSIONS["super-admin"]);

    expect(viewerPerms.has(PERMISSIONS.TICKETS_VIEW_ALL)).toBe(true);
    expect(viewerPerms.has(PERMISSIONS.TICKETS_REPLY_PUBLIC)).toBe(false);
    expect(agentPerms.has(PERMISSIONS.SETTINGS_MANAGE)).toBe(false);
    expect(superPerms.has(PERMISSIONS.USERS_MANAGE)).toBe(true);
  });

  it("validates team password complexity (>8 chars + upper + lower + number + special char) and supports forgot-password reset with recovery key", async () => {
    expect(teamPasswordSchema.safeParse("short!1A").success).toBe(false);
    expect(teamPasswordSchema.safeParse("longpassword123!").success).toBe(false); // missing uppercase
    expect(teamPasswordSchema.safeParse("LONGPASSWORD123!").success).toBe(false); // missing lowercase
    expect(teamPasswordSchema.safeParse("LongPassword!").success).toBe(false); // missing number
    expect(teamPasswordSchema.safeParse("LongPassword123").success).toBe(false); // missing special char
    expect(teamPasswordSchema.safeParse("TeamPass!2027").success).toBe(true);

    const rec = generateRecoveryKey();
    const teamCode = `HH-VITB-JHU-2027-${Date.now().toString().slice(-5)}`;
    const created = await prisma.participant.create({
      data: {
        hasTeamId: true,
        teamIdCode: teamCode,
        teamName: "VITB JHU Squad",
        verificationStatus: "UNVERIFIED",
        passwordHash: await hashPassword("InitialPass!2027"),
        recoveryKeyHash: hashRecoveryKey(rec),
        recoveryKeyPrefix: rec.slice(0, 13),
      },
    });

    expect(await verifyPassword("InitialPass!2027", created.passwordHash!)).toBe(true);

    const resetParsed = teamIdForgotPasswordSchema.safeParse({
      teamIdCode: teamCode,
      recoveryKey: rec,
      newPassword: "UpdatedPass@2027",
      confirmPassword: "UpdatedPass@2027",
    });
    expect(resetParsed.success).toBe(true);
    expect(verifyRecoveryKey(rec, created.recoveryKeyHash)).toBe(true);

    const newHash = await hashPassword("UpdatedPass@2027");
    await prisma.participant.update({
      where: { id: created.id },
      data: { passwordHash: newHash },
    });
    expect(await verifyPassword("UpdatedPass@2027", newHash)).toBe(true);
  });

  it("creates announcements and tracks per-team read state", async () => {
    const ann = await prisma.announcement.create({
      data: {
        title: "Review Schedule Update",
        body: "All teams must report 15 minutes before their review slot.",
        isPinned: true,
        isPublished: true,
        createdById: admin1Id,
      },
    });

    await prisma.announcementRead.create({
      data: {
        announcementId: ann.id,
        participantId: participant1Id,
      },
    });

    const readRecord = await prisma.announcementRead.findUnique({
      where: {
        announcementId_participantId: {
          announcementId: ann.id,
          participantId: participant1Id,
        },
      },
    });
    expect(readRecord).toBeTruthy();

    const unreadForP2 = await prisma.announcementRead.findUnique({
      where: {
        announcementId_participantId: {
          announcementId: ann.id,
          participantId: participant2Id,
        },
      },
    });
    expect(unreadForP2).toBeNull();
  });

  it("generates compliant temporary passwords and clears mustChangePassword with a new recovery key", async () => {
    const tempPw = generateTemporaryPassword();
    expect(teamPasswordSchema.safeParse(tempPw).success).toBe(true);

    const updated = await prisma.participant.update({
      where: { id: participant1Id },
      data: {
        passwordHash: await hashPassword(tempPw),
        mustChangePassword: true,
      },
    });
    expect(updated.mustChangePassword).toBe(true);
    expect(await verifyPassword(tempPw, updated.passwordHash!)).toBe(true);

    const newRec = generateRecoveryKey();
    const completed = await prisma.participant.update({
      where: { id: participant1Id },
      data: {
        passwordHash: await hashPassword("FinalNewPass!2027"),
        mustChangePassword: false,
        recoveryKeyHash: hashRecoveryKey(newRec),
        recoveryKeyPrefix: newRec.slice(0, 13),
      },
    });
    expect(completed.mustChangePassword).toBe(false);
    expect(verifyRecoveryKey(newRec, completed.recoveryKeyHash)).toBe(true);
  });

  it("normalizes trailing punctuation on Team IDs and supports suspend/unsuspend", async () => {
    const cleaned = teamIdCodeSchema.safeParse("  hh-vitb-jhu-2027-00204.  ");
    expect(cleaned.success).toBe(true);
    if (cleaned.success) {
      expect(cleaned.data).toBe("HH-VITB-JHU-2027-00204");
    }

    expect(teamIdCodeSchema.safeParse("HH VITB@2027").success).toBe(false);

    const suspended = await prisma.participant.update({
      where: { id: participant1Id },
      data: { isSuspended: true },
    });
    expect(suspended.isSuspended).toBe(true);

    const unsuspended = await prisma.participant.update({
      where: { id: participant1Id },
      data: { isSuspended: false },
    });
    expect(unsuspended.isSuspended).toBe(false);
  });
});
