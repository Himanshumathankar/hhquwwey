import { NextResponse } from "next/server";
import { getAppSettings } from "@/lib/settings";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";

export async function GET() {
  await ensureSystemBootstrap();
  const settings = await getAppSettings();
  return NextResponse.json(
    {
      eventName: settings.eventName,
      responseWindowHours: settings.responseWindowHours,
      maxAttachmentsPerTicket: settings.maxAttachmentsPerTicket,
      maxAttachmentSizeMb: settings.maxAttachmentSizeMb,
      maintenanceMode: settings.maintenanceMode,
      allowNewSubmissions: settings.allowNewSubmissions,
      allowTicketReopening: settings.allowTicketReopening,
      welcomeMessage: settings.welcomeMessage,
      participantInstructions: settings.participantInstructions,
    },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } }
  );
}
