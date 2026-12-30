import type { Health } from "./types";

export type HealthDriver = { label: string; tone: "good" | "warn" | "bad" };

export function clientHealthScore(input: {
  lifecycle: string;
  defcon: string | null;
  billingStatus: string | null;
  cplHealth: Health;
  waiting: boolean;
  responsiveness: string | null;
  adPerformance: string | null;
  spend7: number;
  hasAccount: boolean;
}): { score: number; tone: Health; drivers: HealthDriver[] } {
  const drivers: HealthDriver[] = [];
  let score = 100;
  const quiet = (input.lifecycle === "active" || input.lifecycle === "onboarding") && input.spend7 <= 0;
  if (quiet) {
    drivers.push({
      label: input.hasAccount ? "No spend in the last 7 days" : "No ad account matched",
      tone: "bad",
    });
    // CSMOS treats a live client with no recent spend as a delivery failure, not a clean score.
    score -= 40;
  }
  if (input.lifecycle === "churned") {
    drivers.push({ label: "Churned", tone: "bad" });
    score -= 50;
  }
  if ((input.defcon ?? "").startsWith("1")) {
    drivers.push({ label: "DEFCON 1", tone: "bad" });
    score -= 35;
  } else if ((input.defcon ?? "").startsWith("2")) {
    drivers.push({ label: "DEFCON 2", tone: "warn" });
    score -= 18;
  } else if ((input.defcon ?? "").startsWith("3")) {
    drivers.push({ label: "DEFCON 3", tone: "good" });
  }
  if (input.billingStatus === "Due" || input.billingStatus === "Late" || input.billingStatus === "Failed") {
    drivers.push({ label: `Billing ${input.billingStatus.toLowerCase()}`, tone: "bad" });
    score -= 20;
  }
  if (input.lifecycle === "paused") {
    drivers.push({ label: "Paused", tone: "warn" });
    score -= 15;
  }
  if (input.cplHealth === "bad") {
    drivers.push({ label: "CPL above the amber line", tone: "bad" });
    score -= 18;
  } else if (input.cplHealth === "warn") {
    drivers.push({ label: "CPL in the watch range", tone: "warn" });
    score -= 8;
  } else if (input.cplHealth === "good") {
    drivers.push({ label: "CPL on target", tone: "good" });
  }
  if (input.waiting) {
    drivers.push({ label: "Waiting on a reply", tone: "warn" });
    score -= 10;
  }
  if (input.responsiveness === "Ghosting") {
    drivers.push({ label: "Ghosting", tone: "bad" });
    score -= 12;
  } else if (input.responsiveness === "Slow") {
    drivers.push({ label: "Slow to respond", tone: "warn" });
    score -= 6;
  }
  if (input.adPerformance === "Poor") {
    drivers.push({ label: "Ad performance poor", tone: "bad" });
    score -= 10;
  }
  score = Math.max(0, Math.min(100, score));
  if (quiet) score = Math.min(score, 60);
  let tone: Health = score >= 75 ? "good" : score >= 50 ? "warn" : "bad";
  if (input.lifecycle === "churned" || (quiet && score < 50)) tone = "bad";
  else if (quiet) tone = "warn";
  if (drivers.length === 0) drivers.push({ label: "No risk signal loaded", tone: "good" });
  return { score, tone, drivers };
}

export function nextAction(input: {
  lifecycle: string;
  billingStatus: string | null;
  defcon: string | null;
  waiting: boolean;
  renewalDays: number | null;
  cplHealth: Health;
  live: boolean;
}): string {
  if (input.lifecycle === "churned") return "No reply needed";
  if (input.billingStatus === "Due" || input.billingStatus === "Late" || input.billingStatus === "Failed") return "Follow up on billing";
  if ((input.defcon ?? "").startsWith("1")) return "Act now";
  if (input.waiting) return "Reply on WhatsApp";
  if (input.renewalDays != null && input.renewalDays >= 0 && input.renewalDays <= 60) return "Renewal conversation";
  if (input.lifecycle === "paused") return "Review the pause";
  if (input.cplHealth === "bad") return "Review ads";
  if (!input.live && (input.lifecycle === "active" || input.lifecycle === "onboarding")) return "Check why ads are not live";
  return "No action due";
}
