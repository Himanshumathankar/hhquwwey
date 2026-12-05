const IST_TIMEZONE = "Asia/Kolkata";

const istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const istDateOnlyFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatIST(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return `${istDateTimeFormatter.format(d)} IST`;
}

export function formatISTDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return istDateOnlyFormatter.format(d);
}

export function addHours(date: Date | string, hours: number): Date {
  const d = typeof date === "string" ? new Date(date) : new Date(date.getTime());
  d.setTime(d.getTime() + hours * 60 * 60 * 1000);
  return d;
}

export function formatDuration(ms: number): string {
  if (ms < 0) ms = 0;
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function computeSlaMetrics(
  createdAt: Date | string,
  firstRespondedAt: Date | string | null | undefined,
  status: string,
  responseWindowHours = 3,
  now = new Date()
) {
  const created = typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  const targetMs = responseWindowHours * 60 * 60 * 1000;
  const ageMs = Math.max(0, now.getTime() - created.getTime());

  if (firstRespondedAt) {
    const responded =
      typeof firstRespondedAt === "string" ? new Date(firstRespondedAt) : firstRespondedAt;
    const firstResponseMs = Math.max(0, responded.getTime() - created.getTime());
    return {
      ageMs,
      ageLabel: formatDuration(ageMs),
      firstResponseMs,
      firstResponseLabel: formatDuration(firstResponseMs),
      isOverdue: false,
      isApproaching: false,
      remainingMs: 0,
      remainingLabel: "Responded",
      overdueMs: 0,
      overdueLabel: "",
      metTarget: firstResponseMs <= targetMs,
    };
  }

  const isTerminal = status === "RESOLVED" || status === "CLOSED";
  const remainingMs = Math.max(0, targetMs - ageMs);
  const overdueMs = Math.max(0, ageMs - targetMs);
  const isOverdue = !isTerminal && ageMs > targetMs;
  const isApproaching = !isTerminal && !isOverdue && remainingMs <= 45 * 60 * 1000;

  return {
    ageMs,
    ageLabel: formatDuration(ageMs),
    firstResponseMs: null,
    firstResponseLabel: "Pending",
    isOverdue,
    isApproaching,
    remainingMs,
    remainingLabel: isOverdue ? "Overdue" : formatDuration(remainingMs),
    overdueMs,
    overdueLabel: isOverdue ? formatDuration(overdueMs) : "",
    metTarget: null,
  };
}
