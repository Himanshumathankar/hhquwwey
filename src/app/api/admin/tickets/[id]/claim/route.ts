import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { claimTicketConcurrencySafe } from "@/lib/services/ticket-service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(PERMISSIONS.TICKETS_CLAIM);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  try {
    const result = await claimTicketConcurrencySafe({
      ticketId: id,
      adminId: admin.id,
      adminName: admin.fullName,
    });
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to claim ticket";
    if (msg === "TICKET_NOT_FOUND") {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }
    if (msg.startsWith("CONFLICT_ALREADY_ASSIGNED:")) {
      const ownerName = msg.split(":")[1];
      return NextResponse.json(
        { error: `Ticket was already claimed by ${ownerName}.` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
