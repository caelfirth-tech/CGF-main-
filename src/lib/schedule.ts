const ZONE = "America/Toronto";

export const SYNC_SLOTS = [
  { id: "morning", hour: 7, label: "Morning, about 7:00 AM" },
  { id: "midday", hour: 12, label: "Midday, about 12:00 PM" },
  { id: "afternoon", hour: 17, label: "Afternoon, about 5:00 PM" },
] as const;

export type SyncSlotId = (typeof SYNC_SLOTS)[number]["id"];

function torontoParts(now: Date): { date: string; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "0";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    hour: Number(value("hour")),
    minute: Number(value("minute")),
  };
}

function addTorontoDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Instant of a Toronto clock hour on a Toronto calendar day, as a UTC Date. */
function torontoHour(date: string, hour: number): Date {
  const guess = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00Z`);
  const shown = torontoParts(guess);
  const shownMinutes = shown.hour * 60 + shown.minute;
  const targetMinutes = hour * 60;
  let delta = targetMinutes - shownMinutes;
  if (shown.date < date) delta += 24 * 60;
  if (shown.date > date) delta -= 24 * 60;
  return new Date(guess.getTime() + delta * 60_000);
}

export function latestScheduledSlot(now = new Date()): { id: SyncSlotId; at: Date; label: string } {
  const local = torontoParts(now);
  const passed = [...SYNC_SLOTS].reverse().find((slot) => local.hour > slot.hour || (local.hour === slot.hour && local.minute >= 0));
  if (passed && (local.hour > passed.hour || local.hour === passed.hour)) {
    return { id: passed.id, at: torontoHour(local.date, passed.hour), label: passed.label };
  }
  const yesterday = addTorontoDays(local.date, -1);
  const afternoon = SYNC_SLOTS[2];
  return { id: afternoon.id, at: torontoHour(yesterday, afternoon.hour), label: afternoon.label };
}

export function nextScheduledSlot(now = new Date()): { id: SyncSlotId; at: Date; label: string } {
  const local = torontoParts(now);
  const upcoming = SYNC_SLOTS.find((slot) => local.hour < slot.hour);
  if (upcoming) return { id: upcoming.id, at: torontoHour(local.date, upcoming.hour), label: upcoming.label };
  const tomorrow = addTorontoDays(local.date, 1);
  const morning = SYNC_SLOTS[0];
  return { id: morning.id, at: torontoHour(tomorrow, morning.hour), label: morning.label };
}

export function slotDueNow(now = new Date()): SyncSlotId | null {
  const local = torontoParts(now);
  const slot = SYNC_SLOTS.find((item) => local.hour === item.hour && local.minute < 25);
  return slot?.id ?? null;
}

export function formatToronto(at: Date): string {
  return at.toLocaleString("en-US", {
    timeZone: ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
