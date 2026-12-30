export type TermPlan = {
  contract: string | null;
  termLabel: string;
  months: number | null;
  ongoing: boolean;
  start: string | null;
  startNote: string;
  end: string | null;
  endNote: string;
  dayLabel: string;
  daysLeftLabel: string;
  daysLeft: number | null;
  percent: number | null;
  monthNumber: number | null;
  endingFlag: "high" | "medium" | null;
  adsLaunched: string | null;
};

function realDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const iso = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < "2010-01-01") return null;
  return iso;
}

function addMonths(iso: string, months: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function contractTerm(contract: string | null): { label: string; months: number | null; ongoing: boolean } {
  const value = (contract ?? "").trim();
  if (!value) return { label: "Term is not recorded", months: null, ongoing: false };
  const lower = value.toLowerCase();
  if (lower.includes("month to month")) return { label: "Month to month", months: null, ongoing: true };
  if (lower.includes("3 month")) return { label: "3-month program", months: 3, ongoing: false };
  if (lower.includes("4 month")) return { label: "4-month program", months: 4, ongoing: false };
  return { label: "Term is not recorded", months: null, ongoing: false };
}

export function buildTerm(input: {
  contract: string | null;
  launchDate: string | null;
  endDate: string | null;
  firstSpend: string | null;
  today?: string;
}): TermPlan {
  const today = input.today ?? todayIso();
  const term = contractTerm(input.contract);
  const launch = realDate(input.launchDate);
  const spend = realDate(input.firstSpend);
  const recordedEnd = realDate(input.endDate);
  const start = launch ?? spend;
  const startNote = start
    ? launch
      ? "Start is the Notion Launch Date."
      : "Start is the first CGF campaign spend, because Launch Date is not recorded."
    : input.launchDate
      ? "Start is not recorded."
      : "The term has not started.";

  let end: string | null = null;
  let endNote = "No fixed end.";
  if (term.ongoing) {
    endNote = "Month to month has no fixed end.";
  } else if (recordedEnd) {
    end = recordedEnd;
    endNote = "End is the Notion End Date.";
  } else if (start && term.months) {
    end = addMonths(start, term.months);
    endNote = `End is the start plus ${term.months} months.`;
  } else if (!term.months && !term.ongoing) {
    endNote = "Term is not recorded, so no end date was calculated.";
  } else if (!start) {
    endNote = startNote;
  }

  let dayLabel = start ? startNote : startNote;
  let daysLeftLabel = end ? endNote : endNote;
  let daysLeft: number | null = null;
  let percent: number | null = null;
  let monthNumber: number | null = null;
  let endingFlag: "high" | "medium" | null = null;

  if (start && today < start) {
    const until = daysBetween(today, start);
    dayLabel = `Starts in ${until} day${until === 1 ? "" : "s"}`;
    daysLeftLabel = dayLabel;
  } else if (start && term.ongoing) {
    monthNumber = Math.max(1, monthIndex(start, today));
    dayLabel = `Month ${monthNumber}`;
    daysLeftLabel = "Ongoing";
    percent = null;
  } else if (start && end) {
    const length = Math.max(1, daysBetween(start, end));
    const elapsed = Math.max(0, daysBetween(start, today));
    const day = Math.min(length, elapsed + 1);
    daysLeft = daysBetween(today, end);
    dayLabel = daysLeft < 0 ? `Day ${length} of ${length}` : `Day ${day} of ${length}`;
    daysLeftLabel = daysLeft < 0
      ? `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"} past the end`
      : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`;
    percent = Math.max(0, Math.min(100, Math.round((elapsed / length) * 100)));
    if (daysLeft >= 0 && daysLeft <= 7) endingFlag = "high";
    else if (daysLeft >= 8 && daysLeft <= 21) endingFlag = "medium";
  }

  return {
    contract: input.contract,
    termLabel: term.label,
    months: term.months,
    ongoing: term.ongoing,
    start,
    startNote,
    end,
    endNote,
    dayLabel,
    daysLeftLabel,
    daysLeft,
    percent,
    monthNumber,
    endingFlag,
    adsLaunched: spend ?? launch,
  };
}

function monthIndex(start: string, today: string): number {
  const [sy, sm] = start.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  return (ty - sy) * 12 + (tm - sm) + 1;
}

export function deskGroup(input: {
  lifecycle: string;
  paid: number | null;
  billingStatus: string | null;
  retainer: number | null;
  renewalDate: string | null;
  term: TermPlan;
  today?: string;
}): string {
  if (input.lifecycle === "churned") return "Closed";
  if (input.lifecycle === "paused") return "On hold";
  const today = input.today ?? todayIso();
  const started = Boolean(input.term.start && input.term.start <= today);
  if (!input.term.adsLaunched && !started) return "Onboarding";
  if (input.term.ongoing && started) return "System Management";
  if (input.term.end && today > input.term.end) {
    if (input.retainer != null || realDate(input.renewalDate)) return "System Management";
    return "Pending";
  }
  if (started || input.term.adsLaunched) return "Program";
  return "Onboarding";
}
