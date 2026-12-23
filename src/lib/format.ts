export type Currency = "CAD" | "USD" | string;

const ZONE_ALIASES: Record<string, string> = {
  EST: "America/Toronto",
  EDT: "America/Toronto",
  "Canada/Eastern": "America/Toronto",
  "US/Central": "America/Chicago",
  CST: "America/Chicago",
  CDT: "America/Chicago",
  PST: "America/Los_Angeles",
  PDT: "America/Los_Angeles",
};

export function money(amount: number, currency: Currency, digits = 0): string {
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return currency === "USD" ? `US$${formatted}` : `$${formatted}`;
}

export function cplLabel(spend: number, leads: number, currency: Currency): string {
  if (leads <= 0) return spend > 0 ? "No leads" : "—";
  return money(spend / leads, currency, 2);
}

export function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function shortDateYear(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function stamp(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const date = new Date(iso);
  return date
    .toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })
    .replace(",", "")
    .toUpperCase();
}

export function adsManagerUrl(metaAccountId: string): string {
  const numeric = metaAccountId.replace(/^act_/, "");
  return `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${encodeURIComponent(numeric)}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

export function resolveTimeZone(timeZone: string): string {
  return ZONE_ALIASES[timeZone] ?? timeZone;
}

export function yesterdayInZone(timeZone: string, now = new Date()): string {
  const zone = resolveTimeZone(timeZone || "America/Toronto");
  try {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    return addDays(today, -1);
  } catch {
    return yesterdayInZone("America/Toronto", now);
  }
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}
