const ZONE = "America/Toronto";
const SLOTS = [
  { id: "morning", hour: 7 },
  { id: "midday", hour: 12 },
  { id: "afternoon", hour: 17 },
];

const globalState = globalThis;

export function startSyncBoot() {
  if (globalState.cgfSyncBoot) return;
  globalState.cgfSyncBoot = true;
  console.log("CGF sync timer started. Slots are 7:00, 12:00, and 17:00 America/Toronto.");
  const tick = () => {
    void runSlot().catch((error) => {
      console.error("Scheduled sync failed.", error instanceof Error ? error.message : "unknown error");
    });
  };
  tick();
  setInterval(tick, 60_000);
}

async function runSlot() {
  const slot = slotDueNow();
  if (!slot) return;
  const secret = process.env.CGF_REPORTS_INGEST_SECRET?.trim() || process.env.CRON_SECRET?.trim() || "";
  if (!secret) {
    console.error("Scheduled sync skipped: no ingest secret is configured.");
    return;
  }
  const port = process.env.PORT?.trim() || "3000";
  const stamp = `${torontoDate()}:${slot}`;
  if (globalState.cgfSyncStamp === stamp) return;
  const response = await fetch(`http://127.0.0.1:${port}/api/cron/sync`, {
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(280_000),
  });
  if (!response.ok) {
    console.error(`Scheduled sync request failed (${response.status}).`);
    return;
  }
  globalState.cgfSyncStamp = stamp;
}

function slotDueNow(now = new Date()) {
  const local = torontoParts(now);
  const slot = SLOTS.find((item) => local.hour === item.hour && local.minute < 25);
  return slot?.id ?? null;
}

function torontoDate(now = new Date()) {
  return torontoParts(now).date;
}

function torontoParts(now) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type) => parts.find((part) => part.type === type)?.value ?? "0";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    hour: Number(value("hour")),
    minute: Number(value("minute")),
  };
}

startSyncBoot();
