import { NextResponse } from "next/server";
import { revokeCurrentParticipantSession } from "@/lib/auth/participant";

export async function POST() {
  await revokeCurrentParticipantSession();
  return NextResponse.json({ success: true });
}
