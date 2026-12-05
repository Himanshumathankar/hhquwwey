import { NextResponse } from "next/server";
import { getParticipantSession } from "@/lib/auth/participant";

export async function GET() {
  const session = await getParticipantSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    participant: session.participant,
  });
}
