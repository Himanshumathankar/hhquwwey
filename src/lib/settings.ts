import { prisma } from "./prisma";
import { DEFAULT_APP_SETTINGS } from "./constants";
import { TicketPriority } from "@prisma/client";

export interface AppSettings {
  eventName: string;
  ticketIdPrefix: string;
  responseWindowHours: number;
  defaultPriority: TicketPriority;
  maxAttachmentsPerTicket: number;
  maxAttachmentSizeMb: number;
  maintenanceMode: boolean;
  allowNewSubmissions: boolean;
  allowTicketReopening: boolean;
  autoCategoryRouting: boolean;
  welcomeMessage: string;
  participantInstructions: string;
}

const SETTINGS_TTL_MS = 60_000;
let cachedSettings: { data: AppSettings; expiresAt: number } | null = null;

export async function getAppSettings(): Promise<AppSettings> {
  if (cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.data;
  }
  try {
    const rows = await prisma.applicationSetting.findMany();
    const map = new Map<string, unknown>();
    for (const row of rows) {
      map.set(row.key, row.value);
    }
    const result: AppSettings = {
      eventName: (map.get("eventName") as string) ?? DEFAULT_APP_SETTINGS.eventName,
      ticketIdPrefix: (map.get("ticketIdPrefix") as string) ?? DEFAULT_APP_SETTINGS.ticketIdPrefix,
      responseWindowHours: Number(map.get("responseWindowHours") ?? DEFAULT_APP_SETTINGS.responseWindowHours),
      defaultPriority: (map.get("defaultPriority") as TicketPriority) ?? DEFAULT_APP_SETTINGS.defaultPriority,
      maxAttachmentsPerTicket: Number(
        map.get("maxAttachmentsPerTicket") ?? DEFAULT_APP_SETTINGS.maxAttachmentsPerTicket
      ),
      maxAttachmentSizeMb: Number(map.get("maxAttachmentSizeMb") ?? DEFAULT_APP_SETTINGS.maxAttachmentSizeMb),
      maintenanceMode: Boolean(map.get("maintenanceMode") ?? DEFAULT_APP_SETTINGS.maintenanceMode),
      allowNewSubmissions:
        map.get("allowNewSubmissions") !== undefined
          ? Boolean(map.get("allowNewSubmissions"))
          : DEFAULT_APP_SETTINGS.allowNewSubmissions,
      allowTicketReopening:
        map.get("allowTicketReopening") !== undefined
          ? Boolean(map.get("allowTicketReopening"))
          : DEFAULT_APP_SETTINGS.allowTicketReopening,
      autoCategoryRouting:
        map.get("autoCategoryRouting") !== undefined
          ? Boolean(map.get("autoCategoryRouting"))
          : DEFAULT_APP_SETTINGS.autoCategoryRouting,
      welcomeMessage: (map.get("welcomeMessage") as string) ?? DEFAULT_APP_SETTINGS.welcomeMessage,
      participantInstructions:
        (map.get("participantInstructions") as string) ?? DEFAULT_APP_SETTINGS.participantInstructions,
    };
    cachedSettings = { data: result, expiresAt: Date.now() + SETTINGS_TTL_MS };
    return result;
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export async function updateAppSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const entries = Object.entries(partial).filter(([, v]) => v !== undefined);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.applicationSetting.upsert({
        where: { key },
        update: { value: value as never },
        create: { key, value: value as never },
      })
    )
  );
  cachedSettings = null;
  return getAppSettings();
}
